import { JANUS_WEBVIEW_BRIDGE } from "../generated/webviewBridge";
import type { AgeBracket, ConsentValues, WebViewConsent } from "../types";

// The cookie format version FidesJS writes.
const COOKIE_VERSION = "0.9.0";

/** The consent the user chose, without the notices Janus only reports because they don't apply. */
export function chosenConsent(snapshot: WebViewConsent): ConsentValues {
  // In include mode Janus reports notices that don't apply as given, even right after a clear,
  // which keeps the metadata by default. FidesJS adds them itself when the page uses include mode.
  return Object.fromEntries(
    Object.entries(snapshot.consent).filter(
      ([key]) => !snapshot.nonApplicableNoticeKeys.includes(key),
    ),
  );
}

// The identity a page saves under: the app's device ID, and the person while the device is linked.
function pageIdentity(snapshot: WebViewConsent): Record<string, string> {
  return snapshot.linkedExternalId
    ? {
        fides_user_device_id: snapshot.fidesUserDeviceId,
        external_id: snapshot.linkedExternalId,
      }
    : { fides_user_device_id: snapshot.fidesUserDeviceId };
}

/** The identity a page was seeded with, to tell when the device ID or the linked ID changes. */
export function pageIdentityKey(snapshot: WebViewConsent): string {
  return JSON.stringify([
    snapshot.fidesUserDeviceId,
    snapshot.linkedExternalId,
  ]);
}

/** What a page takes besides the locked notices: a change to those alone leaves its consent be. */
export function pageConsentKey(snapshot: WebViewConsent): string {
  return JSON.stringify({ ...snapshot, disabledNotices: [] });
}

/**
 * The `fides_consent` cookie FidesJS would have saved for the app's consent, or null when the
 * user hasn't given any.
 */
export function consentCookie(
  snapshot: WebViewConsent,
  now: Date = new Date(),
): Record<string, unknown> | null {
  const consent = chosenConsent(snapshot);
  if (
    snapshot.updatedAt === null ||
    (!snapshot.fidesString && Object.keys(consent).length === 0)
  ) {
    return null;
  }
  const fidesMeta: Record<string, string> = {
    version: COOKIE_VERSION,
    createdAt: (snapshot.createdAt ?? now).toISOString(),
    updatedAt: snapshot.updatedAt.toISOString(),
  };
  if (snapshot.consentMethod) {
    fidesMeta.consentMethod = snapshot.consentMethod;
  }
  const cookie: Record<string, unknown> = {
    consent,
    fides_meta: fidesMeta,
    fides_string: snapshot.fidesString,
    tcf_consent: {},
    identity: pageIdentity(snapshot),
  };
  if (snapshot.versionHash) {
    cookie.tcf_version_hash = snapshot.versionHash;
  }
  return cookie;
}

/**
 * The cookie FidesJS would have made for a linked device with no consent: no choices, so the
 * page still shows its experience, but saves go under the person. Null when the device isn't
 * linked, so the page makes its own identity as it would without the app.
 */
function identityCookie(
  snapshot: WebViewConsent,
): Record<string, unknown> | null {
  if (!snapshot.linkedExternalId) {
    return null;
  }
  return {
    consent: {},
    fides_meta: {
      version: COOKIE_VERSION,
      createdAt: new Date().toISOString(),
      updatedAt: "",
    },
    tcf_consent: {},
    identity: pageIdentity(snapshot),
  };
}

/**
 * The cookie a page starts from, encoded as FidesJS writes it: `consentCookie`, or with no
 * consent on a linked device, one with only the identity. Null when the page gets no cookie.
 */
export function encodedConsentCookie(snapshot: WebViewConsent): string | null {
  const cookie = consentCookie(snapshot) ?? identityCookie(snapshot);
  return cookie ? encodeURIComponent(JSON.stringify(cookie)) : null;
}

/**
 * Page script. It deletes every fides_consent cookie the page can see, then writes
 * `encodedValue`, if given, with the same domain rule as Janus.saveCookie in the shared
 * consent.js: FidesJS saves at the broadest domain the browser accepts and reads the first
 * match, so a host-only cookie would lose to one the page saved earlier.
 */
