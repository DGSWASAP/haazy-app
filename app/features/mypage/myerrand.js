import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import SubPageHeader from "@components/mypage/SubPageHeader";
import { PALETTE, SEMANTIC } from "@constants/theme/color";
import { ROUTES } from "@routes/routes";
import {
  listMyErrands,
  listMyErrandsHistory,
  listMyErrandApplications,
  getErrandRole,
} from "@services/api/errand/errandApi";
import { useCurrentUser } from "@/providers/CurrentUserProvider";
import { getErrandStatusLabel } from "@constants/errands";
import { getAccessToken } from "@services/session";

const TABS = [
  { id: "history", label: "내 심부름 내역" },
  { id: "registered", label: "내가 등록한 일" },
  { id: "applied", label: "내가 신청한 일" },
];
const TAB_IDS = TABS.map(tab => tab.id);

const STATUS_MAP = {
  MATCHING: { label: "매칭대기", color: "#F59E0B", bg: "#FEF3C7" },
  IN_PROGRESS: { label: "진행중", color: PALETTE.green, bg: PALETTE.greenLight },
  MATCHED: { label: "매칭완료", color: "#2563EB", bg: "#EFF6FF" },
  COMPLETED: { label: "완료됨", color: "#64748B", bg: "#F1F5F9" },
  CANCELLED: { label: "취소됨", color: "#B43C3C", bg: "#FDECEC" },
};
const APPLICATION_STATUS_MAP = {
  APPLIED: { label: "선정 대기", color: "#F59E0B", bg: "#FEF3C7" },
  SELECTED: { label: "선정됨", color: PALETTE.green, bg: PALETTE.greenLight },
  REJECTED: { label: "선정 안 됨", color: "#64748B", bg: "#F1F5F9" },
  WITHDRAWN: { label: "신청 취소", color: "#64748B", bg: "#F1F5F9" },
};

