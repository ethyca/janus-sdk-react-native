import { NativeEventEmitter } from "react-native";
import type { Spec } from "./NativeJanusSdk.js";
import { JanusErrorCode } from "./types.js";
import type { JanusLogger } from "./types.js";
/** The error every `Janus` call rejects with. */
export declare class JanusError extends Error {
    readonly code: JanusErrorCode;
    constructor(code: JanusErrorCode, message: string, options?: ErrorOptions);
}
export declare function isLinked(): boolean;
export declare function nativeModule(): Spec;
export declare function call<T>(fn: (module: Spec) => Promise<T>): Promise<T>;
export declare function eventEmitter(): NativeEventEmitter;
export declare function currentLogger(): JanusLogger | null;
export declare function setCurrentLogger(newLogger: JanusLogger | null): void;
//# sourceMappingURL=runtime.d.ts.map