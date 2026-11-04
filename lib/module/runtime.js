"use strict";

import { NativeEventEmitter } from "react-native";
import NativeJanusSdk from "./NativeJanusSdk.js";
import { JanusErrorCode } from "./types.js";
const ERROR_CODES = new Set(Object.values(JanusErrorCode));

/** The error every `Janus` call rejects with. */
export class JanusError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "JanusError";
    this.code = code;
  }
}
export function isLinked() {
  return NativeJanusSdk !== null;
}
export function nativeModule() {
  if (!NativeJanusSdk) {
    throw new JanusError(JanusErrorCode.notLinked, "The Janus native module isn't linked. Rebuild the app after installing @ethyca/janus-sdk-react-native, and run `pod install` on iOS.");
  }
  return NativeJanusSdk;
}
function toJanusError(error) {
  if (error instanceof JanusError) {
    return error;
  }
  const {
    code,
    message
  } = error ?? {};
  return new JanusError(typeof code === "string" && ERROR_CODES.has(code) ? code : JanusErrorCode.unexpected, typeof message === "string" && message ? message : String(error), {
    cause: error
  });
}
export async function call(fn) {
  try {
    return await fn(nativeModule());
  } catch (error) {
    throw toJanusError(error);
  }
}
let emitter = null;
let logger = null;
export function eventEmitter() {
  emitter ??= new NativeEventEmitter(nativeModule());
  return emitter;
}
export function currentLogger() {
  return logger;
}
export function setCurrentLogger(newLogger) {
  logger = newLogger;
}
//# sourceMappingURL=runtime.js.map