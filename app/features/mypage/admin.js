import SubPageHeader from "@components/mypage/SubPageHeader";
import { Ionicons } from "@expo/vector-icons";
import { createUser, deleteUser, getUser, updateUser } from "@services/api/admin/adminApi";
import { getAccessToken } from "@services/session";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const GRADES = ["BRONZE", "SILVER", "GOLD", "VIP", "ADMIN"];

const GRADE_STYLES = {
  ADMIN: { label: "관리자", bg: "#EDE9FE", text: "#6D28D9" },
  VIP: { label: "VIP", bg: "#FEF3C7", text: "#B45309" },
  GOLD: { label: "골드", bg: "#FEF9C3", text: "#A16207" },
  SILVER: { label: "실버", bg: "#F1F5F9", text: "#475569" },
  BRONZE: { label: "브론즈", bg: "#FFEDD5", text: "#C2410C" },
};

export default function AdminScreen() {
  const [searchEmail, setSearchEmail] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchedUser, setSearchedUser] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);

  // 생성 모달 상태
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createName, setCreateName] = useState("");
  const [createNickname, setCreateNickname] = useState("");
  const [createGrade, setCreateGrade] = useState("BRONZE");
  const [creating, setCreating] = useState(false);

  // 수정 모달 상태
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editName, setEditName] = useState("");
  const [editNickname, setEditNickname] = useState("");
  const [editGrade, setEditGrade] = useState("BRONZE");
  const [updating, setUpdating] = useState(false);

  // 사용자 조회 (GET /auth/admin/users/{email})
  const handleSearch = async () => {
    const email = searchEmail.trim();
    if (!email) {
      Alert.alert("알림", "조회할 사용자의 이메일을 입력해주세요.");
      return;
    }

    setSearching(true);
    setHasSearched(true);
    try {
      const token = await getAccessToken();
      const user = await getUser(email, token);
      setSearchedUser(user);
    } catch (err) {
      setSearchedUser(null);
      const msg =
        err?.status === 404
          ? "해당 이메일의 사용자를 찾을 수 없습니다."
          : err?.status === 403
            ? "관리자 권한이 없습니다."
            : err?.message || "사용자 조회 중 오류가 발생했습니다.";
      Alert.alert("조회 실패", msg);
    } finally {
      setSearching(false);
    }
  };

  // 새 사용자 생성 (POST /auth/admin/users)
  const handleCreateUser = async () => {
    const email = createEmail.trim();
    const password = createPassword;
    const name = createName.trim();
    const nickname = createNickname.trim();

    if (!email || !password || !name || !nickname) {
      Alert.alert("알림", "모든 필드를 입력해주세요.");
      return;
    }

    const passwordRegex =
      /^(?=.*[A-Za-z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>_+\-=/;'[\]\\`~]).{8,72}$/;
    if (!passwordRegex.test(password)) {
      Alert.alert(
        "비밀번호 정책 위반",
        "비밀번호는 8~72자이며, 영문·숫자·특수문자를 각각 최소 1개 이상 포함해야 합니다."
      );
      return;
    }

    setCreating(true);
    try {
      const token = await getAccessToken();
      const created = await createUser(
        { email, password, name, nickname, grade: createGrade },
        token
      );
      setCreateModalVisible(false);
      setCreateEmail("");
      setCreatePassword("");
      setCreateName("");
      setCreateNickname("");
      setCreateGrade("BRONZE");

      Alert.alert("성공", "새 사용자가 생성되었습니다.");
      if (created) {
        setSearchedUser(created);
        setSearchEmail(email);
        setHasSearched(true);
      }
    } catch (err) {
      const msg =
        err?.status === 409
          ? "이미 가입된 이메일입니다."
          : err?.status === 403
            ? "관리자 권한이 없습니다."
            : err?.message || "사용자 생성에 실패했습니다.";
      Alert.alert("생성 실패", msg);
    } finally {
      setCreating(false);
    }
  };

  // 사용자 수정 모달 열기
  const openEditModal = () => {
    if (!searchedUser) return;
    setEditName(searchedUser.name || "");
    setEditNickname(searchedUser.nickname || "");
    setEditGrade(searchedUser.grade || "BRONZE");
    setEditModalVisible(true);
  };

  // 사용자 정보 일부 수정 (PATCH /auth/admin/users/{email})
  const handleUpdateUser = async () => {
    if (!searchedUser) return;
    setUpdating(true);
    try {
      const token = await getAccessToken();
      const updated = await updateUser(
        searchedUser.email,
        {
          name: editName.trim() || undefined,
          nickname: editNickname.trim() || undefined,
          grade: editGrade,
        },
        token
      );
      setEditModalVisible(false);
      setSearchedUser(prev => ({ ...prev, ...(updated || {}), grade: editGrade }));
      Alert.alert("완료", "사용자 정보가 성공적으로 수정되었습니다.");
    } catch (err) {
      const msg =
        err?.status === 403
          ? "관리자 권한이 없습니다."
          : err?.message || "사용자 정보 수정에 실패했습니다.";
      Alert.alert("수정 실패", msg);
    } finally {
      setUpdating(false);
    }
  };

  // 사용자 삭제 (DELETE /auth/admin/users/{email})
  const handleDeleteUser = () => {
    if (!searchedUser) return;

    const doDelete = async () => {
      try {
        const token = await getAccessToken();
        await deleteUser(searchedUser.email, token);
        Alert.alert("완료", `${searchedUser.email} 사용자가 삭제되었습니다.`);
        setSearchedUser(null);
        setSearchEmail("");
        setHasSearched(false);
      } catch (err) {
        const msg =
          err?.status === 409
            ? "로그인한 관리자 본인은 삭제할 수 없습니다."
            : err?.status === 403
              ? "관리자 권한이 없습니다."
              : err?.message || "사용자 삭제에 실패했습니다.";
        Alert.alert("삭제 실패", msg);
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm(`${searchedUser.email} 사용자를 정말 삭제하시겠습니까?`)) {
        doDelete();
      }
    } else {
      Alert.alert("사용자 삭제", `${searchedUser.email} 사용자를 정말 삭제하시겠습니까?`, [
        { text: "취소", style: "cancel" },
        { text: "삭제", style: "destructive", onPress: doDelete },
      ]);
    }
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <SubPageHeader
        title="회원 관리 (Admin)"
        rightAction={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="새 사용자 생성"
            onPress={() => setCreateModalVisible(true)}
            style={({ pressed }) => [styles.headerAddBtn, pressed && styles.pressed]}
          >
            <Ionicons name="person-add" size={20} color="#4F46E5" />
          </Pressable>
        }
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboardContainer}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* 이메일 검색 카드 */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>사용자 이메일 검색</Text>
            <View style={styles.searchRow}>
              <TextInput
                style={styles.searchInput}
                placeholder="조회할 이메일 입력 (예: user@haazy.kr)"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                keyboardType="email-address"
                value={searchEmail}
                onChangeText={setSearchEmail}
                onSubmitEditing={handleSearch}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="사용자 조회하기"
                onPress={handleSearch}
                disabled={searching}
                style={({ pressed }) => [
                  styles.searchBtn,
                  searching && styles.disabledBtn,
                  pressed && styles.pressed,
                ]}
              >
                {searching ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.searchBtnText}>조회</Text>
                )}
              </Pressable>
            </View>
          </View>

          {/* 조회 결과 영역 */}
          {searchedUser ? (
            <View style={styles.userCard}>
              <View style={styles.userCardHeader}>
                <View style={styles.userNameRow}>
                  <Text style={styles.userName}>{searchedUser.name}</Text>
                  {searchedUser.nickname ? (
                    <Text style={styles.userNickname}>@{searchedUser.nickname}</Text>
                  ) : null}
                </View>
                {(() => {
                  const gStyle = GRADE_STYLES[searchedUser.grade] || GRADE_STYLES.BRONZE;
                  return (
                    <View style={[styles.gradeBadge, { backgroundColor: gStyle.bg }]}>
                      <Text style={[styles.gradeBadgeText, { color: gStyle.text }]}>
                        {gStyle.label} ({searchedUser.grade})
                      </Text>
                    </View>
                  );
                })()}
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>이메일</Text>
                <Text style={styles.infoValue}>{searchedUser.email}</Text>
              </View>

              {searchedUser.id ? (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>고유 ID</Text>
                  <Text style={styles.infoValue}>#{searchedUser.id}</Text>
                </View>
              ) : null}

              {searchedUser.createdAt ? (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>가입일시</Text>
                  <Text style={styles.infoValue}>
                    {new Date(searchedUser.createdAt).toLocaleString("ko-KR")}
                  </Text>
                </View>
              ) : null}

              <View style={styles.actionRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="사용자 정보 수정"
                  onPress={openEditModal}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    styles.editActionBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="create-outline" size={16} color="#4F46E5" />
                  <Text style={styles.editActionText}>정보 수정</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="사용자 삭제"
                  onPress={handleDeleteUser}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    styles.deleteActionBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="trash-outline" size={16} color="#EF4444" />
                  <Text style={styles.deleteActionText}>계정 삭제</Text>
                </Pressable>
              </View>
            </View>
          ) : hasSearched && !searching ? (
            <View style={styles.emptyWrap}>
              <Ionicons name="search-outline" size={40} color="#94A3B8" />
              <Text style={styles.emptyTitle}>사용자를 찾을 수 없습니다</Text>
              <Text style={styles.emptySubtitle}>입력하신 이메일 주소를 다시 확인해주세요.</Text>
            </View>
          ) : null}

          {/* 신규 생성 유도 버튼 */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="새 사용자 생성 모달 열기"
            onPress={() => setCreateModalVisible(true)}
            style={({ pressed }) => [styles.createPromptCard, pressed && styles.pressed]}
          >
            <View style={styles.createPromptLeft}>
              <View style={styles.createPromptIcon}>
                <Ionicons name="person-add-outline" size={20} color="#10B981" />
              </View>
              <View>
                <Text style={styles.createPromptTitle}>새 사용자 직접 생성</Text>
                <Text style={styles.createPromptDesc}>
                  이메일, 비밀번호, 등급을 지정하여 신규 계정 등록
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* 새 사용자 생성 모달 */}
      <Modal
        visible={createModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setCreateModalVisible(false)}>
          <Pressable style={styles.modalCard} onPress={e => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>새 사용자 생성</Text>
              <Pressable
                onPress={() => setCreateModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>이메일</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="user@example.com"
                  placeholderTextColor="#94A3B8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={createEmail}
                  onChangeText={setCreateEmail}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>초기 비밀번호</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="8~72자, 영문/숫자/특수문자"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry
                  autoCapitalize="none"
                  value={createPassword}
                  onChangeText={setCreatePassword}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>이름</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="홍길동"
                  placeholderTextColor="#94A3B8"
                  value={createName}
                  onChangeText={setCreateName}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>닉네임</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="길동"
                  placeholderTextColor="#94A3B8"
                  value={createNickname}
                  onChangeText={setCreateNickname}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>회원 등급</Text>
                <View style={styles.gradeSelectRow}>
                  {GRADES.map(g => (
                    <Pressable
                      key={g}
                      onPress={() => setCreateGrade(g)}
                      style={[
                        styles.gradeSelectChip,
                        createGrade === g && styles.gradeSelectChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.gradeSelectChipText,
                          createGrade === g && styles.gradeSelectChipTextActive,
                        ]}
                      >
                        {g}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={() => setCreateModalVisible(false)}
              >
                <Text style={styles.cancelBtnText}>취소</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, styles.submitBtn, creating && styles.disabledBtn]}
                onPress={handleCreateUser}
                disabled={creating}
              >
                {creating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitBtnText}>생성하기</Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 사용자 정보 수정 모달 */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setEditModalVisible(false)}>
          <Pressable style={styles.modalCard} onPress={e => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>사용자 정보 수정</Text>
              <Pressable
                onPress={() => setEditModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>이메일 (수정 불가)</Text>
              <TextInput
                style={[styles.modalInput, styles.disabledInput]}
                value={searchedUser?.email || ""}
                editable={false}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>이름</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="이름 입력"
                placeholderTextColor="#94A3B8"
                value={editName}
                onChangeText={setEditName}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>닉네임</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="닉네임 입력"
                placeholderTextColor="#94A3B8"
                value={editNickname}
                onChangeText={setEditNickname}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>회원 등급</Text>
              <View style={styles.gradeSelectRow}>
                {GRADES.map(g => (
                  <Pressable
                    key={g}
                    onPress={() => setEditGrade(g)}
                    style={[
                      styles.gradeSelectChip,
                      editGrade === g && styles.gradeSelectChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.gradeSelectChipText,
                        editGrade === g && styles.gradeSelectChipTextActive,
                      ]}
                    >
                      {g}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={() => setEditModalVisible(false)}
              >
                <Text style={styles.cancelBtnText}>취소</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, styles.submitBtn, updating && styles.disabledBtn]}
                onPress={handleUpdateUser}
                disabled={updating}
              >
                {updating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitBtnText}>저장하기</Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F7F8FA",
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 110,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  headerAddBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
  },
  banner: {
    flexDirection: "row",
    backgroundColor: "#EEF2FF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    alignItems: "flex-start",
    gap: 12,
  },
  bannerIcon: {
    marginTop: 2,
  },
  bannerTextWrap: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#3730A3",
  },
  bannerDesc: {
    fontSize: 12,
    color: "#4338CA",
    marginTop: 2,
    lineHeight: 17,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.04)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 10,
    elevation: 1,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 10,
  },
  searchRow: {
    flexDirection: "row",
    gap: 10,
  },
  searchInput: {
    flex: 1,
    height: 46,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    color: "#111111",
  },
  searchBtn: {
    width: 72,
    height: 46,
    backgroundColor: "#4F46E5",
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  searchBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },

  // 검색된 사용자 카드
  userCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.04)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
    marginBottom: 16,
  },
  userCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 14,
  },
  userNameRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    flexWrap: "wrap",
    flex: 1,
  },
  userName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111111",
  },
  userNickname: {
    fontSize: 14,
    color: "#64748B",
    fontWeight: "500",
  },
  gradeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  gradeBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  infoLabel: {
    fontSize: 13,
    color: "#64748B",
  },
  infoValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1E293B",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  actionBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  editActionBtn: {
    backgroundColor: "#EEF2FF",
  },
  editActionText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4F46E5",
  },
  deleteActionBtn: {
    backgroundColor: "#FEE2E2",
  },
  deleteActionText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#EF4444",
  },

  // 결과 없음
  emptyWrap: {
    alignItems: "center",
    paddingVertical: 36,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#475569",
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#94A3B8",
    marginTop: 4,
  },

  // 생성 바로가기 카드
  createPromptCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.04)",
  },
  createPromptLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  createPromptIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#ECFDF5",
    justifyContent: "center",
    alignItems: "center",
  },
  createPromptTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1E293B",
  },
  createPromptDesc: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },

  // 모달
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "85%",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111111",
  },
  inputGroup: {
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 6,
  },
  modalInput: {
    height: 44,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#111111",
  },
  disabledInput: {
    backgroundColor: "#F1F5F9",
    color: "#64748B",
  },
  gradeSelectRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  gradeSelectChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "transparent",
  },
  gradeSelectChipActive: {
    backgroundColor: "#EEF2FF",
    borderColor: "#4F46E5",
  },
  gradeSelectChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  gradeSelectChipTextActive: {
    color: "#4F46E5",
  },
  modalButtons: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  modalBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  cancelBtn: {
    backgroundColor: "#F1F5F9",
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748B",
  },
  submitBtn: {
    backgroundColor: "#4F46E5",
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  disabledBtn: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.7,
  },
});
