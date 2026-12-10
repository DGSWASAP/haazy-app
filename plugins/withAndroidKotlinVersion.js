const { withGradleProperties } = require("@expo/config-plugins");

const KOTLIN_VERSION = "2.2.20";

module.exports = function withAndroidKotlinVersion(config) {
  return withGradleProperties(config, mod => {
    const property = mod.modResults.find(
      item => item.type === "property" && item.key === "android.kotlinVersion"
    );

    if (property) {
      property.value = KOTLIN_VERSION;
    } else {
      mod.modResults.push({
        type: "property",
        key: "android.kotlinVersion",
        value: KOTLIN_VERSION,
      });
    }

    return mod;
  });
};
