const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

function setup(options = {}) {
  const calls = [];
  let sdkLoads = 0;
  const load = createLoader(
    {
      expo: { isRunningInExpoGo: () => Boolean(options.expoGo) },
      "expo-constants": { executionEnvironment: options.executionEnvironment || "bare" },
      "react-native": { Platform: { OS: options.platform || "android" } },
      "./api/auth/auth": {
        getGoogleConfig: async signal => {
          calls.push(["config", signal]);
          if (options.configError) throw options.configError;
          return { clientId: options.clientId ?? "web-client.apps.googleusercontent.com" };
        },
      },
      get "@react-native-google-signin/google-signin"() {
        sdkLoads++;
        if (options.sdkMissing) throw new Error("RNGoogleSignin could not be found");
        return {
          statusCodes: { SIGN_IN_CANCELLED: "cancel", PLAY_SERVICES_NOT_AVAILABLE: "unavailable" },
          GoogleSignin: {
            configure: config => calls.push(["configure", config]),
            hasPlayServices: async () => {
              calls.push(["play"]);
              if (options.playError) throw { code: "unavailable" };
              return true;
            },
            signOut: async () => {
              calls.push(["signOut"]);
              await Promise.resolve();
              if (options.signOutError) throw options.signOutError;
              options.onSignOut?.();
              if (options.accountState) options.accountState.selectedToken = null;
            },
            signIn: async () => {
              calls.push(["signIn"]);
              if (options.signInError) throw options.signInError;
              if (options.accountState) {
                const account = options.accountState;
                account.selectedToken ||= account.nextToken;
                return { type: "success", data: { idToken: account.selectedToken } };
              }
              return options.result || { type: "success", data: { idToken: "google-id-token" } };
            },
          },
        };
      },
    },
    { process: { env: { EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: options.iosClientId } } }
  );
  return {
    calls,
    sdkLoads: () => sdkLoads,
    signIn: load("src/services/googleSignIn.js").getGoogleIdToken,
  };
}

test("Android development builds accept storeClient when running outside Expo Go", async () => {
  const { signIn } = setup({ executionEnvironment: "storeClient" });
  assert.equal(await signIn(), "google-id-token");
});

test("Expo Go is rejected before config or native SDK loading even when constants report bare", async () => {
  const h = setup({ expoGo: true });
  await assert.rejects(h.signIn(), /Expo Go.*Haazy 개발 앱/);
  assert.deepEqual(h.calls, []);
  assert.equal(h.sdkLoads(), 0);
});

test("an Android build without the Google native module explains that a new build is required", async () => {
  const { signIn } = setup({ sdkMissing: true });
  await assert.rejects(signIn(), /새.*빌드/);
});

for (const code of [10, "10"]) {
  test(`Android OAuth configuration error ${JSON.stringify(code)} is distinguishable from a network failure`, async () => {
    await assert.rejects(setup({ signInError: { code } }).signIn(), /Google 로그인 설정.*10/);
  });
}

test("native Google login requests an ID token for the backend client", async () => {
  const { signIn, calls } = setup({
    platform: "ios",
    iosClientId: "ios-client.apps.googleusercontent.com",
  });
  const signal = new AbortController().signal;
  assert.equal(await signIn(signal), "google-id-token");
  assert.equal(calls[0][1], signal);
  assert.equal(calls[1][1].webClientId, "web-client.apps.googleusercontent.com");
  assert.equal(calls[1][1].iosClientId, "ios-client.apps.googleusercontent.com");
  assert.deepEqual(
    calls.map(call => call[0]),
    ["config", "configure", "play", "signOut", "signIn"]
  );
});

for (const platform of ["android", "ios"]) {
  test(`${platform} login can select another account after a rejected account`, async () => {
    const accountState = { selectedToken: null, nextToken: "unregistered-account-token" };
    const { signIn } = setup({
      platform,
      iosClientId: "ios-client.apps.googleusercontent.com",
      accountState,
    });
    assert.equal(await signIn(), "unregistered-account-token");
    // 서버가 거절해도 Google SDK에는 선택한 계정이 남아 있습니다.
    accountState.nextToken = "registered-account-token";
    assert.equal(await signIn(), "registered-account-token");
  });
}

