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
