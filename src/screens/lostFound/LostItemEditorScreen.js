import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import DateTimeField from "../../components/DateTimeField";
import PostLocationField from "../../components/PostLocationField";
import { PostFormField, postForm, showPostCreatedAlert } from "../../components/PostForm";
import PhotoPostDraft from "../../components/PhotoPostDraft";
import usePostPhotos, { POST_CREATION_UNCERTAIN_MESSAGE } from "../../hooks/usePostPhotos";
import SubPageHeader from "../../components/mypage/SubPageHeader";
import { PrimaryButton } from "../../components/PrimaryButton";
import { LOST_TYPES } from "../../constants/lostFound";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import { ROUTES } from "../../routes/routes";
import {
  createLostItem,
  getLostCategories,
  getLostItem,
  updateLostItem,
  uploadLostPhoto,
} from "../../services/api/lostFound/lostFoundApi";
import { getAccessToken } from "../../services/session";
import { useLostTheme } from "./styles";

const isGeneralCategory = category => category.id > 0 && category.name.trim() === "기타";

const emptyDraft = () => ({
  type: "LOST",
  categoryId: null,
  title: "",
  content: "",
  location: "",
  occurredDate: "",
  occurredTime: "",
  characteristics: "",
});

export default function LostItemEditorScreen() {
  const { id } = useLocalSearchParams();
  const { profile } = useCurrentUser();
  return <LostItemForm key={JSON.stringify([id, profile.id])} id={id} profile={profile} />;
}

