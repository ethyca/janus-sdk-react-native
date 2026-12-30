# Changelog

## 0.5.0 (2026-12-30)

Native build required: yes

Native build required: yes

- New: `Janus.setDisabledNotices` and `disabledNotices` in `initialize` lock notices, so the user can't change them in the native Janus banner and modal or in `useJanusWebView` pages. A locked notice keeps its current value; locking doesn't opt anyone out. See [Lock notices](ReactNativeImplementationGuide.md#lock-notices). Uses Janus iOS and Android SDK 1.7.0.
- Fixed: after `clearIdentity()` or linking a different external ID, a web view loaded next could show the previous person's consent and device ID, and Janus could take that consent in as its own. Janus now overwrites the `fides_consent` cookie with a fresh one at sign-out (every one on iOS; the TCF screen's host on Android), and a managed web view that loads with consent saved before the sign-out is reset instead of taken in.

## 0.4.1 (2026-12-15)

Native build required: yes

Native build required: yes

- Fixed: in a TCF experience with GPP on, the TCF screen opened by `showExperience` closed by itself within a second, with no tap, on every open after the user's first save, and each of those opens saved a consent record that replaced the user's consent method. Janus no longer gives the TCF page the GPP part of the stored fides string, so the page saves nothing as it loads. After a save the page still builds GPP section 2 from the TC string, and Janus still writes the `IABTCF_*` and `IABGPP_*` keys.
- **Behavior change:** in a TCF experience too, the fides string in `Janus.webViewConsent`, the cookie `useJanusWebView` seeds and the update message it sends have no GPP part, since the page's FidesJS builds its own. `Janus.fidesString` keeps the app's own string, GPP part included.
- **Behavior change:** outside a TCF experience, Janus sets `IABTCF_gdprApplies` to 0, so ad SDKs stop applying a stored TC string, and keeps `IABTCF_TCString` and the other `IABTCF_*` keys. A region with no experience counts as outside one. Back in a TCF experience it is 1 again, with the stored TC string. The value follows the experience at every launch and initialize, not only when the TCF keys are next written. Janus writes it only once it has written the TCF keys or holds a TC string, so a user who was never in a TCF experience gets no `IABTCF_*` keys. It is left as it was when the experience fetch fails (offline, for example) and when the region's experience is headless, since the app's own consent UI may write the keys. `clearConsent` still removes the keys.
- Fixed: the toggle on each notice in the native privacy experience had no name, so VoiceOver and TalkBack announced it without the notice it sets. The toggle is now named by the notice's title, and a notice whose translation has an empty title shows the notice's name.
- Fixed: the chevron that shows or hides a notice's description had no usable name for screen readers. It is now announced as "Show description for" or "Hide description for" followed by the notice's title, as a button on Android, and screen readers skip it when the notice has nothing to reveal.
- Fixed: with GPP on and the GPP US approach set to all, a user whose region is outside the US got a US National section in the `IABGPP_*` keys. Janus now writes the header-only string there, as where no section applies: `IABGPP_HDR_GppString` is `DBAA` and `IABGPP_GppSID` is `-1`. `applyConsentString` still reads the US National section of a string you pass it.

## 0.4.0 (2026-12-09)

Native build required: yes

Native build required: yes

