const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test.each(["chat", "errands"])("tabs_keep_reference_order_and_navigation_on_%s", async selected => {
  const routes = ["errands", "chat", "lost-found", "home/Home", "mypage", "errands-write"].map(
    name => ({ name, key: name })
  );
  const titles = {
    errands: "대신해요",
    chat: "채팅",
    "lost-found": "분실물",
    "home/Home": "커뮤니티",
    mypage: "마이페이지",
  };
  const descriptors = Object.fromEntries(
    routes.map(({ key }) => [
      key,
      { options: { title: titles[key], ...(key === "errands-write" ? { href: null } : {}) } },
    ])
  );
  const navigate = jest.fn();
  const emit = jest.fn(() => ({ defaultPrevented: false }));
  const load = createLoader({
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "./LiquidGlass": { default: "LiquidGlass", __esModule: true },
  });
  let tree;
  try {
    await act(async () => {
      tree = create(
        React.createElement(load("src/components/BottomMenuBar.js").default, {
          state: { routes, index: routes.findIndex(route => route.name === selected) },
          descriptors,
          navigation: { navigate, emit },
        })
      );
    });
    const tabs = tree.root.findAllByType("Pressable");
    expect(tabs.map(tab => tab.props.accessibilityLabel)).toEqual([
      "분실물",
      "대신해요",
      "채팅",
      "커뮤니티",
      "마이페이지",
    ]);
    expect(tabs.filter(tab => tab.props.accessibilityState.selected)).toHaveLength(1);
    await act(async () => tabs[2].props.onPress());
    if (selected === "chat") expect(navigate).not.toHaveBeenCalled();
    else expect(navigate).toHaveBeenCalledWith("chat", undefined);
    emit.mockReturnValueOnce({ defaultPrevented: true });
    await act(async () => tabs[0].props.onPress());
    expect(navigate).not.toHaveBeenCalledWith("lost-found", undefined);
    expect(tree.root.findAllByType("LiquidGlass")).toHaveLength(selected === "chat" ? 1 : 0);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
