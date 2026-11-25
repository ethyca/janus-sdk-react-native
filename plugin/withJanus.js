const fs = require("fs");
const path = require("path");

// A linked install (file:, workspaces) resolves requires from the package's real
// path, where expo isn't installed, so fall back to the project running prebuild.
function loadConfigPlugins() {
  try {
    return require("expo/config-plugins");
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") {
      throw error;
    }
    return require(
      require.resolve("expo/config-plugins", { paths: [process.cwd()] }),
    );
  }
}

const {
  WarningAggregator,
  createRunOncePlugin,
  withAppBuildGradle,
  withDangerousMod,
  withInfoPlist,
  withProjectBuildGradle,
} = loadConfigPlugins();

const pkg = require("../package.json");
const {
  addJanusMavenRepo,
  addJanusPod,
  applyAgeSignalEntitlement,
  applyPlayAgeSignals,
  applyTrackingPermission,
} = require("./nativeConfig");

function withJanusPodfile(config) {
  return withDangerousMod(config, [
    "ios",
    async (modConfig) => {
      const podfilePath = path.join(
        modConfig.modRequest.platformProjectRoot,
        "Podfile",
      );
      const podfile = fs.readFileSync(podfilePath, "utf8");
      fs.writeFileSync(podfilePath, addJanusPod(podfile, pkg.janusNative.ios));
      return modConfig;
    },
  ]);
}

function withJanusMavenRepo(config) {
  return withProjectBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== "groovy") {
      throw new Error(
        `${pkg.name}: android/build.gradle must be Groovy to add the Janus Maven repository.`,
      );
    }
    modConfig.modResults.contents = addJanusMavenRepo(
      modConfig.modResults.contents,
    );
    return modConfig;
  });
}

function withPlayAgeSignals(config, enableAgeSignal) {
  return withAppBuildGradle(config, (modConfig) => {
    modConfig.modResults.contents = applyPlayAgeSignals(
      modConfig.modResults.contents,
      enableAgeSignal,
      modConfig.modResults.language,
    );
    return modConfig;
  });
}

function withJanus(config, props = {}) {
  config = withJanusPodfile(config);
  config = withJanusMavenRepo(config);
  config = withPlayAgeSignals(config, props.enableAgeSignal);
  const { ios, warning } = applyTrackingPermission(
    config,
    props.userTrackingPermission,
  );
  config = { ...config, ios };
  config = {
    ...config,
    ios: applyAgeSignalEntitlement(config, props.enableAgeSignal),
  };
  if (warning) {
    // Prebuild evaluates the config several times but runs mods once.
    config = withInfoPlist(config, (modConfig) => {
      WarningAggregator.addWarningIOS(pkg.name, warning);
      return modConfig;
    });
  }
  return config;
}

module.exports = createRunOncePlugin(withJanus, pkg.name, pkg.version);
