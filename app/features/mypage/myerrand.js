import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import SubPageHeader from "@components/mypage/SubPageHeader";
import { PALETTE } from "@constants/theme/color";
import { ROUTES } from "@routes/routes";
import { getMyErrands, getMyErrandsHistory } from "@services/api/mypageApi";
import { getAccessToken } from "@services/session";

const TABS = [
  { id: "history", label: "내 심부름 내역" },
  { id: "registered", label: "내가 등록한 일" },
];

const STATUS_MAP = {
  MATCHING: { label: "매칭대기", color: "#F59E0B", bg: "#FEF3C7" },
  IN_PROGRESS: { label: "진행중", color: PALETTE.green, bg: PALETTE.greenLight },
  MATCHED: { label: "매칭완료", color: "#2563EB", bg: "#EFF6FF" },
  COMPLETED: { label: "완료됨", color: "#64748B", bg: "#F1F5F9" },
};

export default function MyErrand() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [activeTab, setActiveTab] = useState(
    params.tab === "registered" ? "registered" : "history"
  );
  const [statusFilter, setStatusFilter] = useState("ALL"); // ALL | IN_PROGRESS | COMPLETED
  const [errands, setErrands] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (params.tab === "registered") {
      setActiveTab("registered");
    } else if (params.tab === "history") {
      setActiveTab("history");
    }
  }, [params.tab]);

  const loadData = useCallback(() => {
    let active = true;
    setLoading(true);

    getAccessToken()
      .then(token => {
        if (activeTab === "registered") {
          return getMyErrands({ page: 0, size: 50 }, token);
        }
        return getMyErrandsHistory({ page: 0, size: 50 }, token);
      })
      .then(data => {
        if (active) setErrands(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        // Mock fallback handles errors
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const filteredErrands = errands.filter(item => {
    if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
    return true;
  });

  const handleAction = item => {
    // 전용 심부름 상세 라우팅 연동 (errandId 파라미터 전달)
    router.navigate({
      pathname: ROUTES.ERRANDS,
      params: { errandId: item.id },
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
                onPress={() => setActiveTab(tab.id)}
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
          { id: "IN_PROGRESS", label: "진행중" },
          { id: "COMPLETED", label: "완료됨" },
        ].map(chip => (
          <Pressable
            key={chip.id}
            accessibilityRole="button"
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
      ) : (
        <FlatList
          data={filteredErrands}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const statusInfo = STATUS_MAP[item.status] || STATUS_MAP.IN_PROGRESS;
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => handleAction(item)}
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.categoryBadge}>
                    <Text style={styles.categoryBadgeText}>{item.category}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: statusInfo.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: statusInfo.color }]}>
                      {statusInfo.label}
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
                    <Text style={styles.metaText}>{item.location}</Text>
                  </View>
                  <View style={styles.dateWrap}>
                    <Ionicons name="calendar-outline" size={14} color="#64748B" />
                    <Text style={styles.metaText}>{item.date}</Text>
                  </View>
                </View>

                <View style={styles.cardDivider} />

                <View style={styles.cardFooter}>
                  <View>
                    <Text style={styles.rewardLabel}>심부름 보상</Text>
                    <Text style={styles.rewardPrice}>
                      {item.price?.toLocaleString()}
                      <Text style={styles.currencyUnit}>원</Text>
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.navigate(ROUTES.CHAT)}
                    style={styles.chatButton}
                  >
                    <Ionicons name="chatbubble-ellipses-outline" size={16} color={PALETTE.green} />
                    <Text style={styles.chatButtonText}>채팅하기</Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="bicycle-outline" size={56} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>
                {activeTab === "applied"
                  ? "지원한 심부름 내역이 없습니다."
                  : "요청한 심부름 내역이 없습니다."}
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
    backgroundColor: "#F7F8FA",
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
