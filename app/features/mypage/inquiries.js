import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { PrimaryButton } from "../../../src/components/PrimaryButton";
import {
  OperationField,
  OperationsPage,
  operationStyles as styles,
} from "../../../src/components/mypage/OperationsUI";
import useAccountScope from "../../../src/hooks/useAccountScope";
import { useCurrentUser } from "../../../src/providers/CurrentUserProvider";
import {
  createInquiry,
  getMyInquiry,
  INQUIRY_LABELS,
  listMyInquiries,
} from "../../../src/services/api/settings/memberApi";
import { createRequestId } from "../../../src/services/requestId";

export default function Inquiries() {
  const { identityRevision } = useCurrentUser();
  return <InquiryContent key={identityRevision} />;
}

function InquiryContent() {
  const capture = useAccountScope();
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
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
    setError("");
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
          setError(error.message || "문의 내역을 불러오지 못했습니다.");
      }
    })();
  }, [capture, selected, page]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => reading.current?.abort();
    }, [load])
  );

  const submit = async () => {
    if (pending.current || !title.trim() || !content.trim()) return;
    pending.current = true;
    setSaving(true);
    setError("");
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
        setError(
          error.status === 429
            ? "문의가 많습니다. 잠시 후 같은 내용으로 다시 시도해주세요."
            : error.message || "문의 접수에 실패했습니다."
        );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <OperationsPage title="문의하기·내 문의">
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
          <PrimaryButton
            title="작성 닫기"
            disabled={saving}
            onPress={() => {
              setComposing(false);
              setError("");
            }}
          />
        </>
      ) : (
        <>
          {selected == null ? (
            <PrimaryButton
              title="새 문의 작성"
              onPress={() => {
                setComposing(true);
                setError("");
              }}
            />
          ) : (
            <PrimaryButton
              title="문의 목록"
              onPress={() => {
                setData(null);
                setSelected(null);
              }}
            />
          )}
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
              {!data.content.length ? <Text>접수한 문의가 없습니다.</Text> : null}
              {data.content.map(item => (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={`문의 ${item.id} 상세`}
                  onPress={() => {
                    setData(null);
                    setSelected(item.id);
                  }}
                  style={styles.card}
                >
                  <Text style={styles.label}>{item.title}</Text>
                  <Text>{INQUIRY_LABELS[item.status]}</Text>
                </Pressable>
              ))}
              <View style={styles.row}>
                <PrimaryButton
                  title="이전 페이지"
                  disabled={page === 0}
                  onPress={() => setPage(page - 1)}
                />
                <Text>{page + 1} 페이지</Text>
                <PrimaryButton
                  title="다음 페이지"
                  disabled={page + 1 >= data.totalPages}
                  onPress={() => setPage(page + 1)}
                />
              </View>
            </>
          ) : null}
        </>
      )}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
      {!composing ? <PrimaryButton title="새로고침" onPress={load} /> : null}
    </OperationsPage>
  );
}