test("aborting while clearing the Google account does not open account selection", async () => {
  const controller = new AbortController();
  const { signIn, calls } = setup({ onSignOut: () => controller.abort() });
  assert.equal(await signIn(controller.signal), null);
  assert.ok(!calls.some(call => call[0] === "signIn"));
});

test("Google account reset failure stops before account selection", async () => {
  const { signIn, calls } = setup({ signOutError: new Error("sign out failed") });
  await assert.rejects(signIn(), /Google 로그인에 실패/);
  assert.ok(!calls.some(call => call[0] === "signIn"));
});

for (const options of [
  { result: { type: "cancelled", data: null } },
  { signInError: { code: "cancel" } },
]) {
  test("native cancellation returns no credential", async () => {
    assert.equal(await setup(options).signIn(), null);
  });
}

for (const options of [
  { expoGo: true },
  { platform: "ios" },
  { clientId: "" },
  { configError: new Error("offline") },
]) {
  test(`unavailable native configuration stops before account selection ${JSON.stringify(options)}`, async () => {
    const { signIn, calls } = setup(options);
    await assert.rejects(signIn());
    assert.ok(!calls.some(call => call[0] === "signIn"));
  });
}

test("aborted native login does not open account selection", async () => {
  const controller = new AbortController();
  controller.abort();
  const { signIn, calls } = setup();
  assert.equal(await signIn(controller.signal), null);
  assert.ok(!calls.some(call => call[0] === "signIn"));
});

for (const result of [
  { type: "success", data: { idToken: null } },
  { type: "success", data: { idToken: " " } },
]) {
  test("missing native ID token is an error", async () => {
    await assert.rejects(setup({ result }).signIn(), /Google 로그인에 실패/);
  });
}

test("Google Play Services failure gives an actionable error", async () => {
  const { signIn, calls } = setup({ playError: true });
  await assert.rejects(signIn(), /Google Play/);
  assert.ok(!calls.some(call => call[0] === "signIn"));
});

test("iOS app config derives callback scheme and preserves existing configuration", () => {
  const base = { name: "haazy", plugins: ["expo-router"], extra: { setting: true } };
  const build = value =>
    createLoader(
      { "node:fs": { existsSync: () => false } },
      { process: { env: { EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: value } } }
    )("app.config.js")({ config: base });
  assert.equal(build(undefined), base);
  const config = build("123-ios.apps.googleusercontent.com");
  assert.equal(config.name, "haazy");
  assert.equal(config.extra, base.extra);
  assert.equal(config.plugins[0], "expo-router");
  assert.equal(config.plugins[1][0], "@react-native-google-signin/google-signin");
  assert.equal(config.plugins[1][1].iosUrlScheme, "com.googleusercontent.apps.123-ios");
  assert.throws(() => build("https://invalid.example.com"), /OAuth client ID/);
});

test("native Google button exposes its label, blocks disabled presses, and shows a visible loading indicator", async () => {
  const React = require("react");
  const { create, act } = require("react-test-renderer");
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const tokens = [];
  const load = createLoader({
    "react-native": {
      Platform: { OS: "android", select: value => value.android || value.default },
      Image: "Image",
      Text: "Text",
      Pressable: "Pressable",
      ActivityIndicator: "ActivityIndicator",
      StyleSheet: { create: value => value, flatten: value => value },
    },
    "../../constants/layout/layout": { LAYOUT: { buttonHeight: 48 } },
    "../../services/googleSignIn": { getGoogleIdToken: async () => "native-token" },
  });
  const Component = load("src/components/auth/GoogleLoginButton.js").default;
  const props = {
    onLogin: async getToken => tokens.push(await getToken()),
    disabled: false,
    loading: false,
  };
  let tree;
  await act(async () => {
    tree = create(React.createElement(Component, props));
  });
  assert.equal(tree.root.findByType("Text").props.children, "Google로 로그인");
  await act(async () => tree.root.findByType("Pressable").props.onPress());
  assert.deepEqual(tokens, ["native-token"]);
  await act(async () =>
    tree.update(React.createElement(Component, { ...props, disabled: true, loading: true }))
  );
  assert.equal(tree.root.findByType("Pressable").props.onPress, undefined);
  assert.equal(tree.root.findByType("Pressable").props.accessibilityState.busy, true);
  assert.equal(tree.root.findAllByType("Image").length, 0);
  assert.equal(tree.root.findByType("ActivityIndicator").props.color, "#1F1F1F");
  await act(async () => tree.unmount());
});
