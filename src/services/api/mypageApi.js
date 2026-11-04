import { setCachedUserStats } from "../userStatsCache";
import { request } from "./api";
import { listPosts } from "./community/communityApi";

/**
 * 1. 마이페이지 내 정보 조회 (GET /api/users/me)
 */
export async function getMyProfile(token, signal) {
  try {
    const res = await request("/api/users/me", token, { signal });
    if (res && res.email) {
      let points = 0;
      let errandsCount = 0;
      let postsCount = 0;

      // 1) 포인트 거래 내역, 2) 심부름 내역, 3) 작성한 커뮤니티 글 병렬 집계
      const [pointsRes, errandsRes, postsRes] = await Promise.allSettled([
        request("/api/points/me/transactions", token, { query: { page: 0, size: 100 }, signal }),
        request("/api/errands/me/history", token, { query: { page: 0, size: 1 }, signal }),
        listPosts(token, signal),
      ]);

      if (pointsRes.status === "fulfilled" && pointsRes.value) {
        const txs =
          pointsRes.value.content || (Array.isArray(pointsRes.value) ? pointsRes.value : []);
        if (txs.length > 0) {
          const sum = txs.reduce((acc, tx) => acc + (Number(tx.amount) || 0), 0);
          points = Math.max(0, sum);
        }
      }

      if (errandsRes.status === "fulfilled" && errandsRes.value) {
        errandsCount = Number(
          errandsRes.value.totalElements ?? errandsRes.value.content?.length ?? 0
        );
      }

      if (postsRes.status === "fulfilled" && Array.isArray(postsRes.value)) {
        postsCount = postsRes.value.filter(p => p.authorId === res.id).length;
      }

      const profile = {
        id: res.id,
        name: res.name || "사용자",
        nickname: res.nickname || "사용자 이름",
        email: res.email,
        grade: res.grade || "BRONZE",
        tier: res.grade === "GOLD" ? "골드" : res.grade === "SILVER" ? "실버" : "브론즈",
        createdAt: res.createdAt,
        points,
        errandsCount,
        postsCount,
      };
      await setCachedUserStats(profile);
      return profile;
    }
  } catch {
    // API 연결 불가 시 기본 제공 데이터 활용
  }

  const fallbackProfile = {
    name: "박찬우",
    nickname: "찬우",
    tier: "실버",
    grade: "SILVER",
    email: "chanwoo@haazy.ac.kr",
    university: "한국대학교",
    studentId: "20231234",
    points: -1,
    errandsCount: -1,
    postsCount: -1,
  };
  await setCachedUserStats(fallbackProfile);
  return fallbackProfile;
}

/**
 * 2. 내 정보 수정 (PATCH /api/users/me)
 * name, nickname 중 변경할 값만 전달
 */
export async function updateProfile({ name, nickname } = {}, token) {
  const body = {};
  if (typeof name === "string" && name.trim()) body.name = name.trim();
  if (typeof nickname === "string" && nickname.trim()) body.nickname = nickname.trim();
  return request("/api/users/me", token, { method: "PATCH", body });
}

/**
 * 3. 내 비밀번호 변경 (PATCH /api/users/me/password)
 * currentPassword, newPassword 전달
 */
export async function changePassword({ currentPassword, newPassword }, token) {
  return request("/api/users/me/password", token, {
    method: "PATCH",
    body: { currentPassword, newPassword },
  });
}

/**
 * 4. 로그아웃 (POST /auth/user/logout)
 */
export async function logoutUser({ refreshToken = "" } = {}, token) {
  try {
    return await request("/auth/user/logout", token, {
      method: "POST",
      body: { refreshToken },
    });
  } catch {
    return null;
  }
}

/**
 * 5. 내 포인트 거래 내역 조회 (GET /api/points/me/transactions)
 * Swagger 설명: 내 포인트 거래를 최신순으로 반환. amount가 양수면 적립, 음수면 차감.
 */
