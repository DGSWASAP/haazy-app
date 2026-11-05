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
    const load = createLoader({
      "react-native": {
        Text: "Text",
        View: "View",
        Image: "Image",
        ScrollView: "ScrollView",
        Pressable: props => React.createElement("Pressable", props, props.children),
        StyleSheet: { create: value => value },
        Platform: { select: values => values.web, OS: "web" },
      },
      "expo-router": {
        useRouter: () => ({
          navigate: route => calls.push(route),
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

  test("MyPage renders cached stats and refreshes the nickname and stats from the API", async () => {
    let resolveProfile;
    const profile = new Promise(resolve => {
      resolveProfile = resolve;
    });
    const load = createLoader({
      "react-native": {
        Text: "Text",
        View: "View",
        Image: "Image",
        ScrollView: "ScrollView",
        Pressable: props => React.createElement("Pressable", props, props.children),
        StyleSheet: { create: value => value },
        Platform: { select: values => values.web, OS: "web" },
      },
      "expo-router": {
        useRouter: () => ({ navigate: () => {} }),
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
      "@services/session": {
        getAccessToken: async () => "test-token",
      },
      "@services/userStatsCache": {
        getCachedUserStats: async () => ({
          name: "캐시유저",
          nickname: "캐시별명",
          points: 12500,
          errandsCount: 8,
          postsCount: 4,
        }),
        setCachedUserStats: async () => {},
      },
      "@services/api/mypageApi": {
        getMyProfile: () => profile,
      },
    });

    const MyPage = load("app/features/(tabs)/mypage.js").default;
    let tree;
    await act(async () => {
      tree = create(React.createElement(MyPage));
    });

    const cachedText = tree.root.findAllByType("Text").map(t => t.props.children);
    expect(cachedText).toContain("캐시별명");
    expect(cachedText).toContain("12,500");
    expect(cachedText).toContain(8);
    expect(cachedText).toContain(4);

    await act(async () => {
      resolveProfile({
        name: "실서버유저",
        nickname: "최신별명",
        tier: "골드",
        points: 15000,
        errandsCount: 9,
        postsCount: 5,
      });
    });

    const textNodes = tree.root.findAllByType("Text").map(t => t.props.children);
    expect(textNodes).toContain("15,000"); // formatted points
    expect(textNodes).toContain(9); // errandsCount
    expect(textNodes).toContain(5); // postsCount
    expect(textNodes).toContain("최신별명");
    expect(textNodes).not.toContain("실서버유저");
    await act(async () => tree.unmount());
  });
});
