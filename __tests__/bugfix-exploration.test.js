/* global test, expect, jest */
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
const config = require("../app.json");

global.IS_REACT_ACT_ENVIRONMENT = true;

function loadRoot({ loaded = true, error = null, status = "authenticated", dev = false } = {}) {
  const hideAsync = jest.fn();
  const useFonts = jest.fn(() => [loaded, error]);
  function Stack(props) {
    return React.createElement("Stack", props, props.children);
  }
  Stack.Screen = "Screen";
  const load = createLoader(
    {
      "react-native": {
        ActivityIndicator: "ActivityIndicator",
        Text: "Text",
        View: "View",
        Pressable: "Pressable",
        StyleSheet: { create: styles => styles },
      },
      "expo-router": {
        Stack,
        DefaultTheme: { colors: {} },
        ErrorBoundary: "RouterErrorBoundary",
        ThemeProvider: ({ children }) => children,
        useSegments: () => ["features", "(tabs)"],
      },
      "../src/components/PushNotifications": { default: () => null, __esModule: true },
      "../src/providers/CurrentUserProvider": {
        CurrentUserProvider: ({ children }) => children,
        useCurrentUser: () => ({ status }),
      },
      "expo-splash-screen": { preventAutoHideAsync: () => {}, hideAsync },
      "@expo-google-fonts/archivo-black": {
        useFonts,
        ArchivoBlack_400Regular: "ArchivoBlack_400Regular",
      },
      "../src/components/AppLoading": { default: "AppLoading", __esModule: true },
      "expo-status-bar": { StatusBar: "StatusBar" },
      "react-native-safe-area-context": { SafeAreaProvider: "Provider", SafeAreaView: "SafeArea" },
    },
    { __DEV__: dev }
  );
  return { root: load("app/_layout.js"), hideAsync, useFonts };
}

test.each([
  [false, null],
  [true, null],
  [false, new Error("font load failed")],
  [true, null, "restoring"],
])(
  "Expo entry waits for fonts (loaded=%s, error=%s)",
  async (loaded, error, status = "authenticated") => {
    const { root, hideAsync, useFonts } = loadRoot({ loaded, error, status });
    const RootLayout = root.default;
    expect(require("../package.json").main).toBe("expo-router/entry");
    expect(config.expo.plugins).toContain("expo-router");
    let tree;
    await act(async () => {
      tree = create(React.createElement(RootLayout));
    });
    expect(useFonts).toHaveBeenCalledWith({ ArchivoBlack_400Regular: "ArchivoBlack_400Regular" });
    if (loaded || error) {
      const stack = tree.root.findByType("Provider").findByType("Stack");
      expect(stack.props.initialRouteName).toBe("index");
      expect(stack.findByType("Screen").props).toEqual({ name: "features" });
      expect(hideAsync).toHaveBeenCalledTimes(1);
    } else {
      expect(tree.root.findAllByType("Stack")).toHaveLength(0);
      expect(tree.root.findByType("AppLoading")).toBeDefined();
      expect(hideAsync).not.toHaveBeenCalled();
    }
    await act(async () => tree.unmount());
  }
);

test("the release route error boundary offers retry without rendering error details", async () => {
  const { root } = loadRoot();
  const retry = jest.fn();
  let tree;
  await act(async () => {
    tree = create(
      React.createElement(root.ErrorBoundary, { error: new Error("internal backend error"), retry })
    );
  });

  expect(tree.root.findByProps({ accessibilityRole: "header" }).props.children).toBe(
    "화면을 열지 못했어요."
  );
  expect(JSON.stringify(tree.toJSON())).not.toContain("internal backend error");
  const retryButton = tree.root.findByProps({ accessibilityRole: "button" });
  expect(retryButton.findByType("Text").props.children).toBe("다시 시도");
  await act(async () => retryButton.props.onPress());
  expect(retry).toHaveBeenCalledTimes(1);
  await act(async () => tree.unmount());
});

test("the development route error boundary preserves Expo Router diagnostics", async () => {
  const { root } = loadRoot({ dev: true });
  const error = new Error("debug info");
  const retry = jest.fn();
  let tree;
  await act(async () => {
    tree = create(React.createElement(root.ErrorBoundary, { error, retry }));
  });

  const routerError = tree.root.findByType("RouterErrorBoundary");
  expect(routerError.props).toEqual({ error, retry });
  await act(async () => tree.unmount());
});
