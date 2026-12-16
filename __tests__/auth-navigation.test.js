const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

test("the shared features navigator survives logout until the login route can mount", async () => {
  const state = { status: "authenticated", error: null };
  const mounted = jest.fn();
  const unmounted = jest.fn();
  function Stack({ children }) {
    React.useEffect(() => {
      mounted();
      return unmounted;
    }, []);
    return React.createElement("Stack", null, children);
  }
  const load = createLoader({
    "expo-router": {
      Stack,
      useSegments: () => ["features", "mypage", "myconfig"],
      Redirect: "Redirect",
    },
    "../providers/CurrentUserProvider": { useCurrentUser: () => state },
    "react-native": { ActivityIndicator: "ActivityIndicator" },
  });
  const Layout = load("app/features/_layout.js").default;
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(Layout));
    });
    for (const status of ["restoring", "anonymous", "authenticated"]) {
      state.status = status;
      await act(async () => tree.update(React.createElement(Layout)));
      expect(tree.root.findAllByType("Stack")).toHaveLength(1);
      expect(mounted).toHaveBeenCalledTimes(1);
      expect(unmounted).not.toHaveBeenCalled();
    }
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("errand and lost item detail and editor stay reachable through Expo Router tabs", () => {
  const Tabs = { Screen: "Screen" };
  const load = createLoader({
    "expo-router": { Tabs },
    "../../../src/components/BottomMenuBar": {},
    "../../../src/components/SessionGate": {},
  });
  const MainTabs = load("app/features/(tabs)/_layout.js").default;
  const screens = MainTabs().props.children;

  for (const name of ["errands-write", "errand-detail", "lost-found/write", "lost-found/detail"]) {
    const screen = screens.find(child => child.props.name === name);
    expect(screen).toBeDefined();
    expect(screen.props.options?.href).not.toBeNull();
    expect(screen.props.options?.hidden).not.toBe(true);
  }
});

const privateLayouts = ["app/features/(tabs)/_layout.js", "app/features/mypage/_layout.js"];

test("the previous errands URL opens the combined list on the errands board", () => {
  const load = createLoader({ "expo-router": { Redirect: "Redirect" } });
  const ErrandsRedirect = load("app/features/errands.js").default;
  expect(ErrandsRedirect().props.href).toEqual({
    pathname: "/features/(tabs)/lost-found",
    params: { board: "errand" },
  });
});

describe.each(privateLayouts)("private navigator %s", file => {
  test.each(["authenticated", "restoring", "anonymous", "background-after-logout"])(
    "protects its content while %s",
    async scenario => {
      function Navigator({ children, layout }) {
        return layout({
          state: { index: 0, routes: [{ key: "initial", name: "myconfig" }] },
          children: React.createElement("PrivateNavigator", null, children),
        });
      }
      Navigator.Screen = function Screen() {
        return null;
      };
      const state = {
        status: scenario === "background-after-logout" ? "anonymous" : scenario,
        error: null,
      };
      const segments =
        scenario === "background-after-logout"
          ? ["features", "auth", "Login"]
          : ["features", "mypage", "myconfig"];
      const load = createLoader({
        "expo-router": {
          Stack: Navigator,
          Tabs: Navigator,
          Redirect: "Redirect",
          useSegments: () => segments,
        },
        "../providers/CurrentUserProvider": { useCurrentUser: () => state },
        "../../../src/components/BottomMenuBar": { default: () => null, __esModule: true },
        "react-native": {
          View: "View",
          Text: "Text",
          Pressable: "Pressable",
          ActivityIndicator: "ActivityIndicator",
        },
      });
      const Layout = load(file).default;
      let tree;
      try {
        await act(async () => {
          tree = create(React.createElement(Layout));
        });
        expect(tree.root.findAllByType("PrivateNavigator")).toHaveLength(
          scenario === "authenticated" ? 1 : 0
        );
        if (state.status === "anonymous") {
          expect(tree.root.findByType("Redirect").props.href).toBe(
            load("src/routes/routes.js").ROUTES.LOGIN
          );
        }
        if (state.status === "restoring") {
          expect(tree.root.findByType("ActivityIndicator").props.accessibilityLabel).toBe(
            "로그인 확인 중"
          );
        }
      } finally {
        if (tree) await act(async () => tree.unmount());
      }
    }
  );
});

test.each([
  ["tab", "home/Home", "home/Home"],
  ["tab", "lost-found", "lost-found"],
  ["tab", "register", "register"],
  ["tab", "chat", "chat"],
  ["tab", "mypage", "mypage"],
  ["tab", "errand-detail", "home/Home"],
  ["tab", "lost-found/write", "home/Home"],
  ["stack", "myconfig", "myconfig"],
  ["stack", "mypost", "mypost"],
  ["stack", "admin", "myconfig"],
  ["stack", "report", "myconfig"],
])("switching account on %s/%s restores only the safe menu %s", async (type, name, target) => {
  const user = { status: "restoring" };
  const mounted = jest.fn();
  const unmounted = jest.fn();
  function Content() {
    React.useEffect(() => {
      mounted(user.identityRevision);
      return unmounted;
    }, []);
    return React.createElement("PrivateContent");
  }
  const load = createLoader({
    "expo-router": {
      useSegments: () => [
        "features",
        type === "tab" ? "(tabs)" : "mypage",
        state.routes[state.index].name,
      ],
    },
    "../providers/CurrentUserProvider": { useCurrentUser: () => user },
    "react-native": { ActivityIndicator: "ActivityIndicator", Text: "Text" },
  });
  const { renderSessionLayout } = load("src/components/SessionGate.js");
  const navigation = { reset: jest.fn() };
  const state = {
    index: 1,
    type,
    key: "nav",
    stale: false,
    routeNames: [...new Set(["mypost", name, target])],
    routeKeySeq: 2,
    history: [{ type: "route", key: "prior" }],
    routes: [
      { key: "prior", name: "mypost" },
      { key: "selected", name, params: { id: "private" } },
    ],
  };
  const render = () =>
    renderSessionLayout({ state, navigation, children: React.createElement(Content) });
  let tree;
  try {
    await act(async () => {
      tree = create(render());
    });
    expect(mounted).not.toHaveBeenCalled();
    Object.assign(user, {
      status: "authenticated",
      identityRevision: 0,
      profile: { grade: "ADMIN" },
    });
    await act(async () => tree.update(render()));
    expect(mounted).toHaveBeenCalledWith(0);
    await act(async () => tree.update(render()));
    expect(navigation.reset).not.toHaveBeenCalled();
    Object.assign(user, { status: "restoring", identityRevision: undefined, profile: null });
    await act(async () => tree.update(render()));
    expect(unmounted).toHaveBeenCalledTimes(1);
    Object.assign(user, {
      status: "authenticated",
      identityRevision: 1,
      profile: { grade: "BRONZE" },
    });
    await act(async () => tree.update(render()));
    expect(mounted).toHaveBeenCalledTimes(1);
    expect(navigation.reset).toHaveBeenCalledTimes(1);
    expect(navigation.reset).toHaveBeenCalledWith({
      ...state,
      history: undefined,
      index: 0,
      routes: [{ name: target }],
    });
    state.index = 0;
    state.routes = [{ key: "new", name: target }];
    await act(async () => tree.update(render()));
    expect(mounted.mock.calls).toEqual([[0], [1]]);
    expect(navigation.reset).toHaveBeenCalledTimes(1);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
