const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function setup(blockers = [], request) {
  const submit = jest.fn().mockResolvedValue(null),
    cleanup = jest.fn().mockResolvedValue(true);
  const provider = { useCurrentUser: () => ({ identityRevision: 1 }) };
  const load = createLoader({
    "react-native": {
      Text: "Text",
      View: "View",
      Pressable: "Pressable",
      ActivityIndicator: "ActivityIndicator",
    },
    "expo-router": {
      useRouter: () => ({ push: jest.fn() }),
      useFocusEffect: cb => React.useEffect(cb, [cb]),
    },
    "../../../src/components/PrimaryButton": { PrimaryButton: "Button" },
    "../../../src/components/mypage/OperationsUI": { OperationsPage: "Page", operationStyles: {} },
    "../../../src/providers/CurrentUserProvider": provider,
    "../providers/CurrentUserProvider": provider,
    "../services/session": {
      getSession: async () => ({ accessToken: "owner", identityRevision: 1 }),
    },
    "../../../src/services/session": { clearSessionForIdentity: cleanup },
    ...(request
      ? { "../api": { request } }
      : {
          "../../../src/services/api/settings/withdrawalApi": {
            previewWithdrawal: async () => ({
              pointBalance: 100,
              blockers,
              confirmationToken: blockers.length ? null : "confirmation",
            }),
            confirmWithdrawal: submit,
            WITHDRAWAL_BLOCKERS: { ERRAND_MATCHING: "모집 중인 심부름" },
          },
        }),
  });
  return { Component: load("app/features/mypage/withdrawal.js").default, submit, cleanup };
}

test("withdrawal sends the refreshed preview token through the real adapter after new balance consent", async () => {
  let balance = 100,
    expectedToken = "preview-a",
    deleted = false;
  const receipts = [];
  const h = setup([], async (path, token, options) => {
    expect(path).toBe("/api/users/me/withdrawal");
    expect(token).toBe("owner");
    if (options.method !== "POST")
      return { pointBalance: balance, blockers: [], confirmationToken: expectedToken };
    if (options.body.consent !== true || options.body.confirmationToken !== expectedToken)
      throw Object.assign(new Error("invalid confirmation"), { status: 409 });
    receipts.push(options.body);
    if (balance === 100) {
      balance = 250;
      expectedToken = "preview-b";
      throw Object.assign(new Error("balance changed"), { status: 409 });
    }
    deleted = true;
    return null;
  });
  let tree;
  const press = title => act(async () => tree.root.findByProps({ title }).props.onPress());
  const consent = () =>
    act(async () => tree.root.findByProps({ accessibilityRole: "checkbox" }).props.onPress());
  try {
    await act(async () => {
      tree = create(React.createElement(h.Component));
    });
    await consent();
    await press("회원 탈퇴 확정");
    expect(deleted).toBe(false);
    await press("탈퇴 상태 다시 조회");
    expect(JSON.stringify(tree.toJSON())).toContain("250");
    await press("회원 탈퇴 확정");
    expect(receipts).toHaveLength(1);
    await consent();
    await press("회원 탈퇴 확정");
    expect(deleted).toBe(true);
    expect(JSON.parse(JSON.stringify(receipts))).toEqual([
      { consent: true, confirmationToken: "preview-a" },
      { consent: true, confirmationToken: "preview-b" },
    ]);
    expect(JSON.stringify(tree.toJSON())).toContain("회원 탈퇴가 완료되었습니다");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("withdrawal displays blockers and never offers a destructive submit", async () => {
  const h = setup(["ERRAND_MATCHING"]);
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(h.Component));
    });
    expect(JSON.stringify(tree.toJSON())).toContain("모집 중인 심부름");
    expect(tree.root.findAllByProps({ title: "회원 탈퇴 확정" })).toHaveLength(0);
    expect(h.submit).not.toHaveBeenCalled();
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("a confirmed withdrawal clears only its original login even after the screen unmounts", async () => {
  let finishRequest;
  const h = setup([], async (path, token, { method, signal }) => {
    if (method !== "POST")
      return { pointBalance: 100, blockers: [], confirmationToken: "preview-a" };
    return new Promise((resolve, reject) => {
      signal?.addEventListener("abort", () => reject(new Error("aborted")));
      finishRequest = () => resolve(null);
    });
  });
  let tree;
  let submitting;
  try {
    await act(async () => {
      tree = create(React.createElement(h.Component));
    });
    await act(async () => tree.root.findByProps({ accessibilityRole: "checkbox" }).props.onPress());
    await act(async () => {
      submitting = tree.root.findByProps({ title: "회원 탈퇴 확정" }).props.onPress();
    });
    await act(async () => tree.unmount());
    tree = null;
    await act(async () => {
      finishRequest();
      await submitting;
    });
    expect(h.cleanup).toHaveBeenCalledTimes(1);
    expect(h.cleanup).toHaveBeenCalledWith(1);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("a changed preview requires fresh consent; session cleanup only follows confirmed withdrawal", async () => {
  const h = setup();
  let tree;
  h.submit.mockRejectedValueOnce(Object.assign(new Error("changed"), { status: 409 }));
  try {
    await act(async () => {
      tree = create(React.createElement(h.Component));
    });
    const press = title => tree.root.findByProps({ title }).props.onPress();
    const consent = () => tree.root.findByProps({ accessibilityRole: "checkbox" }).props.onPress();
    await act(async () => press("회원 탈퇴 확정"));
    expect(h.submit).not.toHaveBeenCalled();
    await act(async () => consent());
    await act(async () => {
      press("회원 탈퇴 확정");
      press("회원 탈퇴 확정");
    });
    expect(h.submit).toHaveBeenCalledTimes(1);
    expect(h.cleanup).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).not.toContain("완료되었습니다");
    await act(async () => press("탈퇴 상태 다시 조회"));
    expect(tree.root.findByProps({ title: "회원 탈퇴 확정" }).props.disabled).toBe(true);
    await act(async () => consent());
    h.cleanup.mockRejectedValueOnce(new Error("storage failure"));
    await act(async () => press("회원 탈퇴 확정"));
    expect(h.cleanup).toHaveBeenCalledWith(1);
    expect(JSON.stringify(tree.toJSON())).toContain("완료되었습니다");
    await act(async () => press("로그인 정보 정리"));
    expect(h.submit).toHaveBeenCalledTimes(2);
    expect(h.cleanup).toHaveBeenCalledTimes(2);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
