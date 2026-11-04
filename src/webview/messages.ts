import { NativeEventName } from "../convert";
import { currentLogger, eventEmitter, isLinked } from "../runtime";
import { JanusEventType, LogLevel } from "../types";
import type { JanusEvent } from "../types";

// The names the native SDKs give FidesJS events from a web view.
const WEBVIEW_EVENT_TYPES = new Map<string, JanusEventType>([
  ["FidesInitializing", JanusEventType.webviewFidesInitializing],
  ["FidesInitialized", JanusEventType.webviewFidesInitialized],
  ["FidesUIShown", JanusEventType.webviewFidesUIShown],
  ["FidesUIChanged", JanusEventType.webviewFidesUIChanged],
  ["FidesModalClosed", JanusEventType.webviewFidesModalClosed],
  ["FidesUpdating", JanusEventType.webviewFidesUpdating],
  ["FidesUpdated", JanusEventType.webviewFidesUpdated],
]);

const BRIDGE_LOG_LEVELS = new Map<string, LogLevel>([
  ["warn", LogLevel.warning],
  ["warning", LogLevel.warning],
  ["error", LogLevel.error],
]);

interface BridgeMessage {
  janusBridge: "event" | "log";
  type?: unknown;
  data?: unknown;
  message?: unknown;
}

function parseBridgeMessage(raw: string): BridgeMessage | null {
  let message: unknown;
  try {
    message = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!message || typeof message !== "object") {
    return null;
  }
  const { janusBridge } = message as { janusBridge?: unknown };
  return janusBridge === "event" || janusBridge === "log"
    ? (message as BridgeMessage)
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** The Janus event a bridge event becomes, or null for one that's dropped. */
function toWebViewEvent(message: BridgeMessage): JanusEvent | null {
  const eventType =
    typeof message.type === "string"
      ? WEBVIEW_EVENT_TYPES.get(message.type)
      : undefined;
  if (!eventType) {
    return null;
  }
  const detail = isRecord(message.data) ? message.data : {};
  // The bridge's own updates come back as FidesJS events; the native SDKs drop them to avoid loops.
  if (detail.source === "JanusSDK") {
    return null;
  }
  return { eventType, detail };
}

function forwardBridgeLog(message: BridgeMessage): void {
  const level =
    typeof message.type === "string"
      ? BRIDGE_LOG_LEVELS.get(message.type)
      : undefined;
  if (!level) {
    return;
  }
  currentLogger()?.log(`[WebView] ${String(message.message ?? "")}`, level);
}

/**
 * Handles a message from a page's `ReactNativeWebView.postMessage`. Returns false when it
 * isn't from the Janus bridge, so the caller can pass it on to the app. A bridge message from
 * a frame off the seeded site is dropped: any frame can post one, an ad's iframe included.
 */
export function handleWebViewMessage(
  raw: string,
  fromSeededSite = true,
): boolean {
  const message = parseBridgeMessage(raw);
  if (!message) {
    return false;
  }
  if (!fromSeededSite) {
    return true;
  }
  if (message.janusBridge === "log") {
    forwardBridgeLog(message);
    return true;
  }
  const event = toWebViewEvent(message);
  // Without the native module there are no listeners to reach.
  if (event && isLinked()) {
    eventEmitter().emit(NativeEventName.event, event);
  }
  return true;
}
