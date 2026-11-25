import type { AgeBracket, ConsentValues, WebViewConsent } from "../types";
import {
  chosenConsent,
  cookieScript,
  installAgeSignalScript,
  PAGE_CONSENT_AT_KEY,
  recordResetStateScript,
  unsavedConsentScript,
  unsavedOptOutKeys,
} from "./seed";
import type { PageResetState } from "./seed";

// Page script that records `expression`'s value as when the page's newest app consent was given.
function recordConsentExpression(expression: string): string {
  return `try {
  window.sessionStorage.setItem(${JSON.stringify(PAGE_CONSENT_AT_KEY)}, String(${expression}));
} catch (error) {
  // Without storage, a reload that starts before the rebuilt seed can bring older consent back.
}`;
}

const recordConsentAt = (ms: number): string =>
  recordConsentExpression(JSON.stringify(ms));
const recordConsentNow = (): string => recordConsentExpression("Date.now()");

const BRIDGE_PRESENT = "window.Janus && window.Janus.receiveMessageFromNative";
const PENDING_PUSH_KEY = "__janusPendingPush";

// Page script that tells the app the page has no bridge, when the page can reach the app.
function logNoBridge(message: string): string {
  return `if (window.ReactNativeWebView) {
  window.ReactNativeWebView.postMessage(JSON.stringify({
    janusBridge: "log",
    type: "error",
    message: ${JSON.stringify(message)},
  }));
}`;
}

/**
 * The script for `injectJavaScript` that sends the app's consent into a page through the Janus
 * bridge's `UpdateConsent` message, as the native SDKs do, so the page keeps the TC string.
 * It waits until FidesJS has dispatched FidesReady, or FidesInitialized on builds without
 * FidesReady, and logs to the app when the page has no bridge.
 */
export function updateConsentScript(snapshot: WebViewConsent): string {
  const message = JSON.stringify({
    type: "UpdateConsent",
    data: {
      consent: chosenConsent(snapshot),
      consentMethod: snapshot.consentMethod,
      fidesString: snapshot.fidesString,
      tcfVersionHash: snapshot.versionHash,
    },
  });
  const record =
    snapshot.updatedAt === null
      ? ""
      : recordConsentAt(snapshot.updatedAt.getTime());
  // The bridge is checked when the push runs: on Android it can install after a push injected
  // while the page loads.
  return `(function () {
  function push() {
    if (!(${BRIDGE_PRESENT})) {
      ${logNoBridge("The page has no Janus bridge, so it didn't get the app's consent.")}
      return;
    }
    window.Janus.receiveMessageFromNative(${JSON.stringify(message)});
    ${record}
  }
  function dispatched(eventName) {
    var performance = window.performance;
    return !!performance &&
      typeof performance.getEntriesByName === "function" &&
      performance.getEntriesByName(eventName, "mark").length > 0;
  }
  // In "multiple" mode FidesInitialized also fires before the experience fetch, so only
  // FidesReady says FidesJS has applied its state. Builds without FidesReady have no such mode.
  function initializedMeansReady() {
    var options = window.Fides && window.Fides.options;
    return !options || options.fidesInitializedEventMode !== "multiple";
  }
  // Fides.initialized turns true before FidesJS applies its experience state, which would
  // overwrite a push made in between. The event marks are set after that.
  function ready() {
    return !!(window.Fides && window.Fides.initialized) &&
      (dispatched("FidesReady") ||
        (initializedMeansReady() && dispatched("FidesInitialized")));
  }
  function stopWaiting(handler) {
    window.removeEventListener("FidesReady", handler);
    window.removeEventListener("FidesInitialized", handler);
  }
  // Only the newest push waits: the events may never fire, so waiting pushes would pile up.
  if (window.${PENDING_PUSH_KEY}) {
    stopWaiting(window.${PENDING_PUSH_KEY});
    window.${PENDING_PUSH_KEY} = null;
  }
  if (ready()) {
    push();
  } else {
    var waiting = function (event) {
      if (event.type === "FidesInitialized" && !initializedMeansReady()) {
        return;
      }
      stopWaiting(waiting);
      window.${PENDING_PUSH_KEY} = null;
      push();
    };
    window.${PENDING_PUSH_KEY} = waiting;
    window.addEventListener("FidesReady", waiting);
    window.addEventListener("FidesInitialized", waiting);
  }
})();
true;`;
}

/**
 * The script for `injectJavaScript` that resets a page once the app's consent is cleared: it
 * deletes the page's consent cookie and reloads the page, which then starts with no consent.
 * The bridge's `UpdateConsent` can't do this, because the page merges it into its own consent,
 * and neither can `Fides.init()`, which rebuilds the TC string from the experience in memory.
 * Given `state`, the reloaded page starts from that age bracket and those unsaved opt-outs even
 * if the WebView still has the seed from before the change. A page without the bridge, such as
 * another site the user went on to, is left alone and the app is told.
 */
export function resetConsentScript(state?: PageResetState): string {
  return `if (${BRIDGE_PRESENT}) {
${recordConsentNow()}
${state ? recordResetStateScript(state) : ""}
${cookieScript(null)}
location.reload();
} else {
${logNoBridge("The page has no Janus bridge, so it wasn't reset after the app's consent was cleared.")}
}
true;`;
}

/**
 * The script for `injectJavaScript` that gives an open page a new age bracket. A page that
 * already has the age signal script updates it, re-initializing FidesJS only for a new value;
 * one that started without a bracket installs it and re-initializes FidesJS if it has already
 * read its overrides. Pages without the Janus bridge, such as another site, are left alone.
 */
export function updateAgeSignalScript(signal: AgeBracket | null): string {
  const install =
    signal === null
      ? ""
      : ` else {
${installAgeSignalScript(signal)}
    if (window.Fides && window.Fides.initialized && window.Fides.init) {
      window.Fides.init();
    }
  }`;
  return `if (${BRIDGE_PRESENT}) {
  if (window.Janus.updateFidesAgeSignal) {
    window.Janus.updateFidesAgeSignal(${JSON.stringify(signal)});
  }${install}
}
true;`;
}

/**
 * The script for `injectJavaScript` that gives an open page the app's unsaved opt-outs, such as
 * the age signal's, without a reload: later FidesJS inits use them, and a page whose FidesJS has
 * initialized applies them now through the bridge's `applyAgeSignalOptOuts`, in memory, or as
 * `age_signal` on a page that holds a saved choice. A page without the bridge is left alone.
 */
export function updateUnsavedConsentScript(values: ConsentValues): string {
  return `if (${BRIDGE_PRESENT}) {
  if (window.Janus.updateUnsavedOptOuts) {
    window.Janus.updateUnsavedOptOuts(${JSON.stringify(values)}, ${JSON.stringify(unsavedOptOutKeys(values))});
  } else {
${unsavedConsentScript(values)}
  }
  if (window.Fides && window.Fides.initialized && window.Janus.applyAgeSignalOptOuts) {
    window.Janus.applyAgeSignalOptOuts(${JSON.stringify(values)});
  }
}
true;`;
}
