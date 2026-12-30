import type { EmitterSubscription } from "react-native";

import {
  NativeEventName,
  toApplyConsentStringResult,
  toConsentMetadata,
  toDate,
  toJanusEvent,
  toLogLevel,
  toNativeConfiguration,
  toWebViewConsent,
} from "./convert";
import { call, currentLogger, eventEmitter, setCurrentLogger } from "./runtime";
import { parseUSPrivacyOptOut } from "./usPrivacy";
import { syncMountedWebViews } from "./webview/useJanusWebView";
import { ConsentMethod, LogLevel, USPrivacyCarryOverResult } from "./types";
import type {
  AgeBracket,
  ApplyConsentStringResult,
  CarryOverUSPrivacyOptOutOptions,
  ConsentMetadata,
  ConsentValues,
  IABGPPValues,
  IABTCFValues,
  IPLocation,
  JanusConfiguration,
  JanusEventListener,
  JanusEventSubscription,
  JanusLogger,
  PrivacyExperience,
  SetConsentOptions,
  WebViewConsent,
} from "./types";

export * from "./types";
export { parseJanusEventType } from "./convert";
export { parseUSPrivacyOptOut } from "./usPrivacy";
export { JanusError } from "./runtime";
export { JANUS_WEBVIEW_BRIDGE } from "./generated/webviewBridge";
export { useJanusWebView } from "./webview/useJanusWebView";
export type {
  UseJanusWebViewOptions,
  UseJanusWebViewResult,
} from "./webview/useJanusWebView";

let logSubscription: EmitterSubscription | null = null;

function forwardLog(payload: unknown): void {
  const { message, level, metadata } = (payload ?? {}) as {
    message?: unknown;
    level?: unknown;
    metadata?: Record<string, string> | null;
  };
  currentLogger()?.log(
    String(message ?? ""),
    toLogLevel(level),
    metadata ?? undefined,
  );
}

/** Writes native log lines to the JavaScript console. */
export const consoleLogger: JanusLogger = {
  log(message, level, metadata) {
    const line = `[Janus] [${level.toUpperCase()}] ${message}`;
    const write =
      level === LogLevel.error
        ? console.error
        : level === LogLevel.warning
          ? console.warn
          : console.log;
    if (metadata) {
      write(line, metadata);
    } else {
      write(line);
    }
  },
};

// Whether `initialize` turned consent sync on, which decides whether linking changes what the
// mounted pages hold.
let consentSyncOn = false;

/**
 * The Janus SDK. Wraps the native Janus SDKs for iOS and Android.
 *
 * Every call that returns a promise rejects with a `JanusError`.
 */
