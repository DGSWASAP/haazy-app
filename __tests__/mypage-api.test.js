const createLoader = require("../tests/helpers/load-module.cjs");

describe("Swagger MyPage & Errands & Points API integration", () => {
  const requests = [];
  const apiMock = {
    request: async (path, token, options = {}) => {
      requests.push({ path, token, ...options });
      if (path === "/api/users/me") {
        return {
          id: 1,
          email: "test@example.com",
          name: "테스트",
          nickname: "별명",
          grade: "SILVER",
          createdAt: "2026-11-03T10:00:00Z",
        };
      }
      if (path === "/api/points/me/transactions") {
        return {
          number: 0,
          totalPages: 1,
          content: [
            {
              id: 2,
              amount: -500,
              description: "포인트 사용",
              createdAt: "2026-11-03T17:30:00",
            },
            {
              id: 1,
              amount: 1000,
              description: "심부름 보상",
              createdAt: "2026-11-03T16:00:00",
            },
          ],
        };
      }
      if (path === "/api/errands/me/history") {
        return {
          content: [
            {
              id: 15,
              requesterId: 1,
              performerId: null,
              categoryId: 1,
              title: "편의점 물품 배달",
              content: "기숙사로 배달 부탁드려요.",
              price: 2000,
              status: "MATCHING",
              createdAt: "2026-11-03T17:00:00",
            },
          ],
        };
      }
      if (path === "/api/errands/me") {
        return {
          content: [
            {
              id: 1,
              requesterId: 1,
              performerId: null,
              categoryId: 2,
              title: "과제 프린트 출력",
              content: "강의실 앞 전달",
              price: 1500,
              status: "IN_PROGRESS",
              createdAt: "2026-11-03T15:00:00",
            },
          ],
        };
      }
      if (path === "/api/users/me/password") {
        return null;
      }
      if (path === "/auth/user/logout") {
        return { message: "로그아웃 완료" };
      }
      return null;
    },
  };

  const load = createLoader({
    "./api": apiMock,
    "@services/api/api": apiMock,
    "src/services/api/api.js": apiMock,
    "src/services/userStatsCache.js": {
      setCachedUserStats: async () => {},
    },
    "./community/communityApi": {
      listPosts: async () => [],
    },
  });

  const api = load("src/services/api/mypageApi.js");

  beforeEach(() => {
    requests.length = 0;
  });

  test("getMyProfile requests /api/users/me", async () => {
    const profile = await api.getMyProfile("token-123");
    expect(profile.name).toBe("테스트");
    expect(profile.email).toBe("test@example.com");
    expect(profile.tier).toBe("실버");
    expect(profile).not.toHaveProperty("points");
    expect(profile).not.toHaveProperty("errandsCount");
    expect(profile).not.toHaveProperty("postsCount");
    expect(requests.map(request => request.path)).toEqual(["/api/users/me"]);
  });

  test("profile_error_is_not_fake_user_and_invalid_identity_is_rejected", async () => {
    const failure = Object.assign(new Error("unauthorized"), { status: 401 });
    const rejected = createLoader({
      "./api": {
        request: async () => {
          throw failure;
        },
      },
    })("src/services/api/mypageApi.js");
    await expect(rejected.getMyProfile("expired")).rejects.toBe(failure);
    for (const id of [undefined, 0, -1, "1", Number.MAX_SAFE_INTEGER + 1]) {
      const invalid = createLoader({
        "./api": { request: async () => ({ id, nickname: "별명", email: "test@example.com" }) },
      })("src/services/api/mypageApi.js");
      await expect(invalid.getMyProfile("token")).rejects.toThrow();
    }
  });

  test("getMyPointTransactions requests /api/points/me/transactions", async () => {
    const items = await api.getMyPointTransactions({ page: 0, size: 20 }, "token-123");
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBe(2);
    expect(items[0].type).toBe("spend");
    expect(items[1].type).toBe("earn");
    expect(requests.some(r => r.path === "/api/points/me/transactions")).toBe(true);
  });

  test("point_history_failure_is_rejected_instead_of_undefined", async () => {
    const failure = new Error("offline");
    const failedApi = createLoader({
      "./api": {
        request: async () => {
          throw failure;
        },
      },
    })("src/services/api/mypageApi.js");
    await expect(failedApi.getPointHistory()).rejects.toBe(failure);
  });

  test("my_posts_excludes_other_authors_and_never_invents_a_fallback_post", async () => {
    let posts = [
      { id: "1", authorId: 1 },
      { id: "2", authorId: 2 },
      { id: "3", authorId: 1 },
    ];
    let failure;
    const ownApi = createLoader({
      "./api": apiMock,
      "./community/communityApi": {
        listPosts: async () => {
          if (failure) throw failure;
          return posts;
        },
      },
    })("src/services/api/mypageApi.js");
    expect((await ownApi.getMyPosts("token")).map(post => post.id)).toEqual(["1", "3"]);
    posts = [];
    expect(await ownApi.getMyPosts("token")).toEqual([]);
    failure = new Error("offline");
    await expect(ownApi.getMyPosts("token")).rejects.toBe(failure);
  });

  test("getMyErrandsHistory requests /api/errands/me/history", async () => {
    const items = await api.getMyErrandsHistory({ page: 0, size: 20 }, "token-123");
    expect(Array.isArray(items)).toBe(true);
    expect(items[0].title).toBe("편의점 물품 배달");
    expect(requests.some(r => r.path === "/api/errands/me/history")).toBe(true);
  });

  test("getMyErrands requests /api/errands/me", async () => {
    const items = await api.getMyErrands({ page: 0, size: 20 }, "token-123");
    expect(Array.isArray(items)).toBe(true);
    expect(items[0].title).toBe("과제 프린트 출력");
    expect(requests.some(r => r.path === "/api/errands/me")).toBe(true);
  });

  test("changePassword sends PATCH to /api/users/me/password", async () => {
    await api.changePassword(
      { currentPassword: "OldPassword1!", newPassword: "NewPassword1!" },
      "token-123"
    );
    const req = requests.find(r => r.path === "/api/users/me/password");
    expect(req).toBeDefined();
    expect(req.method).toBe("PATCH");
    expect(req.body.currentPassword).toBe("OldPassword1!");
    expect(req.body.newPassword).toBe("NewPassword1!");
  });

  test("logoutUser sends POST to /auth/user/logout", async () => {
    await api.logoutUser({ refreshToken: "refresh-token-abc" }, "token-123");
    const req = requests.find(r => r.path === "/auth/user/logout");
    expect(req).toBeDefined();
    expect(req.method).toBe("POST");
    expect(req.body.refreshToken).toBe("refresh-token-abc");
    expect(req.authenticated).toBe(false);
  });
});

