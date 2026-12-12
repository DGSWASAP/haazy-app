import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { OperationField, OperationsPage, operationStyles as styles } from "../mypage/OperationsUI";
import OperationPagination from "../mypage/OperationPagination";
import { PrimaryButton } from "../PrimaryButton";
import CommunityPhoto from "./CommunityPhoto";
import { createRequestId } from "../../services/requestId";
import useAccountScope from "../../hooks/useAccountScope";
import { ROUTES } from "../../routes/routes";
import {
  hidePost,
  inspectModeratedPost,
  listModeration,
  listMyModeration,
  restorePost,
} from "../../services/api/community/moderationApi";

export function AuthorModeration() {
  return (
    <OperationsPage title="내 게시글 조치 내역">
      <ModerationHistory />
    </OperationsPage>
  );
}

export function ModerationHistory({ admin = false, postId, onOpen }) {
  const router = useRouter();
  const capture = useAccountScope();
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rule, setRule] = useState("");
  const [reason, setReason] = useState("");
  const [selectedAction, setSelectedAction] = useState(null);
  const write = useRef(false);
  const hideAttempt = useRef(null);
  const reads = useRef(null);
  const load = useCallback(async () => {
    reads.current?.abort();
    const controller = new AbortController();
    reads.current = controller;
    setData(null);
    setSelectedAction(null);
    setReason("");
    setRule("");
    setError("");
    try {
      const scope = await capture();
      const options = { page, postId };
      const read = admin ? listModeration : listMyModeration;
      let post = null;
      if (admin && postId) {
        try {
          post = await inspectModeratedPost(postId, scope.token, controller.signal);
        } catch (error) {
          if (error.status !== 404) throw error;
        }
      }
      const history = await read(options, scope.token, controller.signal);
      if (!scope.signal.aborted && !controller.signal.aborted) setData({ history, post });
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message || "조치 내역을 불러오지 못했습니다.");
    }
  }, [admin, capture, page, postId]);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => reads.current?.abort();
    }, [load])
  );

  async function save() {
    if (write.current || !reason.trim() || (!selectedAction && !rule.trim())) return;
    write.current = true;
    setBusy(true);
    setError("");
    let scope;
    try {
      scope = await capture();
      if (selectedAction) {
        await restorePost(postId, selectedAction, reason.trim(), scope.token, scope.signal);
      } else {
        const draft = { rule: rule.trim(), reason: reason.trim() };
        if (
          hideAttempt.current?.rule !== draft.rule ||
          hideAttempt.current?.reason !== draft.reason
        )
          hideAttempt.current = { ...draft, requestId: createRequestId() };
        await hidePost(postId, hideAttempt.current, scope.token, scope.signal);
        hideAttempt.current = null;
      }
      if (!scope.signal.aborted) await load();
    } catch (error) {
      if (!scope?.signal.aborted) setError(error.message || "조치 결과를 확인하지 못했습니다.");
    } finally {
      write.current = false;
      setBusy(false);
    }
  }

  if (!data) {
    return error ? (
      <View style={styles.card}>
        <Text accessibilityRole="alert">{error}</Text>
        <PrimaryButton title="다시 불러오기" onPress={load} />
      </View>
    ) : (
      <ActivityIndicator accessibilityLabel="게시글 조치 내역 불러오는 중" />
    );
  }

  const { history, post } = data;
  const restoring = selectedAction != null;
  const hiding = admin && postId && post && !post.hidden;
  return (
    <>
      {admin && postId && (
        <View style={styles.card}>
          <Text style={styles.label}>{post?.title ?? "작성자가 삭제한 게시글"}</Text>
          {post && (
            <>
              <Text style={styles.muted}>{post.hidden ? "숨김 상태" : "공개 상태"}</Text>
              <Text selectable style={styles.text}>
                {post.content}
              </Text>
              {post.photoIds.map((photoId, index) => (
                <CommunityPhoto
                  key={photoId}
                  postId={postId}
                  path={photoId}
                  moderationPhotoId={photoId}
                  label={`검토용 사진 ${index + 1}`}
                  style={{ width: "100%", height: 200 }}
                  retry
                />
              ))}
            </>
          )}
        </View>
      )}
      {!history.content.length && <Text style={styles.text}>게시글 조치 내역이 없습니다.</Text>}
      {history.content.map(entry => {
        const notice = admin ? entry.notice : entry;
        return (
          <View key={notice.id} style={styles.card}>
            <Text style={styles.label}>
              게시글 #{notice.postId} · {notice.restoredAt ? "복구됨" : "숨김 조치"}
            </Text>
            <Text style={styles.text}>적용 기준 {notice.rule}</Text>
            <Text selectable style={styles.text}>
              {notice.reason}
            </Text>
            <Text style={styles.muted}>
              조치 시각 {new Date(notice.createdAt).toLocaleString("ko-KR")}
            </Text>
            {admin && <Text style={styles.muted}>조치자 #{entry.hiddenBy}</Text>}
            {notice.restoredAt && (
              <>
                <Text style={styles.muted}>
                  복구 시각 {new Date(notice.restoredAt).toLocaleString("ko-KR")}
                  {admin ? ` · 복구자 #${entry.restoredBy}` : ""}
                </Text>
                <Text selectable style={styles.text}>
                  {notice.restoreReason}
                </Text>
              </>
            )}
            {admin && !postId && (
              <PrimaryButton title="게시글 검토" onPress={() => onOpen(notice.postId)} />
            )}
            {admin && postId && entry.canRestore && !restoring && (
              <PrimaryButton
                title="복구 검토"
                disabled={busy}
                onPress={() => setSelectedAction(notice.id)}
              />
            )}
          </View>
        );
      })}
      {(hiding || restoring) && (
        <>
          {hiding && (
            <OperationField
              label="적용한 약관 기준"
              value={rule}
              maxLength={100}
              onChangeText={setRule}
              editable={!busy}
            />
          )}
          <OperationField
            label={restoring ? "복구 사유" : "작성자에게 보일 숨김 사유"}
            value={reason}
            maxLength={1000}
            onChangeText={setReason}
            editable={!busy}
            multiline
          />
          <PrimaryButton
            title={restoring ? "게시글 복구 확인" : "게시글 숨김 확인"}
            disabled={busy || !reason.trim() || (hiding && !rule.trim())}
            onPress={save}
          />
          {restoring && (
            <PrimaryButton
              title="복구 취소"
              disabled={busy}
              onPress={() => {
                setSelectedAction(null);
                setReason("");
              }}
            />
          )}
        </>
      )}
      {error && (
        <View style={styles.card}>
          <Text accessibilityRole="alert">{error}</Text>
          <PrimaryButton title="최신 조치 확인" disabled={busy} onPress={load} />
        </View>
      )}
      <OperationPagination page={page} hasNext={history.hasNext} onPage={setPage} disabled={busy} />
      {!admin && (
        <PrimaryButton title="조치에 대해 문의하기" onPress={() => router.push(ROUTES.INQUIRIES)} />
      )}
    </>
  );
}
