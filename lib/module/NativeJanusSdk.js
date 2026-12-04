"use strict";

import { TurboModuleRegistry } from "react-native";

/**
 * Configuration as it crosses the bridge. `src/index.ts` fills in every default
 * before calling `initialize`, so native code never has to.
 */

/** Timestamps are ISO 8601 strings on both platforms, or null when unset. */

/** `getConsent`, `getFidesString` and `getConsentMetadata` in one read, plus the device ID. */

/** `outcome` is one of the `ApplyConsentStringOutcome` values in `src/types.ts`. */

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

// `get` rather than `getEnforcing`, so importing the package doesn't throw when the
// native module isn't linked. `src/index.ts` reports that on the first call instead.
export default TurboModuleRegistry.get("JanusSdk");
//# sourceMappingURL=NativeJanusSdk.js.map