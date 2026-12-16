const createLoader = require("../tests/helpers/load-module.cjs");
const profile = {
  id: 7,
  email: "private@school.example",
  name: "실명",
  nickname: "별명",
  avatarId: "heart",
  introduction: "소개",
  completedErrandCount: 3,
  communityPostCount: 0,
  recruitingErrands: {
    content: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
    hasNext: false,
  },
};
const setup = (response = profile) => {
  const request = jest.fn(async () => response);
  return { request, api: createLoader({ "./api": { request } })("src/services/api/mypageApi.js") };
};
test("profile preserves avatars introduction and authoritative activity counts", async () => {
  const { api } = setup();
  expect(await api.getMyProfile()).toMatchObject({
    avatarId: "heart",
    introduction: "소개",
    completedErrandCount: 3,
    communityPostCount: 0,
  });
});
test("patch supports explicit introduction deletion and omits protected fields and nulls", async () => {
  const { api, request } = setup();
  request.mockResolvedValueOnce({ ...profile, avatarId: "clover", introduction: "" });
  await api.updateProfile(
    { avatarId: "clover", introduction: "", nickname: null, email: "attack", grade: "ADMIN" },
    "token"
  );
  expect(request).toHaveBeenCalledWith("/api/users/me", "token", {
    method: "PATCH",
    body: { avatarId: "clover", introduction: "" },
  });
  request.mockResolvedValueOnce({ ...profile, introduction: "x".repeat(500) });
  await api.updateProfile({ introduction: "x".repeat(500) });
});
test.each([
  {},
  { avatarId: "bad" },
  { introduction: "x".repeat(501) },
  { nickname: " " },
  { nickname: "x".repeat(31) },
])("rejects invalid edits before HTTP %j", async fields => {
  const { api, request } = setup();
  await expect(api.updateProfile(fields)).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});
test("public profile uses authenticated paged endpoint without exposing private fields", async () => {
  const { api, request } = setup();
  const controller = new AbortController();
  const result = await api.getPublicProfile(7, {}, "token", controller.signal);
  expect(request).toHaveBeenCalledWith("/api/users/7/profile", "token", {
    query: { page: 0, size: 20 },
    signal: controller.signal,
    json: expect.objectContaining({ parse: expect.any(Function) }),
  });
  expect(result).not.toHaveProperty("email");
  expect(result).not.toHaveProperty("name");
  expect(result.recruitingErrands.content).toEqual([]);
  await expect(api.getPublicProfile(0)).rejects.toThrow();
  await expect(api.getPublicProfile(7, { size: 101 })).rejects.toThrow();
});
test("rejects mismatched identity and page responses", async () => {
  for (const response of [
    { ...profile, id: 8 },
    { ...profile, recruitingErrands: { ...profile.recruitingErrands, page: 1 } },
  ]) {
    await expect(setup(response).api.getPublicProfile(7)).rejects.toThrow();
  }
});

test("optional fields do not prevent session recovery or public profile display", async () => {
  const { api } = setup({
    ...profile,
    avatarId: "future-avatar",
    introduction: 3,
    completedErrandCount: -1,
  });
  const fields = {
    id: 7,
    avatarId: "future-avatar",
    introduction: "",
    completedErrandCount: null,
    communityPostCount: 0,
  };
  expect(await api.getMyProfile()).toMatchObject(fields);
  expect(await api.getPublicProfile(7)).toMatchObject(fields);
});

test("public profile preserves large wire IDs and verifies the selected member", async () => {
  const id = "9007199254740993";
  const { api, request } = setup();
  request.mockImplementationOnce(async (_path, _token, { json }) =>
    json.parse(JSON.stringify(profile).replace('"id":7', `"id":${id}`))
  );
  expect((await api.getPublicProfile(id)).id).toBe(id);
  expect(request.mock.calls[0][0]).toBe(`/api/users/${id}/profile`);
  await expect(api.getPublicProfile("9007199254740994")).rejects.toThrow();
});