export function cookieScript(encodedValue: string | null): string {
  return `(function () {
  var name = "fides_consent";
  var value = ${JSON.stringify(encodedValue)};
  var maxAge = "; Path=/; Max-Age=" + 365 * 24 * 60 * 60;
  var expired = "=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT";
  var host = location.hostname;
  var parts = host.split(".");
  var ip = /^((\\d+\\.){3}\\d+|\\[.*\\])$/.test(host);
  var hostOnly = parts.length <= 1 || ip;
  document.cookie = name + expired;
  // FidesJS saves with a Domain even on a single-label host such as localhost.
  if (!ip) {
    for (var d = 1; d <= parts.length; d++) {
      document.cookie = name + expired + "; Domain=." + parts.slice(-d).join(".");
    }
  }
  if (value === null) {
    return;
  }
  function written() {
    return document.cookie.split(";").some(function (entry) {
      return entry.trim() === name + "=" + value;
    });
  }
  if (!hostOnly) {
    for (var i = 1; i <= parts.length; i++) {
      document.cookie = name + "=" + value + maxAge + "; Domain=." + parts.slice(-i).join(".");
      if (written()) {
        return;
      }
    }
  }
  document.cookie = name + "=" + value + maxAge;
  if (!written() && window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(JSON.stringify({
      janusBridge: "log",
      type: "error",
      message: "The browser rejected the app's consent cookie; the page has no consent cookie.",
    }));
  }
})();`;
}

// Disables the page's own saves, so the app stays the one place consent is recorded.
// The page usually assigns window.fides_overrides itself, after this runs, so the flags are
// merged into whatever it assigns.
const DISABLE_SAVES_SCRIPT = `(function () {
  var flags = { fides_disable_save_api: true, fides_disable_notices_served_api: true };
  var overrides = Object.assign({}, window.fides_overrides, flags);
  Object.defineProperty(window, "fides_overrides", {
    configurable: true,
    enumerable: true,
    get: function () {
      return overrides;
    },
    set: function (value) {
      overrides = Object.assign({}, value, flags);
    },
  });
})();`;

// Page-script functions that read one FidesJS override, and set it (or, for null, remove it), where
// FidesJS reads it: window.fides_overrides, or the page's customOptionsPath.
const OVERRIDE_FUNCTIONS = `function overridesPlace() {
    var options = window.Fides && window.Fides.config && window.Fides.config.options;
    var customOptionsPath = options && options.customOptionsPath;
    var keys = (customOptionsPath || "window.fides_overrides").split(".").filter(Boolean);
    if (keys[0] === "window") {
      keys.shift();
    }
    var target = window;
    for (var i = 0; i < keys.length - 1; i++) {
      if (!target[keys[i]] || typeof target[keys[i]] !== "object") {
        target[keys[i]] = {};
      }
      target = target[keys[i]];
    }
    return { target: target, key: keys[keys.length - 1] };
  }
  function readOverride(name) {
    var place = overridesPlace();
    var current = place.key ? place.target[place.key] : place.target;
    return current && typeof current === "object" ? current[name] : undefined;
  }
  function setOverride(name, value) {
    var place = overridesPlace();
    var target = place.target;
    var key = place.key;
    var current = key ? target[key] : target;
    var next = Object.assign({}, current && typeof current === "object" ? current : {});
    if (value === null) {
      delete next[name];
    } else {
      next[name] = value;
    }
    if (key) {
      target[key] = next;
    } else {
      Object.assign(target, next);
    }
  }`;

/**
 * Page script that installs `signal` as FidesJS's `fides_age_signal` override, as the native
 * SDKs do for their own web views. It writes the override only once FidesJS is on the page
 * (FidesJS fires FidesInitializing before it reads its overrides), so a page without FidesJS
 * never gets the bracket, and it does nothing in embedded frames. It also installs
 * `window.Janus.updateFidesAgeSignal`, which re-initializes FidesJS with a new value.
 */
