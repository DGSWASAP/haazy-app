import { Ionicons } from "@expo/vector-icons";
import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { PrimaryButton } from "../../../src/components/PrimaryButton";
import {
  OperationField,
  OperationsPage,
  operationStyles as styles,
} from "../../../src/components/mypage/OperationsUI";
import { SEMANTIC } from "../../../src/constants/theme/color";
import useAccountScope from "../../../src/hooks/useAccountScope";
import { useCurrentUser } from "../../../src/providers/CurrentUserProvider";
import {
  createNotice,
  deleteNotice,
  getNotice,
  listNotices,
  NOTICE_LENGTH_ERROR,
  updateNotice,
  validateNoticeDraft,
} from "../../../src/services/api/settings/noticesApi";

export default function Notices() {
  const { identityRevision, profile } = useCurrentUser();
  return <NoticeBoard key={identityRevision} canManage={profile?.grade === "ADMIN"} />;
}

function NoticeBoard({ canManage }) {
  const [selected, setSelected] = useState(null),
    [page, setPage] = useState(0);
  return (
    <NoticeContent
      key={`${page}:${selected}`}
      id={selected}
      page={page}
      onPage={setPage}
      onSelect={setSelected}
      canManage={canManage}
    />
  );
}

function NoticeContent({ id, page, onPage, onSelect, canManage }) {
  const capture = useAccountScope();
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  const [editing, setEditing] = useState(false),
    [confirmDelete, setConfirmDelete] = useState(false),
    [busy, setBusy] = useState(false);
  const reading = useRef(null),
    writing = useRef(false);
  const load = useCallback(() => {
    reading.current?.abort();
    const controller = new AbortController();
    reading.current = controller;
    setData(null);
    setError("");
    setConfirmDelete(false);
    (async () => {
      try {
        const scope = await capture();
        if (scope.signal.aborted || controller.signal.aborted) return;
        const value = id
          ? await getNotice(id, scope.token, controller.signal)
          : await listNotices({ page }, scope.token, controller.signal);
        if (!scope.signal.aborted && !controller.signal.aborted) setData(value);
      } catch (error) {
        if (!controller.signal.aborted) setError(error.message || "공지를 불러오지 못했습니다.");
      }
    })();
  }, [capture, id, page]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => reading.current?.abort();
    }, [load])
  );
  const remove = async () => {
    if (!canManage || !id || !confirmDelete || writing.current) return;
    writing.current = true;
    setBusy(true);
    setError("");
    let scope;
    try {
      scope = await capture();
      await deleteNotice(id, scope.token, scope.signal);
      if (!scope.signal.aborted) onSelect(null);
    } catch (error) {
      if (!scope?.signal.aborted)
        setError(
          error.message || "삭제 결과를 확인하지 못했습니다. 최신 공지를 다시 조회해주세요."
        );
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  if (editing && canManage)
    return (
      <OperationsPage title="공지사항">
        <NoticeEditor
          noticeId={id}
          initialNotice={id ? data : null}
          onClose={() => {
            setEditing(false);
            load();
          }}
          onSaved={value => {
            reading.current?.abort();
            setError("");
            setEditing(false);
            if (id) setData(value);
            else onSelect(value.id);
          }}
        />
      </OperationsPage>
    );
  return (
    <OperationsPage
      title="공지사항"
      rightAction={
        canManage && !id ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="공지 작성"
            onPress={() => setEditing(true)}
            style={noticeStyles.iconButton}
          >
            <Ionicons name="add" size={28} color={SEMANTIC.textPrimary} accessible={false} />
          </Pressable>
        ) : null
      }
    >
      {id ? (
        <PrimaryButton title="공지 목록" disabled={busy} onPress={() => onSelect(null)} />
      ) : null}
      {!data && !error ? <ActivityIndicator accessibilityLabel="공지 불러오는 중" /> : null}
      {data && id ? (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.label}>
            {data.title}
          </Text>
          <Text style={styles.muted}>작성 {new Date(data.createdAt).toLocaleString("ko-KR")}</Text>
          {data.updatedAt !== data.createdAt ? (
            <Text style={styles.muted}>
              수정 {new Date(data.updatedAt).toLocaleString("ko-KR")}
            </Text>
          ) : null}
          <Text style={styles.text}>{data.content}</Text>
          {canManage ? (
            <>
              <PrimaryButton
                title="공지 수정"
                disabled={busy || confirmDelete}
                onPress={() => setEditing(true)}
              />
              {confirmDelete ? (
                <>
                  <Text>이 공지를 영구 삭제할까요? 삭제한 공지는 복구할 수 없습니다.</Text>
                  <PrimaryButton title="공지 삭제 확인" loading={busy} onPress={remove} />
                  <PrimaryButton
                    title="삭제 취소"
                    disabled={busy}
                    onPress={() => setConfirmDelete(false)}
                  />
                </>
              ) : (
                <PrimaryButton title="공지 삭제" onPress={() => setConfirmDelete(true)} />
              )}
            </>
          ) : null}
        </View>
      ) : data ? (
        <>
          {!data.content.length ? <Text>등록된 공지가 없습니다.</Text> : null}
          {data.content.map(item => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              testID={`notice-${item.id}`}
              onPress={() => onSelect(item.id)}
              style={styles.card}
            >
              <Text style={styles.label}>{item.title}</Text>
              <Text style={styles.muted}>{new Date(item.createdAt).toLocaleString("ko-KR")}</Text>
            </Pressable>
          ))}
          <NoticePagination page={page} hasNext={data.hasNext} onPage={onPage} />
        </>
      ) : null}
      {error ? (
        <>
          <Text accessibilityRole="alert">{error}</Text>
          <PrimaryButton title="다시 불러오기" disabled={busy} onPress={load} />
        </>
      ) : null}
    </OperationsPage>
  );
}

