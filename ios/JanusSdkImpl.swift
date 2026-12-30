import Foundation
import JanusSDK
import UIKit

/// Calls the native Janus SDK for `JanusSdk.mm`, which owns the TurboModule plumbing.
/// Every method runs on the main queue, because `JanusSdk.mm` sets it as the method queue.
@objc(JanusSdkImpl)
public final class JanusSdkImpl: NSObject {
  public typealias Resolve = (Any?) -> Void
  public typealias Reject = (String, String, Error?) -> Void

  // Must match `JanusErrorCode` in src/types.ts.
  enum ErrorCode {
    static let invalidArgs = "INVALID_ARGS"
    static let initError = "INIT_ERROR"
    static let noPresenter = "NO_PRESENTER"
    static let locationError = "LOCATION_ERROR"
  }

  private static let dateFormatter: ISO8601DateFormatter = {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter
  }()

  private static func isoString(_ date: Date?) -> Any {
    guard let date else { return NSNull() }
    return dateFormatter.string(from: date)
  }

  private static func nullable(_ value: String?) -> Any {
    value ?? NSNull()
  }

  private var eventListenerId: String?

  /// Starts forwarding Janus events to `emit` as `{ eventType, detail }`. The detail keys
  /// match the Android module's, which differ from what the iOS SDK names them.
  @objc
  public func startEvents(emit: @escaping ([String: Any]) -> Void) {
    stopEvents()
    eventListenerId = Janus.addConsentEventListener { event in
      emit(["eventType": event.type.rawValue, "detail": Self.eventDetail(event)])
    }
  }

  @objc
  public func stopEvents() {
    if let eventListenerId {
      Janus.removeConsentEventListener(listenerId: eventListenerId)
      self.eventListenerId = nil
    }
  }

  /// Installs a logger that sends each native log line to `emit` as
  /// `{ message, level, metadata }`, or restores the SDK's default logger.
  @objc
  public func setLoggerEnabled(_ enabled: Bool, emit: @escaping ([String: Any]) -> Void) {
    Janus.setLogger(enabled ? ProxyLogger(emit: emit) : nil)
  }

  private static func eventDetail(_ event: JanusEvent) -> [String: Any] {
    switch event {
    case let event as ExperienceInteractionEvent:
      return ["interaction": event.interaction]
    case let event as ExperienceClosedEvent:
      return ["closeMethod": event.closeMethod]
    case let event as ExperienceSelectionUpdatingEvent:
      return ["consent": event.consentIntended]
    case is ExperienceSelectionUpdatedEvent:
      // The SDK's event carries nothing, so attach the consent it just stored.
      return ["consent": Janus.consent, "fidesString": Janus.fides_string]
    case let event as WebViewFidesInitializedEvent:
      return ["shouldShowExperience": event.shouldShowExperience]
    case let event as WebViewFidesUIChangedEvent:
      return ["interaction": event.interaction]
    case let event as WebViewFidesModalClosedEvent:
      return ["consentMethod": event.consentMethod]
    case let event as WebViewFidesUpdatingEvent:
      return ["consent": event.consentIntended]
    case let event as ConsentUpdatedFromWebViewEvent:
      return ["consent": event.getConsentValues(), "fidesString": event.getFidesString()]
    default:
      return [:]
    }
  }

