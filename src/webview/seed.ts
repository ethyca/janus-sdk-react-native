import { JANUS_WEBVIEW_BRIDGE } from "../generated/webviewBridge";
import type { ConsentValues, WebViewConsent } from "../types";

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

/**
 * The `fides_consent` cookie FidesJS would have saved for the app's consent, or null when the
 * user hasn't given any, so the page has no cookie at all.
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
    identity: { fides_user_device_id: snapshot.fidesUserDeviceId },
  };
  if (snapshot.versionHash) {
    cookie.tcf_version_hash = snapshot.versionHash;
  }
  return cookie;
}

/** `consentCookie` as the cookie's value, encoded as FidesJS writes it. */
export function encodedConsentCookie(snapshot: WebViewConsent): string | null {
  const cookie = consentCookie(snapshot);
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
function onlyOnSiteOf(url: string, script: string): string {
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

// Runs `script` unless the page already holds app consent newer than `updatedAt`. Both sides are
// device-clock milliseconds, and the strict `>` lets a re-seed of an unchanged snapshot run. A reload can
// start before the WebView has the seed rebuilt for the newest consent, and the older seed
// mustn't replace what the page was given since.
function unlessPageIsNewer(updatedAt: Date | null, script: string): string {
  return `if (!(function () {
  try {
    return Number(window.sessionStorage.getItem(${JSON.stringify(PAGE_CONSENT_AT_KEY)})) > ${updatedAt?.getTime() ?? 0};
  } catch (error) {
    return false;
  }
})()) {
${script}
}`;
}

/**
 * The script for `injectedJavaScriptBeforeContentLoaded`: seeds the app's consent into the
 * page's `fides_consent` cookie, optionally disables the page's own saves, and installs the
 * Janus bridge, all only on `url`'s site when given. It never sets `fides_overrides.fides_string`,
 * which leaves FidesJS's GPP signal `not ready`. Once consent is cleared it only deletes the cookie. With no snapshot, the page's
 * cookies are left as they are.
 */
export function seedScript(
  snapshot: WebViewConsent | null,
  { disablePageSaves, url }: { disablePageSaves: boolean; url?: string },
): string {
  const parts: string[] = [];
  if (snapshot) {
    parts.push(
      unlessPageIsNewer(
        snapshot.updatedAt,
        cookieScript(encodedConsentCookie(snapshot)),
      ),
    );
  }
  if (disablePageSaves) {
    parts.push(DISABLE_SAVES_SCRIPT);
  }
  // The bridge bundle ends in the `true;` react-native-webview expects.
  parts.push(JANUS_WEBVIEW_BRIDGE);
  const script = parts.join("\n");
  return url ? onlyOnSiteOf(url, script) : script;
}
