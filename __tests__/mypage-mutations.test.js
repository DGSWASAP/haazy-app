/* global test, expect, jest, afterEach */
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

const mounted = [];
afterEach(async () => {
  await act(async () => mounted.splice(0).forEach(tree => tree.unmount()));
});

function screenLoader(apiMocks, { token = "token-a", platform = "ios", confirm } = {}) {
  let focused = true;
  const alerts = jest.fn();
  const router = { back: jest.fn(), navigate: jest.fn(), push: jest.fn(), canGoBack: () => true };
  const load = createLoader(
    {
      "react-native": {
        ...Object.fromEntries(
          [
            "Text",
            "View",
            "Image",
            "Pressable",
            "ScrollView",
            "TextInput",
            "Modal",
            "ActivityIndicator",
            "KeyboardAvoidingView",
          ].map(type => [type, type])
        ),
        FlatList: props =>
          React.createElement(
            "FlatList",
            props,
            props.data.map((item, index) =>
              React.createElement(
                React.Fragment,
                { key: item.id },
                props.renderItem({ item, index })
              )
            )
          ),
        StyleSheet: { create: styles => styles },
        Platform: { OS: platform, select: values => values[platform] },
        Alert: { alert: alerts },
      },
      "expo-router": {
        useRouter: () => router,
        useFocusEffect: callback =>
          React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
      },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "@services/session": { getAccessToken: async () => token },
      ...apiMocks,
    },
    { window: { confirm } }
  );
  return {
    load,
    alerts,
    router,
    setFocused: value => {
      focused = value;
    },
  };
}

async function mountProfileEditor(updateProfile, profileOverride = {}, options = {}) {
  let profile = {
    id: 1,
    name: "테스트 사용자",
    nickname: "원래별명",
    introduction: "기존 소개",
    avatarId: "heart",
    email: "student@school.example",
    ...profileOverride,
  };
  const harness = screenLoader(
    {
      "@/providers/CurrentUserProvider": {
        useCurrentUser: () => ({
          profile,
          saveProfile: changes => updateProfile(changes, "token-a"),
        }),
      },
      "@services/api/mypageApi": {
        getMyProfile: async () => ({
          id: 1,
          name: "테스트 사용자",
          nickname: "원래별명",
          introduction: "기존 소개",
          avatarId: "heart",
          email: "student@school.example",
          grade: null,
          createdAt: "2026-11-07T00:00:00Z",
        }),
        updateProfile,
      },
    },
    options
  );
  const ProfileEdit = harness.load("app/features/mypage/profile-edit.js").default;
  let renderer;
  await act(async () => {
    renderer = create(React.createElement(ProfileEdit, { initialBio: "기존 소개" }));
  });
  mounted.push(renderer);
  return {
    ...harness,
    renderer,
    async refresh(changes) {
      profile = { ...profile, ...changes };
      await act(async () => renderer.update(React.createElement(ProfileEdit)));
    },
    async focus(value) {
      harness.setFocused(value);
      await act(async () =>
        renderer.update(React.createElement(ProfileEdit, { initialBio: "기존 소개" }))
      );
    },
  };
}

test("profile_nickname_save_uses_shared_identity_without_validating_hidden_name", async () => {
  const updateProfile = jest.fn(async () => ({}));
  const { renderer } = await mountProfileEditor(updateProfile, { name: "가" });
  await act(async () =>
    renderer.root.findByProps({ placeholder: "닉네임 입력" }).props.onChangeText("새별명")
  );
  await act(async () => saveButton(renderer).props.onPress());
  expect(updateProfile).toHaveBeenCalledWith({ nickname: "새별명" }, "token-a");
});

const saveButton = renderer => renderer.root.findByProps({ accessibilityLabel: "프로필 저장하기" });
const editNickname = (renderer, value = "새별명") =>
  act(async () =>
    renderer.root.findByProps({ placeholder: "닉네임 입력" }).props.onChangeText(value)
  );

