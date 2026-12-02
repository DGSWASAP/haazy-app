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
import { listErrandReviews, resolveErrandReview } from "../../../src/services/api/admin/reviewsApi";
import {
  getErrandWorkflow,
  listErrandActionOpinions,
} from "../../../src/services/api/errand/errandApi";

export default function AdminReviews() {
  const { status, profile, identityRevision } = useCurrentUser();
  if (status !== "authenticated" || profile?.grade !== "ADMIN")
    return <Text accessibilityRole="alert">관리자 권한이 필요합니다.</Text>;
  return <ReviewQueue key={identityRevision} />;
}

function ReviewQueue() {
  const capture = useAccountScope();
  const [page, setPage] = useState(0),
    [selected, setSelected] = useState(null);
  const [data, setData] = useState(null),
    [error, setError] = useState("");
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
        const value = await listErrandReviews({ page }, token, controller.signal);
        if (!signal.aborted && !controller.signal.aborted) setData(value);
      } catch (error) {
        if (!controller.signal.aborted)
          setError(error.message || "검토 목록을 불러오지 못했습니다.");
      }
    })();
  }, [capture, page]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => reading.current?.abort();
    }, [load])
  );
  return (
    <OperationsPage title="심부름 정산 검토">
      {selected ? (
        <>
          <PrimaryButton
            title="검토 목록"
            onPress={() => {
              setSelected(null);
              load();
            }}
          />
          <ReviewCase key={selected.actionId} item={selected} />
        </>
      ) : (
        <>
          {!data && !error ? (
            <ActivityIndicator accessibilityLabel="검토 목록 불러오는 중" />
          ) : null}
          {data?.content.map(item => (
            <Pressable
              key={item.actionId}
              accessibilityRole="button"
              accessibilityLabel={`검토 사건 ${item.actionId}`}
              onPress={() => setSelected(item)}
              style={styles.card}
            >
              <Text style={styles.label}>{item.title}</Text>
              <Text>
                {item.kind === "COMPLETION" ? "완료 요청" : "취소 요청"} ·{" "}
                {item.cause === "TIMEOUT" ? "48시간 미응답" : "당사자 이견"}
              </Text>
            </Pressable>
          ))}
          {data && !data.content.length ? <Text>검토 대기 중인 사건이 없습니다.</Text> : null}
          {data ? (
            <View style={styles.row}>
              <PrimaryButton
                title="이전 페이지"
                disabled={page === 0}
                onPress={() => setPage(page - 1)}
              />
              <Text>{page + 1} 페이지</Text>
              <PrimaryButton
                title="다음 페이지"
                disabled={!data.hasNext}
                onPress={() => setPage(page + 1)}
              />
            </View>
          ) : null}
          {error ? <Text accessibilityRole="alert">{error}</Text> : null}
          <PrimaryButton title="검토 목록 새로고침" onPress={load} />
        </>
      )}
    </OperationsPage>
  );
}

