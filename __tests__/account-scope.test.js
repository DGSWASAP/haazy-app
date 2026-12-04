const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("account requests reject a different login and cancel on blur while allowing token rotation", async () => {
  let session = { accessToken: "a", identityRevision: 1 },
    focused = true,
    capture;
  const load = createLoader({
    "expo-router": {
      useFocusEffect: cb => React.useEffect(() => (focused ? cb() : undefined), [cb, focused]),
    },
    "../providers/CurrentUserProvider": { useCurrentUser: () => ({ identityRevision: 1 }) },
    "../services/session": { getSession: async () => session },
  });
  const hook = load("src/hooks/useAccountScope.js").default;
  function Probe() {
    capture = hook();
    return null;
  }
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(Probe));
    });
    const first = await capture();
    session = { ...session, accessToken: "rotated" };
    expect((await capture()).token).toBe("rotated");
    session = { accessToken: "other", identityRevision: 2 };
    await expect(capture()).rejects.toThrow(/변경/);
    focused = false;
    await act(async () => tree.update(React.createElement(Probe)));
    expect(first.signal.aborted).toBe(true);
    await expect(capture()).rejects.toThrow(/변경/);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
