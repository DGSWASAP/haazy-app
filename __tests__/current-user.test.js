const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

const profile = id => ({
  id,
  name: `실명${id}`,
  nickname: `별명${id}`,
  email: `${id}@school.example`,
  grade: null,
  createdAt: "2026-11-07T00:00:00Z",
});
const pending = () => {
  let resolve;
  const promise = new Promise(done => {
    resolve = done;
  });
  return { promise, resolve };
};

async function mount({
  getProfile,
  updateProfile,
  changePassword,
  clearDisplayCache,
  cacheValue = null,
  identityRender,
} = {}) {
  let snapshot = { accessToken: "a", revision: 1, identityRevision: 1 };
  let listener;
  const readCache = jest.fn(async () => cacheValue);
  const writePreview = jest.fn(async () => true);
  const load = createLoader({
    "../services/session": {
      getSession: async () => snapshot,
      subscribeSession: callback => {
        listener = callback;
        return () => {
          listener = null;
        };
      },
    },
    "../services/api/mypageApi": {
      getMyProfile: getProfile || (async () => profile(1)),
      updateProfile,
      changePassword,
    },
    "../services/userStatsCache": {
      getCachedUserStats: readCache,
      clearCachedUserStats: async () => {},
      clearDisplayCache,
      setPreviewPointsDelta: writePreview,
    },
  });
  const { CurrentUserProvider, useCurrentUser, useIdentityRevision } = load(
    "src/providers/CurrentUserProvider.js"
  );
  function IdentityConsumer() {
    identityRender(useIdentityRevision());
    return null;
  }
  let value;
  function Consumer() {
    value = useCurrentUser();
    return React.createElement("profile", {
      nickname: value.profile?.nickname,
      status: value.status,
    });
  }
  let tree;
  await act(async () => {
    tree = create(
      React.createElement(
        CurrentUserProvider,
        null,
        React.createElement(Consumer),
        identityRender && React.createElement(IdentityConsumer)
      )
    );
  });
  return {
    readCache,
    writePreview,
    get value() {
      return value;
    },
    async change(next, reason = "login") {
      await act(async () => {
        snapshot = next;
        listener?.(next?.accessToken || null, { reason });
      });
    },
    async dispose() {
      await act(async () => tree.unmount());
    },
  };
}

test.each([
  [0, 1],
  [499, 1],
  [500, 2],
  [-1, 2],
])(
  "only one immediate profile focus reuses the restore response (age %i)",
  async (age, expected) => {
    const now = jest.spyOn(Date, "now").mockReturnValue(5000);
    const getProfile = jest.fn(async () => profile(1));
    const h = await mount({ getProfile });
    try {
      now.mockReturnValue(5000 + age);
      const focus = () => h.value.refreshProfile(false, { onFocus: true });
      await act(focus);
      expect(getProfile).toHaveBeenCalledTimes(expected);
      await act(focus);
      expect(getProfile).toHaveBeenCalledTimes(expected + 1);
    } finally {
      now.mockRestore();
      await h.dispose();
    }
  }
);

test("manual reads, retries and a different account never reuse the previous restore", async () => {
  const now = jest.spyOn(Date, "now").mockReturnValue(5000);
  const getProfile = jest.fn(async token => profile(token === "a" ? 1 : 2));
  const h = await mount({ getProfile });
  try {
    await act(async () => h.value.refreshProfile());
    await act(async () => h.value.refreshProfile(false, { onFocus: true }));
    expect(getProfile).toHaveBeenCalledTimes(3);
    getProfile.mockRejectedValueOnce(new Error("오프라인"));
    await h.change({ accessToken: "b", revision: 2, identityRevision: 2 });
    expect(h.value.status).toBe("restoring");
    expect(h.value.profile).toBeNull();
    await act(async () => h.value.refreshProfile(true));
    await act(async () => h.value.refreshProfile(false, { onFocus: true }));
    expect(h.value.profile.id).toBe(2);
    expect(getProfile.mock.calls.map(([token]) => token)).toEqual(["a", "a", "a", "b", "b"]);
    await act(async () => h.value.updatePreviewPoints(50));
    await act(async () => h.value.refreshProfile(false, { onFocus: true }));
    expect(getProfile).toHaveBeenCalledTimes(6);
  } finally {
    now.mockRestore();
    await h.dispose();
  }
});

test("cache_clear_uses_verified_owner_and_rejects_after_logout", async () => {
  const clearDisplayCache = jest.fn().mockResolvedValue(undefined);
  const h = await mount({ clearDisplayCache });
  try {
    await h.value.clearLocalCache();
    expect(clearDisplayCache).toHaveBeenCalledWith(1, 1);
    await h.change(null, "logout");
    await expect(h.value.clearLocalCache()).rejects.toThrow("로그인 정보를 다시 확인해주세요.");
    expect(clearDisplayCache).toHaveBeenCalledTimes(1);
  } finally {
    await h.dispose();
  }
});

