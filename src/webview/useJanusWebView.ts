import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef, RefObject } from "react";
import type { EmitterSubscription } from "react-native";
import type WebView from "react-native-webview";
import type { WebViewMessageEvent } from "react-native-webview";

import { isLinked } from "../runtime";
import { LogLevel } from "../types";
import type { WebViewConsent } from "../types";
import {
  log,
  onConsentChanged,
  readConsentForPage,
  readConsentForPages,
} from "./cookie";
import { handleWebViewMessage } from "./messages";
import {
  restartPageScript,
  updateAgeSignalScript,
  updateDisabledNoticesScript,
  updateUnsavedConsentScript,
  updateConsentScript,
} from "./push";
import {
  consentCookie,
  isOnSeededSite,
  onlyOnSiteOf,
  pageConsentKey,
  pageIdentityKey,
  seedScript,
  unsavedOptOuts,
} from "./seed";

type WebViewRef = RefObject<ComponentRef<typeof WebView> | null>;

export interface UseJanusWebViewOptions {
  /** The page to load. */
  url: string;
  /**
   * Stops the page's FidesJS from saving consent and recording notices served, so the app
   * stays the one place they're recorded. Defaults to true.
   */
  disablePageSaves?: boolean;
  /** Receives the page's own messages; the Janus bridge's are handled by the hook. */
  onMessage?: (event: WebViewMessageEvent) => void;
}

/** The props `useJanusWebView` returns, to spread on a `react-native-webview` `WebView`. */
export interface JanusWebViewProps {
  ref: WebViewRef;
  source: { uri: string };
  injectedJavaScriptBeforeContentLoaded: string;
  onMessage: (event: WebViewMessageEvent) => void;
}

export interface UseJanusWebViewResult {
  webViewProps: JanusWebViewProps;
  /**
   * False until the app's consent has been read into the seed, and on Android written to the
   * WebView cookie store. Mount the `WebView` only once it's true: the seed runs when the page
   * starts, so a later one never reaches it.
   */
  ready: boolean;
}

interface Seed {
  script: string;
  url: string;
  disablePageSaves: boolean;
}

interface MountedWebView {
  url: string;
  // Brings the page up to `snapshot`; `stored` is whether its native cookie already holds it,
  // and `reset` whether the app's consent was cleared.
  update: (snapshot: WebViewConsent, stored: boolean, reset: boolean) => void;
}

// Lets a consent change reach every page that's already showing.
const mountedWebViews = new Map<WebViewRef, MountedWebView>();
let consentChanges: EmitterSubscription | null = null;
let syncing: Promise<void> = Promise.resolve();
let nextSync: Promise<void> | null = null;
// Whether a run still owes the pages a reset for a `clearConsent`.
let resetPending = false;

/** Every web view the hook has mounted, to the url it loads. */
export function mountedJanusWebViews(): ReadonlyMap<WebViewRef, string> {
  return new Map(
    [...mountedWebViews].map(([ref, { url }]) => [ref, url] as const),
  );
}

async function syncNow(): Promise<void> {
  const views = [...mountedWebViews.values()];
  if (views.length === 0) {
    // A page opened later starts from the cleared consent, so it's owed no reset.
    resetPending = false;
    return;
  }
  let consent: Awaited<ReturnType<typeof readConsentForPages>>;
  try {
    consent = await readConsentForPages(
      views.map(({ url }) => url),
      resetPending,
    );
  } catch (error) {
    log(
      `Couldn't read the app's consent for the open pages: ${String(error)}`,
      LogLevel.error,
    );
    return;
  }
  // A change made during the read has queued a run that pushes the newer consent.
  if (nextSync !== null) {
    return;
  }
  const reset = resetPending;
  resetPending = false;
  for (const view of views) {
    try {
      view.update(consent.snapshot, consent.stored.has(view.url), reset);
    } catch (error) {
      log(
        `Couldn't bring a page up to the app's consent: ${String(error)}`,
        LogLevel.error,
      );
    }
  }
}

/**
 * Brings every mounted page up to the app's consent: rewrites its cookie on Android, rebuilds
 * its seed so a reload starts from it, and pushes it into the page, or, with `reset` after
 * `clearConsent`, resets the page. Calls made while one runs share the next run, so a burst of
 * changes reaches each page once, with the last state, and a reset asked for in the burst still
 * happens. Never rejects.
 */
export function syncMountedWebViews({
  reset = false,
}: { reset?: boolean } = {}): Promise<void> {
  resetPending ||= reset;
  nextSync ??= syncing.then(() => {
    nextSync = null;
    return syncNow();
  });
  syncing = nextSync;
  return nextSync;
}

// The script that brings an open page up to `snapshot`. A new identity restarts the page and a
// clear resets it; the reload can start before the WebView has the rebuilt seed, so both carry
// the bracket, opt-outs and locks the page should start from. Without a saved choice there's no
// consent to push, only the unsaved opt-outs. The page takes the rest without a reload. When only
// the locks changed, consent isn't pushed, so a choice made in the page stays.
function pushScript(
  snapshot: WebViewConsent,
  reset: boolean,
  newIdentity: boolean,
  consentChanged: boolean,
): string {
  const unsavedConsent = unsavedOptOuts(snapshot);
  if (newIdentity || (reset && consentCookie(snapshot) === null)) {
    return restartPageScript(snapshot, {
      ageSignal: snapshot.ageSignal,
      disabledNotices: snapshot.disabledNotices,
      unsavedConsent,
    });
  }
  const locks = updateDisabledNoticesScript(snapshot.disabledNotices);
  if (!consentChanged) {
    return locks;
  }
  return [
    consentCookie(snapshot) === null
      ? updateUnsavedConsentScript(unsavedConsent)
      : updateConsentScript(snapshot),
    updateAgeSignalScript(snapshot.ageSignal),
    locks,
  ].join("\n");
}

