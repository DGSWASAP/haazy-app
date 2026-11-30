const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

async function withBar(check, prevented = false) {
  const load = createLoader({
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "react-native": {
      View: "View",
      Image: "Image",
      Pressable: "Pressable",
      Platform: { OS: "ios" },
      StyleSheet: { create: value => value, flatten: value => value },
      Keyboard: { addListener: () => ({ remove() {} }) },
    },
  });
  const Component = load("src/components/BottomMenuBar.js").default;
  const emitter = { emit: jest.fn(() => ({ defaultPrevented: prevented })) };
  const navigateToTab = jest.fn();
  const routes = [
    { key: "home-key", name: "home/Home" },
    { key: "chat-key", name: "chat" },
  ];
  let tree;
  try {
    await act(async () => {
      tree = create(
        React.createElement(Component, {
          state: { index: 0, routes },
          descriptors: Object.fromEntries(routes.map(route => [route.key, { options: {} }])),
          emitter,
          navigateToTab,
        })
      );
    });
    await check(tree.root.findAllByType("Pressable"), emitter.emit, navigateToTab, tree.root);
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
  withBar(async (tabs, emit, navigate) => {
    await act(async () => tabs[1].props.onPress());
    expect(emit).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  }, true));

test("tab_long_press_uses_sdk58_emitter", () =>
  withBar(async (tabs, emit, navigate) => {
    await act(async () => tabs[1].props.onLongPress());
    expect(emit).toHaveBeenCalledWith({ type: "tabLongPress", target: "chat-key" });
    expect(navigate).not.toHaveBeenCalled();
  }));

test("home_tab_bar_floats_over_content_without_an_opaque_container", () =>
  withBar((tabs, emit, navigate, root) => {
    const container = root.findAllByType("View")[0];
    const style = Object.assign({}, ...[container.props.style].flat().filter(Boolean));
    expect(style.backgroundColor).toBe("transparent");
    expect(style.position).toBe("absolute");
    expect(style.bottom).toBe(0);
    expect(container.props.pointerEvents).toBe("box-none");
  }));
