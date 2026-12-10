module.exports = ({ config }) => {
  const androidFile =
    process.env.GOOGLE_SERVICES_JSON ||
    (require("node:fs").existsSync("./credentials/android/google-services.json")
      ? "./credentials/android/google-services.json"
      : null);
  const iosFile = process.env.GOOGLE_SERVICES_PLIST;
  if (androidFile)
    config = { ...config, android: { ...config.android, googleServicesFile: androidFile } };
  if (iosFile)
    config = {
      ...config,
      ios: { ...config.ios, googleServicesFile: iosFile },
      plugins: [...config.plugins, "@react-native-firebase/app"],
    };
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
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
