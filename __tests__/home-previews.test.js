const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function previews(check, overrides = {}) {
  let current;
  const cancelScheduledHomePages = jest.fn();
  const listErrands = jest.fn(async () => ({ content: [{ id: "1", status: "MATCHING" }] }));
  const listLostItems = jest.fn(async () => [{ id: "2", status: "SEARCHING" }]);
  const load = createLoader({
    "expo-router": { useFocusEffect: callback => React.useEffect(callback, [callback]) },
    "../services/session": { getAccessToken: async () => "token" },
    "../services/prepareHomePages": { cancelScheduledHomePages },
    "../services/api/errand/errandApi": { listErrands: overrides.listErrands || listErrands },
    "../services/api/lostFound/lostFoundApi": {
      listLostItems: overrides.listLostItems || listLostItems,
    },
  });
  const useHomePreviews = load("src/hooks/useHomePreviews.js").default;
  function Probe({ searching = false }) {
    current = useHomePreviews(searching);
    return null;
  }
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(Probe));
    });
    expect(cancelScheduledHomePages).toHaveBeenCalledTimes(1);
    await check({
      read: () => current,
      listErrands,
      listLostItems,
      search: searching => act(async () => tree.update(React.createElement(Probe, { searching }))),
    });
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
}

test("home loads existing APIs and refresh cancels the previous request", () =>
  previews(async ({ read, listErrands, listLostItems }) => {
    expect(read().errands.items).toEqual([{ id: "1", status: "MATCHING" }]);
    expect(read().lost.items).toEqual([{ id: "2", status: "SEARCHING" }]);
    const signal = listErrands.mock.calls[0][2];
    expect(listLostItems.mock.calls[0][1]).toBe(signal);
    expect(listErrands.mock.calls[0][0].reuse).toBe(true);
    expect(listLostItems.mock.calls[0][2]).toEqual({ preview: true, reuse: true });
    await act(async () => read().refresh());
    expect(signal.aborted).toBe(true);
    expect(listErrands).toHaveBeenCalledTimes(2);
    expect(listErrands.mock.calls[1][0].reuse).toBe(false);
    expect(listLostItems.mock.calls[1][2]).toEqual({ preview: true, reuse: false });
  }));

test("opening home search reads all lost pages once and closes back to a preview", () =>
  previews(async ({ search, listLostItems, read }) => {
    await search(true);
    await search(true);
    expect(listLostItems).toHaveBeenCalledTimes(2);
    expect(listLostItems.mock.calls[1][2]).toEqual({ preview: false, reuse: true });
    await act(async () => read().refresh());
    expect(listLostItems.mock.calls[2][2]).toEqual({ preview: false, reuse: false });
    await search(false);
    expect(listLostItems.mock.calls.at(-1)[2].preview).toBe(true);
  }));

test("home removes previously visible previews when their access is denied", () =>
  previews(async ({ read, listErrands, listLostItems }) => {
    expect(read().lost.items).toHaveLength(1);
    listErrands.mockRejectedValueOnce(Object.assign(new Error("로그인 필요"), { status: 401 }));
    listLostItems.mockRejectedValueOnce(Object.assign(new Error("권한 없음"), { status: 403 }));
    await act(async () => read().refresh());
    expect(read().errands.items).toEqual([]);
    expect(read().lost.items).toEqual([]);
    expect(read().lost.error).toBe("권한 없음");
  }));

test("a failed errand request does not hide successfully loaded lost items", () =>
  previews(
    ({ read }) => {
      expect(read().errands.error).toBe("심부름 연결 실패");
      expect(read().errands.loading).toBe(false);
      expect(read().lost.items).toHaveLength(1);
      expect(read().lost.error).toBe("");
    },
    {
      listErrands: async () => {
        throw new Error("심부름 연결 실패");
      },
    }
  ));

test("superseded responses cannot overwrite the latest home previews", () => {
  const requests = [];
  return previews(
    async ({ read }) => {
      let refreshing;
      await act(async () => {
        refreshing = read().refresh();
      });
      await act(async () => requests[1]({ content: [{ id: "fresh" }] }));
      await act(async () => refreshing);
      await act(async () => requests[0]({ content: [{ id: "stale" }] }));
      expect(read().errands.items.map(item => item.id)).toEqual(["fresh"]);
    },
    { listErrands: () => new Promise(resolve => requests.push(resolve)) }
  );
});
