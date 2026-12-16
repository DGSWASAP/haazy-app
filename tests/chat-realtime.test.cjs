const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

test("STOMP authenticates, resubscribes after a disconnect, and closes on account change", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sockets = [];
  class TestWebSocket {
    constructor(url) {
      this.url = url;
      this.sent = [];
      this.readyState = 0;
      sockets.push(this);
    }
    send(frame) {
      this.sent.push(frame);
    }
    connect() {
      this.readyState = 1;
      this.onopen();
      this.onmessage({ data: "CONNECTED\nversion:1.2\nheart-beat:0,0\n\n\0" });
    }
    message(subscription, payload) {
      const body = typeof payload === "string" ? payload : JSON.stringify(payload);
      this.onmessage({
        data: `MESSAGE\nsubscription:${subscription}\n\n${body}\0`,
      });
    }
    close() {
      this.readyState = 3;
      this.onclose({ code: 1006 });
    }
  }
  const originalWebSocket = global.WebSocket;
  global.WebSocket = TestWebSocket;
  t.after(() => {
    global.WebSocket = originalWebSocket;
  });

  let token = "initial-token";
  let changeSession;
  let readyCount = 0;
  const updates = [];
  const load = createLoader({
    "../api": {
      apiUrl: path => `https://backend.example.com${path}`,
      getValidAccessToken: async () => token,
    },
    "../../session": {
      subscribeSession(listener) {
        changeSession = listener;
        return () => {
          changeSession = undefined;
        };
      },
    },
  });
  const { watchChatRooms } = load("src/services/api/chat/chatRealtime.js");
  const watcher = watchChatRooms({
    onUpdate: (...update) => updates.push(update),
    onReady: () => {
      readyCount += 1;
    },
    onUnavailable() {},
  });
  t.after(watcher.close);
  watcher.setRooms(["15"]);
  await new Promise(setImmediate);

  const [first] = sockets;
  assert.equal(first.url, "wss://backend.example.com/ws");
  first.connect();
  assert.match(first.sent[0], /Authorization:Bearer initial-token/);
  assert.match(first.sent[1], /destination:\/topic\/chat\.15\n/);
  assert.match(first.sent[2], /destination:\/topic\/chat\.15\.reads\n/);
  const messageSubscription = first.sent[1].match(/\nid:([^\n]+)\n/)[1];
  const readSubscription = first.sent[2].match(/\nid:([^\n]+)\n/)[1];
  first.message(messageSubscription, { id: 42, chatRoomId: 99, content: "wrong room" });
  first.message(
    messageSubscription,
    '{"id":9007199254740993,"chatRoomId":15,"content":"안녕하세요"}'
  );
  first.message(readSubscription, { chatRoomId: 15, readerId: 8, lastReadMessageId: 42 });
  assert.equal(updates.length, 2);
  assert.equal(updates[0][1].id, "9007199254740993");
  assert.equal(updates[0][1].text, "안녕하세요");
  assert.deepEqual(updates[1], ["15"]);
  t.mock.timers.tick(125);
  assert.equal(readyCount, 1);

  first.close();
  token = "renewed-token";
  changeSession(token, { reason: "refresh" });
  t.mock.timers.tick(1500);
  await new Promise(setImmediate);
  const second = sockets[1];
  second.connect();
  assert.match(second.sent[0], /Authorization:Bearer renewed-token/);
  assert.match(second.sent[1], /destination:\/topic\/chat\.15\n/);
  t.mock.timers.tick(125);
  assert.equal(readyCount, 2);

  changeSession(null, { reason: "logout" });
  assert.equal(second.readyState, 3);
  assert.equal(changeSession, undefined);
  t.mock.timers.tick(30000);
  await new Promise(setImmediate);
  assert.equal(sockets.length, 2);
});