test("cache_is_opened_only_after_valid_identity_and_never_supplies_unverified_statistics", async () => {
  const request = pending();
  const h = await mount({
    getProfile: () => request.promise,
    cacheValue: { points: 9999, errandsCount: 100, previewPointsDelta: 500 },
  });
  try {
    expect(h.value.status).toBe("restoring");
    expect(h.readCache).not.toHaveBeenCalled();
    await act(async () => request.resolve(profile(1)));
    expect(h.value.profile.nickname).toBe("별명1");
    expect(h.readCache).not.toHaveBeenCalled();
    await expect(h.value.readPreviewPoints()).resolves.toBe(500);
    expect(h.readCache).toHaveBeenCalledWith(1, 1, { strict: true });
    expect(h.value.stats).toEqual({
      points: null,
      heldPoints: null,
      errandsCount: null,
      postsCount: null,
    });
  } finally {
    await h.dispose();
  }
});

test("invalid_profile_cannot_open_cache_and_error_can_be_retried", async () => {
  let invalid = true;
  const h = await mount({
    getProfile: async () => (invalid ? { ...profile(1), id: undefined } : profile(1)),
  });
  try {
    expect(h.value.profile).toBeNull();
    expect(h.value.error).toBeTruthy();
    expect(h.readCache).not.toHaveBeenCalled();
    invalid = false;
    await act(async () => h.value.refreshProfile());
    expect(h.value.status).toBe("authenticated");
    expect(h.value.profile.id).toBe(1);
  } finally {
    await h.dispose();
  }
});

test("a refresh keeps the verified member and stats until the login changes", async () => {
  let next = { ...profile(1), pointBalance: 80 };
  const h = await mount({ getProfile: async () => next });
  try {
    next = { ...profile(2), pointBalance: 120 };
    await act(async () => h.value.refreshProfile());
    expect(h.value.profile.id).toBe(1);
    expect(h.value.stats.points).toBe(80);
    expect(h.value.error).toBeTruthy();
    expect(h.readCache).not.toHaveBeenCalledWith(2, 1);

    next = { ...profile(1), pointBalance: 0 };
    await act(async () => h.value.refreshProfile());
    expect(h.value.stats.points).toBe(0);
    expect(h.value.error).toBeNull();

    next = { ...profile(2), pointBalance: 120 };
    await h.change({ accessToken: "b", revision: 2, identityRevision: 2 });
    expect(h.value.profile.id).toBe(2);
    expect(h.value.stats.points).toBe(120);
  } finally {
    await h.dispose();
  }
});

test("late_account_a_profile_cannot_replace_account_b_and_logout_clears_visible_identity", async () => {
  const first = pending();
  const h = await mount({
    getProfile: token => (token === "a" ? first.promise : Promise.resolve(profile(2))),
  });
  try {
    await h.change({ accessToken: "b", revision: 2, identityRevision: 2 });
    expect(h.value.profile.nickname).toBe("별명2");
    await act(async () => first.resolve(profile(1)));
    expect(h.value.profile.nickname).toBe("별명2");
    expect(h.readCache).not.toHaveBeenCalled();
    await expect(h.value.readPreviewPoints()).resolves.toBe(0);
    expect(h.readCache.mock.calls.map(([id]) => id)).toEqual([2]);
    await h.change(null, "logout");
    expect(h.value.status).toBe("anonymous");
    expect(h.value.profile).toBeNull();
    await expect(h.value.readPreviewPoints()).rejects.toThrow(/로그인/);
  } finally {
    await h.dispose();
  }
});

test("same_login_refresh_keeps_verified_profile_without_a_duplicate_profile_request", async () => {
  const getProfile = jest.fn(async () => profile(1));
  const h = await mount({ getProfile });
  try {
    await h.change({ accessToken: "rotated", revision: 2, identityRevision: 1 }, "refresh");
    expect(h.value.status).toBe("authenticated");
    expect(h.value.profile.id).toBe(1);
    expect(getProfile).toHaveBeenCalledTimes(1);
  } finally {
    await h.dispose();
  }
});

test("successful_profile_patch_updates_shared_state_without_relying_on_another_get", async () => {
  const getProfile = jest
    .fn()
    .mockResolvedValueOnce(profile(1))
    .mockRejectedValue(new Error("offline"));
  const h = await mount({
    getProfile,
    updateProfile: async () => ({ ...profile(1), nickname: "새별명" }),
  });
  try {
    await act(async () => h.value.saveProfile({ nickname: "새별명" }));
    expect(h.value.profile.nickname).toBe("새별명");
    expect(h.value.error).toBeNull();
    expect(getProfile).toHaveBeenCalledTimes(1);
  } finally {
    await h.dispose();
  }
});

test("home and profile refresh do not wait for the point preview", async () => {
  const cached = pending();
  const h = await mount({ cacheValue: cached.promise });
  try {
    expect(h.value.status).toBe("authenticated");
    await act(async () => h.value.refreshProfile());
    expect(h.readCache).not.toHaveBeenCalled();
    const reading = h.value.readPreviewPoints();
    cached.resolve({ previewPointsDelta: 500 });
    await expect(reading).resolves.toBe(500);
  } finally {
    cached.resolve(null);
    await h.dispose();
  }
});

