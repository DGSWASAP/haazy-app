const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function setup(grade = "ADMIN", permitted = true, request) {
  const provider = {
    useIdentityRevision: () => 1,
    useCurrentUser: () => ({
      status: "authenticated",
      profile: { id: 1, grade },
      identityRevision: 1,
    }),
  };
  const workflow = {
    errandId: "15",
    workflowStatus: "UNDER_REVIEW",
    rewardPoints: 100,
    fundingStatus: "RESERVED",
    permissions: { canResolveReview: permitted },
    currentAction: { id: 7, reason: "이견" },
  };
  const read = jest.fn().mockResolvedValue(workflow);
  const submit = jest
    .fn()
    .mockRejectedValueOnce(Object.assign(new Error("conflict"), { status: 409 }))
    .mockResolvedValue({ ...workflow, workflowStatus: "COMPLETED", fundingStatus: "SETTLED" });
  const queue = jest.fn().mockResolvedValue({
    content: [
      {
        actionId: "7",
        errandId: "15",
        title: "심부름",
        kind: "COMPLETION",
        cause: "DISAGREEMENT",
      },
    ],
    hasNext: false,
  });
  const load = createLoader({
    "react-native": {
      Platform: { OS: "web" },
      View: "View",
      Text: "Text",
      Pressable: "Pressable",
      ActivityIndicator: "ActivityIndicator",
      StyleSheet: { create: value => value },
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "expo-router": { useFocusEffect: cb => React.useEffect(cb, [cb]) },
    "../../../src/components/PrimaryButton": { PrimaryButton: "Button" },
    "../../../src/components/mypage/OperationsUI": {
      OperationsPage: "Page",
      OperationField: "Field",
      operationStyles: {},
    },
    "../../../src/providers/CurrentUserProvider": provider,
    "../providers/CurrentUserProvider": provider,
    "../services/session": {
      getSession: async () => ({ accessToken: "admin", identityRevision: 1 }),
    },
    ...(request
      ? { "../api": { request } }
      : {
          "../../../src/services/api/admin/reviewsApi": {
            listErrandReviews: queue,
            resolveErrandReview: submit,
          },
        }),
    "../../../src/services/api/errand/errandApi": {
      getErrandWorkflow: read,
      listErrandActionOpinions: async () => ({
        content: [{ id: "1", content: "당사자 의견" }],
        totalPages: 1,
      }),
    },
  });
  return {
    Component: load("app/features/mypage/admin-reviews.js").default,
    queue,
    submit,
    read,
    workflow,
  };
}

test("the refund choice returns held points to the requester through the real review adapter", async () => {
  let held = 100,
    requester = 20,
    performer = 30;
  const h = setup("ADMIN", true, async (path, token, options) => {
    expect(token).toBe("admin");
    if (path === "/auth/admin/errand-reviews")
      return {
        content: [
          {
            actionId: 7,
            errandId: 15,
            title: "환급 검토",
            kind: "CANCELLATION",
            cause: "DISAGREEMENT",
          },
        ],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
        hasNext: false,
      };
    expect(path).toBe("/auth/admin/errand-reviews/7/resolve");
    expect(options.method).toBe("POST");
    if (options.body.decision === "CANCEL") requester += held;
    else performer += held;
    held = 0;
    return {
      ...h.workflow,
      workflowStatus: options.body.decision === "CANCEL" ? "CANCELLED" : "COMPLETED",
      fundingStatus: "RELEASED",
    };
  });
  let tree;
  const press = title => act(async () => tree.root.findByProps({ title }).props.onPress());
  try {
    await act(async () => {
      tree = create(React.createElement(h.Component));
    });
    await act(async () => tree.root.findByProps({ testID: "review-7" }).props.onPress());
    await press("취소 및 포인트 반환 선택");
    await act(async () => tree.root.findByType("Field").props.onChangeText("취소 증빙 확인"));
    await press("판정 내용 확인");
    expect(JSON.stringify(tree.toJSON())).toContain("요청자에게 보관 포인트 전액 반환");
    expect(JSON.stringify(tree.toJSON())).toContain("100 P");
    expect(held).toBe(100);
    await press("최종 판정 확정");
    expect({ held, requester, performer }).toEqual({ held: 0, requester: 120, performer: 30 });
    expect(JSON.stringify(tree.toJSON())).toContain("취소 확정");
    expect(tree.root.findAllByProps({ title: "최종 판정 확정" })).toHaveLength(0);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("non-admin users never load the review queue", async () => {
  const h = setup("BRONZE");
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(h.Component));
    });
    expect(h.queue).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain("관리자 권한");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("review settlement requires workflow permission, a reason and final confirmation; conflict forces re-read", async () => {
  const h = setup();
  let tree;
  const press = title => tree.root.findByProps({ title }).props.onPress();
  try {
    await act(async () => {
      tree = create(React.createElement(h.Component));
    });
    await act(async () => tree.root.findByProps({ testID: "review-7" }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("당사자 의견");
    expect(tree.root.findAllByProps({ title: "최신 사건 내용 조회" })).toHaveLength(0);
    await act(async () => press("완료 및 포인트 지급 선택"));
    await act(async () => tree.root.findByType("Field").props.onChangeText("증빙 확인"));
    await act(async () => press("판정 내용 확인"));
    expect(h.submit).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain("100 P");
    await act(async () => {
      press("최종 판정 확정");
      press("최종 판정 확정");
    });
    expect(h.submit).toHaveBeenCalledTimes(1);
    expect(tree.root.findAllByProps({ title: "최종 판정 확정" })).toHaveLength(0);
    await act(async () => press("최신 사건 내용 조회"));
    await act(async () => press("판정 내용 확인"));
    await act(async () => press("최종 판정 확정"));
    expect(h.submit.mock.calls[1].slice(0, 3)).toEqual([
      "7",
      { decision: "COMPLETE", reason: "증빙 확인" },
      "admin",
    ]);
    expect(JSON.stringify(tree.toJSON())).toContain("완료 확정");
    expect(tree.root.findAllByProps({ title: "판정 내용 확인" })).toHaveLength(0);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("an admin without permission for the current action cannot choose settlement", async () => {
  const h = setup("ADMIN", false);
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(h.Component));
    });
    await act(async () => tree.root.findByProps({ testID: "review-7" }).props.onPress());
    expect(tree.root.findAllByProps({ title: "완료 및 포인트 지급 선택" })).toHaveLength(0);
    expect(h.submit).not.toHaveBeenCalled();
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
