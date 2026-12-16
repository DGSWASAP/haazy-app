const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

describe("MyPage Navigation and Subscreens", () => {
  const root = path.resolve(__dirname, "..");
  const helperLoad = createLoader();
  const { ROUTES } = helperLoad("src/routes/routes.js");

  test("ROUTES includes correct targets for all mypage subscreens", () => {
    expect(ROUTES.MY_PAGE).toBe("/features/(tabs)/mypage");
    expect(ROUTES.MYCONFIG).toBe("/features/mypage/myconfig");
    expect(ROUTES.MYPOINT).toBe("/features/mypage/mypoint");
    expect(ROUTES.MYERRAND).toBe("/features/mypage/myerrand");
    expect(ROUTES.MYPOST).toBe("/features/mypage/mypost");
    expect(ROUTES.PROFILE_EDIT).toBe("/features/mypage/profile-edit");
    expect(ROUTES.ADMIN).toBe("/features/mypage/admin");
  });

  test("mypage tab screen exists in (tabs) and subpages exist outside tabs in app/features/mypage/", () => {
    const files = [
      "app/features/(tabs)/mypage.js",
      "app/features/mypage/myconfig.js",
      "app/features/mypage/mypoint.js",
      "app/features/mypage/myerrand.js",
      "app/features/mypage/mypost.js",
      "app/features/mypage/profile-edit.js",
      "app/features/mypage/admin.js",
    ];

    for (const file of files) {
      expect(fs.existsSync(path.join(root, file))).toBe(true);
    }

    // Subpages must not be inside (tabs)
    expect(fs.existsSync(path.join(root, "app/features/(tabs)/mypage"))).toBe(false);
  });

  test("MyPage invokes expected navigation callbacks for menus and stats", async () => {
    const calls = [];
    const back = jest.fn();
    const navigate = jest.fn();
    const canGoBack = jest.fn(() => true);
    const load = createLoader({
      "@/providers/CurrentUserProvider": {
        useCurrentUser: () => ({
          profile: { id: 1, nickname: "별명", tier: "미등급" },
          stats: { points: null, errandsCount: null, postsCount: null },
          refreshProfile: async () => {},
        }),
      },
      "react-native": {
        Text: "Text",
        View: "View",
        Image: "Image",
        ScrollView: "ScrollView",
        RefreshControl: "RefreshControl",
        Pressable: props => React.createElement("Pressable", props, props.children),
        StyleSheet: { create: value => value },
        Platform: { select: values => values.web, OS: "web" },
      },
      "expo-router": {
        useFocusEffect: callback => React.useEffect(callback, [callback]),
        useRouter: () => ({
          push: route => calls.push(route),
          back,
          navigate,
          canGoBack,
        }),
        useFocusEffect: fn => {
          React.useEffect(fn, []);
        },
      },
      "react-native-safe-area-context": {
        SafeAreaView: props => React.createElement("SafeAreaView", props, props.children),
      },
      "@expo/vector-icons": {
        Ionicons: "Ionicons",
        MaterialCommunityIcons: "MaterialCommunityIcons",
      },
    });

    const MyPage = load("app/features/(tabs)/mypage.js").default;

    let tree;
    await act(async () => {
      tree = create(React.createElement(MyPage));
    });

    const backButton = tree.root.findByProps({ accessibilityLabel: "뒤로 가기" });
    await act(async () => backButton.props.onPress());
    expect(back).toHaveBeenCalledTimes(1);
    canGoBack.mockReturnValue(false);
    await act(async () => backButton.props.onPress());
    expect(navigate).toHaveBeenCalledWith(ROUTES.HOME);

    const pressables = tree.root.findAllByType("Pressable");
    expect(pressables.length).toBeGreaterThan(0);

    // Call handlers directly through props or mock
    const onPosts = jest.fn();
    const onApps = jest.fn();
    const onPoints = jest.fn();
    const onConfig = jest.fn();

    await act(async () => {
      tree.update(
        React.createElement(MyPage, {
          onPressMyPosts: onPosts,
          onPressMyApplications: onApps,
          onPressPoints: onPoints,
          onPressSettings: onConfig,
        })
      );
    });

    // MenuCards and Stats row render Pressables with accessibility labels
    const myPostBtn = tree.root.find(node => node.props.accessibilityLabel?.includes("내 게시글"));
    expect(myPostBtn).toBeDefined();
    myPostBtn.props.onPress();
    expect(onPosts).toHaveBeenCalledTimes(1);

    const myAppBtn = tree.root.find(
      node =>
        node.props.accessibilityLabel?.includes("내 심부름 내역") ||
        node.props.accessibilityLabel?.includes("내 지원내역")
    );
    expect(myAppBtn).toBeDefined();
    myAppBtn.props.onPress();
    expect(onApps).toHaveBeenCalledTimes(1);

    const pointsBtn = tree.root.find(node =>
      node.props.accessibilityLabel?.includes("포인트 내역")
    );
    expect(pointsBtn).toBeDefined();
    pointsBtn.props.onPress();
    expect(onPoints).toHaveBeenCalledTimes(1);

    const configBtn = tree.root.find(node => node.props.accessibilityLabel?.includes("앱 설정"));
    expect(configBtn).toBeDefined();
    configBtn.props.onPress();
    expect(onConfig).toHaveBeenCalledTimes(1);

    await act(async () => tree.unmount());
  });

  test("profile refresh joins a pending focus request and keeps newer updates busy", async () => {
    let focus;
    const requests = [];
    const refreshProfile = jest.fn(() => new Promise(resolve => requests.push(resolve)));
    const load = createLoader({
      "@/providers/CurrentUserProvider": {
        useCurrentUser: () => ({
          status: "authenticated",
          profile: { id: 1, nickname: "이전 이름" },
          stats: { points: 0, errandsCount: 2, postsCount: 0 },
          error: new Error("offline"),
          refreshProfile,
        }),
      },
      "react-native": {
        Text: "Text",
        View: "View",
        Image: "Image",
        Pressable: "Pressable",
        ScrollView: "ScrollView",
        RefreshControl: "RefreshControl",
        ActivityIndicator: "ActivityIndicator",
        StyleSheet: { create: value => value },
      },
      "expo-router": {
        useFocusEffect: callback => {
          focus = callback;
          React.useEffect(callback, [callback]);
        },
        useRouter: () => ({}),
      },
      "@expo/vector-icons": {
        Ionicons: "Ionicons",
        MaterialCommunityIcons: "MaterialCommunityIcons",
      },
    });
    const MyPage = load("app/features/(tabs)/mypage.js").default;
    let tree;
    try {
      await act(async () => {
        tree = create(React.createElement(MyPage));
      });
      const button = label => tree.root.findByProps({ accessibilityLabel: label }).props;
      const header = () => button("내 정보 새로고침");
      const retry = () => button("내 정보 다시 불러오기");
      const pull = () => tree.root.findByType("ScrollView").props.refreshControl.props;
      expect(requests).toHaveLength(1);
      await act(async () => {
        header().onPress();
        retry().onPress();
        pull().onRefresh();
      });
      expect(requests).toHaveLength(1);
      expect(header()["aria-busy"]).toBe(true);
      expect(header().disabled).toBe(true);
      expect(retry().disabled).toBe(true);
      expect(pull().refreshing).toBe(true);
      expect(button("포인트 0점").disabled).toBeFalsy();
      await act(async () => requests[0]());
      expect(pull().refreshing).toBe(false);
      expect(header().disabled).toBe(false);

      await act(async () => {
        retry().onPress();
        header().onPress();
      });
      expect(requests).toHaveLength(2);
      expect(header().disabled).toBe(true);
      expect(pull().refreshing).toBe(false);
      await act(async () => focus());
      expect(requests).toHaveLength(3);
      await act(async () => requests[1]());
      expect(header().disabled).toBe(true);
      await act(async () => requests[2]());
      expect(header().disabled).toBe(false);

      await act(async () => pull().onRefresh());
      expect(requests).toHaveLength(4);
      await act(async () => requests[3]());
      expect(pull().refreshing).toBe(false);
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test("MyPage renders shared nickname and unavailable statistics without fake defaults", async () => {
    const load = createLoader({
      "@/providers/CurrentUserProvider": {
        useCurrentUser: () => ({
          profile: { id: 1, nickname: "서버별명", tier: "미등급" },
          stats: { points: null, errandsCount: null, postsCount: null },
          refreshProfile: async () => {},
        }),
      },
      "react-native": {
        Text: "Text",
        View: "View",
        Image: "Image",
        ScrollView: "ScrollView",
        RefreshControl: "RefreshControl",
        Pressable: "Pressable",
        StyleSheet: { create: value => value },
        Platform: { select: values => values.web, OS: "web" },
      },
      "expo-router": {
        useFocusEffect: callback => React.useEffect(callback, [callback]),
        useRouter: () => ({ navigate: () => {} }),
      },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "@expo/vector-icons": {
        Ionicons: "Ionicons",
        MaterialCommunityIcons: "MaterialCommunityIcons",
      },
    });
    const MyPage = load("app/features/(tabs)/mypage.js").default;
    let tree;
    try {
      await act(async () => {
        tree = create(React.createElement(MyPage));
      });
      const text = tree.root.findAllByType("Text").map(node => node.props.children);
      expect(text).toContain("서버별명");
      expect(text.filter(value => value === "—")).toHaveLength(3);
      expect(text).not.toContain("3,500");
      expect(text).not.toContain("박찬우");
    } finally {
      if (tree) await act(async () => tree.unmount());
    }
  });
});
