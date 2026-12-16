const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function launch(getMyProfile) {
  let fonts = [false, null];
  const hideAsync = jest.fn();
  const Stack = () => React.createElement(Gate, null, React.createElement(PrivateHome));
  Stack.Screen = "Screen";
  const load = createLoader({
    "react-native": {
      Platform: { OS: "android" },
      StyleSheet: { create: styles => styles },
      Pressable: "Pressable",
      Text: "Text",
      View: "View",
      ActivityIndicator: "ActivityIndicator",
    },
    "expo-router": {
      Stack,
      DefaultTheme: { colors: {} },
      ThemeProvider: ({ children }) => children,
      useSegments: () => ["features", "(tabs)", "home", "Home"],
      Redirect: "Redirect",
    },
    "react-native-safe-area-context": { SafeAreaProvider: "Provider", SafeAreaView: "SafeArea" },
    "expo-status-bar": { StatusBar: "StatusBar" },
    "expo-splash-screen": { preventAutoHideAsync() {}, hideAsync },
    "@expo-google-fonts/archivo-black": { useFonts: () => fonts },
    "@expo-google-fonts/oxygen": {},
    "../src/components/AppLoading": { default: "AppLoading", __esModule: true },
    "../src/components/PushNotifications": { default: "PushNotifications", __esModule: true },
    "../services/api/mypageApi": { getMyProfile },
  });
  const session = load("src/services/session.js");
  const { useCurrentUser } = load("src/providers/CurrentUserProvider.js");
  const Root = load("app/_layout.js").default;
  const Gate = load("src/components/SessionGate.js").default;
  function PrivateHome() {
    return React.createElement("Home", { userId: useCurrentUser().profile.id });
  }
  await session.saveSession({ accessToken: "first" });
  let tree;
  await act(async () => {
    tree = create(React.createElement(Root));
  });
  return {
    tree,
    session,
    hideAsync,
    async finishFonts(error = null) {
      fonts = [!error, error];
      await act(async () => tree.update(React.createElement(Root)));
    },
    close: () => act(async () => tree.unmount()),
  };
}

test("a protected launch restores while fonts load, without starting navigation or push early", async () => {
  const profile = jest.fn(async () => ({ id: 7 }));
  const app = await launch(profile);
  try {
    expect(profile).toHaveBeenCalledWith("first");
    expect(app.tree.root.findByType("AppLoading")).toBeDefined();
    expect(app.tree.root.findAllByType("Home")).toHaveLength(0);
    expect(app.tree.root.findAllByType("PushNotifications")).toHaveLength(0);
    expect(app.hideAsync).not.toHaveBeenCalled();
    await app.finishFonts();
    expect(profile).toHaveBeenCalledTimes(1);
    expect(app.hideAsync).toHaveBeenCalledTimes(1);
    expect(app.tree.root.findByType("Home").props.userId).toBe(7);
  } finally {
    await app.close();
  }
});

test("a late profile cannot restore the previous account when the font load fails", async () => {
  let resolve;
  const pending = new Promise(done => {
    resolve = done;
  });
  const profile = jest.fn(token => (token === "first" ? pending : Promise.resolve({ id: 8 })));
  const app = await launch(profile);
  try {
    expect(profile).toHaveBeenCalledWith("first");
    await app.finishFonts(new Error("font error"));
    expect(app.tree.root.findByType("ActivityIndicator")).toBeDefined();
    expect(app.tree.root.findAllByType("Home")).toHaveLength(0);
    await act(async () => app.session.saveSession({ accessToken: "second" }));
    await act(async () => resolve({ id: 7 }));
    expect(app.tree.root.findByType("Home").props.userId).toBe(8);
    expect(profile).toHaveBeenCalledTimes(2);
  } finally {
    await app.close();
  }
});