test("a preview requested before the same account signs in again cannot complete", async () => {
  const cached = pending();
  const h = await mount({ cacheValue: cached.promise });
  try {
    const reading = h.value.readPreviewPoints();
    await h.change({ accessToken: "b", revision: 2, identityRevision: 2 });
    cached.resolve({ previewPointsDelta: 500 });
    await expect(reading).rejects.toThrow(/로그인/);
    expect(h.value.profile.id).toBe(1);
  } finally {
    cached.resolve(null);
    await h.dispose();
  }
});

test("password_change_is_bound_to_verified_login_before_async_session_read", async () => {
  const changePassword = jest.fn(async () => null);
  const h = await mount({
    getProfile: async token => profile(token === "a" ? 1 : 2),
    changePassword,
  });
  try {
    const result = h.value.changeCurrentPassword({
      currentPassword: "Current1!",
      newPassword: "NewPass2!",
    });
    const rejection = expect(result).rejects.toThrow(/로그인/);
    await h.change({ accessToken: "b", revision: 2, identityRevision: 2 });
    await rejection;
    expect(changePassword).not.toHaveBeenCalled();
    expect(h.value.profile.id).toBe(2);
  } finally {
    await h.dispose();
  }
});
test("password_change_allows_same_login_rotation_and_propagates_server_failure", async () => {
  const failure = Object.assign(new Error("current password rejected"), { status: 400 });
  const changePassword = jest.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce(null);
  const h = await mount({ changePassword });
  try {
    await h.change({ accessToken: "rotated", revision: 2, identityRevision: 1 }, "refresh");
    const fields = { currentPassword: " Current1! ", newPassword: " NewPass2! " };
    await expect(h.value.changeCurrentPassword(fields)).rejects.toBe(failure);
    await h.value.changeCurrentPassword(fields);
    expect(changePassword).toHaveBeenCalledWith(fields, "rotated");
    expect(h.value.profile.id).toBe(1);
  } finally {
    await h.dispose();
  }
});
test("late_password_completion_cannot_confirm_for_another_login", async () => {
  const response = pending(),
    changePassword = jest.fn(() => response.promise);
  const h = await mount({
    getProfile: async token => profile(token === "a" ? 1 : 2),
    changePassword,
  });
  try {
    const result = h.value.changeCurrentPassword({
      currentPassword: "Current1!",
      newPassword: "NewPass2!",
    });
    const rejection = expect(result).rejects.toThrow(/로그인/);
    await act(async () => Promise.resolve());
    expect(changePassword).toHaveBeenCalledTimes(1);
    await h.change({ accessToken: "b", revision: 2, identityRevision: 2 });
    await act(async () => response.resolve(null));
    await rejection;
    expect(h.value.profile.id).toBe(2);
  } finally {
    await h.dispose();
  }
});

test("server balance including zero is authoritative and never includes local preview points", async () => {
  let balance = 3800;
  const h = await mount({
    getProfile: async () => ({ ...profile(1), pointBalance: balance }),
    cacheValue: { points: 99999, previewPointsDelta: 700 },
  });
  try {
    expect(h.value.stats.points).toBe(3800);
    await expect(h.value.readPreviewPoints()).resolves.toBe(700);
    balance = 0;
    await act(async () => h.value.refreshStats());
    expect(h.value.stats.points).toBe(0);
    expect(h.value.stats.errandsCount).toBeNull();
    await h.change(null, "logout");
    expect(h.value.stats.points).toBeNull();
  } finally {
    await h.dispose();
  }
});

test("late balance from another account cannot replace the current owner's balance", async () => {
  const first = pending();
  const h = await mount({
    getProfile: token =>
      token === "a" ? first.promise : Promise.resolve({ ...profile(2), pointBalance: 90 }),
  });
  try {
    await h.change({ accessToken: "b", revision: 2, identityRevision: 2 });
    await act(async () => first.resolve({ ...profile(1), pointBalance: 9999 }));
    expect(h.value.stats.points).toBe(90);
  } finally {
    await h.dispose();
  }
});

test("activity_counts_use_server_values_including_zero", async () => {
  const h = await mount({
    getProfile: async () => ({ ...profile(1), completedErrandCount: 3, communityPostCount: 0 }),
  });
  try {
    expect(h.value.stats).toMatchObject({ errandsCount: 3, postsCount: 0 });
  } finally {
    await h.dispose();
  }
});

test("updating preview points does not rerender identity subscribers or refetch the profile", async () => {
  const getProfile = jest.fn(async () => profile(1));
  const identityRender = jest.fn();
  const h = await mount({ getProfile, identityRender });
  try {
    expect(identityRender).toHaveBeenLastCalledWith(1);
    identityRender.mockClear();
    getProfile.mockClear();
    for (const amount of [10, 20, 30]) await act(async () => h.value.updatePreviewPoints(amount));
    expect(h.writePreview).toHaveBeenLastCalledWith(1, 30, 1);
    expect(getProfile).toHaveBeenCalledTimes(0);
    expect(identityRender).toHaveBeenCalledTimes(0);
    await h.change({ accessToken: "b", identityRevision: 2, revision: 2 });
    expect(identityRender).toHaveBeenLastCalledWith(2);
  } finally {
    await h.dispose();
  }
});
