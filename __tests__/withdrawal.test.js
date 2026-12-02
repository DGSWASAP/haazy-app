const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function setup(blockers = []) {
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
    "../../../src/services/api/settings/withdrawalApi": {
      previewWithdrawal: async () => ({
        pointBalance: 100,
        blockers,
        confirmationToken: blockers.length ? null : "confirmation",
      }),
      confirmWithdrawal: submit,
      WITHDRAWAL_BLOCKERS: { ERRAND_MATCHING: "모집 중인 심부름" },
    },
  });
  return { Component: load("app/features/mypage/withdrawal.js").default, submit, cleanup };
}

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
