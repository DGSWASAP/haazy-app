const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("inquiry failures keep the draft and UUID, duplicate taps create one receipt, and answers are shown", async () => {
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
      useCurrentUser: () => ({ identityRevision: 1 }),
    },
    "../providers/CurrentUserProvider": { useCurrentUser: () => ({ identityRevision: 1 }) },
    "../services/session": {
      getSession: async () => ({ accessToken: "token", identityRevision: 1 }),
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
  const press = title => tree.root.findByProps({ title }).props.onPress();
  try {
    await act(async () => {
      tree = create(React.createElement(load("app/features/mypage/inquiries.js").default));
    });
    await act(async () =>
      tree.root.findByProps({ accessibilityLabel: "문의 7 상세" }).props.onPress()
    );
    expect(JSON.stringify(tree.toJSON())).toContain("확인했습니다");
    await act(async () => press("문의 목록"));
    expect(tree.root.findByProps({ accessibilityLabel: "문의 7 상세" })).toBeDefined();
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
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
