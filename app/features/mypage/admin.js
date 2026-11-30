import { SEMANTIC } from "@constants/theme/color";
import SubPageHeader from "@components/mypage/SubPageHeader";
import { Ionicons } from "@expo/vector-icons";
import { createUser, deleteUser, getUser, updateUser } from "@services/api/admin/adminApi";
import { getSession, subscribeSession } from "@services/session";
import { useCurrentUser } from "@/providers/CurrentUserProvider";
import { REGEX } from "@constants/regex";
import { useFocusEffect } from "expo-router";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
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
  const { status, profile, refreshProfile } = useCurrentUser();
  const [searchEmail, setSearchEmail] = useState("");
  const [searchedUser, setSearchedUser] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createName, setCreateName] = useState("");
  const [createNickname, setCreateNickname] = useState("");
  const [createGrade, setCreateGrade] = useState("BRONZE");
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editName, setEditName] = useState("");
  const [editNickname, setEditNickname] = useState("");
  const [editGrade, setEditGrade] = useState("BRONZE");
  const active = useRef(false);
  const generation = useRef(0);
  const pending = useRef(null);
  const searchVersion = useRef(0);
  const searchController = useRef(null);
  const selection = useRef(null);
  useLayoutEffect(() => {
    selection.current = searchedUser;
  }, [searchedUser]);
  const searching = busy === "search";
  const creating = busy === "create";
  const updating = busy === "update";
  const isSelf =
    searchedUser &&
    (searchedUser.id === profile?.id ||
      searchedUser.email.toLowerCase() === profile?.email?.toLowerCase());

  useFocusEffect(
    useCallback(() => {
      active.current =
        status === "authenticated" &&
        Number.isSafeInteger(profile?.id) &&
        profile?.grade === "ADMIN";
      generation.current += 1;
      setBusy(pending.current?.kind ?? null);
      setSearchedUser(null);
      setSearchEmail("");
      setHasSearched(false);
      setNotice(null);
      setCreateModalVisible(false);
      setEditModalVisible(false);
      setCreateEmail("");
      setCreatePassword("");
      setCreateName("");
      setCreateNickname("");
      setCreateGrade("BRONZE");
      const invalidate = () => {
        active.current = false;
        generation.current += 1;
        searchController.current?.abort();
      };
      const unsubscribe = subscribeSession((token, event) => {
        if (event?.reason !== "refresh") {
          invalidate();
          setSearchedUser(null);
          setCreateModalVisible(false);
          setEditModalVisible(false);
          setCreatePassword("");
          setNotice(null);
        }
      });
      return () => {
        invalidate();
        unsubscribe();
      };
    }, [status, profile?.id, profile?.grade])
  );

  const notify = (title, message) => {
    setNotice({ title, message });
    if (Platform.OS !== "web") Alert.alert(title, message);
  };
  const runOperation = async (kind, task, onSuccess, onError) => {
    if (!active.current || pending.current) return;
    const operation = {
      kind,
      generation: generation.current,
      searchVersion: searchVersion.current,
    };
    const current = () =>
      active.current &&
      operation.generation === generation.current &&
      (kind !== "search" || operation.searchVersion === searchVersion.current);
    pending.current = operation;
    setBusy(kind);
    setNotice(null);
    let snapshot;
    try {
      snapshot = await getSession();
      if (!current()) return;
      if (!snapshot) throw new Error("로그인 정보를 다시 확인해주세요.");
      const result = await task(snapshot.accessToken);
      const latest = await getSession();
      if (current() && latest?.identityRevision === snapshot.identityRevision) onSuccess(result);
    } catch (error) {
      const latest = await getSession().catch(() => null);
      if (current() && (!snapshot || latest?.identityRevision === snapshot.identityRevision))
        onError(error);
    } finally {
      if (pending.current === operation) {
        pending.current = null;
        if (active.current) setBusy(null);
      }
    }
  };
  const changeSearchEmail = value => {
    searchVersion.current += 1;
    searchController.current?.abort();
    setSearchEmail(value);
    setSearchedUser(null);
    setHasSearched(false);
    setNotice(null);
  };
  const validEmail = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const openCreateModal = () => {
    if (!active.current || pending.current) return;
    setNotice(null);
    setCreateModalVisible(true);
  };
  const closeCreate = () => {
    if (!pending.current) setCreateModalVisible(false);
  };
  const closeEdit = () => {
    if (!pending.current) setEditModalVisible(false);
  };

  const handleSearch = () => {
    if (!active.current || pending.current) return;
    const email = searchEmail.trim();
    if (!validEmail(email)) {
      notify("알림", "254자 이내의 올바른 이메일을 입력해주세요.");
      return;
    }
    setSearchedUser(null);
    setHasSearched(false);
    const controller = new AbortController();
    searchController.current = controller;
    return runOperation(
      "search",
      token => getUser(email, token, controller.signal),
      user => {
        setSearchedUser(user);
      },
      error => {
        setHasSearched(error?.status === 404);
        notify(
          "조회 실패",
          error?.status === 403
            ? "관리자 권한이 없습니다."
            : error?.message || "사용자 조회 중 오류가 발생했습니다."
        );
      }
    );
  };

  const handleCreateUser = () => {
    if (!active.current || pending.current || !createModalVisible) return;
    const email = createEmail.trim(),
      name = createName.trim(),
      nickname = createNickname.trim();
    if (
      !validEmail(email) ||
      !name ||
      !nickname ||
      name.length > 30 ||
      nickname.length > 30 ||
      !GRADES.includes(createGrade)
    ) {
      notify("입력 확인", "이메일은 254자 이내, 이름과 닉네임은 각각 1~30자로 입력해주세요.");
      return;
    }
    if (
      createPassword.length < 8 ||
      createPassword.length > 72 ||
      !REGEX.PASSWORD.test(createPassword)
    ) {
      notify(
        "비밀번호 정책 위반",
        "비밀번호는 8~72자이며, 영문·숫자·특수문자를 각각 최소 1개 이상 포함해야 합니다."
      );
      return;
    }
    return runOperation(
      "create",
      token =>
        createUser({ email, password: createPassword, name, nickname, grade: createGrade }, token),
      created => {
        setCreateModalVisible(false);
        setCreateEmail("");
        setCreatePassword("");
        setCreateName("");
        setCreateNickname("");
        setCreateGrade("BRONZE");
        setSearchedUser(created);
        setSearchEmail(created.email);
        setHasSearched(false);
        notify("성공", "새 사용자가 생성되었습니다.");
      },
      error =>
        notify(
          error?.code === "INVALID_ADMIN_USER_RESPONSE" ? "생성 결과 확인 필요" : "생성 실패",
          error?.status === 409
            ? "이미 가입된 이메일입니다."
            : error?.status === 403
              ? "관리자 권한이 없습니다."
              : error?.message || "사용자 생성에 실패했습니다."
        )
    );
  };

  const openEditModal = () => {
    if (!active.current || pending.current || !searchedUser) return;
    setNotice(null);
    setEditName(searchedUser.name || "");
    setEditNickname(searchedUser.nickname || "");
    setEditGrade(searchedUser.grade);
    setEditModalVisible(true);
  };
  const handleUpdateUser = () => {
    if (!active.current || pending.current || !searchedUser || !editModalVisible) return;
    const target = searchedUser;
    const name = editName.trim(),
      nickname = editNickname.trim();
    if (name.length > 30 || nickname.length > 30 || !GRADES.includes(editGrade)) {
      notify("입력 확인", "이름과 닉네임은 각각 30자 이내로 입력해주세요.");
      return;
    }
    const changes = { name: name || undefined, nickname: nickname || undefined, grade: editGrade };
    return runOperation(
      "update",
      token => updateUser(target.email, changes, token),
      updated => {
        setEditModalVisible(false);
        setSearchedUser(updated);
        notify("완료", "사용자 정보가 성공적으로 수정되었습니다.");
        if (target.id === profile.id) refreshProfile(true);
      },
      error =>
        notify(
          error?.code === "INVALID_ADMIN_USER_RESPONSE" ? "수정 결과 확인 필요" : "수정 실패",
          error?.status === 403
            ? "관리자 권한이 없습니다."
            : error?.message || "사용자 정보 수정에 실패했습니다."
        )
    );
  };

  const handleDeleteUser = () => {
    if (!active.current || pending.current || !searchedUser || isSelf) return;
    const target = searchedUser;
    const confirmationGeneration = generation.current;
    const doDelete = () => {
      if (confirmationGeneration !== generation.current || selection.current !== target) return;
      return runOperation(
        "delete",
        token => deleteUser(target.email, token),
        () => {
          setSearchedUser(null);
          setSearchEmail("");
          setHasSearched(false);
          notify("완료", `${target.email} 사용자가 삭제되었습니다.`);
        },
        error =>
          notify(
            "삭제 실패",
            error?.data?.code === "SELF_DELETION_NOT_ALLOWED"
              ? "로그인한 관리자 본인은 삭제할 수 없습니다."
              : error?.status === 403
                ? "관리자 권한이 없습니다."
                : error?.message || "사용자 삭제에 실패했습니다."
          )
      );
    };
    if (Platform.OS === "web") {
      if (window.confirm(`${target.email} 사용자를 정말 삭제하시겠습니까?`)) return doDelete();
    } else {
      Alert.alert("사용자 삭제", `${target.email} 사용자를 정말 삭제하시겠습니까?`, [
        { text: "취소", style: "cancel" },
        { text: "삭제", style: "destructive", onPress: doDelete },
      ]);
    }
  };

  const feedback = notice ? (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{ marginBottom: 16, color: "#334155" }}
    >
      {notice.title}: {notice.message}
    </Text>
  ) : null;

  if (status !== "authenticated" || profile?.grade !== "ADMIN")
    return <Text>관리자 권한이 필요합니다.</Text>;

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <SubPageHeader
        title="회원 관리 (Admin)"
        rightAction={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="새 사용자 생성"
            onPress={openCreateModal}
            disabled={Boolean(busy)}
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
          {feedback}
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
                onChangeText={changeSearchEmail}
                editable={!busy}
                accessibilityLabel="조회할 이메일"
                onSubmitEditing={handleSearch}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="사용자 조회하기"
                onPress={handleSearch}
                disabled={Boolean(busy)}
                style={({ pressed }) => [
                  styles.searchBtn,
                  busy && styles.disabledBtn,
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
                  disabled={Boolean(busy)}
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
                  disabled={Boolean(busy || isSelf)}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    styles.deleteActionBtn,
                    (busy || isSelf) && styles.disabledBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="trash-outline" size={16} color="#EF4444" />
                  <Text style={styles.deleteActionText}>
                    {busy === "delete" ? "삭제 중…" : isSelf ? "본인 삭제 불가" : "계정 삭제"}
                  </Text>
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
            onPress={openCreateModal}
            disabled={Boolean(busy)}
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
        onRequestClose={closeCreate}
      >
        <Pressable style={styles.modalOverlay} onPress={closeCreate}>
          <Pressable style={styles.modalCard} onPress={e => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>새 사용자 생성</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="생성 창 닫기"
                disabled={Boolean(busy)}
                onPress={closeCreate}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            {feedback}
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>이메일</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="user@example.com"
                  placeholderTextColor="#94A3B8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  editable={!busy}
                  accessibilityLabel="새 사용자 이메일"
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
                  editable={!busy}
                  accessibilityLabel="초기 비밀번호"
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
                  editable={!busy}
                  accessibilityLabel="새 사용자 이름"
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
                  editable={!busy}
                  accessibilityLabel="새 사용자 닉네임"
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
                      disabled={Boolean(busy)}
                      accessibilityRole="radio"
                      accessibilityLabel={`${g} 등급`}
                      accessibilityState={{ selected: createGrade === g }}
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
                accessibilityRole="button"
                disabled={Boolean(busy)}
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={closeCreate}
              >
                <Text style={styles.cancelBtnText}>취소</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="사용자 생성하기"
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
      <Modal visible={editModalVisible} transparent animationType="fade" onRequestClose={closeEdit}>
        <Pressable style={styles.modalOverlay} onPress={closeEdit}>
          <Pressable style={styles.modalCard} onPress={e => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>사용자 정보 수정</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="수정 창 닫기"
                disabled={Boolean(busy)}
                onPress={closeEdit}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            {feedback}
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
                editable={!busy}
                accessibilityLabel="수정할 이름"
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
                editable={!busy}
                accessibilityLabel="수정할 닉네임"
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
                    disabled={Boolean(busy)}
                    accessibilityRole="radio"
                    accessibilityLabel={`${g} 등급`}
                    accessibilityState={{ selected: editGrade === g }}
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
                accessibilityRole="button"
                disabled={Boolean(busy)}
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={closeEdit}
              >
                <Text style={styles.cancelBtnText}>취소</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="사용자 수정 저장하기"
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
    backgroundColor: SEMANTIC.background,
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