  @objc
  public func initialize(
    apiHost: String,
    privacyCenterHost: String,
    propertyId: String,
    ipLocation: Bool,
    region: String,
    fidesEvents: Bool,
    autoShowExperience: Bool,
    saveUserPreferencesToFides: Bool,
    saveNoticesServedToFides: Bool,
    consentFlagType: String,
    consentNonApplicableFlagMode: String,
    enableAtt: Bool,
    enableBannerMode: Bool,
    enableAgeSignal: Bool,
    ageBracket: String?,
    consentSync: Bool,
    disabledNotices: [String]?,
    resolve: @escaping Resolve,
    reject: @escaping Reject
  ) {
    guard !apiHost.isEmpty else {
      reject(ErrorCode.invalidArgs, "apiHost is required", nil)
      return
    }
    let flagType: ConsentFlagType
    switch consentFlagType {
    case "boolean": flagType = .boolean
    case "consentMechanism": flagType = .consentMechanism
    default:
      reject(ErrorCode.invalidArgs, "Unknown consentFlagType \"\(consentFlagType)\"", nil)
      return
    }
    let nonApplicableFlagMode: ConsentNonApplicableFlagMode
    switch consentNonApplicableFlagMode {
    case "omit": nonApplicableFlagMode = .omit
    case "include": nonApplicableFlagMode = .include
    default:
      reject(
        ErrorCode.invalidArgs,
        "Unknown consentNonApplicableFlagMode \"\(consentNonApplicableFlagMode)\"",
        nil
      )
      return
    }
    var bracket: AgeBracket?
    if let ageBracket {
      guard let parsed = AgeBracket(rawValue: ageBracket) else {
        reject(ErrorCode.invalidArgs, "Unknown ageBracket \"\(ageBracket)\"", nil)
        return
      }
      bracket = parsed
    }

    let config = JanusConfiguration(
      apiHost: apiHost,
      privacyCenterHost: privacyCenterHost,
      propertyId: propertyId,
      ipLocation: ipLocation,
      region: region,
      fidesEvents: fidesEvents,
      autoShowExperience: autoShowExperience,
      saveUserPreferencesToFides: saveUserPreferencesToFides,
      saveNoticesServedToFides: saveNoticesServedToFides,
      consentFlagType: flagType,
      consentNonApplicableFlagMode: nonApplicableFlagMode,
      enableATT: enableAtt,
      enableAgeSignal: enableAgeSignal,
      ageBracket: bracket,
      enableBannerMode: enableBannerMode,
      consentSync: consentSync,
      disabledNotices: disabledNotices
    )
    Janus.initialize(config: config) { success, error in
      if success {
        resolve(nil)
        return
      }
      // The JanusError case name rides along in userInfo, which JS sees on the error's cause.
      let caseName = (error as? JanusError)?.caseName
      let nsError = NSError(
        domain: "JanusSdk",
        code: 0,
        userInfo: [
          NSLocalizedDescriptionKey: error?.localizedDescription ?? "Janus failed to initialize",
          "janusError": caseName ?? "unknown",
        ]
      )
      reject(ErrorCode.initError, nsError.localizedDescription, nsError)
    }
  }

  @objc
  public func showExperience(
    from viewController: UIViewController?,
    resolve: @escaping Resolve,
    reject: @escaping Reject
  ) {
    guard let viewController else {
      reject(ErrorCode.noPresenter, "No view controller to show the experience from", nil)
      return
    }
    Janus.showExperience(from: viewController)
    resolve(nil)
  }

  @objc
  public func getConsent(resolve: @escaping Resolve) {
    resolve(Janus.consent)
  }

  // The iOS SDK doesn't expose internal consent. In the default boolean mode, both are the same.
  @objc
  public func getInternalConsent(resolve: @escaping Resolve) {
    resolve(Janus.consent)
  }

  @objc
  public func getConsentMetadata(resolve: @escaping Resolve) {
    resolve(Self.consentMetadata())
  }

  private static func consentMetadata() -> [String: Any] {
    let metadata = Janus.consentMetadata
    // With nothing stored, the SDK reports "unknown" for the method; JS expects null.
    let hasConsent = metadata.createdAt != nil || metadata.updatedAt != nil
    return [
      "createdAt": isoString(metadata.createdAt),
      "updatedAt": isoString(metadata.updatedAt),
      "consentMethod": nullable(hasConsent ? metadata.consentMethod : nil),
      "versionHash": nullable(metadata.versionHash.isEmpty ? nil : metadata.versionHash),
      "consentChangedAt": isoString(metadata.consentChangedAt),
    ]
  }

