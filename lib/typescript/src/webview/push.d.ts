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
 * The script for `injectJavaScript` that resets a page once the app's consent is cleared: it
 * deletes the page's consent cookie and reloads the page, which then starts with no consent.
 * The bridge's `UpdateConsent` can't do this, because the page merges it into its own consent,
 * and neither can `Fides.init()`, which rebuilds the TC string from the experience in memory.
 * Given `state`, the reloaded page starts from that age bracket and those unsaved opt-outs even
 * if the WebView still has the seed from before the change. A page without the bridge, such as
 * another site the user went on to, is left alone and the app is told.
 */
export declare function resetConsentScript(state?: PageResetState): string;
/**
 * The script for `injectJavaScript` that gives an open page a new age bracket. A page that
 * already has the age signal script updates it, re-initializing FidesJS only for a new value;
 * one that started without a bracket installs it and re-initializes FidesJS if it has already
 * read its overrides. Pages without the Janus bridge, such as another site, are left alone.
 */
export declare function updateAgeSignalScript(signal: AgeBracket | null): string;
/**
 * The script for `injectJavaScript` that gives an open page the app's unsaved opt-outs, such as
 * the age signal's, without a reload: later FidesJS inits use them, and a page whose FidesJS has
 * initialized applies them now through the bridge's `applyAgeSignalOptOuts`, in memory, or as
 * `age_signal` on a page that holds a saved choice. A page without the bridge is left alone.
 */
export declare function updateUnsavedConsentScript(values: ConsentValues): string;
//# sourceMappingURL=push.d.ts.map