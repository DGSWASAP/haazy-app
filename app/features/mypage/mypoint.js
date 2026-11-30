import SubPageHeader from "@components/mypage/SubPageHeader";
import { PALETTE, SEMANTIC } from "@constants/theme/color";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { getMyPointSummary, listMyPointTransactions } from "@services/api/mypageApi";
import { useCurrentUser } from "@/providers/CurrentUserProvider";
import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const FILTERS = [
  { id: "all", label: "전체" },
  { id: "earn", label: "적립 (+)" },
  { id: "spend", label: "사용 (-)" },
];

export default function MyPoint() {
  const {
    profile,
    stats,
    error: profileError,
    refreshProfile,
    previewPointsDelta,
    updatePreviewPoints,
  } = useCurrentUser();
  const points = stats.points;
  const [historyError, setHistoryError] = useState(null);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const pending = useRef(null);
  const [savingPreview, setSavingPreview] = useState(false);
  const [filter, setFilter] = useState("all");
  const [history, setHistory] = useState({ ownerId: profile.id, items: [] });
  const transactions = history.ownerId === profile.id ? history.items : [];
  const [loading, setLoading] = useState(true);

  // 충전 / 출금 모달 상태
  const [actionModalVisible, setActionModalVisible] = useState(false);
  const [inputAmount, setInputAmount] = useState("");

  // 보관·사용 가능·지급 대기액. undefined는 불러오는 중, null은 조회 실패.
  const [summary, setSummary] = useState({ ownerId: profile.id, value: undefined });
  const pointSummary = summary.ownerId === profile.id ? summary.value : undefined;
  const summaryRequest = useRef(null);
  const loadSummary = useCallback(() => {
    summaryRequest.current?.abort();
    const controller = new AbortController();
    summaryRequest.current = controller;
    const ownerId = profile.id;
    setSummary({ ownerId, value: undefined });
    getMyPointSummary(undefined, controller.signal)
      .then(value => !controller.signal.aborted && setSummary({ ownerId, value }))
      .catch(() => !controller.signal.aborted && setSummary({ ownerId, value: null }));
  }, [profile.id]);

  const loadHistory = useCallback(
    async (nextPage = 0, append = false) => {
      if (append && pending.current) return;
      if (!append) {
        // 첫 페이지 조회(진입·당겨서 새로고침·첫 페이지 재시도)마다 잔액과 요약도 새로 받는다.
        refreshProfile();
        loadSummary();
      }
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      setLoading(true);
      setHistoryError(null);
      if (!append) {
        setHistory({ ownerId: profile.id, items: [] });
        setPage(0);
        setHasMore(false);
      }
      try {
        const response = await listMyPointTransactions(
          { page: nextPage, size: 20 },
          undefined,
          controller.signal
        );
        if (controller.signal.aborted) return;
        setHistory(previous => ({
          ownerId: profile.id,
          items:
            append && previous.ownerId === profile.id
              ? [
                  ...new Map(
                    [...previous.items, ...response.content].map(item => [item.id, item])
                  ).values(),
                ]
              : response.content,
        }));
        setPage(response.number);
        setHasMore(response.totalPages > response.number + 1);
      } catch (error) {
        if (!controller.signal.aborted) setHistoryError({ error, page: nextPage, append });
      } finally {
        if (pending.current === controller && !controller.signal.aborted) {
          pending.current = null;
          setLoading(false);
        }
      }
    },
    [profile.id, refreshProfile, loadSummary]
  );
  useFocusEffect(
    useCallback(() => {
      loadHistory();
      return () => {
        pending.current?.abort();
        pending.current = null;
        summaryRequest.current?.abort();
        summaryRequest.current = null;
      };
    }, [loadHistory])
  );

  const openActionModal = type => {
    if (type === "withdraw") {
      Alert.alert("준비 중", "현금 출금 기능은 아직 제공하지 않습니다.");
      return;
    }
    setInputAmount("");
    setActionModalVisible(true);
  };

  const handleConfirmAction = async () => {
    const amount = Number(inputAmount);
    if (
      !/^\d+$/.test(inputAmount) ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      !Number.isSafeInteger(previewPointsDelta + amount)
    ) {
      Alert.alert("알림", "올바른 금액을 입력해주세요.");
      return;
    }
    setSavingPreview(true);
    try {
      await updatePreviewPoints(previewPointsDelta + amount);
      setHistory(previous => ({
        ownerId: profile.id,
        items: [
          {
            id: `preview-${Date.now()}`,
            title: "포인트 충전 체험",
            type: "earn",
            amount,
            balance: null,
            date: "방금 전",
          },
          ...(previous.ownerId === profile.id ? previous.items : []),
        ],
      }));
      setActionModalVisible(false);
      Alert.alert(
        "충전 체험 완료",
        `${amount.toLocaleString()} P를 체험용으로 추가했습니다. 실제 사용 가능한 잔액에는 반영되지 않습니다.`
      );
    } catch (error) {
      Alert.alert("저장 실패", error.message);
    } finally {
      setSavingPreview(false);
    }
  };

  const filteredTransactions = transactions.filter(tx => {
    if (filter === "earn") return tx.type === "earn";
    if (filter === "spend") return tx.type === "spend";
    return true;
  });

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <SubPageHeader title="포인트 내역" />

      <FlatList
        data={filteredTransactions}
        refreshing={loading}
        onRefresh={() => loadHistory()}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            {/* 상단 포인트 잔액 카드 */}
            <View style={styles.balanceCard}>
              <View style={styles.balanceHeader}>
                <View style={styles.coinIconWrap}>
                  <MaterialCommunityIcons
                    name="star-four-points-circle"
                    size={26}
                    color={PALETTE.green}
                  />
                </View>
                <Text style={styles.balanceLabel}>보유 포인트</Text>
              </View>

              <Text style={styles.balanceValue}>
                {points === null ? "—" : points.toLocaleString()}{" "}
                <Text style={styles.pointUnit}>P</Text>
              </Text>

              <View style={styles.summaryRow}>
                {[
                  ["사용 가능", pointSummary?.availableBalance],
                  ["심부름 보관 중", pointSummary?.reservedPoints],
                  ["받을 예정", pointSummary?.pendingRewardPoints],
                ].map(([label, value]) => (
                  <View key={label} style={styles.summaryItem}>
                    <Text style={styles.summaryValue}>
                      {typeof value === "number" ? `${value.toLocaleString()} P` : "—"}
                    </Text>
                    <Text style={styles.summaryLabel}>{label}</Text>
                  </View>
                ))}
              </View>
              {pointSummary === null ? (
                <Text accessibilityRole="alert">보관·사용 가능 포인트를 확인하지 못했습니다.</Text>
              ) : null}

              <Text>충전 체험 포인트: {previewPointsDelta.toLocaleString()} P</Text>
              {profileError ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="포인트 잔액 다시 확인"
                  onPress={() => refreshProfile()}
                >
                  <Text accessibilityRole="alert">
                    잔액을 최신 정보로 갱신하지 못했습니다. 다시 확인
                  </Text>
                </Pressable>
              ) : null}
              {historyError ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="포인트 내역 다시 시도"
                  disabled={loading}
                  onPress={() => loadHistory(historyError.page, historyError.append)}
                >
                  <Text accessibilityRole="alert">
                    포인트 내역을 불러오지 못했습니다. 다시 시도
                  </Text>
                </Pressable>
              ) : null}
              {/* 충전 / 출금 버튼 */}
              <View style={styles.actionButtonsRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="포인트 충전하기"
                  onPress={() => openActionModal("charge")}
                  style={({ pressed }) => [
                    styles.actionButton,
                    styles.chargeButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.chargeButtonText}>충전하기</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="포인트 출금하기"
                  onPress={() => openActionModal("withdraw")}
                  style={({ pressed }) => [
                    styles.actionButton,
                    styles.withdrawButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="arrow-up-circle-outline" size={18} color="#111111" />
                  <Text style={styles.withdrawButtonText}>출금하기</Text>
                </Pressable>
              </View>
            </View>

            {/* 필터 칩 */}
            <View style={styles.filterSection}>
              <Text style={styles.historyTitle}>포인트 이용 내역</Text>
              <View style={styles.chipsRow}>
                {FILTERS.map(f => (
                  <Pressable
                    key={f.id}
                    accessibilityRole="tab"
                    accessibilityLabel={f.label}
                    onPress={() => setFilter(f.id)}
                    style={[styles.filterChip, filter === f.id && styles.filterChipActive]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        filter === f.id && styles.filterChipTextActive,
                      ]}
                    >
                      {f.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </>
        }
        renderItem={({ item }) => {
          const isEarn = item.type === "earn";
          return (
            <View style={styles.txItem}>
              <View style={[styles.txIconWrap, isEarn ? styles.txIconEarn : styles.txIconSpend]}>
                <Ionicons
                  name={isEarn ? "arrow-down" : "arrow-up"}
                  size={18}
                  color={isEarn ? PALETTE.green : "#64748B"}
                />
              </View>

              <View style={styles.txMeta}>
                <Text style={styles.txTitle}>{item.title}</Text>
                <Text style={styles.txDate}>{item.date}</Text>
              </View>

              <View style={styles.txAmountWrap}>
                <Text
                  style={[styles.txAmount, isEarn ? styles.txAmountEarn : styles.txAmountSpend]}
                >
                  {isEarn ? `+${item.amount.toLocaleString()}` : item.amount.toLocaleString()} P
                </Text>
                <Text style={styles.txBalance}>
                  잔액 {item.balance == null ? "—" : item.balance.toLocaleString()} P
                </Text>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyContainer}>
              <ActivityIndicator size="small" color={PALETTE.green} />
              <Text style={styles.emptyText}>포인트 내역을 불러오는 중...</Text>
            </View>
          ) : historyError ? null : (
            <View style={styles.emptyContainer}>
              <Ionicons name="receipt-outline" size={44} color="#CBD5E1" />
              <Text style={styles.emptyText}>해당하는 포인트 내역이 없습니다.</Text>
            </View>
          )
        }
        ListFooterComponent={
          <>
            {loading && transactions.length ? <ActivityIndicator /> : null}
            {hasMore && !historyError ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="포인트 내역 더 보기"
                disabled={loading}
                onPress={() => loadHistory(page + 1, true)}
                style={styles.guideCard}
              >
                <Text>{loading ? "불러오는 중..." : "내역 더 보기"}</Text>
              </Pressable>
            ) : null}
            <View style={styles.guideCard}>
              <View style={styles.guideHeader}>
                <Ionicons name="information-circle-outline" size={18} color="#64748B" />
                <Text style={styles.guideTitle}>포인트 이용 안내</Text>
              </View>
              <Text style={styles.guideText}>
                심부름 보상은 요청자가 완료를 확인한 뒤 지급됩니다.{"\n"}
                물건 구매 비용은 참여자끼리 별도로 정산합니다.{"\n"}
                충전은 체험 기능이며 현금 결제·출금은 준비 중입니다.
              </Text>
            </View>
          </>
        }
      />

      {/* 충전 / 출금 모달 */}
      <Modal
        visible={actionModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setActionModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>포인트 충전 체험</Text>
            <Text style={styles.modalSub}>체험할 금액(P)을 입력해주세요.</Text>

            <TextInput
              keyboardType="number-pad"
              placeholder="예: 5000"
              placeholderTextColor="#94A3B8"
              value={inputAmount}
              onChangeText={setInputAmount}
              style={styles.modalInput}
              autoFocus
            />

            {/* 빠른 입력 칩 */}
            <View style={styles.quickAddRow}>
              {[1000, 5000, 10000].map(val => (
                <Pressable
                  key={val}
                  onPress={() => setInputAmount(String((parseInt(inputAmount, 10) || 0) + val))}
                  style={styles.quickAddChip}
                >
                  <Text style={styles.quickAddText}>+{val.toLocaleString()}</Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.modalButtonsRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setActionModalVisible(false)}
                style={[styles.modalBtn, styles.modalCancelBtn]}
              >
                <Text style={styles.modalCancelText}>취소</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="포인트 금액 확인"
                disabled={savingPreview}
                onPress={handleConfirmAction}
                style={[styles.modalBtn, styles.modalConfirmBtn]}
              >
                <Text style={styles.modalConfirmText}>
                  {savingPreview ? "저장 중..." : "충전하기"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: SEMANTIC.background,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 110,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  summaryRow: { flexDirection: "row", gap: 8, marginVertical: 12 },
  summaryItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#F4F7F5",
    alignItems: "center",
    gap: 2,
  },
  summaryValue: { color: "#111111", fontSize: 14, fontWeight: "700" },
  summaryLabel: { color: "#64748B", fontSize: 11 },
  balanceCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.04)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 16,
    elevation: 2,
  },
  balanceHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  coinIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: PALETTE.greenLight,
    alignItems: "center",
    justifyContent: "center",
  },
  balanceLabel: {
    fontSize: 14,
    color: "#64748B",
    fontWeight: "500",
  },
  balanceValue: {
    fontSize: 32,
    fontWeight: "800",
    color: "#111111",
    marginTop: 12,
    letterSpacing: -0.5,
  },
  pointUnit: {
    fontSize: 22,
    fontWeight: "600",
    color: PALETTE.green,
  },
  actionButtonsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 20,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
  },
  pressed: {
    opacity: 0.8,
  },
  chargeButton: {
    backgroundColor: "#111111",
  },
  chargeButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  withdrawButton: {
    backgroundColor: "#F1F5F9",
  },
  withdrawButtonText: {
    color: "#111111",
    fontSize: 14,
    fontWeight: "600",
  },
  filterSection: {
    marginTop: 26,
    marginBottom: 12,
  },
  historyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111111",
    marginBottom: 12,
  },
  chipsRow: {
    flexDirection: "row",
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  filterChipActive: {
    backgroundColor: "#111111",
    borderColor: "#111111",
  },
  filterChipText: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "500",
  },
  filterChipTextActive: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  txItem: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.03)",
  },
  txIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  txIconEarn: {
    backgroundColor: PALETTE.greenLight,
  },
  txIconSpend: {
    backgroundColor: "#F1F5F9",
  },
  txMeta: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
  },
  txTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1E293B",
  },
  txDate: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 4,
  },
  txAmountWrap: {
    alignItems: "flex-end",
  },
  txAmount: {
    fontSize: 15,
    fontWeight: "700",
  },
  txAmountEarn: {
    color: PALETTE.green,
  },
  txAmountSpend: {
    color: "#1E293B",
  },
  txBalance: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 4,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 14,
    color: "#94A3B8",
    marginTop: 10,
  },
  guideCard: {
    marginTop: 20,
    padding: 16,
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
  },
  guideHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  guideTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
  guideText: {
    fontSize: 12,
    lineHeight: 18,
    color: "#64748B",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalContent: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111111",
  },
  modalSub: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 6,
    marginBottom: 16,
  },
  modalInput: {
    height: 48,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#111111",
  },
  quickAddRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    marginBottom: 20,
  },
  quickAddChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
  },
  quickAddText: {
    fontSize: 12,
    color: "#475569",
    fontWeight: "500",
  },
  modalButtonsRow: {
    flexDirection: "row",
    gap: 10,
  },
  modalBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCancelBtn: {
    backgroundColor: "#F1F5F9",
  },
  modalCancelText: {
    color: "#475569",
    fontWeight: "600",
  },
  modalConfirmBtn: {
    backgroundColor: PALETTE.green,
  },
  modalConfirmText: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
});
