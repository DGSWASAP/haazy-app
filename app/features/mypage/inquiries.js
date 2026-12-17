import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { PrimaryButton } from "../../../src/components/PrimaryButton";
import OperationPagination from "../../../src/components/mypage/OperationPagination";
import {
  OperationField,
  OperationsPage,
  operationStyles as styles,
} from "../../../src/components/mypage/OperationsUI";
import { SEMANTIC } from "../../../src/constants/theme/color";
import useAccountScope from "../../../src/hooks/useAccountScope";
import { useIdentityRevision } from "../../../src/providers/CurrentUserProvider";
import {
  createInquiry,
  getMyInquiry,
  INQUIRY_LABELS,
  listMyInquiries,
} from "../../../src/services/api/settings/memberApi";
import { createRequestId } from "../../../src/services/requestId";

export default function Inquiries() {
  const identityRevision = useIdentityRevision();
  return <InquiryContent key={identityRevision} />;
}

function InquiryContent() {
  const capture = useAccountScope();
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const [data, setData] = useState(null);
  const [readError, setReadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [composing, setComposing] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const attempt = useRef(null);
  const reading = useRef(null);

  const load = useCallback(() => {
    reading.current?.abort();
    const controller = new AbortController();
    reading.current = controller;
    setData(null);
    setReadError("");
    (async () => {
      try {
        const { token, signal } = await capture();
        if (signal.aborted || controller.signal.aborted) return;
        const value =
          selected == null
            ? await listMyInquiries({ page }, token, controller.signal)
            : await getMyInquiry(selected, token, controller.signal);
        if (!controller.signal.aborted && !signal.aborted) setData(value);
      } catch (error) {
        if (!controller.signal.aborted)
          setReadError(error.message || "문의 내역을 불러오지 못했습니다.");
      }
    })();
  }, [capture, selected, page]);
  useFocusEffect(
    useCallback(() => {
      if (composing) return;
      load();
      return () => reading.current?.abort();
    }, [composing, load])
  );

  const submit = async () => {
    if (pending.current || !title.trim() || !content.trim()) return;
    pending.current = true;
    setSaving(true);
    setSubmitError("");
    let scope;
    try {
      scope = await capture();
      const signature = JSON.stringify([title.trim(), content.trim()]);
      if (attempt.current?.signature !== signature)
        attempt.current = { signature, requestId: createRequestId() };
      const value = await createInquiry(
        { title, content, requestId: attempt.current.requestId },
        scope.token,
        scope.signal
      );
      if (scope.signal.aborted) return;
      attempt.current = null;
      setTitle("");
      setContent("");
      setComposing(false);
      setSelected(value.id);
      setData(value);
    } catch (error) {
      if (!scope?.signal.aborted)
        setSubmitError(
          error.status === 429
            ? "문의가 많습니다. 잠시 후 같은 내용으로 다시 시도해주세요."
            : error.message || "문의 접수에 실패했습니다."
        );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const error = composing ? submitError : readError;

  return (
    <OperationsPage
      title="문의하기·내 문의"
      rightAction={
        !composing && selected == null ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="새 문의 작성"
            onPress={() => {
              reading.current?.abort();
              setComposing(true);
              setSubmitError("");
            }}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Ionicons name="add" size={28} color={SEMANTIC.textPrimary} accessible={false} />
          </Pressable>
        ) : null
      }
    >
      {composing ? (
        <>
          <OperationField
            label="문의 제목"
            value={title}
            onChangeText={setTitle}
            maxLength={100}
            editable={!saving}
          />
          <OperationField
            label="문의 내용"
            value={content}
            onChangeText={setContent}
            maxLength={5000}
            multiline
            editable={!saving}
          />
          <PrimaryButton
            title="문의 접수"
            loading={saving}
            disabled={!title.trim() || !content.trim()}
            onPress={submit}
          />
          <PrimaryButton title="작성 닫기" disabled={saving} onPress={() => setComposing(false)} />
        </>
      ) : (
        <>
          {selected != null ? (
            <PrimaryButton
              title="문의 목록"
              onPress={() => {
                setData(null);
                setSelected(null);
              }}
            />
          ) : null}
          {!data && !error ? <ActivityIndicator accessibilityLabel="문의 불러오는 중" /> : null}
          {data && selected != null ? (
            <View style={styles.card}>
              <Text style={styles.label}>{data.title}</Text>
              <Text style={styles.muted}>
                접수 번호 {data.id} · {INQUIRY_LABELS[data.status]}
              </Text>
              <Text style={styles.text}>{data.content}</Text>
              <Text style={styles.label}>답변</Text>
              <Text style={styles.text}>{data.answer || "아직 등록된 답변이 없습니다."}</Text>
            </View>
          ) : data ? (
            <>
              {!data.content.length ? (
                <Text style={styles.text}>접수한 문의가 없습니다.</Text>
              ) : null}
              {data.content.map(item => (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  testID={`inquiry-${item.id}`}
                  onPress={() => {
                    setData(null);
                    setSelected(item.id);
                  }}
                  style={styles.card}
                >
                  <Text style={styles.label}>{item.title}</Text>
                  <Text style={styles.muted}>{INQUIRY_LABELS[item.status]}</Text>
                </Pressable>
              ))}
              <OperationPagination
                page={page}
                hasNext={page + 1 < data.totalPages}
                onPage={setPage}
              />
            </>
          ) : null}
        </>
      )}
      {error ? (
        <>
          <Text accessibilityRole="alert">{error}</Text>
          {!composing ? <PrimaryButton title="다시 불러오기" onPress={load} /> : null}
        </>
      ) : null}
    </OperationsPage>
  );
}
