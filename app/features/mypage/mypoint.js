import SubPageHeader from "@components/mypage/SubPageHeader";
import { PALETTE } from "@constants/theme/color";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { getPointHistory } from "@services/api/mypageApi";
import { getCachedUserStats, setCachedUserStats } from "@services/userStatsCache";
import { useEffect, useState } from "react";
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
  const [points, setPoints] = useState(0);
  const [filter, setFilter] = useState("all");
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);

  // 충전 / 출금 모달 상태
  const [actionModalVisible, setActionModalVisible] = useState(false);
  const [modalType, setModalType] = useState("charge"); // "charge" | "withdraw"
  const [inputAmount, setInputAmount] = useState("");

  useEffect(() => {
    let active = true;
    getPointHistory()
      .then(history => {
        if (active) setTransactions(history);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const openActionModal = type => {
    setModalType(type);
    setInputAmount("");
    setActionModalVisible(true);
  };

  const handleConfirmAction = () => {
    const amount = parseInt(inputAmount, 10);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert("알림", "올바른 금액을 입력해주세요.");
      return;
    }

    if (modalType === "withdraw" && amount > points) {
      Alert.alert("잔액 부족", "보유 포인트보다 큰 금액은 출금할 수 없습니다.");
      return;
    }

    if (modalType === "charge") {
      const newBalance = points + amount;
      setPoints(newBalance);
      getCachedUserStats().then(cached => {
        setCachedUserStats({ ...(cached || {}), points: newBalance });
      });
      const newTx = {
        id: `p-${Date.now()}`,
        title: "포인트 충전 (계좌이체)",
        type: "earn",
        amount: amount,
        balance: newBalance,
        date: "방금 전",
      };
      setTransactions([newTx, ...transactions]);
      setActionModalVisible(false);
      Alert.alert("충전 완료", `${amount.toLocaleString()} P가 성공적으로 충전되었습니다.`);
    } else {
      const newBalance = points - amount;
      setPoints(newBalance);
      getCachedUserStats().then(cached => {
        setCachedUserStats({ ...(cached || {}), points: newBalance });
      });
      const newTx = {
        id: `p-${Date.now()}`,
        title: "포인트 계좌 출금",
        type: "spend",
        amount: -amount,
        balance: newBalance,
        date: "방금 전",
      };
      setTransactions([newTx, ...transactions]);
      setActionModalVisible(false);
      Alert.alert("출금 완료", `${amount.toLocaleString()} P가 등록된 계좌로 송금되었습니다.`);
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
                {points.toLocaleString()} <Text style={styles.pointUnit}>P</Text>
              </Text>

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
                <Text style={styles.txBalance}>잔액 {item.balance.toLocaleString()} P</Text>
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
          ) : (
            <View style={styles.emptyContainer}>
              <Ionicons name="receipt-outline" size={44} color="#CBD5E1" />
              <Text style={styles.emptyText}>해당하는 포인트 내역이 없습니다.</Text>
            </View>
          )
        }
        ListFooterComponent={
          <View style={styles.guideCard}>
            <View style={styles.guideHeader}>
              <Ionicons name="information-circle-outline" size={18} color="#64748B" />
              <Text style={styles.guideTitle}>포인트 이용 안내</Text>
            </View>
            <Text style={styles.guideText}>
              • 1 P는 현금 1원의 가치를 지닙니다.{"\n"}• 심부름 수행이 완료되면 의뢰자의 확인 후
              즉시 지급됩니다.{"\n"}• 출금은 1,000 P 단위로 등록된 본인 인증 계좌로 신청 가능합니다.
            </Text>
          </View>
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
            <Text style={styles.modalTitle}>
              {modalType === "charge" ? "포인트 충전" : "계좌 출금"}
            </Text>
            <Text style={styles.modalSub}>
              {modalType === "charge"
                ? "충전할 금액(P)을 입력해주세요."
                : `출금할 금액(P)을 입력해주세요. (보유: ${points.toLocaleString()} P)`}
            </Text>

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
                onPress={handleConfirmAction}
                style={[styles.modalBtn, styles.modalConfirmBtn]}
              >
                <Text style={styles.modalConfirmText}>
                  {modalType === "charge" ? "충전하기" : "출금하기"}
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
    backgroundColor: "#F7F8FA",
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 110,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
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
