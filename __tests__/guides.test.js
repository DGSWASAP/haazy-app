const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("guides show missing configuration honestly, retry, and open only returned URLs", async () => {
  const openURL = jest.fn().mockRejectedValueOnce(new Error("cannot open"));
  const read = jest
    .fn()
    .mockResolvedValueOnce({ privacy: { status: "UNCONFIGURED", url: null } })
    .mockResolvedValue({ privacy: { status: "CONFIGURED", url: "https://example.com/privacy" } });
  const load = createLoader({
    "react-native": {
      View: "View",
      ScrollView: "ScrollView",
      Text: "Text",
      ActivityIndicator: "ActivityIndicator",
      StyleSheet: { create: v => v },
      Linking: { openURL },
    },
    "expo-router": {
      useLocalSearchParams: () => ({ kind: "privacy" }),
      useFocusEffect: cb => React.useEffect(cb, [cb]),
    },
    "../../src/components/SessionGate": { default: "SessionGate", __esModule: true },
    "../../src/components/mypage/SubPageHeader": { default: "Header", __esModule: true },
    "../../src/components/PrimaryButton": { PrimaryButton: "Button" },
    "../../src/services/api/settings/guidesApi": { getPublicGuides: read },
  });
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(load("app/features/guides.js").default));
    });
    expect(JSON.stringify(tree.toJSON())).toContain("등록되지 않았습니다");
    expect(openURL).not.toHaveBeenCalled();
    await act(async () => tree.root.findByProps({ title: "다시 조회" }).props.onPress());
    await act(async () =>
      tree.root.findByProps({ title: "개인정보 처리방침 열기" }).props.onPress()
    );
    expect(openURL).toHaveBeenCalledWith("https://example.com/privacy");
    expect(JSON.stringify(tree.toJSON())).toContain("열지 못했습니다");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
