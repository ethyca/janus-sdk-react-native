package com.ethyca.janussdk.reactnative

import android.content.Context
import android.net.Uri
import android.webkit.CookieManager
import com.ethyca.janussdk.android.ApplyConsentStringResult
import com.ethyca.janussdk.android.Janus
import com.ethyca.janussdk.android.JanusConfiguration
import com.ethyca.janussdk.android.JanusLogger
import com.ethyca.janussdk.android.LogLevel
import com.ethyca.janussdk.android.consent.IABTCFStorage
import com.ethyca.janussdk.android.events.ConsentUpdatedFromWebViewEvent
import com.ethyca.janussdk.android.events.ExperienceSelectionUpdatedEvent
import com.ethyca.janussdk.android.events.JanusEvent
import com.ethyca.janussdk.android.models.AgeBracket
import com.ethyca.janussdk.android.models.ConsentFlagType
import com.ethyca.janussdk.android.models.ConsentMethod
import com.ethyca.janussdk.android.models.ConsentNonApplicableFlagMode
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

private fun ReadableArray.toStringList(): List<String> = toArrayList().filterIsInstance<String>()

internal fun parseAgeBracket(value: String): AgeBracket? = AgeBracket.values().find { it.value == value }

// Outcome names must match `ApplyConsentStringOutcome` in src/types.ts.
internal fun applyConsentStringOutcome(result: ApplyConsentStringResult): Pair<String, List<String>> =
  when (result) {
    is ApplyConsentStringResult.Applied -> "applied" to result.clampedNoticeKeys
    ApplyConsentStringResult.Unchanged -> "unchanged" to emptyList()
    ApplyConsentStringResult.Discarded -> "discarded" to emptyList()
    ApplyConsentStringResult.Invalid -> "invalid" to emptyList()
  }

/** Calls the native Janus SDK. Every call runs on the UI thread, where the SDK shows its UI. */
class JanusSdkModule(reactContext: ReactApplicationContext) : NativeJanusSdkSpec(reactContext) {

  // Must match `JanusErrorCode` in src/types.ts.
  private object ErrorCode {
    const val INVALID_ARGS = "INVALID_ARGS"
    const val INIT_ERROR = "INIT_ERROR"
    const val NO_PRESENTER = "NO_PRESENTER"
    const val SHOW_EXPERIENCE_ERROR = "SHOW_EXPERIENCE_ERROR"
    const val LOCATION_ERROR = "LOCATION_ERROR"
    const val UNEXPECTED_ERROR = "UNEXPECTED_ERROR"
  }

  override fun getName() = NAME

  private var listenerCount = 0
  private var eventListenerId: String? = null
  private var loggerEnabled = false
  // Numbers each web view cookie write or clear. Only touched on the UI thread, where the
  // CookieManager callbacks run too.
  private var cookieWrites = 0

  private fun onUiThread(promise: Promise, block: () -> Unit) {
    UiThreadUtil.runOnUiThread {
      try {
        block()
      } catch (e: Exception) {
        promise.reject(ErrorCode.UNEXPECTED_ERROR, e.message ?: e.javaClass.simpleName, e)
      }
    }
  }

