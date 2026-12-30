# Janus SDK
## React Native Implementation Guide

### Requirements

- Node.js 20.19.4 or later
- React Native 0.81 or later, with React 19.1 or later
- The New Architecture, which is the default since React Native 0.76. The legacy bridge isn't supported.
- iOS 15.1 or later, React Native's own floor, built with Xcode 27 or later
- Android API 24 or later, React Native's own floor
- `react-native-webview` 13.13.1 or later, only for `useJanusWebView`
- Expo SDK 54 or later, only for the config plugin

### Installation

Releases are published as tags on the [`ethyca/janus-sdk-react-native`](https://github.com/ethyca/janus-sdk-react-native/tags) repository rather than to the npm registry. Install a release as a git dependency, replacing `<version>` with a release tag:

```bash
npm install github:ethyca/janus-sdk-react-native#<version>
```

Each tag holds the built package, so installing it doesn't run a build. The package depends on the native Janus SDKs, which aren't published to CocoaPods trunk or Maven Central, so your app has to know where to find them. In an Expo app, the config plugin below does that. Otherwise, follow [iOS Setup](#ios-setup) and [Android Configuration](#android-configuration).

### Expo Config Plugin

Apps built with `expo prebuild` can use the package's config plugin rather than editing native files by hand. Add it to `app.json`:

```json
{
  "expo": {
    "plugins": ["@ethyca/janus-sdk-react-native"]
  }
}
```

Or, in `app.config.js`:

```js
export default {
  plugins: ["@ethyca/janus-sdk-react-native"],
};
```

Then run `npx expo prebuild`. The plugin makes the same changes as the manual iOS and Android setup below, and keeps them in place across later prebuilds:

- **iOS:** adds the `JanusSDK` podspec line to the Podfile, at the native SDK version this package pins.
- **Android:** adds Ethyca's Maven repository, limited to the `com.ethyca.janussdk` group, to `android/build.gradle`.

The pod includes the SDK's privacy manifest, so there's nothing to add under `ios.privacyManifests`.

Then build and run the app with `npx expo run:ios` and `npx expo run:android`, or from Xcode and Android Studio. The package includes native code, so it runs in a [development build](https://docs.expo.dev/develop/development-builds/introduction/), not in Expo Go.

#### Plugin options

| Option | Effect |
|---|---|
| `userTrackingPermission` | Sets `NSUserTrackingUsageDescription` in Info.plist, which iOS needs when Janus requests App Tracking Transparency (`enableAtt`). |
| `enableAgeSignal` | When `true`, adds what Janus needs to read the age range (`enableAgeSignal`): the `com.apple.developer.declared-age-range` entitlement on iOS and the Google Play Age Signals library on Android. |

```json
{
  "expo": {
    "plugins": [
      [
        "@ethyca/janus-sdk-react-native",
        { "userTrackingPermission": "We use this to personalize ads." }
      ]
    ]
  }
}
```

If your app already uses `expo-tracking-transparency`, keep setting the message there and leave this option out. The two plugins don't conflict, and plugin order doesn't matter:

- If only this plugin sets a message, that message is used, including over `expo-tracking-transparency`'s default.
- If `expo-tracking-transparency` also sets a message, or sets `userTrackingPermission: false` to remove the key, it wins, and prebuild prints a warning.
- If your app config sets `ios.infoPlist.NSUserTrackingUsageDescription` directly, that value is kept, and prebuild prints a warning.

A changed message applies on the next `npx expo prebuild`; you don't need `--clean`.

### iOS Setup

Without the Expo config plugin, point CocoaPods at the native SDK yourself. The pod depends on the native `JanusSDK` pod, which isn't published to CocoaPods trunk, so your app's `ios/Podfile` has to name its published podspec. Without that line, `pod install` fails with:

```
[!] Unable to find a specification for `JanusSDK (= 1.7.0)` depended upon by `JanusSdkReactNative`
```

The pod pins an exact `JanusSDK` version, so read it from the installed package rather than copying the number. That way the line keeps working when you upgrade to a release that pins a newer native SDK:

```ruby
require 'json'

janus_ios_version = JSON.parse(File.read(Pod::Executable.execute_command('node', ['-p',
  'require.resolve("@ethyca/janus-sdk-react-native/package.json", {paths: [process.argv[1]]})',
  __dir__]).strip))['janusNative']['ios']

target 'YourApp' do
  config = use_native_modules!

  pod 'JanusSDK', :podspec => "https://raw.githubusercontent.com/ethyca/janus-sdk-ios/#{janus_ios_version}/JanusSDK.podspec"

  # ...
end
```

Then run `pod install` as usual, and rebuild the app, for example with `npx react-native run-ios`. The xcframework is downloaded from the `ethyca/janus-sdk-ios` release; nothing is bundled in this package.

### Android Configuration

Without the Expo config plugin, add Ethyca's Maven repository to your app. The Android module depends on `com.ethyca.janussdk:android`, which Gradle resolves with your app's repositories, not this library's. In a standard React Native app, that's `android/build.gradle`:

```groovy
allprojects {
  repositories {
    maven {
      url "https://ethyca.github.io/janus-sdk-android"
      content { includeGroup "com.ethyca.janussdk" }
    }
  }
}
```

If your app declares repositories in `android/settings.gradle` under `dependencyResolutionManagement` instead, add the same `maven { ... }` block there. The `content` filter limits the repository to Ethyca's artifacts, so Gradle doesn't look up your other dependencies there.

You don't need to add the `INTERNET` permission: the Janus Android SDK's manifest declares `INTERNET` and `ACCESS_NETWORK_STATE`, and Gradle merges them into your app. Release builds that shrink code with R8 need no extra rules: the SDK includes its own.

### Native SDK Version Pinning

Each release of this package pins native SDK versions in the `janusNative` field of its `package.json`:

```json
"janusNative": {
  "ios": "1.7.0",
  "android": "1.7.0"
}
```

`JanusSdkReactNative.podspec` reads `janusNative.ios` for its `JanusSDK` dependency, and the Podfile line above reads it for the podspec URL. The Android module reads `janusNative.android` for its `com.ethyca.janussdk:android` dependency.

The iOS pin is exact, rather than a `~>` range, so a React Native release ships against the native build it was tested with. The Android pin is a minimum: Gradle resolves each dependency to the highest version anything in the build asks for, so if your app also depends on a newer `com.ethyca.janussdk:android`, Gradle uses that one instead.

### Native Builds and Over-the-Air Updates

Every entry in the [changelog](https://github.com/ethyca/janus-sdk-react-native/blob/main/CHANGELOG.md) has a `Native build required: yes` or `Native build required: no` line.

- **yes:** the release changes native code, the Expo config plugin (which only runs at prebuild), the pinned native SDK versions, or the dependencies, peer dependencies or codegen config in `package.json`. Your app needs a new native build, through the App Store and Google Play, before users get it.
- **no:** the release only changes JavaScript. If your app uses an over-the-air update service such as EAS Update, you can ship it to users with an update, without a store release.

An over-the-air update can't change native code. If you push a `yes` release over the air, its JavaScript runs against the old native module, which it may not work with.

### Custom Logging

The native SDKs log through the package's `JanusLogger` interface. This is useful for debugging, monitoring, and integrating with your app's existing logging infrastructure.

#### JanusLogger Interface

```ts
import type { LogLevel } from "@ethyca/janus-sdk-react-native";

interface JanusLogger {
  log(message: string, level: LogLevel, metadata?: Record<string, string>): void;
}

// LogLevel: "verbose" | "debug" | "info" | "warning" | "error"
```

When a native line comes with an error, its message is in `metadata.error`.

#### Setting a Custom Logger

`setLogger(consoleLogger)` sends the native SDKs' log lines to the JavaScript console, and `setLogger(null)` stops it and restores the native SDKs' own logging. Nothing is forwarded until a logger is set, so apps that don't need the logs don't pay for them. Set the logger before `initialize` to receive the lines logged during initialization.

```ts
import {
  Janus,
  LogLevel,
  consoleLogger,
  type JanusLogger,
} from "@ethyca/janus-sdk-react-native";

// The package's console logger
await Janus.setLogger(consoleLogger);

// Or your own
const myLogger: JanusLogger = {
  log(message, level, metadata) {
    if (level === LogLevel.error) {
      reportToMonitoring(message, metadata);
    }
  },
};
await Janus.setLogger(myLogger);

// Then initialize: logs during initialization go to the logger you set
await Janus.initialize({ apiHost: "https://privacy-plus.yourhost.com" });
```

`consoleLogger` writes `verbose`, `debug` and `info` lines with `console.log`, `warning` lines with `console.warn` and `error` lines with `console.error`, so they show at the right level in React Native DevTools and the platform logs.

### Initialization

📌 Initialize the SDK in your app's startup code

Before using Janus, initialize it early in your app's lifecycle, from your root component once the app is in the foreground. Janus must be fully initialized before any of its functions are available for use, so all code that interacts with Janus should wait for the promise from `initialize()` to resolve. On Android, `initialize` needs a foreground activity and rejects with `INIT_ERROR` without one.

### Error Handling

Every call that returns a promise rejects with a `JanusError`, whose `code` is one of the `JanusErrorCode` values and whose `cause` holds the native error when there is one:

| Code | When |
|---|---|
| `NOT_LINKED` | The native module isn't in the app. Rebuild it after installing, with `pod install` on iOS. |
| `INVALID_ARGS` | A call had missing or invalid arguments. |
| `INIT_ERROR` | `initialize` failed. The message is the native SDK's, for example when the experience endpoint answers 401 or 403, usually because `apiHost` points at an authenticated API host rather than the Privacy Center. |
| `NO_PRESENTER` | `showExperience` found no view controller (iOS) or activity (Android) to show from. |
| `SHOW_EXPERIENCE_ERROR` | Showing the experience failed. |
| `LOCATION_ERROR` | `getLocationByIPAddress` failed. |
| `UNEXPECTED_ERROR` | Any other native failure. The original error is in `cause`. |

It's important to handle initialization failures gracefully. For example:

- If geolocation fails, you may want to prompt the user for their region
- For network errors, provide a retry option
- With invalid configuration, check your configuration values for correctness

Here's a complete example of initialization with proper error handling:

```tsx
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Button, Text, View } from "react-native";
import { Janus, JanusError } from "@ethyca/janus-sdk-react-native";

export function App() {
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initializeJanus = useCallback(async () => {
    setError(null);
    try {
      await Janus.initialize({
        apiHost: "https://privacy-plus.yourhost.com",
        privacyCenterHost: "https://privacy-center.yourhost.com",
        propertyId: "FDS-A0B1C2", // Optional: only when your experiences are scoped to a property
        ipLocation: true,
        region: "US-CA",
      });
      setInitialized(true);
    } catch (e) {
      setInitialized(false);
      setError(e instanceof JanusError ? `${e.code}: ${e.message}` : String(e));
    }
  }, []);

  useEffect(() => {
    initializeJanus();
  }, [initializeJanus]);

  if (error) {
    return (
      <View>
        <Text>Error: {error}</Text>
        <Button title="Retry" onPress={initializeJanus} />
      </View>
    );
  }
  return initialized ? <Text>Janus SDK initialized successfully!</Text> : <ActivityIndicator />;
}
```

📌 Sample Configuration

```ts
import {
  ConsentFlagType,
  ConsentNonApplicableFlagMode,
  Janus,
} from "@ethyca/janus-sdk-react-native";

// Only apiHost is required
await Janus.initialize({
  apiHost: "https://privacy-plus.yourhost.com",             // 🌎 Consent API base URL: your Privacy Center URL (REQUIRED)
  privacyCenterHost: "https://privacy-center.yourhost.com", // 🏢 Privacy Center URL for the TCF experience (default: apiHost)
  propertyId: "FDS-A0B1C2",                                 // 🏢 Property identifier, only when your experiences are scoped to a property
  ipLocation: true,                                         // 📍 Use IP-based geolocation (default true)
  region: "US-CA",                                          // 🌎 Forces the region and skips IP location when set
  fidesEvents: true,                                        // 🔄 Map Janus events to FidesJS events in web views (default true)
  autoShowExperience: true,                                 // 🚀 Show the privacy experience after initialization when needed (default true)
  saveUserPreferencesToFides: true,                         // 💾 Save preferences through the privacy-preferences API (default true)
  saveNoticesServedToFides: true,                           // 💾 Save notices served through the notices-served API (default true)
  consentFlagType: ConsentFlagType.boolean,                 // 🎯 Format for consent values (default boolean)
  consentNonApplicableFlagMode: ConsentNonApplicableFlagMode.omit, // 🔄 Non-applicable notices (default omit)
  enableAtt: true,                                          // 📲 Request Apple ATT before showing the experience (iOS only, default false)
  enableBannerMode: true,                                   // 🪧 Show banner_and_modal experiences as a compact banner first (default false)
  enableAgeSignal: false,                                   // 🧒 Read the app store age signal during initialize (default false)
});
```

`apiHost` is the base URL of the consent API Janus calls: it fetches the experience, saves preferences and records notices served under its `/api/v1/` path. Use your Privacy Center URL, which serves that API without authentication; an API host that requires authentication makes initialization fail with a 401 or 403. `privacyCenterHost` is where Janus loads the TCF experience from, the Privacy Center's `/embedded-consent.html` page. When it's empty, Janus loads it from `apiHost` instead, so with `apiHost` set to your Privacy Center URL you can leave `privacyCenterHost` out. Set it when `apiHost` points at another host: a TCF host that doesn't serve the Privacy Center page makes the experience close with `load_failed`.

`propertyId` is optional: set it only when your experiences are scoped to a property, using the ID shown on the **Properties** page in the Admin UI, such as `FDS-A0B1C2`. `region` forces the region: when set, Janus uses it and skips IP location detection, and with `ipLocation: false` it is the region Janus uses. Timestamps in `consentMetadata`, `webViewConsent` and `currentExperience` are `Date` objects, or `null` when unset.

### Display Privacy Notice

📌 Subscribe to Consent Events

```ts
// Add a listener for consent events
const subscription = Janus.addConsentEventListener((event) => {
  // Handle the event based on event.eventType
  // Additional properties may be available in event.detail
});

// Remove the listener when no longer needed
subscription.remove();
// or
Janus.removeConsentEventListener(subscription);
```

The native modules only forward events while at least one JavaScript listener exists, so an app that doesn't listen pays nothing for them. The `detail` keys are the same on iOS and Android:

| `eventType` | `detail` |
|---|---|
| `experienceShown` | None |
| `experienceInteraction` | `interaction`: notice keys to the values the user set |
| `experienceClosed` | `closeMethod` |
| `experienceSelectionUpdating` | `consent`, the values being saved |
| `experienceSelectionUpdated` | `consent` and `fidesString`, as now stored |
| `consentUpdatedFromWebView` | `consent` and `fidesString` |
| `gppKeysUpdated` | None: read `Janus.getIABGPPValues()`. See [Global Privacy Platform (GPP)](#global-privacy-platform-gpp) |
| `ageSignalUpdated` | None: read `ageSignal` from `Janus.webViewConsent` |
| `disabledNoticesUpdated` | None: read `disabledNotices` from `Janus.webViewConsent` |
| `webviewFides*` | Depends on the page, below |

The `webviewFides*` events (`webviewFidesInitializing`, `webviewFidesInitialized`, `webviewFidesUIShown`, `webviewFidesUIChanged`, `webviewFidesModalClosed`, `webviewFidesUpdating` and `webviewFidesUpdated`) come from FidesJS in two kinds of page, with a different `detail`:

- **Pages shown with [`useJanusWebView`](#webview-integration):** `detail` is the FidesJS event's own detail, passed through as is: `consent`, `fides_meta`, `identity` (with `fides_user_device_id`), `non_applicable_notice_keys`, `timestamp`, `debug` and `extraDetails`, where FidesJS puts the fields of a particular event, such as `shouldShowExperience`. The hook drops the events its own consent pushes cause, as described under [One-Way Consent Sync](#one-way-consent-sync).
- **Janus's TCF experience:** the native SDK's events, with the same keys on iOS and Android. `webviewFidesInitialized` carries `shouldShowExperience`, `webviewFidesUIChanged` carries `interaction`, `webviewFidesModalClosed` carries `consentMethod` and `webviewFidesUpdating` carries `consent`. `webviewFidesInitializing`, `webviewFidesUIShown` and `webviewFidesUpdated` carry none.

A TCF experience that never becomes usable closes with `closeMethod` `load_failed` (the page failed to load, or loaded without fides.js; the page comes from `privacyCenterHost`, or from `apiHost` when `privacyCenterHost` is empty, and that host must serve the Privacy Center) or `load_timeout` (nothing settled the load within 30 seconds), and the native SDK logs the URL at error level.

The native SDKs' own `experienceSelectionUpdated` event carries no values, so the module adds `consent` and `fidesString`, read from what Janus has just stored. A listener can act on the new choice, for example by starting or stopping ad SDKs, without a separate `Janus.consent` call. In a US notice experience with GPP enabled, the GPP part of that `fidesString`, like the `IABGPP_*` keys, is absent (Janus removes them when the choices change), or already the new one if the write finished first: read them on `gppKeysUpdated`.

Event types this version doesn't know about arrive as `unknown`. To turn an event type string into a `JanusEventType`, for example one read from your own logs, use `parseJanusEventType`. It falls back to `unknown` the same way.

📌 Show the Privacy Notice

```tsx
import { useEffect, useState } from "react";
import { Button } from "react-native";
import { Janus } from "@ethyca/janus-sdk-react-native";

// Show a "Privacy settings" entry only when an experience is available
function PrivacySettingsButton() {
  const [hasExperience, setHasExperience] = useState(false);

  useEffect(() => {
    Janus.hasExperience.then(setHasExperience).catch(() => setHasExperience(false));
  }, []);

  return hasExperience ? (
    <Button title="Privacy Settings" onPress={() => Janus.showExperience()} />
  ) : null;
}
```

`showExperience` rejects with `NO_PRESENTER` when there's no view controller (iOS) or activity (Android) to show from.

### Check Consent Status

State the native SDKs read as a property is a getter here, and returns a promise.

```ts
// All of the user's consent choices
const consent = await Janus.consent;
const analyticsConsent = consent.analytics ?? false;

// When consent was created and last updated, and how it was collected
const metadata = await Janus.consentMetadata;
const createdAt = metadata.createdAt; // Date, or null when unset
const updatedAt = metadata.updatedAt; // Date, or null when unset
const consentMethod = metadata.consentMethod; // How consent was provided (e.g. "save", "dismiss")
const versionHash = metadata.versionHash; // Version hash of the privacy experience used to set consent

// The Fides string in the format TC_STRING,AC_STRING,GPP_STRING,NC_STRING
// TC_STRING: IAB TCF string, AC_STRING: Google Additional Consent,
// GPP_STRING: IAB GPP string, NC_STRING: Base64 Notice Consent preferences
const fidesString = await Janus.fidesString;

// The IAB keys Janus writes to the device
const tcfValues = await Janus.getIABTCFValues();
const gppValues = await Janus.getIABGPPValues();
```

`internalConsent` returns the same values as `consent`, kept for parity with the Flutter SDK: the native SDKs keep their boolean-only view internal. Values are booleans, or consent mechanism strings when `consentFlagType` is `consentMechanism`.

In a US notice experience with GPP enabled, the GPP part of `fidesString` and the `IABGPP_*` keys are written just after the choices are stored: usually within a few milliseconds, and up to about a second for the first encode after launch. See [Global Privacy Platform (GPP)](#global-privacy-platform-gpp).

### Programmatic Consent Updates

Use `setConsent()` to write consent values directly to the SDK from JavaScript, without showing the privacy experience. This is intended for two scenarios:

1. **Consent your app collects itself**, for example from its own settings screen or from a page your app trusts.
2. **Legacy consent migration**: users already consented through an older flow, so carry their choice into the SDK and they aren't re-prompted. They aren't prompted again only when `values` holds a value for every notice in the experience, notice-only ones included: while any notice has no stored value, `shouldShowExperience` stays true and the experience shows once more, with the carried-over choices preselected. Call `setConsent()` after `initialize` resolves and before the experience shows, with `autoShowExperience` turned off. `setConsent()` only saves to Fides when an experience is loaded, so a call made before then stores consent on the device and never sends it to Fides. Pass the external provider consent method so Fides records the consent as carried over.

```ts
import { ConsentMethod, Janus } from "@ethyca/janus-sdk-react-native";

// Minimal call: local persist only, no server sync
await Janus.setConsent({ values: { analytics: true, marketing: false } });

// With server sync: requires an experience to be loaded
// Silently skips the network call if no experience is available
await Janus.setConsent({
  values: { analytics: true },
  consentMethod: ConsentMethod.save,
  saveToFides: true,
});

// Migrating consent recorded before Janus. Call after initialize resolves: the Fides save needs a loaded experience
// The method lets Fides tell it apart from a choice made in the experience
await Janus.setConsent({
  values: { data_sales_and_sharing: false },
  consentMethod: ConsentMethod.externalProvider,
  saveToFides: true,
});
```

`saveToFides` defaults to `false`, and a call without `consentMethod` stores the method as `unknown`. An `experienceSelectionUpdated` event is sent to all listeners after consent is written, identical to the event sent when a user saves in the privacy experience.

`setConsent()` resolves once the choices are stored. In a US notice experience with GPP enabled, the `IABGPP_*` keys follow shortly after, announced by `gppKeysUpdated`: when `setConsent()` resolves they are absent (Janus removes them when the choices change), or already the new ones if the write finished first. Read them on `gppKeysUpdated`. `setConsent()` never decodes a GPP string: to set the choices from one, use [`applyConsentString`](#apply-a-consent-string-from-another-source).

**On iOS, with `enableAtt` on and tracking denied or restricted,** `setConsent()` stores `false` for every non-exempt notice, even if you pass `true`, and saves that to Fides when `saveToFides` is set. ATT-exempt and notice-only notices keep the values you pass.

`clearConsent()` resets all stored consent values and optionally clears metadata timestamps:

```ts
await Janus.clearConsent(); // clear values, keep timestamps
await Janus.clearConsent({ clearMetadata: true }); // clear everything
```

With a page mounted through `useJanusWebView`, `clearConsent` also resets that page; on Android it resolves once the page's cookie is cleared.

### External User ID

Use `setExternalId()` to attach your application's own user identifier (for example an Auth0 `sub` or a database UUID) to every consent and notices-served request the SDK sends to Fides. Fides stores it on the identity of each request, which lets it link consent records to a known user, for data subject request correlation and for consent across a user's devices.

Call it after the user logs in. Pass `null` to clear the identifier on logout. The value is held in memory for the lifetime of the SDK and applied to all *subsequent* API calls; it does not update records already sent.

```ts
// After login: associate consent with your app's user ID
await Janus.setExternalId("auth0|abc123");

// On logout: stop associating consent with the user
await Janus.setExternalId(null);
```

### Sync consent on login

With `consentSync` on, Janus keeps a signed-in person's notice choices the same across their devices and the web, the same way FidesJS does with `fides_consent_sync`. It is off by default, and with it off Janus behaves as before. It needs Janus iOS and Android SDK 1.6.0, which this version pins.

```ts
await Janus.initialize({ apiHost, propertyId, consentSync: true });
```

When the person signs in, pass their ID and, if your backend has one, the `fides_string` it read for them from Fides' `current-privacy-preferences`:

```ts
await Janus.setExternalId("user-123", stringFromYourBackend);
```

The first call that links the device to that ID does two things. First, it sends the choices made on this device before sign-in, with the time they were made, so Fides keeps the newest choice for each notice. Second, it applies the choices in the string on this device only. Where the device and the string disagree, the opt-out wins, because the string carries no times. The age-signal gates and App Tracking Transparency still apply, so a string can opt a protected minor out but never in.

Later calls with the same ID ignore the string, so a string read before a recent save can't undo it. Call `setExternalId` again on each launch, because the ID is held in memory. If no experience is loaded yet, for example because `initialize` hasn't finished, the link runs once one loads.

On sign-out, call `clearIdentity()`. It clears the stored consent and gives the device a new device ID, so the next person starts fresh. Signing in as a different person does the same before linking. With sync on, `setExternalId(null)` also calls `clearIdentity()` when an ID is linked, and does nothing otherwise, so it is safe to call on every launch.

```ts
await Janus.clearIdentity();
```

`consentMetadata.consentChangedAt` is the time of the person's last choice (accept, reject, save or acknowledge), or `null` with sync off or before they have chosen.

### Lock notices

Lock a notice when your app decides its value, for example for an account type that must stay opted out of data sales. The person sees the toggle greyed out, and every button, Accept All and Reject All included, leaves the notice as it is.

**Opt the person out, then lock the notice.** Locking alone doesn't opt anyone out: it only freezes the current value, so a notice that is on by default would be locked on.

```ts
// Don't let Janus show the consent screen until the notice is locked
await Janus.initialize({
  apiHost: "https://privacy-plus.yourhost.com",
  autoShowExperience: false,
});

// 1. Link the account, if you use one
await Janus.setExternalId("user-123", stringFromYourBackend);

// 2. Opt the person out, unless they already are
const consent = await Janus.consent;
if (consent.data_sales_and_sharing !== false) {
  await Janus.setConsent({
    values: { data_sales_and_sharing: false },
    consentMethod: ConsentMethod.externalProvider,
    saveToFides: true,
  });
}

// 3. Lock the notice
await Janus.setDisabledNotices(["data_sales_and_sharing"]);

// 4. Show the consent screen
if (await Janus.shouldShowExperience) {
  await Janus.showExperience();
}
```

**Three rules**

1. **Keep this order.** Linking a different account clears the opt-out and the lock, so link first.
2. **Lock before you show the consent screen.** `autoShowExperience` is on by default, so turn it off as above. Otherwise the person could change the toggle before it locks.
3. **Do it on every launch and after every sign-in.** The lock isn't saved, and signing out or clearing consent removes it.

**Good to know**

- **To unlock,** pass an empty list. Each call replaces the previous list, and an open banner or modal updates at once.
- **What the lock covers:** the native Janus banner and modal, and FidesJS in pages shown with `useJanusWebView`. It doesn't cover the TCF screen, other web views, links that open in the browser, or your own consent screens.
- **In a page,** the lock adds to any notices the page locks itself, and unlocking takes away only yours. A `fides_disabled_notices` value in the page's URL replaces both. Changing the list restarts FidesJS in open pages, which drops choices the person hasn't saved, so lock before you open a page. Scripts on the page can read the list.
- **What can still change a locked notice:** your app, by calling `setConsent`, and synced choices when you link an account. App Tracking Transparency and the age signal can still turn one off.
- **On Android, timers pause while the Janus screen is open.** Code waiting for a `setTimeout` or a `fetch` response continues only once the screen closes. This is another reason to lock first.
- **`disabledNotices` in `initialize` also sets the list,** but you still need to opt the person out. Linking a different account before `initialize` finishes clears it.
- **If you set `consentFlagType` to `consentMechanism`,** compare with `"opt_out"` instead of `false` in step 2.

### Region and Geolocation

```ts
// The region Janus is using: from the configuration, IP geolocation, or a fallback
const region = await Janus.region;

// Look up the user's region from their IP address. Rejects with LOCATION_ERROR on failure
const location = await Janus.getLocationByIPAddress();
console.log(location.region, location.country); // "US-CA", "US", or null when unknown

// The experience Janus loaded, or null
const experience = await Janus.currentExperience;
console.log(experience?.region, experience?.isTCFExperience);
```

### WebView Integration

`useJanusWebView` lets you show your own web pages in the app with the consent the user already gave. It adapts a `react-native-webview` `WebView` rather than giving you a Janus web view: spread the props it returns on your `WebView`. Once the user has chosen in the app, the page skips its banner, uses the app's consent and device ID from the first load, and picks up later changes without reloading. Its FidesJS events reach `addConsentEventListener` as `webviewFides*` events, so the app can react to them: the events from each page load and from the page's own banner and modal. The hook drops the `webviewFidesUpdating` and `webviewFidesUpdated` events that its own consent pushes cause, so a change made in the app reaches your listener once, as `experienceSelectionUpdated`.

Your app installs `react-native-webview` itself: `npx expo install react-native-webview` in an Expo app, or `npm install react-native-webview` in a bare one. It includes native code, so build the app again afterwards (in a bare app, run `pod install` for iOS first).

```tsx
import { WebView } from "react-native-webview";
import { useJanusWebView } from "@ethyca/janus-sdk-react-native";

export function ArticleScreen() {
  const { webViewProps, ready } = useJanusWebView({
    url: "https://www.example.com/article",
  });

  // The seed has to be in place before the page starts loading
  if (!ready) {
    return null;
  }

  return <WebView {...webViewProps} style={{ flex: 1 }} />;
}
```

The hook takes the page's `url`, `disablePageSaves` (default `true`) and an optional `onMessage` for the page's own messages; the Janus bridge's messages are handled by the hook. `ready` is false until the app's consent has been read into the seed, and on Android written to the WebView cookie store. Mount the `WebView` only once it's true: the seed runs when the page starts, so a later one never reaches it. Call `Janus.initialize` before mounting.

`webViewProps` includes the `ref` the hook uses to push consent changes into the page, so spread it as is and don't pass your own `ref` after it. To reach the `WebView` yourself, for example to call `reload()`, use `webViewProps.ref.current`.

For the page to use the app's consent:

- Load `fides.js` from your Privacy Center in `<head>`, before any ad tag.
- Add `gpp=true` where the US Global Privacy Platform applies.
- Leave `fides_overrides.fides_string` unset, since the hook passes the consent string for you.

FidesJS needs a modern WebView: it uses `crypto.randomUUID` and `Object.hasOwn`, which need Chrome 93 or later on Android and iOS 15.4 or later. Emulator images without Google Play, and devices that haven't updated Android System WebView, can run an older WebView, where `fides.js` fails at start-up and the page gets no consent. This is separate from what the GPP engine needs, described under [Global Privacy Platform (GPP)](#global-privacy-platform-gpp).

You can also render through your own native `WebView` subclass, for example one registered with an ad SDK, by passing it as `nativeConfig={{ component: MyWebView }}` next to `webViewProps`.

#### One-Way Consent Sync

The iOS, Android and Flutter SDKs' managed web views sync consent both ways. `useJanusWebView` doesn't: consent flows one way, from the app to the page.

- **App → page:** the hook sends changes made through this package, such as a choice in the experience, `setConsent` or `clearConsent`, into every mounted page with the bridge's `UpdateConsent` message, and rebuilds each page's seed so a reload starts from the new consent. A change your app's native code makes to Janus directly reaches open pages only on their next consent event, or when they remount.
- **Page → app:** nothing. A choice made in the page's own banner or modal isn't applied to the app's consent, and by default the page doesn't save consent or record notices served itself (`disablePageSaves`), since the app records both. Keep consent changes in the app: don't offer the page's consent controls inside the app, and send users to the app's privacy settings instead.

`disablePageSaves` only covers the seeded site. Pages on other sites the user navigates to save consent and record notices served as usual. With `disablePageSaves: false`, a choice saved in the page reaches Fides directly, but still not the app.

#### Seeding a Web View Yourself

`useJanusWebView` seeds and updates its pages for you. To connect a web view without the hook, use `JANUS_WEBVIEW_BRIDGE`, the bridge script the hook injects, and `Janus.webViewConsent`, which returns what the hook seeds a page from in one read:

```ts
const {
  consent,
  fidesString,
  createdAt,
  updatedAt,
  consentMethod,
  versionHash,
  fidesUserDeviceId,
  nonApplicableNoticeKeys,
  ageSignal,
  disabledNotices,
  consentChangedAt,
  linkedExternalId,
} = await Janus.webViewConsent;
```

Call it after `initialize` resolves. Before that, Android rejects with `UNEXPECTED_ERROR`, like the other consent getters, while iOS resolves with whatever consent is stored and still creates the device ID.

- **`fidesString` is the string to give a page.** Its GPP part is empty in every experience, TCF included, because the page's FidesJS builds its own GPP string from the consent, and in a TCF experience from the TC string. The other parts, such as the TC and AC strings, are kept, and it is `""` when they are all empty. Don't seed a page with `Janus.fidesString`, which is the app's own string, GPP part included.
- **`fidesUserDeviceId`** is the `fides_user_device_id` the native SDK sends to Fides, so the app and the web view report consent under the same identity. Reading it creates one when none is stored, and replaces it once it's a year old.
- **`nonApplicableNoticeKeys`** lists the notices the current experience doesn't apply in this region. With `consentNonApplicableFlagMode: "include"`, `consent` reports them as given although the user never saw them, so leave them out of anything you treat as the user's choice.
- **`ageSignal`** is the bracket to pass FidesJS as its `fides_age_signal` option, or `null` while the age signal is off.
- **`disabledNotices`** lists the notices locked with `setDisabledNotices`, to pass FidesJS in `window.fides_overrides.fides_disabled_notices`, joined with commas, or `","` when it's empty (FidesJS ignores an empty value). On `disabledNoticesUpdated`, set it again and call `Fides.init()`.
- **`consentChangedAt`** is when the person last made a choice in the app, as in `Janus.consentMetadata`.
- **`linkedExternalId`** is the external ID the device is linked to with `consentSync` on, or `null` with sync off or nothing linked. Give it to the page as `identity.external_id`, beside `fides_user_device_id`.

The hook uses it this way:

1. **Before the page loads,** it writes the `fides_consent` cookie FidesJS would have saved for the app's consent: `consent` without the non-applicable notices, the timestamps and consent method, `fidesString`, the version hash and `fidesUserDeviceId`, with `linkedExternalId` as `external_id` while the device is linked, at the broadest domain of the page's site. Until the user has chosen in the app (`updatedAt` is `null`), it writes no consent: while the device is linked, the cookie holds only the identity, and otherwise it writes no cookie and deletes any `fides_consent` cookie the page already has, so the page starts with no consent. On Android it also writes the cookie into the WebView's native cookie store before `ready` turns true.
2. **It never sets `fides_overrides.fides_string`,** which would leave the page's GPP signal not ready. It passes `ageSignal` as `fides_age_signal`, and adds `disabledNotices` to the page's `fides_disabled_notices`, once FidesJS starts.
3. **When the app's consent changes,** it rebuilds each mounted page's seed and sends the change into the open page with `UpdateConsent`, which carries the same GPP-less `fidesString`. After `clearConsent`, it deletes each page's cookie, or keeps only the identity while the device is linked, and reloads it. A `gppKeysUpdated` event alone sends nothing, since the page's choices haven't changed.
4. **When the device ID or the linked ID changes,** it writes the new cookie into each open page and reloads it, because FidesJS keeps the identity it started with in memory and an `UpdateConsent` message can't change it. This happens at a link, a sign-out, and when the native SDK replaces a year-old device ID. After a sign-out the page has no consent and makes its own device ID, which stays different from the app's until the person chooses in the app.

#### Things to know

- **Host the page on your own domain.** The hook seeds the page's site and trusts bridge messages only from frames on it. It takes the site as the host's last two labels, or three under a country-code second level such as `co.uk`, so serve pages from your site's registrable domain, such as `www.example.com`, rather than a shared hosting domain such as `github.io`.
- **Make sure `fides.js` loads.** When it doesn't, consent changes never reach the page, and the app isn't told. The next load still starts from the app's consent.
- **A page that isn't open at sign-out keeps its cookie.** `clearIdentity()` restarts the pages that are open, but it can't delete cookies from pages the app isn't showing. Such a page still holds the previous person's `external_id` until the hook seeds it again, which replaces it. If a page can be reached another way, such as in the system browser, don't rely on sign-out alone to remove it.
- **On Android, `initialize` and `clearConsent` can wait for a cookie write.** With a page mounted, they wait for a write to the page's cookie that is already in progress, so the cookie never ends up behind the app's consent.

[Show web pages with the app's consent](https://www.ethyca.com/docs/consent/reference/react-native-web-views) has more on the page requirements, the hook's options and events, and its limits.

### Native Ad SDKs

Janus lets your native ad SDKs and in-page ad tags respect the same choice:

- **Native ad SDKs** read the IAB keys Janus writes to the device: the TCF keys (`IABTCF_TCString` and related keys), with `IABTCF_gdprApplies` 1 in a TCF experience and 0 outside one (see [IAB TCF Keys](#iab-tcf-keys)), and the GPP keys (`IABGPP_HDR_GppString` and related keys) in a US notice experience with GPP enabled, and in a TCF experience with **Enable TC string** on. Start them after an `experienceSelectionUpdated` event, or straight after `initialize` when `shouldShowExperience` is false. The GPP keys are written just after that event, so refresh or reconfigure ads that read them on `gppKeysUpdated`.
- **Ad tags in a web view,** such as Google Publisher Tag, read consent from the page's FidesJS. Show those pages through `useJanusWebView` so the tags get the app's consent. Registering the web view with Google Mobile Ads doesn't pass consent to them.
- **Ad SDKs that don't read IAB keys** take consent through their own APIs: pass them values from `Janus.consent` when it changes.

### Complete Example

```tsx
import { useEffect, useState } from "react";
import { Button, Text, View } from "react-native";
import {
  Janus,
  JanusError,
  JanusEventType,
  type ConsentValues,
} from "@ethyca/janus-sdk-react-native";

export function PrivacyApp() {
  const [consent, setConsent] = useState<ConsentValues>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Listen before initialize so no event is missed
    const subscription = Janus.addConsentEventListener((event) => {
      if (event.eventType === JanusEventType.experienceSelectionUpdated) {
        Janus.consent.then(setConsent);
      }
      if (event.eventType === JanusEventType.gppKeysUpdated) {
        // Refresh native ad SDKs that read the IABGPP_* keys
      }
    });

    Janus.initialize({
      apiHost: "https://privacy-plus.yourhost.com",
      privacyCenterHost: "https://privacy-center.yourhost.com",
      propertyId: "FDS-A0B1C2", // Optional: only when your experiences are scoped to a property
    })
      .then(async () => {
        setConsent(await Janus.consent);
        setReady(true);
      })
      .catch((error: unknown) => {
        if (error instanceof JanusError) {
          console.warn(error.code, error.message);
        }
      });

    return () => subscription.remove();
  }, []);

  if (!ready) {
    return <Text>Loading…</Text>;
  }
  return (
    <View>
      {Object.entries(consent).map(([key, value]) => (
        <Text key={key}>
          {key}: {String(value)}
        </Text>
      ))}
      <Button title="Privacy Settings" onPress={() => Janus.showExperience()} />
    </View>
  );
}
```

### Controlling Privacy Experience Display

By default, Janus shows the privacy experience automatically after a successful initialization when `shouldShowExperience` is true. You can control this with the `autoShowExperience` configuration option.

#### Option 1: Automatic display (default)

```ts
// With autoShowExperience true (the default), Janus shows the experience
// after initialization when shouldShowExperience is true
await Janus.initialize({
  apiHost: "https://privacy-plus.yourhost.com",
  autoShowExperience: true,
});
```

#### Option 2: Manual control

```ts
// Initialize without showing the experience
await Janus.initialize({
  apiHost: "https://privacy-plus.yourhost.com",
  autoShowExperience: false,
});

// Decide when to show it
if (await Janus.shouldShowExperience) {
  // Show at the appropriate time in your app flow
  setTimeout(() => {
    Janus.showExperience();
  }, 2000);
}
```

### TCF Experience Detection

```ts
// Whether the current experience is a TCF (Transparency and Consent Framework) experience
const isTCF = await Janus.isTCFExperience;
```

### IAB TCF Keys

In a TCF experience, Janus writes the `IABTCF_*` keys to the platform's default storage (UserDefaults on iOS, the default SharedPreferences on Android) from the stored TC string, with `IABTCF_gdprApplies` 1. Outside a TCF experience it keeps the TC string and the other `IABTCF_*` keys and sets `IABTCF_gdprApplies` to 0, so ad SDKs stop applying the TC string. Janus sets the value for the experience it loads at every launch and every `initialize`, not only when the user saves:

| Experience for the region | `IABTCF_gdprApplies` |
|---|---|
| TCF | 1, with every `IABTCF_*` key rewritten from the stored TC string |
| Notice (banner and modal, modal, or consent form) | 0, with the TC string and the other keys kept |
| None: the fetch succeeds and the region has no experience, or only an overlay or Privacy Center experience | 0, with the TC string and the other keys kept |
| Headless | Unchanged, so your app's own consent UI can write the keys |
| The fetch fails (offline, or an error) | Unchanged |

- **Only once Janus has TCF state.** Janus writes 0 only once it has written `IABTCF_*` keys or holds a TC string. A user who was never in a TCF experience gets no `IABTCF_*` keys.
- **CMP keys with 0.** When Janus writes 0 and no `IABTCF_CmpSdkID` is stored, it also writes `IABTCF_CmpSdkID` and `IABTCF_CmpSdkVersion`.
- **Back in a TCF experience,** `IABTCF_gdprApplies` is 1 again with the same TC string, and the move back doesn't show the TCF experience again.
- **`clearConsent()`** removes every `IABTCF_*` key.

### Banner Mode

By default, Janus shows every non-TCF experience as a full-screen modal. Set `enableBannerMode: true` to show `banner_and_modal` experiences as a compact banner first, as on the web. The banner offers Reject All, Accept All, and a Manage preferences button that opens the full modal.

```ts
await Janus.initialize({ apiHost, propertyId, enableBannerMode: true });
```

When banner mode is on:

1. **The banner only appears while consent is still needed**, that is, when `shouldShowExperience` is true. Once the user has made a choice, `showExperience` opens the full modal directly, so a "Privacy settings" link in your app skips the banner.
2. **Dismissing the banner saves implied consent.** The close button, or the Android back button, saves each notice's default with the `dismiss` consent method when the user has no saved consent yet. Implied consent doesn't count as a choice, so the banner shows again on the next `showExperience`, as it does on the web.
3. **The experience config sets the text and buttons.** The banner uses `banner_title` and `banner_description`, falling back to `title` and `description`. `layer1_button_options` picks the buttons: `acknowledge`, or an experience whose notices are all notice-only, shows a single Acknowledge button.
4. **A non-dismissable experience keeps the banner up** until the user makes a choice.

TCF experiences and `modal` experiences are unaffected.

### Minor Age Signal

App store age laws, such as California's Digital Age Assurance Act (AB 1043) from 2027, have the app store tell each app the user's age bracket. Once an app has that signal, the CCPA treats it as knowing the user's age, so it may not sell or share the data of a user under 16 for targeted ads without opt-in. The native iOS and Android SDKs apply this for you: when the user is under 16, they opt every GPC-flagged, non-notice-only notice out before showing an experience or reporting consent. This package passes the settings through, so the behavior is the same on both platforms. See the [iOS](https://github.com/ethyca/janus-sdk-ios/blob/main/iOSImplementationGuide.md) and [Android](https://github.com/ethyca/janus-sdk-android/blob/main/AndroidImplementationGuide.md) implementation guides for the full rules.

**Requires Fides 3.3.0 or later.** With an older Fides server, Janus still applies the age signal on the device, but Fides saves its opt-outs without the `age_signal` and `parental_consent` reasons, and the FidesJS in your web views doesn't apply the bracket itself.

#### Where the bracket comes from

1. **The app store.** Set `enableAgeSignal: true`, and Janus asks the platform for the user's age range during `initialize`: Apple's Declared Age Range API on iOS 26 or later, and Google Play Age Signals on Android. If the platform fails, times out, or the user declines to share, the bracket is `unknown` and initialization completes normally. iOS presents its own sheet from the top-most view controller, so call `initialize` once your first screen is visible.
2. **Your app.** If you already know the user's age range, pass `ageBracket` to `initialize`, or call `setAgeSignal` when it arrives later. A bracket from your app always wins.

```ts
import { AgeBracket, Janus } from "@ethyca/janus-sdk-react-native";

// Source 1: Janus reads the app store age signal during initialize
await Janus.initialize({ apiHost, propertyId, enableAgeSignal: true });

// Source 2: your app already has the bracket
await Janus.initialize({ apiHost, propertyId, ageBracket: AgeBracket.age13To15 });

// Or, for a bracket that arrives after initialize
await Janus.setAgeSignal(AgeBracket.age13To15);
```

The brackets are `under13`, `age13To15`, `age16To17`, `adult`, and `unknown`. A bracket passed through `setAgeSignal` after `initialize` can arrive after an experience has already shown, so in that case set `autoShowExperience: false` and call `showExperience()` after `setAgeSignal`.

#### Platform setup for `enableAgeSignal`

1. **iOS** needs the `com.apple.developer.declared-age-range` entitlement. With Expo, set the plugin's `enableAgeSignal` option; otherwise add the Declared Age Range capability in Xcode.
2. **Android** needs `implementation "com.google.android.play:age-signals:0.0.4"` in `android/app/build.gradle`, which requires `minSdk` 23. With Expo, the plugin's `enableAgeSignal` option adds it.

#### Parental consent for a child under 13

An under-13 notice can only be switched on through your app, once it has verified a parent's consent:

```ts
import { ConsentMethod, Janus } from "@ethyca/janus-sdk-react-native";

await Janus.setConsent({
  values: { data_sales_and_sharing: true },
  consentMethod: ConsentMethod.parentalConsent,
  saveToFides: true,
});
```

Opt-outs that Janus applies are saved to Fides with `ConsentMethod.ageSignal` (`age_signal`), and a parent's opt-in with `ConsentMethod.parentalConsent` (`parental_consent`). The bracket itself never leaves the device.

#### Web views

Pages shown with `useJanusWebView` get the bracket the native SDK applies, as FidesJS's `fides_age_signal` option, so FidesJS applies the same rules: restricted notices start off, and Accept All or the page's own `Fides.updateConsent` can't turn them on for a minor. The hook writes the option only once FidesJS starts on the page, only in the top frame, and only on the seeded site, and it updates open pages when the bracket changes (the `ageSignalUpdated` event). `Janus.webViewConsent` reports it as `ageSignal`, or `null` while the age signal is off.

Like the page's other overrides, the bracket can be read by any script on the page. Don't load third-party tags that read `fides_overrides` on pages you show in the app.

### Apple App Tracking Transparency (ATT) — iOS only

Apple requires apps to ask before they track users across other companies' apps and websites. Set `enableAtt: true` to have Janus show that prompt and reflect the answer in consent. Android has no equivalent, so `enableAtt` does nothing there.

```ts
await Janus.initialize({ apiHost, propertyId, enableAtt: true });
await Janus.showExperience();
```

The prompt and the locking happen when the experience is shown, not at `initialize`:

1. **The prompt comes first.** When you call `showExperience`, or Janus shows the experience itself because of `autoShowExperience`, Janus asks for tracking first. It then shows the consent experience.
2. **If the user denies or restricts tracking,** notices that depend on tracking are set to opt out and locked, so the user can't turn them back on in the experience, and the pre-set consent is stored with `consentMethod: "att_denied"`, so it can be told apart from a choice the user made. In a TCF experience, only the custom notices are locked: ATT doesn't apply to TCF purposes, special features or vendors, which stay editable.
3. **If the user allows tracking,** nothing is locked.

iOS only ever shows the prompt once per install. After that, Janus uses the answer the user already gave. It also re-checks the status on its own when the app returns to the foreground, so a user who turns tracking off in the iOS Settings app gets non-exempt notices switched off without waiting for the next experience. When tracking is later allowed, the toggles unlock, but Janus doesn't switch anything back on.

#### Required Info.plist Key

The system prompt needs `NSUserTrackingUsageDescription` in your app's Info.plist. In an Expo app, the config plugin's `userTrackingPermission` option sets it. In a bare app, add it to `ios/<YourApp>/Info.plist`:

```xml
<key>NSUserTrackingUsageDescription</key>
<string>We use this to deliver personalized content and measure ad performance.</string>
```

Without this key, the prompt crashes the app at runtime.

#### Moving from `expo-tracking-transparency`

If your app asks for tracking itself today, with `requestTrackingPermissionsAsync` from `expo-tracking-transparency`:

1. Stop calling `requestTrackingPermissionsAsync`.
2. Set `enableAtt: true` in the Janus configuration.
3. Keep `NSUserTrackingUsageDescription`. You can keep `expo-tracking-transparency` in your plugins just for that, or remove it and set `userTrackingPermission` on the Janus plugin instead.

Existing users have already answered your app's prompt, so iOS won't show it again. The first time Janus shows the experience, it reads their earlier answer: users who denied tracking get the same locked, opted-out notices as a new user who denies it, with no second prompt. Only new installs see the prompt, and Janus is the one that shows it.

With `enableAtt: false`, the default, Janus doesn't ask for tracking, doesn't read the answer and doesn't lock any notices. Your app can keep asking with `expo-tracking-transparency`, and decide for itself what a denial means for tracking SDKs.

#### ATT-Exempt Notices

By default, nearly all notices apply to ATT, meaning they are opted out when tracking is denied. The exception is notices meant for information only, such as an "Essential" notice, which can't be opted out of. A standard notice can also be configured with `att_exempt` in the Admin UI, so that it's unaffected when tracking is denied and its toggle stays interactive.

### Global Privacy Platform (GPP)

In a US notice experience with GPP enabled, the native SDKs write the IAB Global Privacy Platform (GPP) string and the `IABGPP_*` keys to the platform's default storage (UserDefaults on iOS, the default SharedPreferences on Android), so native ad SDKs that read the IAB in-app keys get the user's US privacy choices. Janus builds the string on the device with the same code FidesJS uses on the web, with no network call. This package forwards the calls and the event described here.

#### Requirements

- **This package at 0.3.0 or later**, the first release with GPP support. It needs Janus iOS and Android SDK 1.5.0 or later, which the package pins for you. Coming from an earlier version changes native code, so it needs a new App Store and Google Play build, not an over-the-air update.
- **What 0.4.0 adds.** The default keys before a choice, the header-only keys when no section applies, a section with no notice mapped to it, and GPP section 2 in a TCF experience need this package at 0.4.0 or later, which pins Janus iOS and Android SDK 1.6.0. Before that, Janus writes keys only after a choice, writes none when there is nothing to encode or in a TCF experience, and also encodes child notices; from 0.4.0 it encodes top-level notices only, as FidesJS does.
- **A notice experience with GPP enabled.** In the Admin UI, turn GPP on under **Settings** → **Consent framework** and map your US privacy notices to GPP fields, as you would for FidesJS. See [Configuring the Global Privacy Platform](https://www.ethyca.com/docs/consent/guides/configure-gpp-consent). There is nothing to turn on in the SDK: Janus writes the keys whenever the experience has GPP enabled.
- **TCF experiences.** Janus writes the `IABTCF_*` keys as before. When GPP is on and **Enable TC string** is on in the GPP settings, Janus also writes GPP section 2, built from the stored TC string as FidesJS builds it: `IABGPP_HDR_Sections` and `IABGPP_GppSID` are `2`, and `IABGPP_2_String` holds the section. These keys follow every `IABTCF_*` write, and `gppKeysUpdated` fires once they are written. There are none before a TC string is stored, and Janus removes them on `clearConsent` and when the stored consent expires. With **Enable TC string** off, Janus writes no `IABGPP_*` keys in a TCF experience.

On Android, the engine runs in a hidden WebView that Janus creates the first time it needs it, after `initialize`, only in your app's main process. Every device this package supports (Android 7.0 or later) can run it. The WebView is never shown and loads nothing from the network. If your app turns on WebView debugging, the engine's inputs (the user's choices and region) can be inspected like your other WebViews. Janus never turns it on.

#### What Janus writes

| Key | Value |
|---|---|
| `IABGPP_HDR_Version` | The GPP header version, such as `1` |
| `IABGPP_HDR_Sections` | The section IDs in the string, joined with `_`, such as `7` or `7_8`, and empty when no section applies |
| `IABGPP_HDR_GppString` | The full GPP string |
| `IABGPP_GppSID` | The section IDs that apply to this user, joined with `_`, or `-1` when no section applies |
| `IABGPP_<id>_String` | One key per section, holding that section's string, such as `IABGPP_7_String` |

Every value Janus writes is a string. `Janus.fidesString` carries the same GPP string in its third part, so in a US experience without TCF it reads `,,<GPP string>`. Beside the keys, Janus keeps bookkeeping entries of its own in the same storage that record what it last wrote, under names starting with `com.ethyca.janus.gpp_`. Don't edit or remove them.

Janus writes the keys:

1. **After each change of choices**, once it has encoded them: a save in the experience, `setConsent`, `applyConsentString`, or an opt-out applied by the minor age signal.
2. **At launch, for a user who has already chosen**, when the keys on the device are out of date: another SDK changed them, the app was killed before Janus wrote them, or the experience's GPP settings or the user's region changed.
3. **At launch, for a user who has not chosen yet**, when the experience gets the default keys: the keys FidesJS publishes before a choice, and Janus fires `gppKeysUpdated`.

An experience gets the default keys when it has GPP on and either every top-level notice defaults to opted in or the experience's component is a modal, headless or consent form. A top-level notice that defaults to acknowledge doesn't count as opted in, and child notices aren't checked. The keys encode each notice's default, or the value a dismissed banner stored for it. Nothing is stored as a choice and the banner still shows. Janus writes no default keys while another consent tool's `IABGPP_*` keys are on the device, or while a version 1 `IABUSPrivacy_String` in the same storage records an opt-out of sale (its third character is `Y`). In any other case, the first keys appear when the user first saves. While the banner is due again because the experience has notices the user hasn't answered, the previous keys stay in place until the user answers.

Two things follow from the default keys:

1. **Keys on the device don't mean the user has chosen.** To tell whether they have, use `Janus.consentMetadata` or `shouldShowExperience`, not the presence of `IABGPP_*` keys. Expect `gppKeysUpdated` at launch for a user who hasn't chosen.
2. **A minor's opt-outs follow the age signal.** When the age bracket arrives after `initialize` (through `setAgeSignal`), the default keys written at launch don't reflect it until then. If an SDK that reads the `IABGPP_*` keys starts before the bracket arrives, start it after `setAgeSignal` instead.

Janus removes the keys:

- **When choices change**, until the new ones are written, so the keys never describe a choice the user no longer holds.
- **When GPP is off in the experience.**
- **When you call `clearConsent()`**, when the stored consent expires after a year, and when the current experience is a TCF experience with **Enable TC string** off.
- **At a later launch where the default keys no longer apply**, for a user who has not chosen yet: Janus removes the keys it wrote.

With GPP on, Janus writes keys even when there is nothing to signal, as FidesJS does. When no GPP section applies to the user's region, the keys hold the header-only string `DBAA`: `IABGPP_HDR_GppString` is `DBAA`, `IABGPP_HDR_Sections` is empty, `IABGPP_GppSID` is `-1`, and there is no `IABGPP_<id>_String` key. When a section applies but no notice is mapped to it for the region, Janus writes that section with every notice field at its default, and the MSPA fields and the GPC subsection set. With GPP off, Janus writes no keys.

Janus never reads an `IABGPP_*` key as consent, whoever wrote it. Keys another consent tool left on the device stay in place until the user's first choice in Janus replaces them, and outside a change of choices Janus only removes keys it wrote itself. When keys Janus wrote no longer match the string it stored, for example because another SDK overwrote them, Janus removes them at the next launch and writes them again from the stored choices.

#### Read the keys on start-up

Register a `gppKeysUpdated` listener before `initialize`, and read the keys once after `initialize` resolves:

```ts
import { Janus, JanusEventType } from "@ethyca/janus-sdk-react-native";

// 1. Register the listener before initialize, so it also hears the keys Janus writes at launch
const subscription = Janus.addConsentEventListener(async (event) => {
  if (event.eventType === JanusEventType.gppKeysUpdated) {
    // The IABGPP_* keys now match the user's choices
    const values = await Janus.getIABGPPValues();
    console.log("GPP string:", values.IABGPP_HDR_GppString ?? "none");
    // Reload or reconfigure your native ad SDKs here
  }
});

// 2. Read the keys once initialize resolves
await Janus.initialize({ apiHost, propertyId });
// The IABGPP_* keys on the device, empty when there are none
const gppValues = await Janus.getIABGPPValues();
const gppString = gppValues.IABGPP_HDR_GppString;
```

You need both at launch. When the stored keys are already current, Janus doesn't write them and no event fires, so the read after `initialize` is how you get them. When they are out of date at launch, the read after `initialize` may be empty, or may still hold the keys from before the change; when Janus rewrites them, the new keys arrive with `gppKeysUpdated`. They are already gone when another SDK changed them or the app was killed before they were written, and they are still the previous ones when the experience's GPP settings or the user's region changed.

`getIABGPPValues` reports every `IABGPP_*` key in the platform's default storage, including keys another tool wrote. On Android it's empty until `initialize` has been called.

#### Wait for `gppKeysUpdated`

`setConsent` resolves when the choices are stored, and Janus writes the GPP keys just after: usually within a few milliseconds, and up to about a second for the first encode after launch, which starts the consent engine (on Android, its hidden WebView). When `setConsent` resolves, and when `experienceSelectionUpdated` arrives, the GPP keys, and the GPP part of `Janus.fidesString` and of the event's `fidesString` detail, are absent (Janus removes them when the choices change), or already the new ones if the write finished first. Read the keys, and refresh or reconfigure native ads, on `gppKeysUpdated`, with the listener above.

What to know about the event:

- **It has no `detail`.** Read `Janus.getIABGPPValues()` or `Janus.fidesString` when it arrives.
- **It arrives after the update event of the change it encodes:** `experienceSelectionUpdated`, or `consentUpdatedFromWebView` for a choice saved in a web view.
- **It fires each time Janus writes keys:** after a change of choices, an applied consent string, or a rewrite at launch. The new string can equal the previous one.
- **It doesn't fire when the keys are removed**, or at a launch where the keys were already current. In particular, `clearConsent` removes the keys without the event: refresh or reconfigure your native ad SDKs yourself after clearing.

#### Apply a consent string from another source

`applyConsentString` takes a consent string with a GPP part, such as a signed-in user's choice saved on your server or the `IABGPP_HDR_GppString` another consent tool left, decodes it against the current experience, and sets the notice choices from it. It is the only call that decodes a string: `setConsent` never does, and in a notice experience it doesn't store the GPP part of a string you pass it.

```ts
import { ApplyConsentStringOutcome, Janus } from "@ethyca/janus-sdk-react-native";

// A consent string (TC,AC,GPP) or a GPP string alone. This sample is a placeholder
// US National (section 7) string: it applies only to an experience that maps that section
const { outcome, clampedNoticeKeys } = await Janus.applyConsentString(
  "DBABLA~BEAQAAAAAABY.QA",
);
if (outcome === ApplyConsentStringOutcome.applied) {
  // Stored. clampedNoticeKeys lists the notices that weren't stored as decoded
  console.log("Applied; not stored as decoded:", clampedNoticeKeys);
}
```

The string must carry a section that the current experience maps: the sample above returns `invalid` in an experience for a state section such as US-UT. To get a test string for your experience, save a choice in the experience on another install and read its `IABGPP_HDR_GppString`.

| `outcome` | Meaning |
|---|---|
| `applied` | The decoded choices were stored with the `external_provider` consent method and sent to Fides (unless `saveUserPreferencesToFides` is off), and `experienceSelectionUpdated` fired. Janus then writes its own GPP keys from the new choices and fires `gppKeysUpdated`. `clampedNoticeKeys` names the notices stored differently from the string: an opt-in that a consent lock kept off (the minor age signal, or on iOS App Tracking Transparency when `enableAtt` is on and tracking is denied), or a notice-only notice, which stays on. |
| `unchanged` | The decoded choices, after consent locks such as the minor age signal, equal the stored ones, so nothing was stored and no event fired. |
| `discarded` | Nothing was stored: a choice was saved (by the user, by a web view, including a GPC save, or on iOS by the App Tracking Transparency opt-out), consent was cleared or the experience changed while the string was being decoded, or the consent engine failed or was unavailable. A dismissed banner doesn't discard it: the decoded choices replace the implied consent the dismissal stored. |
| `invalid` | Nothing was stored: the string has no GPP part, is malformed, or sets no notice this experience maps; Janus isn't initialized or no experience is loaded (call it after `initialize` resolves); or the current experience is a TCF experience. |
| `unknown` | The native SDK reported an outcome this version of the package doesn't know. Read `consent` to see what is stored, and don't call again with the same string. |

`clampedNoticeKeys` is empty unless `outcome` is `applied`. The promise resolves once the string has been applied or not, and rejects with a `JanusError` only if the native call fails.

How it works:

- **Only mapped notices change.** Each notice the experience maps to a GPP field is set from the string. Other notices keep their stored values. Fields that no notice in this experience maps are not carried over, because Janus writes its own string from the resulting choices.
- **The string wins over stored consent.** There is no timestamp comparison. Pass only a string from a source your app trusts, never one taken from a link, and call it once rather than at every launch, since each call overrides what the user has chosen since.

#### Web views

Pages shown with `useJanusWebView` build their own GPP string with their FidesJS, from the app's notice choices. In every experience, TCF included, the cookie the hook seeds, the update message it sends and `Janus.webViewConsent` carry the fides string with its GPP part empty, so the app's GPP part never replaces the page's. `Janus.fidesString` is the app's own string, GPP part included, so don't seed a page with it. `gppKeysUpdated` sends nothing to pages, since the page's choices haven't changed.

The page's string and the app's match, except in one case:

- **Global Privacy Control.** The app has no GPC signal, so Janus always encodes it as off. A page whose browser sends GPC builds a different string.

#### Migrate from another consent tool

The `IABGPP_*` keys your previous consent tool wrote stay on the device until the user's first choice in Janus, and Janus writes no default keys while they are there, so they keep signalling that user's earlier choice. To carry the choice into Janus itself, so that the experience shows it and later saves keep it, apply the old string once, right after `initialize` and before the experience shows, for users who haven't chosen in Janus yet:

```ts
import { ConsentMethod, Janus } from "@ethyca/janus-sdk-react-native";

await Janus.initialize({ apiHost, propertyId, autoShowExperience: false });

if (!(await loadGppMigratedFlag())) {
  // Skip a user who has already chosen in Janus, whose choice the old string would override,
  // and a string Janus wrote itself, the defaults it writes before a choice
  const { updatedAt, consentMethod } = await Janus.consentMetadata;
  const hasChosenInJanus = updatedAt !== null && consentMethod !== ConsentMethod.dismiss;
  const { IABGPP_HDR_GppString: previous } = await Janus.getIABGPPValues();
  const writtenByJanus = previous === (await Janus.fidesString).split(",")[2];
  if (typeof previous === "string" && !hasChosenInJanus && !writtenByJanus) {
    // Apply it once, whatever the outcome: a later call would override the user's newer choices
    await Janus.applyConsentString(previous);
  }
  await saveGppMigratedFlag();
}

if (await Janus.shouldShowExperience) {
  await Janus.showExperience();
}
```

The two checks keep the string from overriding what Janus already holds:

1. **A choice the user made in Janus.** Janus wrote no `IABGPP_*` keys before 1.5.0, so an app that moved to Janus earlier can still hold the previous tool's keys for users who have since chosen in Janus, and `applyConsentString` lets the string win over stored consent. Only the implied consent a dismissed banner stores doesn't count as a choice.
2. **Janus's own keys.** From 1.6.0, Janus writes default keys at launch for a user who hasn't chosen. A string equal to the GPP part of Janus's own fides string came from Janus, not from the previous tool, and applying it would record those defaults as the user's choice.

The sample sets the flag either way. In INCLUDE mode (`consentNonApplicableFlagMode`), the notice-only consent Janus stores during `initialize` carries a timestamp and the `acknowledge` method, so the first check counts it as a choice and the migration is skipped: the user keeps the previous tool's keys until their first save in Janus. A minor's age-signal opt-outs stay in place: `applyConsentString` doesn't turn on a notice the age signal keeps off.

`loadGppMigratedFlag` and `saveGppMigratedFlag` stand for your app's own storage. Only the fields this experience maps to notices are carried over. Once the string is applied, Janus writes its own keys from the resulting choices, replacing the previous tool's.

After `applied`, `shouldShowExperience` usually stays true: the notices the string doesn't map, notice-only ones included, have no stored choice yet. So the user sees the experience once, with the carried-over choices preselected, and saving it records them.

#### Privacy notes

- Every SDK in your app can read the `IABGPP_*` keys, not only ad SDKs, and those SDKs may send the string on with their requests.
- The Global Privacy Control flag is always off in the app's string.
- The GPP string is not sent to Fides. Fides stores the notice preferences, and the string is a local encoding of them.
- No GPP field is set from the minor age signal's bracket. A minor's string differs from an adult's only through the notices the age signal opted out, which an adult could opt out of too.

#### Troubleshooting

| What you see | Why, and what to do |
|---|---|
| `getIABGPPValues()` is empty right after `setConsent()` or in an `experienceSelectionUpdated` listener | Janus removes the keys when the choices change and writes the new ones just after. Read them on `gppKeysUpdated`. |
| `getIABGPPValues()` is empty, or still holds the previous keys, right after `initialize` resolves, for a user who has already chosen | Janus is rewriting the keys at launch. They are empty when another SDK changed them or the app was killed before they were written. When the experience's GPP settings or the user's region changed, the keys from before the change stay until the new ones are written. Either way the new keys arrive with `gppKeysUpdated` shortly after, so register the listener before `initialize`. While a banner waits on notices the user hasn't answered, the previous keys stay until the user answers. |
| `getIABGPPValues()` is empty before `initialize` on Android | It reports nothing until `initialize` has been called. Read it after `initialize` resolves. |
| `IABGPP_GppSID` is `-1` and `IABGPP_HDR_GppString` is `DBAA` | No GPP section applies to the user's region. Check `Janus.region`. |
| Every notice field in the section is 0 (not applicable) after the user saves | No notice is mapped to a GPP field for the user's region. Check the notice mappings in the Admin UI. |
| No `IABGPP_*` keys after the user saves | The experience is a TCF experience with **Enable TC string** off, or GPP is off in it. Check the experience's GPP settings in the Admin UI. Also check the log for the warnings below. |
| No keys on a fresh install | A fresh install gets no keys until the user first saves in three cases: the experience doesn't get the default keys (it is a TCF experience, GPP is off in it, or a top-level notice doesn't default to opted in and the experience's component isn't a modal, headless or consent form), another consent tool's `IABGPP_*` keys are on the device, or `IABUSPrivacy_String` records an opt-out of sale. Otherwise the default keys arrive with `gppKeysUpdated` shortly after `initialize` resolves, so register the listener before `initialize`. |
| No `gppKeysUpdated` at launch | The keys already matched the stored choices, or the default keys written at a previous launch, so Janus didn't write them. Read `getIABGPPValues()` once after `initialize` resolves. |
| No `gppKeysUpdated` after `clearConsent()` | Clearing removes the keys without the event. Refresh or reconfigure your ad SDKs yourself after clearing. |
| Keys from your previous consent tool are still there | Janus leaves other tools' keys alone until the user's first choice in Janus. See [Migrate from another consent tool](#migrate-from-another-consent-tool). |
| A log line starting `Consent string engine unavailable:` (a warning on Android, an error on iOS) | The engine can't run, and Janus writes no GPP keys until the app restarts. The choices are stored and sent as usual. |
| A warning starting `GPP refill failed:` | One encode failed or didn't answer in time. On a slow device, the engine's first start just after the device boots can take longer than Janus waits. The keys stay absent, and Janus writes them at the next change of choices or the next launch. |
| `applyConsentString` returns `invalid` | It ran before `initialize` resolved, the experience is a TCF experience, or the string has no GPP part this experience maps. A GPP string starts with `DB` and uses only letters, digits, `-`, `_`, `~` and `.`. |

Each log line names the reason and never carries consent values. Set a logger with `setLogger(consoleLogger)` before `initialize` to see them.

### Carrying Over an Earlier "Do Not Sell" Choice

If your app had its own "Do Not Sell" setting before it used Janus, users who opted out should stay opted out when Janus takes over. Many apps record that setting in the IAB US Privacy string, `IABUSPrivacy_String`, stored in UserDefaults on iOS and in the default SharedPreferences on Android. When yours does, Janus can carry the choice over:

```ts
await Janus.initialize({ apiHost, propertyId, autoShowExperience: false });
await Janus.carryOverUSPrivacyOptOut();
if (await Janus.shouldShowExperience) {
  await Janus.showExperience();
}
```

How it works:

1. **When to call it.** Call it after `initialize` resolves and before the experience shows. Janus needs the loaded experience to save the choice to Fides, and the user shouldn't see an experience that ignores their earlier choice. Because of this, set `autoShowExperience: false`, which is otherwise `true`, and show the experience yourself.
2. **What it changes.** When the string's third character is `Y`, meaning the user opted out of sale, Janus opts them out of the `data_sales_and_sharing` notice and saves that to Fides with the `external_provider` consent method, so consent reporting can tell it apart from a choice made in the experience. Pass `noticeKey` to use a different notice.
3. **Janus consent wins.** Once Janus has a value for the notice, the call does nothing. As a result, it's safe to call on every launch, and a later choice in the experience is never overwritten.
4. **Everyone else gets the defaults.** Users who didn't opt out, or who have no US Privacy string, get the experience's defaults, the same as a new user.

The call resolves with what it did, one of the `USPrivacyCarryOverResult` values:

| Result | Meaning |
|---|---|
| `optedOut` | The user had opted out of sale, so Janus now has them opted out of the notice. |
| `consentExists` | Janus already had a value for the notice, so nothing changed. |
| `noExperience` | No experience was loaded, so nothing changed. The next launch tries again. |
| `notOptedOut` | The string says the user didn't opt out of sale. |
| `noUSPrivacyString` | There's no valid string, or it marks the opt-out as not applicable. |

If your app kept the string under a different key, read it yourself and pass it as `usPrivacyString`. `Janus.getUSPrivacyString()` returns the stored `IABUSPrivacy_String`, and `parseUSPrivacyOptOut` reads a string the same way the call does: `true` for an opt-out, `false` for none, and `null` when the string is missing, malformed or not applicable. If your app kept a plain on/off setting instead, call `setConsent` at the same point, with the notice set to `false`, `consentMethod: ConsentMethod.externalProvider` and `saveToFides: true`, but only when `Janus.consent` has no value for that notice.

The two paths differ in the GPP keys before the opt-out is saved. When the opt-out is in the standard `IABUSPrivacy_String`, Janus writes no default GPP keys before `carryOverUSPrivacyOptOut()` saves it. When your app passes `usPrivacyString` read from another key, or uses the `setConsent` path, Janus writes the default keys at `initialize`, in an experience that gets them, and replaces them with keys for the opt-out when it is saved.

The experience can still show once: `shouldShowExperience` stays true while any notice in the experience has no stored value. If the experience has notices besides "Do Not Sell", a carried-over user still sees it once, with "Do Not Sell" already off. To skip it for those users, don't call `showExperience` when the result is `optedOut`.