- Consent sync on login, the native side of FidesJS's `fides_consent_sync`: `consentSync` in `initialize` (off by default), a second `fidesString` argument to `setExternalId` for the person's string from your backend, `Janus.clearIdentity()` for sign-out, `consentMetadata.consentChangedAt`, and `webViewConsent.linkedExternalId`. With sync off, Janus behaves as before. See [Sync consent on login](README.md#sync-consent-on-login). Pins Janus iOS and Android SDK 1.6.0.
- `useJanusWebView` pages follow the app's identity: while the device is linked, the seeded cookie carries the linked ID as `external_id`, even before the person has chosen. **Behavior change:** when the device ID or the linked ID changes, each open page reloads from a new cookie, since FidesJS can't change its identity in place. This also happens, with sync off, when the native SDK replaces a year-old device ID.
- **Behavior change:** uses Janus iOS and Android SDK 1.6.0, which writes the default GPP keys before a choice. At launch, for a user who hasn't chosen, Janus writes the `IABGPP_*` keys FidesJS publishes before a choice and fires `gppKeysUpdated`, when the experience has GPP on and either every top-level notice defaults to opted in or the experience's component is a modal, headless or consent form. Nothing is stored as a choice and the banner still shows. Janus writes no default keys while another consent tool's `IABGPP_*` keys are on the device, or while `IABUSPrivacy_String` records an opt-out of sale.
- **Behavior change:** with GPP on, Janus writes the keys FidesJS publishes when there is nothing to signal: the header-only string `DBAA` with `IABGPP_GppSID` `-1` where no GPP section applies to the user's region, and the section with every notice field at 0 (not applicable) where no notice is mapped for the region. With GPP off, Janus writes no keys.
- **Behavior change:** in a TCF experience with GPP on and **Enable TC string** on, Janus writes GPP section 2, built from the stored TC string as FidesJS builds it, to the `IABGPP_*` keys (`IABGPP_GppSID` `2`) after every `IABTCF_*` write, and fires `gppKeysUpdated`. With **Enable TC string** off, a TCF experience still writes no `IABGPP_*` keys.
- **Behavior change:** the GPP keys encode top-level notices only, as FidesJS does. Choices on child notices no longer reach the keys, and `applyConsentString()` no longer sets child notices.
- **Behavior change:** once a user has chosen, a notice with nothing saved, such as one added to the experience after the save, is encoded in the GPP keys from its default, as FidesJS does, instead of as not applicable (0).
- **Behavior change:** with `consentNonApplicableFlagMode` set to INCLUDE, Janus no longer stores non-applicable notices as `true` at launch or from a WebView save, so a saved choice for such a notice is kept. `consent` still reports them as `true`. When the experience has no notice-only notices, a fresh install's consent metadata now has no timestamp until the user chooses.

## 0.3.0 (2026-12-04)

Native build required: yes

Native build required: yes

- Global Privacy Platform (GPP): in a US notice experience with GPP enabled, the native SDKs now write the IAB GPP string and the `IABGPP_*` keys (`IABGPP_HDR_Version`, `IABGPP_HDR_Sections`, `IABGPP_HDR_GppString`, `IABGPP_GppSID` and one `IABGPP_<id>_String` per section) to UserDefaults on iOS and the default SharedPreferences on Android, so native ad SDKs that read the IAB keys get the user's US choices. The keys are written after each change of choices and at launch for a user who has already chosen, never before the user's first choice. There is no SDK switch: the experience's GPP settings decide. TCF experiences are unchanged. Pins Janus iOS and Android SDK 1.5.0.
- `Janus.getIABGPPValues()` returns the `IABGPP_*` keys on the device (the `IABGPPValues` type), and the new `gppKeysUpdated` event fires, with no detail, once Janus has written new keys, after the `experienceSelectionUpdated` or `consentUpdatedFromWebView` event of the change they encode. `setConsent` still resolves when the choices are stored: the keys, and the GPP part of the `fidesString` in `experienceSelectionUpdated`, are then absent (Janus removes them when the choices change), or already the new ones if the write finished first, so read them and refresh native ads on `gppKeysUpdated`. Register the listener before `initialize` and read `getIABGPPValues()` once after it: no event fires when the keys are already current, and keys Janus rewrites at launch arrive with the event shortly after.
- `Janus.applyConsentString()` decodes the GPP part of a consent string from another source, such as another consent tool's `IABGPP_HDR_GppString`, and applies it to the notice choices with the `external_provider` consent method. It resolves with `{ outcome, clampedNoticeKeys }`: `outcome` is one of the `ApplyConsentStringOutcome` values (`applied`, `unchanged`, `discarded`, `invalid`, or `unknown` for an outcome this version doesn't know), and `clampedNoticeKeys` names the notices a consent lock kept from their decoded value. It applies to notice experiences only. `setConsent` never decodes a string.
- **Behavior change:** outside a TCF experience, the fides string in `Janus.webViewConsent`, the cookie `useJanusWebView` seeds and the update message it sends have no GPP part, since each page's FidesJS builds its own GPP string from the consent. `Janus.fidesString` keeps the app's own string, GPP part included. The GPP part of a string passed to `setConsent` is not stored in a notice experience.
- The app's GPP string always encodes Global Privacy Control as off, and fields that another tool set in an applied string but that no notice in the experience maps are not carried over.
- `ReactNativeImplementationGuide.md`, a full implementation guide like the iOS, Android and Flutter ones, now ships with the package: installation, configuration, consent, events, web views, native ad SDKs, the Global Privacy Platform, the minor age signal and App Tracking Transparency. The README is now a short overview that links to it.
- `experienceClosed` reports a TCF experience that never became usable: `closeMethod` is `load_failed` when the page failed to load or loaded without fides.js (the page comes from `privacyCenterHost`, or from `apiHost` when `privacyCenterHost` is empty, and that host must serve the Privacy Center), and `load_timeout` when nothing settled the load within 30 seconds. Before, iOS closed silently after 30 seconds and Android waited indefinitely.
- Consent saves made with no `propertyId` configured reach Fides again. The native SDKs discarded them on the device before sending, so the choice was stored locally but Fides had no record of it, including automatic opt-outs for the age signal. A queued save that has to be discarded is now logged as a warning.

