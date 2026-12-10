import { ApiError, request } from "./api";
import { isAvailableErrand, listErrands, normalizeErrandList } from "./errandApi";
import { normalizePost } from "./communityApi";

const asArray = value => Array.isArray(value) ? value : [];

function normalizeHomeErrands(values) {
  return asArray(values)
    .map(value => {
      const errand = normalizeErrandList([value])[0];
      if (!errand) return null;
      const rank = Number(value.hotScore ?? value.popularityScore ?? value.viewCount ?? 0);
      return { ...errand, rank };
    })
    .filter(Boolean);
}

function normalizeLostPosts(values) {
  return asArray(values).map(value => {
    try {
      const post = normalizePost(value);
      return {
        id: post.id,
        title: post.title,
        points: "",
        from: post.name,
        imageUrl: post.imageUrl,
        createdAt: value.createdAt || "",
      };
    } catch {
      return null;
    }
  }).filter(Boolean);
}

/**
 * GET /api/home/feed returns separately ranked hot errands, open errands, and
 * current lost-and-found posts. This keeps the home sections data-driven and
 * prevents general community posts from appearing as lost items.
 */
export async function getHomeFeed(signal) {
  try {
    const response = await request("/api/home/feed", undefined, { signal });
    return {
      hot: normalizeHomeErrands(response?.hotErrands),
      open: normalizeHomeErrands(response?.openErrands),
      lost: normalizeLostPosts(response?.lostFoundPosts),
    };
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
  }

  // Compatibility path while the aggregate home endpoint is being added.
  const legacy = normalizeErrandList(await listErrands({ page: 0, size: 100 }, undefined, signal))
    .filter(isAvailableErrand);
  const hot = [...legacy].sort((a, b) => {
    const score = value => Number(value.raw?.hotScore ?? value.raw?.popularityScore ?? value.raw?.viewCount ?? 0);
    return score(b) - score(a);
  });
  return {
    hot: hot.slice(0, 3),
    open: legacy.slice(0, 3),
    lost: [],
  };
}
