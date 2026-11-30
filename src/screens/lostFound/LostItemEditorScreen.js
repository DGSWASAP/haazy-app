import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import PhotoPostDraft from "../../components/PhotoPostDraft";
import SubPageHeader from "../../components/mypage/SubPageHeader";
import { FormField } from "../../components/auth/FormField";
import { PrimaryButton } from "../../components/PrimaryButton";
import { LOST_TYPES } from "../../constants/lostFound";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import { ROUTES } from "../../routes/routes";
import {
  createLostItem,
  getLostCategories,
  getLostItem,
  updateLostItem,
} from "../../services/api/lostFound/lostFoundApi";
import { getAccessToken } from "../../services/session";
import { useLostTheme } from "./styles";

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
  const { palette, styles } = useLostTheme();
  const { id } = useLocalSearchParams();
  const router = useRouter(),
    { profile } = useCurrentUser();
  const [draft, setDraft] = useState(emptyDraft),
    [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false);
  const [error, setError] = useState(""),
    [locked, setLocked] = useState(true);
  const [completed, setCompleted] = useState(false);
  const viewKey = `${profile.id}:${id ?? "new"}`;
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

  const change = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
  const save = async () => {
    if (submitting.current || loading || locked) return;
    if (!categories.some(category => category.id === draft.categoryId)) {
      setError("분류를 선택해주세요.");
      return;
    }
    const revision = generation.current;
    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const payload = { ...draft, occurredDate: draft.occurredDate.trim() };
      const saved = id
        ? await updateLostItem(id, payload, token.current)
        : await createLostItem(payload, token.current);
      if (revision !== generation.current) return;
      if (saved.authorId !== profile.id)
        throw new Error("저장 결과의 작성자 정보를 확인하지 못했습니다.");
      router.replace({ pathname: ROUTES.LOST_FOUND_DETAIL, params: { id: saved.id } });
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
  const disabled = loading || saving || locked;
  return (
    <View style={styles.screen}>
      <SubPageHeader
        palette={palette}
        title={id ? "게시글 수정" : "분실물·습득물 등록"}
        onBack={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.LOST_FOUND))}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {loading ? <ActivityIndicator /> : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {locked && !loading ? (
          <PrimaryButton title="작성 정보 다시 불러오기" onPress={load} />
        ) : null}
        <Text style={styles.note}>
          사진은 게시글 저장 후 상세 화면에서 최대 5장 첨부할 수 있습니다. 포인트는 사용하거나
          지급하지 않습니다.
        </Text>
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
        <Text style={styles.label}>분류</Text>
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
        {!id ? (
          <PhotoPostDraft
            postType={draft.type}
            title={draft.title}
            content={draft.content}
            disabled={disabled}
            onApply={result => setDraft(previous => ({ ...previous, ...result }))}
          />
        ) : null}
        <FormField
          palette={palette}
          label="제목"
          accessibilityLabel="제목"
          value={draft.title}
          onChangeText={value => change("title", value)}
          editable={!disabled}
          maxLength={100}
        />
        <FormField
          palette={palette}
          label="설명"
          accessibilityLabel="설명"
          value={draft.content}
          onChangeText={value => change("content", value)}
          editable={!disabled}
          multiline
        />
        <FormField
          palette={palette}
          label="장소"
          accessibilityLabel="장소"
          value={draft.location}
          onChangeText={value => change("location", value)}
          editable={!disabled}
          maxLength={255}
        />
        <FormField
          palette={palette}
          label="날짜 (YYYY-MM-DD)"
          accessibilityLabel="날짜"
          value={draft.occurredDate}
          onChangeText={value => change("occurredDate", value)}
          editable={!disabled}
          maxLength={10}
          placeholder="2026-11-07"
        />
        <FormField
          palette={palette}
          label="시간 (선택)"
          accessibilityLabel="시간"
          value={draft.occurredTime}
          onChangeText={value => change("occurredTime", value)}
          editable={!disabled}
          placeholder="15:30"
        />
        <FormField
          palette={palette}
          label="특징 (선택)"
          accessibilityLabel="특징"
          value={draft.characteristics}
          onChangeText={value => change("characteristics", value)}
          editable={!disabled}
          maxLength={1000}
          multiline
        />
        <PrimaryButton
          title="게시글 저장"
          onPress={save}
          loading={saving}
          disabled={loading || locked || !categories.length}
        />
      </ScrollView>
    </View>
  );
}
