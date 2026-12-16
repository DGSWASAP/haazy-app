const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("point_history_error_is_visible_and_charge_preview_never_changes_server_balance", async () => {
  const alerts = jest.fn();
  const refreshProfile = jest.fn(async () => {});
  const readPreviewPoints = jest.fn(async () => 0);
  let current;
  const load = createLoader({
    "react-native": {
      ...Object.fromEntries(
        [
          "View",
          "Text",
          "TextInput",
          "Pressable",
          "Modal",
          "ActivityIndicator",
          "KeyboardAvoidingView",
        ].map(type => [type, type])
      ),
      StyleSheet: { create: value => value },
      Platform: { OS: "ios" },
      Alert: { alert: alerts },
      FlatList: props => React.createElement("FlatList", props, props.ListHeaderComponent),
    },
    "expo-router": {
      useRouter: () => ({ back: () => {}, canGoBack: () => true }),
      useFocusEffect: callback => React.useEffect(callback, [callback]),
    },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "@expo/vector-icons": {
      Ionicons: "Ionicons",
      MaterialCommunityIcons: "MaterialCommunityIcons",
    },
    "@services/adminPointChargeRecord": { withAdminPointChargeRecord: jest.fn() },
    "@services/api/admin/adminApi": {},
    "@/hooks/useAccountScope": { default: () => jest.fn(), __esModule: true },
    "@/providers/CurrentUserProvider": {
      useCurrentUser: () => {
        const [delta, setDelta] = React.useState(0);
        current = {
          profile: { id: 1 },
          stats: { points: null },
          refreshProfile,
          readPreviewPoints,
          previewPointsDelta: delta,
          updatePreviewPoints: async value => setDelta(value),
        };
        return current;
      },
    },
    "@services/api/mypageApi": {
      getMyPointSummary: async () => {
        throw new Error("offline");
      },
      listMyPointTransactions: async () => {
        throw new Error("offline");
      },
    },
  });
  const MyPoint = load("app/features/mypage/mypoint.js").default;
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(MyPoint));
    });
    expect(
      tree.root.findAllByType("Text").some(node => node.props.accessibilityRole === "alert")
    ).toBe(true);
    expect(
      tree.root.findAllByType("Text").some(node => [node.props.children].flat().includes("—"))
    ).toBe(true);
    await act(async () =>
      tree.root.findByProps({ accessibilityLabel: "포인트 충전하기" }).props.onPress()
    );
    expect(tree.root.findAllByProps({ accessibilityLabel: "충전 대상 이메일 검색" })).toHaveLength(
      0
    );
    await act(async () => tree.root.findByType("TextInput").props.onChangeText("500"));
    await act(async () =>
      tree.root.findByProps({ accessibilityLabel: "포인트 금액 확인" }).props.onPress()
    );
    expect(current.stats.points).toBeNull();
    expect(current.previewPointsDelta).toBe(500);
    await act(async () =>
      tree.root.findByProps({ accessibilityLabel: "포인트 출금하기" }).props.onPress()
    );
    expect(alerts.mock.calls.at(-1)[0]).toBe("준비 중");
    expect(current.previewPointsDelta).toBe(500);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
