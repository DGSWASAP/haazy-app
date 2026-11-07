const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test.each(["restoring", "error", "anonymous", "authenticated", "admin", "login"])(
  "deep_link_waits_for_identity_and_admin_contract (%s)",
  async scenario => {
    const state = {
      status:
        scenario === "anonymous"
          ? "anonymous"
          : scenario === "restoring" || scenario === "error"
            ? "restoring"
            : "authenticated",
      error: scenario === "error" ? new Error("offline") : null,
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
        await act(async () => tree.root.findByType("Pressable").props.onPress());
        expect(state.refreshProfile).toHaveBeenCalledTimes(1);
      }
    } finally {
      if (tree) await act(async () => tree.unmount());
    }
  }
);
