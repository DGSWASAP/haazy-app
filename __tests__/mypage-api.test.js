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
              requesterId: 10,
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
              requesterId: 10,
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
    expect(profile.points).toBe(500); // 1000 - 500
    expect(profile.errandsCount).toBe(1);
    expect(profile.postsCount).toBe(0);
    expect(requests.some(r => r.path === "/api/users/me")).toBe(true);
  });

  test("getMyProfile correctly calculates points, errandsCount, and postsCount from APIs", async () => {
    const customLoad = createLoader({
      "./api": {
        request: async path => {
          if (path === "/api/users/me") {
            return { id: 7, name: "홍길동", email: "hong@test.com", grade: "GOLD" };
          }
          if (path === "/api/points/me/transactions") {
            return { content: [{ amount: 2000 }, { amount: -300 }] };
          }
          if (path === "/api/errands/me/history") {
            return { totalElements: 12 };
          }
          return null;
        },
      },
      "./community/communityApi": {
        listPosts: async () => [{ authorId: 7 }, { authorId: 7 }, { authorId: 99 }],
      },
      "src/services/userStatsCache.js": { setCachedUserStats: async () => {} },
    });

    const customApi = customLoad("src/services/api/mypageApi.js");
    const profile = await customApi.getMyProfile("valid-token");
    expect(profile.name).toBe("홍길동");
    expect(profile.tier).toBe("골드");
    expect(profile.points).toBe(1700); // 2000 - 300
    expect(profile.errandsCount).toBe(12); // totalElements: 12
    expect(profile.postsCount).toBe(2); // authorId: 7인 글 2개
  });

  test("getMyPointTransactions requests /api/points/me/transactions", async () => {
    const items = await api.getMyPointTransactions({ page: 0, size: 20 }, "token-123");
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBe(2);
    expect(items[0].type).toBe("spend");
    expect(items[1].type).toBe("earn");
    expect(requests.some(r => r.path === "/api/points/me/transactions")).toBe(true);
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