test("profile_rejection_preserves_draft_without_success_or_navigation", async () => {
  const { renderer, alerts, router } = await mountProfileEditor(async () => {
    throw new Error("서버 오류");
  });
  await act(async () =>
    renderer.root.findByProps({ placeholder: "닉네임 입력" }).props.onChangeText("새별명")
  );
  await act(async () => saveButton(renderer).props.onPress());
  expect(alerts).toHaveBeenCalledWith(
    "저장 실패",
    "프로필 저장에 실패했습니다. 다시 시도해주세요."
  );
  expect(renderer.root.findByProps({ placeholder: "닉네임 입력" }).props.value).toBe("새별명");
  expect(
    renderer.root.findByProps({ placeholder: "나를 소개하는 한 줄을 적어주세요." }).props.value
  ).toBe("기존 소개");
  expect(router.back).not.toHaveBeenCalled();
  expect(router.navigate).not.toHaveBeenCalled();
  expect(alerts.mock.calls.some(([title]) => title === "저장 완료")).toBe(false);
});

test.each([{ code: "UNCONFIRMED_PATCH" }, { status: 200 }])(
  "an unconfirmed profile save retains the draft for another try (%p)",
  async failure => {
    const update = jest.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce({});
    const { renderer, alerts, router } = await mountProfileEditor(update);
    await editNickname(renderer);
    await act(async () => saveButton(renderer).props.onPress());
    expect(alerts).toHaveBeenCalledWith("저장 확인", expect.stringContaining("저장 결과"));
    expect(renderer.root.findByProps({ placeholder: "닉네임 입력" }).props.value).toBe("새별명");
    expect(router.back).not.toHaveBeenCalled();
    expect(saveButton(renderer).props.disabled).toBe(false);
    await act(async () => saveButton(renderer).props.onPress());
    expect(update).toHaveBeenLastCalledWith({ nickname: "새별명" }, "token-a");
    expect(alerts.mock.calls.at(-1)[0]).toBe("저장 완료");
  }
);

test("profile_pending_then_network_failure_restores_save_button", async () => {
  let rejectSave;
  const pending = new Promise((_, reject) => {
    rejectSave = reject;
  });
  const { renderer, alerts } = await mountProfileEditor(() => pending);
  await editNickname(renderer);
  let saving;
  await act(async () => {
    saving = saveButton(renderer).props.onPress();
  });
  expect(saveButton(renderer).props.disabled).toBe(true);
  expect(alerts).not.toHaveBeenCalled();
  await act(async () => {
    rejectSave(new TypeError("Network request failed"));
    await saving;
  });
  expect(saveButton(renderer).props.disabled).toBe(false);
  expect(alerts).toHaveBeenCalledWith(
    "저장 실패",
    "프로필 저장에 실패했습니다. 다시 시도해주세요."
  );
});

test.each([true, false])(
  "profile_success_navigates_only_after_confirmation (back=%s)",
  async canGoBack => {
    const { renderer, alerts, router, load } = await mountProfileEditor(async () => ({}));
    await editNickname(renderer);
    router.canGoBack = () => canGoBack;
    await act(async () => saveButton(renderer).props.onPress());
    expect(router.back).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
    const [title, , buttons] = alerts.mock.calls.at(-1);
    expect(title).toBe("저장 완료");
    buttons.find(button => button.text === "확인").onPress();
    if (canGoBack) expect(router.back).toHaveBeenCalledTimes(1);
    else expect(router.navigate).toHaveBeenCalledWith(load("src/routes/routes.js").ROUTES.MY_PAGE);
  }
);

test("profile_same_tick_save_is_sent_once_and_locks_draft", async () => {
  let resolve;
  const pending = new Promise(done => {
    resolve = done;
  });
  const updateProfile = jest.fn(() => pending);
  const { renderer } = await mountProfileEditor(updateProfile);
  await act(async () =>
    renderer.root.findByProps({ placeholder: "닉네임 입력" }).props.onChangeText("새별명")
  );
  await act(async () => {
    saveButton(renderer).props.onPress();
    saveButton(renderer).props.onPress();
  });
  expect(updateProfile).toHaveBeenCalledTimes(1);
  expect(renderer.root.findByProps({ placeholder: "닉네임 입력" }).props.editable).toBe(false);
  await act(async () => resolve({}));
});
test.each(["success", "failure"])(
  "profile_late_result_after_unmount_does_not_alert (%s)",
  async outcome => {
    let resolve, reject;
    const pending = new Promise((a, b) => {
      resolve = a;
      reject = b;
    });
    const { renderer, alerts, router } = await mountProfileEditor(() => pending);
    await editNickname(renderer);
    let saving;
    await act(async () => {
      saving = saveButton(renderer).props.onPress();
    });
    await act(async () => renderer.unmount());
    mounted.splice(mounted.indexOf(renderer), 1);
    await act(async () => {
      if (outcome === "success") resolve({});
      else reject(new Error("offline"));
      await saving;
    });
    expect(alerts).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  }
);
test("profile_old_success_confirmation_cannot_navigate_after_unmount", async () => {
  const { renderer, alerts, router } = await mountProfileEditor(async () => ({}));
  await editNickname(renderer);
  await act(async () => saveButton(renderer).props.onPress());
  const confirm = alerts.mock.calls.at(-1)[2].find(button => button.text === "확인");
  await act(async () => renderer.unmount());
  mounted.splice(mounted.indexOf(renderer), 1);
  await act(async () => confirm.onPress());
  expect(router.back).not.toHaveBeenCalled();
  expect(router.navigate).not.toHaveBeenCalled();
});

