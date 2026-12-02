import ErrandGridCard from "../../../src/components/errand/ErrandGridCard";
import BackIcon from "../../../src/components/BackIcon";
import { LinearGradient } from "expo-linear-gradient";
import { boardLayout } from "../../../src/constants/theme/boardLayout";
import { SEMANTIC } from "../../../src/constants/theme/color";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ROUTES } from "../../../src/routes/routes";
import { listErrands } from "../../../src/services/api/errand/errandApi";
import { listLostItems } from "../../../src/services/api/lostFound/lostFoundApi";
import { getAccessToken } from "../../../src/services/session";

const PAGE_SIZE = 20;

function unpackPage(response) {
  if (Array.isArray(response)) {
    return { items: response, hasMore: false };
  }
  const items = Array.isArray(response?.content) ? response.content : [];
  const page = Number(response?.number ?? response?.page ?? 0);
  const pages = Number(response?.totalPages ?? 1);
  return { items, hasMore: pages > page + 1 };
}

export default function Errands() {
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [retryPage, setRetryPage] = useState(null);
  const pending = useRef(null);

  const loadItems = useCallback(
    async (nextPage = 0, append = false) => {
      if (append && pending.current) return;
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      if (append) setLoadingMore(true);
      else {
        setLoading(true);
        setLoadingMore(false);
        setPage(0);
        setHasMore(false);
      }
      setError("");
      setRetryPage(null);
      setNeedsLogin(false);
      try {
        const token = await getAccessToken();
        if (controller.signal.aborted) return;
        const [response, lostItems] = await Promise.all([
          filter === "lost"
            ? Promise.resolve({ content: [], totalPages: 0 })
            : listErrands(
                { keyword: query.trim() || undefined, page: nextPage, size: PAGE_SIZE },
                token,
                controller.signal
              ),
          append || filter === "errand"
            ? Promise.resolve([])
            : listLostItems(token, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        const result = unpackPage(response);
        const nextItems = [
          ...result.items.map(item => ({ ...item, board: "errand" })),
          ...lostItems
            .filter(item =>
              `${item.title} ${item.content || ""} ${item.location || ""}`
                .toLocaleLowerCase()
                .includes(query.toLocaleLowerCase())
            )
            .map(item => ({ ...item, board: "lost" })),
        ];
        setItems(current =>
          [
            ...new Map(
              (append ? [...current, ...nextItems] : nextItems).map(item => [
                `${item.board}-${item.id}`,
                item,
              ])
            ).values(),
          ].sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
        );
        setHasMore(result.hasMore);
        setPage(nextPage);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setRetryPage({ page: nextPage, append });
        setError(loadError?.message || "심부름 목록을 불러오지 못했어요.");
        setNeedsLogin(loadError?.status === 401);
        if (!append) setItems([]);
      } finally {
        if (pending.current === controller && !controller.signal.aborted) {
          pending.current = null;
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [query, filter]
  );

  useFocusEffect(
    useCallback(() => {
      setItems([]);
      loadItems(0, false);
      return () => {
        pending.current?.abort();
        pending.current = null;
      };
    }, [loadItems])
  );

  function search() {
    setQuery(keyword.trim());
    if (query === keyword.trim()) loadItems(0, false);
  }

  const header = (
    <LinearGradient colors={["#FFFFFF", "#F5F5F3"]} style={styles.header}>
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={23} color="#66686B" />
        <TextInput
          accessibilityLabel="심부름 검색"
          onChangeText={setKeyword}
          onSubmitEditing={search}
          placeholder="검색"
          placeholderTextColor="#66686B"
          returnKeyType="search"
          style={styles.searchInput}
          value={keyword}
        />
        {keyword.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="검색어 지우기"
            onPress={() => {
              setKeyword("");
              setQuery("");
              if (!query) loadItems(0, false);
            }}
            style={styles.clearButton}
          >
            <Ionicons name="close-circle" size={19} color="#73777E" />
          </Pressable>
        )}
      </View>
      <View style={styles.toolbar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          onPress={() => (router.canGoBack() ? router.back() : router.navigate(ROUTES.HOME))}
          style={styles.backButton}
        >
          <BackIcon />
        </Pressable>
        <View accessibilityRole="tablist" style={styles.tabs}>
          {[
            { value: "all", label: "전체" },
            { value: "errand", label: "심부름" },
            { value: "lost", label: "분실물" },
          ].map(({ value, label }) => (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected: filter === value }}
              accessibilityLabel={label}
              onPress={() => setFilter(value)}
              style={styles.tabTarget}
            >
              <View style={[styles.tab, filter === value && styles.selectedTab]}>
                <Text style={[styles.tabText, filter === value && styles.selectedTabText]}>
                  {label}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      </View>
    </LinearGradient>
  );

  let listContent = null;
  if (loading && items.length === 0) {
    listContent = (
      <View style={styles.stateBox}>
        <ActivityIndicator color="#608EFF" />
        <Text style={styles.stateText}>게시글을 불러오는 중이에요</Text>
      </View>
    );
  } else if (error && items.length === 0) {
    listContent = (
      <View style={styles.stateBox}>
        <Text style={styles.stateTitle}>목록을 불러오지 못했어요</Text>
        <Text style={styles.stateText}>{error}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="심부름 목록 다시 불러오기"
          onPress={() => (needsLogin ? router.push(ROUTES.LOGIN) : loadItems(0, false))}
          style={styles.retryButton}
        >
          <Text style={styles.retryText}>{needsLogin ? "로그인하기" : "다시 시도"}</Text>
        </Pressable>
      </View>
    );
  } else if (items.length === 0) {
    listContent = (
      <View style={styles.stateBox}>
        <Text style={styles.stateTitle}>
          {query ? "검색 결과가 없어요" : "아직 등록된 게시글이 없어요"}
        </Text>
        <Text style={styles.stateText}>
          {query ? "다른 검색어로 찾아보세요." : "새로운 글이 올라오면 여기에 보여요."}
        </Text>
      </View>
    );
  }

  return (
    <View style={[boardLayout.root, styles.root]}>
      {header}
      <FlatList
        contentContainerStyle={styles.listContent}
        data={listContent ? [] : items}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        keyExtractor={item => `${item.board}-${item.id}`}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={listContent}
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.footerLoader} color="#608EFF" />
          ) : error && retryPage && items.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => loadItems(retryPage.page, retryPage.append)}
            >
              <Text accessibilityRole="alert">목록을 더 불러오지 못했습니다. 다시 시도</Text>
            </Pressable>
          ) : null
        }
        onEndReached={() => {
          if (!loading && !loadingMore && !error && hasMore) loadItems(page + 1, true);
        }}
        onEndReachedThreshold={0.35}
        refreshControl={
          <RefreshControl
            refreshing={loading && items.length > 0}
            onRefresh={() => loadItems(0, false)}
            tintColor="#608EFF"
          />
        }
        renderItem={({ item }) => (
          <ErrandGridCard
            item={item}
            onPress={() =>
              router.push({
                pathname: item.board === "lost" ? ROUTES.LOST_FOUND_DETAIL : ROUTES.ERRAND_DETAIL,
                params: { id: String(item.id) },
              })
            }
          />
        )}
        showsVerticalScrollIndicator={false}
      />
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(245,245,243,0)", "#F5F5F3"]}
        style={styles.bottomFade}
      />
      <Pressable
        accessibilityLabel={filter === "lost" ? "새 분실물 글쓰기" : "새 심부름 글쓰기"}
        accessibilityRole="button"
        onPress={() =>
          router.push(filter === "lost" ? ROUTES.LOST_FOUND_WRITE : ROUTES.ERRAND_WRITE)
        }
        style={({ pressed }) => [styles.writeButton, pressed && styles.writePressed]}
      >
        <Ionicons name="add" color="#fff" size={27} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: "#F5F5F3" },
  header: { paddingTop: 12, paddingBottom: 6 },
  searchBox: {
    minHeight: 46,
    marginHorizontal: 36,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 26,
    backgroundColor: "#FFFFFF",
    boxShadow: "inset 0 3px 10px rgba(0, 0, 0, 0.03)",
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 18,
    paddingVertical: 10,
    color: SEMANTIC.textPrimary,
  },
  clearButton: { minWidth: 32, minHeight: 44, alignItems: "center", justifyContent: "center" },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    paddingHorizontal: 20,
    gap: 16,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
  },
  tabs: { flexDirection: "row", gap: 12, alignItems: "center" },
  tabTarget: { minHeight: 44, justifyContent: "center" },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.18)",
  },
  selectedTab: { backgroundColor: "#4675BE", boxShadow: "inset 0 2px 4px rgba(0, 0, 0, 0.08)" },
  tabText: { fontSize: 14, color: "#242629" },
  selectedTabText: { color: "#FFFFFF" },
  listContent: { paddingHorizontal: 24, paddingTop: 4, paddingBottom: 96, flexGrow: 1 },
  gridRow: { justifyContent: "space-between", marginBottom: 18 },
  bottomFade: { position: "absolute", bottom: 0, left: 0, right: 0, height: 72 },
  writeButton: {
    position: "absolute",
    right: 24,
    bottom: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: SEMANTIC.secondary,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 3px 10px rgba(0, 0, 0, 0.18)",
  },
  stateBox: {
    flexGrow: 1,
    minHeight: 280,
    paddingHorizontal: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  stateTitle: { color: "#303641", fontSize: 16, fontWeight: "700", textAlign: "center" },
  stateText: { color: "#9299A7", fontSize: 13, lineHeight: 20, textAlign: "center", marginTop: 8 },
  retryButton: {
    marginTop: 18,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 20,
    backgroundColor: "#EAF0FF",
  },
  retryText: { color: "#608EFF", fontWeight: "700", fontSize: 13 },
  footerLoader: { marginVertical: 18 },
  writePressed: { opacity: 0.82 },
});
