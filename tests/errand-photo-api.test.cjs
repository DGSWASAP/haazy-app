const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const contract = require("./fixtures/contracts/errands.openapi.json");

const requestId = "3f1c2b9e-8a4d-4c6e-9b2f-1a2b3c4d5e6f";
const photo = { id: 3, requestId, url: "/api/errands/15/photos/3", contentType: "image/jpeg" };
const image = {
  uri: "blob:photo",
  mimeType: "image/jpeg",
  fileSize: 1024,
  width: 1000,
  height: 1000,
  file: { type: "image/jpeg", size: 1024, name: "photo.jpg" },
};

function harness(response, platform = "web") {
  const calls = [];
  const api = {
    request: async (path, token, options = {}) => {
      calls.push({ path, token, ...options });
      return response;
    },
    ApiError: Error,
  };
  const load = createLoader(
    { "../api": api, "react-native": { Platform: { OS: platform } } },
    { FormData }
  );
  return { api: load("src/services/api/errand/errandApi.js"), calls };
}

test("photo_upload_sends_documented_multipart_fields_with_retry_id", async () => {
  const { api, calls } = harness(photo);
  const saved = await api.uploadErrandPhoto(15, image, { requestId }, "token");
  const op = contract.paths["/api/errands/{errandId}/photos"].post;
  const schema = contract.components.schemas.ErrandPhotoUploadRequest;
  assert.ok(op.requestBody.content["multipart/form-data"]);
  assert.equal(calls[0].path, "/api/errands/15/photos");
  assert.equal(calls[0].method, "POST");
  assert.ok(calls[0].body instanceof FormData);
  assert.deepEqual([...calls[0].body.keys()].sort(), Object.keys(schema.properties).sort());
  assert.equal(calls[0].body.get("requestId"), requestId);
  assert.ok(calls[0].timeoutMs > 10000);
  assert.equal(saved.id, "3");
});

test("native photo view and delete use the authenticated API", async () => {
  const { api, calls } = harness(
    { bytes: Uint8Array.of(255, 216, 255), size: 3, type: "image/jpeg" },
    "ios"
  );
  assert.ok(contract.paths["/api/errands/{errandId}/photos/{photoId}"].get);
  assert.ok(contract.paths["/api/errands/{errandId}/photos/{photoId}"].delete);
  const { signal } = new AbortController();
  const source = await api.getErrandPhotoSource(photo.url, signal);
  assert.equal(source.uri, "data:image/jpeg;base64,/9j/");
  assert.equal(calls[0].path, photo.url);
  assert.equal(calls[0].responseType, "bytes");
  assert.equal(calls[0].signal, signal);
  await api.deleteErrandPhoto(15, 3, "token");
  assert.equal(calls[1].path, photo.url);
  assert.equal(calls[1].method, "DELETE");
});

test("only_photos_belonging_to_the_errand_are_shown", () => {
  const { api } = harness();
  const photos = api.getErrandPhotos({
    id: "15",
    photos: [photo, { ...photo, id: 4, url: "/api/errands/99/photos/4" }, { id: 5, url: null }],
  });
  assert.deepEqual(
    Array.from(photos, entry => entry.id),
    ["3"]
  );
  assert.equal(api.getErrandPhotos({ id: "15" }).length, 0);
});

test("invalid_photos_and_retry_ids_are_rejected_before_upload", async () => {
  const { api, calls } = harness(photo);
  const invalid = [
    { ...image, mimeType: "image/gif", file: { ...image.file, type: "image/gif" } },
    { ...image, file: { ...image.file, size: 5 * 1024 * 1024 + 1 } },
    { ...image, width: 5000, height: 4001 },
    { ...image, width: undefined },
    { ...image, height: 0 },
    { ...image, width: -100 },
    { ...image, height: 1.5 },
  ];
  for (const bad of invalid)
    await assert.rejects(() => api.uploadErrandPhoto(15, bad, { requestId }, "token"));
  await assert.rejects(() => api.uploadErrandPhoto(15, image, { requestId: "x" }, "token"));
  assert.equal(calls.length, 0);
});

test("web photo display downloads bytes with the current session before displaying them", async () => {
  const blob = new Blob(["photo"], { type: "image/jpeg" });
  const origin = "https://api.example";
  const calls = [];
  const load = createLoader(
    {
      "../../constants/api": { BASE_URL: origin },
      "../session": {
        subscribeSession: () => () => {},
        getSession: async () => ({
          accessToken: "session-token",
          revision: 1,
          identityRevision: 1,
        }),
      },
    },
    {
      fetch: async (url, options) => {
        calls.push({ url, ...options });
        return { status: 200, blob: async () => blob };
      },
      URL: {
        createObjectURL(received) {
          assert.equal(received, blob);
          return "blob:photo";
        },
      },
    }
  );
  const api = load("src/services/api/errand/errandApi.js");
  const source = await api.getErrandPhotoSource(photo.url);
  assert.equal(source.uri, "blob:photo");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, origin + photo.url);
  assert.equal(calls[0].headers.Authorization, "Bearer session-token");
  assert.equal(calls[0].redirect, "error");
});
