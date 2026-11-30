import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import BoardSwitch, { BoardSearchButton } from "../../components/BoardSwitch";
import BackIcon from "../../components/BackIcon";
import { boardLayout } from "../../constants/theme/boardLayout";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Share,
  Text,
  TextInput,
  View,
} from "react-native";
import { Action, BLUE, Icon, styles } from "../../components/community/CommunityUI";
import PostCard from "../../components/community/PostCard";
import * as Linking from "expo-linking";
import detailStyles from "../../components/community/detailStyles";
import PostDetail from "../../components/community/PostDetail";
import PostEditor from "../../components/community/PostEditor";
import { ROUTES } from "../../routes/routes";
import {
  createPost,
  deletePost,
  getPost,
  listPosts,
  updatePost,
} from "../../services/api/community/communityApi";
import { getAccessToken } from "../../services/session";
import { useCurrentUser } from "../../providers/CurrentUserProvider";

// Category 4 is the create API example; 1 and 2 are used by existing posts.
const DEFAULT_CATEGORY_IDS = [4, 1, 2];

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
  const [posts, setPosts] = useState([]);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [screen, setScreen] = useState("feed");
  const [selected, setSelected] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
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
  const canManageSelected = Boolean(profile && selected && selected.authorId === profile.id);

  const load = useCallback(async currentToken => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoading(true);
    setError("");
    try {
      const accessToken = currentToken ?? (await getAccessToken());
      if (controller.signal.aborted) return;
      if (!accessToken) throw new Error("로그인 정보를 확인하지 못했습니다. 다시 로그인해주세요.");
      setToken(accessToken);
      const data = await listPosts(accessToken, controller.signal);
      if (!controller.signal.aborted) setPosts(data);
    } catch (e) {
      if (!controller.signal.aborted) setError(e.message);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => () => activeRequest.current?.abort(), []);

  const back = useCallback(() => {
    if (mutation.current) return;
    activeRequest.current?.abort();
    setLoading(false);
    setConfirmDelete(false);
    setMenuOpen(false);
    setError("");
    if (screen === "compose" && editingId) {
      setEditingId(null);
      setScreen("detail");
      return;
    }
    setScreen("feed");
    if (postId) router.setParams({ postId: undefined });
  }, [editingId, postId, router, screen]);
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

  const openPost = useCallback(async id => {
    if (mutation.current) return;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setScreen("detail");
    setSelected(null);
    setLoading(true);
    setError("");
    setNotice("");
    setConfirmDelete(false);
    setMenuOpen(false);
    try {
      const accessToken = await getAccessToken();
      if (controller.signal.aborted) return;
      if (!accessToken) throw new Error("로그인 정보를 확인하지 못했습니다. 다시 로그인해주세요.");
      setToken(accessToken);
      const post = await getPost(id, accessToken, controller.signal);
      if (!controller.signal.aborted) setSelected(post);
    } catch (e) {
      if (!controller.signal.aborted) setError(e.message);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!profile?.id) return;
      if (typeof postId === "string" && /^[1-9]\d*$/.test(postId)) openPost(postId);
      else load();
      return () => activeRequest.current?.abort();
    }, [load, openPost, postId, profile?.id])
  );

  const categoriesById = new Map(
    DEFAULT_CATEGORY_IDS.map(id => [id, { id, name: `카테고리 ${id}` }])
  );
  for (const post of posts) {
    if (Number.isSafeInteger(post.categoryId) && post.categoryId >= 0)
      categoriesById.set(post.categoryId, {
        id: post.categoryId,
        name: post.category || `카테고리 ${post.categoryId}`,
      });
  }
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
      }
      setEditingId(null);
      setTitle("");
      setBody("");
      setScreen("feed");
      setQuery("");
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
  const filtered = posts.filter(post =>
    `${post.title} ${post.body} ${post.name}`.toLowerCase().includes(query.trim().toLowerCase())
  );
  return (
    <KeyboardAvoidingView
      style={boardLayout.root}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      enabled={Platform.OS === "ios" || screen !== "feed"}
    >
      {screen === "feed" ? (
        <>
          <View style={boardLayout.header}>
            <BoardSwitch community onChange={() => router.navigate(ROUTES.ERRANDS)} />
            <BoardSearchButton
              label={searching ? "게시글 검색 닫기" : "게시글 검색"}
              active={searching}
              onPress={() => {
                setSearching(!searching);
                setQuery("");
              }}
            />
          </View>
          {searching && (
            <View style={boardLayout.searchBox}>
              <Icon name="search-outline" size={19} />
              <TextInput
                autoFocus
                accessibilityLabel="게시글 검색어"
                placeholder="제목, 내용, 이름으로 검색"
                placeholderTextColor="#9AA0AC"
                value={query}
                onChangeText={setQuery}
                style={boardLayout.searchInput}
              />
            </View>
          )}
        </>
      ) : screen === "detail" ? (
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
      ) : (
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
      )}
      {error ? (
        <View style={{ padding: 20 }}>
          <Text accessibilityRole="alert" style={{ color: "#B43C3C" }}>
            {error}
          </Text>
          {screen === "feed" && (
            <Action label="다시 불러오기" disabled={loading || busy} onPress={() => load()}>
              <Text style={styles.link}>다시 불러오기</Text>
            </Action>
          )}
        </View>
      ) : null}
      {notice && screen === "feed" ? (
        <Text accessibilityLiveRegion="polite" style={{ paddingHorizontal: 22 }}>
          {notice}
        </Text>
      ) : null}
      {loading && screen !== "feed" && (
        <ActivityIndicator
          accessibilityLabel="게시글 불러오는 중"
          color={BLUE}
          style={{ padding: 12 }}
        />
      )}
      {screen === "feed" ? (
        <>
          <FlatList
            data={filtered}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.feed}
            refreshing={loading && posts.length > 0}
            onRefresh={() => load()}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <View style={boardLayout.listHeading}>
                <Text style={boardLayout.sectionTitle}>친구들의 이야기 {filtered.length}</Text>
                <Action
                  label="새로고침"
                  disabled={loading || busy}
                  onPress={() => load()}
                  style={boardLayout.refreshButton}
                >
                  <Icon name="refresh-outline" />
                </Action>
              </View>
            }
            renderItem={({ item }) => <PostCard post={item} onOpen={openPost} />}
            ListEmptyComponent={
              loading && posts.length === 0 ? (
                <ActivityIndicator
                  accessibilityLabel="게시글 불러오는 중"
                  color={BLUE}
                  style={styles.empty}
                />
              ) : !loading && !error ? (
                <View style={styles.empty}>
                  <Text style={styles.meta}>
                    {!token
                      ? "로그인하면 게시글을 불러옵니다."
                      : query
                        ? "검색 결과가 없습니다."
                        : "첫 번째 이야기를 들려주세요."}
                  </Text>
                  {!token && (
                    <Action label="로그인하기" onPress={() => router.push(ROUTES.LOGIN)}>
                      <Text style={styles.link}>로그인하기</Text>
                    </Action>
                  )}
                </View>
              ) : null
            }
          />
          <Action
            label="새 게시글 쓰기"
            disabled={!token || loading || busy}
            onPress={() => {
              setEditingId(null);
              setCategoryId(null);
              setTitle("");
              setBody("");
              setError("");
              setNotice("");
              setScreen("compose");
            }}
            style={boardLayout.writeButton}
          >
            <Icon name="create-outline" color="#fff" size={21} />
            <Text style={boardLayout.writeText}>글쓰기</Text>
          </Action>
        </>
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