export async function getMyPointTransactions({ page = 0, size = 20 } = {}, token, signal) {
  try {
    const res = await request("/api/points/me/transactions", token, {
      query: { page, size },
      signal,
    });
    const items = res?.content || (Array.isArray(res) ? res : []);
    if (items.length > 0) {
      return items.map(item => ({
        id: String(item.id),
        title: item.description || (item.amount > 0 ? "포인트 적립" : "포인트 사용"),
        type: item.amount > 0 ? "earn" : "spend",
        amount: item.amount,
        balance: item.balance ?? undefined,
        date: item.createdAt
          ? new Date(item.createdAt).toLocaleString("ko-KR", {
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "2026.11.03",
        createdAt: item.createdAt,
      }));
    } else return [];
  } catch {
    console.log("points error");

    // API 연결 불가 시 기본 제공 데이터 활용
  }
}

// 하위 호환 별칭
export const getPointHistory = getMyPointTransactions;

/**
 * 6. 내 심부름 내역 (GET /api/errands/me/history)
 * Swagger 설명: 내가 요청했거나 수행자로 지정된 심부름을 등록 최신순으로 반환.
 * requesterId는 요청자, performerId는 수행자.
 */
export async function getMyErrandsHistory({ page = 0, size = 20 } = {}, token, signal) {
  try {
    const res = await request("/api/errands/me/history", token, {
      query: { page, size },
      signal,
    });
    const items = res?.content || (Array.isArray(res) ? res : []);
    if (items.length > 0) {
      return items.map(item => ({
        id: String(item.id),
        title: item.title,
        content: item.content,
        category: `카테고리 ${item.categoryId || 1}`,
        price: item.price || 0,
        status: item.status || "MATCHING",
        requesterId: item.requesterId,
        performerId: item.performerId,
        role: item.performerId ? "performed" : "requested",
        date: item.createdAt ? new Date(item.createdAt).toLocaleDateString("ko-KR") : "2026.11.03",
        createdAt: item.createdAt,
      }));
    }
    return [
      // {
      //   id: "errand-hist-1",
      //   title: "편의점에서 물 사다 주세요",
      //   content: "기숙사 입구에서 받을게요.",
      //   category: "생활/편의",
      //   price: 2000,
      //   status: "COMPLETED",
      //   role: "performed",
      //   date: "2026.11.03",
      // },
    ];
  } catch {
    // 폴백
  }
}

/**
 * 7. 내가 등록한 일 목록 조회 (GET /api/errands/me)
 * Swagger 설명: JWT 사용자가 작성/등록한 글만 최신순으로 조회.
 */
export async function getMyErrands({ page = 0, size = 20 } = {}, token, signal) {
  try {
    const res = await request("/api/errands/me", token, {
      query: { page, size },
      signal,
    });
    const items = res?.content || (Array.isArray(res) ? res : []);
    if (items.length > 0) {
      return items.map(item => ({
        id: String(item.id),
        title: item.title,
        content: item.content,
        category: `카테고리 ${item.categoryId || 1}`,
        price: item.price || 0,
        status: item.status || "IN_PROGRESS",
        requesterId: item.requesterId,
        performerId: item.performerId,
        role: "requested",
        date: item.createdAt ? new Date(item.createdAt).toLocaleDateString("ko-KR") : "2026.11.03",
        createdAt: item.createdAt,
      }));
    }
    return [
      // {
      //   id: "errand-my-1",
      //   title: "공학관 실습실 프린트물 대리 출력",
      //   content: "A4 컬러 10장 출력 부탁드립니다. 강의 시작 전까지 부탁드려요.",
      //   category: "출력/문서",
      //   price: 1500,
      //   status: "MATCHED",
      //   role: "requested",
      //   date: "2026.11.01",
      // },
    ];
  } catch {
    // 폴백
  }
}

/**
 * 8. 내가 작성한 게시글 목록 조회
 */
export async function getMyPosts(token, signal) {
  try {
    const posts = await listPosts(token, signal);
    if (Array.isArray(posts) && posts.length > 0) {
      return posts;
    }
  } catch {
    // 폴백
  }

  return [
    {
      id: "post-1",
      title: "중간고사 열람실 좌석 관련 팁 공유합니다",
      body: "제2열람실 노트북 전용석은 8시 이전에 가야 여유롭습니다. 참고하셔서 시험공부 파이팅하세요!",
      category: "정보",
      name: "박찬우",
      time: "2026.11.02",
      likesCount: 5,
      commentsCount: 3,
    },
  ];
}
