const { existsSync, statSync } = require("node:fs");

function isHttpsApiUrl(value) {
  const address = value?.trim();
  if (!address || !/^https:\/\//i.test(address) || /[?#]/.test(address)) return false;
  const url = URL.parse(address);
  return Boolean(url?.hostname && !url.username && !url.password);
}

function requireBuildFile(file, variable) {
  if (!file || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Set ${variable} to a Firebase configuration file in EAS production.`);
  }
}

module.exports = ({ config }) => {
  const androidFile =
    process.env.GOOGLE_SERVICES_JSON ||
    (existsSync("./credentials/android/google-services.json")
      ? "./credentials/android/google-services.json"
      : null);
  const iosFile = process.env.GOOGLE_SERVICES_PLIST;
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  const platform = process.env.EAS_BUILD_PLATFORM;

  // File variables with secret visibility are available on the EAS worker.
  if (process.env.EAS_BUILD_PROFILE === "production" && platform) {
    if (!isHttpsApiUrl(process.env.EXPO_PUBLIC_API_BASE_URL)) {
      throw new Error("EXPO_PUBLIC_API_BASE_URL must be a valid HTTPS API URL for production.");
    }
    if (platform === "android") {
      requireBuildFile(androidFile, "GOOGLE_SERVICES_JSON");
      config = {
        ...config,
        android: {
          ...config.android,
          blockedPermissions: [
            ...(config.android?.blockedPermissions ?? []),
            "android.permission.SYSTEM_ALERT_WINDOW",
          ],
        },
      };
    }
    if (platform === "ios") {
      requireBuildFile(iosFile, "GOOGLE_SERVICES_PLIST");
      if (!iosClientId) {
        throw new Error("Set EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID in EAS production.");
      }
    }
  }

  if (androidFile)
    config = { ...config, android: { ...config.android, googleServicesFile: androidFile } };
  if (iosFile)
    config = {
      ...config,
      ios: { ...config.ios, googleServicesFile: iosFile },
      plugins: [...config.plugins, "@react-native-firebase/app"],
    };
  if (!iosClientId) return config;
  if (!/^[a-zA-Z0-9-]+\.apps\.googleusercontent\.com$/.test(iosClientId)) {
    throw new Error("EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID must be a Google iOS OAuth client ID.");
  }
  return {
    ...config,
    plugins: [
      ...config.plugins,
      [
        "@react-native-google-signin/google-signin",
        {
          iosUrlScheme: iosClientId.split(".").reverse().join("."),
        },
      ],
    ],
  };
};
