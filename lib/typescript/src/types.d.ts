/** The format of consent values returned by `Janus.consent`. */
export declare const ConsentFlagType: {
    /** Consent values are booleans. */
    readonly boolean: "boolean";
    /** Consent values are consent mechanism strings, such as "opt_in" or "opt_out". */
    readonly consentMechanism: "consentMechanism";
};
export type ConsentFlagType = (typeof ConsentFlagType)[keyof typeof ConsentFlagType];
/** How notices that don't apply to the user are handled in consent objects. */
export declare const ConsentNonApplicableFlagMode: {
    /** Non-applicable notices are left out of the consent object. */
    readonly omit: "omit";
    /** Non-applicable notices are included with appropriate values. */
    readonly include: "include";
};
export type ConsentNonApplicableFlagMode = (typeof ConsentNonApplicableFlagMode)[keyof typeof ConsentNonApplicableFlagMode];
/** How consent was collected. Mirrors `ConsentMethod` in the iOS and Android SDKs. */
export declare const ConsentMethod: {
    /** The user saved their preferences. */
    readonly save: "save";
    /** The user accepted (opted in). */
    readonly accept: "accept";
    /** The user rejected (opted out). */
    readonly reject: "reject";
    /** The user acknowledged a notice, typically an informational one. */
    readonly acknowledge: "acknowledge";
    /** The user dismissed the experience without making explicit choices. */
    readonly dismiss: "dismiss";
    /** FidesJS set consent, for example from a FidesUpdated web view event. */
    readonly fidesJsUpdate: "fides_js_update";
    /** Consent was carried over from before Janus, such as the app's own "Do Not Sell" setting. */
    readonly externalProvider: "external_provider";
    /** The method wasn't specified or isn't known. */
    readonly unknown: "unknown";
    /** The method could not be determined. */
    readonly error: "error";
    /** Consent was pre-set to opt out because Apple ATT permission was denied. iOS only. */
    readonly attDenied: "att_denied";
    /** Janus opted the notice out because the user's age bracket is under 16. */
    readonly ageSignal: "age_signal";
    /** The app recorded a parent's opt-in for a child under 13. */
    readonly parentalConsent: "parental_consent";
};
export type ConsentMethod = (typeof ConsentMethod)[keyof typeof ConsentMethod];
/** The user's age bracket. Mirrors `AgeBracket` in the iOS and Android SDKs. */
export declare const AgeBracket: {
    readonly under13: "under13";
    readonly age13To15: "age13To15";
    readonly age16To17: "age16To17";
    readonly adult: "adult";
    readonly unknown: "unknown";
};
export type AgeBracket = (typeof AgeBracket)[keyof typeof AgeBracket];
/** Event types emitted by the Janus SDK. Each lists the keys its `detail` carries, if any. */
export declare const JanusEventType: {
    /** The privacy experience was shown to the user. */
    readonly experienceShown: "experienceShown";
    /** The user interacted with the privacy experience. Detail: `interaction`, notice keys to values. */
    readonly experienceInteraction: "experienceInteraction";
    /**
     * The privacy experience was closed. Detail: `closeMethod`. A TCF experience that never
     * became usable reports `load_failed` (the page failed to load, or loaded without fides.js)
     * or `load_timeout` (nothing settled the load within 30 seconds).
     */
    readonly experienceClosed: "experienceClosed";
    /** The user's selection is being saved. Detail: `consent`, the values being saved. */
    readonly experienceSelectionUpdating: "experienceSelectionUpdating";
    /**
     * The user's selection has been saved. Detail: `consent` and `fidesString`, as now stored.
     * `fidesString` is the app's own string; seed pages from `Janus.webViewConsent` or
     * `useJanusWebView` instead, since a page builds its own GPP part.
     */
    readonly experienceSelectionUpdated: "experienceSelectionUpdated";
    /** Fides is initializing in a web view. */
    readonly webviewFidesInitializing: "webviewFidesInitializing";
    /** Fides has been initialized in a web view. Detail: `shouldShowExperience`. */
    readonly webviewFidesInitialized: "webviewFidesInitialized";
    /** The Fides UI has been shown in a web view. */
    readonly webviewFidesUIShown: "webviewFidesUIShown";
    /** The Fides UI has changed in a web view. Detail: `interaction`. */
    readonly webviewFidesUIChanged: "webviewFidesUIChanged";
    /** The Fides modal has been closed in a web view. Detail: `consentMethod`. */
    readonly webviewFidesModalClosed: "webviewFidesModalClosed";
    /** Fides is updating in a web view. Detail: `consent`. */
    readonly webviewFidesUpdating: "webviewFidesUpdating";
    /** Fides has been updated in a web view. */
    readonly webviewFidesUpdated: "webviewFidesUpdated";
    /** Consent has been updated from a web view. Detail: `consent` and `fidesString`. */
    readonly consentUpdatedFromWebView: "consentUpdatedFromWebView";
    /**
     * The age bracket Janus gives web views changed. No detail: read `ageSignal` from
     * `Janus.webViewConsent`.
     */
    readonly ageSignalUpdated: "ageSignalUpdated";
    /**
     * The list of locked notices changed. No detail: read `disabledNotices` from
     * `Janus.webViewConsent`.
     */
    readonly disabledNoticesUpdated: "disabledNoticesUpdated";
    /**
     * Janus wrote new `IABGPP_*` keys. It fires whenever Janus writes them, including at
     * launch and, with Enable TC string on in the GPP settings, in a TCF experience. No
     * detail: read `Janus.getIABGPPValues()` or `Janus.fidesString`.
     */
    readonly gppKeysUpdated: "gppKeysUpdated";
    /** An event type this version of the package doesn't know about. */
    readonly unknown: "unknown";
};
export type JanusEventType = (typeof JanusEventType)[keyof typeof JanusEventType];
/** Log levels, from most to least verbose. */
export declare const LogLevel: {
    readonly verbose: "verbose";
    readonly debug: "debug";
    readonly info: "info";
    readonly warning: "warning";
    readonly error: "error";
};
export type LogLevel = (typeof LogLevel)[keyof typeof LogLevel];
/** Configuration for `Janus.initialize`. Only `apiHost` is required. */
export interface JanusConfiguration {
    /** The base URL of the Fides API. */
    apiHost: string;
    /** The privacy center host. Defaults to "". */
    privacyCenterHost?: string;
    /** The property identifier for this app. Defaults to "". */
    propertyId?: string;
    /** Whether to look up the user's region from their IP address. Defaults to true. */
    ipLocation?: boolean;
    /** The region code to use if IP location is off or fails, such as "US-CA". Defaults to "". */
    region?: string;
    /** Whether to map Janus events to FidesJS events in web views. Defaults to true. */
    fidesEvents?: boolean;
    /** Whether to show the privacy experience automatically after initialization. Defaults to true. */
    autoShowExperience?: boolean;
    /** Whether to save user preferences to Fides through the privacy-preferences API. Defaults to true. */
    saveUserPreferencesToFides?: boolean;
    /** Whether to save served notices to Fides through the notices-served API. Defaults to true. */
    saveNoticesServedToFides?: boolean;
    /** The format of consent values returned by `Janus.consent`. Defaults to `boolean`. */
    consentFlagType?: ConsentFlagType;
    /** How non-applicable notices are handled in consent objects. Defaults to `omit`. */
    consentNonApplicableFlagMode?: ConsentNonApplicableFlagMode;
    /**
     * Whether Janus requests Apple ATT permission before showing the experience, and
     * locks non-exempt notices when the user denies it. Defaults to false. iOS only; ignored
     * on Android. The app's Info.plist needs `NSUserTrackingUsageDescription`.
     */
    enableAtt?: boolean;
    /**
     * Whether Janus shows `banner_and_modal` experiences as a compact banner, with Reject
     * All, Accept All and Manage preferences, before the full modal. Defaults to false.
     */
    enableBannerMode?: boolean;
    /**
     * Whether Janus reads the user's age bracket from the app store during initialization
     * (Apple Declared Age Range, Google Play Age Signals). Defaults to false. On iOS the app
     * needs the `com.apple.developer.declared-age-range` entitlement; on Android it needs the
     * `com.google.android.play:age-signals` dependency. With Expo, the config plugin's
     * `enableAgeSignal` option adds both.
     */
    enableAgeSignal?: boolean;
    /** An age bracket the app already knows; it takes precedence over the app store signal. */
    ageBracket?: AgeBracket | null;
    /**
     * Whether a signed-in person's notice choices sync across their devices and the web, as
     * FidesJS does with `fides_consent_sync`. With it on, `setExternalId` links the device to the
     * person and `clearIdentity` starts it again at sign-out. Defaults to false.
     */
    consentSync?: boolean;
    /**
     * Keys of notices the user can't change in the Janus banner and modal, or in `useJanusWebView`
     * pages. Left out or null, it keeps the list set earlier with `Janus.setDisabledNotices`.
     */
    disabledNotices?: string[] | null;
}
/**
 * Notice keys to consent values. Values are booleans, or consent mechanism strings
 * when `consentFlagType` is `consentMechanism`.
 */
