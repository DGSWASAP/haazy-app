import ErrandGridCard from "../../components/errand/ErrandGridCard";
import BackIcon from "../../components/BackIcon";
import { LinearGradient } from "expo-linear-gradient";
import { boardLayout } from "../../constants/theme/boardLayout";
import { SEMANTIC } from "../../constants/theme/color";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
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
import { useIdentityRevision } from "../../providers/CurrentUserProvider";
import { openBoardDetail } from "../../services/boardNavigation";
import { ROUTES } from "../../routes/routes";
import { listErrands } from "../../services/api/errand/errandApi";
import { listLostItems } from "../../services/api/lostFound/lostFoundApi";
import { getAccessToken } from "../../services/session";

const PAGE_SIZE = 20;

function chronologicalKey({ createdAt }) {
  if (typeof createdAt !== "string") return 0n;
  const fraction = /\.\d{3}(\d{1,6})(?=Z|[+-]\d{2}:?\d{2}|$)/i.exec(createdAt);
  const milliseconds = Date.parse(
    fraction ? createdAt.replace(fraction[0], fraction[0].slice(0, 4)) : createdAt
  );
  if (!Number.isFinite(milliseconds)) return 0n;
  // Date.parse normalizes the time zone but only preserves the first three fractional digits.
  return BigInt(milliseconds) * 1_000_000n + BigInt((fraction?.[1] ?? "").padEnd(6, "0"));
}

function unpackPage(response) {
  if (Array.isArray(response)) {
    return { items: response, hasMore: false };
  }
  const items = Array.isArray(response?.content) ? response.content : [];
  const page = Number(response?.number ?? response?.page ?? 0);
  const pages = Number(response?.totalPages ?? 1);
  return { items, hasMore: pages > page + 1 };
}

