const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function mount() {
  const load = createLoader({
    "../services/requestId": { createRequestId: () => "photo-request" },
  });
  const { default: usePostPhotos } = load("src/hooks/usePostPhotos.js");
  let state, tree;
  function Form() {
    state = usePostPhotos();
    return null;
  }
  await act(async () => {
    tree = create(React.createElement(Form));
  });
  return {
    get state() {
      return state;
    },
    close: async () => act(async () => tree.unmount()),
  };
}

test.each([
  { code: "NETWORK_ERROR" },
  { code: "REQUEST_TIMEOUT" },
  { status: 0 },
  { status: 408 },
  { status: 500 },
  { status: 502 },
  { status: 200 },
  { code: "INVALID_CREATE_RESPONSE" },
  { code: "SESSION_CHANGED" },
  { name: "AbortError" },
])("uncertain creation blocks repeated requests and photo changes (%j)", async failure => {
  const h = await mount();
  let serverPosts = 0;
  const createPost = jest.fn(async () => {
    serverPosts += 1;
    throw Object.assign(new Error("응답 유실"), failure);
  });
  const upload = jest.fn();
  try {
    await act(async () => {
      await expect(h.state.saveWithPhotos(createPost, upload, () => true)).rejects.toThrow("목록");
    });
    expect(h.state.uncertain).toBe(true);
    expect(h.state.created).toBe(false);
    await act(async () => {
      await expect(h.state.saveWithPhotos(createPost, upload, () => true)).rejects.toThrow("목록");
    });
    expect(serverPosts).toBe(1);
    expect(upload).not.toHaveBeenCalled();
    expect(() => h.state.selectPhotos([{ width: 0 }])).not.toThrow();
  } finally {
    await h.close();
  }
});

test.each([
  new Error("입력 오류"),
  Object.assign(new Error("거절"), { status: 400 }),
  Object.assign(new Error("거절"), { status: 409 }),
])("definitive validation failures allow a corrected submission (%j)", async failure => {
  const h = await mount();
  const createPost = jest.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce("15");
  try {
    await act(async () => {
      await expect(h.state.saveWithPhotos(createPost, jest.fn(), () => true)).rejects.toThrow();
    });
    expect(h.state.uncertain).toBe(false);
    await act(async () => {
      expect(await h.state.saveWithPhotos(createPost, jest.fn(), () => true)).toBe(true);
    });
    expect(createPost).toHaveBeenCalledTimes(2);
  } finally {
    await h.close();
  }
});

test("a malformed successful create response also blocks recreation", async () => {
  const h = await mount();
  const createPost = jest.fn(async () => null);
  try {
    await act(async () => {
      await expect(h.state.saveWithPhotos(createPost, jest.fn(), () => true)).rejects.toThrow(
        "목록"
      );
    });
    await expect(h.state.saveWithPhotos(createPost, jest.fn(), () => true)).rejects.toThrow("목록");
    expect(createPost).toHaveBeenCalledTimes(1);
  } finally {
    await h.close();
  }
});