async function buildSeed(
  url: string,
  disablePageSaves: boolean,
): Promise<{ script: string; snapshot: WebViewConsent | null }> {
  try {
    const { snapshot, stored } = await readConsentForPage(url);
    // A stored cookie is newer than this script once consent changes, so the page keeps it.
    const script = seedScript(stored ? null : snapshot, {
      disablePageSaves,
      url,
      ageSignal: snapshot.ageSignal,
      unsavedConsent: unsavedOptOuts(snapshot),
      disabledNotices: snapshot.disabledNotices,
    });
    return { script, snapshot };
  } catch (error) {
    // The page still gets the bridge, and starts from its own consent as it would without the app.
    log(
      `Couldn't read the app's consent for the page: ${String(error)}`,
      LogLevel.error,
    );
    return {
      script: seedScript(null, { disablePageSaves, url }),
      snapshot: null,
    };
  }
}

/**
 * Shows a page running FidesJS with the app's consent. Spread `webViewProps` on a
 * `react-native-webview` `WebView` once `ready` is true. The page starts from the app's
 * consent and `fides_user_device_id`, and its FidesJS events reach `addConsentEventListener`
 * as `webviewFides*` events. When the app's consent changes, the page gets it without a reload,
 * and a reload starts from it; once it's cleared, the page's FidesJS starts again with no
 * consent. Sync is one way: a choice made in the page isn't applied to the app's consent.
 */
export function useJanusWebView({
  url,
  disablePageSaves = true,
  onMessage,
}: UseJanusWebViewOptions): UseJanusWebViewResult {
  const ref: WebViewRef = useRef(null);
  const [seed, setSeed] = useState<Seed | null>(null);
  const appOnMessage = useRef(onMessage);
  // Only the latest seed lands, so a read from mount can't replace one from a later change.
  const seedBuilds = useRef(0);
  // The page and its seed change together: a web view kept mounted across a url change stays on
  // the previous page until the new seed is ready, rather than loading the new one unseeded.
  const shownUrl = seed?.url ?? url;
  const pageUrl = useRef(shownUrl);
  // The app's state the page was last given, or null before the first seed.
  const given = useRef<WebViewConsent | null>(null);

  useEffect(() => {
    appOnMessage.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    pageUrl.current = shownUrl;
  }, [shownUrl]);

  useEffect(() => {
    const view: MountedWebView = {
      url,
      update: (snapshot, stored, reset) => {
        if (mountedWebViews.get(ref) !== view) {
          return;
        }
        seedBuilds.current += 1;
        const last = given.current;
        given.current = snapshot;
        const newIdentity =
          last !== null && pageIdentityKey(last) !== pageIdentityKey(snapshot);
        const consentChanged =
          last === null || pageConsentKey(last) !== pageConsentKey(snapshot);
        setSeed({
          script: seedScript(stored ? null : snapshot, {
            disablePageSaves,
            url,
            ageSignal: snapshot.ageSignal,
            unsavedConsent: unsavedOptOuts(snapshot),
            disabledNotices: snapshot.disabledNotices,
          }),
          url,
          disablePageSaves,
        });
        // A page can define the bridge's methods itself, so a script carrying the app's identity runs
        // only on the site the page was seeded for.
        ref.current?.injectJavaScript(
          onlyOnSiteOf(
            url,
            pushScript(snapshot, reset, newIdentity, consentChanged),
          ),
        );
      },
    };
    mountedWebViews.set(ref, view);
    return () => {
      mountedWebViews.delete(ref);
    };
  }, [url, disablePageSaves]);

  useEffect(() => {
    if (isLinked()) {
      consentChanges ??= onConsentChanged(syncMountedWebViews);
    }
    return () => {
      if (mountedWebViews.size === 0) {
        consentChanges?.remove();
        consentChanges = null;
      }
    };
  }, []);

  useEffect(() => {
    let current = true;
    seedBuilds.current += 1;
    const build = seedBuilds.current;
    buildSeed(url, disablePageSaves).then(({ script, snapshot }) => {
      if (current && build === seedBuilds.current) {
        given.current = snapshot;
        setSeed({ script, url, disablePageSaves });
      }
    });
    return () => {
      current = false;
    };
  }, [url, disablePageSaves]);

  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    // react-native-webview reports the URL of the frame that posted the message.
    const { data, url: frameUrl } = event.nativeEvent;
    if (
      !handleWebViewMessage(data, isOnSeededSite(frameUrl, pageUrl.current))
    ) {
      appOnMessage.current?.(event);
    }
  }, []);

  // A seed built for earlier inputs never pairs with the current url, even for one render.
  const ready =
    seed !== null &&
    seed.url === url &&
    seed.disablePageSaves === disablePageSaves;

  const webViewProps = useMemo(
    () => ({
      ref,
      source: { uri: shownUrl },
      injectedJavaScriptBeforeContentLoaded: seed?.script ?? "true;",
      onMessage: handleMessage,
    }),
    [shownUrl, seed, handleMessage],
  );

  return { webViewProps, ready };
}
