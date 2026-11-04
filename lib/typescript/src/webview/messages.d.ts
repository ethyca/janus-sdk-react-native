/**
 * Handles a message from a page's `ReactNativeWebView.postMessage`. Returns false when it
 * isn't from the Janus bridge, so the caller can pass it on to the app. A bridge message from
 * a frame off the seeded site is dropped: any frame can post one, an ad's iframe included.
 */
export declare function handleWebViewMessage(raw: string, fromSeededSite?: boolean): boolean;
//# sourceMappingURL=messages.d.ts.map