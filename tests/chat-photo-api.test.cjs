const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const requestId = "00000000-0000-4000-8000-00000000000a";
const image = {
  uri: "file:///photo.jpg",
  mimeType: "image/jpeg",
  fileSize: 4,
  width: 10,
  height: 10,
};
const message = {
  id: "9007199254740993",
  chatRoomId: 15,
  kind: "PHOTO",
  requestId,
  revision: 1,
  photo: {
    url: "/api/chat/rooms/15/messages/9007199254740993/photo",
    contentType: "image/jpeg",
    deletedAt: null,
  },
};

test("chat photos use multipart files, preserve retry UUIDs and reject wrong receipts", async () => {
  const calls = [];
  let reply = message;
  class Form {
    constructor() {
      this.values = new Map();
    }
    append(k, v) {
      this.values.set(k, v);
    }
  }
  class File {
    constructor(uri) {
      this.uri = uri;
    }
  }
  const api = createLoader(
    {
      "react-native": { Platform: { OS: "ios" } },
      "expo-file-system": { File },
      "../api": {
        request: async (...args) => {
          calls.push(args);
          return reply;
        },
      },
    },
    { FormData: Form }
  )("src/services/api/chat/chatPhotoApi.js");
  const args = { conversationId: "15", image, requestId: requestId.toUpperCase() };
  assert.equal((await api.sendChatPhoto(args)).id, message.id);
  await api.sendChatPhoto(args);
  assert.equal(calls[0][0], "/api/chat/rooms/15/photos");
  assert.equal(calls[0][2].body.values.get("requestId"), requestId);
  assert.ok(calls[0][2].body.values.get("image") instanceof File);
  assert.equal(calls[1][2].body.values.get("requestId"), requestId);
  for (const asset of [
    { ...image, mimeType: "image/heic" },
    { ...image, fileSize: undefined },
    { ...image, width: 5000, height: 5000 },
  ])
    await assert.rejects(api.sendChatPhoto({ ...args, image: asset }));
  assert.equal(calls.length, 2);
  reply = { ...message, requestId: "other" };
  await assert.rejects(api.sendChatPhoto(args));
});

for (const platform of ["web", "ios"]) {
  test(`chat photo reads and deletion verify the server response on ${platform}`, async () => {
    let reply = {
      ...message,
      revision: 2,
      photo: { url: null, deletedAt: "2026-12-02T00:00:00Z" },
    };
    const calls = [];
    const api = createLoader({
      "react-native": { Platform: { OS: platform } },
      "expo-file-system": {},
      "../api": {
        request: async (...args) => {
          calls.push(args);
          return reply;
        },
      },
    })("src/services/api/chat/chatPhotoApi.js");
    assert.ok((await api.deleteChatPhoto("15", message.id)).photo.deletedAt);
    assert.equal(calls[0][0], `/api/chat/rooms/15/messages/${message.id}/photo`);
    assert.equal(calls[0][2].method, "DELETE");
    reply = { ...reply, id: 7 };
    await assert.rejects(api.deleteChatPhoto("15", message.id));
    reply = { type: "image/jpeg", size: 4 };
    assert.equal((await api.getChatPhoto("15", message.id)).type, "image/jpeg");
    assert.equal(calls.at(-1)[2].responseType, platform === "web" ? "blob" : "bytes");
    reply = { type: "image/svg+xml", size: 4 };
    await assert.rejects(api.getChatPhoto("15", message.id));
  });
}