function LostItemForm({ id, profile }) {
  const { palette, styles } = useLostTheme();
  const router = useRouter();
  const [draft, setDraft] = useState(emptyDraft),
    [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false);
  const [error, setError] = useState(""),
    [locked, setLocked] = useState(true);
  const [completed, setCompleted] = useState(false);
  const [draftRevision, setDraftRevision] = useState(0);
  const [locating, setLocating] = useState(false);
  const viewKey = `${profile.id}:${id ?? "new"}`;
  const { created, uncertain, selectPhotos, saveWithPhotos, resetPhotos } = usePostPhotos();
  const initialized = useRef(null),
    currentView = useRef(null);
  const pending = useRef(null),
    generation = useRef(0),
    token = useRef(null),
    submitting = useRef(false);

  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setError("");
    setLocked(true);
    try {
      if (id !== undefined && (typeof id !== "string" || !/^[1-9]\d*$/.test(id)))
        throw new Error("게시글 정보를 확인해주세요.");
      const accessToken = await getAccessToken();
      const [available, item] = await Promise.all([
        getLostCategories(accessToken, controller.signal),
        id ? getLostItem(id, accessToken, controller.signal) : Promise.resolve(null),
      ]);
      if (controller.signal.aborted) return;
      // 신규 등록은 서버가 제공하는 공통 분류만 사용한다. ID와 정렬 순서는 환경마다 다르다.
      if (!id && !available.some(isGeneralCategory))
        throw new Error("등록에 필요한 기본 분류를 찾지 못했습니다.");
      token.current = accessToken;
      setCategories(available);
      setCompleted(item?.status === "COMPLETED");
      if (item) {
        if (item.authorId !== profile.id) throw new Error("작성자만 수정할 수 있습니다.");
        if (initialized.current !== viewKey)
          setDraft({
            type: item.type,
            categoryId: item.categoryId,
            title: item.title,
            content: item.content || "",
            location: item.location || "",
            occurredDate: item.occurredDate || "",
            occurredTime: item.occurredTime || "",
            characteristics: item.characteristics || "",
          });
      }
      initialized.current = viewKey;
      setLocked(false);
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message || "작성 정보를 불러오지 못했습니다.");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        controller.abort();
      }
    }
  }, [id, profile.id, viewKey]);
  useFocusEffect(
    useCallback(() => {
      generation.current += 1;
      submitting.current = false;
      setSaving(false);
      if (currentView.current !== viewKey) {
        currentView.current = viewKey;
        initialized.current = null;
        setDraft(emptyDraft());
      }
      if (initialized.current !== viewKey) load();
      return () => {
        generation.current += 1;
        pending.current?.abort();
      };
    }, [load, viewKey])
  );

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace(ROUTES.LOST_FOUND);
  }

  const change = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
  const save = async () => {
    if (submitting.current || uncertain || loading || locked || locating) return;
    const categoryId = id ? draft.categoryId : categories.find(isGeneralCategory)?.id;
    if (!categories.some(category => category.id === categoryId)) {
      setError("분류를 선택해주세요.");
      return;
    }
    if (!draft.location.trim()) {
      setError("발생 장소를 선택하거나 입력해주세요.");
      return;
    }
    if (!draft.occurredDate) {
      setError("발생 날짜를 선택해주세요.");
      return;
    }
    const revision = generation.current;
    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const payload = { ...draft, categoryId, occurredDate: draft.occurredDate.trim() };
      const saveItem = async () => {
        const saved = id
          ? await updateLostItem(id, payload, token.current)
          : await createLostItem(payload, token.current);
        if (saved.authorId !== profile.id)
          throw Object.assign(new Error("저장 결과의 작성자 정보를 확인하지 못했습니다."), {
            code: "INVALID_CREATE_RESPONSE",
          });
        return saved.id;
      };
      if (id) await saveItem();
      else if (
        !(await saveWithPhotos(
          saveItem,
          (postId, asset, requestId) => uploadLostPhoto(postId, asset, requestId, token.current),
          () => revision === generation.current
        ))
      )
        return;
      if (revision !== generation.current) return;
      if (id) {
        initialized.current = null;
        back();
      } else {
        setDraft(emptyDraft());
        resetPhotos();
        setDraftRevision(previous => previous + 1);
        showPostCreatedAlert(() => {
          if (revision === generation.current) back();
        });
      }
    } catch (error) {
      if (revision === generation.current)
        setError(
          error.message || "저장 결과를 확인하지 못했습니다. 목록을 확인한 뒤 다시 시도해주세요."
        );
    } finally {
      if (revision === generation.current) {
        submitting.current = false;
        setSaving(false);
      }
    }
  };
  const disabled = loading || saving || locked || created || uncertain;
  const saveDisabled = uncertain || loading || saving || locked || locating || !categories.length;
  const inputStyle = [
    postForm.input,
    { color: palette.textPrimary, backgroundColor: palette.surfaceElevated },
  ];
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <SubPageHeader
        palette={palette}
        title={id ? "게시글 수정" : "분실물·습득물 등록"}
        backDisabled={saving}
        onBack={back}
      />
      <ScrollView
        key={draftRevision}
        contentContainerStyle={postForm.content}
        keyboardShouldPersistTaps="handled"
      >
        {loading ? <ActivityIndicator /> : null}
        {error && locked ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {locked && !loading ? (
          <PrimaryButton title="작성 정보 다시 불러오기" onPress={load} />
        ) : null}
        {!id ? (
          <View style={postForm.photoPicker}>
            <PhotoPostDraft
              postType={draft.type}
              title={draft.title}
              content={draft.content}
              disabled={disabled}
              maxPhotos={5}
              onPhotosChange={selectPhotos}
              onApply={({ title, content }) =>
                setDraft(previous => ({ ...previous, title, content }))
              }
            />
          </View>
        ) : null}
        <PostFormField label="유형" palette={palette}>
          <View style={styles.row}>
            {LOST_TYPES.map(option => (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                disabled={disabled || completed}
                accessibilityState={{ checked: draft.type === option.value }}
                style={[styles.chip, draft.type === option.value && styles.selected]}
                onPress={() => change("type", option.value)}
              >
                <Text style={styles.text}>{option.label}</Text>
              </Pressable>
            ))}
          </View>
        </PostFormField>
        {id ? (
          <PostFormField label="분류" palette={palette}>
            <View style={styles.row}>
              {categories.map(category => (
                <Pressable
                  key={category.id}
                  accessibilityRole="radio"
                  accessibilityLabel={category.name}
                  disabled={disabled}
                  accessibilityState={{ checked: draft.categoryId === category.id }}
                  style={[styles.chip, draft.categoryId === category.id && styles.selected]}
                  onPress={() => change("categoryId", category.id)}
                >
                  <Text style={styles.text}>{category.name}</Text>
                </Pressable>
              ))}
            </View>
            {!loading && !categories.length ? (
              <View>
                <Text style={styles.note}>등록 가능한 분류가 없습니다.</Text>
                <PrimaryButton title="분류 다시 불러오기" onPress={load} />
              </View>
            ) : null}
          </PostFormField>
        ) : null}
        <PostFormField label="제목" palette={palette}>
          <TextInput
            accessibilityLabel="제목"
            placeholder="제목을 입력해주세요."
            placeholderTextColor={palette.textSecondary}
            value={draft.title}
            onChangeText={value => change("title", value)}
            editable={!disabled}
            maxLength={100}
            style={inputStyle}
          />
        </PostFormField>
        <PostFormField label="자세한 설명" palette={palette}>
          <TextInput
            accessibilityLabel="설명"
            placeholder="물건을 잃어버리거나 주운 상황을 알려주세요."
            placeholderTextColor={palette.textSecondary}
            value={draft.content}
            onChangeText={value => change("content", value)}
            editable={!disabled}
            maxLength={10000}
            multiline
            style={[inputStyle, postForm.descriptionInput]}
          />
        </PostFormField>
        <PostLocationField
          key={viewKey}
          palette={palette}
          value={draft.location}
          onChange={value => change("location", value)}
          locating={locating}
          setLocating={setLocating}
          disabled={disabled}
        />
        <DateTimeField
          key={`${viewKey}:date`}
          label="날짜"
          mode="date"
          value={draft.occurredDate}
          onChange={value => change("occurredDate", value)}
          disabled={disabled}
          palette={palette}
        />
        <DateTimeField
          key={`${viewKey}:time`}
          label="시간 (선택)"
          mode="time"
          value={draft.occurredTime}
          onChange={value => change("occurredTime", value)}
          disabled={disabled}
          palette={palette}
        />
        <PostFormField label="특징 (선택)" palette={palette}>
          <TextInput
            accessibilityLabel="특징"
            placeholder="색상이나 눈에 띄는 특징을 알려주세요."
            placeholderTextColor={palette.textSecondary}
            value={draft.characteristics}
            onChangeText={value => change("characteristics", value)}
            editable={!disabled}
            maxLength={1000}
            style={inputStyle}
          />
        </PostFormField>
        {error && !locked && !uncertain ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {uncertain ? (
          <View>
            <Text accessibilityRole="alert">{POST_CREATION_UNCERTAIN_MESSAGE}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="목록에서 등록 결과 확인"
              style={{ minHeight: 44, justifyContent: "center" }}
              onPress={() => router.replace(ROUTES.LOST_FOUND)}
            >
              <Text>목록에서 등록 결과 확인</Text>
            </Pressable>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="게시글 저장"
          accessibilityState={{ busy: saving, disabled: saveDisabled }}
          disabled={saveDisabled}
          onPress={saveDisabled ? undefined : save}
          style={({ pressed }) => [
            postForm.submitButton,
            (pressed || disabled) && postForm.pressed,
          ]}
        >
          <Text style={postForm.submitText}>
            {saving ? "저장 중…" : id ? "수정 완료" : "작성 완료"}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
