const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

function harness(platform, { granted = true, version = 34, globals = {} } = {}) {
  const steps = [];
  const photo = { bytes: Uint8Array.of(1, 2), close: () => steps.push("close") };
  class File {
    constructor(cache, name) {
      this.uri = `${cache}/${name}`;
    }
    create() {
      this.exists = true;
      steps.push("create");
    }
    write(bytes) {
      steps.push(["write", [...bytes]]);
    }
    delete() {
      this.exists = false;
      steps.push("delete");
    }
  }
  const load = createLoader(
    {
      "react-native": { Platform: { OS: platform, Version: version } },
      "expo-modules-core": { uuid: { v4: () => "temp-id" } },
      "expo-file-system": { File, Paths: { cache: "file:///cache" } },
      "expo-media-library": {
        Asset: { create: async uri => steps.push(["gallery", uri]) },
      },
      "expo-media-library/legacy": {
        requestPermissionsAsync: async (writeOnly, kinds) => {
          steps.push(["permission", writeOnly, [...kinds]]);
          return { granted };
        },
        saveToLibraryAsync: async uri => steps.push(["gallery", uri]),
      },
      "./chatPhotoApi": {
        getChatPhoto: async (room, message) => {
          steps.push(["fetch", room, message]);
          return photo;
        },
      },
    },
    globals
  );
  return { save: load("src/services/api/chat/chatPhotoSave.js").saveChatPhoto, steps, photo };
}

const download = h => h.save("12", "42", new AbortController().signal);

test("native saves only the selected authenticated photo, with add-only permission on iOS", async () => {
  for (const [platform, version] of [
    ["ios", 18],
    ["android", 34],
    ["android", 29],
  ]) {
    const h = harness(platform, { version });
    await download(h);
    assert.deepEqual(h.steps, [
      ...(platform === "ios" || version < 30 ? [["permission", true, ["photo"]]] : []),
      ["fetch", "12", "42"],
      "create",
      ["write", [1, 2]],
      ["gallery", "file:///cache/haazy-chat-temp-id.jpg"],
      "delete",
    ]);
  }
  const denied = harness("ios", { granted: false });
  await assert.rejects(() => download(denied), /사진 추가 권한/);
  assert.deepEqual(denied.steps, [["permission", true, ["photo"]]]);
});

test("web downloads a blob with the photo name and releases the temporary URL", async () => {
  const steps = [];
  let finish;
  const link = {
    click() {
      steps.push([this.href, this.download]);
    },
    remove() {
      steps.push("remove");
    },
  };
  const h = harness("web", {
    globals: {
      document: { createElement: () => link, body: { appendChild() {} } },
      URL: {
        createObjectURL: value => {
          assert.equal(value, h.photo);
          return "blob:photo";
        },
        revokeObjectURL: value => steps.push(value),
      },
      setTimeout: callback => {
        finish = callback;
      },
    },
  });
  await download(h);
  assert.deepEqual(steps, [["blob:photo", "haazy-chat-42.jpg"], "remove"]);
  finish();
  assert.equal(steps.at(-1), "blob:photo");
  assert.deepEqual(h.steps, [["fetch", "12", "42"], "close"]);
});
