import { useCurrentUser } from "@/providers/CurrentUserProvider";
import PasswordInput from "@components/auth/PasswordInput";
import Shift from "@components/mypage/myconfig/Shift";
import SubPageHeader from "@components/mypage/SubPageHeader";
import { IMAGES } from "@constants/images";
import { PALETTE, SEMANTIC } from "@constants/theme/color";
import Ionicons from "@expo/vector-icons/Ionicons";
import AccountIcon from "@components/mypage/AccountIcon";
import { ROUTES } from "@routes/routes";
import { logoutCurrentSession } from "@services/api/auth/auth";
import { getSession } from "@services/session";
import Constants from "expo-constants";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import HaazyPayLogo from "../../../assets/images/haazypay.svg";

function PasswordField({ label, placeholder, value, onChangeText, editable }) {
  return (
    <View style={styles.inputGroup}>
      <Text style={styles.inputLabel}>{label}</Text>
      <View style={styles.inputRow}>
        <PasswordInput
          style={styles.input}
          accessibilityLabel={label}
          placeholder={placeholder}
          placeholderTextColor="#64748B"
          value={value}
          editable={editable}
          onChangeText={onChangeText}
        />
      </View>
    </View>
  );
}

function showMessage(title, message) {
  if (Platform.OS === "web") window.alert(`${title}\n${message}`);
  else Alert.alert(title, message);
}

