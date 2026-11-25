import { USPrivacyCarryOverResult } from "./types.js";
import type { AgeBracket, CarryOverUSPrivacyOptOutOptions, ConsentMetadata, ConsentValues, IABTCFValues, IPLocation, JanusConfiguration, JanusEventListener, JanusEventSubscription, JanusLogger, PrivacyExperience, SetConsentOptions, WebViewConsent } from "./types.js";
export * from "./types.js";
export { parseJanusEventType } from "./convert.js";
export { parseUSPrivacyOptOut } from "./usPrivacy.js";
export { JanusError } from "./runtime.js";
export { JANUS_WEBVIEW_BRIDGE } from "./generated/webviewBridge.js";
export { useJanusWebView } from "./webview/useJanusWebView.js";
export type { UseJanusWebViewOptions, UseJanusWebViewResult, } from "./webview/useJanusWebView.js";
/** Writes native log lines to the JavaScript console. */
export declare const consoleLogger: JanusLogger;
/**
 * The Janus SDK. Wraps the native Janus SDKs for iOS and Android.
 *
 * Every call that returns a promise rejects with a `JanusError`.
 */
export declare const Janus: Readonly<{
    /**
     * Initializes Janus. Call this before anything else. Pages already showing through
     * `useJanusWebView` are brought up to the consent it loads; with one mounted on Android it
     * resolves once their cookies are rewritten, which waits for a cookie write in progress.
     *
     * Rejects with `INIT_ERROR` if initialization fails.
     */
    initialize(config: JanusConfiguration): Promise<void>;
    /**
     * Shows the privacy experience. Rejects with `NO_PRESENTER` when there's no view
     * controller (iOS) or activity (Android) to show it from.
     */
    showExperience(): Promise<void>;
    /**
     * The current consent values. Values are booleans, or consent mechanism strings when
     * `consentFlagType` is `consentMechanism`.
     */
    readonly consent: Promise<ConsentValues>;
    /**
     * The same values as `consent`, kept for parity with the Flutter wrapper. The native
     * SDKs keep their boolean-only view internal, so this can't return it.
     */
    readonly internalConsent: Promise<ConsentValues>;
    /** When consent was created and last updated, and how it was collected. */
    readonly consentMetadata: Promise<ConsentMetadata>;
    /** The Fides string representation of consent. */
    readonly fidesString: Promise<string>;
    /**
     * The consent, Fides string, consent metadata and `fides_user_device_id` in one read,
     * for seeding a web view that runs FidesJS. Creates the device ID if none is stored.
     * Before `initialize`, Android rejects with `UNEXPECTED_ERROR`, like the other consent getters,
     * while iOS resolves with whatever consent is stored and still creates the device ID.
     */
    readonly webViewConsent: Promise<WebViewConsent>;
    /** Whether a valid privacy experience is available. */
    readonly hasExperience: Promise<boolean>;
    /** Whether the privacy experience should be shown. */
    readonly shouldShowExperience: Promise<boolean>;
    /** The current privacy experience, or null if none is loaded. */
    readonly currentExperience: Promise<PrivacyExperience | null>;
    /** Whether the current privacy experience is a TCF experience. */
    readonly isTCFExperience: Promise<boolean>;
    /**
     * The region Janus is using: the one from the configuration, the one found by IP
     * location, or a fallback.
     */
    readonly region: Promise<string>;
    /**
     * The IAB TCF values (such as `IABTCF_TCString`) stored in the platform's default
     * storage: UserDefaults on iOS, the default SharedPreferences on Android.
     */
    getIABTCFValues(): Promise<IABTCFValues>;
    /**
     * The IAB US Privacy string (`IABUSPrivacy_String`) stored in the platform's default
     * storage: UserDefaults on iOS, the default SharedPreferences on Android. Null when
     * nothing stored it.
     */
    getUSPrivacyString(): Promise<string | null>;
    /**
     * Carries a "Do Not Sell" opt-out that the app recorded before Janus, in the US Privacy
     * string, into Janus consent. It opts the user out of `noticeKey` and saves that to
     * Fides with the `externalProvider` consent method.
     *
     * Call it after `initialize` resolves and before `showExperience`, so the experience
     * shows the earlier choice. Stored Janus consent always wins, so once Janus has a
     * value for `noticeKey` this does nothing, and it's safe to call on every launch.
     */
    carryOverUSPrivacyOptOut({ noticeKey, usPrivacyString, }?: CarryOverUSPrivacyOptOutOptions): Promise<USPrivacyCarryOverResult>;
    /**
     * Clears all consent data, and the consent metadata when `clearMetadata` is true. With a
     * page mounted through `useJanusWebView` on Android, it resolves once the page's cookie is
     * cleared, which waits for a cookie write in progress.
     */
    clearConsent({ clearMetadata, }?: {
        clearMetadata?: boolean;
    }): Promise<void>;
    /**
     * Sets consent from outside the native privacy experience, for example to sync with a
     * web view running FidesJS or to carry over consent stored by an earlier version of
     * the app.
     */
    setConsent({ values, fidesString, consentMethod, saveToFides, }: SetConsentOptions): Promise<void>;
    /**
     * Sets the app's own user ID, which Fides links to every later consent record. Call it
     * after the user logs in, and pass null on logout.
     */
    setExternalId(externalId: string | null): Promise<void>;
    /**
     * Sets the user's age bracket, for apps that already know it. It takes precedence over
     * the app store signal. Call it before showing an experience.
     */
    setAgeSignal(ageBracket: AgeBracket): Promise<void>;
    /** Looks up the user's region from their IP address. Rejects with `LOCATION_ERROR` on failure. */
    getLocationByIPAddress(): Promise<IPLocation>;
    /**
     * Calls `listener` with each Janus event until the subscription is removed. Throws a
     * `JanusError` with `NOT_LINKED` if the native module isn't linked.
     */
    addConsentEventListener(listener: JanusEventListener): JanusEventSubscription;
    /** Removes a listener added with `addConsentEventListener`. */
    removeConsentEventListener(subscription: JanusEventSubscription): void;
    /**
     * Sends native log lines to `newLogger`, such as `consoleLogger`. Pass null to stop.
     * Nothing is forwarded until a logger is set.
     */
    setLogger(newLogger: JanusLogger | null): Promise<void>;
}>;
export type JanusApi = typeof Janus;
//# sourceMappingURL=index.d.ts.map