export function installAgeSignalScript(signal: AgeBracket | null): string {
  return `(${INSTALL_AGE_SIGNAL_FUNCTION})(${JSON.stringify(signal)});`;
}

const INSTALL_AGE_SIGNAL_FUNCTION = `function (signal) {
  if (window !== window.top) {
    return;
  }
  ${OVERRIDE_FUNCTIONS}
  if (window.Fides) {
    setOverride("fides_age_signal", signal);
  }
  window.addEventListener("FidesInitializing", function () {
    setOverride("fides_age_signal", signal);
  });
  window.Janus = window.Janus || {};
  window.Janus.updateFidesAgeSignal = function (nextSignal) {
    if (nextSignal === signal) {
      return;
    }
    signal = nextSignal;
    if (!window.Fides) {
      return;
    }
    setOverride("fides_age_signal", signal);
    if (window.Fides.init) {
      window.Fides.init();
    }
  };
}`;

const PLAIN_NOTICE_KEY = /^[A-Za-z0-9_-]+$/;

/**
 * Page script that adds the notices the app locked to FidesJS's `fides_disabled_notices` override
 * each time FidesJS initializes, so its screens show them disabled. The page's own locks, from its
 * overrides, its cookie or its FidesJS configuration, are kept, and unlocking takes away only the
 * app's. A page without FidesJS and embedded frames never get the list. Only plain notice keys are
 * passed. It installs `window.Janus.updateDisabledNotices`, which re-initializes FidesJS with a new
 * list.
 */
export function installDisabledNoticesScript(noticeKeys: string[]): string {
  return `(${INSTALL_DISABLED_NOTICES_FUNCTION})(${JSON.stringify(plainKeys(noticeKeys))});`;
}

/** The keys FidesJS can take in a comma-separated list, in a fixed order. */
export function plainKeys(noticeKeys: string[]): string[] {
  return noticeKeys.filter((key) => PLAIN_NOTICE_KEY.test(key)).sort();
}

// FidesJS keeps the list it last read when the override is empty or missing, so an empty list is
// written as ",", which it reads as no notices.
const INSTALL_DISABLED_NOTICES_FUNCTION = `function (appKeys) {
  if (window !== window.top) {
    return;
  }
  if (window.Janus && window.Janus.updateDisabledNotices) {
    // A second copy would take the app's keys for the page's own and never unlock them.
    window.Janus.updateDisabledNotices(appKeys);
    return;
  }
  ${OVERRIDE_FUNCTIONS}
  var NAME = "fides_disabled_notices";
  var written = null;
  var configured;
  var pageList;
  function apply() {
    var current = readOverride(NAME);
    if (written === null) {
      // Later FidesJS writes the app's keys here too, so it's read only once.
      var config = window.Fides && window.Fides.config;
      configured = config && config.options && config.options.fidesDisabledNotices;
    }
    if (written === null || current !== written) {
      var cookie = document.cookie.split("; ").filter(function (pair) {
        return pair.indexOf(NAME + "=") === 0;
      })[0];
      pageList = String(
        current || (cookie && decodeURIComponent(cookie.slice(NAME.length + 1))) || configured || ""
      ).split(",").filter(Boolean);
    }
    written = pageList.concat(appKeys).join(",") || ",";
    setOverride(NAME, written);
  }
  window.addEventListener("FidesInitializing", apply);
  window.Janus = window.Janus || {};
  window.Janus.updateDisabledNotices = function (nextKeys) {
    if (nextKeys.join() === appKeys.join()) {
      return;
    }
    appKeys = nextKeys;
    if (written !== null && window.Fides && window.Fides.init) {
      window.Fides.init();
    }
  };
}`;

