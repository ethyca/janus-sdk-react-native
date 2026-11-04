import { NativeEventEmitter } from "react-native";

import NativeJanusSdk from "./NativeJanusSdk";
import type { Spec } from "./NativeJanusSdk";
import { JanusErrorCode } from "./types";
import type { JanusLogger } from "./types";

const ERROR_CODES = new Set<string>(Object.values(JanusErrorCode));

/** The error every `Janus` call rejects with. */
export class JanusError extends Error {
  readonly code: JanusErrorCode;

  constructor(code: JanusErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "JanusError";
    this.code = code;
  }
}

export function isLinked(): boolean {
  return NativeJanusSdk !== null;
}

export function nativeModule(): Spec {
  if (!NativeJanusSdk) {
    throw new JanusError(
      JanusErrorCode.notLinked,
      "The Janus native module isn't linked. Rebuild the app after installing @ethyca/janus-sdk-react-native, and run `pod install` on iOS.",
    );
  }
  return NativeJanusSdk;
}

function toJanusError(error: unknown): JanusError {
  if (error instanceof JanusError) {
    return error;
  }
  const { code, message } = (error ?? {}) as {
    code?: unknown;
    message?: unknown;
  };
  return new JanusError(
    typeof code === "string" && ERROR_CODES.has(code)
      ? (code as JanusErrorCode)
      : JanusErrorCode.unexpected,
    typeof message === "string" && message ? message : String(error),
    { cause: error },
  );
}

export async function call<T>(fn: (module: Spec) => Promise<T>): Promise<T> {
  try {
    return await fn(nativeModule());
  } catch (error) {
    throw toJanusError(error);
  }
}

let emitter: NativeEventEmitter | null = null;
let logger: JanusLogger | null = null;

export function eventEmitter(): NativeEventEmitter {
  emitter ??= new NativeEventEmitter(nativeModule());
  return emitter;
}

export function currentLogger(): JanusLogger | null {
  return logger;
}

export function setCurrentLogger(newLogger: JanusLogger | null): void {
  logger = newLogger;
}