test.each(["success", "failure"])(
  "profile_blur_refocus_invalidates_pending_notice_but_releases_save (%s)",
  async outcome => {
    let resolve, reject;
    const pending = new Promise((a, b) => {
      resolve = a;
      reject = b;
    });
    const { renderer, alerts, router, focus } = await mountProfileEditor(() => pending);
    await editNickname(renderer);
    let saving;
    await act(async () => {
      saving = saveButton(renderer).props.onPress();
    });
    await focus(false);
    await focus(true);
    await act(async () => {
      if (outcome === "success") resolve({});
      else reject(new Error("offline"));
      await saving;
    });
    expect(alerts).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
    expect(saveButton(renderer).props.disabled).toBe(false);
    expect(renderer.root.findByProps({ placeholder: "닉네임 입력" }).props.editable).toBe(true);
  }
);
test("profile_confirmation_from_previous_focus_cannot_navigate_on_refocus", async () => {
  const { renderer, alerts, router, focus } = await mountProfileEditor(async () => ({}));
  await editNickname(renderer);
  await act(async () => saveButton(renderer).props.onPress());
  const confirm = alerts.mock.calls.at(-1)[2].find(button => button.text === "확인");
  await focus(false);
  await focus(true);
  await act(async () => confirm.onPress());
  expect(router.back).not.toHaveBeenCalled();
  expect(router.navigate).not.toHaveBeenCalled();
});

async function mountMyPosts(deletePost, options) {
  const harness = screenLoader(
    {
      "@services/api/mypageApi": {
        getMyPosts:
          options?.getPosts ||
          (async () => [
            { id: "post-1", title: "첫 번째 글", body: "첫 본문", category: "일상" },
            { id: "post-2", title: "두 번째 글", body: "둘째 본문", category: "일상" },
          ]),
      },
      "@services/api/community/communityApi": { deletePost },
    },
    options
  );
  const MyPost = harness.load("app/features/mypage/mypost.js").default;
  let renderer;
  await act(async () => {
    renderer = create(React.createElement(MyPost));
  });
  mounted.push(renderer);
  if (options?.select !== false)
    await act(async () => {
      renderer.root
        .findAllByType("Pressable")
        .find(node => node.findAllByType("Text").some(text => text.props.children === "첫 번째 글"))
        .props.onPress();
    });
  return { ...harness, renderer };
}

const postIds = renderer => renderer.root.findByType("FlatList").props.data.map(post => post.id);

test("personal posts start reactions near the viewport and keep them active while mounted", async () => {
  const { renderer, load } = await mountMyPosts(jest.fn(), {
    select: false,
    getPosts: async () =>
      Array.from({ length: 8 }, (_, i) => ({ id: String(i + 1), title: "글", body: "내용" })),
  });
  const Reactions = load("src/components/community/PostReactions.js").default;
  const activeIds = () =>
    renderer.root
      .findAllByType(Reactions)
      .filter(node => node.props.token)
      .map(node => node.props.post.id);
  expect(activeIds()).toEqual(["1", "2"]);
  const visible = renderer.root.findByType("FlatList").props.onViewableItemsChanged;
  await act(async () => visible({ viewableItems: [{ index: 5 }] }));
  expect(activeIds()).toEqual(["1", "2", "5", "6", "7"]);
  await act(async () => visible({ viewableItems: [] }));
  expect(activeIds()).toEqual(["1", "2", "5", "6", "7"]);
});
const deleteButton = renderer =>
  renderer.root.findAllByProps({ accessibilityLabel: "게시글 삭제" })[0];
