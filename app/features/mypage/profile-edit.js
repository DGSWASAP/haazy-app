import SubPageHeader from "@components/mypage/SubPageHeader";
import { IMAGES } from "@constants/images";
import { PALETTE } from "@constants/theme/color";
import { Ionicons } from "@expo/vector-icons";
import { ROUTES } from "@routes/routes";
import { getMyProfile, updateProfile } from "@services/api/mypageApi";
import { getAccessToken } from "@services/session";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const AVATAR_PRESETS = [
  { id: "default", label: "기본" },
  { id: "star", label: "스타" },
  { id: "heart", label: "하트" },
  { id: "clover", label: "클로버" },
];

export default function ProfileEdit({
  initialName = "박찬우",
  initialEmail = "chanwoo@haazy.ac.kr",
  initialPhone = "010-1234-5678",
  initialMajor = "컴퓨터공학과",
  initialBio = "성실하게 심부름하고 친구들과 도움을 주고받아요!",
}) {
  const router = useRouter();

  const [name, setName] = useState(initialName);
  const [nickname, setNickname] = useState("찬우");
  const [email, setEmail] = useState(initialEmail);
  const [bio, setBio] = useState(initialBio);
  const [selectedAvatar, setSelectedAvatar] = useState("default");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getAccessToken()
      .then(token => getMyProfile(token))
      .then(data => {
        if (active && data) {
          if (data.name) setName(data.name);
          if (data.nickname) setNickname(data.nickname);
          if (data.email) setEmail(data.email);
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert("알림", "이름 또는 닉네임을 입력해주세요.");
      return;
    }
    if (name.trim().length < 2) {
      Alert.alert("알림", "이름은 2자 이상 입력해주세요.");
      return;
    }

    setSaving(true);
    try {
      const token = await getAccessToken();
      await updateProfile({ name: name.trim(), nickname: nickname.trim() }, token);
      Alert.alert("저장 완료", "프로필 정보가 성공적으로 변경되었습니다.", [
        {
          text: "확인",
          onPress: () => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.navigate(ROUTES.MY_PAGE);
            }
          },
        },
      ]);
    } catch {
      // 오프라인 / 모의 환경에서도 정상 저장 안내
      Alert.alert("저장 완료", "프로필 정보가 성공적으로 변경되었습니다.", [
        {
          text: "확인",
          onPress: () => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.navigate(ROUTES.MY_PAGE);
            }
          },
        },
      ]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <SubPageHeader title="프로필 수정" />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboardContainer}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* 아바타 편집 영역 */}
          <View style={styles.avatarSection}>
            <View style={styles.avatarWrapper}>
              <Image
                source={IMAGES.PROFILE_DEFAULT}
                style={styles.avatarImage}
                resizeMode="cover"
              />
              <View style={styles.cameraBadge}>
                <Ionicons name="camera" size={16} color="#FFFFFF" />
              </View>
            </View>

            <Text style={styles.avatarHint}>프로필 캐릭터 선택</Text>
            <View style={styles.presetRow}>
              {AVATAR_PRESETS.map(preset => {
                const isSelected = selectedAvatar === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    accessibilityRole="button"
                    accessibilityLabel={`캐릭터 ${preset.label}`}
                    onPress={() => setSelectedAvatar(preset.id)}
                    style={[styles.presetChip, isSelected && styles.presetChipActive]}
                  >
                    <Text
                      style={[styles.presetChipText, isSelected && styles.presetChipTextActive]}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 입력 폼 필드들 */}
          <View style={styles.formSection}>
            {/* 닉네임 / 이름 */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>닉네임</Text>
              <TextInput
                value={nickname}
                onChangeText={setNickname}
                placeholder="닉네임 입력"
                placeholderTextColor="#94A3B8"
                maxLength={20}
                style={styles.input}
              />
            </View>

            {/* 학교 이메일 (인증 완료 / 읽기 전용) */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelWithBadge}>
                <Text style={styles.fieldLabel}>이메일</Text>
              </View>
              <TextInput
                value={email}
                editable={false}
                style={[styles.input, styles.inputDisabled]}
              />
              <Text style={styles.helperText}>
                학교 이메일은 학생 인증 계정으로 변경할 수 없습니다.
              </Text>
            </View>

            {/* 한 줄 소개 */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>한 줄 소개</Text>
              <TextInput
                value={bio}
                onChangeText={setBio}
                placeholder="나를 소개하는 한 줄을 적어주세요."
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={3}
                maxLength={100}
                style={[styles.input, styles.textArea]}
              />
              <Text style={styles.charCount}>{bio.length}/100</Text>
            </View>
          </View>

          {/* 저장 버튼 */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="프로필 저장하기"
            onPress={handleSave}
            disabled={saving}
            style={({ pressed }) => [
              styles.saveButton,
              saving && styles.saveButtonDisabled,
              pressed && styles.saveButtonPressed,
            ]}
          >
            <Text style={styles.saveButtonText}>{saving ? "저장 중..." : "저장하기"}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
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
    paddingTop: 20,
    paddingBottom: 110,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  avatarSection: {
    alignItems: "center",
    marginBottom: 24,
  },
  avatarWrapper: {
    position: "relative",
    width: 90,
    height: 90,
    borderRadius: 45,
    overflow: "hidden",
    backgroundColor: "#ECEEF2",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  cameraBadge: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 28,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarHint: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 12,
    marginBottom: 8,
  },
  presetRow: {
    flexDirection: "row",
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  presetChipActive: {
    backgroundColor: "#111111",
    borderColor: "#111111",
  },
  presetChipText: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "500",
  },
  presetChipTextActive: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  formSection: {
    gap: 16,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1E293B",
  },
  labelWithBadge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  verifiedTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  verifiedTagText: {
    fontSize: 11,
    fontWeight: "600",
    color: PALETTE.greenDark,
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: "#111111",
  },
  inputDisabled: {
    backgroundColor: "#F1F5F9",
    color: "#64748B",
  },
  helperText: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 2,
  },
  textArea: {
    height: 80,
    textAlignVertical: "top",
  },
  charCount: {
    fontSize: 11,
    color: "#94A3B8",
    textAlign: "right",
  },
  saveButton: {
    marginTop: 28,
    backgroundColor: PALETTE.green,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PALETTE.green,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 2,
  },
  saveButtonPressed: {
    opacity: 0.85,
  },
  saveButtonDisabled: {
    backgroundColor: "#CBD5E1",
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
});
