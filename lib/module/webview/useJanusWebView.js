"use strict";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isLinked } from "../runtime.js";
import { LogLevel } from "../types.js";
import { log, onConsentChanged, readConsentForPage, readConsentForPages } from "./cookie.js";
import { handleWebViewMessage } from "./messages.js";
import { restartPageScript, updateAgeSignalScript, updateUnsavedConsentScript, updateConsentScript } from "./push.js";
import { consentCookie, isOnSeededSite, onlyOnSiteOf, pageIdentityKey, seedScript, unsavedOptOuts } from "./seed.js";

/** The props `useJanusWebView` returns, to spread on a `react-native-webview` `WebView`. */

// Lets a consent change reach every page that's already showing.
const mountedWebViews = new Map();
let consentChanges = null;
let syncing = Promise.resolve();
let nextSync = null;
// Whether a run still owes the pages a reset for a `clearConsent`.
let resetPending = false;

/** Every web view the hook has mounted, to the url it loads. */
export function mountedJanusWebViews() {
  return new Map([...mountedWebViews].map(([ref, {
    url
  }]) => [ref, url]));
}
async function syncNow() {
  const views = [...mountedWebViews.values()];
  if (views.length === 0) {
    return;
  }
  let consent;
  try {
    consent = await readConsentForPages(views.map(({
      url
    }) => url));
  } catch (error) {
    log(`Couldn't read the app's consent for the open pages: ${String(error)}`, LogLevel.error);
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
      log(`Couldn't bring a page up to the app's consent: ${String(error)}`, LogLevel.error);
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
  reset = false
} = {}) {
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
// the bracket and opt-outs the page should start from. Without a saved choice there's no
// consent to push, only the bracket and unsaved opt-outs, which the page takes without a reload.
function pushScript(snapshot, reset, newIdentity) {
  const unsavedConsent = unsavedOptOuts(snapshot);
  if (newIdentity || reset && consentCookie(snapshot) === null) {
    return restartPageScript(snapshot, {
      ageSignal: snapshot.ageSignal,
      unsavedConsent
    });
  }
  if (consentCookie(snapshot) === null) {
    return `${updateUnsavedConsentScript(unsavedConsent)}\n${updateAgeSignalScript(snapshot.ageSignal)}`;
  }
  return `${updateConsentScript(snapshot)}\n${updateAgeSignalScript(snapshot.ageSignal)}`;
}
async function buildSeed(url, disablePageSaves) {
  try {
    const {
      snapshot,
      stored
    } = await readConsentForPage(url);
    // A stored cookie is newer than this script once consent changes, so the page keeps it.
    const script = seedScript(stored ? null : snapshot, {
      disablePageSaves,
      url,
      ageSignal: snapshot.ageSignal,
      unsavedConsent: unsavedOptOuts(snapshot)
    });
    return {
      script,
      identity: pageIdentityKey(snapshot)
    };
  } catch (error) {
    // The page still gets the bridge, and starts from its own consent as it would without the app.
    log(`Couldn't read the app's consent for the page: ${String(error)}`, LogLevel.error);
    return {
      script: seedScript(null, {
        disablePageSaves,
        url
      }),
      identity: null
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
  onMessage
}) {
  const ref = useRef(null);
  const [seed, setSeed] = useState(null);
  const appOnMessage = useRef(onMessage);
  // Only the latest seed lands, so a read from mount can't replace one from a later change.
  const seedBuilds = useRef(0);
  // The page and its seed change together: a web view kept mounted across a url change stays on
  // the previous page until the new seed is ready, rather than loading the new one unseeded.
  const shownUrl = seed?.url ?? url;
  const pageUrl = useRef(shownUrl);
  // The identity the page was last seeded with, or null before the first seed.
  const seededIdentity = useRef(null);
  useEffect(() => {
    appOnMessage.current = onMessage;
  }, [onMessage]);
  useEffect(() => {
    pageUrl.current = shownUrl;
  }, [shownUrl]);
  useEffect(() => {
    const view = {
      url,
      update: (snapshot, stored, reset) => {
        if (mountedWebViews.get(ref) !== view) {
          return;
        }
        seedBuilds.current += 1;
        const identity = pageIdentityKey(snapshot);
        const newIdentity = seededIdentity.current !== null && seededIdentity.current !== identity;
        seededIdentity.current = identity;
        setSeed({
          script: seedScript(stored ? null : snapshot, {
            disablePageSaves,
            url,
            ageSignal: snapshot.ageSignal,
            unsavedConsent: unsavedOptOuts(snapshot)
          }),
          url,
          disablePageSaves
        });
        // A page can define the bridge's methods itself, so a script carrying the app's identity runs
        // only on the site the page was seeded for.
        ref.current?.injectJavaScript(onlyOnSiteOf(url, pushScript(snapshot, reset, newIdentity)));
      }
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
    buildSeed(url, disablePageSaves).then(({
      script,
      identity
    }) => {
      if (current && build === seedBuilds.current) {
        seededIdentity.current = identity;
        setSeed({
          script,
          url,
          disablePageSaves
        });
      }
    });
    return () => {
      current = false;
    };
  }, [url, disablePageSaves]);
  const handleMessage = useCallback(event => {
    // react-native-webview reports the URL of the frame that posted the message.
    const {
      data,
      url: frameUrl
    } = event.nativeEvent;
    if (!handleWebViewMessage(data, isOnSeededSite(frameUrl, pageUrl.current))) {
      appOnMessage.current?.(event);
    }
  }, []);

  // A seed built for earlier inputs never pairs with the current url, even for one render.
  const ready = seed !== null && seed.url === url && seed.disablePageSaves === disablePageSaves;
  const webViewProps = useMemo(() => ({
    ref,
    source: {
      uri: shownUrl
    },
    injectedJavaScriptBeforeContentLoaded: seed?.script ?? "true;",
    onMessage: handleMessage
  }), [shownUrl, seed, handleMessage]);
  return {
    webViewProps,
    ready
  };
}
//# sourceMappingURL=useJanusWebView.js.map