import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import BackIcon from "../../components/BackIcon";
import PostDetailHeader, { PostDetailMenu } from "../../components/PostDetailHeader";
import { Action, BLUE, Icon, styles } from "../../components/community/CommunityUI";
import PostDetail from "../../components/community/PostDetail";
import PostEditor from "../../components/community/PostEditor";
import HomeFeed from "../../components/home/HomeFeed";
import { boardLayout } from "../../constants/theme/boardLayout";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import { ROUTES } from "../../routes/routes";
import {
  createPost,
  createPostWithPhotos,
  isUncertainCreate,
  UNCERTAIN_CREATE_MESSAGE,
  deletePost,
  getPost,
  listPosts,
  updatePost,
} from "../../services/api/community/communityApi";
import { getAccessToken } from "../../services/session";

// Category 4 is the create API example; 1 and 2 are used by existing posts.
const DEFAULT_CATEGORY_IDS = [4, 1, 2];
const POST_PAGE_SIZE = 10;

export default function CommunityScreen() {
  const { profile, identityRevision } = useCurrentUser();
  return (
    <CommunityContent key={`${profile?.id ?? "anonymous"}:${identityRevision}`} profile={profile} />
  );
}

function CommunityContent({ profile }) {
  const router = useRouter();
  const navigation = useNavigation();
  const { postId } = useLocalSearchParams();
  const [token, setToken] = useState("");
  const [categoryId, setCategoryId] = useState(null);
  const [categoriesById, setCategoriesById] = useState(
    () => new Map(DEFAULT_CATEGORY_IDS.map(id => [id, { id, name: `카테고리 ${id}` }]))
  );
  const [posts, setPosts] = useState([]);
  const [nextPage, setNextPage] = useState(null);
  const [loadMoreError, setLoadMoreError] = useState("");
  const [communityMode, setCommunityMode] = useState("highlights");
  const [searchQuery, setSearchQuery] = useState(null);
  const [screen, setScreen] = useState("feed");
  const [selected, setSelected] = useState(null);
  const [likedPosts, setLikedPosts] = useState(() => new Map());
  const selectedId = selected?.id;
  const rememberPostLike = useCallback(
    (id, liked) => setLikedPosts(current => new Map(current).set(id, liked)),
    []
  );
  const rememberLike = useCallback(
    liked => rememberPostLike(selectedId, liked),
    [rememberPostLike, selectedId]
  );
  const rememberCounts = useCallback((id, counts) => {
    setPosts(current => current.map(post => (post.id === id ? { ...post, ...counts } : post)));
  }, []);
  const rememberDetailCounts = useCallback(
    counts => rememberCounts(selectedId, counts),
    [rememberCounts, selectedId]
  );
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState([]);
  const [uncertain, setUncertain] = useState(false);
  const uncertainCreate = useRef(false);
  const [readKind, setReadKind] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useFocusEffect(
    useCallback(() => {
      navigation.setOptions({ tabBarStyle: screen === "feed" ? undefined : { display: "none" } });
      return () => navigation.setOptions({ tabBarStyle: undefined });
    }, [navigation, screen])
  );
  const activeRequest = useRef(null);
  const mutation = useRef(null);
  const focus = useRef(null);
  const previousLink = useRef(null);
  const view = useRef({ screen: "feed" });
  const showScreen = useCallback((screen, id) => {
    view.current = { screen, id };
    setScreen(screen);
  }, []);
  const loadingMore = readKind === "more";
  const loading = readKind !== null && !loadingMore;
  const canManageSelected = Boolean(profile && selected && selected.authorId === profile.id);

  const cancelRead = useCallback(() => {
    activeRequest.current?.abort();
    activeRequest.current = null;
  }, []);

  const load = useCallback(
    async (page = 0) => {
      const append = page > 0;
      if (append && activeRequest.current) return;
      cancelRead();
      const controller = new AbortController();
      activeRequest.current = controller;
      setReadKind(append ? "more" : "posts");
      setLoadMoreError("");
      if (!append) {
        setNextPage(null);
        setError("");
      }
      try {
        const accessToken = await getAccessToken();
        if (controller.signal.aborted) return;
        if (!accessToken)
          throw new Error("로그인 정보를 확인하지 못했습니다. 다시 로그인해주세요.");
        setToken(accessToken);
        const data = await listPosts(accessToken, controller.signal, {
          page,
          size: POST_PAGE_SIZE,
        });
        if (controller.signal.aborted) return;
        setPosts(current =>
          append ? [...new Map([...current, ...data].map(post => [post.id, post])).values()] : data
        );
        setCategoriesById(current => {
          const next = new Map(current);
          for (const post of data) {
            if (Number.isSafeInteger(post.categoryId) && post.categoryId >= 0)
              next.set(post.categoryId, {
                id: post.categoryId,
                name: post.category || `카테고리 ${post.categoryId}`,
              });
          }
          return next;
        });
        setNextPage(data.length === POST_PAGE_SIZE ? page + 1 : null);
      } catch (e) {
        if (controller.signal.aborted) return;
        const message = e?.message || "게시글 목록을 불러오지 못했습니다.";
        if (append) setLoadMoreError(message);
        else setError(message);
      } finally {
        if (!controller.signal.aborted) {
          activeRequest.current = null;
          setReadKind(null);
        }
      }
    },
    [cancelRead]
  );
  useEffect(() => cancelRead, [cancelRead]);

  const back = useCallback(() => {
    if (mutation.current) return;
    cancelRead();
    setReadKind(null);
    setConfirmDelete(false);
    setMenuOpen(false);
    setError("");
    if (screen === "compose" && editingId) {
      setEditingId(null);
      showScreen("detail", editingId);
      return;
    }
    setPhotos([]);
    if (uncertainCreate.current) {
      uncertainCreate.current = false;
      setUncertain(false);
      setSearchQuery(null);
      void load();
    }
    showScreen("feed");
    setCommunityMode("feed");
    if (postId) router.setParams({ postId: undefined });
  }, [cancelRead, editingId, load, postId, router, screen, showScreen]);
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        if (screen === "feed") return false;
        back();
        return true;
      });
      return () => subscription.remove();
    }, [screen, back])
  );

  const openPost = useCallback(
    async (id, refreshing = false) => {
      if (mutation.current) return;
      cancelRead();
      const controller = new AbortController();
      activeRequest.current = controller;
      showScreen("detail", id);
      if (!refreshing) setSelected(null);
      setReadKind("detail");
      setError("");
      setNotice("");
      setConfirmDelete(false);
      setMenuOpen(false);
      try {
        const accessToken = await getAccessToken();
        if (controller.signal.aborted) return;
        if (!accessToken) {
          setSelected(null);
          throw new Error("로그인 정보를 확인하지 못했습니다. 다시 로그인해주세요.");
        }
        setToken(accessToken);
        const post = await getPost(id, accessToken, controller.signal);
        if (!controller.signal.aborted) setSelected(post);
      } catch (e) {
        if (controller.signal.aborted) return;
        if ([401, 403, 404].includes(e.status)) setSelected(null);
        setError(e.message);
      } finally {
        if (!controller.signal.aborted) {
          activeRequest.current = null;
          setReadKind(null);
        }
      }
    },
    [cancelRead, showScreen]
  );

  // Each focus observes the original write only while its account and view still own the result.
  const observeWrite = useCallback(async (write, owner) => {
    const current = () =>
      focus.current === owner && mutation.current === write && view.current === write.view;
    try {
      await write.result;
    } catch (error) {
      if (current()) {
        mutation.current = null;
        setBusy(false);
        const unknown = write.creating && isUncertainCreate(error);
        if (unknown) {
          uncertainCreate.current = true;
          setUncertain(true);
        }
        setError(unknown ? UNCERTAIN_CREATE_MESSAGE : error.message);
      }
      return;
    }
    if (current()) {
      mutation.current = null;
      setBusy(false);
      write.onSuccess();
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!profile?.id) return;
      const owner = {};
      focus.current = owner;
      const link = typeof postId === "string" && /^[1-9]\d*$/.test(postId) ? postId : null;
      if (previousLink.current !== link) {
        previousLink.current = link;
        mutation.current = null;
        setBusy(false);
        if (link) openPost(link);
        else {
          showScreen("feed");
          load();
        }
      } else if (mutation.current) {
        void observeWrite(mutation.current, owner);
      } else if (view.current.screen === "detail") {
        openPost(view.current.id, true);
      } else if (view.current.screen === "feed") {
        load();
      }
      return () => {
        focus.current = null;
        cancelRead();
      };
    }, [cancelRead, load, observeWrite, openPost, postId, profile?.id, showScreen])
  );

  function submitWrite(send, onSuccess, creating = false) {
    if (!focus.current || mutation.current) return;
    setBusy(true);
    setError("");
    const write = { result: Promise.resolve().then(send), view: view.current, onSuccess, creating };
    mutation.current = write;
    return observeWrite(write, focus.current);
  }

  const categories = [...categoriesById.values()];
  const selectedCategory = categoriesById.get(categoryId) ?? categories[0];

  async function publish() {
    if (mutation.current || uncertainCreate.current || !title.trim() || !body.trim()) return;
    if (editingId && !canManageSelected) {
      setError("작성자만 게시글을 수정할 수 있습니다.");
      return;
    }
    return submitWrite(
      () => {
        if (editingId) return updatePost(editingId, title.trim(), body.trim(), token);
        if (photos.length)
          return createPostWithPhotos(
            title.trim(),
            body.trim(),
            token,
            selectedCategory.id,
            photos
          );
        return createPost(title.trim(), body.trim(), token, selectedCategory.id);
      },
      () => {
        if (!editingId) setSearchQuery(null);
        setEditingId(null);
        setTitle("");
        setBody("");
        setPhotos([]);
        finishWrite(editingId ? "게시글을 수정했습니다." : "게시글을 등록했습니다.");
      },
      !editingId
    );
  }
  function finishWrite(message) {
    showScreen("feed");
    setCommunityMode("feed");
    setNotice(message);
    if (postId) router.setParams({ postId: undefined });
    else void load();
  }
  function remove() {
    if (!selected || !canManageSelected) return;
    return submitWrite(
      () => deletePost(selected.id, token),
      () => {
        setPosts(current => current.filter(post => post.id !== selected.id));
        setSelected(null);
        setConfirmDelete(false);
        setMenuOpen(false);
        finishWrite("게시글을 삭제했습니다.");
      }
    );
  }
  return (
    <KeyboardAvoidingView
      style={boardLayout.root}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      enabled={Platform.OS === "ios" || screen !== "feed"}
    >
      {screen === "detail" ? (
        <PostDetailHeader
          key={selected?.id}
          backLabel="게시글 목록으로 돌아가기"
          homeLabel="커뮤니티 홈"
          onBack={back}
          onHome={back}
          onMore={
            selected?.authorId != null && !loading
              ? () => {
                  setMenuOpen(open => !open);
                  setConfirmDelete(false);
                }
              : undefined
          }
          menuOpen={menuOpen}
          busy={busy}
          post={
            selected && {
              path: ROUTES.HOME,
              params: { postId: selected.id },
              title: selected.title,
            }
          }
        />
      ) : screen === "compose" ? (
        <View style={styles.detailHeader}>
          <Action
            label={
              screen === "compose" && editingId
                ? "게시글 상세로 돌아가기"
                : "게시글 목록으로 돌아가기"
            }
            disabled={busy}
            onPress={back}
          >
            <BackIcon />
          </Action>
          <Text style={styles.sectionTitle}>
            {screen === "compose" ? (editingId ? "이야기 수정" : "이야기 쓰기") : "자유게시판"}
          </Text>
          {screen === "compose" ? (
            <Action
              label={uncertain ? "게시글 목록에서 확인" : "게시글 저장"}
              disabled={busy || (!uncertain && (!title.trim() || !body.trim()))}
              onPress={uncertain ? back : publish}
            >
              <Text style={styles.link}>{uncertain ? "목록 확인" : busy ? "저장 중" : "저장"}</Text>
            </Action>
          ) : (
            <View style={{ width: 44 }} />
          )}
        </View>
      ) : null}
      {error && screen !== "feed" ? (
        <View style={{ padding: 20 }}>
          <Text accessibilityRole="alert" style={{ color: "#B43C3C" }}>
            {error}
          </Text>
        </View>
      ) : null}
      {loading && screen !== "feed" && (
        <ActivityIndicator
          accessibilityLabel="게시글 불러오는 중"
          color={BLUE}
          style={{ padding: 12 }}
        />
      )}
      {screen === "feed" ? (
        <HomeFeed
          userId={profile?.id}
          posts={posts}
          token={token}
          likedPosts={likedPosts}
          onLikeChange={rememberPostLike}
          onCountsChange={rememberCounts}
          community={communityMode}
          onCommunityChange={setCommunityMode}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          loading={loading}
          error={error}
          hasMore={nextPage !== null}
          loadingMore={loadingMore}
          loadMoreError={loadMoreError}
          notice={notice}
          onRefresh={() => load()}
          onLoadMore={() => nextPage !== null && load(nextPage)}
          onOpen={openPost}
          authenticated={Boolean(token)}
          onLogin={() => router.push(ROUTES.LOGIN)}
          canCompose={Boolean(token) && !loading && !busy}
          onCompose={() => {
            setEditingId(null);
            setCategoryId(null);
            setTitle("");
            setBody("");
            setPhotos([]);
            uncertainCreate.current = false;
            setUncertain(false);
            setError("");
            setNotice("");
            showScreen("compose");
          }}
        />
      ) : screen === "compose" ? (
        <PostEditor
          title={title}
          body={body}
          onTitleChange={setTitle}
          onBodyChange={setBody}
          categories={categories}
          categoryId={selectedCategory.id}
          onCategoryChange={setCategoryId}
          editing={!!editingId}
          onPhotosChange={setPhotos}
          disabled={busy || uncertain}
        />
      ) : (
        selected && (
          <>
            {menuOpen && (
              <PostDetailMenu style={menuStyles.popup}>
                {!canManageSelected && selected.authorId != null ? (
                  <Action
                    label="게시글 신고"
                    style={menuStyles.item}
                    disabled={busy}
                    onPress={() =>
                      router.push({
                        pathname: ROUTES.REPORT,
                        params: { targetType: "COMMUNITY_POST", targetId: selected.id },
                      })
                    }
                  >
                    <Icon name="flag-outline" size={24} color={BLUE} />
                    <Text style={styles.link}>신고</Text>
                  </Action>
                ) : null}
                {canManageSelected && (
                  <>
                    {confirmDelete ? (
                      <>
                        <Text>이 게시글을 삭제할까요?</Text>
                        <Action label="삭제 확인" disabled={busy} onPress={remove}>
                          <Text style={{ color: "#B43C3C" }}>삭제</Text>
                        </Action>
                        <Action
                          label="삭제 취소"
                          disabled={busy}
                          onPress={() => setConfirmDelete(false)}
                        >
                          <Text>취소</Text>
                        </Action>
                      </>
                    ) : (
                      <>
                        <Action
                          label="게시글 수정"
                          style={menuStyles.item}
                          disabled={busy}
                          onPress={() => {
                            setEditingId(selected.id);
                            setTitle(selected.title);
                            setBody(selected.body);
                            showScreen("compose");
                          }}
                        >
                          <Icon name="create-outline" size={24} color={BLUE} />
                          <Text style={styles.link}>수정</Text>
                        </Action>
                        <Action
                          label="게시글 삭제"
                          style={menuStyles.item}
                          disabled={busy}
                          onPress={() => setConfirmDelete(true)}
                        >
                          <Icon name="trash-outline" size={24} color="#B43C3C" />
                          <Text style={menuStyles.deleteLabel}>삭제</Text>
                        </Action>
                      </>
                    )}
                  </>
                )}
              </PostDetailMenu>
            )}
            <PostDetail
              key={selected.id}
              post={selected}
              token={token}
              currentUserId={profile?.id}
              liked={likedPosts.get(selected.id)}
              onLikeChange={rememberLike}
              onCountsChange={rememberDetailCounts}
              onReport={(targetType, targetId) =>
                router.push({
                  pathname: ROUTES.REPORT,
                  params: { targetType, targetId: String(targetId) },
                })
              }
              onProfile={userId =>
                router.push({ pathname: ROUTES.PUBLIC_PROFILE, params: { userId: String(userId) } })
              }
            />
          </>
        )
      )}
    </KeyboardAvoidingView>
  );
}

const menuStyles = StyleSheet.create({
  popup: {
    position: "absolute",
    top: 50,
    right: 28,
    zIndex: 2,
    elevation: 4,
    marginHorizontal: 0,
    minWidth: 130,
    padding: 8,
    boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
  },
  item: {
    flexDirection: "row",
    justifyContent: "flex-start",
    gap: 16,
    paddingHorizontal: 12,
  },
  deleteLabel: { color: "#B43C3C", fontSize: 14, fontWeight: "700" },
});
