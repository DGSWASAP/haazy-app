const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test.each([
  ["restoring", null, null],
  ["error", undefined, "사용자 정보를 확인하지 못했습니다."],
  ["error", "NETWORK_ERROR", "서버에 연결할 수 없습니다. 네트워크를 확인해주세요."],
  ["error", "REQUEST_TIMEOUT", "서버 응답 시간이 초과되었습니다."],
  ["anonymous", null, null],
  ["authenticated", null, null],
  ["admin", null, null],
  ["login", null, null],
])(
  "deep_link_waits_for_identity_and_admin_contract (%s, %s)",
  async (scenario, code, message) => {
    const state = {
      status:
        scenario === "anonymous"
          ? "anonymous"
          : scenario === "restoring" || scenario === "error"
            ? "restoring"
            : "authenticated",
      error: scenario === "error" ? Object.assign(new Error("internal error"), { code }) : null,
      refreshProfile: jest.fn(),
    };
    const segments =
      scenario === "login"
        ? ["features", "auth", "Login"]
        : ["features", "mypage", scenario === "admin" ? "admin" : "profile-edit"];
    const load = createLoader({
      "react-native": {
        View: "View",
        Text: "Text",
        Pressable: "Pressable",
        ActivityIndicator: "ActivityIndicator",
      },
      "expo-router": { useSegments: () => segments, Redirect: "Redirect" },
      "../providers/CurrentUserProvider": { useCurrentUser: () => state },
    });
    const Gate = load("src/components/SessionGate.js").default;
    let tree;
    try {
      await act(async () => {
        tree = create(React.createElement(Gate, null, React.createElement("PrivateScreen")));
      });
      expect(tree.root.findAllByType("PrivateScreen").length).toBe(
        ["authenticated", "login"].includes(scenario) ? 1 : 0
      );
      if (scenario === "anonymous")
        expect(tree.root.findByType("Redirect").props.href).toBe(
          load("src/routes/routes.js").ROUTES.LOGIN
        );
      if (scenario === "error") {
        expect(tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toBe(message);
        await act(async () => tree.root.findByType("Pressable").props.onPress());
        expect(state.refreshProfile).toHaveBeenCalledWith(true);
      }
    } finally {
      if (tree) await act(async () => tree.unmount());
    }
  }
);
