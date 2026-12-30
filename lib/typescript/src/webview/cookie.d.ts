import type { EmitterSubscription } from "react-native";
import { LogLevel } from "../types.js";
import type { WebViewConsent } from "../types.js";
/**
 * Whether pages get the app's consent cookie from the native cookie store. Only on Android,
 * where react-native-webview can run the injected seed after the page's first script.
 */
export declare function seedsNatively(): boolean;
/** Logs `message` to the app's logger as a web view message. Never throws. */
export declare function log(message: string, level: LogLevel): void;
/**
 * Reads the app's consent for a page about to load `url`. On Android it also writes the
 * page's cookie to the native store; `stored` is whether that worked. Rejects when the
 * consent can't be read.
 */
export declare function readConsentForPage(url: string): Promise<{
    snapshot: WebViewConsent;
    stored: boolean;
}>;
/**
 * Reads the app's consent for pages already showing `urls`. On Android it also rewrites each
 * url's cookie, unless neither the consent changed nor `reset` is set, since the page may have
 * saved its own choice there; `stored` holds the urls whose write worked. Rejects when the
 * consent can't be read.
 */
export declare function readConsentForPages(urls: Iterable<string>, reset: boolean): Promise<{
    snapshot: WebViewConsent;
    stored: ReadonlySet<string>;
}>;
/** Calls `onChange` after each Janus event that follows a change to the app's consent. */
export declare function onConsentChanged(onChange: () => void): EmitterSubscription;
//# sourceMappingURL=cookie.d.ts.map