  override fun initialize(config: ReadableMap, promise: Promise) {
    val apiHost = config.getString("apiHost").orEmpty()
    if (apiHost.isEmpty()) {
      promise.reject(ErrorCode.INVALID_ARGS, "apiHost is required")
      return
    }
    val flagType = when (val value = config.getString("consentFlagType")) {
      "boolean" -> ConsentFlagType.BOOLEAN
      "consentMechanism" -> ConsentFlagType.CONSENT_MECHANISM
      else -> {
        promise.reject(ErrorCode.INVALID_ARGS, "Unknown consentFlagType \"$value\"")
        return
      }
    }
    val nonApplicableFlagMode = when (val value = config.getString("consentNonApplicableFlagMode")) {
      "omit" -> ConsentNonApplicableFlagMode.OMIT
      "include" -> ConsentNonApplicableFlagMode.INCLUDE
      else -> {
        promise.reject(ErrorCode.INVALID_ARGS, "Unknown consentNonApplicableFlagMode \"$value\"")
        return
      }
    }
    val ageBracket = config.getString("ageBracket")?.let { value ->
      parseAgeBracket(value) ?: run {
        promise.reject(ErrorCode.INVALID_ARGS, "Unknown ageBracket \"$value\"")
        return
      }
    }
    // enableAtt is iOS only, so it isn't read here.
    val janusConfig = JanusConfiguration.Builder()
      .apiHost(apiHost)
      .privacyCenterHost(config.getString("privacyCenterHost").orEmpty())
      .propertyId(config.getString("propertyId").orEmpty())
      .ipLocation(config.getBoolean("ipLocation"))
      .region(config.getString("region").orEmpty())
      .fidesEvents(config.getBoolean("fidesEvents"))
      .autoShowExperience(config.getBoolean("autoShowExperience"))
      .saveUserPreferencesToFides(config.getBoolean("saveUserPreferencesToFides"))
      .saveNoticesServedToFides(config.getBoolean("saveNoticesServedToFides"))
      .consentFlagType(flagType)
      .consentNonApplicableFlagMode(nonApplicableFlagMode)
      .enableBannerMode(config.getBoolean("enableBannerMode"))
      .enableAgeSignal(config.getBoolean("enableAgeSignal"))
      .ageBracket(ageBracket)
      .consentSync(config.getBoolean("consentSync"))
      .disabledNotices(config.getArray("disabledNotices")?.toStringList())
      .build()

    onUiThread(promise) {
      val activity = reactApplicationContext.currentActivity
      if (activity == null) {
        promise.reject(ErrorCode.INIT_ERROR, "Janus needs a foreground activity to initialize")
        return@onUiThread
      }
      Janus.initialize(activity, janusConfig) { success, error ->
        if (success) {
          promise.resolve(null)
        } else {
          // The JanusError case name, matching iOS, rides along in userInfo.
          val userInfo = Arguments.createMap().apply {
            putString(
              "janusError",
              error?.javaClass?.simpleName?.replaceFirstChar { it.lowercase() } ?: "unknown",
            )
          }
          promise.reject(
            ErrorCode.INIT_ERROR,
            error?.message ?: "Janus failed to initialize",
            error,
            userInfo,
          )
        }
      }
    }
  }

  override fun showExperience(promise: Promise) {
    onUiThread(promise) {
      val activity = reactApplicationContext.currentActivity
      if (activity == null) {
        promise.reject(ErrorCode.NO_PRESENTER, "No foreground activity to show the experience from")
        return@onUiThread
      }
      try {
        Janus.showExperience(activity)
        promise.resolve(null)
      } catch (e: Exception) {
        promise.reject(ErrorCode.SHOW_EXPERIENCE_ERROR, e.message ?: e.javaClass.simpleName, e)
      }
    }
  }

  override fun getConsent(promise: Promise) {
    onUiThread(promise) { promise.resolve(toWritableMap(Janus.consent)) }
  }

  // The Android SDK doesn't expose internal consent. In the default boolean mode, both are the same.
  override fun getInternalConsent(promise: Promise) {
    onUiThread(promise) { promise.resolve(toWritableMap(Janus.consent)) }
  }

  override fun getConsentMetadata(promise: Promise) {
    onUiThread(promise) { promise.resolve(consentMetadata()) }
  }

  override fun getFidesString(promise: Promise) {
    onUiThread(promise) { promise.resolve(Janus.fidesString) }
  }

  override fun getWebViewConsent(promise: Promise) {
    onUiThread(promise) {
      promise.resolve(
        consentMetadata().apply {
          putMap("consent", toWritableMap(Janus.consent))
          putString("fidesString", Janus.fidesString)
          putString("fidesUserDeviceId", fidesUserDeviceId())
          putString("linkedExternalId", Janus.linkedExternalId)
          putArray(
            "nonApplicableNoticeKeys",
            Arguments.fromList(Janus.currentExperience?.nonApplicablePrivacyNotices.orEmpty()),
          )
          putString("ageSignal", Janus.webViewAgeSignal?.value)
          putArray("disabledNotices", Arguments.fromList(Janus.disabledNotices))
          putBoolean("isTCFExperience", Janus.isTCFExperience)
        },
      )
    }
  }

  // The device ID isn't on the public Janus API, and the published SDK is minified without
  // keeping ConsentManager. So this reads the ID the SDK stores and sends to Fides, and creates
  // one by the SDK's rule when none is stored or it's a year old.
  private fun fidesUserDeviceId(): String {
    val preferences =
      reactApplicationContext.getSharedPreferences(JANUS_PREFERENCES, Context.MODE_PRIVATE)
    val stored = preferences.getString(DEVICE_ID_KEY, null)
    val storedAt = preferences.getLong(DEVICE_ID_TIMESTAMP_KEY, 0L)
    val yearAgo = Calendar.getInstance().apply { add(Calendar.YEAR, -1) }.timeInMillis
    if (stored != null && storedAt > yearAgo) {
      return stored
    }
    val deviceId = UUID.randomUUID().toString()
    preferences.edit()
      .putString(DEVICE_ID_KEY, deviceId)
      .putLong(DEVICE_ID_TIMESTAMP_KEY, System.currentTimeMillis())
      .apply()
    return deviceId
  }