export default function MyErrand() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { profile } = useCurrentUser();
  const routeTab = TAB_IDS.includes(params.tab) ? params.tab : null;
  const [activeTab, setActiveTab] = useState(routeTab ?? "history");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [errands, setErrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState(null);
  const pending = useRef(null);

  const [previousTabParam, setPreviousTabParam] = useState(routeTab);
  if (routeTab !== previousTabParam) {
    setPreviousTabParam(routeTab);
    if (routeTab && routeTab !== activeTab) {
      setActiveTab(routeTab);
      setStatusFilter("ALL");
    }
  }

  const loadData = useCallback(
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
      setError(null);
      try {
        const token = await getAccessToken();
        const fetchPage =
          activeTab === "applied"
            ? listMyErrandApplications
            : activeTab === "registered"
              ? listMyErrands
              : listMyErrandsHistory;
        const response = await fetchPage({ page: nextPage, size: 20 }, token, controller.signal);
        if (controller.signal.aborted) return;
        const items =
          activeTab === "applied"
            ? response.content.map(application => ({
                ...application,
                kind: "application",
                title: application.errandTitle,
              }))
            : response.content
                .map(item => ({
                  ...item,
                  id: String(item.id),
                  role: getErrandRole(item, profile.id),
                }))
                .filter(item =>
                  activeTab === "registered" ? item.role === "requested" : item.role !== null
                );
        setErrands(previous =>
          append
            ? [...new Map([...previous, ...items].map(item => [item.id, item])).values()]
            : items
        );
        setHasMore(response.totalPages > nextPage + 1);
        setPage(nextPage);
      } catch (error) {
        if (!controller.signal.aborted)
          setError({ message: error.message, page: nextPage, append });
      } finally {
        if (pending.current === controller && !controller.signal.aborted) {
          pending.current = null;
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [activeTab, profile.id]
  );

  useFocusEffect(
    useCallback(() => {
      setErrands([]);
      loadData();
      return () => {
        pending.current?.abort();
        pending.current = null;
      };
    }, [loadData])
  );

  const filteredErrands = errands.filter(item => {
    if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
    return true;
  });

  const handleAction = item => {
    // 전용 심부름 상세 라우팅 연동 (errandId 파라미터 전달)
    router.navigate({
      pathname: ROUTES.ERRAND_DETAIL,
      params: { id: item.kind === "application" ? item.errandId : item.id },
    });
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <SubPageHeader title="심부름 / 일 내역" />

      {/* 세그먼트 탭 전환 (내가 지원한 일 / 내가 요청한 일) */}
      <View style={styles.tabBarWrap}>
        <View style={styles.tabBar}>
          {TABS.map(tab => {
            const isSelected = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                onPress={() => {
                  if (tab.id === activeTab) return;
                  setActiveTab(tab.id);
                  setStatusFilter("ALL");
                }}
                style={[styles.tabButton, isSelected && styles.tabButtonActive]}
              >
                <Text style={[styles.tabButtonText, isSelected && styles.tabButtonTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* 상태 필터 칩 */}
      <View style={styles.filterRow}>
        {[
          { id: "ALL", label: "전체" },
          ...Object.entries(activeTab === "applied" ? APPLICATION_STATUS_MAP : STATUS_MAP).map(
            ([id, { label }]) => ({ id, label })
          ),
        ].map(chip => (
          <Pressable
            key={chip.id}
            accessibilityRole="button"
            accessibilityState={{ selected: statusFilter === chip.id }}
            onPress={() => setStatusFilter(chip.id)}
            style={[styles.statusChip, statusFilter === chip.id && styles.statusChipActive]}
          >
            <Text
              style={[
                styles.statusChipText,
                statusFilter === chip.id && styles.statusChipTextActive,
              ]}
            >
              {chip.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={PALETTE.green} />
          <Text style={styles.loadingText}>심부름 내역을 불러오는 중...</Text>
        </View>
      ) : error && errands.length === 0 ? (
        <View style={styles.centerContainer}>
          <Text accessibilityRole="alert">심부름 내역을 불러오지 못했습니다.</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="심부름 내역 다시 불러오기"
            onPress={() => loadData(error.page, error.append)}
          >
            <Text>다시 시도</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredErrands}
          onEndReached={() => {
            if (!loading && !loadingMore && !error && hasMore) loadData(page + 1, true);
          }}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator />
            ) : error ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="심부름 내역 다시 불러오기"
                onPress={() => loadData(error.page, error.append)}
              >
                <Text accessibilityRole="alert">내역을 더 불러오지 못했습니다. 다시 시도</Text>
              </Pressable>
            ) : null
          }
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            if (item.kind === "application") {
              const info = APPLICATION_STATUS_MAP[item.status];
              return (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => handleAction(item)}
                  style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                >
                  <View style={styles.cardHeader}>
                    <View style={styles.categoryBadge}>
                      <Text style={styles.categoryBadgeText}>신청</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: info.bg }]}>
                      <Text style={[styles.statusBadgeText, { color: info.color }]}>
                        {info.label}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardTitle}>{item.title || "제목 없는 심부름"}</Text>
                  {item.message ? (
                    <Text style={styles.cardContent} numberOfLines={2}>
                      {item.message}
                    </Text>
                  ) : null}
                  <View style={styles.metaRow}>
                    <View style={styles.dateWrap}>
                      <Ionicons name="calendar-outline" size={14} color="#64748B" />
                      <Text style={styles.metaText}>
                        {item.createdAt ? new Date(item.createdAt).toLocaleDateString("ko-KR") : ""}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            }
            const statusInfo = Object.hasOwn(STATUS_MAP, item.status)
              ? STATUS_MAP[item.status]
              : { color: "#64748B", bg: "#F1F5F9" };
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => handleAction(item)}
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.categoryBadge}>
                    <Text style={styles.categoryBadgeText}>
                      {item.role === "requested" ? "요청" : "수행"}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: statusInfo.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: statusInfo.color }]}>
                      {getErrandStatusLabel(item.status)}
                    </Text>
                  </View>
                </View>

                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardContent} numberOfLines={2}>
                  {item.content}
                </Text>

                <View style={styles.metaRow}>
                  <View style={styles.locationWrap}>
                    <Ionicons name="location-outline" size={14} color="#64748B" />
                    <Text style={styles.metaText}>{item.location || "위치 정보 준비 중"}</Text>
                  </View>
                  <View style={styles.dateWrap}>
                    <Ionicons name="calendar-outline" size={14} color="#64748B" />
                    <Text style={styles.metaText}>
                      {item.createdAt ? new Date(item.createdAt).toLocaleDateString("ko-KR") : ""}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardDivider} />

                <View style={styles.cardFooter}>
                  <View>
                    <Text style={styles.rewardLabel}>심부름 보상</Text>
                    <Text style={styles.rewardPrice}>
                      {item.price?.toLocaleString()}
                      <Text style={styles.currencyUnit}>P</Text>
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.navigate(ROUTES.CHAT)}
                    style={styles.chatButton}
                  >
                    <Ionicons name="chatbubble-ellipses-outline" size={16} color={PALETTE.green} />
                    <Text style={styles.chatButtonText}>채팅 목록</Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="bicycle-outline" size={56} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>
                {activeTab === "history"
                  ? "심부름 내역이 없습니다."
                  : activeTab === "applied"
                    ? "신청한 심부름이 없습니다."
                    : "등록한 심부름이 없습니다."}
              </Text>
              <Text style={styles.emptySubtitle}>캠퍼스 친구들과 작은 도움을 주고받아보세요!</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.navigate(ROUTES.ERRANDS)}
                style={styles.exploreButton}
              >
                <Text style={styles.exploreButtonText}>심부름 둘러보기</Text>
              </Pressable>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: SEMANTIC.background,
  },
  tabBarWrap: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "#E2E8F0",
    borderRadius: 14,
    padding: 4,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  tabButtonActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  tabButtonText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#64748B",
  },
  tabButtonTextActive: {
    fontWeight: "700",
    color: "#111111",
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 8,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  statusChipActive: {
    backgroundColor: "#111111",
    borderColor: "#111111",
  },
  statusChipText: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "500",
  },
  statusChipTextActive: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 110,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.04)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 10,
    elevation: 1,
  },
  cardPressed: {
    opacity: 0.8,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  categoryBadge: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  categoryBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1E293B",
    marginBottom: 6,
  },
  cardContent: {
    fontSize: 13,
    lineHeight: 19,
    color: "#64748B",
    marginBottom: 12,
  },
  metaRow: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
  },
  locationWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  dateWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: "#64748B",
  },
  cardDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 12,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rewardLabel: {
    fontSize: 11,
    color: "#94A3B8",
    marginBottom: 2,
  },
  rewardPrice: {
    fontSize: 17,
    fontWeight: "800",
    color: "#111111",
  },
  currencyUnit: {
    fontSize: 13,
    fontWeight: "600",
    color: PALETTE.green,
    marginLeft: 2,
  },
  chatButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: PALETTE.greenLight,
  },
  chatButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: PALETTE.greenDark,
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 80,
  },
  loadingText: {
    fontSize: 14,
    color: "#94A3B8",
    marginTop: 12,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1E293B",
    marginTop: 14,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#94A3B8",
    marginTop: 6,
    textAlign: "center",
  },
  exploreButton: {
    marginTop: 20,
    backgroundColor: PALETTE.green,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  exploreButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
});
