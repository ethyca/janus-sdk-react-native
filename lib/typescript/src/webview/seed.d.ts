import type { AgeBracket, ConsentValues, WebViewConsent } from "../types.js";
/** The consent the user chose, without the notices Janus only reports because they don't apply. */
export declare function chosenConsent(snapshot: WebViewConsent): ConsentValues;
/** The identity a page was seeded with, to tell when the device ID or the linked ID changes. */
export declare function pageIdentityKey(snapshot: WebViewConsent): string;
/** What a page takes besides the locked notices: a change to those alone leaves its consent be. */
export declare function pageConsentKey(snapshot: WebViewConsent): string;
/**
 * The `fides_consent` cookie FidesJS would have saved for the app's consent, or null when the
 * user hasn't given any.
 */
export declare function consentCookie(snapshot: WebViewConsent, now?: Date): Record<string, unknown> | null;
/**
 * The cookie a page starts from, encoded as FidesJS writes it: `consentCookie`, or with no
 * consent on a linked device, one with only the identity. Null when the page gets no cookie.
 */
export declare function encodedConsentCookie(snapshot: WebViewConsent): string | null;
/**
 * Page script. It deletes every fides_consent cookie the page can see, then writes
 * `encodedValue`, if given, with the same domain rule as Janus.saveCookie in the shared
 * consent.js: FidesJS saves at the broadest domain the browser accepts and reads the first
 * match, so a host-only cookie would lose to one the page saved earlier.
 */
export declare function cookieScript(encodedValue: string | null): string;
/**
 * Page script that installs `signal` as FidesJS's `fides_age_signal` override, as the native
 * SDKs do for their own web views. It writes the override only once FidesJS is on the page
 * (FidesJS fires FidesInitializing before it reads its overrides), so a page without FidesJS
 * never gets the bracket, and it does nothing in embedded frames. It also installs
 * `window.Janus.updateFidesAgeSignal`, which re-initializes FidesJS with a new value.
 */
export declare function installAgeSignalScript(signal: AgeBracket | null): string;
/**
 * Page script that adds the notices the app locked to FidesJS's `fides_disabled_notices` override
 * each time FidesJS initializes, so its screens show them disabled. The page's own locks, from its
 * overrides, its cookie or its FidesJS configuration, are kept, and unlocking takes away only the
 * app's. A page without FidesJS and embedded frames never get the list. Only plain notice keys are
 * passed. It installs `window.Janus.updateDisabledNotices`, which re-initializes FidesJS with a new
 * list.
 */
export declare function installDisabledNoticesScript(noticeKeys: string[]): string;
/** The keys FidesJS can take in a comma-separated list, in a fixed order. */
export declare function plainKeys(noticeKeys: string[]): string[];
/**
 * Whether a frame at `frameUrl` is on `seededUrl`'s site, the registrable domain the seed runs
 * on. Without the browser's public suffix list, the site is the seeded host's last two labels,
 * or three under a country-code second level such as co.uk, so a seeded host under a suffix
 * this misses (github.io) trusts that whole suffix. Localhost and IP hosts match only
 * themselves. A seeded URL with no host trusts every frame.
 */
export declare function isOnSeededSite(frameUrl: string | undefined, seededUrl: string): boolean;
export declare function onlyOnSiteOf(url: string, script: string): string;
/**
 * The page's `sessionStorage` key for when the newest app consent it holds was given, in
 * milliseconds. A push or a reset sets it.
 */
export declare const PAGE_CONSENT_AT_KEY = "janus_app_consent_at";
/**
 * The page's `sessionStorage` key for the identity the app last gave it, as
 * `{ identity: pageIdentityKey, at: milliseconds }`. A push, a reset or a restart sets it.
 */
export declare const PAGE_IDENTITY_KEY = "janus_app_identity";
/**
 * The notices the app holds off without the user having saved a choice, which are Janus's own
 * opt-outs, such as the age signal's. The cookie carries only a saved choice, and without a
 * bracket FidesJS shows its defaults, so the page learns these only from `unsavedConsentScript`.
 */
export declare function unsavedOptOuts(snapshot: WebViewConsent): ConsentValues;
/**
 * Page script. Each time FidesJS initializes, a re-init after a bracket change included, it passes
 * `values` as FidesJS's `fides_unsaved_opt_outs` (removing the option when there are none), which FidesJS turns off in memory before
 * anything reads them and ignores once the user has saved a choice. FidesJS without that option
 * gets them after `FidesInitialized` through the bridge instead, which applies them in memory, or
 * saves them as `age_signal` on a page that already holds a saved choice. Only plain notice keys
 * are passed, since FidesJS rejects the whole list otherwise. It installs
 * `window.Janus.updateUnsavedOptOuts`, which replaces the values later inits use.
 */
export declare function unsavedConsentScript(values: ConsentValues): string;
/** The opt-outs as FidesJS's comma-separated `fides_unsaved_opt_outs`. */
export declare function unsavedOptOutKeys(values: ConsentValues): string;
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
export declare const PAGE_RESET_STATE_KEY = "janus_app_reset_state";
/** Page script that leaves `state` for the next load of the page, when it has storage. */
export declare function recordResetStateScript(state: PageResetState): string;
/**
 * The script for `injectedJavaScriptBeforeContentLoaded`: seeds the app's consent into the
 * page's `fides_consent` cookie, optionally disables the page's own saves, passes FidesJS the
 * age bracket, unsaved opt-outs and locked notices the app applies (or those a reset left for the
 * page), and installs the Janus bridge, all only on `url`'s site when given. It never sets
 * `fides_overrides.fides_string`, which leaves FidesJS's GPP signal `not ready`. Once consent is
 * cleared it only deletes the cookie. With no snapshot, the page's cookies are left as they are.
 */
export declare function seedScript(snapshot: WebViewConsent | null, { disablePageSaves, url, ageSignal, unsavedConsent, disabledNotices, }: {
    disablePageSaves: boolean;
    url?: string;
    ageSignal?: AgeBracket | null;
    unsavedConsent?: ConsentValues;
    disabledNotices?: string[];
}): string;
//# sourceMappingURL=seed.d.ts.map