function NoticePagination({ page, hasNext, onPage }) {
  return (
    <View style={noticeStyles.pagination}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="이전 페이지"
        disabled={page === 0}
        onPress={() => onPage(page - 1)}
        style={noticeStyles.iconButton}
      >
        <Ionicons
          name="chevron-back-outline"
          size={21}
          color={page === 0 ? SEMANTIC.secondaryMuted : SEMANTIC.textSecondary}
          accessible={false}
        />
      </Pressable>
      <Text style={noticeStyles.pageNumber}>페이지 {page + 1}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="다음 페이지"
        disabled={!hasNext}
        onPress={() => onPage(page + 1)}
        style={noticeStyles.iconButton}
      >
        <Ionicons
          name="chevron-forward-outline"
          size={21}
          color={hasNext ? SEMANTIC.textSecondary : SEMANTIC.secondaryMuted}
          accessible={false}
        />
      </Pressable>
    </View>
  );
}

const UNKNOWN_CREATION =
  "작성 결과를 확인하지 못했습니다. 중복 작성하지 않도록 공지 목록을 먼저 확인해주세요.";

function NoticeEditor({ noticeId, initialNotice, onClose, onSaved }) {
  const capture = useAccountScope();
  const [title, setTitle] = useState(initialNotice?.title || ""),
    [content, setContent] = useState(initialNotice?.content || "");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(false);
  const pending = useRef(false);
  const { body: draft, overLimit, ready } = validateNoticeDraft({ title, content });
  const save = async () => {
    if (pending.current || uncertain || !ready) return;
    pending.current = true;
    setBusy(true);
    setError("");
    let scope;
    try {
      scope = await capture();
      if (!noticeId) setUncertain(true);
      const value = noticeId
        ? await updateNotice(noticeId, draft, scope.token, scope.signal)
        : await createNotice(draft, scope.token, scope.signal);
      if (!scope.signal.aborted) onSaved(value);
      else if (!noticeId) setError(UNKNOWN_CREATION);
    } catch (error) {
      if (
        !noticeId &&
        scope &&
        (scope.signal.aborted || ![400, 401, 403, 404, 409, 422, 429].includes(error.status))
      ) {
        setUncertain(true);
        setError(UNKNOWN_CREATION);
      } else if (!scope?.signal.aborted) {
        setUncertain(false);
        setError(error.message || "공지를 저장하지 못했습니다.");
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return (
    <>
      <OperationField
        label="공지 제목"
        value={title}
        onChangeText={setTitle}
        editable={!busy && !uncertain}
      />
      <OperationField
        label="공지 본문"
        value={content}
        onChangeText={setContent}
        multiline
        editable={!busy && !uncertain}
      />
      {overLimit || error ? (
        <Text accessibilityRole="alert">{overLimit ? NOTICE_LENGTH_ERROR : error}</Text>
      ) : null}
      <PrimaryButton
        title="공지 저장"
        loading={busy}
        disabled={uncertain || !ready}
        onPress={save}
      />
      <PrimaryButton
        title={uncertain ? "공지 목록 확인" : "작성 취소"}
        disabled={busy}
        onPress={onClose}
      />
    </>
  );
}

const noticeStyles = StyleSheet.create({
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  pagination: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 },
  pageNumber: { fontSize: 16, color: SEMANTIC.textPrimary },
});
