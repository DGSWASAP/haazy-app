import { useRouter } from "expo-router";
import { getAccessToken, saveSession, clearSession } from "../src/services/session";
import { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    BackHandler,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    Text,
    TextInput,
    View,
} from "react-native";
import PostCard from "../src/components/PostCard";
import PostEditor from "../src/components/PostEditor";
import PostDetail from "../src/components/PostDetail";
import AccessTokenPanel from "../src/components/AccessTokenPanel";
import { Action, BLUE, Icon, styles } from "../src/components/CommunityUI";
import {
    listPosts,
    getPost,
    createPost,
    updatePost,
    deletePost,
} from "../src/services/communityApi";

export default function CommunityScreen() {
    const router = useRouter();
    const [token, setToken] = useState("");
    const [categoryId, setCategoryId] = useState("");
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
    const activeRequest = useRef(null);
    const mutation = useRef(false);

    async function load(currentToken = token) {
        activeRequest.current?.abort();
        const controller = new AbortController();
        activeRequest.current = controller;
        setLoading(true);
        setError("");
        try {
            const data = await listPosts(currentToken, controller.signal);
            if (!controller.signal.aborted) setPosts(data);
        } catch (e) {
            if (!controller.signal.aborted) setError(e.message);
        } finally {
            if (!controller.signal.aborted) setLoading(false);
        }
    }
    useEffect(() => {
        let active = true;
        getAccessToken()
            .then(value => {
                if (active && value) setToken(value);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        setPosts([]);
        setSelected(null);
        setScreen("feed");
        if (token) load(token);
        return () => activeRequest.current?.abort();
        // Token changes start a new authenticated session.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    function back() {
        if (mutation.current) return;
        activeRequest.current?.abort();
        setLoading(false);
        setScreen("feed");
        setConfirmDelete(false);
        setError("");
    }
    useEffect(() => {
        const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
            if (screen === "feed") return false;
            back();
            return true;
        });
        return () => subscription.remove();
    }, [screen]);

    async function openPost(id) {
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
        try {
            const post = await getPost(id, token, controller.signal);
            if (!controller.signal.aborted) setSelected(post);
        } catch (e) {
            if (!controller.signal.aborted) setError(e.message);
        } finally {
            if (!controller.signal.aborted) setLoading(false);
        }
    }
    async function publish() {
        if (
            mutation.current ||
            !title.trim() ||
            !body.trim() ||
            (!editingId && !/^\d+$/.test(categoryId))
        )
            return;
        mutation.current = true;
        setBusy(true);
        setError("");
        setNotice("");
        try {
            if (editingId) {
                await updatePost(editingId, title.trim(), body.trim(), token);
            } else {
                await createPost(title.trim(), body.trim(), token, Number(categoryId));
            }
            setTitle("");
            setBody("");
            setScreen("feed");
            setQuery("");
            setNotice(editingId ? "게시글을 수정했습니다." : "게시글을 등록했습니다.");
            await load();
        } catch (e) {
            setError(e.message);
        } finally {
            mutation.current = false;
            setBusy(false);
        }
    }
    async function remove() {
        if (mutation.current || !selected) return;
        mutation.current = true;
        setBusy(true);
        setError("");
        try {
            await deletePost(selected.id, token);
            setPosts(current => current.filter(post => post.id !== selected.id));
            setSelected(null);
            setScreen("feed");
            setConfirmDelete(false);
            setNotice("게시글을 삭제했습니다.");
        } catch (e) {
            setError(e.message);
        } finally {
            mutation.current = false;
            setBusy(false);
        }
    }
    const filtered = posts.filter(post =>
        `${post.title} ${post.body} ${post.name}`.toLowerCase().includes(query.trim().toLowerCase())
    );
    return (
        <KeyboardAvoidingView
            style={styles.root}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
            {screen === "feed" ? (
                <>
                    <View style={styles.header}>
                        <View>
                            <Text style={styles.eyebrow}>HAAZY · OUR SCHOOL</Text>
                            <Text style={styles.heading}>
                                커뮤니티<Text style={{ color: BLUE }}>.</Text>
                            </Text>
                        </View>
                        <Action
                            label="게시글 검색"
                            onPress={() => {
                                setSearching(!searching);
                                setQuery("");
                            }}
                            style={styles.searchButton}
                        >
                            <Icon name="search-outline" />
                        </Action>
                    </View>
                    <View style={{ flexDirection: "row", gap: 16, paddingHorizontal: 22 }}>
                        <Text accessibilityRole="link" onPress={() => router.push("/errands")}>
                            심부름
                        </Text>
                        <Text accessibilityRole="link" onPress={() => router.push("/admin")}>
                            관리자
                        </Text>
                        <Text
                            accessibilityRole="link"
                            onPress={async () => {
                                await clearSession();
                                setToken("");
                                router.push("/login");
                            }}
                        >
                            {token ? "로그아웃" : "로그인"}
                        </Text>
                    </View>
                    <AccessTokenPanel
                        hasToken={!!token}
                        disabled={busy || loading}
                        onApply={async value => {
                            if (value !== (await getAccessToken()))
                                await saveSession({ accessToken: value });
                            if (value === token) load(value);
                            else setToken(value);
                        }}
                    />
                    {searching && (
                        <TextInput
                            accessibilityLabel="게시글 검색어"
                            placeholder="제목, 내용, 이름으로 검색"
                            value={query}
                            onChangeText={setQuery}
                            style={styles.searchInput}
                        />
                    )}
                </>
            ) : (
                <View style={styles.detailHeader}>
                    <Action label="게시글 목록으로 돌아가기" disabled={busy} onPress={back}>
                        <Icon name="arrow-back" />
                    </Action>
                    <Text style={styles.sectionTitle}>
                        {screen === "compose"
                            ? editingId
                                ? "이야기 수정"
                                : "이야기 쓰기"
                            : "자유게시판"}
                    </Text>
                    {screen === "compose" ? (
                        <Action
                            label="게시글 저장"
                            disabled={
                                busy ||
                                !title.trim() ||
                                !body.trim() ||
                                (!editingId && !/^\d+$/.test(categoryId))
                            }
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
                        <Action
                            label="다시 불러오기"
                            disabled={loading || busy}
                            onPress={() => load()}
                        >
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
            {loading && (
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
                        refreshing={loading}
                        onRefresh={() => load()}
                        keyboardShouldPersistTaps="handled"
                        ListHeaderComponent={
                            <>
                                <View style={styles.banner}>
                                    <View>
                                        <Text style={styles.bannerTitle}>
                                            우리 학교, 우리 이야기
                                        </Text>
                                        <Text style={styles.bannerBody}>
                                            작은 일상부터 고마웠던 순간까지.
                                        </Text>
                                        <Text style={styles.school}>
                                            대구소프트웨어마이스터고등학교
                                        </Text>
                                    </View>
                                </View>
                                <View style={styles.listHeading}>
                                    <Text style={styles.sectionTitle}>
                                        친구들의 이야기 {filtered.length}
                                    </Text>
                                    <Action
                                        label="새로고침"
                                        disabled={loading || busy}
                                        onPress={() => load()}
                                    >
                                        <Icon name="refresh-outline" />
                                    </Action>
                                </View>
                            </>
                        }
                        renderItem={({ item }) => <PostCard post={item} onOpen={openPost} />}
                        ListEmptyComponent={
                            !loading && !error ? (
                                <View style={styles.empty}>
                                    <Text style={styles.meta}>
                                        {!token
                                            ? "토큰을 설정하면 게시글을 불러옵니다."
                                            : query
                                              ? "검색 결과가 없습니다."
                                              : "첫 번째 이야기를 들려주세요."}
                                    </Text>
                                </View>
                            ) : null
                        }
                    />
                    <Action
                        label="새 게시글 쓰기"
                        disabled={!token || loading || busy}
                        onPress={() => {
                            setEditingId(null);
                            setTitle("");
                            setBody("");
                            setError("");
                            setNotice("");
                            setScreen("compose");
                        }}
                        style={styles.writeButton}
                    >
                        <Icon name="create-outline" color="#fff" />
                        <Text style={styles.whiteText}>글쓰기</Text>
                    </Action>
                </>
            ) : screen === "compose" ? (
                <PostEditor
                    title={title}
                    body={body}
                    onTitleChange={setTitle}
                    onBodyChange={setBody}
                    categoryId={categoryId}
                    onCategoryChange={setCategoryId}
                    editing={!!editingId}
                    disabled={busy}
                />
            ) : (
                selected && (
                    <>
                        <PostDetail post={selected} token={token} />
                        <View style={{ padding: 16, gap: 8 }}>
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
                        </View>
                    </>
                )
            )}
        </KeyboardAvoidingView>
    );
}
