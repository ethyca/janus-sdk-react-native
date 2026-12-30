import { TurboModuleRegistry } from "react-native";
import type { CodegenTypes, TurboModule } from "react-native";

/**
 * Configuration as it crosses the bridge. `src/index.ts` fills in every default
 * before calling `initialize`, so native code never has to.
 */
export type NativeJanusConfiguration = {
  apiHost: string;
  privacyCenterHost: string;
  propertyId: string;
  ipLocation: boolean;
  region: string;
  fidesEvents: boolean;
  autoShowExperience: boolean;
  saveUserPreferencesToFides: boolean;
  saveNoticesServedToFides: boolean;
  consentFlagType: string;
  consentNonApplicableFlagMode: string;
  enableAtt: boolean;
  enableBannerMode: boolean;
  enableAgeSignal: boolean;
  ageBracket: string | null;
  consentSync: boolean;
  disabledNotices: string[] | null;
};

/** Timestamps are ISO 8601 strings on both platforms, or null when unset. */
export type NativeConsentMetadata = {
  createdAt: string | null;
  updatedAt: string | null;
  consentMethod: string | null;
  versionHash: string | null;
  consentChangedAt: string | null;
};

/** `getConsent`, `getFidesString` and `getConsentMetadata` in one read, plus the device ID. */
export type NativeWebViewConsent = {
  consent: CodegenTypes.UnsafeObject;
  fidesString: string;
  createdAt: string | null;
  updatedAt: string | null;
  consentMethod: string | null;
  versionHash: string | null;
  consentChangedAt: string | null;
  fidesUserDeviceId: string;
  /** Native `Janus.linkedExternalId`: null with consent sync off or nothing linked. */
  linkedExternalId: string | null;
  nonApplicableNoticeKeys: string[];
  ageSignal: string | null;
  disabledNotices: string[];
  /** Whether the current experience is a TCF one. */
  isTCFExperience: boolean;
};

/** `outcome` is one of the `ApplyConsentStringOutcome` values in `src/types.ts`. */
export type NativeApplyConsentStringResult = {
  outcome: string;
  clampedNoticeKeys: string[];
};

export type NativeExperience = {
  id: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  region: string | null;
  isTCFExperience: boolean;
};

export type NativeLocation = {
  region: string | null;
  country: string | null;
  location: string | null;
  ip: string | null;
};

/**
 * The native module contract. Codegen turns this into the iOS protocol and the
 * Android abstract class that the native modules implement.
 *
 * Failures reject with one of the `JanusErrorCode` values in `src/types.ts` as the
 * error code.
 *
 * Events go through `addListener`/`removeListeners`, which React Native's
 * `NativeEventEmitter` calls. Native emits two event names: `JanusEvent`, with a
 * `{ eventType, detail }` payload, and `JanusLog`, with `{ message, level, metadata }`.
 */
export interface Spec extends TurboModule {
  initialize(config: NativeJanusConfiguration): Promise<void>;
  showExperience(): Promise<void>;

  /** Notice keys to booleans, or to consent mechanism strings when `consentFlagType` is `consentMechanism`. */
  getConsent(): Promise<CodegenTypes.UnsafeObject>;
  /** The same as `getConsent`: the native SDKs keep their boolean-only view internal. */
  getInternalConsent(): Promise<CodegenTypes.UnsafeObject>;
  getConsentMetadata(): Promise<NativeConsentMetadata>;
  getFidesString(): Promise<string>;
  /** Creates the device ID when none is stored, as the native SDKs do before calling Fides. */
  getWebViewConsent(): Promise<NativeWebViewConsent>;
  /**
   * Android: removes cookie `name` from the WebView cookie store at every domain `url` can
   * see, then writes it at the broadest domain Chromium accepts, or host-only. Resolves
   * whether a write was accepted. iOS resolves false without writing: it seeds in the page.
   */
  writeWebViewCookie(
    url: string,
    name: string,
    value: string,
  ): Promise<boolean>;
  /** Android: removes cookie `name` at every domain `url` can see. iOS resolves false. */
  clearWebViewCookie(url: string, name: string): Promise<boolean>;

  hasExperience(): Promise<boolean>;
  shouldShowExperience(): Promise<boolean>;
  getCurrentExperience(): Promise<NativeExperience | null>;
  isTCFExperience(): Promise<boolean>;
  getRegion(): Promise<string>;

  /** IAB TCF keys found in UserDefaults or the default SharedPreferences, to their stored values. */
  getIABTCFValues(): Promise<CodegenTypes.UnsafeObject>;
  /** The `IABGPP_*` keys native `Janus.iabGPPValues` reports, to their stored values. */
  getIABGPPValues(): Promise<CodegenTypes.UnsafeObject>;
  /** `IABUSPrivacy_String` from UserDefaults or the default SharedPreferences, or null when unset. */
  getUSPrivacyString(): Promise<string | null>;

  clearConsent(clearMetadata: boolean): Promise<void>;
  /** `values` maps notice keys to booleans. */
  setConsent(
    values: CodegenTypes.UnsafeObject,
    fidesString: string | null,
    consentMethod: string | null,
    saveToFides: boolean,
  ): Promise<void>;
  /** Resolves once native has applied, or not applied, the string's GPP part. */
  applyConsentString(
    fidesString: string,
  ): Promise<NativeApplyConsentStringResult>;
  setExternalId(
    externalId: string | null,
    fidesString: string | null,
  ): Promise<void>;
  /** Resolves once native has started the device again. */
  clearIdentity(): Promise<void>;
  /** `ageBracket` is one of the `AgeBracket` values in `src/types.ts`. */
  setAgeSignal(ageBracket: string): Promise<void>;
  setDisabledNotices(noticeKeys: string[]): Promise<void>;
  getLocationByIPAddress(): Promise<NativeLocation>;

  /** Installs (true) or removes (false) the native logger that emits `JanusLog` events. */
  setLoggerEnabled(enabled: boolean): Promise<void>;

  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

// `get` rather than `getEnforcing`, so importing the package doesn't throw when the
// native module isn't linked. `src/index.ts` reports that on the first call instead.
export default TurboModuleRegistry.get<Spec>("JanusSdk");
