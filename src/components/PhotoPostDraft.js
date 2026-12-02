import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { launchImageLibraryAsync } from "expo-image-picker";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { PrimaryButton } from "./PrimaryButton";
import {
  draftErrorMessage,
  generatePostDraft,
  validateDraftImage,
} from "../services/api/ai/postDraftApi";
import { getSession, subscribeSession, withCurrentSession } from "../services/session";

export default function PhotoPostDraft({
  postType,
  title,
  content,
  onApply,
  onFillBody,
  disabled = false,
}) {
  const [image, setImage] = useState(null);
  const [context, setContext] = useState("");
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(null);
  const revision = useRef(0);
  const selecting = useRef(false);
  const latest = useRef({ title, content, postType, disabled, onApply });
  useLayoutEffect(() => {
    latest.current = { title, content, postType, disabled, onApply };
  }, [title, content, postType, disabled, onApply]);
  const cancel = useCallback(() => {
    revision.current += 1;
    selecting.current = false;
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setDraft(null);
  }, []);
  useFocusEffect(useCallback(() => () => cancel(), [cancel]));
  useLayoutEffect(() => cancel, [title, content, postType, disabled, cancel]);
  useEffect(
    () =>
      subscribeSession((token, event) => {
        if (event.reason !== "refresh") {
          cancel();
          setImage(null);
          setContext("");
        }
      }),
    [cancel]
  );

  async function selectPhoto() {
    if (selecting.current || pending.current || disabled) return;
    selecting.current = true;
    const current = revision.current;
    setError("");
    try {
      // Web에서 파일 선택 창은 사용자 클릭 안에서 직접 열어야 한다.
      const result = await launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: false,
      });
      if (current !== revision.current || result.canceled) return;
      validateDraftImage(result.assets?.[0]);
      setImage(result.assets[0]);
      setDraft(null);
    } catch (error) {
      if (current === revision.current) setError(draftErrorMessage(error));
    } finally {
      if (current === revision.current) selecting.current = false;
    }
  }

  async function generate() {
    if (pending.current || disabled || !image) return;
    const controller = new AbortController();
    pending.current = controller;
    const current = revision.current;
    const source = latest.current;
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
        context,
        session.accessToken,
        controller.signal
      );
      if (current !== revision.current || controller.signal.aborted) return;
      await withCurrentSession(session.identityRevision, () => {
        if (current !== revision.current) return;
        if (onFillBody) {
          onFillBody(result.content);
          setImage(null);
          setContext("");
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
        setImage(null);
      });
    } catch (error) {
      cancel();
      setError(draftErrorMessage(error));
    }
  }

  const bodyAction = content.trim() ? "바꾸기" : "채우기";

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={image ? "AI 초안 사진 변경" : "AI 초안 사진 선택"}
        accessibilityHint="JPEG 또는 PNG 사진 한 장으로 AI 초안을 만듭니다. 최대 5MiB."
        accessibilityState={{ disabled: disabled || busy }}
        onPress={selectPhoto}
        disabled={disabled || busy}
        style={({ pressed }) => [
          styles.photoButton,
          (disabled || busy) && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Ionicons name="camera" size={40} color="#383838" />
        <Text style={styles.photoCount}>{image ? "1/10" : "0/10"}</Text>
      </Pressable>
      {image ? (
        <>
          <Text style={styles.note}>JPEG·PNG, 최대 5MiB. 초안은 자동 게시되지 않습니다.</Text>
          <Image
            accessibilityLabel="AI에 보낼 사진"
            source={{ uri: image.uri }}
            style={styles.image}
          />
          <TextInput
            accessibilityLabel="AI 추가 설명"
            placeholder="추가 설명 (선택, 최대 1,000자)"
            value={context}
            maxLength={1000}
            multiline
            editable={!busy && !disabled}
            onChangeText={value => {
              setContext(value);
              setDraft(null);
            }}
            style={styles.input}
          />
          <Text style={styles.note}>
            선택한 사진과 추가 설명을 서버로 보냅니다. 서버는 원본을 저장하지 않고 크기
            축소·메타데이터 제거 후 외부 AI에 전송합니다. 개인정보가 있는 사진은 피해주세요.
          </Text>
          {!draft ? (
            <PrimaryButton
              title={
                onFillBody
                  ? `외부 AI 전송에 동의하고 본문 ${bodyAction}`
                  : "외부 AI 전송에 동의하고 초안 생성"
              }
              onPress={generate}
              loading={busy}
              disabled={disabled}
            />
          ) : null}
        </>
      ) : null}
      {busy ? (
        <Text accessibilityRole="alert" style={styles.note}>
          초안을 만드는 중입니다. 최대 65초 정도 걸릴 수 있어요.
        </Text>
      ) : null}
      {draft ? (
        <View style={styles.review}>
          <Text style={styles.heading}>AI 초안 검토</Text>
          <Text selectable style={styles.heading}>
            {draft.title}
          </Text>
          <Text selectable style={styles.note}>
            {draft.content}
          </Text>
          <Text style={styles.note}>
            내용이 틀릴 수 있습니다. 적용하면 현재 제목·내용을 바꿉니다. 장소·날짜·보상은 직접
            확인하고 입력해주세요.
          </Text>
          <PrimaryButton
            title="검토한 초안을 제목·내용에 적용"
            onPress={apply}
            disabled={disabled}
          />
        </View>
      ) : null}
      {image || busy || draft ? (
        <PrimaryButton
          title="AI 초안 취소"
          onPress={() => {
            cancel();
            setImage(null);
            setContext("");
            setError("");
          }}
        />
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
  photoButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#F8F8F8",
    borderColor: "#999",
    borderRadius: 18,
    borderWidth: 1,
    height: 80,
    justifyContent: "center",
    width: 80,
  },
  photoCount: { color: "#999", fontSize: 14, lineHeight: 18 },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.75 },
  heading: { fontSize: 16, fontWeight: "600", color: "#202124" },
  note: { fontSize: 14, lineHeight: 21, color: "#404958" },
  input: { backgroundColor: "#fff", color: "#202124", padding: 12, borderRadius: 8, minHeight: 64 },
  image: { width: 96, height: 96, borderRadius: 8 },
  review: { gap: 12 },
  error: { color: "#B42318", fontSize: 14 },
});
