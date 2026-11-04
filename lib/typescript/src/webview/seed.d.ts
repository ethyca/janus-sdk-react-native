import type { ConsentValues, WebViewConsent } from "../types.js";
/** The consent the user chose, without the notices Janus only reports because they don't apply. */
export declare function chosenConsent(snapshot: WebViewConsent): ConsentValues;
/**
 * The `fides_consent` cookie FidesJS would have saved for the app's consent, or null when the
 * user hasn't given any, so the page has no cookie at all.
 */
export declare function consentCookie(snapshot: WebViewConsent, now?: Date): Record<string, unknown> | null;
/** `consentCookie` as the cookie's value, encoded as FidesJS writes it. */
export declare function encodedConsentCookie(snapshot: WebViewConsent): string | null;
/**
 * Page script. It deletes every fides_consent cookie the page can see, then writes
 * `encodedValue`, if given, with the same domain rule as Janus.saveCookie in the shared
 * consent.js: FidesJS saves at the broadest domain the browser accepts and reads the first
 * match, so a host-only cookie would lose to one the page saved earlier.
 */
export declare function cookieScript(encodedValue: string | null): string;
/**
 * Whether a frame at `frameUrl` is on `seededUrl`'s site, the registrable domain the seed runs
 * on. Without the browser's public suffix list, the site is the seeded host's last two labels,
 * or three under a country-code second level such as co.uk, so a seeded host under a suffix
 * this misses (github.io) trusts that whole suffix. Localhost and IP hosts match only
 * themselves. A seeded URL with no host trusts every frame.
 */
export declare function isOnSeededSite(frameUrl: string | undefined, seededUrl: string): boolean;
/**
 * The page's `sessionStorage` key for when the newest app consent it holds was given, in
 * milliseconds. A push or a reset sets it.
 */
export declare const PAGE_CONSENT_AT_KEY = "janus_app_consent_at";
/**
 * The script for `injectedJavaScriptBeforeContentLoaded`: seeds the app's consent into the
 * page's `fides_consent` cookie, optionally disables the page's own saves, and installs the
 * Janus bridge, all only on `url`'s site when given. It never sets `fides_overrides.fides_string`,
 * which leaves FidesJS's GPP signal `not ready`. Once consent is cleared it only deletes the cookie. With no snapshot, the page's
 * cookies are left as they are.
 */
export declare function seedScript(snapshot: WebViewConsent | null, { disablePageSaves, url }: {
    disablePageSaves: boolean;
    url?: string;
}): string;
//# sourceMappingURL=seed.d.ts.map