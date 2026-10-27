const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
const config = require("../app.json");

global.IS_REACT_ACT_ENVIRONMENT = true;

test("Expo entry mounts the root navigation inside the safe area", async () => {
  function Stack(props) {
    return React.createElement("Stack", props, props.children);
  }
  Stack.Screen = "Screen";
  const load = createLoader({
    "expo-router": {
      Stack,
      SplashScreen: { preventAutoHideAsync: () => {}, hideAsync: () => {} },
    },
    "@expo-google-fonts/archivo-black": {
      useFonts: () => [true, null],
      ArchivoBlack_400Regular: "ArchivoBlack_400Regular",
    },
    "expo-status-bar": { StatusBar: "StatusBar" },
    "react-native-safe-area-context": { SafeAreaProvider: "Provider", SafeAreaView: "SafeArea" },
  });
  const RootLayout = load("app/_layout.js").default;
  expect(require("../package.json").main).toBe("expo-router/entry");
  expect(config.expo.plugins).toContain("expo-router");
  let tree;
  await act(async () => {
    tree = create(React.createElement(RootLayout));
  });
  expect(tree.root.findByType("Provider").findByType("Stack").props.initialRouteName).toBe("index");
  expect(tree.root.findByType("Screen").props.name).toBe("features/(tabs)");
  await act(async () => tree.unmount());
});
