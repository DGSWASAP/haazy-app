/* global test, expect, jest */
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

async function withBar(
  check,
  { prevented = false, glassSupported = false, platform = "ios", routes: customRoutes } = {}
) {
  const timing = jest.fn(() => ({ start: jest.fn(), stop: jest.fn() }));
  const easeInOut = jest.fn();
  const bezier = jest.fn(() => easeInOut);
  let changeReduceMotion;
  const load = createLoader({
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "@callstack/liquid-glass": {
      LiquidGlassView: "LiquidGlassView",
      isLiquidGlassSupported: glassSupported,
    },
    "react-native": {
      View: "View",
      Image: "Image",
      Pressable: "Pressable",
      Platform: { OS: platform },
      StyleSheet: {
        create: value => value,
        flatten: value => value,
        absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
      },
      Keyboard: { addListener: () => ({ remove() {} }) },
      AccessibilityInfo: {
        isReduceMotionEnabled: async () => false,
        addEventListener: (_, listener) => {
          changeReduceMotion = listener;
          return { remove() {} };
        },
      },
      Animated: {
        View: "Animated.View",
        add: (offset, shift) => ({ offset, shift }),
        multiply: (offset, scale) => ({ offset, scale }),
        Value: class {
          constructor(value) {
            this.setValue(value);
          }
          setValue(value) {
            this.value = value;
          }
        },
        timing,
      },
      Easing: { bezier },
    },
  });
  const Component = load("src/components/BottomMenuBar.js").default;
  const emitter = { emit: jest.fn(() => ({ defaultPrevented: prevented })) };
  const navigateToTab = jest.fn();
  const routes = customRoutes ?? [
    { key: "home-key", name: "home/Home" },
    { key: "chat-key", name: "chat" },
    { key: "detail-key", name: "errand-detail" },
    { key: "mypage-key", name: "mypage" },
  ];
  const render = index =>
    React.createElement(Component, {
      state: { index, routes },
      descriptors: Object.fromEntries(routes.map(route => [route.key, { options: {} }])),
      emitter,
      navigateToTab,
    });
  let tree;
  try {
    await act(async () => {
      tree = create(render(0));
    });
    await check(tree.root.findAllByType("Pressable"), emitter.emit, navigateToTab, tree.root, {
      timing,
      bezier,
      easeInOut,
      select: index => act(async () => tree.update(render(index))),
      reduceMotion: () => act(async () => changeReduceMotion(true)),
    });
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
}

test("sdk58_tab_press_emits_and_navigates_using_route_key_without_navigation_prop", () =>
  withBar(async (tabs, emit, navigate) => {
    await act(async () => tabs[1].props.onPress());
    expect(emit).toHaveBeenCalledWith({
      type: "tabPress",
      target: "chat-key",
      canPreventDefault: true,
    });
    expect(navigate).toHaveBeenCalledWith("chat-key");
  }));

test("selected_tab_emits_press_without_navigating_again", () =>
  withBar(async (tabs, emit, navigate) => {
    await act(async () => tabs[0].props.onPress());
    expect(emit).toHaveBeenCalledWith({
      type: "tabPress",
      target: "home-key",
      canPreventDefault: true,
    });
    expect(navigate).not.toHaveBeenCalled();
  }));

test("prevented_tab_press_does_not_navigate", () =>
  withBar(
    async (tabs, emit, navigate) => {
      await act(async () => tabs[1].props.onPress());
      expect(emit).toHaveBeenCalledTimes(1);
      expect(navigate).not.toHaveBeenCalled();
    },
    { prevented: true }
  ));

test("tab_long_press_uses_sdk58_emitter", () =>
  withBar(async (tabs, emit, navigate) => {
    await act(async () => tabs[1].props.onLongPress());
    expect(emit).toHaveBeenCalledWith({ type: "tabLongPress", target: "chat-key" });
    expect(navigate).not.toHaveBeenCalled();
  }));

test.each(["lost-found/write", "lost-found/detail"])(
  "keeps %s out of the bottom menu and hides the menu while it is open",
  name =>
    withBar(
      async (tabs, emit, navigate, root, { select }) => {
        expect(tabs.map(tab => tab.props.accessibilityLabel)).toEqual(["register"]);
        await select(1);
        expect(root.findAllByType("Pressable")).toHaveLength(0);
      },
      {
        routes: [
          { key: "register-key", name: "register" },
          { key: "lost-item-key", name },
        ],
      }
    )
);

test("the tab bar floats over every tab without painting or blocking the surrounding area", () => {
  const routes = ["lost-found", "register", "chat", "home/Home", "mypage"].map(name => ({
    key: name,
    name,
  }));
  return withBar(
    async (tabs, emit, navigate, root, { select }) => {
      for (const [index, route] of routes.entries()) {
        await select(index);
        expect(
          root.findByProps({ accessibilityLabel: route.name }).props.accessibilityState
        ).toEqual({ selected: true });
        const container = root.findAllByType("View")[0];
        const style = Object.assign({}, ...[container.props.style].flat().filter(Boolean));
        expect(style).toMatchObject({
          backgroundColor: "transparent",
          position: "absolute",
          bottom: 0,
        });
        expect(container.props.pointerEvents).toBe("box-none");
      }
    },
    { routes }
  );
});

test.each([
  ["ios", true, true],
  ["ios", false, false],
  ["android", true, false],
  ["web", true, false],
])("tab bar uses native glass only on supported iOS (%s, %s)", (platform, glassSupported, native) =>
  withBar(
    (tabs, emit, navigate, root) => {
      const surfaces = root.findAllByType("LiquidGlassView");
      expect(surfaces).toHaveLength(native ? 1 : 0);
      if (native) {
        expect(surfaces[0].props).toMatchObject({ effect: "regular", pointerEvents: "none" });
      } else {
        const surfaces = root
          .findAllByType("View")
          .map(view => Object.assign({}, ...[view.props.style].flat()));
        const fallback = surfaces.find(
          style => style.backgroundColor === "rgba(255, 255, 255, 0.72)"
        );
        expect(fallback).toBeDefined();
        if (platform === "ios") {
          expect(fallback.boxShadow).toEqual(expect.any(String));
          expect(fallback.shadowOpacity).toBeUndefined();
        }
      }
    },
    { platform, glassSupported }
  )
);

test("the tab indicator uses ease-in-out for the same duration over different distances", () =>
  withBar(
    async (tabs, emit, navigate, root, { timing, bezier, easeInOut, select, reduceMotion }) => {
      const row = root.findAllByType("View").find(node => node.props.onLayout);
      await act(async () => row.props.onLayout({ nativeEvent: { layout: { width: 300 } } }));
      expect(timing).not.toHaveBeenCalled();

      const indicator = root
        .findAllByType("Animated.View")
        .find(node => node.props.pointerEvents === "none");
      const offset = indicator.props.style[1].transform[0].translateX;
      const indicatorAnimations = () =>
        timing.mock.results
          .filter((_, index) => timing.mock.calls[index][0] === offset)
          .map(result => result.value);
      await select(1);
      expect(bezier).toHaveBeenLastCalledWith(0.42, 0, 0.58, 1);
      expect(timing).toHaveBeenCalledWith(
        offset,
        expect.objectContaining({ toValue: 100, duration: 300, easing: easeInOut })
      );

      await select(0);
      await select(3);
      expect(timing).toHaveBeenCalledWith(
        offset,
        expect.objectContaining({ toValue: 200, duration: 300, easing: easeInOut })
      );
      expect(indicatorAnimations()).toHaveLength(3);
      for (const animation of indicatorAnimations().slice(0, 2))
        expect(animation.stop).toHaveBeenCalled();

      await reduceMotion();
      expect(indicatorAnimations().at(-1).stop).toHaveBeenCalled();
      await select(1);
      expect(indicatorAnimations()).toHaveLength(3);
      expect(offset.value).toBe(100);
    }
  ));

test("filled icons follow the direction of the tab indicator and skip intermediate tabs", () =>
  withBar(async (tabs, emit, navigate, root, { timing, easeInOut, select, reduceMotion }) => {
    const row = root.findAllByType("View").find(node => node.props.onLayout);
    await act(async () => row.props.onLayout({ nativeEvent: { layout: { width: 300 } } }));
    const fillOffset = name =>
      root
        .findAllByType("Animated.View")
        .find(
          node =>
            Array.isArray(node.props.style) &&
            node.findAllByType("Ionicons").some(icon => icon.props.name === name)
        )
        .props.style.at(-1).transform[0].translateX;
    const home = fillOffset("home");
    const chat = fillOffset("paper-plane");

    await select(3);
    expect(home.value).toBe(0);
    expect(timing).toHaveBeenCalledWith(
      home,
      expect.objectContaining({ toValue: 26, duration: 300, easing: easeInOut })
    );
    expect(timing.mock.calls.some(([offset]) => offset === chat)).toBe(false);

    await select(1);
    expect(chat.value).toBe(25);
    expect(timing).toHaveBeenCalledWith(
      chat,
      expect.objectContaining({ toValue: 0, duration: 300, easing: easeInOut })
    );

    await reduceMotion();
    await select(0);
    expect(home.value).toBe(0);
    expect(chat.value).toBe(25);
  }));

test("native icon clipping layers overlap instead of taking up separate rows", () =>
  withBar(async (tabs, emit, navigate, root) => {
    const row = root.findAllByType("View").find(node => node.props.onLayout);
    await act(async () => row.props.onLayout({ nativeEvent: { layout: { width: 300 } } }));

    const layers = root
      .findAllByType("Animated.View")
      .filter(
        node => Array.isArray(node.props.style) && node.findAllByType("Ionicons").length === 1
      );
    expect(layers).toHaveLength(6);
    for (const layer of layers) {
      expect(Object.assign({}, ...layer.props.style)).toMatchObject({
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        justifyContent: "center",
        overflow: "hidden",
      });
    }
  }));

test("main_tabs_put_the_combined_list_first_and_registration_second_without_an_errands_route", async () => {
  const Tabs = props => React.createElement("Tabs", props, props.children);
  Tabs.Screen = "Screen";
  const MainTabs = createLoader({
    "expo-router": { Tabs },
    "react-native": { StyleSheet: { create: styles => styles } },
    "../../../src/components/SessionGate": ({ children }) => children,
    "../../../src/components/BottomMenuBar": () => null,
  })("app/features/(tabs)/_layout.js").default;
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(MainTabs));
    });
    const screens = tree.root.findAllByType("Screen").map(node => node.props);
    expect(screens.slice(0, 2).map(screen => screen.name)).toEqual(["lost-found", "register"]);
    expect(screens.map(screen => screen.name)).not.toContain("errands");
    expect(screens[0].options.tabBarAccessibilityLabel).toBe("심부름·분실물 찾기");
    expect(screens[1].options.tabBarAccessibilityLabel).toBe("심부름·분실물 등록");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("first_and_second_bottom_tabs_navigate_to_browse_and_registration_with_their_icons", () =>
  withBar(
    async (tabs, emit, navigate, root, { select }) => {
      expect(
        root
          .findAllByType("Ionicons")
          .slice(0, 2)
          .map(icon => icon.props.name)
      ).toEqual(["compass", "add-circle-outline"]);
      await act(async () => tabs[1].props.onPress());
      expect(navigate).toHaveBeenLastCalledWith("register-key");
      await select(1);
      await act(async () => root.findAllByType("Pressable")[0].props.onPress());
      expect(navigate).toHaveBeenLastCalledWith("browse-key");
    },
    {
      routes: [
        { key: "browse-key", name: "lost-found" },
        { key: "register-key", name: "register" },
        { key: "chat-key", name: "chat" },
        { key: "home-key", name: "home/Home" },
        { key: "mypage-key", name: "mypage" },
      ],
    }
  ));
