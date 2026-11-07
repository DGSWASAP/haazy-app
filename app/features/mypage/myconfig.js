import Shift from "@components/mypage/myconfig/Shift";
import SubPageHeader from "@components/mypage/SubPageHeader";
import { IMAGES } from "@constants/images";
import { PALETTE } from "@constants/theme/color";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { ROUTES } from "@routes/routes";
import { logoutCurrentSession } from "@services/api/auth/auth";
import { changePassword, getMyProfile } from "@services/api/mypageApi";
import { getAccessToken, getSession } from "@services/session";
import { clearCachedUserStats } from "@services/userStatsCache";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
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
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function MyConfig() {
  const router = useRouter();

  // 사용자 프로필 정보
  const [profile, setProfile] = useState({
    name: "None",
    nickname: "None",
    email: "@dgsw.hs.kr",
    grade: "SILVER",
    tier: "실버",
  });

  // 알림 설정 상태
  const [pushEnabled, setPushEnabled] = useState(true);
  const [errandNotification, setErrandNotification] = useState(true);
  const [communityNotification, setCommunityNotification] = useState(true);
  const [bedtimeMode, setBedtimeMode] = useState(false);

  // 비밀번호 변경 모달 상태
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  // 화면 진입 시 내 정보 조회 (GET /api/users/me)
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getAccessToken()
        .then(token => getMyProfile(token))
        .then(data => {
          if (active && data) {
            setProfile(prev => ({ ...prev, ...data }));
          }
        })
        .catch(() => {});

      return () => {
        active = false;
      };
    }, [])
  );

  // 로그아웃 처리 (POST /auth/user/logout)
  const handleLogout = () => {
    const doLogout = async () => {
      try {
        const result = await logoutCurrentSession();
        if (!result.localCleared || (await getSession())) return;
        await clearCachedUserStats();
        router.replace(ROUTES.LOGIN);
        if (!result.remoteConfirmed) {
          Alert.alert(
            "로그아웃",
            "기기에서 로그아웃했습니다. 서버의 세션 종료는 확인하지 못했습니다."
          );
        }
      } catch {
        Alert.alert("로그아웃 실패", "로그인 정보 정리에 실패했습니다. 다시 시도해주세요.");
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm("정말 로그아웃 하시겠습니까?")) {
        doLogout();
      }
    } else {
      Alert.alert("로그아웃", "정말 로그아웃 하시겠습니까?", [
        { text: "취소", style: "cancel" },
        { text: "로그아웃", style: "destructive", onPress: doLogout },
      ]);
    }
  };

  // 비밀번호 변경 제출 (PATCH /api/users/me/password)
  const handleChangePassword = async () => {
    if (!currentPassword) {
      Alert.alert("알림", "현재 비밀번호를 입력해주세요.");
      return;
    }

    if (!newPassword) {
      Alert.alert("알림", "새 비밀번호를 입력해주세요.");
      return;
    }

    // 비밀번호 정책: 8~72자, 영문, 숫자, 특수문자 조합
    const passwordRegex =
      /^(?=.*[A-Za-z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>_+\-=/;'[\]\\`~]).{8,72}$/;
    if (!passwordRegex.test(newPassword)) {
      Alert.alert(
        "비밀번호 정책 위반",
        "새 비밀번호는 8~72자이며, 영문·숫자·특수문자를 각각 최소 1개 이상 포함해야 합니다."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert("비밀번호 불일치", "새 비밀번호와 비밀번호 확인이 일치하지 않습니다.");
      return;
    }

    setChangingPassword(true);
    try {
      const token = await getAccessToken();
      await changePassword({ currentPassword, newPassword }, token);
      setPasswordModalVisible(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      Alert.alert("완료", "비밀번호가 성공적으로 변경되었습니다.");
    } catch (err) {
      const message =
        err?.status === 400
          ? "현재 비밀번호가 일치하지 않거나 새 비밀번호 정책에 맞지 않습니다."
          : err?.message || "비밀번호 변경에 실패했습니다. 다시 시도해주세요.";
      Alert.alert("오류", message);
    } finally {
      setChangingPassword(false);
    }
  };

  const handleOpenNotice = () => {
    Alert.alert("공지사항", "현재 등록된 최신 공지사항이 없습니다.");
  };

  const handleOpenTerms = () => {
    Alert.alert("이용약관", "HAAZY 서비스 이용약관을 준수합니다.");
  };

  const handleOpenPrivacy = () => {
    Alert.alert("개인정보 처리방침", "회원님의 개인정보는 안전하게 보호됩니다.");
  };

  const handleWithdraw = () => {
    if (Platform.OS === "web") {
      window.alert("회원 탈퇴 기능은 고객센터(support@haazy.ac.kr)로 문의해주세요.");
    } else {
      Alert.alert(
        "회원 탈퇴",
        "회원 탈퇴 시 모든 활동 데이터와 포인트가 삭제됩니다. 계속 진행하시겠습니까?",
        [
          { text: "취소", style: "cancel" },
          {
            text: "탈퇴 문의",
            style: "destructive",
            onPress: () =>
              Alert.alert("안내", "고객센터(support@haazy.ac.kr)로 문의 접수되었습니다."),
          },
        ]
      );
    }
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <SubPageHeader title="설정" />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* 회원 정보 카드 */}
        <View style={styles.card}>
          <View style={styles.profileRow}>
            <View style={styles.avatarWrap}>
              <Image source={IMAGES.PROFILE_DEFAULT} style={styles.avatar} resizeMode="cover" />
            </View>
            <View style={styles.profileInfo}>
              <View style={styles.nameRow}>
                <Text style={styles.userName}>{profile.name}</Text>
                {profile.nickname ? <Text style={styles.nickname}>@{profile.nickname}</Text> : null}
                <View style={styles.verifiedBadge}>
                  <Text style={styles.verifiedBadgeText}>{profile.tier || "인증회원"}</Text>
                </View>
              </View>
              <Text style={styles.userSubText}>{profile.email}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="프로필 수정하기"
              onPress={() => router.navigate(ROUTES.PROFILE_EDIT)}
              style={({ pressed }) => [styles.editBtn, pressed && styles.pressed]}
            >
              <Text style={styles.editBtnText}>수정</Text>
            </Pressable>
          </View>
        </View>

        {/* 섹션 2: 알림 설정 */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>알림 설정</Text>
        </View>
        <View style={styles.card}>
          <Shift
            icon={<MaterialCommunityIcons name="bell-outline" size={22} color="#111111" />}
            title="푸시 알림 받기"
            subtitle="주요 혜택 및 공지 알림"
            isSwitch
            switchValue={pushEnabled}
            onValueChange={setPushEnabled}
          />
          <View style={styles.divider} />
          <Shift
            icon={<Ionicons name="bicycle-outline" size={22} color="#111111" />}
            title="심부름 알림"
            subtitle="새 심부름 매칭 및 지원 현황"
            isSwitch
            switchValue={errandNotification}
            onValueChange={setErrandNotification}
          />
          <View style={styles.divider} />
          <Shift
            icon={<Ionicons name="chatbubbles-outline" size={22} color="#111111" />}
            title="커뮤니티 알림"
            subtitle="내 게시글 댓글 및 반응"
            isSwitch
            switchValue={communityNotification}
            onValueChange={setCommunityNotification}
          />
          <View style={styles.divider} />
          <Shift
            icon={<Ionicons name="moon-outline" size={22} color="#111111" />}
            title="취침 모드 설정"
            subtitle="밤 23:00 ~ 08:00 알림 끄기"
            isSwitch
            switchValue={bedtimeMode}
            onValueChange={setBedtimeMode}
          />
        </View>

        {/* 섹션 3: 관리자 메뉴 (회원 관리) */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>관리자 메뉴</Text>
        </View>
        <View style={styles.card}>
          <Shift
            icon={<Ionicons name="shield-checkmark" size={22} color="#4F46E5" />}
            title="회원 관리 (Admin)"
            subtitle="사용자 조회, 생성, 정보 수정 및 삭제"
            onPress={() => router.navigate(ROUTES.ADMIN)}
          />
        </View>

        {/* 섹션 3: 계정 보안 및 관리 (비밀번호 변경 추가) */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>계정 보안 및 관리</Text>
        </View>
        <View style={styles.card}>
          <Shift
            icon={<Ionicons name="key-outline" size={22} color="#111111" />}
            title="비밀번호 변경"
            subtitle="현재 비밀번호 확인 후 새 비밀번호로 변경"
            onPress={() => {
              setCurrentPassword("");
              setNewPassword("");
              setConfirmPassword("");
              setPasswordModalVisible(true);
            }}
          />
          <View style={styles.divider} />
          <Shift
            icon={<Ionicons name="log-out-outline" size={22} color="#FF4D4F" />}
            title="로그아웃"
            destructive
            onPress={handleLogout}
          />
          <View style={styles.divider} />
          <Shift
            icon={<Ionicons name="person-remove-outline" size={22} color="#FF4D4F" />}
            title="회원 탈퇴"
            destructive
            onPress={handleWithdraw}
          />
        </View>

        {/* 섹션 4: 서비스 안내 */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>서비스 정보</Text>
        </View>
        <View style={styles.card}>
          <Shift
            icon={<Ionicons name="megaphone-outline" size={22} color="#111111" />}
            title="공지사항"
            onPress={handleOpenNotice}
          />
          <View style={styles.divider} />
          <Shift
            icon={<Ionicons name="document-text-outline" size={22} color="#111111" />}
            title="서비스 이용약관"
            onPress={handleOpenTerms}
          />
          <View style={styles.divider} />
          <Shift
            icon={<Ionicons name="shield-checkmark-outline" size={22} color="#111111" />}
            title="개인정보 처리방침"
            onPress={handleOpenPrivacy}
          />
          <View style={styles.divider} />
          <Shift
            icon={<Ionicons name="information-circle-outline" size={22} color="#111111" />}
            title="앱 버전"
            value="v1.0.0 (최신)"
            showChevron={false}
          />
        </View>
      </ScrollView>

      {/* 비밀번호 변경 모달 */}
      <Modal
        visible={passwordModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPasswordModalVisible(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setPasswordModalVisible(false)}>
          <Pressable style={styles.modalCard} onPress={e => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>비밀번호 변경</Text>
              <Pressable
                onPress={() => setPasswordModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            <Text style={styles.modalDesc}>
              영문, 숫자, 특수문자를 포함하여 8~72자로 입력해주세요.
            </Text>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>현재 비밀번호</Text>
              <TextInput
                style={styles.input}
                placeholder="현재 비밀번호를 입력하세요"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                value={currentPassword}
                onChangeText={setCurrentPassword}
                autoCapitalize="none"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>새 비밀번호</Text>
              <TextInput
                style={styles.input}
                placeholder="새 비밀번호 (8~72자, 영문/숫자/특수문자)"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
                autoCapitalize="none"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>새 비밀번호 확인</Text>
              <TextInput
                style={styles.input}
                placeholder="새 비밀번호를 한 번 더 입력하세요"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                autoCapitalize="none"
              />
            </View>

            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={() => setPasswordModalVisible(false)}
              >
                <Text style={styles.cancelBtnText}>취소</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, styles.submitBtn, changingPassword && styles.disabledBtn]}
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 110,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  sectionHeader: {
    marginTop: 20,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748B",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.04)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 10,
    elevation: 1,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
  },
  avatarWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: "hidden",
    backgroundColor: "#ECEEF2",
  },
  avatar: {
    width: "100%",
    height: "100%",
  },
  profileInfo: {
    marginLeft: 16,
    flex: 1,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  userName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111111",
  },
  nickname: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "500",
  },
  verifiedBadge: {
    backgroundColor: PALETTE.greenLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  verifiedBadgeText: {
    fontSize: 11,
    color: PALETTE.greenDark,
    fontWeight: "600",
  },
  userSubText: {
    fontSize: 13,
    color: "#8E8E93",
    marginTop: 2,
  },
  editBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1E293B",
  },
  pressed: {
    opacity: 0.7,
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F3F5",
    marginHorizontal: 4,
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
  input: {
    height: 46,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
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
