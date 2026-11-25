const JANUS_MAVEN_URL = "https://ethyca.github.io/janus-sdk-android";
const BLOCK_TAG = "@ethyca/janus-sdk-react-native";

function blockTag(id) {
  return id ? `${BLOCK_TAG} ${id}` : BLOCK_TAG;
}

function beginMarker(comment, id) {
  return `${comment} @generated begin ${blockTag(id)}`;
}

function endMarker(comment, id) {
  return `${comment} @generated end ${blockTag(id)}`;
}

// Replaces this package's tagged block if it's already there, so prebuild can
// run any number of times; otherwise inserts it after the anchor line, or at
// the end of the file when there is no anchor. `id` tells apart blocks in the same file.
function upsertBlock(contents, block, { comment, anchor, id }) {
  const begin = beginMarker(comment, id);
  const end = endMarker(comment, id);
  const tagged = `${begin}\n${block}\n${end}`;
  const lines = contents.split("\n");
  const start = lines.findIndex((line) => line.trim() === begin.trim());
  const stop = lines.findIndex((line) => line.trim() === end.trim());
  if (start !== -1 && stop > start) {
    lines.splice(start, stop - start + 1, tagged);
    return lines.join("\n");
  }
  const at = anchor ? lines.findIndex((line) => anchor.test(line)) : -1;
  if (at === -1) {
    return `${contents.replace(/\n*$/, "\n")}\n${tagged}\n`;
  }
  lines.splice(at + 1, 0, tagged);
  return lines.join("\n");
}

// Removes this package's tagged block, and the blank line upsertBlock put before it.
function removeBlock(contents, { comment, id }) {
  const lines = contents.split("\n");
  const start = lines.findIndex(
    (line) => line.trim() === beginMarker(comment, id).trim(),
  );
  const stop = lines.findIndex(
    (line) => line.trim() === endMarker(comment, id).trim(),
  );
  if (start === -1 || stop < start) {
    return contents;
  }
  const from = start > 0 && lines[start - 1] === "" ? start - 1 : start;
  lines.splice(from, stop - from + 1);
  return lines.join("\n");
}

// JanusSDK isn't on CocoaPods trunk, so the app's Podfile has to name its podspec.
function addJanusPod(podfile, iosVersion) {
  const line = `  pod 'JanusSDK', :podspec => 'https://raw.githubusercontent.com/ethyca/janus-sdk-ios/${iosVersion}/JanusSDK.podspec'`;
  return upsertBlock(podfile, line, {
    comment: "  #",
    anchor: /^\s*config\s*=\s*use_native_modules!/,
  });
}

// Gradle resolves this library's dependencies with the app's repositories, and
// a second allprojects block merges with the one Expo generates.
function addJanusMavenRepo(buildGradle) {
  const block = [
    "allprojects {",
    "  repositories {",
    "    maven {",
    `      url "${JANUS_MAVEN_URL}"`,
    '      content { includeGroup "com.ethyca.janussdk" }',
    "    }",
    "  }",
    "}",
  ].join("\n");
  return upsertBlock(buildGradle, block, { comment: "//" });
}

// The version the Janus Android SDK builds against. The SDK leaves the library to the app, so
// apps that don't use the age signal don't carry it.
const PLAY_AGE_SIGNALS = "com.google.android.play:age-signals:0.0.4";

const PLAY_AGE_SIGNALS_BLOCK = { comment: "//", id: "play-age-signals" };

// Adds Google Play Age Signals to the app module when enableAgeSignal is on, and removes the
// block this plugin added once it is off, since a prebuild without --clean keeps the file.
// Only a Groovy build file can be edited; any other is left alone unless the block is needed.
function applyPlayAgeSignals(
  appBuildGradle,
  enableAgeSignal,
  language = "groovy",
) {
  if (!enableAgeSignal) {
    return language === "groovy"
      ? removeBlock(appBuildGradle, PLAY_AGE_SIGNALS_BLOCK)
      : appBuildGradle;
  }
  if (language !== "groovy") {
    throw new Error(
      `${BLOCK_TAG}: android/app/build.gradle must be Groovy to add Google Play Age Signals.`,
    );
  }
  const block = [
    "dependencies {",
    `  implementation("${PLAY_AGE_SIGNALS}")`,
    "}",
  ].join("\n");
  return upsertBlock(appBuildGradle, block, PLAY_AGE_SIGNALS_BLOCK);
}

const TRACKING_PLUGIN = "expo-tracking-transparency";

function pluginProps(plugins, name) {
  for (const entry of plugins ?? []) {
    const [entryName, props] = Array.isArray(entry) ? entry : [entry];
    if (entryName === name) {
      return props ?? {};
    }
  }
  return undefined;
}

// Sets the message in the app config's ios.infoPlist, which prebuild writes to
// Info.plist on every run, so a changed message applies without --clean. Returns
// the updated ios config and a warning when another source decides the message.
function applyTrackingPermission(config, userTrackingPermission) {
  const ios = config.ios ?? {};
  if (!userTrackingPermission) {
    return { ios };
  }

  const fromAppConfig = ios.infoPlist?.NSUserTrackingUsageDescription;
  if (fromAppConfig && fromAppConfig !== userTrackingPermission) {
    return {
      ios,
      warning: `ios.infoPlist.NSUserTrackingUsageDescription is set in the app config, so userTrackingPermission was not applied. Set the message in one place.`,
    };
  }

  // expo-tracking-transparency writes Info.plist after ios.infoPlist is applied,
  // so its own message, or false to remove the key, wins in any plugin order.
  const tracking = pluginProps(
    config.plugins,
    TRACKING_PLUGIN,
  )?.userTrackingPermission;
  let warning;
  if (tracking === false) {
    warning = `${TRACKING_PLUGIN} has userTrackingPermission: false, which removes NSUserTrackingUsageDescription, so this plugin's userTrackingPermission has no effect.`;
  } else if (tracking && tracking !== userTrackingPermission) {
    warning = `${TRACKING_PLUGIN} also sets userTrackingPermission, and its message is the one used. Set the message in one of the two plugins.`;
  }

  return {
    ios: {
      ...ios,
      infoPlist: {
        ...ios.infoPlist,
        NSUserTrackingUsageDescription: userTrackingPermission,
      },
    },
    warning,
  };
}

const DECLARED_AGE_RANGE_ENTITLEMENT = "com.apple.developer.declared-age-range";

// Sets the entitlement in the app config's ios.entitlements, which prebuild writes to the
// app's entitlements file on every run.
function applyAgeSignalEntitlement(config, enableAgeSignal) {
  const ios = config.ios ?? {};
  if (!enableAgeSignal) {
    return ios;
  }
  return {
    ...ios,
    entitlements: {
      ...ios.entitlements,
      [DECLARED_AGE_RANGE_ENTITLEMENT]: true,
    },
  };
}

module.exports = {
  DECLARED_AGE_RANGE_ENTITLEMENT,
  JANUS_MAVEN_URL,
  PLAY_AGE_SIGNALS,
  addJanusPod,
  addJanusMavenRepo,
  applyAgeSignalEntitlement,
  applyPlayAgeSignals,
  applyTrackingPermission,
};
