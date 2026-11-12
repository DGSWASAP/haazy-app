import { Ionicons } from "@expo/vector-icons";
import BackIcon from "../../../src/components/BackIcon";
import { launchImageLibraryAsync } from "expo-image-picker";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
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
  useWindowDimensions,
} from "react-native";
import { useCurrentUser } from "@/providers/CurrentUserProvider";
import { ROUTES } from "../../../src/routes/routes";
import {
  createErrand,
  getErrand,
  getErrandRole,
  updateErrand,
} from "../../../src/services/api/errand/errandApi";
import { getAccessToken } from "../../../src/services/session";

const MAX_POINT = 100000;

function FormField({ label, children }) {
  return (
    <View style={form.field}>
      <Text style={form.label}>{label}</Text>
      {children}
    </View>
  );
}

export default function ErrandsWrite() {
  const { id } = useLocalSearchParams();
  const { profile } = useCurrentUser();
  return <ErrandForm key={JSON.stringify([id, profile?.id])} id={id} userId={profile?.id} />;
}

function ErrandForm({ id, userId }) {
  const router = useRouter();
  const editing = id !== undefined;
  const { width } = useWindowDimensions();
  const horizontalPadding = Math.min(24, Math.max(16, width * 0.055));
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [point, setPoint] = useState("");
  const [photoUri, setPhotoUri] = useState(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const focusedView = useRef(null);
  const [editItem, setEditItem] = useState(null);
  const [loadError, setLoadError] = useState("");

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      focusedView.current = controller;

      async function load() {
        setEditItem(null);
        setLoadError("");
        if (typeof id !== "string" || !/^[1-9]\d*$/.test(id)) {
          setLoadError("심부름 정보를 찾을 수 없어요.");
          return;
        }
        try {
          const item = await getErrand(id, await getAccessToken(), controller.signal);
          if (controller.signal.aborted) return;
          if (getErrandRole(item, userId) !== "requested" || item.status !== "MATCHING") {
            setLoadError("본인이 작성한 매칭대기 심부름만 수정할 수 있어요.");
            return;
          }
          setTitle(item.title);
          setDescription(item.content ?? "");
          setPoint(String(item.price));
          setEditItem(item);
        } catch (error) {
          if (!controller.signal.aborted)
            setLoadError(error.message || "심부름을 불러오지 못했어요.");
        }
      }

      if (editing) load();
      return () => controller.abort();
    }, [editing, id, userId])
  );

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace(ROUTES.ERRANDS);
  }

  function updatePoint(value) {
    const digits = value.replace(/[^0-9]/g, "");
    setPoint(digits ? String(Math.min(Number(digits), MAX_POINT)) : "");
  }

  async function pickPhoto() {
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ["images"] });
      if (!result.canceled) setPhotoUri(result.assets[0].uri);
    } catch {
      Alert.alert("사진 선택 실패", "사진을 다시 선택해 주세요.");
    }
  }

  async function submit() {
    const view = focusedView.current;
    if (!view || view.signal.aborted || pending.current || (editing && !editItem)) return;
    if (!title.trim()) return Alert.alert("제목을 입력해 주세요.");
    if (!description.trim()) return Alert.alert("자세한 설명을 입력해 주세요.");
    if (!point.trim()) return Alert.alert("포인트를 입력해 주세요.");
    pending.current = true;
    setBusy(true);
    try {
      const body = {
        categoryId: editItem?.categoryId ?? 1,
        title: title.trim(),
        content: description.trim(),
        price: Number(point),
      };
      const token = await getAccessToken();
      if (view.signal.aborted) return;
      if (editing) {
        await updateErrand(id, body, token);
        if (!view.signal.aborted) back();
      } else {
        await createErrand(body, token);
        if (!view.signal.aborted)
          Alert.alert("작성 완료", "게시물이 등록되었습니다.", [
            { text: "확인", onPress: () => !view.signal.aborted && back() },
          ]);
      }
    } catch (error) {
      if (view.signal.aborted) return;
      if (editing) Alert.alert("수정 실패", error.message || "심부름을 수정하지 못했어요.");
      else Alert.alert("등록 실패", "서버 연결 또는 게시물 등록에 실패했습니다.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const header = (
    <View style={form.header}>
      <Pressable
        accessibilityLabel="뒤로 가기"
        accessibilityRole="button"
        disabled={busy}
        onPress={back}
        style={form.backButton}
      >
        <BackIcon />
        <Text style={form.backText}>뒤로</Text>
      </Pressable>
      <Text style={form.headerTitle}>{editing ? "내 심부름 수정" : "내 심부름 올리기"}</Text>
      <View style={form.headerBalance} />
    </View>
  );

  if (editing && !editItem) {
    return (
      <View style={form.safeArea}>
        {header}
        {loadError ? (
          <Text accessibilityRole="alert" style={{ padding: horizontalPadding }}>
            {loadError}
          </Text>
        ) : (
          <ActivityIndicator accessibilityLabel="심부름 불러오는 중" />
        )}
      </View>
    );
  }

  return (
    <View style={form.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={form.flex}
      >
        {header}
        <ScrollView
          contentContainerStyle={[form.content, { paddingHorizontal: horizontalPadding }]}
          keyboardShouldPersistTaps="handled"
          removeClippedSubviews={false}
          showsVerticalScrollIndicator={false}
        >
          <View style={form.photoPicker}>
            <View style={form.photoRow}>
              <Pressable
                accessibilityLabel={photoUri ? "사진 변경" : "사진 선택"}
                accessibilityRole="button"
                onPress={pickPhoto}
                style={form.addPhoto}
              >
                <Ionicons color="#7a7a7a" name="camera" size={29} />
              </Pressable>
              {photoUri && (
                <View style={form.previewWrap}>
                  <Image
                    accessibilityLabel="선택한 사진 미리보기"
                    source={{ uri: photoUri }}
                    style={form.preview}
                  />
                  <Pressable
                    accessibilityLabel="선택한 사진 제거"
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => setPhotoUri(null)}
                    style={form.removePhoto}
                  >
                    <Text style={form.removeText}>×</Text>
                  </Pressable>
                </View>
              )}
            </View>
            <Text style={form.photoHint}>미리보기용 사진은 게시물에 저장되지 않아요.</Text>
          </View>
          <FormField label="제목">
            <TextInput
              allowFontScaling={false}
              autoCorrect
              maxLength={100}
              onChangeText={setTitle}
              placeholder="제목을 입력해주세요."
              placeholderTextColor="#7a7a7a"
              style={form.input}
              value={title}
            />
          </FormField>
          <FormField label="자세한 설명">
            <TextInput
              allowFontScaling={false}
              maxLength={500}
              multiline
              onChangeText={setDescription}
              placeholder={
                "사용자들에게 시킬 심부름 내용을 작성해주세요.\n(적절하지 않은 심부름은 게시가 제한될 수 있어요.)"
              }
              placeholderTextColor="#7a7a7a"
              style={[form.input, form.descriptionInput]}
              textAlignVertical="top"
              value={description}
            />
          </FormField>
          <FormField label="포인트">
            <TextInput
              allowFontScaling={false}
              keyboardType="number-pad"
              maxLength={6}
              onChangeText={updatePoint}
              placeholder="포인트를 입력해주세요(최대 100,000 포인트)"
              placeholderTextColor="#7a7a7a"
              style={form.input}
              value={point}
            />
          </FormField>
          <Pressable
            disabled={busy}
            onPress={submit}
            style={({ pressed }) => [form.submitButton, pressed && form.pressed]}
          >
            <Text style={form.submitText}>
              {busy ? "저장 중..." : editing ? "수정 완료" : "작성 완료"}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const form = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: "#fbfbfb" },
  header: {
    alignItems: "center",
    flexDirection: "row",
    height: 52,
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  backButton: {
    alignItems: "center",
    flexDirection: "row",
    height: 44,
    width: 76,
  },
  backText: { color: "#202124", fontSize: 15 },
  headerTitle: {
    color: "#111",
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  headerBalance: { width: 76 },
  content: { flexGrow: 1, paddingTop: 20, paddingBottom: 36 },
  photoPicker: { minHeight: 96, marginBottom: 24 },
  photoRow: { flexDirection: "row", gap: 12, paddingTop: 3, paddingBottom: 8 },
  addPhoto: {
    alignItems: "center",
    borderColor: "#9f9f9f",
    borderRadius: 15,
    borderWidth: 1,
    height: 72,
    justifyContent: "center",
    width: 72,
  },
  photoHint: { color: "#929292", fontSize: 12, marginTop: 2 },
  previewWrap: { height: 72, width: 72 },
  preview: { borderRadius: 15, height: 72, width: 72, overflow: "hidden" },
  removePhoto: {
    alignItems: "center",
    backgroundColor: "#333",
    borderRadius: 10,
    height: 20,
    justifyContent: "center",
    position: "absolute",
    right: -5,
    top: -5,
    width: 20,
  },
  removeText: { color: "#fff", fontSize: 18, lineHeight: 20 },
  field: { marginBottom: 26 },
  label: { color: "#171717", fontSize: 16, fontWeight: "600", marginBottom: 11 },
  input: {
    backgroundColor: "#fff",
    borderRadius: 20,
    color: "#222",
    elevation: 3,
    fontSize: 16,
    height: 58,
    includeFontPadding: false,
    paddingHorizontal: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
  },
  descriptionInput: { height: 132, lineHeight: 23, paddingTop: 17 },
  submitButton: {
    alignItems: "center",
    backgroundColor: "#6699f6",
    borderRadius: 28,
    elevation: 4,
    height: 56,
    justifyContent: "center",
    marginHorizontal: 32,
    marginTop: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
  },
  pressed: { opacity: 0.8 },
  submitText: { color: "#fff", fontSize: 17, fontWeight: "700" },
});
