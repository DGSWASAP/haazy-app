import ErrandGridCard from "../../components/errand/ErrandGridCard";
import BackIcon from "../../components/BackIcon";
import { LinearGradient } from "expo-linear-gradient";
import { boardLayout } from "../../constants/theme/boardLayout";
import { SEMANTIC } from "../../constants/theme/color";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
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
import { listLostItems, listLostPage } from "../../services/api/lostFound/lostFoundApi";
import { getAccessToken } from "../../services/session";
import { boardView, emptyBoards, mergeBoards } from "./explorePages";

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

export default function LostFoundScreen() {
  const router = useRouter();
  const identityRevision = useIdentityRevision();
  const { board, q } = useLocalSearchParams();
  const filter = board === "errand" || board === "lost" ? board : "all";
  const query = typeof q === "string" ? q.trim() : "";
  const [boards, setBoards] = useState(emptyBoards);
  const [searchInput, setSearchInput] = useState({ query, value: query });
  const keyword = searchInput.query === query ? searchInput.value : query;
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const pending = useRef(null);
  const failure = loading || loadingMore ? null : (boards.errand.failure ?? boards.lost.failure);
  const offset = new Date().getTimezoneOffset();
  const { items, next } = useMemo(() => boardView(boards, offset), [boards, offset]);

  if (searchInput.query !== query) setSearchInput({ query, value: query });

  const loadItems = useCallback(
    async (action = "refresh", page = 0, reuse = false) => {
      const readErrands = filter !== "lost" && action !== "lost";
      const readLost = filter !== "errand" && action !== "errand";
      if (action !== "refresh" && pending.current) return;
      pending.current?.abort();
      const controller = new AbortController();
      const { signal } = controller;
      pending.current = controller;
      setLoading(page === 0);
      setLoadingMore(page > 0);
      try {
        const session = getAccessToken();
        async function readErrandPage() {
          const token = await session;
          if (signal.aborted) return;
          const result = await listErrands(
            { keyword: query || undefined, page, size: PAGE_SIZE, reuse },
            token,
            signal
          );
          return unpackPage(result);
        }

        async function readLostPage() {
          const token = await session;
          if (signal.aborted) return;
          if (!query) return listLostPage(token, signal, { page, reuse });
          // The lost-items endpoint has no keyword filter. Search every page on explicit search.
          const rows = await listLostItems(token, signal, { reuse: false });
          const term = query.toLocaleLowerCase();
          return {
            items: rows.filter(item =>
              `${item.title} ${item.content || ""} ${item.location || ""}`
                .toLocaleLowerCase()
                .includes(term)
            ),
            hasMore: false,
          };
        }

        const [errand, lost] = await Promise.allSettled([
          readErrands ? readErrandPage() : null,
          readLost ? readLostPage() : null,
        ]);
        if (signal.aborted) return;
        setBoards(current => mergeBoards(current, { errand, lost }, page));
      } finally {
        if (pending.current === controller && !signal.aborted) {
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
      setBoards(emptyBoards);
      loadItems("refresh", 0, !query);
      return () => {
        pending.current?.abort();
        pending.current = null;
      };
    }, [loadItems, query])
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

  function loadMore() {
    if (!loading && !loadingMore && next && !boards[next].failure)
      loadItems(next, boards[next].page + 1);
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
        data={listContent ? [] : items}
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
          ) : next && !loading ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="게시글 더 불러오기"
              onPress={loadMore}
              style={[styles.retryButton, { alignSelf: "center" }]}
            >
              <Text style={styles.retryText}>게시글 더 불러오기</Text>
            </Pressable>
          ) : null
        }
        onEndReached={loadMore}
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
