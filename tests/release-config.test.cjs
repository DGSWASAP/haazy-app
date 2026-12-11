const assert = require("node:assert/strict");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const configure = require("../app.config.js");
const { expo } = require("../app.json");
const eas = require("../eas.json");

function config(environment) {
  const original = process.env;
  process.env = environment;
  try {
    return configure({ config: expo });
  } finally {
    process.env = original;
  }
}

function fixture(t, filename) {
  const dir = mkdtempSync(path.join(tmpdir(), "haazy-release-config-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, filename);
  writeFileSync(file, "");
  return { file, dir };
}

const production = {
  EAS_BUILD_PROFILE: "production",
  EXPO_PUBLIC_API_BASE_URL: eas.build.production.env.EXPO_PUBLIC_API_BASE_URL,
};

test("Expo CLI config and preview builds can resolve without production credentials", () => {
  assert.equal(config({ EAS_BUILD_PROFILE: "production" }).ios.googleServicesFile, undefined);
  assert.ok(
    !config({
      EAS_BUILD_PROFILE: "preview",
      EAS_BUILD_PLATFORM: "android",
    }).android.blockedPermissions.includes("android.permission.SYSTEM_ALERT_WINDOW")
  );
  assert.equal(
    config({ EAS_BUILD_PROFILE: "preview", EAS_BUILD_PLATFORM: "ios" }).ios.googleServicesFile,
    undefined
  );
});

test("store builds require a valid HTTPS API address", () => {
  for (const address of ["", "http://example.org", "https://", "https://u:p@example.org"]) {
    assert.throws(
      () =>
        config({
          ...production,
          EAS_BUILD_PLATFORM: "android",
          EXPO_PUBLIC_API_BASE_URL: address,
        }),
      /EXPO_PUBLIC_API_BASE_URL must be a valid HTTPS/
    );
  }
});

test("Android store build requires a Firebase file but no iOS credentials", t => {
  const { file, dir } = fixture(t, "google-services.json");
  const android = { ...production, EAS_BUILD_PLATFORM: "android" };
  for (const invalid of [path.join(dir, "missing.json"), dir]) {
    assert.throws(
      () => config({ ...android, GOOGLE_SERVICES_JSON: invalid }),
      /GOOGLE_SERVICES_JSON/
    );
  }
  const result = config({ ...android, GOOGLE_SERVICES_JSON: file });
  assert.equal(result.android.googleServicesFile, file);
  assert.ok(result.android.blockedPermissions.includes("android.permission.SYSTEM_ALERT_WINDOW"));
  assert.equal(result.ios.googleServicesFile, undefined);
});

test("iOS store build requires its Firebase file and OAuth scheme", t => {
  const { file } = fixture(t, "GoogleService-Info.plist");
  const ios = { ...production, EAS_BUILD_PLATFORM: "ios" };
  assert.throws(() => config(ios), /GOOGLE_SERVICES_PLIST/);
  const iosWithFirebase = { ...ios, GOOGLE_SERVICES_PLIST: file };
  assert.throws(() => config(iosWithFirebase), /EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID/);
  assert.throws(
    () => config({ ...iosWithFirebase, EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: "invalid" }),
    /must be a Google iOS OAuth client ID/
  );
  const result = config({
    ...iosWithFirebase,
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: "123-app.apps.googleusercontent.com",
  });
  assert.equal(result.ios.googleServicesFile, file);
  assert.ok(result.plugins.includes("@react-native-firebase/app"));
  assert.deepEqual(result.plugins.at(-1), [
    "@react-native-google-signin/google-signin",
    { iosUrlScheme: "com.googleusercontent.apps.123-app" },
  ]);
});
