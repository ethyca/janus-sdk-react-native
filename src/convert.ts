import type {
  NativeConsentMetadata,
  NativeJanusConfiguration,
  NativeWebViewConsent,
} from "./NativeJanusSdk";
import {
  ConsentFlagType,
  ConsentMethod,
  ConsentNonApplicableFlagMode,
  JanusEventType,
  LogLevel,
} from "./types";
import type {
  ConsentMetadata,
  AgeBracket,
  ConsentValues,
  JanusConfiguration,
  JanusEvent,
  WebViewConsent,
} from "./types";

/** Event names the native modules emit. */
export const NativeEventName = {
  event: "JanusEvent",
  log: "JanusLog",
} as const;

const EVENT_TYPES = new Set<string>(Object.values(JanusEventType));
const CONSENT_METHODS = new Set<string>(Object.values(ConsentMethod));
const LOG_LEVELS = new Set<string>(Object.values(LogLevel));

/** Fills in the defaults for every configuration field left out. */
export function toNativeConfiguration(
  config: JanusConfiguration,
): NativeJanusConfiguration {
  return {
    apiHost: config.apiHost,
    privacyCenterHost: config.privacyCenterHost ?? "",
    propertyId: config.propertyId ?? "",
    ipLocation: config.ipLocation ?? true,
    region: config.region ?? "",
    fidesEvents: config.fidesEvents ?? true,
    autoShowExperience: config.autoShowExperience ?? true,
    saveUserPreferencesToFides: config.saveUserPreferencesToFides ?? true,
    saveNoticesServedToFides: config.saveNoticesServedToFides ?? true,
    consentFlagType: config.consentFlagType ?? ConsentFlagType.boolean,
    consentNonApplicableFlagMode:
      config.consentNonApplicableFlagMode ?? ConsentNonApplicableFlagMode.omit,
    enableAtt: config.enableAtt ?? false,
    enableBannerMode: config.enableBannerMode ?? false,
    enableAgeSignal: config.enableAgeSignal ?? false,
    ageBracket: config.ageBracket ?? null,
  };
}

/** Treats an empty or unparseable timestamp as unset. */
export function toDate(value: string | null): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toConsentMethod(value: string | null): ConsentMethod | null {
  if (!value) {
    return null;
  }
  return CONSENT_METHODS.has(value)
    ? (value as ConsentMethod)
    : ConsentMethod.unknown;
}

export function toConsentMetadata(
  metadata: NativeConsentMetadata,
): ConsentMetadata {
  return {
    createdAt: toDate(metadata.createdAt),
    updatedAt: toDate(metadata.updatedAt),
    consentMethod: toConsentMethod(metadata.consentMethod),
    versionHash: metadata.versionHash || null,
  };
}

export function toWebViewConsent({
  consent,
  fidesString,
  fidesUserDeviceId,
  nonApplicableNoticeKeys,
  ageSignal,
  ...metadata
}: NativeWebViewConsent): WebViewConsent {
  return {
    consent: consent as ConsentValues,
    fidesString,
    ...toConsentMetadata(metadata),
    fidesUserDeviceId,
    nonApplicableNoticeKeys,
    // Native picks the bracket; FidesJS validates the value it's given.
    ageSignal: (ageSignal ?? null) as AgeBracket | null,
  };
}

/** Maps an event type string to a `JanusEventType`, or `unknown` if it isn't one. */
export function parseJanusEventType(value: unknown): JanusEventType {
  return typeof value === "string" && EVENT_TYPES.has(value)
    ? (value as JanusEventType)
    : JanusEventType.unknown;
}

export function toJanusEvent(payload: unknown): JanusEvent {
  const { eventType, detail } = (payload ?? {}) as {
    eventType?: unknown;
    detail?: unknown;
  };
  const event: JanusEvent = { eventType: parseJanusEventType(eventType) };
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    event.detail = detail as Record<string, unknown>;
  }
  return event;
}

export function toLogLevel(value: unknown): LogLevel {
  return typeof value === "string" && LOG_LEVELS.has(value)
    ? (value as LogLevel)
    : LogLevel.info;
}
