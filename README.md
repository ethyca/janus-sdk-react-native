# @ethyca/janus-sdk-react-native

Privacy consent management for React Native apps. The package wraps the native Janus SDKs for iOS and Android, so the app shows Fides privacy experiences natively, stores the user's consent, writes the IAB TCF and GPP keys native ad SDKs read, and shows your own web pages with the consent the user already gave.

**Start with the [React Native Implementation Guide](ReactNativeImplementationGuide.md).** The Ethyca docs also cover [adding consent management to a React Native app](https://www.ethyca.com/docs/consent/reference/react-native-sdk) and [showing web pages with the app's consent](https://www.ethyca.com/docs/consent/reference/react-native-web-views).

## Requirements

- Node.js 20.19.4 or later
- React Native 0.81 or later, with React 19.1 or later, on the New Architecture
- iOS 15.1 or later, built with Xcode 27 or later
- Android API 24 or later
- `react-native-webview` 13.13.1 or later, only for `useJanusWebView`

## Installation

Releases are published as tags on this repository rather than to the npm registry. Install a release as a git dependency, replacing `<version>` with a release tag:

```bash
npm install github:ethyca/janus-sdk-react-native#<version>
```

The native Janus SDKs aren't published to CocoaPods trunk or Maven Central. In an Expo app, add the config plugin and run `npx expo prebuild`:

```json
{
  "expo": {
    "plugins": ["@ethyca/janus-sdk-react-native"]
  }
}
```

In a bare React Native app, add the `JanusSDK` podspec line to your Podfile and Ethyca's Maven repository to your Gradle build, as the guide's [iOS Setup](ReactNativeImplementationGuide.md#ios-setup) and [Android Configuration](ReactNativeImplementationGuide.md#android-configuration) show.

## Usage

```ts
import { Janus, JanusError } from "@ethyca/janus-sdk-react-native";

const subscription = Janus.addConsentEventListener((event) => {
  console.log(event.eventType, event.detail);
});

try {
  await Janus.initialize({ apiHost: "https://privacy-plus.yourhost.com" });
  const consent = await Janus.consent;
} catch (error) {
  if (error instanceof JanusError) {
    console.warn(error.code, error.message);
  }
}
```

Janus shows the privacy experience after `initialize` when the user still needs to choose. The guide covers the configuration options, showing the experience yourself, reading and setting consent, events, web views, native ad SDKs, the Global Privacy Platform, the minor age signal and App Tracking Transparency.

## Releases

[`CHANGELOG.md`](CHANGELOG.md) lists each release. Every entry says whether it needs a new native build or can ship to users as an over-the-air JavaScript update.