## 0.2.0 (2026-11-25)

Native build required: yes

Native build required: yes

- Minor age signal: `enableAgeSignal` and `ageBracket` in `initialize`, `Janus.setAgeSignal`, the `AgeBracket` type, and `ConsentMethod.ageSignal` (`age_signal`) and `ConsentMethod.parentalConsent` (`parental_consent`). These pass through to the native SDKs, which opt GPC-flagged notices out for users under 16. Uses Janus iOS and Android SDK 1.4.2 and needs Fides 3.3.0 or later.
- The Expo config plugin's `enableAgeSignal` option adds the `com.apple.developer.declared-age-range` entitlement on iOS and the Google Play Age Signals library on Android.
- `useJanusWebView` pages get the bracket the native SDK applies as FidesJS's `fides_age_signal` option, and open pages are updated when it changes. `Janus.webViewConsent` adds `ageSignal`, and the new `ageSignalUpdated` event fires when it changes.
- `useJanusWebView` pages also keep the notices the native SDK opted out for the age signal when they have no bracket, such as on a later launch before the age is known, without the page counting them as the user's choice.
- `IABTCF_PolicyVersion` now matches the policy version encoded in the stored TC string (currently 5, for TCF v2.4 / Policies v5.0.b) instead of a fixed 4. It is no longer written when there is no TC string.

## 0.1.0 (2026-11-04)

Native build required: yes

