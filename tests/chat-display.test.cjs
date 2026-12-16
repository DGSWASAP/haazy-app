const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

const { readByEveryone, retainRoomList, roomForDisplay, sameChatMessage, withReadReceipts } =
  createLoader()("src/screens/chat/chatDisplay.js");

test("a repeated inbox retains its rows only when the full content and order match", () => {
  const first = {
    id: "43",
    participants: ["a", "b"],
    members: [{ id: "8", nickname: "단풍" }],
    lastMessage: "안녕하세요",
    unread: false,
  };
  const previous = [first, { id: "44", participants: null, members: [] }];
  assert.equal(retainRoomList(previous, structuredClone(previous)), previous);
  assert.deepEqual(retainRoomList(previous, []), []);
  const reversed = [...previous].reverse();
  assert.equal(retainRoomList(previous, reversed), reversed);
  for (const change of [
    { participants: ["a", "c"] },
    { participants: null },
    { members: [{ id: "8", nickname: "눈꽃" }] },
    { lastMessage: "반가워요" },
    { unread: true },
    { canInvite: true },
  ]) {
    const incoming = [{ ...first, ...change }, previous[1]];
    assert.equal(retainRoomList(previous, incoming), incoming);
  }
});

test("group read positions use exact decimal IDs even beyond Number.MAX_SAFE_INTEGER", () => {
  const through = readByEveryone([
    { lastReadMessageId: "9007199254740993" },
    { lastReadMessageId: "9007199254740992" },
  ]);
  const messages = [
    { id: "9007199254740991", from: "other", isRead: false },
    { id: "9007199254740992", from: "user", isRead: false },
    { id: "9007199254740993", from: "user", isRead: false },
  ];
  const result = withReadReceipts(messages, through);
  assert.equal(through, "9007199254740992");
  assert.deepEqual(
    result.map(row => row.isRead),
    [false, true, false]
  );
  assert.equal(result[0], messages[0]);
  assert.equal(result[2], messages[2]);
  assert.equal(messages[1].isRead, false);
  assert.equal(withReadReceipts(messages, readByEveryone([])), messages);
  assert.equal(withReadReceipts(messages, readByEveryone([{}])), messages);
});

test("room presentation tracks changed members without storing participants or preview content", () => {
  const member = { id: "7", nickname: "단풍", available: true, avatarId: "leaf" };
  const room = { id: "4", name: "산책", kind: "GROUP", members: [member] };
  const shown = roomForDisplay(null, {
    ...room,
    participants: ["opaque"],
    lastMessage: "미리보기",
  });
  assert.equal("participants" in shown, false);
  assert.equal("lastMessage" in shown, false);
  assert.equal(roomForDisplay(shown, { ...room, members: [{ ...member }] }), shown);
  for (const update of [{ nickname: "눈꽃" }, { avatarId: "snow" }, { available: false }]) {
    assert.notEqual(roomForDisplay(shown, { ...room, members: [{ ...member, ...update }] }), shown);
  }
  assert.notEqual(roomForDisplay(shown, { ...room, id: "5" }), shown);
  assert.notEqual(roomForDisplay(shown, { ...room, name: "바다" }), shown);
});

test("a repeated photo is stable but sender and deletion changes take effect", () => {
  const photo = { url: "/photo", deletedAt: null };
  const before = { id: "42", revision: 1, senderNickname: "바다", photo };
  assert.equal(sameChatMessage(before, { ...before, photo: { ...photo } }), true);
  assert.equal(sameChatMessage(before, { ...before, revision: 2 }), false);
  assert.equal(sameChatMessage(before, { ...before, senderNickname: "햇살" }), false);
  assert.equal(
    sameChatMessage(before, { ...before, photo: { url: null, deletedAt: "2026-10-01T10:23:59Z" } }),
    false
  );
});
