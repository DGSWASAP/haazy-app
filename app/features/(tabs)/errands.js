import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { getErrandStatusLabel } from "../../../src/constants/errands";
import { ROUTES } from "../../../src/routes/routes";
import { listErrands } from "../../../src/services/api/errand/errandApi";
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

function getImage(item) {
  const image =
    item?.thumbnailUrl ??
    item?.imageUrl ??
    (Array.isArray(item?.images) ? (item.images[0]?.url ?? item.images[0]) : null);
  return typeof image === "string" && image.length > 0 ? image : null;
}

function getTimeLabel(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return "방금 전";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days}일 전` : date.toLocaleDateString("ko-KR");
}

function ErrandCard({ item, onPress }) {
  const image = getImage(item);
  const status = item.status;
  const isClosed = status === "COMPLETED";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      {image ? <Image source={{ uri: image }} resizeMode="cover" style={styles.thumbnail} /> : null}
      <View style={styles.cardBody}>
        <View style={styles.metaRow}>
          <Text style={styles.time}>{getTimeLabel(item.createdAt)}</Text>
        </View>
        <Text numberOfLines={2} style={styles.title}>
          {item.title || "제목 없는 심부름"}
        </Text>
        <Text numberOfLines={1} style={styles.description}>
          {item.content || ""}
        </Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{Number(item.price || 0).toLocaleString("ko-KR")}P</Text>
          <Text style={[styles.status, isClosed && styles.closedStatus]}>
            {getErrandStatusLabel(status)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export default function Errands() {
  const router = useRouter();
  const [items, setItems] = useState([]);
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
        const response = await listErrands(
          { keyword: query.trim() || undefined, page: nextPage, size: PAGE_SIZE },
          token,
          controller.signal
        );
        if (controller.signal.aborted) return;
        const result = unpackPage(response);
        setItems(current =>
          append
            ? [
                ...new Map(
                  [...current, ...result.items].map(item => [String(item.id), item])
                ).values(),
              ]
            : result.items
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
    [query]
  );

  useFocusEffect(
    useCallback(() => {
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
    <View>
      <View style={styles.header}>
        <Text style={styles.heading}>대신해요</Text>
        <Text style={styles.campus}>교내</Text>
      </View>
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={19} color="#9299A7" />
        <TextInput
          accessibilityLabel="심부름 검색"
          onChangeText={setKeyword}
          onSubmitEditing={search}
          placeholder="심부름 검색"
          placeholderTextColor="#9AA0AC"
          returnKeyType="search"
          style={styles.searchInput}
          value={keyword}
        />
        {keyword.length > 0 && (
          <Pressable
            accessibilityLabel="검색어 지우기"
            onPress={() => {
              setKeyword("");
              setQuery("");
            }}
          >
            <Ionicons name="close-circle" size={19} color="#AAB0BC" />
          </Pressable>
        )}
      </View>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>최근 올라온 심부름</Text>
        <Pressable
          accessibilityLabel="목록 새로고침"
          onPress={() => loadItems(0, false)}
          style={styles.refreshButton}
        >
          <Ionicons name="refresh-outline" size={20} color="#7E8797" />
        </Pressable>
      </View>
    </View>
  );

  let listContent = null;
  if (loading && items.length === 0) {
    listContent = (
      <View style={styles.stateBox}>
        <ActivityIndicator color="#608EFF" />
        <Text style={styles.stateText}>심부름을 불러오는 중이에요</Text>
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
          {query ? "검색 결과가 없어요" : "아직 등록된 심부름이 없어요"}
        </Text>
        <Text style={styles.stateText}>
          {query ? "다른 검색어로 찾아보세요." : "새로운 심부름 글이 올라오면 여기에 보여요."}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <FlatList
        contentContainerStyle={styles.listContent}
        data={listContent ? [] : items}
        keyExtractor={(item, index) => String(item.id ?? `errand-${index}`)}
        ListHeaderComponent={header}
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
          <ErrandCard
            item={item}
            onPress={() =>
              router.push({ pathname: ROUTES.ERRAND_DETAIL, params: { id: String(item.id) } })
            }
          />
        )}
        showsVerticalScrollIndicator={false}
      />
      <Pressable
        accessibilityLabel="새 심부름 글쓰기"
        accessibilityRole="button"
        onPress={() => router.push(ROUTES.ERRAND_WRITE)}
        style={({ pressed }) => [styles.writeButton, pressed && styles.writePressed]}
      >
        <Ionicons name="create-outline" color="#fff" size={21} />
        <Text style={styles.writeText}>글쓰기</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F8F8F8", width: "100%", maxWidth: 600, alignSelf: "center" },
  listContent: { paddingBottom: 112, flexGrow: 1 },
  header: {
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heading: { color: "#22252B", fontSize: 27, fontWeight: "800", letterSpacing: -0.8 },
  campus: { color: "#777D87", fontSize: 13, fontWeight: "600" },
  searchBox: {
    height: 46,
    marginHorizontal: 22,
    marginBottom: 18,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchInput: { flex: 1, color: "#20242C", fontSize: 14, paddingVertical: 0 },
  sectionHeader: {
    paddingHorizontal: 24,
    paddingBottom: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: { color: "#292E39", fontSize: 16, fontWeight: "700" },
  refreshButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    minHeight: 108,
    marginHorizontal: 22,
    paddingVertical: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E8E9EC",
    flexDirection: "row",
    gap: 12,
  },
  cardPressed: { opacity: 0.82 },
  thumbnail: { width: 92, height: 92, borderRadius: 10, backgroundColor: "#EEF1F6" },
  cardBody: { flex: 1, justifyContent: "center", minWidth: 0 },
  metaRow: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  time: { color: "#888D96", fontSize: 11 },
  title: { color: "#272C36", fontSize: 15, lineHeight: 21, fontWeight: "700", marginBottom: 3 },
  description: { color: "#777D87", fontSize: 12, lineHeight: 18 },
  priceRow: {
    marginTop: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  price: { color: "#20242C", fontSize: 15, fontWeight: "800" },
  status: { color: "#4D8A65", fontSize: 11, fontWeight: "600" },
  closedStatus: { color: "#888D96" },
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
  writeButton: {
    position: "absolute",
    right: 22,
    bottom: 18,
    height: 54,
    paddingHorizontal: 21,
    borderRadius: 28,
    backgroundColor: "#608EFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    elevation: 5,
    shadowColor: "#608EFF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
  },
  writePressed: { opacity: 0.82 },
  writeText: { color: "#fff", fontSize: 15, fontWeight: "700" },
});
