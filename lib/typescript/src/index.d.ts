import { USPrivacyCarryOverResult } from "./types.js";
import type { AgeBracket, ApplyConsentStringResult, CarryOverUSPrivacyOptOutOptions, ConsentMetadata, ConsentValues, IABGPPValues, IABTCFValues, IPLocation, JanusConfiguration, JanusEventListener, JanusEventSubscription, JanusLogger, PrivacyExperience, SetConsentOptions, WebViewConsent } from "./types.js";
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
    /**
     * The Fides string representation of consent: the app's own string, GPP part included. To seed
     * a page, use `webViewConsent`, whose string leaves out the GPP part the page builds itself.
     */
    readonly fidesString: Promise<string>;
    /**
     * The consent, Fides string, consent metadata and `fides_user_device_id` in one read,
     * for seeding a web view that runs FidesJS. Creates the device ID if none is stored.
     * Outside a TCF experience the Fides string's GPP part is empty, since a page builds its own.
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
     * The IAB GPP values (such as `IABGPP_HDR_GppString`) on the device. In a notice experience
     * with GPP enabled, Janus writes them at launch (the defaults, for a user who has not chosen)
     * and after each change of choices; read them again on `gppKeysUpdated`. Empty when there are none. Android
     * reports none before `initialize`.
     */
    getIABGPPValues(): Promise<IABGPPValues>;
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
     * Applies the GPP part of a consent string from another source, such as a signed-in user's
     * choice saved on the app's server or another consent tool's `IABGPP_HDR_GppString`, to the
     * notice choices. Each notice the experience maps to a GPP field is set from the string,
     * other notices keep their values, and the choices are saved with the `externalProvider`
     * consent method. Janus then writes its own GPP string from the resulting choices.
     *
     * Pass only a string from a source the app trusts, and call this once rather than at every
     * launch: each call overrides what the user has chosen since. `fidesString` is a Fides string
     * (`TC,AC,GPP`) or a GPP string alone. Resolves with what was done once the string has been
     * applied or not.
     */
    applyConsentString(fidesString: string): Promise<ApplyConsentStringResult>;
    /**
     * Sets the app's own user ID, which Fides links to every later consent record. Call it
     * after the user logs in, and pass null on logout.
     *
     * With `consentSync` on, the first call that links the device to an ID sends the choices made
     * on it before, with the time they were made, and applies `fidesString`, the string the app's
     * backend read for this person from Fides' `current-privacy-preferences`. Where the device and
     * the string disagree the opt-out wins, and the string is stored on the device only. A later
     * call with the same ID ignores the string; a different ID, or null while an ID is linked, starts
     * the device again as `clearIdentity` does. Null with nothing linked changes nothing, so it is
     * safe to call on every launch. Pages showing through `useJanusWebView` reload with the person's
     * `external_id`, or with no consent after a new start. With `consentSync` off the pages are
     * left alone. With one mounted on Android, it resolves once their cookies are rewritten, which
     * waits for a cookie write in progress.
     */
    setExternalId(externalId: string | null, fidesString?: string | null): Promise<void>;
    /**
     * Starts the device again for the next person: clears consent and its metadata, the external
     * ID and the linked ID, and gives the device a new device ID. Call it when the person signs
     * out. Pages showing through `useJanusWebView` reload with no consent and no external ID.
     */
    clearIdentity(): Promise<void>;
    /**
     * Sets the user's age bracket, for apps that already know it. It takes precedence over
     * the app store signal. Call it before showing an experience.
     */
    setAgeSignal(ageBracket: AgeBracket): Promise<void>;
    /**
     * Locks notices so the user can't change them in the Janus banner and modal, or in pages shown
     * with `useJanusWebView`. A locked notice shows a disabled toggle and keeps its current value through every button, Accept All and Reject All
     * included. Each call replaces the whole list, and an empty list unlocks every notice.
     *
     * Locking doesn't opt the user out: call `setConsent` first, then this. Janus holds the list in
     * memory and clears it whenever it clears consent (`clearConsent`, `clearIdentity`, a sign-out, or
     * linking a different external ID), so set it again on each launch and for the next account.
     */
    setDisabledNotices(noticeKeys: string[]): Promise<void>;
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