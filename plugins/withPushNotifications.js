const { withPodfileProperties } = require("expo/config-plugins");

module.exports = config =>
  withPodfileProperties(config, config => {
    // Firebase Apple SDK 13 uses Swift Package Manager with dynamic frameworks.
    config.modResults["ios.useFrameworks"] = "dynamic";
    return config;
  });
