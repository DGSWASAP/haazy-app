import SubPageHeader from "@components/mypage/SubPageHeader";
import ProfileAvatar from "@components/mypage/ProfileAvatar";
import { AVATAR_PRESETS } from "@constants/profile";
import { PALETTE, SEMANTIC } from "@constants/theme/color";
import { ROUTES } from "@routes/routes";
import { useCurrentUser } from "@/providers/CurrentUserProvider";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export default function ProfileEdit() {
  const { profile, saveProfile } = useCurrentUser();
  return <ProfileForm key={profile.id} profile={profile} saveProfile={saveProfile} />;
}

function ProfileForm({ profile, saveProfile }) {
  const router = useRouter();
  const [draft, setDraft] = useState({});
  const nickname = draft.nickname ?? profile.nickname;
  const bio = draft.introduction ?? profile.introduction ?? "";
  const selectedAvatar = draft.avatarId ?? profile.avatarId ?? "default";
  const edit = (field, value) => setDraft(previous => ({ ...previous, [field]: value }));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const pending = useRef(false),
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

  const handleSave = async () => {
    const view = focusedView.current;
    const current = () => active.current && view !== null && focusedView.current === view;
    if (pending.current || !current()) return;
    const changes = {};
    if (draft.nickname !== undefined && nickname.trim() !== profile.nickname)
      changes.nickname = nickname.trim();
    if (draft.avatarId !== undefined && selectedAvatar !== (profile.avatarId ?? "default"))
      changes.avatarId = selectedAvatar;
    if (draft.introduction !== undefined && bio.trim() !== (profile.introduction ?? ""))
      changes.introduction = bio.trim();
    if (!Object.keys(changes).length) {
      setNotice("변경된 내용이 없습니다.");
      if (Platform.OS !== "web") Alert.alert("알림", "변경된 내용이 없습니다.");
      return;
    }
    if (changes.nickname !== undefined && (!changes.nickname || changes.nickname.length > 30)) {
      setNotice("닉네임은 1~30자로 입력해주세요.");
      Alert.alert("알림", "닉네임은 1~30자로 입력해주세요.");
      return;
    }

    if (changes.introduction !== undefined && bio.length > 500) {
      setNotice("자기소개는 500자 이내로 입력해주세요.");
      Alert.alert("알림", "자기소개는 500자 이내로 입력해주세요.");
      return;
    }
    pending.current = true;
    setSaving(true);
    setNotice("");
    try {
      await saveProfile(changes);
      if (active.current) setDraft({});
      if (!current()) return;
      setNotice("프로필이 변경되었습니다.");
      Alert.alert("저장 완료", "프로필이 변경되었습니다.", [
        {
          text: "확인",
          onPress: () => {
            if (!current()) return;
            if (router.canGoBack()) {
              router.back();
            } else {
              router.navigate(ROUTES.MY_PAGE);
            }
          },
        },
      ]);
    } catch (error) {
      if (current()) {
        const unconfirmed =
          error?.code === "UNCONFIRMED_PATCH" || (error?.status >= 200 && error.status < 300);
        const message = unconfirmed
          ? "저장 결과를 확인하지 못했습니다. 입력한 내용을 확인하고 다시 저장해주세요."
          : "프로필 저장에 실패했습니다. 다시 시도해주세요.";
        setNotice(message);
        Alert.alert(unconfirmed ? "저장 확인" : "저장 실패", message);
      }
    } finally {
      pending.current = false;
      if (active.current) setSaving(false);
    }
  };

  return (
    <View style={styles.safeArea}>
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
            <ProfileAvatar avatarId={selectedAvatar} size={90} />
            <Text style={styles.avatarHint}>나를 표현하는 기본 이미지를 선택해주세요.</Text>
            <View style={styles.presetRow}>
              {AVATAR_PRESETS.map(preset => {
                const isSelected = selectedAvatar === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    accessibilityRole="button"
                    accessibilityLabel={`캐릭터 ${preset.label}`}
                    disabled={saving}
                    accessibilityState={{ selected: isSelected, disabled: saving }}
                    onPress={() => edit("avatarId", preset.id)}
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
                editable={!saving}
                onChangeText={value => edit("nickname", value)}
                placeholder="닉네임 입력"
                placeholderTextColor="#94A3B8"
                maxLength={30}
                style={styles.input}
              />
            </View>

            {/* 학교 이메일 (인증 완료 / 읽기 전용) */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelWithBadge}>
                <Text style={styles.fieldLabel}>이메일</Text>
              </View>
              <TextInput
                value={profile.email}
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
                editable={!saving}
                accessibilityLabel="자기소개"
                onChangeText={value => edit("introduction", value)}
                placeholder="나를 소개하는 한 줄을 적어주세요."
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={3}
                maxLength={500}
                style={[styles.input, styles.textArea]}
              />
              <Text style={styles.charCount}>{bio.length}/500</Text>
            </View>
          </View>

          {notice && Platform.OS === "web" ? (
            <Text accessibilityRole="alert" style={styles.helperText}>
              {notice}
            </Text>
          ) : null}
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
    </View>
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
