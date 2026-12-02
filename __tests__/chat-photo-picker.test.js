const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function setup(platform, picker, records = new Map()) {
  const revoke = jest.fn();
  let owner = "8",
    conversation = "15",
    focused = true,
    state,
    sequence = 0;
  const load = createLoader(
    {
      "react-native": { Platform: { OS: platform } },
      "expo-router": {
        useFocusEffect: cb => React.useEffect(() => (focused ? cb() : undefined), [cb, focused]),
      },
      "expo-image-picker": picker,
      "../services/requestId": { createRequestId: () => `intent-${++sequence}` },
      "../services/api/chat/chatPhotoApi": {
        validateChatPhoto: asset => {
          if (!asset?.fileSize) throw new Error("크기 미확인");
        },
      },
      "@react-native-async-storage/async-storage": {
        default: {
          getItem: async k => records.get(k) ?? null,
          setItem: async (k, v) => records.set(k, v),
          removeItem: async k => records.delete(k),
        },
        __esModule: true,
      },
    },
    { URL: { revokeObjectURL: revoke } }
  );
  const hook = load("src/hooks/useChatPhoto.js").default;
  function Probe() {
    state = hook(owner, conversation);
    return null;
  }
  let tree;
  return {
    revoke,
    records,
    get state() {
      return state;
    },
    async mount() {
      await act(async () => {
        tree = create(React.createElement(Probe));
      });
    },
    async change(nextOwner, nextConversation) {
      owner = nextOwner;
      conversation = nextConversation;
      await act(async () => tree.update(React.createElement(Probe)));
    },
    async blur() {
      focused = false;
      await act(async () => tree.update(React.createElement(Probe)));
    },
    async close() {
      await act(async () => tree.unmount());
    },
  };
}

test("photo selection preserves all upload fields, revokes web URLs and hides a different account's draft", async () => {
  const file = { type: "image/jpeg", size: 4 };
  const asset = {
    uri: "blob:photo",
    file,
    fileSize: 4,
    mimeType: "image/jpeg",
    width: 10,
    height: 10,
  };
  const h = setup("web", { launchImageLibraryAsync: async () => ({ assets: [asset] }) });
  await h.mount();
  try {
    await act(async () => h.state.select());
    expect(h.state.photo.file).toBe(file);
    expect(h.state.photo.width).toBe(10);
    expect(h.records.size).toBe(0);
    await h.change("9", "15");
    expect(h.state.photo).toBeNull();
    expect(h.revoke).toHaveBeenCalledWith("blob:photo");
  } finally {
    await h.close();
  }
});

test("Android recovery consumes only the recorded account and conversation and requires preview", async () => {
  const records = new Map([
    [
      "haazyPendingChatPhotoV1",
      JSON.stringify({ ownerId: "9", conversationId: "15", requestId: "old" }),
    ],
  ]);
  const recover = jest.fn(async () => ({
    assets: [{ uri: "file:///photo.jpg", fileSize: 4, width: 10, height: 10 }],
  }));
  const h = setup("android", { getPendingResultAsync: recover }, records);
  await h.mount();
  try {
    expect(recover).not.toHaveBeenCalled();
    expect(h.state.photo).toBeNull();
    await h.change("9", "15");
    expect(recover).toHaveBeenCalledTimes(1);
    expect(h.state.photo.recovered).toBe(true);
    expect(h.records.size).toBe(0);
  } finally {
    await h.close();
  }
});

test("a picker result after leaving the conversation is discarded and picker failures stay retryable", async () => {
  let resolve;
  const choose = jest
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise(done => {
          resolve = done;
        })
    )
    .mockRejectedValueOnce(new Error("선택 실패"));
  const h = setup("web", { launchImageLibraryAsync: choose });
  await h.mount();
  try {
    let selecting;
    await act(async () => {
      selecting = h.state.select();
    });
    await h.change("8", "16");
    await act(async () => {
      resolve({ assets: [{ uri: "blob:late", fileSize: 4 }] });
      await selecting;
    });
    expect(h.state.photo).toBeNull();
    expect(h.revoke).toHaveBeenCalledWith("blob:late");
    await act(async () => h.state.select());
    expect(h.state.error).toBe("선택 실패");
    expect(h.state.picking).toBe(false);
  } finally {
    await h.close();
  }
});