  // react-native-webview runs injected scripts from onPageStarted, which can be after the page's
  // first script, so the cookie is written to the store before the page loads.
  override fun writeWebViewCookie(url: String, name: String, value: String, promise: Promise) {
    if (!isCookieUrl(url)) {
      promise.resolve(false)
      return
    }
    onUiThread(promise) {
      val manager = CookieManager.getInstance()
      val domains = cookieDomains(url)
      val write = ++cookieWrites
      // Chromium sends the oldest of two same-path cookies first and FidesJS reads the first,
      // so a cookie the page saved earlier at another domain would win over this one.
      setCookies(manager, url, WebViewCookies.expired(name, domains), false, write, promise) {
        val candidates = WebViewCookies.candidates(name, value, domains)
        setCookies(manager, url, candidates, true, write, promise) { accepted ->
          manager.flush()
          promise.resolve(accepted)
        }
      }
    }
  }

  override fun clearWebViewCookie(url: String, name: String, promise: Promise) {
    if (!isCookieUrl(url)) {
      promise.resolve(false)
      return
    }
    onUiThread(promise) {
      val manager = CookieManager.getInstance()
      val expired = WebViewCookies.expired(name, cookieDomains(url))
      setCookies(manager, url, expired, false, ++cookieWrites, promise) {
        manager.flush()
        promise.resolve(true)
      }
    }
  }

  // Sets each cookie in turn (see WebViewCookies.setInTurn). A write JS gave up on after its
  // timeout resolves false and stops once the next write or clear starts.
  private fun setCookies(
    manager: CookieManager,
    url: String,
    cookies: List<String>,
    stopOnAccept: Boolean,
    write: Int,
    promise: Promise,
    done: (Boolean) -> Unit,
  ) {
    WebViewCookies.setInTurn(
      cookies,
      stopOnAccept,
      current = { write == cookieWrites },
      set = { cookie, next ->
        manager.setCookie(url, cookie) { accepted ->
          try {
            next(accepted)
          } catch (e: Exception) {
            promise.reject(ErrorCode.UNEXPECTED_ERROR, e.message ?: e.javaClass.simpleName, e)
          }
        }
      },
      stopped = { promise.resolve(false) },
      done = done,
    )
  }

  override fun hasExperience(promise: Promise) {
    onUiThread(promise) { promise.resolve(Janus.hasExperience) }
  }

  override fun shouldShowExperience(promise: Promise) {
    onUiThread(promise) { promise.resolve(Janus.shouldShowExperience) }
  }

  override fun getCurrentExperience(promise: Promise) {
    onUiThread(promise) {
      val experience = Janus.currentExperience
      if (experience == null) {
        promise.resolve(null)
        return@onUiThread
      }
      promise.resolve(
        Arguments.createMap().apply {
          putString("id", experience.id)
          putString("createdAt", isoString(experience.createdAt))
          putString("updatedAt", isoString(experience.updatedAt))
          putString("region", experience.region)
          putBoolean("isTCFExperience", experience.isTCFExperience)
        },
      )
    }
  }

  override fun isTCFExperience(promise: Promise) {
    onUiThread(promise) { promise.resolve(Janus.isTCFExperience) }
  }

  override fun getRegion(promise: Promise) {
    onUiThread(promise) { promise.resolve(Janus.region) }
  }

  // Per the IAB TCF mobile spec, the values live in the default SharedPreferences.
  override fun getIABTCFValues(promise: Promise) {
    onUiThread(promise) {
      val context = reactApplicationContext
      val stored = context
        .getSharedPreferences("${context.packageName}_preferences", Context.MODE_PRIVATE)
        .all
      val values = IABTCFStorage.ALL_IABTCF_KEYS.mapNotNull { key -> stored[key]?.let { key to it } }.toMap()
      promise.resolve(toWritableMap(values))
    }
  }

  override fun getIABGPPValues(promise: Promise) {
    onUiThread(promise) { promise.resolve(toWritableMap(Janus.iabGPPValues)) }
  }

  // Per the IAB CCPA compliance mechanism, apps store the string in the default SharedPreferences.
  override fun getUSPrivacyString(promise: Promise) {
    onUiThread(promise) {
      val context = reactApplicationContext
      val value = context
        .getSharedPreferences("${context.packageName}_preferences", Context.MODE_PRIVATE)
        .all["IABUSPrivacy_String"]
      promise.resolve(value as? String)
    }
  }

