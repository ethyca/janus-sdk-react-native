package com.ethyca.janussdk.reactnative

/** The cookie strings `writeWebViewCookie` and `clearWebViewCookie` hand to `CookieManager`. */
internal object WebViewCookies {
  // FidesJS's own cookie lifetime.
  private const val MAX_AGE_SECONDS = 365 * 24 * 60 * 60
  private val IPV4 = Regex("""^(\d+\.){3}\d+$""")

  /**
   * The domains a cookie for `host` could be set at, least specific first, or none for a
   * localhost or IP host, which only take host-only cookies.
   */
  fun domains(host: String): List<String> {
    // A trailing dot is a legal, equivalent spelling that the browser drops.
    val lowercase = host.lowercase().removeSuffix(".")
    val parts = lowercase.split(".")
    if (parts.size <= 1 || IPV4.matches(lowercase) || lowercase.contains(":")) {
      return emptyList()
    }
    return (1..parts.size).map { parts.takeLast(it).joinToString(".") }
  }

  /** Expires `name` host-only and at each of `domains`. */
  fun expired(name: String, domains: List<String>): List<String> {
    val expired = "$name=; Path=/; Max-Age=0"
    return listOf(expired) + domains.map { "$expired; Domain=.$it" }
  }

  /**
   * `name=value` at each of `domains` in turn, then host-only. The first that Chromium accepts
   * is the broadest it allows, which rejects public suffixes, as `Janus.saveCookie` does.
   */
  fun candidates(name: String, value: String, domains: List<String>): List<String> {
    val cookie = "$name=$value; Path=/; Max-Age=$MAX_AGE_SECONDS"
    return domains.map { "$cookie; Domain=.$it" } + cookie
  }

  /**
   * Hands each of `cookies` to `set` in turn. Calls `done(true)` at the first one accepted when
   * `stopOnAccept` is set, and `done(false)` once every one has been tried. Calls `stopped`
   * instead before any step where `current` is false, so a write a newer one superseded never
   * lands after it.
   */
  fun setInTurn(
    cookies: List<String>,
    stopOnAccept: Boolean,
    current: () -> Boolean,
    set: (cookie: String, next: (accepted: Boolean) -> Unit) -> Unit,
    stopped: () -> Unit,
    done: (Boolean) -> Unit,
  ) {
    fun step(index: Int) {
      when {
        !current() -> stopped()
        index == cookies.size -> done(false)
        else -> set(cookies[index]) { accepted ->
          if (accepted && stopOnAccept) done(true) else step(index + 1)
        }
      }
    }
    step(0)
  }
}