const URL_HOST = /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@]*@)?(\[[^\]]+\]|[^/?#:]+)/i;

// Second-level labels that make a public suffix under a two-letter country TLD (co.uk, com.au).
const COUNTRY_SECOND_LEVELS = new Set([
  "ac",
  "co",
  "com",
  "edu",
  "go",
  "gob",
  "gov",
  "mil",
  "ne",
  "net",
  "or",
  "org",
]);

/**
 * Whether a frame at `frameUrl` is on `seededUrl`'s site, the registrable domain the seed runs
 * on. Without the browser's public suffix list, the site is the seeded host's last two labels,
 * or three under a country-code second level such as co.uk, so a seeded host under a suffix
 * this misses (github.io) trusts that whole suffix. Localhost and IP hosts match only
 * themselves. A seeded URL with no host trusts every frame.
 */
export function isOnSeededSite(
  frameUrl: string | undefined,
  seededUrl: string,
): boolean {
  const seeded = URL_HOST.exec(seededUrl)?.[1]?.toLowerCase();
  if (!seeded) {
    return true;
  }
  const host = frameUrl ? URL_HOST.exec(frameUrl)?.[1]?.toLowerCase() : null;
  if (host === seeded) {
    return true;
  }
  const labels = seeded.split(".");
  if (!host || labels.length <= 1 || /^(\d+\.){3}\d+$/.test(seeded)) {
    return false;
  }
  const [secondLevel, topLevel] = labels.slice(-2) as [string, string];
  const underCountrySuffix =
    labels.length > 2 &&
    topLevel.length === 2 &&
    COUNTRY_SECOND_LEVELS.has(secondLevel);
  const site = labels.slice(underCountrySuffix ? -3 : -2).join(".");
  return host === site || host.endsWith(`.${site}`);
}

// Runs `script` only on the seeded page's site (its registrable domain), so a redirect to
// another subdomain is still seeded but a link to another site isn't. The browser knows the
// public suffixes: the broadest domain that accepts a test cookie is the page's site.
// Localhost and IP hosts match only themselves. The script's `true;` is repeated after it.
export function onlyOnSiteOf(url: string, script: string): string {
  const host = URL_HOST.exec(url)?.[1];
  if (!host) {
    return script;
  }
  return `if ((function (seeded) {
  var host = location.hostname.toLowerCase();
  if (host === seeded) {
    return true;
  }
  var parts = host.split(".");
  if (parts.length <= 1 || /^(\\d+\\.){3}\\d+$/.test(host)) {
    return false;
  }
  for (var i = 1; i <= parts.length; i++) {
    var site = parts.slice(-i).join(".");
    document.cookie = "janus_site_probe=1; Path=/; Domain=." + site;
    if (document.cookie.split(";").some(function (entry) { return entry.trim() === "janus_site_probe=1"; })) {
      document.cookie = "janus_site_probe=; Path=/; Domain=." + site + "; Expires=Thu, 01 Jan 1970 00:00:01 GMT";
      return seeded === site || seeded.slice(-site.length - 1) === "." + site;
    }
  }
  return false;
})(${JSON.stringify(host.toLowerCase())})) {
${script}
}
true;`;
}

/**
 * The page's `sessionStorage` key for when the newest app consent it holds was given, in
 * milliseconds. A push or a reset sets it.
 */
export const PAGE_CONSENT_AT_KEY = "janus_app_consent_at";

/**
 * The page's `sessionStorage` key for the identity the app last gave it, as
 * `{ identity: pageIdentityKey, at: milliseconds }`. A push, a reset or a restart sets it.
 */
export const PAGE_IDENTITY_KEY = "janus_app_identity";

// Runs `script` unless the page already holds something newer from the app. Both sides are
// device-clock milliseconds. A reload can start before the WebView has the seed rebuilt for the
// newest consent, and the older seed mustn't replace what the page was given since. For the same
// identity, that is consent newer than `updatedAt`, and the strict `>` lets a re-seed of an
// unchanged snapshot run. For another identity it is one given no earlier than this seed was built: a
// sign-out leaves no consent time to compare, and a page that missed its restart, such as one
// on another site at the time, must still start from the new person's seed. A clock set back
// between a restart and a later seed build makes the comparison skip that seed. When the seed
// runs it records this identity, so the page doesn't stay on the other-identity branch.
function unlessPageIsNewer(snapshot: WebViewConsent, script: string): string {
  return `if (!(function () {
  try {
    var page = JSON.parse(window.sessionStorage.getItem(${JSON.stringify(PAGE_IDENTITY_KEY)}));
    if (page && page.identity !== ${JSON.stringify(pageIdentityKey(snapshot))}) {
      return page.at >= ${Date.now()};
    }
    return Number(window.sessionStorage.getItem(${JSON.stringify(PAGE_CONSENT_AT_KEY)})) > ${snapshot.updatedAt?.getTime() ?? 0};
  } catch (error) {
    return false;
  }
})()) {
${script}
  try {
    window.sessionStorage.setItem(${JSON.stringify(PAGE_IDENTITY_KEY)}, JSON.stringify({ identity: ${JSON.stringify(pageIdentityKey(snapshot))}, at: Date.now() }));
  } catch (error) {
    // Without storage the page can't tell which identity it holds.
  }
}`;
}

/**
 * The notices the app holds off without the user having saved a choice, which are Janus's own
 * opt-outs, such as the age signal's. The cookie carries only a saved choice, and without a
 * bracket FidesJS shows its defaults, so the page learns these only from `unsavedConsentScript`.
 */
export function unsavedOptOuts(snapshot: WebViewConsent): ConsentValues {
  if (snapshot.updatedAt !== null) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(chosenConsent(snapshot)).filter(([, value]) => !value),
  );
}

