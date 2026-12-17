/* global test, expect, jest */
const React = require("react");
const { create, act } = require("react-test-renderer");
const crypto = require("node:crypto");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function key(bytes) {
  return { bytes, encoded: async () => bytes.toString("base64") };
}
const aes = {
  randomUUID: crypto.randomUUID,
  AESEncryptionKey: {
    generate: async () => key(crypto.randomBytes(32)),
    import: async value => key(Buffer.from(value, "base64")),
  },
  AESSealedData: { fromCombined: value => Buffer.from(value, "base64") },
  async aesEncryptAsync(bytes, k) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", k.bytes, iv);
    const box = Buffer.concat([iv, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
    return { combined: async () => box.toString("base64") };
  },
  async aesDecryptAsync(box, k) {
    const decipher = crypto.createDecipheriv("aes-256-gcm", k.bytes, box.subarray(0, 12));
    decipher.setAuthTag(box.subarray(-16));
    return Buffer.concat([decipher.update(box.subarray(12, -16)), decipher.final()]);
  },
};
function device(os = "android") {
  const vault = new Map(),
    data = new Map();
  const disk = {
    getItem: async name => data.get(name),
    setItem: jest.fn(async (name, value) => data.set(name, value)),
    removeItem: async name => data.delete(name),
  };
  const profile = jest.fn(async () => ({ id: 7 }));
  function boot() {
    let network;
    const read = jest.fn();
    const history = jest.fn(async () => [{ ...row, text: "수정됨" }]);
    const api = {
      getChatApiConfigError: () => null,
      CHAT_REFRESH_INTERVAL_MS: 10000,
      compareChatIds: (a, b) => Number(a) - Number(b),
      getChatRoom: async () => ({ ...room, members: [], lastReadMessageId: "0" }),
      syncChatMessages: async () => ({
        messages: [row, { id: "56", kind: "PHOTO", photo: { url: "signed-secret" } }],
        nextCursor: "56",
        hasMore: false,
      }),
      markChatRead: read,
      fetchChatHistoryPage: history,
    };
    const load = createLoader(
      {
        "expo-crypto": aes,
        "expo-secure-store": {
          getItemAsync: async name => vault.get(name),
          setItemAsync: async (name, value) => vault.set(name, value),
          deleteItemAsync: async name => vault.delete(name),
        },
        "@react-native-async-storage/async-storage": { default: disk },
        "expo-network": {
          addNetworkStateListener: fn => {
            network = fn;
            return { remove() {} };
          },
        },
        "expo-image": { Image: "Image" },
        "../assets/images/figma/main-background.json": {},
        "../assets/images/figma/splash-mascot.svg": "Mascot",
        "../assets/images/wordmark-deco.svg": "Wordmark",
        "react-native": {
          Platform: { OS: os },
          StyleSheet: { create: x => x },
          useWindowDimensions: () => ({ width: 390, height: 800 }),
          Text: "Text",
          View: "View",
          Pressable: "Pressable",
          ScrollView: "ScrollView",
          ActivityIndicator: "ActivityIndicator",
        },
        "expo-router": {
          Redirect: "Redirect",
          useSegments: () => [],
          useLocalSearchParams: () => ({ conversationId: "12" }),
        },
        "../../hooks/useForegroundEffect": {
          __esModule: true,
          default: fn => React.useEffect(fn, [fn]),
        },
        "../../hooks/useScopedRead": { ReadScope: "ReadScope" },
        "./ChatScreen": { __esModule: true, default: "ChatScreen" },
        "../../services/api/chat/chatApi": api,
        "../services/api/chat/chatApi": api,
        "../../services/api/chat/chatPhotoApi": {},
        "../../services/api/chat/chatRealtime": {
          watchChatRooms: () => ({ setRooms() {}, close() {} }),
        },
        "../services/api/mypageApi": { getMyProfile: profile },
        "../src/services/prepareHomePages": { scheduleHomePages() {} },
      },
      { TextEncoder }
    );
    const chat = load("src/services/offlineChat.js");
    const session = load("src/services/session.js");
    async function start(inRoom = false) {
      const Provider = load("src/providers/CurrentUserProvider.js").CurrentUserProvider;
      const Entry = load(inRoom ? "app/chat.js" : "app/index.js").default;
      let tree;
      await act(async () => {
        tree = create(React.createElement(Provider, null, React.createElement(Entry)));
      });
      if (!inRoom)
        await act(async () =>
          tree.root.findByProps({ accessibilityLabel: "시작하기" }).props.onPress()
        );
      return tree;
    }
    return { chat, session, start, read, history, network: event => network(event) };
  }
  return { boot, profile, disk, data, vault };
}
const room = { id: "12", name: "합성 방", participants: ["private"] };
const row = { id: "55", kind: "TEXT", text: "합성 메시지", senderUsername: "private" };
async function warm(d) {
  const app = d.boot();
  await app.session.saveSession({ accessToken: "synthetic" });
  const tree = await app.start(true);
  await app.session.withSessionStorage(() => {});
  await act(async () => tree.unmount());
  return app;
}
const offline = Object.assign(new Error("offline"), { code: "NETWORK_ERROR" });
test.each(["ios", "android"])(
  "%s cold Start opens only local rooms, logout clears the reader",
  async os => {
    const d = device(os);
    await warm(d);
    expect(d.data.size).toBe(1);
    expect([...d.data.values()].join("")).not.toMatch(/합성|private|synthetic|signed-secret/);
    d.profile.mockRejectedValue(offline);
    const app = d.boot();
    const tree = await app.start();
    try {
      const button = tree.root.findByType("ScrollView").findByType("Pressable");
      await act(async () => button.props.onPress());
      const text = () => JSON.stringify(tree.toJSON());
      expect(text()).toContain("합성 메시지");
      expect(text()).toContain("사진은 온라인");
      expect(text()).not.toMatch(/private|signed-secret|TextInput/);
      await act(async () => app.session.clearSession());
      expect(text()).not.toContain("합성 메시지");
      expect(d.data.size).toBe(0);
      expect(tree.root.findByType("Redirect")).toBeTruthy();
    } finally {
      await act(async () => tree.unmount());
    }
  }
);
test.each([401, 403])("profile denial %i purges cache across subsequent launches", async status => {
  const d = device();
  await warm(d);
  d.profile.mockRejectedValue(Object.assign(new Error("denied"), { status }));
  const tree = await d.boot().start();
  expect(d.data.size).toBe(0);
  await act(async () => tree.unmount());
});
test("replacement, retention, rotation, switching and late writes", async () => {
  const d = device(),
    { chat, session } = await warm(d);
  const ticket = chat.chatTicket();
  const read = () => chat.offlineRooms(ticket.identity);
  await chat.saveRoom(
    ticket,
    room,
    Array.from({ length: 60 }, (_, i) => ({ ...row, id: String(i + 1) }))
  );
  expect((await read())[0].messages.length).toBe(50);
  await chat.saveRoom(ticket, room, [{ ...row, text: "정정" }]);
  await session.replaceSession((await session.getSession()).revision, { accessToken: "rotated" });
  expect((await read())[0].messages.map(item => item.text)).toEqual(["정정"]);
  const now = Date.now();
  const clock = jest.spyOn(Date, "now").mockReturnValue(now + 8 * 86400000);
  try {
    expect(await read()).toEqual([]);
  } finally {
    clock.mockRestore();
  }
  await session.saveSession({ accessToken: "second" });
  await chat.saveRoom(ticket, room, [row]);
  expect(await chat.offlineRooms((await session.getSession()).identityRevision)).toEqual([]);
});
test("failed device writes and concurrent clear do not restore stale rows", async () => {
  const d = device(),
    { chat } = await warm(d);
  const ticket = chat.chatTicket();
  d.disk.setItem.mockRejectedValueOnce(new Error("full"));
  await chat.saveRoom(ticket, room, []);
  expect(await chat.offlineRooms(ticket.identity)).toEqual([]);
  await Promise.all([chat.saveRoom(ticket, room, [row]), chat.clearChatHistory(ticket.identity)]);
  expect(d.data.size).toBe(0);
});
test("reconnect replaces deleted rows, deduplicates requests and respects newer writes", async () => {
  const d = device(),
    { chat } = await warm(d);
  const ticket = chat.chatTicket();
  const signal = new AbortController().signal;
  const fetch = jest.fn(async () => [{ ...row, text: "정정", senderId: "7" }]);
  await Promise.all([
    chat.refreshSavedRooms("synthetic", signal, fetch),
    chat.refreshSavedRooms("synthetic", signal, fetch),
  ]);
  expect(fetch).toHaveBeenCalledTimes(1);
  const read = async () => (await chat.offlineRooms(ticket.identity))[0].messages;
  expect((await read()).map(item => item.text)).toEqual(["정정"]);
  await chat.refreshSavedRooms("synthetic", signal, async () => {
    await chat.saveRoom(ticket, room, [row]);
    return [];
  });
  expect((await read())[0].text).toBe(row.text);
  await chat.refreshSavedRooms("synthetic", signal, async () => []);
  expect(await read()).toEqual([]);
});
test("no session or an invalidated binding cannot open a leftover encrypted snapshot", async () => {
  const d = device(),
    { chat } = await warm(d);
  const identity = chat.chatTicket().identity;
  d.vault.delete("haazySessionV1");
  expect(await chat.offlineRooms(identity)).toEqual([]);
});
test("Expo Web does not persist offline chat", async () => {
  const d = device("web");
  await warm(d);
  expect(d.data.size).toBe(0);
});

test("live room disconnect unmounts actions, reconnect never replays offline reads", async () => {
  const d = device(),
    app = d.boot();
  await app.session.saveSession({ accessToken: "synthetic" });
  const tree = await app.start(true);
  try {
    expect(tree.root.findByType("ChatScreen").props.onSendMessage).toBeDefined();
    await act(async () => app.network({ isConnected: false }));
    expect(tree.root.findAllByType("ChatScreen")).toHaveLength(0);
    await act(async () =>
      tree.root.findByType("ScrollView").findByType("Pressable").props.onPress()
    );
    expect(JSON.stringify(tree.toJSON())).toContain("합성 메시지");
    await act(async () => {
      app.network({ isConnected: true });
      app.network({ isConnected: true });
    });
    expect(app.history).toHaveBeenCalledTimes(1);
    expect(app.read).not.toHaveBeenCalled();
  } finally {
    await act(async () => tree.unmount());
  }
});
test("only 20 fetched rooms, ciphertext tamper fails closed, explicit clear survives restart", async () => {
  const d = device(),
    { chat } = await warm(d);
  const ticket = chat.chatTicket();
  await chat.saveRoomList(
    ticket,
    Array.from({ length: 25 }, (_, i) => ({ ...room, id: String(i + 1) })),
    true
  );
  const saved = await chat.offlineRooms(ticket.identity);
  expect(saved).toHaveLength(20);
  expect(JSON.stringify(saved)).not.toMatch(/private|signed-secret|synthetic/);
  const [name, value] = [...d.data.entries()][0];
  d.data.set(name, value.slice(0, -8) + "AAAAAAAA");
  await expect(chat.offlineRooms(ticket.identity)).rejects.toThrow();
  await chat.clearChatHistory(ticket.identity);
  expect(d.data.size).toBe(0);
  expect(await d.boot().chat.offlineRooms(0)).toEqual([]);
});