  @objc
  public func getFidesString(resolve: @escaping Resolve) {
    resolve(Janus.fides_string)
  }

  // The device ID isn't on the public Janus API. ConsentManager reads the same standard
  // UserDefaults the SDK's own Fides requests use.
  @objc
  public func getWebViewConsent(resolve: @escaping Resolve) {
    var result = Self.consentMetadata()
    result["consent"] = Janus.consent
    result["fidesString"] = Janus.fides_string
    result["fidesUserDeviceId"] = ConsentManager().getFidesUserDeviceId()
    result["linkedExternalId"] = Self.nullable(Janus.linkedExternalId)
    result["nonApplicableNoticeKeys"] = Janus.currentExperience?.nonApplicablePrivacyNotices ?? []
    result["ageSignal"] = Self.nullable(Janus.webViewAgeSignal?.rawValue)
    result["disabledNotices"] = Janus.disabledNotices
    result["isTCFExperience"] = Janus.isTCFExperience
    resolve(result)
  }

  /// Does nothing and resolves false: on iOS the injected script runs before the page's own
  /// scripts, so the hook seeds the cookie there. Android writes it natively.
  @objc
  public func writeWebViewCookie(resolve: @escaping Resolve) {
    resolve(false)
  }

  /// Does nothing and resolves false, for the same reason as `writeWebViewCookie`.
  @objc
  public func clearWebViewCookie(resolve: @escaping Resolve) {
    resolve(false)
  }

  @objc
  public func hasExperience(resolve: @escaping Resolve) {
    resolve(Janus.hasExperience)
  }

  @objc
  public func shouldShowExperience(resolve: @escaping Resolve) {
    resolve(Janus.shouldShowExperience)
  }

  @objc
  public func getCurrentExperience(resolve: @escaping Resolve) {
    guard let experience = Janus.currentExperience else {
      resolve(nil)
      return
    }
    resolve([
      "id": Self.nullable(experience.id),
      "createdAt": Self.isoString(experience.createdAt),
      "updatedAt": Self.isoString(experience.updatedAt),
      "region": Self.nullable(experience.region),
      "isTCFExperience": experience.isTCFExperience,
    ])
  }

  @objc
  public func isTCFExperience(resolve: @escaping Resolve) {
    resolve(Janus.isTCFExperience)
  }

  @objc
  public func getRegion(resolve: @escaping Resolve) {
    resolve(Janus.region)
  }

  // Per the IAB TCF mobile spec, the values live in the standard UserDefaults.
  @objc
  public func getIABTCFValues(resolve: @escaping Resolve) {
    let defaults = UserDefaults.standard
    var values: [String: Any] = [:]
    for key in IABTCFStorage.ALL_IABTCF_KEYS {
      if let value = defaults.object(forKey: key) {
        values[key] = value
      }
    }
    resolve(values)
  }

  @objc
  public func getIABGPPValues(resolve: @escaping Resolve) {
    resolve(Janus.iabGPPValues)
  }

  // Per the IAB CCPA compliance mechanism, apps store the string in the standard UserDefaults.
  @objc
  public func getUSPrivacyString(resolve: @escaping Resolve) {
    resolve(UserDefaults.standard.string(forKey: "IABUSPrivacy_String"))
  }

  @objc
  public func clearConsent(clearMetadata: Bool, resolve: @escaping Resolve) {
    Janus.clearConsent(clearMetadata: clearMetadata)
    resolve(nil)
  }

