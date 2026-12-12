const test = require("node:test");
const assert = require("node:assert/strict");
const load = require("./helpers/load-module.cjs");
const inquiry = { id: 1, title: "문의", content: "내용", status: "OPEN", answer: "기존 답변" };
const summary = {
  report: {
    id: 2,
    targetType: "COMMUNITY_POST",
    targetId: 3,
    reason: "신고 사유",
    status: "PENDING",
  },
  reporterId: 1,
  resolutionNote: null,
};
test("report list, detail, processing and chat use exact signed 64-bit IDs", async () => {
  const reportId = "9007199254740995";
  const targetId = "9007199254740993";
  const large = {
    ...summary,
    report: { ...summary.report, id: reportId, targetType: "CHAT_MESSAGE", targetId },
  };
  const calls = [];
  const api = load({
    "../api": {
      request: async (path, token, options) => {
        calls.push(path);
        const value =
          path === "/api/admin/reports"
            ? { content: [large], page: 0, size: 20, totalPages: 1, totalElements: 1 }
            : path.endsWith("/messages")
              ? { content: [], page: 0, size: 20, totalPages: 0, totalElements: 0, hasNext: false }
              : options.method === "PATCH"
                ? large
                : { summary: large, target: { available: true, text: "신고 메시지" } };
        const wire = JSON.stringify(value)
          .replace(`"${reportId}"`, reportId)
          .replace(`"${targetId}"`, targetId);
        return options.json.parse(wire);
      },
    },
  })("src/services/api/admin/supportApi.js");
  const [reported] = (await api.listAdminReports()).content;
  assert.equal(reported.id, reportId);
  assert.equal(reported.targetId, targetId);
  assert.equal((await api.getAdminReport(reported.id)).targetId, targetId);
  assert.equal(
    (await api.processReport(reported.id, { status: "RESOLVED", resolutionNote: "확인" })).id,
    reportId
  );
  assert.deepEqual((await api.listReportMessages(reported.id, 0)).content, []);
  await assert.rejects(() => api.getAdminReport(Number(reportId)));
  assert.deepEqual(calls, [
    "/api/admin/reports",
    `/api/admin/reports/${reportId}`,
    `/api/admin/reports/${reportId}`,
    `/api/admin/reports/${reportId}/messages`,
  ]);
});
function setup(response) {
  const calls = [];
  const api = load({
    "../api": {
      request: async (...args) => {
        calls.push(args);
        return response;
      },
    },
  })("src/services/api/admin/supportApi.js");
  return { api, calls };
}
test("reads real report nesting and inquiry pagination with token and signal", async () => {
  const signal = new AbortController().signal;
  const { api, calls } = setup({
    content: [summary],
    page: 1,
    size: 20,
    totalPages: 2,
    totalElements: 21,
  });
  const page = await api.listAdminReports({ page: 1, status: "PENDING" }, "token", signal);
  assert.equal(page.content[0].id, 2);
  assert.equal(page.content[0].reason, "신고 사유");
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0].slice(0, 2))), [
    "/api/admin/reports",
    "token",
  ]);
  assert.equal(calls[0][2].signal, signal);
  const detail = setup({ summary, target: { available: false, title: null, text: null } });
  assert.equal((await detail.api.getAdminReport(2)).target.available, false);
  assert.equal(
    (
      await setup({
        content: [inquiry],
        page: 0,
        size: 20,
        totalPages: 1,
        totalElements: 1,
      }).api.listAdminInquiries()
    ).content[0].answer,
    "기존 답변"
  );
});
test("processing keeps answer and validates status length identifiers before HTTP", async () => {
  const h = setup(inquiry);
  await h.api.processInquiry(1, { status: "CLOSED", answer: " 기존 답변 " }, "token");
  assert.equal(h.calls[0][2].body.answer, "기존 답변");
  assert.equal(h.calls[0][2].method, "PATCH");
  for (const fields of [
    { status: "ANSWERED", answer: " " },
    { status: "BAD", answer: "" },
    { status: "OPEN", answer: "x".repeat(5001) },
  ])
    await assert.rejects(() => h.api.processInquiry(1, fields));
  await assert.rejects(() => h.api.processInquiry(0, { status: "OPEN", answer: "" }));
  await assert.rejects(() => h.api.listAdminReports({ size: 101 }));
  await assert.rejects(() => h.api.listAdminReports({ status: "OPEN" }));
  assert.equal(h.calls.length, 1);
  const r = setup({ ...summary, report: { ...summary.report, status: "RESOLVED" } });
  await r.api.processReport(2, { status: "RESOLVED", resolutionNote: " 확인 " }, "token");
  assert.equal(r.calls[0][2].body.resolutionNote, "확인");
  await assert.rejects(() => r.api.processReport(2, { status: "PENDING", resolutionNote: "" }));
  await assert.rejects(() =>
    r.api.processReport(2, { status: "DISMISSED", resolutionNote: "x".repeat(1001) })
  );
  assert.equal(r.calls.length, 1);
});
test("rejects malformed pages details and mismatched response IDs", async () => {
  await assert.rejects(() =>
    setup({
      content: [],
      page: 1,
      size: 20,
      totalPages: 1,
      totalElements: 0,
    }).api.listAdminInquiries()
  );
  await assert.rejects(() => setup({ ...inquiry, id: 4 }).api.getAdminInquiry(1));
  await assert.rejects(() =>
    setup({ summary, target: { available: true, text: 5 } }).api.getAdminReport(2)
  );
  await assert.rejects(() => setup({ ...inquiry, status: "UNKNOWN" }).api.getAdminInquiry(1));
});

test("binds profile navigation to the report subject and preserves 64-bit message and sender IDs", async () => {
  const sender = { id: "9007199254740993", nickname: "하늘", avatarId: "leaf" };
  const report = { ...summary, targetAuthorId: sender.id, targetAuthor: sender };
  const target = { available: true };
  assert.deepEqual(
    JSON.parse(
      JSON.stringify((await setup({ summary: report, target }).api.getAdminReport(2)).targetAuthor)
    ),
    sender
  );
  await assert.rejects(() =>
    setup({
      summary: { ...report, targetAuthorId: 8 },
      target,
    }).api.getAdminReport(2)
  );
  const message = {
    id: "9007199254740995",
    sender,
    kind: "TEXT",
    content: "확인",
    createdAt: "2026-12-11T10:00:00",
    photoAvailable: false,
  };
  const { api, calls } = setup({
    page: 1,
    size: 20,
    totalPages: 2,
    totalElements: 21,
    hasNext: false,
    content: [message],
  });
  const signal = new AbortController().signal;
  const result = await api.listReportMessages(2, 1, signal);
  assert.equal(calls[0][0], "/api/admin/reports/2/messages");
  assert.equal(calls[0][2].query.page, 1);
  assert.equal(calls[0][2].signal, signal);
  assert.equal(result.content[0].id, message.id);
  assert.equal(result.content[0].sender.id, sender.id);
  await assert.rejects(() => api.listReportMessages(2, 0, signal));
});