export type ConsentValues = Record<string, boolean | string>;
export interface ConsentMetadata {
    /** When consent was first stored, or null if it hasn't been. */
    createdAt: Date | null;
    /** When consent was last updated, or null if it hasn't been. */
    updatedAt: Date | null;
    /** How the stored consent was collected, or null if none is stored. */
    consentMethod: ConsentMethod | null;
    /** The version hash of the experience the consent was given against. */
    versionHash: string | null;
    /**
     * When the person last made a choice (accept, reject, save or acknowledge), or null. Set only
     * with `consentSync` on.
     */
    consentChangedAt: Date | null;
}
/** Everything a web view running FidesJS needs to start from the app's consent. */
export interface WebViewConsent extends ConsentMetadata {
    consent: ConsentValues;
    /** The Fides string, or an empty string if none is stored. */
    fidesString: string;
    /**
     * The `fides_user_device_id` the native SDK sends to Fides. Reading it creates one when
     * none is stored, and replaces it once it's a year old.
     */
    fidesUserDeviceId: string;
    /**
     * The external ID the device's consent is linked to, which a page gets as its `external_id`,
     * or null with `consentSync` off or nothing linked.
     */
    linkedExternalId: string | null;
    /**
     * The notices the current experience doesn't apply in this region. With
     * `consentNonApplicableFlagMode: "include"`, `consent` reports these as given although the user
     * never saw them. Empty before an experience loads.
     */
    nonApplicableNoticeKeys: string[];
    /**
     * The age bracket the native SDK gives its own web views, for FidesJS's `fides_age_signal`
     * option, or null while the age signal is off.
     */
    ageSignal: AgeBracket | null;
    /**
     * The notices locked with `setDisabledNotices`, for FidesJS's `fides_disabled_notices` option.
     */
    disabledNotices: string[];
}
/** A summary of the privacy experience Janus loaded. */
export interface PrivacyExperience {
    id: string | null;
    createdAt: Date | null;
    updatedAt: Date | null;
    region: string | null;
    isTCFExperience: boolean;
}
/** The result of an IP address location lookup. */
export interface IPLocation {
    /** The ISO 3166-2 region code, such as "US-CA". */
    region: string | null;
    /** The ISO 3166-1 country code, such as "US". */
    country: string | null;
    location: string | null;
    ip: string | null;
}
/** IAB TCF keys (such as `IABTCF_TCString`) to the values stored on the device. */
export type IABTCFValues = Record<string, string | number>;
/** IAB GPP keys (such as `IABGPP_HDR_GppString`) to the values stored on the device. */
export type IABGPPValues = Record<string, string | number>;
/** What `Janus.applyConsentString` did with a string. */
export declare const ApplyConsentStringOutcome: {
    /**
     * The decoded choices were stored. `clampedNoticeKeys` names the notices stored other than
     * as decoded, such as an opt-in the age signal kept opted out.
     */
    readonly applied: "applied";
    /** The decoded choices equal stored consent, so nothing was stored. */
    readonly unchanged: "unchanged";
    /**
     * Nothing was stored: a decision, a clear or a new experience came while the string was
     * decoded, or the consent engine failed or was unavailable. A dismissed banner is not a
     * decision, so the implied consent it stores does not discard the string.
     */
    readonly discarded: "discarded";
    /**
     * Nothing was stored: the string has no GPP part this experience can read, or no notice
     * experience is loaded.
     */
    readonly invalid: "invalid";
    /** An outcome this version of the package doesn't know about. */
    readonly unknown: "unknown";
};
export type ApplyConsentStringOutcome = (typeof ApplyConsentStringOutcome)[keyof typeof ApplyConsentStringOutcome];
export interface ApplyConsentStringResult {
    outcome: ApplyConsentStringOutcome;
    /** The notices whose decoded value wasn't stored as decoded. Empty unless `applied`. */
    clampedNoticeKeys: string[];
}
export interface SetConsentOptions {
    /** Notice keys to consent values. */
    values: Record<string, boolean>;
    /** A Fides string, for TCF use cases. */
    fidesString?: string;
    /** How consent was collected. Stored as `unknown` when left out. */
    consentMethod?: ConsentMethod;
    /**
     * Whether to save the consent to Fides through the privacy-preferences API. Defaults
     * to false. Does nothing when no privacy experience is loaded.
     */
    saveToFides?: boolean;
}
export interface CarryOverUSPrivacyOptOutOptions {
    /** The notice to opt the user out of. Defaults to `data_sales_and_sharing`. */
    noticeKey?: string;
    /**
     * The US Privacy string to carry over. Defaults to `IABUSPrivacy_String` from the
     * device, as `Janus.getUSPrivacyString` reads it. Pass it when the app stored it
     * somewhere else.
     */
    usPrivacyString?: string | null;
}
/** What `Janus.carryOverUSPrivacyOptOut` did. */
export declare const USPrivacyCarryOverResult: {
    /** The user had opted out of sale, so Janus now has them opted out of the notice. */
    readonly optedOut: "optedOut";
    /** Janus already has a value for the notice, which always wins, so nothing changed. */
    readonly consentExists: "consentExists";
    /** No privacy experience is loaded, so nothing changed. Try again on a later launch. */
    readonly noExperience: "noExperience";
    /** The string doesn't say the user opted out of sale, so the experience's defaults apply. */
    readonly notOptedOut: "notOptedOut";
    /**
     * There's no valid US Privacy string, or it marks the opt-out as not applicable, so the
     * experience's defaults apply.
     */
    readonly noUSPrivacyString: "noUSPrivacyString";
};
export type USPrivacyCarryOverResult = (typeof USPrivacyCarryOverResult)[keyof typeof USPrivacyCarryOverResult];
/** An event from the Janus SDK. */
export interface JanusEvent {
    eventType: JanusEventType;
    /** Event details, when the event has any. */
    detail?: Record<string, unknown>;
}
export type JanusEventListener = (event: JanusEvent) => void;
/** Returned by `Janus.addConsentEventListener`. */
export interface JanusEventSubscription {
    /** Stops delivering events to the listener. */
    remove(): void;
}
/** Receives log lines from the native Janus SDKs. */
export interface JanusLogger {
    log(message: string, level: LogLevel, metadata?: Record<string, string>): void;
}
/** Error codes that `Janus` calls reject with. */
export declare const JanusErrorCode: {
    /** The native module isn't linked into the app. */
    readonly notLinked: "NOT_LINKED";
    /** A call was made with missing or invalid arguments. */
    readonly invalidArgs: "INVALID_ARGS";
    /** `initialize` failed. */
    readonly initError: "INIT_ERROR";
    /** There was no view controller (iOS) or activity (Android) to show the experience from. */
    readonly noPresenter: "NO_PRESENTER";
    /** Showing the experience failed. */
    readonly showExperienceError: "SHOW_EXPERIENCE_ERROR";
    /** The IP address location lookup failed. */
    readonly locationError: "LOCATION_ERROR";
    /** Any other native failure. */
    readonly unexpected: "UNEXPECTED_ERROR";
};
export type JanusErrorCode = (typeof JanusErrorCode)[keyof typeof JanusErrorCode];
//# sourceMappingURL=types.d.ts.map