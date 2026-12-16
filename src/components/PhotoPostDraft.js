import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { launchImageLibraryAsync } from "expo-image-picker";
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { PrimaryButton } from "./PrimaryButton";
import { SEMANTIC } from "../constants/theme/color";
import {
  draftErrorMessage,
  generatePostDraft,
  validateDraftImage,
} from "../services/api/ai/postDraftApi";
import { getSession, subscribeSession, withCurrentSession } from "../services/session";

const MAX_PHOTOS = 10;

function releasePhotos(photos, retained = []) {
  if (Platform.OS !== "web") return;
  const unused = new Set(photos.map(photo => photo.uri));
  for (const { uri } of retained) unused.delete(uri);
  for (const uri of unused) if (uri?.startsWith("blob:")) URL.revokeObjectURL(uri);
}

export default function PhotoPostDraft({
  postType,
  title,
  content,
  onApply,
  onFillBody,
  onPhotosChange,
  maxPhotos = MAX_PHOTOS,
  attachmentMode = false,
  disabled = false,
}) {
  const [photos, setPhotos] = useState([]);
  const previews = useRef([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(null);
  const revision = useRef(0);
  const selecting = useRef(false);
  const latest = useRef({
    title,
    content,
    postType,
    disabled,
    onApply,
    onFillBody,
    onPhotosChange,
  });
  const image = photos[selectedIndex];
  useLayoutEffect(() => {
    latest.current = { title, content, postType, disabled, onApply, onFillBody, onPhotosChange };
  }, [title, content, postType, disabled, onApply, onFillBody, onPhotosChange]);
  const cancel = useCallback(() => {
    revision.current += 1;
    selecting.current = false;
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setConfirming(false);
    setDraft(null);
  }, []);
  useFocusEffect(useCallback(() => () => cancel(), [cancel]));
  useLayoutEffect(() => cancel, [title, content, postType, disabled, cancel]);
  // Removing a single attachment must leave the other previews and uploads usable.
  useLayoutEffect(() => {
    releasePhotos(previews.current, photos);
    previews.current = photos;
  }, [photos]);
  useEffect(() => () => releasePhotos(previews.current), []);
  useEffect(
    () =>
      subscribeSession((token, event) => {
        if (event.reason !== "refresh") {
          cancel();
          latest.current.onPhotosChange?.([]);
          setPhotos([]);
          setSelectedIndex(0);
          setError("");
        }
      }),
    [cancel]
  );

  async function selectPhoto() {
    if (selecting.current || pending.current || disabled) return;
    selecting.current = true;
    const current = revision.current;
    let picked = [];
    setError("");
    try {
      // Web에서 파일 선택 창은 사용자 클릭 안에서 직접 열어야 한다.
      const result = await launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: maxPhotos,
        ...(attachmentMode ? { orderedSelection: true } : {}),
      });
      picked = result.assets ?? [];
      if (current !== revision.current || result.canceled || !picked.length) return;
      if (picked.length > maxPhotos)
        throw new Error(`사진은 최대 ${maxPhotos}장까지 선택할 수 있어요.`);
      picked.forEach(validateDraftImage);
      onPhotosChange?.(picked);
      setPhotos(picked);
      picked = [];
      setSelectedIndex(0);
    } catch (error) {
      if (current === revision.current) setError(draftErrorMessage(error));
    } finally {
      releasePhotos(picked, previews.current);
      if (current === revision.current) selecting.current = false;
    }
  }

  function removeSelection(all) {
    if (
      latest.current.disabled ||
      busy ||
      pending.current ||
      selecting.current ||
      !image ||
      photos !== previews.current
    )
      return;
    const next = all ? [] : photos.filter((_, index) => index !== selectedIndex);
    try {
      onPhotosChange?.(next);
      cancel();
      setPhotos(next);
      setSelectedIndex(Math.max(0, Math.min(selectedIndex, next.length - 1)));
      setError("");
    } catch (error) {
      setError(draftErrorMessage(error));
    }
  }

  async function generate() {
    if (!confirming || selecting.current || pending.current || disabled || !image) return;
    const controller = new AbortController();
    pending.current = controller;
    const current = revision.current;
    const source = latest.current;
    setConfirming(false);
    setBusy(true);
    setError("");
    setDraft(null);
    try {
      const session = await getSession();
      if (!session) throw Object.assign(new Error("로그인이 필요합니다."), { status: 401 });
      if (controller.signal.aborted) return;
      const result = await generatePostDraft(
        image,
        postType,
        "",
        session.accessToken,
        controller.signal
      );
      if (current !== revision.current || controller.signal.aborted) return;
      await withCurrentSession(session.identityRevision, () => {
        if (current !== revision.current) return;
        if (latest.current.onFillBody) {
          latest.current.onFillBody(result.content);
        } else {
          setDraft({ ...result, source, identityRevision: session.identityRevision });
        }
      });
    } catch (error) {
      if (current === revision.current && !controller.signal.aborted)
        setError(draftErrorMessage(error));
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  async function apply() {
    if (!draft || disabled) return;
    const current = revision.current;
    try {
      await withCurrentSession(draft.identityRevision, () => {
        if (
          current !== revision.current ||
          latest.current.disabled ||
          latest.current.title !== draft.source.title ||
          latest.current.content !== draft.source.content ||
          latest.current.postType !== draft.source.postType
        )
          return;
        latest.current.onApply({ title: draft.title, content: draft.content });
        cancel();
      });
    } catch (error) {
      cancel();
      setError(draftErrorMessage(error));
    }
  }

  const inactive = disabled || busy;

  return (
    <View style={styles.container}>
      <View style={styles.photos}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            attachmentMode
              ? image
                ? "첨부 사진 변경"
                : "첨부 사진 선택"
              : image
                ? "AI 초안 사진 변경"
                : "AI 초안 사진 선택"
          }
          accessibilityHint={`한 장당 5MiB 이하의 JPEG 또는 PNG를 최대 ${maxPhotos}장 선택할 수 있습니다.`}
          onPress={selectPhoto}
          disabled={inactive}
          style={({ pressed }) => [
            styles.tile,
            styles.photoButton,
            inactive && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="camera" size={32} color={SEMANTIC.textSecondary} accessible={false} />
        </Pressable>
        {photos.map((photo, index) => (
          <Pressable
            key={`${photo.uri}:${index}`}
            accessibilityRole="button"
            accessibilityLabel={`AI에 보낼 사진 ${index + 1}`}
            aria-pressed={index === selectedIndex}
            accessibilityState={{ selected: index === selectedIndex, disabled: inactive }}
            disabled={inactive}
            onPress={() => {
              setSelectedIndex(index);
              setError("");
            }}
            style={[styles.tile, styles.thumbnail, index === selectedIndex && styles.selected]}
          >
            <Image source={{ uri: photo.uri }} style={styles.image} accessible={false} />
            {index === selectedIndex ? (
              <View style={styles.check}>
                <Ionicons
                  name="checkmark"
                  size={14}
                  color={SEMANTIC.textInverse}
                  accessible={false}
                />
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>
      {(attachmentMode || onPhotosChange) && photos.length > 0 && (
        <View>
          <Text accessibilityLiveRegion="polite" style={styles.note}>
            {`글에 사진 ${photos.length}장을 첨부해요. 초안을 요청하면 체크한 ${selectedIndex + 1}번 사진만 AI에 보내요.`}
          </Text>
          <View style={styles.selectionActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${selectedIndex + 1}번 사진 빼기`}
              disabled={inactive}
              onPress={() => removeSelection(false)}
              style={[styles.selectionAction, inactive && styles.disabled]}
            >
              <Text style={styles.selectionText}>{`${selectedIndex + 1}번 사진 빼기`}</Text>
            </Pressable>
            {photos.length > 1 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="사진 첨부 모두 지우기"
                disabled={inactive}
                onPress={() => removeSelection(true)}
                style={[styles.selectionAction, inactive && styles.disabled]}
              >
                <Text style={styles.selectionText}>모두 빼기</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
      <PrimaryButton
        title={busy ? "초안 생성 취소" : "초안 생성"}
        disabled={!busy && (disabled || !image)}
        onPress={
          busy
            ? cancel
            : () => {
                if (!selecting.current && !pending.current) {
                  setError("");
                  setConfirming(true);
                }
              }
        }
      />
      {confirming || draft ? (
        <Modal
          transparent
          animationType="fade"
          accessibilityLabel={confirming ? "외부 AI 전송" : "AI 초안 검토"}
          onRequestClose={cancel}
        >
          <View style={styles.backdrop}>
            <View accessibilityViewIsModal style={styles.dialog}>
              <Text accessibilityRole="header" style={styles.heading}>
                {confirming ? "외부 AI 전송" : "AI 초안 검토"}
              </Text>
              <ScrollView style={styles.dialogContent} contentContainerStyle={styles.dialogText}>
                {confirming ? (
                  <Text style={styles.note}>
                    체크한 사진 한 장을 서버로 보냅니다. 서버는 원본을 저장하지 않고 크기
                    축소·메타데이터 제거 후 외부 AI에 전송합니다. 개인정보가 있는 사진은 피해주세요.
                    {onFillBody ? " 생성한 초안은 현재 본문에 입력됩니다." : ""}
                  </Text>
                ) : (
                  <>
                    <Text selectable style={styles.heading}>
                      {draft.title}
                    </Text>
                    <Text selectable style={styles.note}>
                      {draft.content}
                    </Text>
                    <Text style={styles.note}>적용하면 현재 제목과 본문이 바뀝니다.</Text>
                  </>
                )}
              </ScrollView>
              <PrimaryButton
                title={confirming ? "동의하고 생성" : "초안 적용"}
                onPress={confirming ? generate : apply}
                disabled={disabled}
              />
              <Pressable accessibilityRole="button" onPress={cancel} style={styles.cancel}>
                <Text style={styles.note}>취소</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12, marginBottom: 20 },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  selectionActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  selectionAction: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
  selectionText: { color: SEMANTIC.textPrimary, fontWeight: "600" },
  tile: { width: 80, height: 80, borderRadius: 12, overflow: "hidden" },
  photoButton: {
    alignItems: "center",
    backgroundColor: SEMANTIC.surface,
    borderColor: SEMANTIC.border,
    borderWidth: 1,
    justifyContent: "center",
  },
  thumbnail: { borderWidth: 2, borderColor: "transparent" },
  selected: { borderColor: SEMANTIC.primaryDark },
  image: { width: "100%", height: "100%", borderRadius: 9 },
  check: {
    position: "absolute",
    top: 4,
    right: 4,
    borderRadius: 10,
    padding: 3,
    backgroundColor: SEMANTIC.secondary,
  },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.75 },
  backdrop: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: SEMANTIC.overlay },
  dialog: {
    width: "100%",
    maxWidth: 440,
    maxHeight: "85%",
    alignSelf: "center",
    padding: 16,
    gap: 12,
    borderRadius: 16,
    backgroundColor: SEMANTIC.surfaceElevated,
  },
  dialogContent: { flexGrow: 0, flexShrink: 1 },
  dialogText: { gap: 8 },
  heading: { fontSize: 16, fontWeight: "600", color: SEMANTIC.textPrimary },
  note: { fontSize: 14, lineHeight: 21, color: SEMANTIC.textSecondary },
  cancel: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  error: { color: "#B42318", fontSize: 14 },
});
