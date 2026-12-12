const test = require("node:test");
const assert = require("node:assert/strict");
const load = require("./helpers/load-module.cjs");

const postId = "9007199254740993";
const actionId = "9007199254740995";
const postPath = `/api/admin/community/posts/${postId}`;
const notice = {
  id: actionId,
  postId,
  rule: "개인정보 공개 금지",
  reason: "공개 내용 확인",
  createdAt: "2026-12-11T01:00:00Z",
  restoredAt: null,
  restoreReason: null,
};
const review = { notice, hiddenBy: 2, restoredBy: null, canRestore: true };
const restored = {
  notice: { ...notice, restoredAt: "2026-12-11T02:00:00Z", restoreReason: "오인 확인" },
  hiddenBy: 2,
  restoredBy: 3,
  canRestore: false,
};
const page = content => ({
  content,
  page: 0,
  size: 20,
  totalElements: 1,
  totalPages: 1,
  hasNext: false,
});

function setup(response) {
  const calls = [];
  const api = load({
    "../api": {
      request: async (path, token, options) => {
        calls.push({ path, token, options });
        const wire = JSON.stringify(response)
          .replace(`"${actionId}"`, actionId)
          .replace(`"${postId}"`, postId);
        return options.json.parse(wire);
      },
    },
  })("src/services/api/community/moderationApi.js");
  return { api, calls };
}

test("admin and author histories follow their separate DTOs and keep 64-bit post and action IDs", async () => {
  const actor = setup(page([review]));
  const result = await actor.api.listModeration({ page: 0, postId }, "admin");
  assert.equal(result.content[0].notice.postId, postId);
  assert.equal(result.content[0].notice.id, actionId);
  assert.equal(actor.calls[0].path, "/api/admin/community/moderation");
  assert.equal(actor.calls[0].options.query.postId, postId);

  const author = setup(page([notice]));
  assert.equal((await author.api.listMyModeration({ page: 0 }, "author")).content[0].id, actionId);
  assert.equal(author.calls[0].path, "/api/users/me/community-moderation");
  assert.equal(author.calls[0].options.query.postId, undefined);
  await assert.rejects(() => actor.api.listModeration({ page: 0, postId: "1" }, "admin"));
});

test("hide and restore validate the returned action against the server contract", async () => {
  const actor = setup(review);
  const draft = {
    requestId: "00000000-0000-4000-8000-000000000001",
    rule: notice.rule,
    reason: notice.reason,
  };
  assert.equal((await actor.api.hidePost(postId, draft, "admin")).notice.id, actionId);
  assert.equal(actor.calls[0].path, `${postPath}/moderation`);
  assert.equal(actor.calls[0].options.method, "POST");
  assert.equal(actor.calls[0].options.body.requestId, draft.requestId);

  const after = setup(restored);
  const receipt = await after.api.restorePost(
    postId,
    actionId,
    restored.notice.restoreReason,
    "admin"
  );
  assert.equal(receipt.canRestore, false);
  assert.equal(after.calls[0].path, `${postPath}/moderation/${actionId}/restore`);
  assert.equal(after.calls[0].options.body.reason, restored.notice.restoreReason);
  await assert.rejects(() => after.api.restorePost(postId, "1", "오인 확인", "admin"));
  await assert.rejects(() => actor.api.restorePost(postId, actionId, "오인 확인", "admin"));
  await assert.rejects(() =>
    setup({ ...review, notice: { ...notice, postId: 1 } }).api.hidePost(postId, draft, "admin")
  );
});
