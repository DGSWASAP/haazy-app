import { useRouter } from "expo-router";
import { useState } from "react";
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
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { createErrand } from "../../../src/services/api/errandApi";
import { getAccessToken } from "../../../src/services/session";

const MAX_IMAGES = 10;
const MAX_POINT = 100000;

function FormField({ label, children }) {
  return (
    <View style={form.field}>
      <Text style={form.label}>{label}</Text>
      {children}
    </View>
  );
}

function PhotoPicker({ photos, onAddPhotos, onRemovePhoto }) {
  return (
    <View style={form.photoPicker}>
      <ScrollView
        horizontal
        contentContainerStyle={form.photoRow}
        removeClippedSubviews={false}
        showsHorizontalScrollIndicator={false}
      >
        <Pressable onPress={onAddPhotos} style={form.addPhoto}>
          <Ionicons color="#7a7a7a" name="camera" size={29} />
          <Text style={form.photoCount}>{photos.length}/{MAX_IMAGES}</Text>
        </Pressable>
        {photos.map((photo) => (
          <View key={photo.uri} style={form.previewWrap}>
            <Image
              source={{ uri: photo.uri }}
              resizeMode="cover"
              style={form.preview}
            />
            <Pressable
              accessibilityLabel="사진 삭제"
              onPress={() => onRemovePhoto(photo.uri)}
              style={form.removePhoto}
            >
              <Text style={form.removeText}>×</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export default function ErrandsWrite() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const horizontalPadding = Math.min(24, Math.max(16, width * 0.055));
  const [photos, setPhotos] = useState([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [point, setPoint] = useState("");
  const [busy, setBusy] = useState(false);

  async function addPhotos() {
    if (photos.length >= MAX_IMAGES) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return Alert.alert(
        "사진 권한 필요",
        "게시물 사진을 추가하려면 사진 접근을 허용해 주세요.",
      );
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      quality: 0.8,
      selectionLimit: MAX_IMAGES - photos.length,
    });
    if (!result.canceled) {
      setPhotos((current) => [...current, ...result.assets].slice(0, MAX_IMAGES));
    }
  }

  function updatePoint(value) {
    const digits = value.replace(/[^0-9]/g, "");
    setPoint(digits ? String(Math.min(Number(digits), MAX_POINT)) : "");
  }

  async function submit() {
    if (!title.trim()) return Alert.alert("제목을 입력해 주세요.");
    if (!description.trim()) return Alert.alert("자세한 설명을 입력해 주세요.");
    if (!point.trim()) return Alert.alert("포인트를 입력해 주세요.");
    setBusy(true);
    try {
      await createErrand(
        {
          requesterId: 18,
          categoryId: 1,
          title: title.trim(),
          content: description.trim(),
          price: Number(point),
        },
        await getAccessToken(),
      );
      Alert.alert("작성 완료", "게시물이 등록되었습니다.", [
        { text: "확인", onPress: () => router.back() },
      ]);
    } catch {
      Alert.alert("등록 실패", "서버 연결 또는 게시물 등록에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={form.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={form.flex}
      >
        <View style={form.header}>
          <Pressable
            accessibilityLabel="뒤로 가기"
            accessibilityRole="button"
            onPress={() => router.back()}
            style={form.backButton}
          >
            <Ionicons color="#202124" name="chevron-back" size={25} />
            <Text style={form.backText}>뒤로</Text>
          </Pressable>
          <Text style={form.headerTitle}>내 심부름 올리기</Text>
          <View style={form.headerBalance} />
        </View>
        <ScrollView
          contentContainerStyle={[
            form.content,
            { paddingHorizontal: horizontalPadding },
          ]}
          keyboardShouldPersistTaps="handled"
          removeClippedSubviews={false}
          showsVerticalScrollIndicator={false}
        >
          <PhotoPicker
            photos={photos}
            onAddPhotos={addPhotos}
            onRemovePhoto={(uri) =>
              setPhotos((current) => current.filter((photo) => photo.uri !== uri))
            }
          />
          <FormField label="제목">
            <TextInput
              allowFontScaling={false}
              autoCorrect
              maxLength={50}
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
            style={({ pressed }) => [
              form.submitButton,
              pressed && form.pressed,
            ]}
          >
            <Text style={form.submitText}>
              {busy ? "등록 중..." : "작성 완료"}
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
  photoPicker: { height: 96, marginBottom: 24 },
  photoRow: { alignItems: "flex-start", gap: 12, paddingTop: 3, paddingBottom: 8 },
  addPhoto: {
    alignItems: "center",
    borderColor: "#9f9f9f",
    borderRadius: 15,
    borderWidth: 1,
    height: 72,
    justifyContent: "center",
    width: 72,
  },
  photoCount: { color: "#929292", fontSize: 12, marginTop: 2 },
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
