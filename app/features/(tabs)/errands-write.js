import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useCurrentUser } from "@/providers/CurrentUserProvider";
import PhotoPostDraft from "../../../src/components/PhotoPostDraft";
import usePostPhotos, { POST_CREATION_UNCERTAIN_MESSAGE } from "../../../src/hooks/usePostPhotos";
import PostLocationField from "../../../src/components/PostLocationField";
import {
  PostFormField as FormField,
  postForm as form,
  showPostCreatedAlert,
} from "../../../src/components/PostForm";
import SubPageHeader from "../../../src/components/mypage/SubPageHeader";
import { ROUTES } from "../../../src/routes/routes";
import {
  createErrand,
  getErrand,
  getErrandRole,
  updateErrand,
  uploadErrandPhoto,
  MAX_ERRAND_PHOTOS,
} from "../../../src/services/api/errand/errandApi";
import { getAccessToken } from "../../../src/services/session";

const MAX_POINT = 2147483647;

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
  const [location, setLocation] = useState("");
  const [locating, setLocating] = useState(false);
  const [draftRevision, setDraftRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const focusedView = useRef(null);
  const [editItem, setEditItem] = useState(null);
  const [loadError, setLoadError] = useState("");
  const { created, uncertain, selectPhotos, saveWithPhotos, resetPhotos } = usePostPhotos();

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
          setLocation(item.location ?? "");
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
    else router.replace(ROUTES.LOST_FOUND);
  }

  function updatePoint(value) {
    const digits = value.replace(/[^0-9]/g, "");
    setPoint(digits ? String(Math.min(Number(digits), MAX_POINT)) : "");
  }

  async function submit() {
    const view = focusedView.current;
    if (
      !view ||
      view.signal.aborted ||
      pending.current ||
      uncertain ||
      locating ||
      (editing && !editItem)
    )
      return;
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
        ...(location.trim() ? { location: location.trim() } : {}),
      };
      const token = await getAccessToken();
      if (view.signal.aborted) return;
      if (editing) {
        await updateErrand(id, body, token);
        if (!view.signal.aborted) back();
      } else {
        const saved = await saveWithPhotos(
          () => createErrand(body, token),
          (postId, asset, requestId) => uploadErrandPhoto(postId, asset, { requestId }, token),
          () => !view.signal.aborted
        );
        if (!saved) return;
        setTitle("");
        setDescription("");
        setPoint("");
        setLocation("");
        resetPhotos();
        setDraftRevision(previous => previous + 1);
        showPostCreatedAlert(() => !view.signal.aborted && back());
      }
    } catch (error) {
      if (view.signal.aborted) return;
      if (editing) Alert.alert("수정 실패", error.message || "심부름을 수정하지 못했어요.");
      else Alert.alert("등록 실패", error.message || "서버 연결 또는 게시물 등록에 실패했습니다.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const header = (
    <SubPageHeader
      title={editing ? "내 심부름 수정" : "내 심부름 올리기"}
      onBack={back}
      backDisabled={busy}
    />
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
          key={draftRevision}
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
                disabled={busy || created || uncertain}
                maxPhotos={MAX_ERRAND_PHOTOS}
                onPhotosChange={selectPhotos}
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
              editable={!created && !uncertain && !busy}
            />
          </FormField>
          <FormField label="자세한 설명">
            <TextInput
              allowFontScaling={false}
              accessibilityLabel="자세한 설명"
              maxLength={10000}
              multiline
              onChangeText={setDescription}
              placeholder={
                "사용자들에게 시킬 심부름 내용을 작성해주세요.\n(적절하지 않은 심부름은 게시가 제한될 수 있어요.)"
              }
              placeholderTextColor="#aaa"
              style={[form.input, form.descriptionInput]}
              textAlignVertical="top"
              value={description}
              editable={!created && !uncertain && !busy}
            />
          </FormField>
          <PostLocationField
            value={location}
            onChange={setLocation}
            locating={locating}
            setLocating={setLocating}
            disabled={busy || created || uncertain}
            optional
          />
          <FormField label="가격">
            <TextInput
              allowFontScaling={false}
              accessibilityLabel="가격"
              accessibilityHint="최대 2,147,483,647 포인트"
              keyboardType="number-pad"
              maxLength={10}
              onChangeText={updatePoint}
              placeholder="₩ 가격을 입력해주세요."
              placeholderTextColor="#aaa"
              style={[form.input, form.priceInput]}
              value={point}
              editable={!created && !uncertain && !busy}
            />
          </FormField>
          {uncertain ? (
            <View>
              <Text accessibilityRole="alert">{POST_CREATION_UNCERTAIN_MESSAGE}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="내 심부름에서 등록 결과 확인"
                style={{ minHeight: 44, justifyContent: "center" }}
                onPress={() => router.replace(ROUTES.MYERRAND)}
              >
                <Text>내 심부름에서 등록 결과 확인</Text>
              </Pressable>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy || locating || uncertain }}
            disabled={busy || locating || uncertain}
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