const confirmDeletion = alerts =>
  alerts.mock.calls
    .at(-1)[2]
    .find(button => button.text === "삭제")
    .onPress();

test("community_link_uses_the_selected_post_and_ignores_a_closed_modal", async () => {
  const { renderer, router, load } = await mountMyPosts(jest.fn());
  const openCommunity = () =>
    renderer.root
      .findAllByType("Pressable")
      .find(node =>
        node.findAllByType("Text").some(text => text.props.children === "커뮤니티에서 보기")
      )
      .props.onPress();

  await act(async () => openCommunity());
  expect(router.push).toHaveBeenCalledWith({
    pathname: load("src/routes/routes.js").ROUTES.HOME,
    params: { postId: "post-1" },
  });
  expect(renderer.root.findByType("Modal").props.visible).toBe(false);
  await act(async () => openCommunity());
  expect(router.push).toHaveBeenCalledTimes(1);
});

test.each([401, 403])("post_delete_rejection_keeps_row_and_selection (%s)", async status => {
  const { renderer, alerts } = await mountMyPosts(async () => {
    throw Object.assign(new Error("인증 실패"), { status });
  });
  await act(async () => {
    deleteButton(renderer).props.onPress();
    await confirmDeletion(alerts);
  });
  expect(postIds(renderer)).toEqual(["post-1", "post-2"]);
  expect(renderer.root.findByType("Modal").props.visible).toBe(true);
  expect(alerts).toHaveBeenCalledWith("오류", "게시글 삭제에 실패했습니다.");
  expect(alerts.mock.calls.some(([title]) => title === "삭제 완료")).toBe(false);
});

test("post_delete_pending_does_not_close_a_different_post_opened_later", async () => {
  let finish;
  const pending = new Promise(resolve => {
    finish = resolve;
  });
  const { renderer, alerts } = await mountMyPosts(() => pending);
  let deleting;
  await act(async () => {
    deleteButton(renderer).props.onPress();
    deleting = confirmDeletion(alerts);
  });
  await act(async () =>
    renderer.root
      .findAllByType("Pressable")
      .find(node => node.findAllByType("Text").some(text => text.props.children === "두 번째 글"))
      .props.onPress()
  );
  await act(async () => {
    finish();
    await deleting;
  });
  expect(postIds(renderer)).toEqual(["post-2"]);
  expect(renderer.root.findByType("Modal").props.visible).toBe(true);
  expect(
    renderer.root.findAllByType("Text").filter(node => node.props.children === "두 번째 글")
  ).toHaveLength(2);
});

test("my_posts_failure_has_retry_and_is_not_reported_as_an_empty_success", async () => {
  let failed = true;
  const { renderer } = await mountMyPosts(async () => {}, {
    select: false,
    getPosts: async () => {
      if (failed) throw new Error("offline");
      return [{ id: "post-1", title: "첫 번째 글", body: "본문", category: "카테고리 4" }];
    },
  });
  expect(
    renderer.root.findAllByType("Text").some(node => node.props.accessibilityRole === "alert")
  ).toBe(true);
  failed = false;
  await act(async () =>
    renderer.root.findByProps({ accessibilityLabel: "내 게시글 다시 불러오기" }).props.onPress()
  );
  expect(postIds(renderer)).toEqual(["post-1"]);
  expect(
    renderer.root.findAllByType("Text").some(node => node.props.accessibilityRole === "alert")
  ).toBe(false);
  await act(async () =>
    renderer.root.findByProps({ accessibilityLabel: "카테고리 4" }).props.onPress()
  );
  expect(postIds(renderer)).toEqual(["post-1"]);
});

test("post_delete_without_session_keeps_row", async () => {
  const { renderer, alerts } = await mountMyPosts(
    async () => {
      throw new Error("로그인 필요");
    },
    { token: null }
  );
  await act(async () => {
    deleteButton(renderer).props.onPress();
    await confirmDeletion(alerts);
  });
  expect(postIds(renderer)).toEqual(["post-1", "post-2"]);
  expect(renderer.root.findByType("Modal").props.visible).toBe(true);
  expect(alerts.mock.calls.some(([title]) => title === "삭제 완료")).toBe(false);
});

