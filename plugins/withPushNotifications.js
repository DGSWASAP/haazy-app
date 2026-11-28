const { withPodfileProperties } = require("expo/config-plugins");

module.exports = config =>
  withPodfileProperties(config, config => {
    config.modResults["ios.useFrameworks"] = "static";
    // The React Native prebuilt headers are not modular for these Firebase pods.
    config.modResults["ios.forceStaticLinking"] = JSON.stringify(["RNFBApp", "RNFBMessaging"]);
    return config;
  });
