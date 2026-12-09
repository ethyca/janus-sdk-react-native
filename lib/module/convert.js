"use strict";

import { ApplyConsentStringOutcome, ConsentFlagType, ConsentMethod, ConsentNonApplicableFlagMode, JanusEventType, LogLevel } from "./types.js";
/** Event names the native modules emit. */
export const NativeEventName = {
  event: "JanusEvent",
  log: "JanusLog"
};
const EVENT_TYPES = new Set(Object.values(JanusEventType));
const CONSENT_METHODS = new Set(Object.values(ConsentMethod));
const LOG_LEVELS = new Set(Object.values(LogLevel));
const APPLY_CONSENT_STRING_OUTCOMES = new Set(Object.values(ApplyConsentStringOutcome));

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
    ageBracket: config.ageBracket ?? null,
    consentSync: config.consentSync ?? false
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
    versionHash: metadata.versionHash || null,
    consentChangedAt: toDate(metadata.consentChangedAt)
  };
}
const GPP_PART = 2;

/**
 * The Fides string as given to a page. Outside a TCF experience a page builds its own GPP part,
 * so Janus's is emptied and the other parts are kept, as the native SDKs do for their own web
 * views. A TCF page built the whole string, so it is given as it is.
 */
export function fidesStringForPage(fidesString, isTCFExperience) {
  const parts = fidesString.split(",");
  if (isTCFExperience || !parts[GPP_PART]) {
    return fidesString;
  }
  parts[GPP_PART] = "";
  return parts.every(part => part === "") ? "" : parts.join(",");
}
export function toWebViewConsent({
  consent,
  fidesString,
  fidesUserDeviceId,
  linkedExternalId,
  nonApplicableNoticeKeys,
  ageSignal,
  isTCFExperience,
  ...metadata
}) {
  return {
    consent: consent,
    fidesString: fidesStringForPage(fidesString, isTCFExperience),
    ...toConsentMetadata(metadata),
    fidesUserDeviceId,
    linkedExternalId: linkedExternalId || null,
    nonApplicableNoticeKeys,
    // Native picks the bracket; FidesJS validates the value it's given.
    ageSignal: ageSignal ?? null
  };
}
export function toApplyConsentStringResult({
  outcome,
  clampedNoticeKeys
}) {
  return {
    outcome: APPLY_CONSENT_STRING_OUTCOMES.has(outcome) ? outcome : ApplyConsentStringOutcome.unknown,
    clampedNoticeKeys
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