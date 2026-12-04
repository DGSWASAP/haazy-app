const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("inquiry retries preserve drafts and UUIDs, answers are shown, and replacing the account clears private drafts", async () => {
  let identityRevision = 1;
  const receipt = {
    id: 7,
    title: "질문",
    content: "문의 내용",
    status: "ANSWERED",
    answer: "확인했습니다",
  };
  const submit = jest.fn().mockRejectedValueOnce(new Error("연결 실패")).mockResolvedValue(receipt);
  const load = createLoader({
    "react-native": {
      View: "View",
      Text: "Text",
      Pressable: "Pressable",
      ActivityIndicator: "ActivityIndicator",
    },
    "expo-router": { useFocusEffect: cb => React.useEffect(cb, [cb]) },
    "../../../src/components/PrimaryButton": { PrimaryButton: "Button" },
    "../../../src/components/mypage/OperationsUI": {
      OperationsPage: "Page",
      OperationField: "Field",
      operationStyles: {},
    },
    "../../../src/providers/CurrentUserProvider": {
      useCurrentUser: () => ({ identityRevision }),
    },
    "../providers/CurrentUserProvider": { useCurrentUser: () => ({ identityRevision }) },
    "../services/session": {
      getSession: async () => ({ accessToken: `token-${identityRevision}`, identityRevision }),
    },
    "../../../src/services/requestId": { createRequestId: () => "same-uuid" },
    "../../../src/services/api/settings/memberApi": {
      listMyInquiries: async () => ({ content: [receipt], totalPages: 1 }),
      getMyInquiry: async () => receipt,
      createInquiry: submit,
      INQUIRY_LABELS: { ANSWERED: "답변 완료" },
    },
  });
  let tree;
  const Screen = load("app/features/mypage/inquiries.js").default;
  const press = title => tree.root.findByProps({ title }).props.onPress();
  try {
    await act(async () => {
      tree = create(React.createElement(Screen));
    });
    await act(async () => tree.root.findByProps({ testID: "inquiry-7" }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("확인했습니다");
    await act(async () => press("문의 목록"));
    expect(tree.root.findByProps({ testID: "inquiry-7" })).toBeDefined();
    await act(async () => press("새 문의 작성"));
    await act(async () => {
      tree.root.findByProps({ label: "문의 제목" }).props.onChangeText("질문");
      tree.root.findByProps({ label: "문의 내용" }).props.onChangeText("문의 내용");
    });
    await act(async () => {
      press("문의 접수");
      press("문의 접수");
    });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(tree.root.findByProps({ label: "문의 내용" }).props.value).toBe("문의 내용");
    expect(JSON.stringify(tree.toJSON())).toContain("연결 실패");
    await act(async () => press("문의 접수"));
    expect(submit.mock.calls[1][0].requestId).toBe(submit.mock.calls[0][0].requestId);
    expect(JSON.stringify(tree.toJSON())).toContain("확인했습니다");
    expect(tree.root.findAllByType("Field")).toHaveLength(0);
    await act(async () => press("문의 목록"));
    await act(async () => press("새 문의 작성"));
    await act(async () => {
      tree.root.findByProps({ label: "문의 제목" }).props.onChangeText("이전 계정의 비공개 제목");
      tree.root.findByProps({ label: "문의 내용" }).props.onChangeText("이전 계정의 비공개 내용");
    });
    identityRevision = 2;
    await act(async () => tree.update(React.createElement(Screen)));
    expect(tree.root.findAllByType("Field")).toHaveLength(0);
    expect(JSON.stringify(tree.toJSON())).not.toContain("이전 계정의 비공개");
    await act(async () => press("새 문의 작성"));
    expect(tree.root.findByProps({ label: "문의 제목" }).props.value).toBe("");
    expect(tree.root.findByProps({ label: "문의 내용" }).props.value).toBe("");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
