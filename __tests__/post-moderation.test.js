const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("moderation checks reasons, refreshes after hiding and restores the recorded action", async () => {
  const notice = {
    id: "17",
    postId: "10",
    rule: "개인정보 공개 금지",
    reason: "개인정보 노출 확인",
    createdAt: "2026-12-11T01:00:00Z",
    restoredAt: null,
  };
  let hidden = false;
  const hide = jest.fn(async () => {
    hidden = true;
  });
  const restore = jest.fn(async () => {
    hidden = false;
    notice.restoredAt = "2026-12-11T02:00:00Z";
  });
  const scope = async () => ({ token: "관리자", signal: new AbortController().signal });
  const load = createLoader({
    "react-native": { Text: "Text", View: "View", ActivityIndicator: "ActivityIndicator" },
    "expo-router": {
      useFocusEffect: callback => React.useEffect(callback, [callback]),
      useRouter: () => ({}),
    },
    "../mypage/OperationsUI": { OperationField: "Field", operationStyles: {} },
    "../mypage/OperationPagination": { __esModule: true, default: "Pagination" },
    "../PrimaryButton": { PrimaryButton: "Button" },
    "./CommunityPhoto": { __esModule: true, default: "Photo" },
    "../../hooks/useAccountScope": { __esModule: true, default: () => scope },
    "../../services/requestId": { createRequestId: () => "stable-request" },
    "../../services/api/community/moderationApi": {
      listModeration: async () => ({
        content: hidden || notice.restoredAt ? [{ notice, hiddenBy: "2", canRestore: hidden }] : [],
      }),
      inspectModeratedPost: async () => ({
        title: "대상 글",
        content: "본문",
        photoIds: ["5"],
        hidden,
      }),
      hidePost: hide,
      restorePost: restore,
    },
  });
  const { ModerationHistory } = load("src/components/community/PostModeration.js");
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(ModerationHistory, { admin: true, postId: "10" }));
    });
    const button = title => tree.root.findByProps({ title });
    const field = (label, value) =>
      act(async () => tree.root.findByProps({ label }).props.onChangeText(value));
    const press = title => act(async () => button(title).props.onPress());
    expect(button("게시글 숨김 확인").props.disabled).toBe(true);
    await field("적용한 약관 기준", notice.rule);
    await field("작성자에게 보일 숨김 사유", notice.reason);
    await press("게시글 숨김 확인");
    expect(hide).toHaveBeenCalledWith(
      "10",
      {
        requestId: "stable-request",
        rule: notice.rule,
        reason: notice.reason,
      },
      "관리자",
      expect.anything()
    );
    await press("복구 검토");
    expect(button("게시글 복구 확인").props.disabled).toBe(true);
    await field("복구 사유", "오인 확인");
    await press("게시글 복구 확인");
    expect(restore).toHaveBeenCalledWith("10", "17", "오인 확인", "관리자", expect.anything());
    expect(tree.root.findAllByProps({ title: "복구 검토" })).toHaveLength(0);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
