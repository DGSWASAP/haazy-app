/* global test, expect, jest */
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
const config = require("../app.json");

global.IS_REACT_ACT_ENVIRONMENT = true;

test.each([
  [false, null],
  [true, null],
  [false, new Error("font load failed")],
  [true, null, "restoring"],
])(
  "Expo entry waits for fonts (loaded=%s, error=%s)",
  async (loaded, error, status = "authenticated") => {
    const hideAsync = jest.fn();
    function Stack(props) {
      return React.createElement("Stack", props, props.children);
    }
    Stack.Screen = "Screen";
    const load = createLoader({
      "react-native": {
        ActivityIndicator: "ActivityIndicator",
        Text: "Text",
        View: "View",
        Pressable: "Pressable",
      },
      "expo-router": { Stack, useSegments: () => ["features", "(tabs)"] },
      "../src/providers/CurrentUserProvider": {
        CurrentUserProvider: ({ children }) => children,
        useCurrentUser: () => ({ status }),
      },
      "expo-splash-screen": { preventAutoHideAsync: () => {}, hideAsync },
      "@expo-google-fonts/archivo-black": {
        useFonts: () => [loaded, error],
        ArchivoBlack_400Regular: "ArchivoBlack_400Regular",
      },
      "@expo-google-fonts/oxygen": {
        Oxygen_400Regular: "Oxygen_400Regular",
        Oxygen_700Bold: "Oxygen_700Bold",
      },
      "../src/components/AppLoading": { default: "AppLoading", __esModule: true },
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
    if (loaded || error) {
      const provider = tree.root.findByType("Provider");
      if (status === "restoring") {
        expect(provider.findAllByType("Stack")).toHaveLength(0);
      } else {
        const screens = provider.findByType("Stack").findAllByType("Screen");
        expect(screens.map(screen => screen.props.name)).toEqual(["index", "features"]);
        expect(screens[0].props.redirect).toBe(status === "authenticated");
      }
      expect(hideAsync).toHaveBeenCalledTimes(1);
    } else {
      expect(tree.root.findAllByType("Stack")).toHaveLength(0);
      expect(tree.root.findByType("AppLoading")).toBeDefined();
      expect(hideAsync).not.toHaveBeenCalled();
    }
    await act(async () => tree.unmount());
  }
);
