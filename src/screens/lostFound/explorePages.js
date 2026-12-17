function chronologicalKey({ createdAt }) {
  if (typeof createdAt !== "string") return 0n;
  const fraction = /\.\d{3}(\d{1,6})(?=Z|[+-]\d{2}:?\d{2}|$)/i.exec(createdAt);
  const milliseconds = Date.parse(
    fraction ? createdAt.replace(fraction[0], fraction[0].slice(0, 4)) : createdAt
  );
  if (!Number.isFinite(milliseconds)) return 0n;
  // Date.parse normalizes the time zone but only preserves the first three fractional digits.
  return BigInt(milliseconds) * 1_000_000n + BigInt((fraction?.[1] ?? "").padEnd(6, "0"));
}

const initial = { page: 0, hasMore: false, failure: null };
export const emptyBoards = { errand: initial, lost: initial, rows: new Map() };

function clearRows(rows, board) {
  for (const [id, row] of rows) if (row.item.board === board) rows.delete(id);
}

function mergePage(rows, previous, board, result, page) {
  if (result.status === "rejected") {
    const error = result.reason;
    const denied = [401, 403, 404].includes(error?.status);
    if (denied) clearRows(rows, board);
    return {
      ...(denied ? initial : previous),
      failure: { error, action: board, page: denied ? 0 : page },
    };
  }
  if (!result.value) return previous;
  const { items, hasMore } = result.value;
  if (page === 0) clearRows(rows, board);
  if (page > 0 && hasMore && items.every(item => rows.has(`${board}-${item.id}`))) {
    const error = new Error("목록의 다음 페이지를 확인하지 못했습니다.");
    return { ...previous, failure: { error, action: board, page } };
  }
  const offset = new Date().getTimezoneOffset();
  for (const item of items) {
    const id = `${board}-${item.id}`;
    rows.set(id, { item: { ...item, board }, offset, key: chronologicalKey(item) });
  }
  return { page, hasMore, failure: null };
}

export function mergeBoards(current, results, page) {
  const rows = new Map(current.rows);
  const errand = mergePage(rows, current.errand, "errand", results.errand, page);
  const lost = mergePage(rows, current.lost, "lost", results.lost, page);
  return { errand, lost, rows };
}

function nextBoard({ errand, lost }, boundary) {
  if (!errand.hasMore) return lost.hasMore ? "lost" : null;
  if (!lost.hasMore) return "errand";
  return boundary.lost > boundary.errand ? "lost" : "errand";
}

// Both APIs return newest first. Buffer older rows until the other board has passed their date.
export function boardView(boards, offset = new Date().getTimezoneOffset()) {
  const boundary = { errand: null, lost: null };
  const ordered = [];
  for (const row of boards.rows.values()) {
    const { item } = row;
    // Offset-less server timestamps follow the device time zone even when it changes mid-list.
    const key = row.offset === offset ? row.key : chronologicalKey(item);
    if (boundary[item.board] === null || key < boundary[item.board]) boundary[item.board] = key;
    ordered.push({ item, key });
  }
  const items = ordered
    .filter(({ item, key }) => {
      const other = item.board === "errand" ? "lost" : "errand";
      return !boards[other].hasMore || (boundary[other] !== null && key >= boundary[other]);
    })
    .sort((a, b) => Number(b.key - a.key))
    .map(row => row.item);
  return { items, next: nextBoard(boards, boundary) };
}
