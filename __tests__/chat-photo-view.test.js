const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("a late cancelled photo cannot replace the newer image or leave a URL alive", async () => {
  const pending = new Map(),
    closeA = jest.fn(),
    closeB = jest.fn();
  const revoke = jest.fn(),
    createUrl = jest.fn(blob => `blob:${blob.name}`);
  const load = createLoader(
    {
      "react-native": {
        View: "View",
        Text: "Text",
        Image: "Image",
        Pressable: "Pressable",
        ActivityIndicator: "ActivityIndicator",
        Platform: { OS: "web" },
      },
      "expo-router": { useFocusEffect: cb => React.useEffect(cb, [cb]) },
      "../../services/api/chat/chatPhotoApi": {
        getChatPhoto: (room, id, signal) =>
          new Promise(resolve => pending.set(id, { resolve, signal })),
      },
    },
    { URL: { createObjectURL: createUrl, revokeObjectURL: revoke } }
  );
  const Photo = load("src/components/chat/ChatPhoto.js").default;
  const render = id => React.createElement(Photo, { message: { id, chatRoomId: "15" } });
  let tree;
  try {
    await act(async () => {
      tree = create(render("A"));
    });
    await act(async () => tree.update(render("B")));
    expect(pending.get("A").signal.aborted).toBe(true);
    await act(async () => pending.get("B").resolve({ name: "B", close: closeB }));
    expect(tree.root.findByType("Image").props.source.uri).toBe("blob:B");
    await act(async () => pending.get("A").resolve({ name: "A", close: closeA }));
    expect(tree.root.findByType("Image").props.source.uri).toBe("blob:B");
    expect(closeA).toHaveBeenCalledTimes(1);
    expect(createUrl).toHaveBeenCalledTimes(1);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
  expect(revoke).toHaveBeenCalledWith("blob:B");
  expect(closeB).toHaveBeenCalledTimes(1);
});

test.each(["web", "ios"])(
  "authenticated photo rendering releases %s resources and retries failed reads",
  async platform => {
    let focused = true;
    const close = jest.fn(),
      revoke = jest.fn(),
      createUrl = jest.fn(() => "blob:photo");
    const read = jest
      .fn()
      .mockRejectedValueOnce(new Error("조회 실패"))
      .mockResolvedValue({ close });
    class Reader {
      readAsDataURL() {
        this.result = "data:image/jpeg;base64,AA==";
        this.readyState = 2;
        this.onload();
      }
    }
    const load = createLoader(
      {
        "react-native": {
          View: "View",
          Text: "Text",
          Image: "Image",
          Pressable: "Pressable",
          ActivityIndicator: "ActivityIndicator",
          Platform: { OS: platform },
        },
        "expo-router": {
          useFocusEffect: cb => React.useEffect(() => (focused ? cb() : undefined), [cb, focused]),
        },
        "../../services/api/chat/chatPhotoApi": { getChatPhoto: read },
      },
      { URL: { createObjectURL: createUrl, revokeObjectURL: revoke }, FileReader: Reader }
    );
    const Component = load("src/components/chat/ChatPhoto.js").default;
    const message = { id: "42", chatRoomId: "15", revision: 0 };
    let tree;
    try {
      await act(async () => {
        tree = create(React.createElement(Component, { message }));
      });
      await act(async () =>
        tree.root.findByProps({ accessibilityLabel: "채팅 사진 다시 불러오기" }).props.onPress()
      );
      expect(tree.root.findByType("Image").props.source.uri).toBe(
        platform === "web" ? "blob:photo" : "data:image/jpeg;base64,AA=="
      );
      focused = false;
      await act(async () => tree.update(React.createElement(Component, { message })));
      expect(read.mock.calls[1][2].aborted).toBe(true);
      expect(close).toHaveBeenCalledTimes(1);
      if (platform === "web") expect(revoke).toHaveBeenCalledWith("blob:photo");
    } finally {
      if (tree) await act(async () => tree.unmount());
    }
  }
);