  override fun clearConsent(clearMetadata: Boolean, promise: Promise) {
    onUiThread(promise) {
      Janus.clearConsent(reactApplicationContext.applicationContext, clearMetadata)
      promise.resolve(null)
    }
  }

  override fun setConsent(
    values: ReadableMap,
    fidesString: String?,
    consentMethod: String?,
    saveToFides: Boolean,
    promise: Promise,
  ) {
    val booleans = mutableMapOf<String, Boolean>()
    for ((key, value) in values.toHashMap()) {
      if (value !is Boolean) {
        promise.reject(ErrorCode.INVALID_ARGS, "Consent value for \"$key\" must be a boolean")
        return
      }
      booleans[key] = value
    }
    // fromString falls back to UNKNOWN, so check for an exact match instead. att_denied is iOS only.
    val method = consentMethod?.let { name ->
      ConsentMethod.values().find { it.value == name } ?: run {
        promise.reject(ErrorCode.INVALID_ARGS, "Unknown consentMethod \"$name\" on Android")
        return
      }
    }
    onUiThread(promise) {
      Janus.setConsent(booleans, fidesString, method, saveToFides)
      promise.resolve(null)
    }
  }

  override fun applyConsentString(fidesString: String, promise: Promise) {
    onUiThread(promise) {
      Janus.applyConsentString(fidesString) { result ->
        val (outcome, clampedNoticeKeys) = applyConsentStringOutcome(result)
        promise.resolve(
          Arguments.createMap().apply {
            putString("outcome", outcome)
            putArray("clampedNoticeKeys", Arguments.fromList(clampedNoticeKeys))
          },
        )
      }
    }
  }

  override fun setExternalId(externalId: String?, fidesString: String?, promise: Promise) {
    onUiThread(promise) {
      Janus.setExternalId(externalId, fidesString)
      promise.resolve(null)
    }
  }

  override fun clearIdentity(promise: Promise) {
    onUiThread(promise) {
      Janus.clearIdentity()
      promise.resolve(null)
    }
  }

  override fun setAgeSignal(ageBracket: String, promise: Promise) {
    val bracket = parseAgeBracket(ageBracket) ?: run {
      promise.reject(ErrorCode.INVALID_ARGS, "Unknown ageBracket \"$ageBracket\"")
      return
    }
    onUiThread(promise) {
      Janus.setAgeSignal(bracket)
      promise.resolve(null)
    }
  }

  override fun setDisabledNotices(noticeKeys: ReadableArray, promise: Promise) {
    val keys = noticeKeys.toStringList()
    onUiThread(promise) {
      Janus.setDisabledNotices(keys)
      promise.resolve(null)
    }
  }

  override fun getLocationByIPAddress(promise: Promise) {
    onUiThread(promise) {
      Janus.getLocationByIPAddress { success, response, error ->
        if (success && response != null) {
          promise.resolve(
            Arguments.createMap().apply {
              putString("region", response.region)
              putString("country", response.country)
              putString("location", response.location)
              putString("ip", response.ip)
            },
          )
        } else {
          promise.reject(
            ErrorCode.LOCATION_ERROR,
            error?.message ?: "IP location lookup failed",
            error,
          )
        }
      }
    }
  }

  // Installs a logger that sends each native log line to JS, or restores the SDK's default.
  override fun setLoggerEnabled(enabled: Boolean, promise: Promise) {
    loggerEnabled = enabled
    Janus.setLogger(if (enabled) ProxyLogger(reactApplicationContext) else null)
    promise.resolve(null)
  }

  // NativeEventEmitter calls these as JS listeners come and go. The Janus listener is only
  // registered while there's at least one, so nothing crosses the bridge without one.
  override fun addListener(eventName: String) {
    listenerCount += 1
    if (listenerCount == 1) {
      UiThreadUtil.runOnUiThread { startEvents() }
    }
  }

  override fun removeListeners(count: Double) {
    listenerCount = maxOf(0, listenerCount - count.toInt())
    if (listenerCount == 0) {
      UiThreadUtil.runOnUiThread { stopEvents() }
    }
  }

  // A reload invalidates the module, so the old instance stops forwarding events and logs.
  override fun invalidate() {
    listenerCount = 0
    UiThreadUtil.runOnUiThread { stopEvents() }
    if (loggerEnabled) {
      loggerEnabled = false
      Janus.setLogger(null)
    }
    super.invalidate()
  }

  private fun startEvents() {
    if (eventListenerId != null || listenerCount == 0) {
      return
    }
    eventListenerId = Janus.addConsentEventListener { event ->
      val body = Arguments.createMap().apply {
        putString("eventType", event.eventType.toString())
        putMap("detail", toWritableMap(eventDetail(event)))
      }
      reactApplicationContext.emitDeviceEvent(EVENT_NAME, body)
    }
  }

