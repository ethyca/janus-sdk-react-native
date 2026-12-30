import type { AgeBracket, ConsentValues, WebViewConsent } from "../types.js";
import type { PageResetState } from "./seed.js";
/**
 * The script for `injectJavaScript` that sends the app's consent into a page through the Janus
 * bridge's `UpdateConsent` message, as the native SDKs do, so the page keeps the TC string.
 * It waits until FidesJS has dispatched FidesReady, or FidesInitialized on builds without
 * FidesReady, and logs to the app when the page has no bridge.
 */
export declare function updateConsentScript(snapshot: WebViewConsent): string;
/**
 * The script for `injectJavaScript` that starts a page again from `snapshot`, once the app's
 * consent is cleared or its identity (the device ID or the linked external ID) changes, as at
 * sign-in, an account switch or sign-out. The page gets `snapshot`'s cookie, or none when it
 * holds neither consent nor a linked ID, and reloads. The bridge's `UpdateConsent` can't do
 * this: the page merges it into its own consent, FidesJS keeps the identity in memory, and
 * `Fides.init()` rebuilds the TC string from the experience in memory. The reloaded page starts
 * from `state`'s bracket, opt-outs and locks even if the WebView still has the seed from
 * before the change. A page without the bridge is left alone and the app is told, and a page on
 * another site than the one seeded is left alone without a word; its next load on the seeded site
 * takes the rebuilt seed.
 */
export declare function restartPageScript(snapshot: WebViewConsent, state: PageResetState): string;
/**
 * The script for `injectJavaScript` that gives an open page a new age bracket. A page that
 * already has the age signal script updates it, re-initializing FidesJS only for a new value;
 * one that started without a bracket installs it and re-initializes FidesJS if it has already
 * read its overrides. Pages without the Janus bridge, such as another site, are left alone.
 */
export declare function updateAgeSignalScript(signal: AgeBracket | null): string;
/**
 * The script for `injectJavaScript` that gives an open page the notices the app has locked now,
 * re-initializing FidesJS only when they changed. Pages without the Janus bridge are left alone.
 */
export declare function updateDisabledNoticesScript(noticeKeys: string[]): string;
/**
 * The script for `injectJavaScript` that gives an open page the app's unsaved opt-outs, such as
 * the age signal's, without a reload: later FidesJS inits use them, and a page whose FidesJS has
 * initialized applies them now through the bridge's `applyAgeSignalOptOuts`, in memory, or as
 * `age_signal` on a page that holds a saved choice. A page without the bridge is left alone.
 */
export declare function updateUnsavedConsentScript(values: ConsentValues): string;
//# sourceMappingURL=push.d.ts.map