  @objc
  public func setConsent(
    values: [String: Any],
    fidesString: String?,
    consentMethod: String?,
    saveToFides: Bool,
    resolve: @escaping Resolve,
    reject: @escaping Reject
  ) {
    var booleans: [String: Bool] = [:]
    for (key, value) in values {
      // JS booleans arrive as NSNumber, and so do JS numbers; only real booleans pass.
      guard let number = value as? NSNumber, CFGetTypeID(number) == CFBooleanGetTypeID() else {
        reject(ErrorCode.invalidArgs, "Consent value for \"\(key)\" must be a boolean", nil)
        return
      }
      booleans[key] = number.boolValue
    }
    var method: ConsentMethod?
    if let consentMethod {
      guard let parsed = ConsentMethod(rawValue: consentMethod) else {
        reject(ErrorCode.invalidArgs, "Unknown consentMethod \"\(consentMethod)\"", nil)
        return
      }
      method = parsed
    }
    Janus.setConsent(
      values: booleans,
      fidesString: fidesString,
      consentMethod: method,
      saveToFides: saveToFides
    )
    resolve(nil)
  }

  @objc
  public func applyConsentString(_ fidesString: String, resolve: @escaping Resolve) {
    Janus.applyConsentString(fidesString) { result in
      resolve(Self.applyConsentStringResult(result))
    }
  }

  // Outcome names must match `ApplyConsentStringOutcome` in src/types.ts.
  static func applyConsentStringResult(_ result: ApplyConsentStringResult) -> [String: Any] {
    switch result {
    case let .applied(clampedNoticeKeys):
      return ["outcome": "applied", "clampedNoticeKeys": clampedNoticeKeys]
    case .unchanged:
      return ["outcome": "unchanged", "clampedNoticeKeys": [String]()]
    case .discarded:
      return ["outcome": "discarded", "clampedNoticeKeys": [String]()]
    case .invalid:
      return ["outcome": "invalid", "clampedNoticeKeys": [String]()]
    }
  }

  // On the main queue, so with consent sync on native links before this resolves.
  @objc
  public func setExternalId(_ externalId: String?, fidesString: String?, resolve: @escaping Resolve) {
    Janus.setExternalId(externalId, fidesString: fidesString)
    resolve(nil)
  }

  @objc
  public func clearIdentity(resolve: @escaping Resolve) {
    Janus.clearIdentity()
    resolve(nil)
  }

  @objc
  public func setAgeSignal(_ ageBracket: String, resolve: @escaping Resolve, reject: @escaping Reject) {
    guard let bracket = AgeBracket(rawValue: ageBracket) else {
      reject(ErrorCode.invalidArgs, "Unknown ageBracket \"\(ageBracket)\"", nil)
      return
    }
    Janus.setAgeSignal(bracket)
    resolve(nil)
  }

  @objc
  public func setDisabledNotices(_ noticeKeys: [String], resolve: @escaping Resolve) {
    Janus.setDisabledNotices(noticeKeys)
    resolve(nil)
  }

  @objc
  public func getLocationByIPAddress(resolve: @escaping Resolve, reject: @escaping Reject) {
    Janus.getLocationByIPAddress { success, response, error in
      guard success, let response else {
        reject(
          ErrorCode.locationError,
          error?.localizedDescription ?? "IP location lookup failed",
          error
        )
        return
      }
      resolve([
        "region": Self.nullable(response.region),
        "country": Self.nullable(response.country),
        "location": Self.nullable(response.location),
        "ip": Self.nullable(response.ip),
      ])
    }
  }
}


private final class ProxyLogger: JanusLogger {
  private let emit: ([String: Any]) -> Void

  init(emit: @escaping ([String: Any]) -> Void) {
    self.emit = emit
  }

  func log(_ message: String, level: LogLevel, metadata: [String: String]?, error: Error?) {
    var details = metadata ?? [:]
    if let error {
      details["error"] = error.localizedDescription
    }
    emit([
      "message": message,
      "level": Self.levelName(level),
      "metadata": details.isEmpty ? NSNull() : details,
    ])
  }

  // Must match `LogLevel` in src/types.ts.
  private static func levelName(_ level: LogLevel) -> String {
    switch level {
    case .verbose: return "verbose"
    case .debug: return "debug"
    case .info: return "info"
    case .warning: return "warning"
    case .error: return "error"
    }
  }
}