export const Janus = Object.freeze({
  /**
   * Initializes Janus. Call this before anything else. Pages already showing through
   * `useJanusWebView` are brought up to the consent it loads; with one mounted on Android it
   * resolves once their cookies are rewritten, which waits for a cookie write in progress.
   *
   * Rejects with `INIT_ERROR` if initialization fails.
   */
  initialize(config: JanusConfiguration): Promise<void> {
    return call(async (module) => {
      await module.initialize(toNativeConfiguration(config));
      consentSyncOn = config.consentSync ?? false;
      // Initializing can change consent, in include mode for one, without emitting an event.
      await syncMountedWebViews();
    });
  },

  /**
   * Shows the privacy experience. Rejects with `NO_PRESENTER` when there's no view
   * controller (iOS) or activity (Android) to show it from.
   */
  showExperience(): Promise<void> {
    return call((module) => module.showExperience());
  },

  /**
   * The current consent values. Values are booleans, or consent mechanism strings when
   * `consentFlagType` is `consentMechanism`.
   */
  get consent(): Promise<ConsentValues> {
    return call(async (module) => (await module.getConsent()) as ConsentValues);
  },

  /**
   * The same values as `consent`, kept for parity with the Flutter wrapper. The native
   * SDKs keep their boolean-only view internal, so this can't return it.
   */
  get internalConsent(): Promise<ConsentValues> {
    return call(
      async (module) => (await module.getInternalConsent()) as ConsentValues,
    );
  },

  /** When consent was created and last updated, and how it was collected. */
  get consentMetadata(): Promise<ConsentMetadata> {
    return call(async (module) =>
      toConsentMetadata(await module.getConsentMetadata()),
    );
  },

  /**
   * The Fides string representation of consent: the app's own string, GPP part included. To seed
   * a page, use `webViewConsent`, whose string leaves out the GPP part the page builds itself.
   */
  get fidesString(): Promise<string> {
    return call((module) => module.getFidesString());
  },

  /**
   * The consent, Fides string, consent metadata and `fides_user_device_id` in one read,
   * for seeding a web view that runs FidesJS. Creates the device ID if none is stored.
   * Outside a TCF experience the Fides string's GPP part is empty, since a page builds its own.
   * Before `initialize`, Android rejects with `UNEXPECTED_ERROR`, like the other consent getters,
   * while iOS resolves with whatever consent is stored and still creates the device ID.
   */
  get webViewConsent(): Promise<WebViewConsent> {
    return call(async (module) =>
      toWebViewConsent(await module.getWebViewConsent()),
    );
  },

  /** Whether a valid privacy experience is available. */
  get hasExperience(): Promise<boolean> {
    return call((module) => module.hasExperience());
  },

  /** Whether the privacy experience should be shown. */
  get shouldShowExperience(): Promise<boolean> {
    return call((module) => module.shouldShowExperience());
  },

  /** The current privacy experience, or null if none is loaded. */
  get currentExperience(): Promise<PrivacyExperience | null> {
    return call(async (module) => {
      const experience = await module.getCurrentExperience();
      if (!experience) {
        return null;
      }
      return {
        id: experience.id || null,
        createdAt: toDate(experience.createdAt),
        updatedAt: toDate(experience.updatedAt),
        region: experience.region || null,
        isTCFExperience: experience.isTCFExperience,
      };
    });
  },

  /** Whether the current privacy experience is a TCF experience. */
  get isTCFExperience(): Promise<boolean> {
    return call((module) => module.isTCFExperience());
  },

  /**
   * The region Janus is using: the one from the configuration, the one found by IP
   * location, or a fallback.
   */
  get region(): Promise<string> {
    return call((module) => module.getRegion());
  },

  /**
   * The IAB TCF values (such as `IABTCF_TCString`) stored in the platform's default
   * storage: UserDefaults on iOS, the default SharedPreferences on Android.
   */
  getIABTCFValues(): Promise<IABTCFValues> {
    return call(
      async (module) => (await module.getIABTCFValues()) as IABTCFValues,
    );
  },

  /**
   * The IAB GPP values (such as `IABGPP_HDR_GppString`) on the device. In a notice experience
   * with GPP enabled, Janus writes them at launch (the defaults, for a user who has not chosen)
   * and after each change of choices; read them again on `gppKeysUpdated`. Empty when there are none. Android
   * reports none before `initialize`.
   */
  getIABGPPValues(): Promise<IABGPPValues> {
    return call(
      async (module) => (await module.getIABGPPValues()) as IABGPPValues,
    );
  },

  /**
   * The IAB US Privacy string (`IABUSPrivacy_String`) stored in the platform's default
   * storage: UserDefaults on iOS, the default SharedPreferences on Android. Null when
   * nothing stored it.
   */
  getUSPrivacyString(): Promise<string | null> {
    return call((module) => module.getUSPrivacyString());
  },

  /**
   * Carries a "Do Not Sell" opt-out that the app recorded before Janus, in the US Privacy
   * string, into Janus consent. It opts the user out of `noticeKey` and saves that to
   * Fides with the `externalProvider` consent method.
   *
   * Call it after `initialize` resolves and before `showExperience`, so the experience
   * shows the earlier choice. Stored Janus consent always wins, so once Janus has a
   * value for `noticeKey` this does nothing, and it's safe to call on every launch.
   */
  carryOverUSPrivacyOptOut({
    noticeKey = "data_sales_and_sharing",
    usPrivacyString,
  }: CarryOverUSPrivacyOptOutOptions = {}): Promise<USPrivacyCarryOverResult> {
    return call(async (module) => {
      // Only this notice counts: in `include` mode Janus seeds notice-only and
      // non-applicable notices at initialize, so other keys are always present.
      const consent = await module.getConsent();
      if (Object.hasOwn(consent, noticeKey)) {
        return USPrivacyCarryOverResult.consentExists;
      }
      // Without an experience, setConsent can't save to Fides, and storing consent
      // locally would stop a later launch from carrying it over.
      if (!(await module.hasExperience())) {
        return USPrivacyCarryOverResult.noExperience;
      }
      const optedOut = parseUSPrivacyOptOut(
        usPrivacyString === undefined
          ? await module.getUSPrivacyString()
          : usPrivacyString,
      );
      if (optedOut === null) {
        return USPrivacyCarryOverResult.noUSPrivacyString;
      }
      if (!optedOut) {
        return USPrivacyCarryOverResult.notOptedOut;
      }
      await module.setConsent(
        { [noticeKey]: false },
        null,
        ConsentMethod.externalProvider,
        true,
      );
      return USPrivacyCarryOverResult.optedOut;
    });
  },

  /**
   * Clears all consent data, and the consent metadata when `clearMetadata` is true. With a
   * page mounted through `useJanusWebView` on Android, it resolves once the page's cookie is
   * cleared, which waits for a cookie write in progress.
   */
  clearConsent({
    clearMetadata = false,
  }: { clearMetadata?: boolean } = {}): Promise<void> {
    return call(async (module) => {
      await module.clearConsent(clearMetadata);
      // The native SDKs emit no event that means a clear, so the mounted pages are reset here.
      await syncMountedWebViews({ reset: true });
    });
  },

  /**
   * Sets consent from outside the native privacy experience, for example to sync with a
   * web view running FidesJS or to carry over consent stored by an earlier version of
   * the app.
   */
  setConsent({
    values,
    fidesString,
    consentMethod,
    saveToFides = false,
  }: SetConsentOptions): Promise<void> {
    return call((module) =>
      module.setConsent(
        values,
        fidesString ?? null,
        consentMethod ?? null,
        saveToFides,
      ),
    );
  },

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
  applyConsentString(fidesString: string): Promise<ApplyConsentStringResult> {
    return call(async (module) =>
      toApplyConsentStringResult(await module.applyConsentString(fidesString)),
    );
  },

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
  setExternalId(
    externalId: string | null,
    fidesString?: string | null,
  ): Promise<void> {
    return call(async (module) => {
      const signingOut = !externalId?.trim();
      // Native starts the device again for a null only when an ID is linked, so the pages
      // reset only then. Apps call this on every launch, and a logged-out one must keep its choices.
      const wasLinked =
        consentSyncOn && signingOut
          ? !!toWebViewConsent(await module.getWebViewConsent())
              .linkedExternalId
          : false;
      await module.setExternalId(externalId, fidesString ?? null);
      // Linking can change the device ID and consent without emitting an event. With sync off
      // it changes nothing the pages hold, and pushing consent to them would only restamp it.
      if (consentSyncOn) {
        await syncMountedWebViews({ reset: wasLinked });
      }
    });
  },

  /**
   * Starts the device again for the next person: clears consent and its metadata, the external
   * ID and the linked ID, and gives the device a new device ID. Call it when the person signs
   * out. Pages showing through `useJanusWebView` reload with no consent and no external ID.
   */
  clearIdentity(): Promise<void> {
    return call(async (module) => {
      await module.clearIdentity();
      await syncMountedWebViews({ reset: true });
    });
  },

  /**
   * Sets the user's age bracket, for apps that already know it. It takes precedence over
   * the app store signal. Call it before showing an experience.
   */
  setAgeSignal(ageBracket: AgeBracket): Promise<void> {
    return call((module) => module.setAgeSignal(ageBracket));
  },

  /**
   * Locks notices so the user can't change them in the Janus banner and modal, or in pages shown
   * with `useJanusWebView`. A locked notice shows a disabled toggle and keeps its current value through every button, Accept All and Reject All
   * included. Each call replaces the whole list, and an empty list unlocks every notice.
   *
   * Locking doesn't opt the user out: call `setConsent` first, then this. Janus holds the list in
   * memory and clears it whenever it clears consent (`clearConsent`, `clearIdentity`, a sign-out, or
   * linking a different external ID), so set it again on each launch and for the next account.
   */
  setDisabledNotices(noticeKeys: string[]): Promise<void> {
    return call((module) => module.setDisabledNotices(noticeKeys));
  },

  /** Looks up the user's region from their IP address. Rejects with `LOCATION_ERROR` on failure. */
  getLocationByIPAddress(): Promise<IPLocation> {
    return call((module) => module.getLocationByIPAddress());
  },

  /**
   * Calls `listener` with each Janus event until the subscription is removed. Throws a
   * `JanusError` with `NOT_LINKED` if the native module isn't linked.
   */
  addConsentEventListener(
    listener: JanusEventListener,
  ): JanusEventSubscription {
    return eventEmitter().addListener(NativeEventName.event, (payload) =>
      listener(toJanusEvent(payload)),
    );
  },

  /** Removes a listener added with `addConsentEventListener`. */
  removeConsentEventListener(subscription: JanusEventSubscription): void {
    subscription.remove();
  },

  /**
   * Sends native log lines to `newLogger`, such as `consoleLogger`. Pass null to stop.
   * Nothing is forwarded until a logger is set.
   */
  setLogger(newLogger: JanusLogger | null): Promise<void> {
    return call((module) => {
      setCurrentLogger(newLogger);
      if (newLogger) {
        logSubscription ??= eventEmitter().addListener(
          NativeEventName.log,
          forwardLog,
        );
      } else {
        logSubscription?.remove();
        logSubscription = null;
      }
      return module.setLoggerEnabled(newLogger !== null);
    });
  },
});

export type JanusApi = typeof Janus;