function ReviewCase({ item }) {
  const capture = useAccountScope();
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  const [opinionPage, setOpinionPage] = useState(0),
    [opinions, setOpinions] = useState(null);
  const [decision, setDecision] = useState(null),
    [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(false);
  const reading = useRef(null),
    writing = useRef(false);
  const load = useCallback(() => {
    reading.current?.abort();
    const controller = new AbortController();
    reading.current = controller;
    setData(null);
    setOpinions(null);
    setError("");
    setConfirm(false);
    (async () => {
      try {
        const { token, signal } = await capture();
        if (signal.aborted || controller.signal.aborted) return;
        const [workflow, comments] = await Promise.all([
          getErrandWorkflow(item.errandId, token, controller.signal),
          listErrandActionOpinions(
            item.errandId,
            item.actionId,
            { page: opinionPage, size: 50 },
            token,
            controller.signal
          ),
        ]);
        if (!signal.aborted && !controller.signal.aborted) {
          setData(workflow);
          setOpinions(comments);
          setUncertain(false);
        }
      } catch (error) {
        if (!controller.signal.aborted)
          setError(error.message || "사건 내용을 불러오지 못했습니다.");
      }
    })();
  }, [capture, item.errandId, item.actionId, opinionPage]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => reading.current?.abort();
    }, [load])
  );
  const canResolve =
    data?.workflowStatus === "UNDER_REVIEW" &&
    data.permissions.canResolveReview &&
    String(data.currentAction?.id) === item.actionId &&
    Number.isSafeInteger(data.rewardPoints) &&
    data.rewardPoints >= 0 &&
    data.fundingStatus === "RESERVED";
  const submit = async () => {
    if (writing.current || !confirm || !canResolve || uncertain || !decision || !reason.trim())
      return;
    writing.current = true;
    setBusy(true);
    setError("");
    let scope;
    try {
      scope = await capture();
      const value = await resolveErrandReview(
        item.actionId,
        { decision, reason },
        scope.token,
        scope.signal
      );
      if (!scope.signal.aborted) {
        setData(value);
        setConfirm(false);
      }
    } catch (error) {
      if (!scope?.signal.aborted) {
        setUncertain(true);
        setConfirm(false);
        setError(
          error.status === 409
            ? "다른 판정 또는 상태 변경이 있습니다. 최신 내용을 다시 조회해주세요."
            : "판정 결과를 확인하지 못했습니다. 재시도 전에 최신 내용을 조회해주세요."
        );
      }
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  const decisionText =
    decision === "COMPLETE"
      ? "완료 확정 및 수행자에게 보관 포인트 전액 지급"
      : "취소 확정 및 요청자에게 보관 포인트 전액 반환";
  return (
    <>
      <Text style={styles.label}>{item.title}</Text>
      {!data && !error ? <ActivityIndicator accessibilityLabel="검토 사건 불러오는 중" /> : null}
      {data ? (
        <View style={styles.card}>
          <Text>
            현재 상태:{" "}
            {data.workflowStatus === "COMPLETED"
              ? "완료 확정"
              : data.workflowStatus === "CANCELLED"
                ? "취소 확정"
                : data.workflowStatus === "UNDER_REVIEW"
                  ? "검토 중"
                  : "검토 단계가 아닙니다"}
          </Text>
          <Text>
            요청자 #{data.requesterId ?? "미제공"} · 수행자 #{data.performerId ?? "미제공"}
          </Text>
          <Text>
            보상 포인트:{" "}
            {Number.isSafeInteger(data.rewardPoints)
              ? `${data.rewardPoints.toLocaleString()} P`
              : "확인 불가"}
          </Text>
          <Text>요청 사유: {data.currentAction?.reason || "미입력"}</Text>
          {data.currentAction?.reviewReason ? (
            <Text>검토 요청 사유: {data.currentAction.reviewReason}</Text>
          ) : null}
          {data.currentAction?.resolutionReason ? (
            <Text>최종 판정 사유: {data.currentAction.resolutionReason}</Text>
          ) : null}
        </View>
      ) : null}
      {opinions ? (
        <View style={styles.card}>
          <Text style={styles.label}>당사자 의견</Text>
          {opinions.content.length ? (
            opinions.content.map(comment => (
              <View key={comment.id}>
                <Text style={styles.muted}>작성자 #{comment.authorId ?? "미제공"}</Text>
                <Text style={styles.text}>{comment.content}</Text>
              </View>
            ))
          ) : (
            <Text>등록된 의견이 없습니다.</Text>
          )}
          <View style={styles.row}>
            <PrimaryButton
              title="이전 의견"
              disabled={busy || opinionPage === 0}
              onPress={() => setOpinionPage(opinionPage - 1)}
            />
            <Text>{opinionPage + 1} 페이지</Text>
            <PrimaryButton
              title="다음 의견"
              disabled={busy || opinionPage + 1 >= opinions.totalPages}
              onPress={() => setOpinionPage(opinionPage + 1)}
            />
          </View>
        </View>
      ) : null}
      {canResolve && !uncertain ? (
        confirm ? (
          <View style={styles.card}>
            <Text style={styles.label}>{decisionText}</Text>
            <Text>
              {data.rewardPoints.toLocaleString()} P · {reason.trim()}
            </Text>
            <Text>확정하면 해당 정산이 처리됩니다. 증빙과 당사자 의견을 확인했나요?</Text>
            <PrimaryButton title="최종 판정 확정" loading={busy} onPress={submit} />
            <PrimaryButton title="판정 수정" disabled={busy} onPress={() => setConfirm(false)} />
          </View>
        ) : (
          <>
            <PrimaryButton
              title="완료 및 포인트 지급 선택"
              onPress={() => setDecision("COMPLETE")}
            />
            <PrimaryButton title="취소 및 포인트 반환 선택" onPress={() => setDecision("CANCEL")} />
            {decision ? <Text>선택: {decisionText}</Text> : null}
            <OperationField
              label="최종 판정 사유"
              value={reason}
              onChangeText={setReason}
              maxLength={2000}
              multiline
            />
            <PrimaryButton
              title="판정 내용 확인"
              disabled={!decision || !reason.trim()}
              onPress={() => setConfirm(true)}
            />
          </>
        )
      ) : null}
      {data && !canResolve && data.workflowStatus === "UNDER_REVIEW" ? (
        <Text>현재 사건의 판정 권한 또는 보관 포인트를 확인할 수 없습니다.</Text>
      ) : null}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
      <PrimaryButton title="최신 사건 내용 조회" disabled={busy} onPress={load} />
    </>
  );
}
