import type { NativeConsentMetadata, NativeJanusConfiguration, NativeWebViewConsent } from "./NativeJanusSdk.js";
import { ConsentMethod, JanusEventType, LogLevel } from "./types.js";
import type { ConsentMetadata, JanusConfiguration, JanusEvent, WebViewConsent } from "./types.js";
/** Event names the native modules emit. */
export declare const NativeEventName: {
    readonly event: "JanusEvent";
    readonly log: "JanusLog";
};
/** Fills in the defaults for every configuration field left out. */
export declare function toNativeConfiguration(config: JanusConfiguration): NativeJanusConfiguration;
/** Treats an empty or unparseable timestamp as unset. */
export declare function toDate(value: string | null): Date | null;
export declare function toConsentMethod(value: string | null): ConsentMethod | null;
export declare function toConsentMetadata(metadata: NativeConsentMetadata): ConsentMetadata;
export declare function toWebViewConsent({ consent, fidesString, fidesUserDeviceId, nonApplicableNoticeKeys, ageSignal, ...metadata }: NativeWebViewConsent): WebViewConsent;
/** Maps an event type string to a `JanusEventType`, or `unknown` if it isn't one. */
export declare function parseJanusEventType(value: unknown): JanusEventType;
export declare function toJanusEvent(payload: unknown): JanusEvent;
export declare function toLogLevel(value: unknown): LogLevel;
//# sourceMappingURL=convert.d.ts.map