export default function LostFoundScreen() {
  const router = useRouter();
  const identityRevision = useIdentityRevision();
  const { board, q } = useLocalSearchParams();
  const filter = board === "errand" || board === "lost" ? board : "all";
  const query = typeof q === "string" ? q.trim() : "";
  const [items, setItems] = useState([]);
  const [searchInput, setSearchInput] = useState({ query, value: query });
  const keyword = searchInput.query === query ? searchInput.value : query;
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [errandBoundary, setErrandBoundary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errandFailure, setErrandFailure] = useState(null);
  const [lostFailure, setLostFailure] = useState(null);
  const pending = useRef(null);
  const failure = errandFailure ?? lostFailure;

  if (searchInput.query !== query) setSearchInput({ query, value: query });

  const loadItems = useCallback(
    async (action = "refresh", nextPage = 0) => {
      const append = action === "append";
      const lostOnly = action === "lost";
      const readErrands = filter !== "lost" && !lostOnly;
      const readLost = filter !== "errand" && !append && action !== "errand";
      if (action !== "refresh" && pending.current) return;
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      if (append) setLoadingMore(true);
      else {
        setLoading(true);
        setLoadingMore(false);
        if (action === "refresh" || readLost) setLostFailure(null);
      }
      if (!lostOnly) setErrandFailure(null);
      try {
        const token = await getAccessToken();
        if (controller.signal.aborted) return;
        const [errands, lost] = await Promise.allSettled([
          !readErrands
            ? Promise.resolve({ content: [], totalPages: 0 })
            : listErrands(
                { keyword: query.trim() || undefined, page: nextPage, size: PAGE_SIZE },
                token,
                controller.signal
              ),
          readLost ? listLostItems(token, controller.signal) : Promise.resolve([]),
        ]);
        if (controller.signal.aborted) return;
        const result =
          readErrands && errands.status === "fulfilled" ? unpackPage(errands.value) : null;
        const lostItems = lost.status === "fulfilled" ? lost.value : [];
        const nextItems = [
          ...(result?.items ?? []).map(item => ({ ...item, board: "errand" })),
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
              [
                ...current.filter(
                  item =>
                    append ||
                    (item.board === "errand"
                      ? !readErrands || errands.status === "rejected"
                      : !readLost || lost.status === "rejected")
                ),
                ...nextItems,
              ].map(item => [`${item.board}-${item.id}`, item])
            ).values(),
          ]
            // Offset-less timestamps follow the device time zone at the time of this sort.
            .map(item => ({ item, key: chronologicalKey(item) }))
            .sort((a, b) => Number(b.key - a.key))
            .map(({ item }) => item)
        );
        if (result) {
          const boundary = result.items.reduce((earliest, item) => {
            const key = chronologicalKey(item);
            return earliest === null || key < earliest ? key : earliest;
          }, null);
          setErrandBoundary(previous => (append && boundary === null ? previous : boundary));
          setHasMore(result.hasMore);
          setPage(nextPage);
        }
        if (errands.status === "rejected")
          setErrandFailure({
            error: errands.reason,
            action: append ? "append" : "errand",
            page: nextPage,
          });
        if (lost.status === "rejected") setLostFailure({ error: lost.reason, action: "lost" });
      } catch (loadError) {
        if (controller.signal.aborted) return;
        if (lostOnly) setLostFailure({ error: loadError, action });
        else setErrandFailure({ error: loadError, action, page: nextPage });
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
      setPage(0);
      setHasMore(false);
      setErrandBoundary(null);
      loadItems();
      return () => {
        pending.current?.abort();
        pending.current = null;
      };
    }, [loadItems])
  );

  function search() {
    const nextQuery = keyword.trim();
    if (query === nextQuery) loadItems();
    // Expo Router decodes local params even when they come from setParams.
    else router.setParams({ q: nextQuery.replaceAll("%", "%25") });
  }

  function retry() {
    if (failure.error?.status === 401) router.push(ROUTES.LOGIN);
    else loadItems(failure.action, failure.page);
  }

  const header = (
    <View style={styles.header}>
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={23} color="#66686B" />
        <TextInput
          accessibilityLabel="심부름 검색"
          onChangeText={value => setSearchInput({ query, value })}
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
              setSearchInput({ query, value: "" });
              if (!query) loadItems();
              else router.setParams({ q: "" });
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
              onPress={() => router.setParams({ board: value })}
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
    </View>
  );

  // Older lost items stay buffered until the errand cursor has reached their date.
  const visibleItems =
    filter === "all" && hasMore
      ? items.filter(
          item =>
            item.board === "errand" ||
            (errandBoundary !== null && chronologicalKey(item) >= errandBoundary)
        )
      : items;

  let listContent = null;
  if (loading && items.length === 0) {
    listContent = (
      <View style={styles.stateBox}>
        <ActivityIndicator color="#608EFF" />
        <Text style={styles.stateText}>게시글을 불러오는 중이에요</Text>
      </View>
    );
  } else if (failure && items.length === 0) {
    listContent = (
      <View style={styles.stateBox}>
        <Text style={styles.stateTitle}>목록을 불러오지 못했어요</Text>
        <Text style={styles.stateText}>{failure.error?.message}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="심부름 목록 다시 불러오기"
          onPress={retry}
          style={styles.retryButton}
        >
          <Text style={styles.retryText}>
            {failure.error?.status === 401 ? "로그인하기" : "다시 시도"}
          </Text>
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
    <View style={boardLayout.root}>
      {header}
      <FlatList
        contentContainerStyle={styles.listContent}
        data={listContent ? [] : visibleItems}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        keyExtractor={item => `${item.board}-${item.id}`}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={listContent}
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.footerLoader} color="#608EFF" />
          ) : failure && items.length > 0 ? (
            <Pressable accessibilityRole="button" onPress={retry}>
              <Text accessibilityRole="alert">
                {failure.error?.status === 401
                  ? "다시 로그인해주세요."
                  : "일부 게시글을 불러오지 못했습니다. 다시 시도"}
              </Text>
            </Pressable>
          ) : null
        }
        onEndReached={() => {
          if (!loading && !loadingMore && !errandFailure && hasMore) loadItems("append", page + 1);
        }}
        onEndReachedThreshold={0.35}
        refreshControl={
          <RefreshControl
            refreshing={loading && items.length > 0}
            onRefresh={() => loadItems()}
            tintColor="#608EFF"
          />
        }
        renderItem={({ item }) => (
          <ErrandGridCard
            item={item}
            onPress={() => openBoardDetail(router, item.board, String(item.id), identityRevision)}
          />
        )}
        showsVerticalScrollIndicator={false}
      />
      <LinearGradient
        pointerEvents="none"
        colors={[`${SEMANTIC.background}00`, SEMANTIC.background]}
        style={styles.bottomFade}
      />
    </View>
  );
}

const styles = StyleSheet.create({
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
});
