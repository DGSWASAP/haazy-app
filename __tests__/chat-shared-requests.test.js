/* global test, expect, jest */
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

async function cards(requests = {}) {
  const api = {
    getErrand: jest.fn(async id => ({ id, price: 100, requesterId: 12, title: "심부름" })),
    getLostItem: jest.fn(async id => ({ id, authorId: 12, title: "분실물" })),
    getPost: jest.fn(async id => ({ id, title: "게시글" })),
    getLikeCount: jest.fn(async () => ({ count: 3 })),
    listComments: jest.fn(async () => [{ id: 1 }]),
    getPublicProfile: jest.fn(async () => ({ id: 12, nickname: "글쓴이", avatarId: "star" })),
    getAccessToken: jest.fn(async () => "synthetic"),
    ...requests,
  };
  const load = createLoader({
    "expo-router": { useFocusEffect: cb => React.useEffect(cb, [cb]) },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "@services/session": api,
    "@services/api/mypageApi": api,
    "../../services/api/errand/errandApi": { ...api, getErrandPhotos: () => [] },
    "../../services/api/lostFound/lostFoundApi": api,
    "../../services/api/community/communityApi": api,
    "../community/CommunityPhoto": { default: "CommunityPhoto", __esModule: true },
    "../errand/ErrandPhoto": { ErrandPhoto: "ErrandPhoto" },
    "../lostFound/LostPhoto": { default: "LostPhoto", __esModule: true },
    "../mypage/ProfileAvatar": { default: "ProfileAvatar", __esModule: true },
  });
  const { ReadScope } = load("src/hooks/useScopedRead.js");
  const { readSharedPost } = load("src/routes/sharedPost.js");
  const Card = load("src/components/chat/SharedPostCard.js").default;
  const links = {
    errand: "심부름 공유\nhaazyrn:///features/errand-detail?id=",
    lost: "물건 공유\nhaazyrn:///features/lost-found/detail?id=",
    post: "게시글 공유\nhaazyrn:///features/home/Home?postId=",
  };
  function render(keys, scope) {
    const children = keys.map(key => {
      const [link, id = "9007199254740993"] = key.split("-");
      return React.createElement(Card, { key, shared: readSharedPost(links[link] + id) });
    });
    return React.createElement(
      scope === null ? React.Fragment : ReadScope,
      { key: scope },
      ...children
    );
  }
  let tree;
  await act(async () => {
    tree = create(render([], "1/12/20"));
  });
  return {
    ...api,
    tree,
    update: (keys, scope = "1/12/20") => act(async () => tree.update(render(keys, scope))),
    text: () => tree.root.findAllByType("Text").map(n => n.props.children),
    close: () => act(async () => tree.unmount()),
  };
}

test("같은 방·같은 게시판의 진행 중인 글과 반응·공개 프로필만 합친다", async () => {
  const h = await cards();
  const id = "9007199254740993";
  const keys = ["lost", "post", "errand"].flatMap(link => [
    link + "-" + id + "-a",
    link + "-" + id + "-b",
  ]);
  try {
    await h.update(keys);
    for (const fn of [h.getLostItem, h.getErrand, h.getPost, h.listComments, h.getLikeCount]) {
      expect(fn).toHaveBeenCalledTimes(1);
      expect(fn.mock.calls[0][0]).toBe(id);
    }
    expect(h.getAccessToken).toHaveBeenCalledTimes(1);
    expect(h.getPublicProfile).toHaveBeenCalledTimes(1);
    expect(h.text().filter(t => t === "글쓴이")).toHaveLength(4);
    expect(h.text().filter(t => t === 3)).toHaveLength(2);
    await h.update([...keys, "post-9007199254740994", "post-9007199254740995"]);
    expect(h.getPost).toHaveBeenCalledTimes(3);
    await h.update([]);
    await h.update(keys);
    expect(h.getPost).toHaveBeenCalledTimes(4);
    expect(h.getPublicProfile).toHaveBeenCalledTimes(2);
    h.getPost.mockClear();
    h.getPublicProfile.mockClear();
    await h.update(keys, null);
    expect(h.getPost).toHaveBeenCalledTimes(2);
    expect(h.getPublicProfile).toHaveBeenCalledTimes(4);
  } finally {
    await h.close();
  }
});