/**
 * Page script. Each time FidesJS initializes, a re-init after a bracket change included, it passes
 * `values` as FidesJS's `fides_unsaved_opt_outs` (removing the option when there are none), which FidesJS turns off in memory before
 * anything reads them and ignores once the user has saved a choice. FidesJS without that option
 * gets them after `FidesInitialized` through the bridge instead, which applies them in memory, or
 * saves them as `age_signal` on a page that already holds a saved choice. Only plain notice keys
 * are passed, since FidesJS rejects the whole list otherwise. It installs
 * `window.Janus.updateUnsavedOptOuts`, which replaces the values later inits use.
 */
export function unsavedConsentScript(values: ConsentValues): string {
  return `(${UNSAVED_CONSENT_FUNCTION})(${JSON.stringify(values)}, ${JSON.stringify(unsavedOptOutKeys(values))});`;
}

/** The opt-outs as FidesJS's comma-separated `fides_unsaved_opt_outs`. */
export function unsavedOptOutKeys(values: ConsentValues): string {
  return Object.keys(values)
    .filter((key) => values[key] === false && PLAIN_NOTICE_KEY.test(key))
    .sort()
    .join(",");
}

const UNSAVED_CONSENT_FUNCTION = `function (values, optOuts) {
  if (window !== window.top) {
    return;
  }
  ${OVERRIDE_FUNCTIONS}
  window.addEventListener("FidesInitializing", function () {
    setOverride("fides_unsaved_opt_outs", optOuts || null);
  });
  window.addEventListener("FidesInitialized", function () {
    if (window.Janus && window.Janus.applyAgeSignalOptOuts) {
      window.Janus.applyAgeSignalOptOuts(values);
    }
  });
  window.Janus = window.Janus || {};
  window.Janus.updateUnsavedOptOuts = function (nextValues, nextOptOuts) {
    values = nextValues;
    optOuts = nextOptOuts;
  };
}`;

/** The age bracket, unsaved opt-outs and locked notices a page reset by the app starts from. */
export interface PageResetState {
  ageSignal: AgeBracket | null;
  disabledNotices?: string[];
  unsavedConsent: ConsentValues;
}

/**
 * The page's `sessionStorage` key for the `PageResetState` a reset leaves for the page it
 * reloads. The next top-level load takes it once.
 */
export const PAGE_RESET_STATE_KEY = "janus_app_reset_state";

/** Page script that leaves `state` for the next load of the page, when it has storage. */
export function recordResetStateScript(state: PageResetState): string {
  const stored = JSON.stringify({
    ageSignal: state.ageSignal,
    values: state.unsavedConsent,
    optOuts: unsavedOptOutKeys(state.unsavedConsent),
    disabledNotices: plainKeys(state.disabledNotices ?? []),
  });
  return `try {
  window.sessionStorage.setItem(${JSON.stringify(PAGE_RESET_STATE_KEY)}, ${JSON.stringify(stored)});
} catch (error) {
  // Without storage, a reload that starts before the rebuilt seed starts from the older one.
}`;
}

