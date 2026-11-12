import { Ionicons } from "@expo/vector-icons";
import BackIcon from "../../../src/components/BackIcon";
import { launchImageLibraryAsync } from "expo-image-picker";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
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
import { useCurrentUser } from "@/providers/CurrentUserProvider";
import PhotoPostDraft from "../../../src/components/PhotoPostDraft";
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
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [point, setPoint] = useState("");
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
          <Text accessibilityRole="alert" style={{ padding: 16 }}>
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
          style={form.scroll}
          contentContainerStyle={form.content}
          keyboardShouldPersistTaps="handled"
          removeClippedSubviews={false}
          showsVerticalScrollIndicator={false}
        >
          {!editing ? (
            <View style={form.photoPicker}>
              <PhotoPostDraft
                postType="ERRAND"
                title={title}
                content={description}
                disabled={busy}
                onApply={draft => {
                  setTitle(draft.title);
                  setDescription(draft.content);
                }}
              />
            </View>
          ) : null}
          <FormField label="제목">
            <TextInput
              allowFontScaling={false}
              accessibilityLabel="제목"
              autoCorrect
              maxLength={100}
              onChangeText={setTitle}
              placeholder="제목을 입력해주세요."
              placeholderTextColor="#aaa"
              style={form.input}
              value={title}
            />
          </FormField>
          <FormField label="자세한 설명">
            <TextInput
              allowFontScaling={false}
              accessibilityLabel="자세한 설명"
              maxLength={2000}
              multiline
              onChangeText={setDescription}
              placeholder={
                "사용자들에게 시킬 심부름 내용을 작성해주세요.\n(적절하지 않은 심부름은 게시가 제한될 수 있어요.)"
              }
              placeholderTextColor="#aaa"
              style={[form.input, form.descriptionInput]}
              textAlignVertical="top"
              value={description}
            />
          </FormField>
          <FormField label="가격">
            <TextInput
              allowFontScaling={false}
              accessibilityLabel="가격"
              accessibilityHint="최대 100,000 포인트"
              keyboardType="number-pad"
              maxLength={6}
              onChangeText={updatePoint}
              placeholder="₩ 가격을 입력해주세요."
              placeholderTextColor="#aaa"
              style={[form.input, form.priceInput]}
              value={point}
            />
          </FormField>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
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
  scroll: { backgroundColor: "#f2f2f2" },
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
  content: { flexGrow: 1, paddingTop: 22, paddingBottom: 54, paddingHorizontal: 16 },
  photoPicker: { marginHorizontal: 12 },
  field: { marginBottom: 40 },
  label: {
    color: "#171717",
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 12,
    marginHorizontal: 12,
  },
  input: {
    backgroundColor: "#fafafa",
    borderRadius: 24,
    color: "#222",
    elevation: 3,
    fontSize: 20,
    height: 62,
    includeFontPadding: false,
    paddingHorizontal: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
  },
  descriptionInput: { height: 170, fontSize: 16, lineHeight: 21, paddingTop: 18 },
  priceInput: { height: 58 },
  submitButton: {
    alignItems: "center",
    backgroundColor: "#6699ff",
    borderRadius: 28,
    elevation: 4,
    height: 56,
    justifyContent: "center",
    marginHorizontal: 48,
    marginTop: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
  },
  pressed: { opacity: 0.8 },
  submitText: { color: "#fff", fontSize: 17, fontWeight: "700" },
});
