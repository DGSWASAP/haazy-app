const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

test.each(["confirmed", "offline", "new-login", "storage-error"])(
  "settings logout reflects actual local and remote outcome (%s)",
  async outcome => {
    const alerts = jest.fn(),
      replace = jest.fn(),
      clearCache = jest.fn();
    const logout = jest.fn(async () => {
      if (outcome === "storage-error") throw new Error("storage failed");
      return { localCleared: outcome !== "new-login", remoteConfirmed: outcome === "confirmed" };
    });
    const load = createLoader({
      "react-native": {
        ...Object.fromEntries(
          [
            "View",
            "Text",
            "Image",
            "Modal",
            "Pressable",
            "ScrollView",
            "TextInput",
            "Switch",
            "ActivityIndicator",
          ].map(type => [type, type])
        ),
        StyleSheet: { create: styles => styles },
        Platform: { OS: "ios", select: values => values.ios || values.default },
        Alert: { alert: alerts },
      },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "@expo/vector-icons": {
        Ionicons: "Ionicons",
        MaterialCommunityIcons: "MaterialCommunityIcons",
      },
      "expo-constants": { expoConfig: { version: "1.0.0" } },
      "expo-router": {
        useRouter: () => ({ replace }),
        useFocusEffect: callback => React.useEffect(callback, [callback]),
      },
      "@services/api/auth/auth": { logoutCurrentSession: logout },
      "@/providers/CurrentUserProvider": {
        useCurrentUser: () => ({
          profile: { id: 1, nickname: "공유별명", email: "student@school.example" },
        }),
      },
      "@services/api/mypageApi": {
        getMyProfile: async () => ({ nickname: "별명" }),
        logoutUser: jest.fn(),
      },
      "@services/session": {
        getAccessToken: async () => "token",
        getSession: async () => (outcome === "new-login" ? { accessToken: "new" } : null),
        clearSession: jest.fn(),
      },
      "@services/userStatsCache": { clearCachedUserStats: clearCache },
    });
    const MyConfig = load("app/features/mypage/myconfig.js").default;
    let tree;
    try {
      await act(async () => {
        tree = create(React.createElement(MyConfig));
      });
      expect(tree.root.findAllByType("Text").map(node => node.props.children)).toContain(
        "공유별명"
      );
      expect(
        tree.root.findAll(node => node.props.accessibilityLabel?.includes("회원 관리 (Admin)"))
      ).toHaveLength(0);
      await act(async () => {
        tree.root.findByProps({ accessibilityLabel: "로그아웃" }).props.onPress();
        await alerts.mock.calls
          .at(-1)[2]
          .find(button => button.text === "로그아웃")
          .onPress();
      });
      expect(logout).toHaveBeenCalledTimes(1);
      if (["confirmed", "offline"].includes(outcome)) {
        expect(replace).toHaveBeenCalledWith(load("src/routes/routes.js").ROUTES.LOGIN);
        expect(clearCache).not.toHaveBeenCalled();
      } else {
        expect(replace).not.toHaveBeenCalled();
        expect(clearCache).not.toHaveBeenCalled();
      }
      if (outcome === "offline")
        expect(alerts.mock.calls.some(([, message]) => message?.includes("서버"))).toBe(true);
      if (outcome === "storage-error") expect(alerts.mock.calls.at(-1)[0]).toBe("로그아웃 실패");
    } finally {
      if (tree) await act(async () => tree.unmount());
    }
  }
);