// Gives the page its bracket, unsaved opt-outs and locked notices: the state a reset left, which
// wins because a reload can start before the WebView has the seed rebuilt for the reset, or else
// `ownScript`, the seed's own (`ownHasState` when it has any). On Android the seed can run after FidesJS has
// initialized, so FidesJS is then initialized again to read them, as the native SDK does.
function seedPageState(ownScript: string, ownHasState: boolean): string {
  return `(function () {
  var late = window === window.top && !!(window.Fides && window.Fides.initialized && window.Fides.init);
  var hasState = (function (install, applyUnsaved, disable) {
    if (window !== window.top) {
      return null;
    }
    var state;
    try {
      state = JSON.parse(window.sessionStorage.getItem(${JSON.stringify(PAGE_RESET_STATE_KEY)}));
      window.sessionStorage.removeItem(${JSON.stringify(PAGE_RESET_STATE_KEY)});
    } catch (error) {
      return null;
    }
    if (!state) {
      return null;
    }
    if (state.ageSignal !== null) {
      install(state.ageSignal);
    }
    var hasOptOuts = Object.keys(state.values).length > 0;
    if (hasOptOuts) {
      applyUnsaved(state.values, state.optOuts);
    }
    if (state.disabledNotices.length > 0) {
      disable(state.disabledNotices);
    }
    return state.ageSignal !== null || hasOptOuts || state.disabledNotices.length > 0;
  })(${INSTALL_AGE_SIGNAL_FUNCTION}, ${UNSAVED_CONSENT_FUNCTION}, ${INSTALL_DISABLED_NOTICES_FUNCTION});
  if (hasState === null) {
${ownScript}
    hasState = ${ownHasState};
  }
  if (late && hasState) {
    window.Fides.init();
  }
})();`;
}

/**
 * The script for `injectedJavaScriptBeforeContentLoaded`: seeds the app's consent into the
 * page's `fides_consent` cookie, optionally disables the page's own saves, passes FidesJS the
 * age bracket, unsaved opt-outs and locked notices the app applies (or those a reset left for the
 * page), and installs the Janus bridge, all only on `url`'s site when given. It never sets
 * `fides_overrides.fides_string`, which leaves FidesJS's GPP signal `not ready`. Once consent is
 * cleared it only deletes the cookie. With no snapshot, the page's cookies are left as they are.
 */
export function seedScript(
  snapshot: WebViewConsent | null,
  {
    disablePageSaves,
    url,
    ageSignal = null,
    unsavedConsent = {},
    disabledNotices = [],
  }: {
    disablePageSaves: boolean;
    url?: string;
    ageSignal?: AgeBracket | null;
    unsavedConsent?: ConsentValues;
    disabledNotices?: string[];
  },
): string {
  const parts: string[] = [];
  if (snapshot) {
    parts.push(
      unlessPageIsNewer(snapshot, cookieScript(encodedConsentCookie(snapshot))),
    );
  }
  if (disablePageSaves) {
    parts.push(DISABLE_SAVES_SCRIPT);
  }
  const ownState: string[] = [];
  if (ageSignal !== null) {
    ownState.push(installAgeSignalScript(ageSignal));
  }
  if (Object.keys(unsavedConsent).length > 0) {
    ownState.push(unsavedConsentScript(unsavedConsent));
  }
  if (disabledNotices.length > 0) {
    ownState.push(installDisabledNoticesScript(disabledNotices));
  }
  parts.push(seedPageState(ownState.join("\n"), ownState.length > 0));
  // The bridge bundle ends in the `true;` react-native-webview expects.
  parts.push(JANUS_WEBVIEW_BRIDGE);
  const script = parts.join("\n");
  return url ? onlyOnSiteOf(url, script) : script;
}
