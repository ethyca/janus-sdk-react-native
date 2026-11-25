"use strict";

import { ConsentFlagType, ConsentMethod, ConsentNonApplicableFlagMode, JanusEventType, LogLevel } from "./types.js";
/** Event names the native modules emit. */
export const NativeEventName = {
  event: "JanusEvent",
  log: "JanusLog"
};
const EVENT_TYPES = new Set(Object.values(JanusEventType));
const CONSENT_METHODS = new Set(Object.values(ConsentMethod));
const LOG_LEVELS = new Set(Object.values(LogLevel));

/** Fills in the defaults for every configuration field left out. */
export function toNativeConfiguration(config) {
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
    consentNonApplicableFlagMode: config.consentNonApplicableFlagMode ?? ConsentNonApplicableFlagMode.omit,
    enableAtt: config.enableAtt ?? false,
    enableBannerMode: config.enableBannerMode ?? false,
    enableAgeSignal: config.enableAgeSignal ?? false,
    ageBracket: config.ageBracket ?? null
  };
}

/** Treats an empty or unparseable timestamp as unset. */
export function toDate(value) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
export function toConsentMethod(value) {
  if (!value) {
    return null;
  }
  return CONSENT_METHODS.has(value) ? value : ConsentMethod.unknown;
}
export function toConsentMetadata(metadata) {
  return {
    createdAt: toDate(metadata.createdAt),
    updatedAt: toDate(metadata.updatedAt),
    consentMethod: toConsentMethod(metadata.consentMethod),
    versionHash: metadata.versionHash || null
  };
}
export function toWebViewConsent({
  consent,
  fidesString,
  fidesUserDeviceId,
  nonApplicableNoticeKeys,
  ageSignal,
  ...metadata
}) {
  return {
    consent: consent,
    fidesString,
    ...toConsentMetadata(metadata),
    fidesUserDeviceId,
    nonApplicableNoticeKeys,
    // Native picks the bracket; FidesJS validates the value it's given.
    ageSignal: ageSignal ?? null
  };
}

/** Maps an event type string to a `JanusEventType`, or `unknown` if it isn't one. */
export function parseJanusEventType(value) {
  return typeof value === "string" && EVENT_TYPES.has(value) ? value : JanusEventType.unknown;
}
export function toJanusEvent(payload) {
  const {
    eventType,
    detail
  } = payload ?? {};
  const event = {
    eventType: parseJanusEventType(eventType)
  };
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    event.detail = detail;
  }
  return event;
}
export function toLogLevel(value) {
  return typeof value === "string" && LOG_LEVELS.has(value) ? value : LogLevel.info;
}
//# sourceMappingURL=convert.js.map