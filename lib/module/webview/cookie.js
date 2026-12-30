"use strict";

import { Platform } from "react-native";
import { NativeEventName, toJanusEvent, toWebViewConsent } from "../convert.js";
import { call, currentLogger, eventEmitter } from "../runtime.js";
import { JanusEventType, LogLevel } from "../types.js";
import { encodedConsentCookie, pageConsentKey } from "./seed.js";
const COOKIE_NAME = "fides_consent";
const NATIVE_TIMEOUT_MS = 10_000;

// A clear emits none of these unless a notice was locked, so Janus.clearConsent rewrites the
// cookies itself.
const CONSENT_CHANGED = new Set([JanusEventType.experienceSelectionUpdated, JanusEventType.consentUpdatedFromWebView, JanusEventType.ageSignalUpdated, JanusEventType.disabledNoticesUpdated]);

/**
 * Whether pages get the app's consent cookie from the native cookie store. Only on Android,
 * where react-native-webview can run the injected seed after the page's first script.
 */
export function seedsNatively() {
  return Platform.OS === "android";
}
let queue = Promise.resolve();
// The consent each url's native cookie was last written from.
const written = new Map();
function withTimeout(promise) {
  let timer;
  const expired = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("The native call timed out.")), NATIVE_TIMEOUT_MS);
  });
  return Promise.race([promise, expired]).finally(() => clearTimeout(timer));
}

// One read-and-write at a time, so a cookie built from an older snapshot never lands last.
// A task that never settles is dropped after a timeout rather than blocking the queue.
function serially(task) {
  const result = queue.then(() => withTimeout(task()));
  queue = result.catch(() => undefined);
  return result;
}

/** Logs `message` to the app's logger as a web view message. Never throws. */
export function log(message, level) {
  try {
    currentLogger()?.log(`[WebView] ${message}`, level);
  } catch {
    // A broken logger mustn't stop a page from getting the app's consent.
  }
}
function readSnapshot() {
  return call(async module => toWebViewConsent(await module.getWebViewConsent()));
}

// Writes the snapshot's cookie for url, or removes it when the user has given no consent.
async function writeCookie(url, snapshot) {
  const value = encodedConsentCookie(snapshot);
  written.delete(url);
  try {
    const accepted = await call(module => value === null ? module.clearWebViewCookie(url, COOKIE_NAME) : module.writeWebViewCookie(url, COOKIE_NAME, value));
    if (accepted) {
      written.set(url, pageConsentKey(snapshot));
    } else {
      log("The WebView rejected the app's consent cookie.", LogLevel.warning);
    }
    return accepted;
  } catch (error) {
    log(`Couldn't write the app's consent cookie: ${String(error)}`, LogLevel.warning);
    return false;
  }
}

/**
 * Reads the app's consent for a page about to load `url`. On Android it also writes the
 * page's cookie to the native store; `stored` is whether that worked. Rejects when the
 * consent can't be read.
 */
export async function readConsentForPage(url) {
  if (!seedsNatively()) {
    return {
      snapshot: await readSnapshot(),
      stored: false
    };
  }
  return serially(async () => {
    const snapshot = await readSnapshot();
    return {
      snapshot,
      stored: await writeCookie(url, snapshot)
    };
  });
}

/**
 * Reads the app's consent for pages already showing `urls`. On Android it also rewrites each
 * url's cookie, unless neither the consent changed nor `reset` is set, since the page may have
 * saved its own choice there; `stored` holds the urls whose write worked. Rejects when the
 * consent can't be read.
 */
export async function readConsentForPages(urls, reset) {
  const targets = new Set(urls);
  if (!seedsNatively()) {
    return {
      snapshot: await readSnapshot(),
      stored: new Set()
    };
  }
  return serially(async () => {
    const snapshot = await readSnapshot();
    const stored = new Set();
    for (const url of targets) {
      const unchanged = !reset && written.get(url) === pageConsentKey(snapshot);
      if (unchanged || (await writeCookie(url, snapshot))) {
        stored.add(url);
      }
    }
    return {
      snapshot,
      stored
    };
  });
}

/** Calls `onChange` after each Janus event that follows a change to the app's consent. */
export function onConsentChanged(onChange) {
  return eventEmitter().addListener(NativeEventName.event, payload => {
    if (CONSENT_CHANGED.has(toJanusEvent(payload).eventType)) {
      onChange();
    }
  });
}
//# sourceMappingURL=cookie.js.map