- Package scaffold: TypeScript build, ESLint, and Jest.
- iOS pod `JanusSdkReactNative`, depending on the published `JanusSDK` 1.3.0 pod.
- Android Gradle module, depending on the published `com.ethyca.janussdk:android` 1.3.0 artifact.
- Expo config plugin that adds the native SDK setup during `expo prebuild` (Expo SDK 54 or later).
- TypeScript API (`Janus`), public types, typed `JanusError` codes and the `JanusSdk` TurboModule spec.
- iOS native module implementing the `JanusSdk` spec, wrapping the Janus iOS SDK.
- Android native module implementing the `JanusSdk` spec, wrapping the Janus Android SDK.
- Consent events from the native SDKs reach `addConsentEventListener` on iOS and Android, with the same `detail` keys on both. `experienceSelectionUpdated` carries the stored consent and fides string.
- `setLogger` forwards native SDK log lines to a JavaScript logger on iOS and Android. Nothing is forwarded until a logger is set.
- The example app has screens for checking that the consent experience presents over a React Navigation stack screen, a stack modal and a React Native `Modal`, in either orientation and in dark mode.
- Both example apps have a web view harness: a `react-native-webview` screen with editable injected scripts and a timestamped message log, plus locally served FidesJS test pages that report what `__tcfapi` and `__gpp` return at the top of `<head>`, on `DOMContentLoaded` and on `FidesInitialized`.
- The web view harness can seed the app's consent into the page through `fides_overrides`, a `fides_consent` cookie, a page-side `getPreferencesFn` or a post-load `Fides.updateConsent`, and the probe reports whether the page's TC string matches the app's.
- The web view harness can seed the app's device ID into the page's cookie identity, write the cookie natively through Android's `CookieManager`, stop the page saving consent and notices served, and log each request FidesJS makes with the device ID it sends.
- The bare example can register the web view harness's `WebView` with Google Mobile Ads, and a Google Publisher Tag test page logs the consent parameters of each ad request, for checking what registration passes to in-page ad tags.
- The package builds the shared Janus web view bridge scripts and a React Native `native.js` into one string (`src/generated/webviewBridge.ts`, `npm run generate:bridge`), with a test that fails when it falls behind the shared scripts. The web view harness can inject it, push consent through it, and render through a native subclass of `react-native-webview`'s view manager.
- The shared web view bridge, used here and by the iOS and Android SDKs, sends one `FidesInitialized` (marked `extraDetails.replayed`) built from `window.Fides` when it installs after FidesJS has fired that event, so the app still hears the page initialised. Its once-per-page install guard moved from this package's generated bundle into the shared scripts, so the native SDKs' loaders get it too. Janus's own TCF screen doesn't report the replayed event.
- The bare example has an Ads screen that shows a native Google Mobile Ads test banner beside a Google Publisher Tag page in a `useJanusWebView` web view, with the device IAB keys and the page's ad request parameters. `scripts/ads-consent-check.js` drives it on an iOS simulator and an Android emulator and checks that both sides carry the same TCF and US choices.
- Jest tests for the JavaScript layer, with the native module mocked. CI fails if coverage of `src/` drops below 100%.
- README section on App Tracking Transparency: the Janus-owned prompt with `enableAtt`, moving from `expo-tracking-transparency`, and the app-owned alternative. The example apps get an `enableAtt` switch, and the Expo example an app-owned prompt.
- `carryOverUSPrivacyOptOut` carries a "Do Not Sell" opt-out from the IAB US Privacy string into Janus consent on first launch, with `getUSPrivacyString` and `parseUSPrivacyOptOut`. The iOS and Android modules read `IABUSPrivacy_String`, so this needs a native build.
- `ConsentMethod.externalProvider` (`external_provider`), from the 1.2.0 native SDKs. `carryOverUSPrivacyOptOut` saves with it, so consent reporting can tell carried-over consent apart from a choice made in the experience.
- `internalConsent` is documented as returning the same values as `consent`, which is what the native modules return.
- `enableBannerMode` passes banner mode through to the native SDKs, which show `banner_and_modal` experiences as a compact banner before the full modal. The native SDKs added it in 1.2.0.
- `webViewConsent` returns the consent, fides string, consent metadata and `fides_user_device_id` in one call, for seeding a web view that runs FidesJS. It creates the device ID when none is stored. The iOS and Android modules read the ID the native SDK stores and sends to Fides, so this needs a native build.
- `useJanusWebView({ url, disablePageSaves, onMessage })` returns props for a `react-native-webview` `WebView` and a `ready` flag. The page starts from the app's consent and `fides_user_device_id`, seeded into its `fides_consent` cookie at the same domain FidesJS saves to, and its FidesJS events reach `addConsentEventListener` as `webviewFides*` events. Page saves are off by default. `JANUS_WEBVIEW_BRIDGE` is now exported, and `react-native-webview` 13.13.1 or later, which reports the frame that sent each message, is an optional peer dependency. The web view harness has a `hook` seed mode that renders through it.
- `webViewConsent` also returns `nonApplicableNoticeKeys`, the notices the current experience doesn't apply in the user's region. `useJanusWebView` leaves them out of the cookie it seeds, so in `include` mode a page gets no cookie until the user has actually chosen.
- On Android, `useJanusWebView` writes the `fides_consent` cookie into the WebView's native cookie store before `ready` turns true, because `react-native-webview` can run the injected seed after the page's first script. It rewrites the cookie of every mounted page after a consent change and deletes it on `clearConsent`, so a reload is right from the cookie alone. iOS still seeds in the page. The new `writeWebViewCookie` and `clearWebViewCookie` native methods need a native build.
- `useJanusWebView` sends each change to the app's consent into every page it has mounted, on iOS and Android, through the bridge's `UpdateConsent` message, so an open page updates without a reload and keeps the TC string. It rebuilds each page's seed too, so a reload starts from the new consent. After `clearConsent`, it deletes each page's consent cookie and reloads the page. Each page records in `sessionStorage` (`janus_app_consent_at`) when its newest app consent dates from, so a seed that runs late can't bring older consent back. The web view harness has `reloadPage` and `pageState` run steps.
