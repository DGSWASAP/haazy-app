import * as Linking from "expo-linking";
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Share,
  Text,
  View,
} from "react-native";
import BackIcon from "../../components/BackIcon";
import { Action, BLUE, Icon, styles } from "../../components/community/CommunityUI";
import detailStyles from "../../components/community/detailStyles";
import PostDetail from "../../components/community/PostDetail";
import PostEditor from "../../components/community/PostEditor";
import HomeFeed from "../../components/home/HomeFeed";
import { boardLayout } from "../../constants/theme/boardLayout";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import { ROUTES } from "../../routes/routes";
import {
  createPost,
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
  const { profile } = useCurrentUser();
  return <CommunityContent key={profile?.id ?? "anonymous"} profile={profile} />;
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
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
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
  const mutation = useRef(false);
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
      setScreen("detail");
      return;
    }
    setScreen("feed");
    setCommunityMode("feed");
    if (postId) router.setParams({ postId: undefined });
  }, [cancelRead, editingId, postId, router, screen]);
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
    async id => {
      if (mutation.current) return;
      cancelRead();
      const controller = new AbortController();
      activeRequest.current = controller;
      setScreen("detail");
      setSelected(null);
      setReadKind("detail");
      setError("");
      setNotice("");
      setConfirmDelete(false);
      setMenuOpen(false);
      try {
        const accessToken = await getAccessToken();
        if (controller.signal.aborted) return;
        if (!accessToken)
          throw new Error("로그인 정보를 확인하지 못했습니다. 다시 로그인해주세요.");
        setToken(accessToken);
        const post = await getPost(id, accessToken, controller.signal);
        if (!controller.signal.aborted) setSelected(post);
      } catch (e) {
        if (!controller.signal.aborted) setError(e.message);
      } finally {
        if (!controller.signal.aborted) {
          activeRequest.current = null;
          setReadKind(null);
        }
      }
    },
    [cancelRead]
  );

  useFocusEffect(
    useCallback(() => {
      if (!profile?.id) return;
      if (typeof postId === "string" && /^[1-9]\d*$/.test(postId)) openPost(postId);
      else load();
      return cancelRead;
    }, [cancelRead, load, openPost, postId, profile?.id])
  );

  const categories = [...categoriesById.values()];
  const selectedCategory = categoriesById.get(categoryId) ?? categories[0];

  async function publish() {
    if (mutation.current || !title.trim() || !body.trim()) return;
    if (editingId && !canManageSelected) {
      setError("작성자만 게시글을 수정할 수 있습니다.");
      return;
    }
    mutation.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (editingId) {
        await updatePost(editingId, title.trim(), body.trim(), token);
      } else {
        await createPost(title.trim(), body.trim(), token, selectedCategory.id);
        setSearchQuery(null);
      }
      setEditingId(null);
      setTitle("");
      setBody("");
      setScreen("feed");
      setCommunityMode("feed");
      setNotice(editingId ? "게시글을 수정했습니다." : "게시글을 등록했습니다.");
      // Clearing the deep link lets the focus effect reload the list.
      if (postId) router.setParams({ postId: undefined });
      else await load();
    } catch (e) {
      setError(e.message);
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  async function remove() {
    if (mutation.current || !selected || !canManageSelected) return;
    mutation.current = true;
    setBusy(true);
    setError("");
    try {
      await deletePost(selected.id, token);
      setPosts(current => current.filter(post => post.id !== selected.id));
      setSelected(null);
      setScreen("feed");
      setConfirmDelete(false);
      setMenuOpen(false);
      setNotice("게시글을 삭제했습니다.");
      if (postId) router.setParams({ postId: undefined });
      else await load();
    } catch (e) {
      setError(e.message);
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  async function share() {
    if (!selected) return;
    try {
      const url = Linking.createURL(ROUTES.HOME, { queryParams: { postId: selected.id } });
      await Share.share(
        Platform.OS === "ios"
          ? { title: selected.title, url }
          : { title: selected.title, message: url }
      );
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <KeyboardAvoidingView
      style={boardLayout.root}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      enabled={Platform.OS === "ios" || screen !== "feed"}
    >
      {screen === "detail" ? (
        <View style={detailStyles.header}>
          <Action
            label="게시글 목록으로 돌아가기"
            disabled={busy}
            onPress={back}
            style={detailStyles.glass}
          >
            <BackIcon />
          </Action>
          <View style={[detailStyles.glass, detailStyles.tools]}>
            <Action label="커뮤니티 홈" disabled={busy} onPress={back}>
              <Icon name="home-outline" size={25} color="#737373" />
            </Action>
            <Action label="게시글 공유" disabled={!selected || busy} onPress={share}>
              <Icon name="share-outline" size={25} color="#737373" />
            </Action>
            <Action
              label="게시글 더보기"
              disabled={!selected || busy}
              selected={menuOpen}
              onPress={() => setMenuOpen(!menuOpen)}
            >
              <Icon name="ellipsis-vertical" size={23} color="#737373" />
            </Action>
          </View>
        </View>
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
              label="게시글 저장"
              disabled={busy || !title.trim() || !body.trim()}
              onPress={publish}
            >
              <Text style={styles.link}>{busy ? "저장 중" : "저장"}</Text>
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
          posts={posts}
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
            setError("");
            setNotice("");
            setScreen("compose");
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
          disabled={busy}
        />
      ) : (
        selected && (
          <>
            {menuOpen && (
              <View style={detailStyles.menu}>
                <Text style={detailStyles.meta}>{selected.category}</Text>
                {!canManageSelected && selected.authorId != null ? (
                  <Action
                    label="게시글 신고"
                    disabled={busy}
                    onPress={() =>
                      router.push({
                        pathname: ROUTES.REPORT,
                        params: { targetType: "COMMUNITY_POST", targetId: selected.id },
                      })
                    }
                  >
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
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "flex-end",
                          gap: 16,
                        }}
                      >
                        <Action
                          label="게시글 수정"
                          disabled={busy}
                          onPress={() => {
                            setEditingId(selected.id);
                            setTitle(selected.title);
                            setBody(selected.body);
                            setScreen("compose");
                          }}
                        >
                          <Text style={styles.link}>수정</Text>
                        </Action>
                        <Action
                          label="게시글 삭제"
                          disabled={busy}
                          onPress={() => setConfirmDelete(true)}
                        >
                          <Text style={{ color: "#B43C3C" }}>삭제</Text>
                        </Action>
                      </View>
                    )}
                  </>
                )}
              </View>
            )}
            <PostDetail
              key={selected.id}
              post={selected}
              token={token}
              currentUserId={profile?.id}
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
