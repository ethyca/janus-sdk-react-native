"use strict";

// Version, notice given, opted out of sale, LSPA covered: each Y, N or "-" (not applicable).
const US_PRIVACY_STRING = /^1[YN-]{3}$/;

/**
 * Whether a US Privacy string (such as "1YYN") says the user opted out of sale. Returns
 * null when the string is missing, malformed, or marks the opt-out as not applicable.
 */
export function parseUSPrivacyOptOut(value) {
  const normalized = value?.trim().toUpperCase();
  if (!normalized || !US_PRIVACY_STRING.test(normalized)) {
    return null;
  }
  const optOut = normalized.charAt(2);
  return optOut === "-" ? null : optOut === "Y";
}
//# sourceMappingURL=usPrivacy.js.map