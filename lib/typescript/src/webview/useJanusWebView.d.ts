import type { ComponentRef, RefObject } from "react";
import type WebView from "react-native-webview";
import type { WebViewMessageEvent } from "react-native-webview";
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
    source: {
        uri: string;
    };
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
/** Every web view the hook has mounted, to the url it loads. */
export declare function mountedJanusWebViews(): ReadonlyMap<WebViewRef, string>;
/**
 * Brings every mounted page up to the app's consent: rewrites its cookie on Android, rebuilds
 * its seed so a reload starts from it, and pushes it into the page, or, with `reset` after
 * `clearConsent`, resets the page. Calls made while one runs share the next run, so a burst of
 * changes reaches each page once, with the last state, and a reset asked for in the burst still
 * happens. Never rejects.
 */
export declare function syncMountedWebViews({ reset, }?: {
    reset?: boolean;
}): Promise<void>;
/**
 * Shows a page running FidesJS with the app's consent. Spread `webViewProps` on a
 * `react-native-webview` `WebView` once `ready` is true. The page starts from the app's
 * consent and `fides_user_device_id`, and its FidesJS events reach `addConsentEventListener`
 * as `webviewFides*` events. When the app's consent changes, the page gets it without a reload,
 * and a reload starts from it; once it's cleared, the page's FidesJS starts again with no
 * consent. Sync is one way: a choice made in the page isn't applied to the app's consent.
 */
export declare function useJanusWebView({ url, disablePageSaves, onMessage, }: UseJanusWebViewOptions): UseJanusWebViewResult;
export {};
//# sourceMappingURL=useJanusWebView.d.ts.map