test("마지막 구독 취소 후 시작한 같은 키의 조회는 먼저 시작한 작업의 정리에 영향받지 않는다", async () => {
  const first = deferred(),
    next = deferred();
  const getPost = jest.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(next.promise);
  const h = await cards({ getPost });
  try {
    await h.update(["post-1-a"]);
    await h.update([]);
    await h.update(["post-1-b"]);
    await act(async () => first.resolve({ id: 1, title: "늦게 온 이전 글" }));
    await h.update(["post-1-b", "post-1-c"]);
    expect(getPost).toHaveBeenCalledTimes(2);
    expect(h.text()).not.toContain("늦게 온 이전 글");
    await act(async () => next.resolve({ id: 1, title: "현재 글" }));
    expect(h.text().filter(t => t === "현재 글")).toHaveLength(2);
  } finally {
    await h.close();
  }
});

test("카드가 사라진 후에 로그인 확인이 끝나면 공개 프로필 조회를 시작하지 않는다", async () => {
  const token = deferred();
  const h = await cards({ getAccessToken: jest.fn(() => token.promise) });
  try {
    await h.update(["lost-1", "errand-2"]);
    expect(h.getAccessToken).toHaveBeenCalledTimes(1);
    await h.update([]);
    await act(async () => token.resolve("synthetic"));
    expect(h.getPublicProfile).not.toHaveBeenCalled();
  } finally {
    await h.close();
  }
});

test("한 카드가 사라져도 나머지 카드의 작업은 계속하고 마지막 카드가 사라지면 중단한다", async () => {
  const first = deferred(),
    second = deferred();
  const getPost = jest.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const h = await cards({ getPost });
  try {
    await h.update(["post-1-a", "post-1-b"]);
    const signal = getPost.mock.calls[0][2];
    await h.update(["post-1-b"]);
    expect(signal.aborted).toBe(false);
    await act(async () =>
      first.resolve({ id: 1, title: "같은 글", likesCount: 3, commentsCount: 0 })
    );
    expect(h.text()).toContain("같은 글");
    expect(h.listComments).not.toHaveBeenCalled();
    expect(h.getLikeCount).not.toHaveBeenCalled();
    await h.update(["post-2-a", "post-2-b"]);
    await h.update([]);
    expect(getPost.mock.calls[1][2].aborted).toBe(true);
    await act(async () => second.reject(new Error("늦은 실패")));
    expect(h.text()).toEqual([]);
  } finally {
    await h.close();
  }
});

test.each(["1/12/21", "2/13/20", "2/12/20"])(
  "방이나 로그인 변경 후 같은 글의 이전 응답은 새 조회에 영향을 주지 않는다 (%s)",
  async scope => {
    const old = deferred(),
      next = deferred();
    const getPost = jest.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    const h = await cards({ getPost });
    try {
      await h.update(["post-9-a"]);
      await h.update(["post-9-a"], scope);
      expect(getPost.mock.calls[0][2].aborted).toBe(true);
      expect(getPost.mock.calls[1][2].aborted).toBe(false);
      await act(async () => old.resolve({ id: 9, title: "이전 정보" }));
      expect(h.text()).not.toContain("이전 정보");
      await h.update(["post-9-a", "post-9-b"], scope);
      expect(getPost).toHaveBeenCalledTimes(2);
      await act(async () => next.resolve({ id: 9, title: "현재 정보" }));
      expect(h.text().filter(t => t === "현재 정보")).toHaveLength(2);
      expect(h.getLikeCount).toHaveBeenCalledTimes(1);
    } finally {
      await h.close();
    }
  }
);

test("실패와 다른 ID 응답은 저장하지 않고 재진입 시 다시 읽으며 일부 반응 실패는 구분한다", async () => {
  const getPost = jest
    .fn()
    .mockRejectedValueOnce(new Error("실패"))
    .mockResolvedValueOnce({ id: 4, title: "다른 글" })
    .mockResolvedValueOnce({ id: 3, title: "재조회한 글" });
  const h = await cards({
    getPost,
    listComments: jest.fn().mockRejectedValue(new Error("댓글 실패")),
  });
  const keys = ["post-3-a", "post-3-b"];
  try {
    for (let i = 0; i < 2; i++) {
      await h.update(keys);
      expect(h.text().filter(t => t === "게시글 정보를 불러오지 못했어요.")).toHaveLength(2);
      expect(h.text()).not.toContain("다른 글");
      await h.update([]);
    }
    await h.update(keys);
    expect(getPost).toHaveBeenCalledTimes(3);
    expect(h.text().filter(t => t === "재조회한 글")).toHaveLength(2);
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "댓글 개수 미확인" })).toHaveLength(2);
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "좋아요 3개" })).toHaveLength(2);
  } finally {
    await h.close();
  }
});