  private fun stopEvents() {
    eventListenerId?.let { Janus.removeConsentEventListener(it) }
    eventListenerId = null
  }

  private class ProxyLogger(private val context: ReactApplicationContext) : JanusLogger {
    override fun log(message: String, level: LogLevel, metadata: Map<String, String>?, error: Throwable?) {
      val details = metadata.orEmpty().toMutableMap()
      error?.let { details["error"] = it.message ?: it.javaClass.simpleName }
      val body = Arguments.createMap().apply {
        putString("message", message)
        // Lowercase names match `LogLevel` in src/types.ts.
        putString("level", level.name.lowercase())
        if (details.isEmpty()) putNull("metadata") else putMap("metadata", toWritableMap(details))
      }
      context.emitDeviceEvent(LOG_EVENT_NAME, body)
    }
  }

  companion object {
    const val NAME = NativeJanusSdkSpec.NAME
    private const val EVENT_NAME = "JanusEvent"
    private const val LOG_EVENT_NAME = "JanusLog"

    // Must match the Android SDK's ConsentManager.
    private const val JANUS_PREFERENCES = "com.ethyca.janus.preferences"
    private const val DEVICE_ID_KEY = "com.ethyca.janus.fides_user_device_id"
    private const val DEVICE_ID_TIMESTAMP_KEY = "com.ethyca.janus.fides_user_device_id_timestamp"

    private fun cookieDomains(url: String): List<String> =
      WebViewCookies.domains(Uri.parse(url).host.orEmpty())

    // CookieManager logs and never calls back for a URL it can't parse, such as an IPv6 host.
    private fun isCookieUrl(url: String): Boolean {
      val uri = Uri.parse(url)
      val host = uri.host.orEmpty()
      return uri.scheme in setOf("http", "https") && host.isNotEmpty() && !host.contains(":")
    }

    // Detail keys match the iOS module's.
    private fun eventDetail(event: JanusEvent): Map<String, Any?> = when (event) {
      // The SDK's event carries nothing, so attach the consent it just stored.
      is ExperienceSelectionUpdatedEvent ->
        mapOf("consent" to Janus.consent, "fidesString" to Janus.fidesString)
      is ConsentUpdatedFromWebViewEvent ->
        mapOf("consent" to event.getConsentValues(), "fidesString" to event.getFidesString())
      else -> event.detail.orEmpty()
    }

    private fun consentMetadata(): WritableMap {
      val metadata = Janus.consentMetadata
      // With nothing stored, the SDK reports UNKNOWN for the method; JS expects null.
      val hasConsent = metadata.createdAt != null || metadata.updatedAt != null
      return Arguments.createMap().apply {
        putString("createdAt", isoString(metadata.createdAt))
        putString("updatedAt", isoString(metadata.updatedAt))
        putString("consentMethod", if (hasConsent) metadata.consentMethod.value else null)
        putString("versionHash", metadata.versionHash.ifEmpty { null })
        putString("consentChangedAt", isoString(metadata.consentChangedAt))
      }
    }

    private fun isoString(date: Date?): String? {
      date ?: return null
      // SimpleDateFormat isn't thread-safe, and java.time needs API 26.
      val format = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
      format.timeZone = TimeZone.getTimeZone("UTC")
      return format.format(date)
    }

    private fun toWritableMap(values: Map<*, *>): WritableMap =
      Arguments.createMap().apply {
        for ((key, value) in values) {
          val name = key.toString()
          when (value) {
            null -> putNull(name)
            is Boolean -> putBoolean(name, value)
            is Int -> putInt(name, value)
            is Number -> putDouble(name, value.toDouble())
            is Map<*, *> -> putMap(name, toWritableMap(value))
            is Iterable<*> -> putArray(name, toWritableArray(value))
            // Matches the lowercase strings the iOS SDK uses for these enums.
            is Enum<*> -> putString(name, value.toString().lowercase())
            else -> putString(name, value.toString())
          }
        }
      }

    private fun toWritableArray(values: Iterable<*>): WritableArray =
      Arguments.createArray().apply {
        for (value in values) {
          when (value) {
            null -> pushNull()
            is Boolean -> pushBoolean(value)
            is Int -> pushInt(value)
            is Number -> pushDouble(value.toDouble())
            is Map<*, *> -> pushMap(toWritableMap(value))
            is Iterable<*> -> pushArray(toWritableArray(value))
            else -> pushString(value.toString())
          }
        }
      }
  }
}