test("point_history_page_preserves_server_pagination_and_never_sums_balance", async () => {
  const request = jest.fn(async () => ({
    content: [{ id: 1, amount: 100 }],
    number: 1,
    totalPages: 3,
  }));
  const api = createLoader({ "./api": { request } })("src/services/api/mypageApi.js");
  const result = await api.listMyPointTransactions({ page: 1, size: 20 }, "token");
  expect(result.number).toBe(1);
  expect(result.totalPages).toBe(3);
  expect(result.content[0].balance).toBeNull();
  expect(request.mock.calls[0][2].query).toEqual({ page: 1, size: 20 });
  await expect(api.listMyPointTransactions({ page: -1 })).rejects.toThrow();
  const arrayApi = createLoader({ "./api": { request: async () => [] } })(
    "src/services/api/mypageApi.js"
  );
  expect(await arrayApi.listMyPointTransactions()).toEqual({
    content: [],
    number: 0,
    totalPages: 1,
  });
});

test("password_change_validates_published_policy_and_utf8_bytes_before_http", async () => {
  const request = jest.fn(async () => null);
  const api = createLoader({ "./api": { request } })("src/services/api/mypageApi.js");
  const invalid = [
    null,
    undefined,
    "short1!",
    "a".repeat(73) + "1!",
    "NoDigits!!",
    "NoSymbols12",
    "Ab1!" + "한".repeat(23),
    "Ab1!\ud800abcd",
  ];
  for (const newPassword of invalid) {
    await expect(async () =>
      api.changePassword({ currentPassword: "OldPass1!", newPassword }, "token")
    ).rejects.toThrow();
  }
  for (const currentPassword of [undefined, "", "a".repeat(73)]) {
    await expect(async () =>
      api.changePassword({ currentPassword, newPassword: "NewPass2!" }, "token")
    ).rejects.toThrow();
  }
  expect(request).not.toHaveBeenCalled();
  const fields = { currentPassword: " Current1! ", newPassword: "Ab1!" + "한".repeat(22) + "aa" };
  await api.changePassword(fields, "token");
  expect(request.mock.calls[0]).toEqual([
    "/api/users/me/password",
    "token",
    { method: "PATCH", body: fields },
  ]);
});

test.each([0, 3800, -5])(
  "profile preserves server pointBalance exactly (%s)",
  async pointBalance => {
    const profile = { id: 1, email: "fixture@dgsw.hs.kr", nickname: "별명", pointBalance };
    const api = createLoader({ "./api": { request: async () => profile } })(
      "src/services/api/mypageApi.js"
    );
    expect((await api.getMyProfile()).pointBalance).toBe(pointBalance);
    expect((await api.updateProfile({ nickname: "별명" })).pointBalance).toBe(pointBalance);
  }
);
test.each(["100", NaN, Infinity, 1.2, Number.MAX_SAFE_INTEGER + 1])(
  "invalid server balance is rejected (%s)",
  async pointBalance => {
    const api = createLoader({
      "./api": {
        request: async () => ({
          id: 1,
          email: "fixture@dgsw.hs.kr",
          nickname: "별명",
          pointBalance,
        }),
      },
    })("src/services/api/mypageApi.js");
    await expect(api.getMyProfile()).rejects.toThrow();
  }
);