export default function MyConfig() {
  const router = useRouter();

  const { profile, identityRevision, changeCurrentPassword, clearLocalCache } = useCurrentUser();
  const clearingCache = useRef(false);

  // 비밀번호 변경 모달 상태
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const pendingPassword = useRef(false),
    active = useRef(false),
    focusedView = useRef(null);
  useFocusEffect(
    useCallback(() => {
      focusedView.current = {};
      return () => {
        focusedView.current = null;
      };
    }, [])
  );
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const closePassword = () => {
    if (pendingPassword.current) return;
    setPasswordModalVisible(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleLogout = () => {
    const view = focusedView.current;
    if (!active.current || !view || view.logout || loggingOut) return;
    const attempt = { submitted: false };
    view.logout = attempt;
    const cancel = () => {
      if (view.logout === attempt && !attempt.submitted) view.logout = null;
    };
    const doLogout = async () => {
      if (
        !active.current ||
        focusedView.current !== view ||
        view.logout !== attempt ||
        attempt.submitted
      )
        return;
      attempt.submitted = true;
      setLoggingOut(true);
      try {
        const result = await logoutCurrentSession(identityRevision);
        if (!result.localCleared || (await getSession())) return;
        if (!result.remoteConfirmed) {
          showMessage(
            "로그아웃",
            "기기에서 로그아웃했습니다. 서버의 세션 종료는 확인하지 못했습니다."
          );
        }
      } catch {
        showMessage("로그아웃 실패", "로그인 정보 정리에 실패했습니다. 다시 시도해주세요.");
      } finally {
        view.logout = null;
        if (active.current) setLoggingOut(false);
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm("정말 로그아웃 하시겠습니까?")) doLogout();
      else cancel();
    } else {
      Alert.alert(
        "로그아웃",
        "정말 로그아웃 하시겠습니까?",
        [
          { text: "취소", style: "cancel", onPress: cancel },
          { text: "로그아웃", style: "destructive", onPress: doLogout },
        ],
        { onDismiss: cancel }
      );
    }
  };

  // 비밀번호 변경 제출 (PATCH /api/users/me/password)
  const handleChangePassword = async () => {
    const view = focusedView.current;
    const current = () => active.current && view !== null && focusedView.current === view;
    if (pendingPassword.current || !current()) return;
    if (!currentPassword) {
      showMessage("알림", "현재 비밀번호를 입력해주세요.");
      return;
    }

    if (!newPassword) {
      showMessage("알림", "새 비밀번호를 입력해주세요.");
      return;
    }

    if (newPassword !== confirmPassword) {
      showMessage("비밀번호 불일치", "새 비밀번호와 비밀번호 확인이 일치하지 않습니다.");
      return;
    }

    pendingPassword.current = true;
    setChangingPassword(true);
    try {
      await changeCurrentPassword({ currentPassword, newPassword });
      if (!active.current) return;
      setPasswordModalVisible(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      if (current()) showMessage("완료", "비밀번호가 성공적으로 변경되었습니다.");
    } catch (err) {
      if (!current()) return;
      const message =
        err?.status === 400
          ? "현재 비밀번호가 일치하지 않거나 새 비밀번호 정책에 맞지 않습니다."
          : err?.message || "비밀번호 변경에 실패했습니다. 다시 시도해주세요.";
      showMessage("오류", message);
    } finally {
      pendingPassword.current = false;
      if (active.current) setChangingPassword(false);
    }
  };

  const openGuide = kind => router.push({ pathname: ROUTES.GUIDES, params: { kind } });
  const handleOpenNotice = () => router.push(ROUTES.NOTICES);
  const handleOpenTerms = () => openGuide("terms");
  const handleOpenPrivacy = () => openGuide("privacy");
  const handleWithdraw = () => router.push(ROUTES.WITHDRAWAL);

  const showUnavailable = title =>
    showMessage(title, "서비스 준비 중입니다. 지원되면 이용할 수 있습니다.");
  const handleClearCache = () => {
    const view = focusedView.current;
    const remove = async () => {
      const current = () => active.current && view && focusedView.current === view;
      if (clearingCache.current || !current()) return;
      clearingCache.current = true;
      try {
        await clearLocalCache();
        if (current()) showMessage("캐시 삭제 완료", "임시 활동 정보 캐시를 삭제했습니다.");
      } catch {
        if (current())
          showMessage("캐시 삭제 실패", "캐시를 삭제하지 못했습니다. 다시 시도해주세요.");
      } finally {
        clearingCache.current = false;
      }
    };
    const message =
      "임시 활동 정보 캐시를 삭제합니다. 로그인 정보, 체험 포인트, 작성한 글은 유지됩니다.";
    if (Platform.OS === "web") {
      if (window.confirm(message)) remove();
    } else {
      Alert.alert("캐시삭제", "이 기기의 오프라인 채팅 기록도 삭제됩니다. " + message, [
        { text: "취소", style: "cancel" },
        { text: "삭제", onPress: remove },
      ]);
    }
  };
  const version = Constants.expoConfig?.version
    ? `v${Constants.expoConfig.version}`
    : "버전 정보 없음";

  return (
    <View style={styles.safeArea}>
      <SubPageHeader title="설정" />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="프로필 수정하기"
            onPress={() => router.push(ROUTES.PROFILE_EDIT)}
            style={({ pressed }) => [styles.profileRow, pressed && styles.pressed]}
          >
            <View style={styles.avatarWrap}>
              <Image source={IMAGES.PROFILE_DEFAULT} style={styles.avatar} resizeMode="cover" />
            </View>
            <View style={styles.profileInfo}>
              <Text style={styles.userName}>{profile.nickname}</Text>
              <Text style={styles.userSubText}>휴대폰 번호, 본인인증, 로그인 등</Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="#B0B0B0" />
          </Pressable>
          <View style={styles.profileDivider} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="haazyPAY 등록"
            onPress={() => showUnavailable("haazyPAY 등록")}
            style={({ pressed }) => [styles.payRow, pressed && styles.pressed]}
          >
            <HaazyPayLogo width={124} height={32} />
            <Text style={styles.payLabel}>등록</Text>
            <Ionicons name="chevron-forward" size={22} color="#B0B0B0" />
          </Pressable>
        </View>

        <View style={styles.card}>
          <Shift
            icon={<Ionicons name="notifications" size={22} color={PALETTE.green} />}
            title="알림 설정"
            onPress={() => router.push(ROUTES.NOTIFICATIONS)}
          />
          <Shift
            icon={<Ionicons name="bed" size={22} color="#FF9827" />}
            title="방해금지 시간"
            onPress={() => showUnavailable("방해금지 시간")}
          />
        </View>

        <View style={styles.card}>
          <Shift
            icon={<Ionicons name="people" size={23} color="#FF7E85" />}
            title="연이 닿은 사람 모아보기"
            onPress={() => showUnavailable("연이 닿은 사람 모아보기")}
          />
          <Shift
            icon={<Ionicons name="ban" size={23} color="#659BFA" />}
            title="차단한 사용자"
            onPress={() => router.push(ROUTES.BLOCKS)}
          />
          <Shift
            icon={<Ionicons name="eye-off" size={23} color={PALETTE.green} />}
            title="숨긴 사용자"
            onPress={() => showUnavailable("숨긴 사용자")}
          />
        </View>

        <View style={styles.card}>
          <Shift
            icon={<Ionicons name="people" size={23} color="#FF7E85" />}
            title="공지사항"
            onPress={handleOpenNotice}
          />
          <Shift
            icon={<AccountIcon name="translate" size={23} color="#FF9827" />}
            title="언어설정"
            onPress={() =>
              showMessage("언어설정", "현재 한국어를 지원합니다. 다른 언어는 준비 중입니다.")
            }
          />
          <Shift
            icon={<Ionicons name="trash" size={23} color={PALETTE.green} />}
            title="캐시삭제"
            onPress={handleClearCache}
          />
          <Shift
            icon={<Ionicons name="information-circle" size={23} color="#659BFA" />}
            title="버전 정보"
            titleNote={version}
            onPress={() =>
              showMessage("버전 정보", `${version}\n업데이트는 기기의 앱 스토어에서 확인해주세요.`)
            }
          />
          <Text style={styles.versionHint}>
            업데이트는 기기의 앱 스토어에서 확인할 수 있습니다.
          </Text>
        </View>

        <Text accessibilityRole="header" style={styles.sectionTitle}>
          계정 및 서비스
        </Text>
        <View style={styles.card}>
          <Shift
            icon={<Ionicons name="key-outline" size={22} color={PALETTE.black} />}
            title="비밀번호 변경"
            subtitle="현재 비밀번호 확인 후 새 비밀번호로 변경"
            onPress={() => {
              if (pendingPassword.current) return;
              setCurrentPassword("");
              setNewPassword("");
              setConfirmPassword("");
              setPasswordModalVisible(true);
            }}
          />
          <Shift
            icon={<Ionicons name="link-outline" size={22} color={PALETTE.black} />}
            title="Google 계정 연결"
            subtitle="같은 이메일의 Google 계정으로 로그인하기"
            onPress={() => router.push(ROUTES.GOOGLE_LINK)}
          />
          <Shift
            icon={<Ionicons name="log-out-outline" size={22} color="#FF4D4F" />}
            title={loggingOut ? "로그아웃 중…" : "로그아웃"}
            destructive
            showChevron={!loggingOut}
            onPress={loggingOut ? undefined : handleLogout}
          />
          <Shift
            icon={<Ionicons name="person-remove-outline" size={22} color="#FF4D4F" />}
            title="회원 탈퇴"
            destructive
            onPress={handleWithdraw}
          />
          <Shift title="서비스 이용약관" onPress={handleOpenTerms} />
          <Shift title="개인정보 처리방침" onPress={handleOpenPrivacy} />
          <Shift title="문의하기·내 문의" onPress={() => router.push(ROUTES.INQUIRIES)} />
          <Shift title="내 게시글 조치 내역" onPress={() => router.push(ROUTES.POST_MODERATION)} />
          <Shift title="내 신고" onPress={() => router.push(ROUTES.REPORTS)} />
        </View>
      </ScrollView>

      {/* 비밀번호 변경 모달 */}
      <Modal
        visible={passwordModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closePassword}
      >
        <Pressable style={styles.modalOverlay} onPress={closePassword}>
          <Pressable style={styles.modalCard} onPress={e => e.stopPropagation()}>
            <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>비밀번호 변경</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="비밀번호 변경 닫기"
                  disabled={changingPassword}
                  onPress={closePassword}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="close" size={24} color="#64748B" />
                </Pressable>
              </View>

              <Text style={styles.modalDesc}>
                영문, 숫자, 특수문자를 포함하여 8~72자, UTF-8 72바이트 이하로 입력해주세요.
              </Text>

              <PasswordField
                label="현재 비밀번호"
                placeholder="현재 비밀번호"
                value={currentPassword}
                editable={passwordModalVisible && !changingPassword}
                onChangeText={setCurrentPassword}
              />
              <PasswordField
                label="새 비밀번호"
                placeholder="새 비밀번호"
                value={newPassword}
                editable={passwordModalVisible && !changingPassword}
                onChangeText={setNewPassword}
              />
              <PasswordField
                label="새 비밀번호 확인"
                placeholder="새 비밀번호 다시 입력"
                value={confirmPassword}
                editable={passwordModalVisible && !changingPassword}
                onChangeText={setConfirmPassword}
              />
              <View style={styles.modalButtons}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="비밀번호 변경 취소"
                  disabled={changingPassword}
                  style={[styles.modalBtn, styles.cancelBtn]}
                  onPress={closePassword}
                >
                  <Text style={styles.cancelBtnText}>취소</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.modalBtn,
                    styles.submitBtn,
                    changingPassword && styles.disabledBtn,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="비밀번호 변경 저장"
                  onPress={handleChangePassword}
                  disabled={changingPassword}
                >
                  {changingPassword ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.submitBtnText}>변경하기</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: SEMANTIC.background },
  scrollContent: {
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 40,
    gap: 28,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  card: {
    backgroundColor: PALETTE.white,
    borderRadius: 32,
    paddingHorizontal: 28,
    paddingVertical: 16,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 4,
  },
  profileRow: { flexDirection: "row", alignItems: "center", paddingVertical: 4, minHeight: 80 },
  avatarWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: "hidden",
    backgroundColor: "#F7FAF6",
  },
  avatar: { width: "100%", height: "100%" },
  profileInfo: { marginLeft: 16, flex: 1 },
  userName: { fontSize: 20, fontWeight: "700", color: PALETTE.black },
  userSubText: { fontSize: 13, color: "#737373", marginTop: 4 },
  profileDivider: { height: 2, backgroundColor: "#E6E6E6", marginLeft: 76, marginVertical: 4 },
  payRow: { flexDirection: "row", alignItems: "center", minHeight: 44, gap: 12, paddingLeft: 12 },
  payLabel: { flex: 1, fontSize: 17, color: PALETTE.black },
  pressed: { opacity: 0.65 },
  versionHint: { fontSize: 11, color: "#737373", marginLeft: 40, marginTop: -6, paddingBottom: 2 },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748B",
    marginHorizontal: 18,
    marginBottom: -16,
  },

  // 모달 스타일
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 400,
    maxHeight: "100%",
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
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111111",
  },
  modalDesc: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 6,
    marginBottom: 16,
    lineHeight: 18,
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 6,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    height: 46,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingLeft: 12,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 44,
    fontSize: 14,
    color: "#111111",
  },
  modalButtons: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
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
    backgroundColor: PALETTE.green,
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  disabledBtn: {
    opacity: 0.6,
  },
});
