import type { WebViewConsent } from "../types.js";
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
 * A page without the bridge, such as another site the user went on to, is left alone and the
 * app is told.
 */
export declare function resetConsentScript(): string;
//# sourceMappingURL=push.d.ts.map