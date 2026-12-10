const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test.each([
  ["DIRECT", "openDirectChat"],
  ["ERRAND", "openErrandInquiry"],
  ["LOST_ITEM", "openLostItemInquiry"],
])(
  "%s chat opens only the acknowledged room and ignores a reply after blur",
  async (kind, method) => {
    let focused = true,
      resolve;
    const reply = new Promise(done => {
      resolve = done;
    });
    const open = jest.fn(() => reply),
      push = jest.fn();
    const provider = {
      useIdentityRevision: () => 1,
      useCurrentUser: () => ({ profile: { id: 1 }, identityRevision: 1 }),
    };
    const load = createLoader({
      "react-native": { Text: "Text", View: "View" },
      "expo-router": {
        useRouter: () => ({ push }),
        useFocusEffect: cb => React.useEffect(() => (focused ? cb() : undefined), [cb, focused]),
      },
      "../PrimaryButton": { PrimaryButton: "Button" },
      "../../providers/CurrentUserProvider": provider,
      "../providers/CurrentUserProvider": provider,
      "../services/session": {
        getSession: async () => ({ accessToken: "owner", identityRevision: 1 }),
      },
      "../../services/api/chat/chatApi": { [method]: open },
    });
    const Component = load("src/components/chat/OpenChatButton.js").default;
    let tree;
    try {
      await act(async () => {
        tree = create(React.createElement(Component, { kind, targetId: "2" }));
      });
      await act(async () => {
        tree.root.findByType("Button").props.onPress();
        tree.root.findByType("Button").props.onPress();
      });
      expect(open).toHaveBeenCalledTimes(1);
      expect(open.mock.calls[0].slice(0, 2)).toEqual(["2", "owner"]);
      expect(push).not.toHaveBeenCalled();
      focused = false;
      await act(async () => tree.update(React.createElement(Component, { kind, targetId: "2" })));
      await act(async () => resolve({ id: "7" }));
      expect(push).not.toHaveBeenCalled();
      focused = true;
      await act(async () => tree.update(React.createElement(Component, { kind, targetId: "2" })));
      await act(async () => tree.root.findByType("Button").props.onPress());
      expect(push).toHaveBeenCalledWith({ pathname: "/chat", params: { conversationId: "7" } });
    } finally {
      if (tree) await act(async () => tree.unmount());
    }
  }
);