test("post_delete_pending_then_204_removes_only_target", async () => {
  let finish;
  const pending = new Promise(resolve => {
    finish = resolve;
  });
  const { renderer, alerts } = await mountMyPosts(() => pending);
  let deleting;
  await act(async () => {
    deleteButton(renderer).props.onPress();
    deleting = confirmDeletion(alerts);
  });
  expect(postIds(renderer)).toEqual(["post-1", "post-2"]);
  expect(alerts.mock.calls.some(([title]) => title === "삭제 완료")).toBe(false);
  await act(async () => {
    finish();
    await deleting;
  });
  expect(postIds(renderer)).toEqual(["post-2"]);
  expect(renderer.root.findByType("Modal").props.visible).toBe(false);
  expect(alerts).toHaveBeenCalledWith("삭제 완료", "게시글이 삭제되었습니다.");
});

test.each(["ios", "web"])("post_delete_cancelled_does_not_request (%s)", async platform => {
  const deletePost = jest.fn();
  const { renderer, alerts } = await mountMyPosts(deletePost, { platform, confirm: () => false });
  await act(async () => {
    deleteButton(renderer).props.onPress();
    if (platform !== "web")
      alerts.mock.calls
        .at(-1)[2]
        .find(button => button.text === "취소")
        .onPress?.();
  });
  expect(deletePost).not.toHaveBeenCalled();
  expect(postIds(renderer)).toEqual(["post-1", "post-2"]);
});

test("profile_avatar_and_introduction_clear_are_saved_and_failure_retains_draft", async () => {
  const updateProfile = jest.fn(async () => {
    throw new Error("offline");
  });
  const { renderer } = await mountProfileEditor(updateProfile);
  const bio = () => renderer.root.findByProps({ accessibilityLabel: "자기소개" });
  expect(bio().props.maxLength).toBe(500);
  expect(bio().props.editable).toBe(true);
  await act(async () => {
    renderer.root.findByProps({ accessibilityLabel: "캐릭터 클로버" }).props.onPress();
    bio().props.onChangeText("");
  });
  await act(async () => saveButton(renderer).props.onPress());
  expect(updateProfile).toHaveBeenCalledWith({ avatarId: "clover", introduction: "" }, "token-a");
  expect(bio().props.value).toBe("");
  expect(
    renderer.root.findByProps({ accessibilityLabel: "캐릭터 클로버" }).props.accessibilityState
      .selected
  ).toBe(true);
});

test("web_profile_save_displays_success_and_failure_without_native_alert_support", async () => {
  let fail = false;
  const h = await mountProfileEditor(
    async () => {
      if (fail) throw new Error("offline");
    },
    {},
    { platform: "web" }
  );
  await editNickname(h.renderer);
  await act(async () => saveButton(h.renderer).props.onPress());
  expect(h.renderer.root.findByProps({ accessibilityRole: "alert" }).props.children).toBe(
    "프로필이 변경되었습니다."
  );
  fail = true;
  await editNickname(h.renderer, "다른 별명");
  await act(async () => saveButton(h.renderer).props.onPress());
  expect(h.renderer.root.findByProps({ accessibilityRole: "alert" }).props.children).toBe(
    "프로필 저장에 실패했습니다. 다시 시도해주세요."
  );
});

test("profile refresh updates untouched fields and save only patches the edited introduction", async () => {
  const updateProfile = jest.fn(async () => ({}));
  const h = await mountProfileEditor(updateProfile);
  const find = props => h.renderer.root.findByProps(props);
  await act(async () => find({ accessibilityLabel: "자기소개" }).props.onChangeText("새 소개"));
  await h.refresh({ nickname: "서버 새 닉네임", avatarId: "star", introduction: "서버 소개" });
  expect(find({ placeholder: "닉네임 입력" }).props.value).toBe("서버 새 닉네임");
  expect(find({ accessibilityLabel: "캐릭터 스타" }).props.accessibilityState.selected).toBe(true);
  expect(find({ accessibilityLabel: "자기소개" }).props.value).toBe("새 소개");
  await act(async () => saveButton(h.renderer).props.onPress());
  expect(updateProfile).toHaveBeenCalledWith({ introduction: "새 소개" }, "token-a");
});

test("profile save with no edited fields makes no request", async () => {
  const updateProfile = jest.fn(async () => ({}));
  const h = await mountProfileEditor(updateProfile);
  await act(async () => saveButton(h.renderer).props.onPress());
  expect(updateProfile).not.toHaveBeenCalled();
});