function subscribe(t, { batch = true, ids = ["15"], ready = true } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const topics = new Map();
  const updates = [];
  let client, changeSession;
  class Client {
    constructor(callbacks) {
      client = this;
      Object.assign(this, callbacks);
    }
    activate() {}
    subscribe(topic, notify) {
      topics.set(topic, notify);
      return { unsubscribe: () => topics.delete(topic) };
    }
    connect() {
      this.connected = true;
      this.onConnect();
    }
    deactivate() {
      this.connected = false;
      this.onWebSocketClose();
    }
  }
  const load = createLoader({
    "@stomp/stompjs": { Client, ReconnectionTimeMode: { EXPONENTIAL: 1 } },
    "../api": { apiUrl: () => "https://test.invalid/ws" },
    "../../session": {
      subscribeSession(listener) {
        changeSession = listener;
        return () => {
          changeSession = null;
        };
      },
    },
  });
  const { watchChatRooms } = load("src/services/api/chat/chatRealtime.js");
  const watcher = watchChatRooms({
    ...(batch && { batchReadReceipts: true }),
    onUpdate: (...args) => updates.push(args),
    onReady() {},
    onUnavailable() {},
  });
  t.after(watcher.close);
  watcher.setRooms(ids);
  client.connect();
  if (ready) t.mock.timers.tick(125 * ids.length);
  function publish(topic, body) {
    topics.get(topic)({ body: typeof body === "string" ? body : JSON.stringify(body) });
  }
  const read = (id = "15", value = 42) =>
    publish("/topic/chat." + id + ".reads", {
      chatRoomId: id,
      readerId: 8,
      lastReadMessageId: value,
    });
  return { watcher, updates, read, publish, client, changeSession };
}

test("an active room checks the first and last receipt of a burst", t => {
  const { updates, read } = subscribe(t);
  read();
  assert.deepEqual(updates, [["15"]]);
  for (let i = 0; i < 5; i++) read("15", i + 43);
  t.mock.timers.tick(74);
  assert.equal(updates.length, 1);
  t.mock.timers.tick(1);
  assert.deepEqual(updates, [["15"], ["15"]]);
  t.mock.timers.tick(150);
  assert.equal(updates.length, 2);
  read();
  assert.equal(updates.length, 3);
  t.mock.timers.tick(300);
  assert.equal(updates.length, 3);
});

test("a continuous stream still triggers a check within 150 ms", t => {
  const { read, updates } = subscribe(t);
  read();
  t.mock.timers.tick(50);
  read();
  t.mock.timers.tick(50);
  read();
  t.mock.timers.tick(49);
  assert.equal(updates.length, 1);
  t.mock.timers.tick(1);
  assert.equal(updates.length, 2);
  t.mock.timers.tick(200);
  assert.equal(updates.length, 2);
});

test("a message starts a fresh sync immediately and covers earlier pending reads", t => {
  const { updates, read, publish } = subscribe(t);
  read();
  read();
  publish("/topic/chat.15", { id: 45, chatRoomId: 15, content: "도착" });
  assert.equal(updates[1][1].text, "도착");
  t.mock.timers.tick(150);
  assert.equal(updates.length, 2);
  read();
  read();
  publish("/topic/chat.15", { id: 45, chatRoomId: 99, content: "다른 방" });
  publish("/topic/chat.15.reads", "invalid");
  publish("/topic/chat.15.reads", { chatRoomId: 99 });
  t.mock.timers.tick(150);
  assert.deepEqual(updates.slice(2), [["15"], ["15"]]);
});

test("a list watcher receives every receipt even with one subscription", t => {
  const { read, updates } = subscribe(t, { batch: false });
  read();
  read();
  assert.deepEqual(updates, [["15"], ["15"]]);
});

test("multiple rooms never coalesce receipts across subscriptions", t => {
  const { read, updates } = subscribe(t, { ids: ["15", "16"] });
  read();
  read("16");
  read();
  assert.deepEqual(updates, [["15"], ["16"], ["15"]]);
});

test("the initial subscription catch-up covers earlier receipts", t => {
  const { updates, read } = subscribe(t, { ready: false });
  t.mock.timers.tick(100);
  read();
  read();
  t.mock.timers.tick(160);
  assert.deepEqual(updates, [["15"]]);
  read();
  assert.equal(updates.length, 2);
});

for (const [name, change] of Object.entries({
  leave: ({ watcher }) => watcher.close(),
  logout: ({ changeSession }) => changeSession(null, { reason: "logout" }),
  login: ({ changeSession }) => changeSession("two", { reason: "login" }),
  reconnect: ({ client }) => {
    client.deactivate();
    client.connect();
  },
  error: ({ client }) => client.onStompError(),
  switch: ({ watcher }) => watcher.setRooms(["16"]),
})) {
  test("pending receipts are dropped on " + name, t => {
    const f = subscribe(t);
    f.read();
    f.read();
    change(f);
    t.mock.timers.tick(300);
    assert.deepEqual(f.updates, [["15"]]);
    if (name === "switch") {
      f.read("16");
      assert.deepEqual(f.updates[1], ["16"]);
    }
  });
}
