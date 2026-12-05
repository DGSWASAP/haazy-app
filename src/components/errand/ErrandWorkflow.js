import { useCurrentUser } from "@/providers/CurrentUserProvider";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { getErrandStatusLabel } from "@constants/errands";
import {
  applyToErrand,
  getErrandWorkflow,
  listErrandApplications,
  listErrandActionOpinions,
  listMyErrandApplications,
  requestErrandCancellation,
  requestErrandCompletion,
  requestErrandReview,
  respondToErrandAction,
  selectErrandApplication,
  randomMatchErrand,
  submitErrandActionOpinion,
  withdrawErrandApplication,
} from "@services/api/errand/errandApi";
import { createRequestId } from "@services/requestId";
import { getAccessToken } from "@services/session";

const WORKFLOW_LABELS = {
  MATCHING: "모집 중이에요",
  IN_PROGRESS: "심부름이 진행 중이에요",
  COMPLETION_PENDING: "완료 확인을 기다리고 있어요",
  CANCELLATION_PENDING: "취소 합의를 기다리고 있어요",
  UNDER_REVIEW: "운영자가 검토하고 있어요",
  COMPLETED: "완료된 심부름이에요",
  CANCELLED: "취소된 심부름이에요",
};

async function loadWorkflowEntries(fetchPage, signal, stopAt) {
  const entries = new Map();
  let totalPages = 1;
  for (let page = 0; page < totalPages && !signal?.aborted; page += 1) {
    const result = await fetchPage(page);
    for (const entry of result.content) entries.set(entry.id, entry);
    if (stopAt && result.content.some(stopAt)) break;
    totalPages = result.totalPages;
  }
  return [...entries.values()];
}

/**
 * 같은 동작의 재시도에는 같은 requestId를 보내고, 성공한 뒤에만 새 ID를 만든다.
 * 동시에 하나의 요청만 보내도록 막는다.
 */
function useAction(onDone, onReviewRequired) {
  const keys = useRef({});
  const running = useRef(false);
  const alive = useRef(true);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = useCallback(
    async (name, task) => {
      if (running.current) return;
      running.current = true;
      setBusy(name);
      setError("");
      keys.current[name] ??= createRequestId();
      try {
        const result = await task(keys.current[name], await getAccessToken());
        delete keys.current[name];
        if (alive.current) await onDone?.(result);
      } catch (actionError) {
        if (!alive.current) return;
        if (
          onReviewRequired &&
          actionError?.status === 409 &&
          actionError.data?.code === "ERRAND_REVIEW_REQUIRED"
        ) {
          delete keys.current[name];
          await onReviewRequired();
        } else {
          setError(actionError?.message || "요청을 처리하지 못했어요.");
        }
      } finally {
        running.current = false;
        if (alive.current) setBusy(null);
      }
    },
    [onDone, onReviewRequired]
  );
  // 보낼 내용이 바뀌면 이전 요청과 다른 요청이므로 새 ID를 쓴다.
  const forget = useCallback(name => {
    delete keys.current[name];
  }, []);
  return { run, busy, error, forget };
}

/** 모집 중인 내 심부름의 신청자 목록과 수행자 선정. */
export function ErrandApplicants({ errandId, onChanged }) {
  const [state, setState] = useState({ loading: true, error: "", applicants: [] });
  const [confirmId, setConfirmId] = useState(null);
  const [confirmRandom, setConfirmRandom] = useState(false);
  const { run, busy, error } = useAction(onChanged);

  const load = useCallback(
    signal =>
      getAccessToken()
        .then(token =>
          loadWorkflowEntries(
            page => listErrandApplications(errandId, { page, size: 50 }, token, signal),
            signal
          )
        )
        .then(applicants => {
          if (!signal.aborted)
            setState({
              loading: false,
              error: "",
              applicants: applicants.filter(application => application.status === "APPLIED"),
            });
        })
        .catch(loadError => {
          if (!signal.aborted)
            setState({
              loading: false,
              error: loadError?.message || "신청자를 불러오지 못했어요.",
              applicants: [],
            });
        }),
    [errandId]
  );
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>신청자</Text>
      {state.loading ? (
        <ActivityIndicator color="#6395F8" accessibilityLabel="신청자 불러오는 중" />
      ) : state.error ? (
        <View style={styles.row}>
          <Text style={styles.muted}>{state.error}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="신청자 다시 불러오기"
            onPress={() => {
              setState(previous => ({ ...previous, loading: true, error: "" }));
              load(new AbortController().signal);
            }}
          >
            <Text style={styles.link}>다시 시도</Text>
          </Pressable>
        </View>
      ) : state.applicants.length === 0 ? (
        <Text style={styles.muted}>아직 신청한 사람이 없어요.</Text>
      ) : (
        state.applicants.map(applicant => (
          <View key={applicant.id} style={styles.applicant}>
            <View style={styles.applicantInfo}>
              <Text style={styles.applicantName}>{applicant.nickname || "신청자"}</Text>
              {applicant.message ? <Text style={styles.muted}>{applicant.message}</Text> : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                confirmId === applicant.id
                  ? `${applicant.nickname || "신청자"} 선정 확인`
                  : `${applicant.nickname || "신청자"} 선정`
              }
              disabled={Boolean(busy)}
              onPress={() =>
                confirmId === applicant.id
                  ? run("select", (_, token) =>
                      selectErrandApplication(errandId, applicant.id, token)
                    )
                  : setConfirmId(applicant.id)
              }
              style={[styles.smallButton, confirmId === applicant.id && styles.smallButtonStrong]}
            >
              <Text style={styles.smallButtonText}>
                {busy === "select" && confirmId === applicant.id
                  ? "선정 중…"
                  : confirmId === applicant.id
                    ? "이 사람으로 확정"
                    : "선정"}
              </Text>
            </Pressable>
          </View>
        ))
      )}
      {!state.loading && !state.error && state.applicants.length > 0 ? (
        <>
          {confirmRandom ? (
            <Text style={styles.muted}>
              신청자 중 한 명을 무작위로 선정합니다. 선정하면 다른 신청은 거절됩니다.
            </Text>
          ) : null}
          <MainButton
            label={
              busy === "random" ? "선정 중…" : confirmRandom ? "무작위 선정 확인" : "무작위로 선정"
            }
            disabled={Boolean(busy)}
            onPress={() => {
              if (confirmRandom) run("random", (_, token) => randomMatchErrand(errandId, token));
              else {
                setConfirmId(null);
                setConfirmRandom(true);
              }
            }}
          />
          {confirmRandom ? (
            <MainButton
              label="무작위 선정 취소"
              secondary
              disabled={Boolean(busy)}
              onPress={() => setConfirmRandom(false)}
            />
          ) : null}
        </>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** 상세 화면 하단 동작: 신청·철회(모집 중) 또는 진행 단계별 요청·응답(당사자). */
export function ErrandActions({ item, role, onChanged }) {
  if (item.status === "MATCHING" && !role)
    return <ApplyAction errandId={item.id} onChanged={onChanged} />;
  if (role) return <WorkflowActions errandId={item.id} onChanged={onChanged} />;
  return <MainButton label={getErrandStatusLabel(item.status)} disabled />;
}

function ApplyAction({ errandId, onChanged }) {
  const [application, setApplication] = useState(undefined);
  const after = useCallback(
    async result => {
      setApplication(result?.status === "APPLIED" ? result : null);
      await onChanged?.();
    },
    [onChanged]
  );
  const { run, busy, error } = useAction(after);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const { signal } = controller;
        const token = await getAccessToken();
        const isActiveApplication = entry =>
          entry.errandId === String(errandId) && entry.status === "APPLIED";
        const entries = await loadWorkflowEntries(
          page => listMyErrandApplications({ page, size: 100 }, token, signal),
          signal,
          isActiveApplication
        );
        if (!signal.aborted) setApplication(entries.find(isActiveApplication) ?? null);
      } catch {
        // 내 신청 여부를 몰라도 신청은 서버가 기존 신청을 돌려주므로 그대로 허용한다.
        if (!controller.signal.aborted) setApplication(null);
      }
    })();
    return () => controller.abort();
  }, [errandId]);

  if (application === undefined) return <MainButton label="확인 중…" disabled />;
  return (
    <>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {application ? (
        <MainButton
          label={busy ? "신청 취소 중…" : "신청 취소"}
          accessibilityLabel="심부름 신청 취소"
          disabled={Boolean(busy)}
          secondary
          onPress={() =>
            run("withdraw", (_, token) =>
              withdrawErrandApplication(errandId, application.id, token)
            )
          }
        />
      ) : (
        <MainButton
          label={busy ? "신청 중…" : "내가 도와주기"}
          accessibilityLabel="심부름 도움 신청"
          disabled={Boolean(busy)}
          onPress={() =>
            run("apply", (requestId, token) => applyToErrand(errandId, { requestId }, token))
          }
        />
      )}
    </>
  );
}

function WorkflowActions({ errandId, onChanged }) {
  const { profile } = useCurrentUser();
  const [reviewDraft, setReviewDraft] = useState("");
  const [workflow, setWorkflow] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [input, setInput] = useState(null); // { kind: "cancel" | "disagree" | "review", text }
  const load = useCallback(
    signal =>
      getAccessToken()
        .then(token => getErrandWorkflow(errandId, token, signal))
        .then(result => {
          if (!signal?.aborted) setWorkflow(result);
        })
        .catch(error => {
          if (!signal?.aborted) setLoadError(error?.message || "진행 상태를 불러오지 못했어요.");
        }),
    [errandId]
  );
  const after = useCallback(
    async result => {
      setInput(null);
      if (result?.reviewWorkflow) {
        setWorkflow(result.reviewWorkflow);
        setReviewDraft(result.unrecordedReason);
        // 상세 재조회가 컴포넌트를 다시 마운트해도 미제출 초안을 잃지 않도록 유지한다.
        if (result.unrecordedReason) return;
      }
      if (result?.workflowStatus) setWorkflow(result);
      await onChanged?.();
    },
    [onChanged]
  );
  const { run, busy, error, forget } = useAction(after, onChanged);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loadError)
    return (
      <>
        <Text accessibilityRole="alert" style={styles.error}>
          {loadError}
        </Text>
        <MainButton
          label="다시 시도"
          accessibilityLabel="진행 상태 다시 불러오기"
          onPress={() => {
            setLoadError("");
            load();
          }}
        />
      </>
    );
  if (!workflow) return <MainButton label="확인 중…" disabled />;

  const { permissions, currentAction } = workflow;
  const pendingAction =
    permissions.canRespond && currentAction?.status === "PENDING" ? currentAction : null;
  const reviewAction =
    ["COMPLETION_PENDING", "CANCELLATION_PENDING"].includes(workflow.workflowStatus) &&
    currentAction?.status === "PENDING"
      ? currentAction
      : null;
  const submitText = input?.text?.trim();
  const inputLabels = {
    cancel: {
      field: "취소 사유",
      placeholder: "취소하려는 이유를 적어주세요",
      submit: "취소 요청 보내기",
    },
    disagree: {
      field: "이견 사유",
      placeholder: "동의하지 않는 이유를 적어주세요",
      submit: "이견 보내기",
    },
    review: {
      field: "검토 요청 사유",
      placeholder: "운영자 검토가 필요한 이유를 적어주세요",
      submit: "운영자 검토 요청 보내기",
    },
  };

  return (
    <>
      <Text style={styles.status}>{WORKFLOW_LABELS[workflow.workflowStatus]}</Text>
      {workflow.workflowStatus === "UNDER_REVIEW" && currentAction?.id ? (
        <ReviewOpinions
          key={currentAction.id}
          errandId={errandId}
          actionId={currentAction.id}
          canSubmit={permissions.canSubmitOpinion}
          initialDraft={reviewDraft}
        />
      ) : null}
      {pendingAction ? (
        <Text style={styles.muted}>
          {pendingAction.kind === "COMPLETION"
            ? "상대가 완료를 요청했어요."
            : "상대가 취소를 요청했어요."}
          {pendingAction.reason ? ` 사유: ${pendingAction.reason}` : ""}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      {input ? (
        <>
          {input.kind === "cancel" && workflow.workflowStatus === "MATCHING" ? (
            <Text style={styles.muted}>보내면 심부름이 취소되고 보관된 포인트가 반환돼요.</Text>
          ) : null}
          <TextInput
            accessibilityLabel={inputLabels[input.kind].field}
            placeholder={inputLabels[input.kind].placeholder}
            value={input.text}
            maxLength={1000}
            multiline
            onChangeText={text => {
              forget(input.kind === "disagree" ? "respond" : input.kind);
              setInput(previous => ({ ...previous, text }));
            }}
            style={styles.input}
          />
          <View style={styles.actions}>
            <MainButton
              label="닫기"
              secondary
              disabled={Boolean(busy)}
              onPress={() => setInput(null)}
              flex
            />
            <MainButton
              label={busy ? "보내는 중…" : "보내기"}
              accessibilityLabel={inputLabels[input.kind].submit}
              disabled={Boolean(busy) || !submitText}
              flex
              onPress={() =>
                input.kind === "cancel"
                  ? run("cancel", (requestId, token) =>
                      requestErrandCancellation(errandId, { requestId, reason: submitText }, token)
                    )
                  : input.kind === "review"
                    ? run("review", async (_, token) => {
                        const result = await requestErrandReview(
                          errandId,
                          reviewAction.id,
                          { reason: submitText },
                          token
                        );
                        const recorded =
                          profile?.id != null &&
                          String(result.currentAction.reviewRequestedBy) === String(profile.id) &&
                          result.currentAction.reviewReason === submitText;
                        return {
                          reviewWorkflow: result,
                          unrecordedReason: recorded ? "" : input.text,
                        };
                      })
                    : run("respond", (_, token) =>
                        respondToErrandAction(
                          errandId,
                          pendingAction.id,
                          { decision: "DISAGREE", reason: submitText },
                          token
                        )
                      )
              }
            />
          </View>
        </>
      ) : (
        <View style={styles.actions}>
          {pendingAction ? (
            <>
              <MainButton
                label="이견 있어요"
                secondary
                flex
                disabled={Boolean(busy)}
                onPress={() => setInput({ kind: "disagree", text: "" })}
              />
              <MainButton
                label={
                  busy
                    ? "처리 중…"
                    : pendingAction.kind === "COMPLETION"
                      ? "완료 확인"
                      : "취소 동의"
                }
                accessibilityLabel={pendingAction.kind === "COMPLETION" ? "완료 확인" : "취소 동의"}
                flex
                disabled={Boolean(busy)}
                onPress={() =>
                  run("respond", (_, token) =>
                    respondToErrandAction(errandId, pendingAction.id, { decision: "AGREE" }, token)
                  )
                }
              />
            </>
          ) : null}
          {reviewAction ? (
            <MainButton
              label="운영자 검토 요청"
              secondary
              flex
              disabled={Boolean(busy)}
              onPress={() => setInput({ kind: "review", text: "" })}
            />
          ) : null}
          {permissions.canRequestCancellation ? (
            <MainButton
              label="취소 요청"
              secondary
              flex
              disabled={Boolean(busy)}
              onPress={() => setInput({ kind: "cancel", text: "" })}
            />
          ) : null}
          {permissions.canRequestCompletion ? (
            <MainButton
              label={busy === "complete" ? "요청 중…" : "완료 요청"}
              accessibilityLabel="완료 요청"
              flex
              disabled={Boolean(busy)}
              onPress={() =>
                run("complete", (requestId, token) =>
                  requestErrandCompletion(errandId, { requestId }, token)
                )
              }
            />
          ) : null}
        </View>
      )}
    </>
  );
}

/** 운영자 검토 중 당사자 의견. 의견은 정산을 바꾸지 않고 운영자 판단 자료로만 쓰인다. */
function ReviewOpinions({ errandId, actionId, canSubmit, initialDraft = "" }) {
  const [opinions, setOpinions] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState(initialDraft);
  const [unsubmittedReason, setUnsubmittedReason] = useState(Boolean(initialDraft));
  const load = useCallback(
    signal =>
      getAccessToken()
        .then(token =>
          loadWorkflowEntries(
            page => listErrandActionOpinions(errandId, actionId, { page, size: 50 }, token, signal),
            signal
          )
        )
        .then(entries => {
          if (!signal?.aborted) setOpinions(entries);
        })
        .catch(error => {
          if (!signal?.aborted) setLoadError(error?.message || "의견을 불러오지 못했어요.");
        }),
    [errandId, actionId]
  );
  const after = useCallback(async () => {
    setDraft("");
    setUnsubmittedReason(false);
    setLoadError("");
    await load();
  }, [load]);
  const { run, busy, error, forget } = useAction(after);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const content = draft.trim();
  return (
    <View style={styles.opinions}>
      <Text style={styles.muted}>검토가 끝날 때까지 포인트는 보관돼요.</Text>
      {unsubmittedReason ? (
        <Text accessibilityRole="alert" style={styles.muted}>
          이미 검토 중인 사건입니다. 작성한 사유는 아직 전달되지 않았습니다. 아래 초안을 검토
          의견으로 보내주세요.
        </Text>
      ) : null}
      {loadError ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {loadError}
        </Text>
      ) : opinions === null ? (
        <ActivityIndicator color="#6395F8" accessibilityLabel="의견 불러오는 중" />
      ) : (
        opinions.map(opinion => (
          <Text key={opinion.id} style={styles.opinion}>
            {opinion.content}
          </Text>
        ))
      )}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {canSubmit || draft ? (
        <>
          <TextInput
            accessibilityLabel="검토 의견"
            editable={canSubmit && !busy}
            placeholder="운영자에게 전할 의견을 적어주세요"
            value={draft}
            maxLength={2000}
            multiline
            onChangeText={text => {
              forget("opinion");
              setDraft(text);
            }}
            style={styles.input}
          />
          <MainButton
            label={busy ? "보내는 중…" : "의견 보내기"}
            accessibilityLabel="검토 의견 보내기"
            disabled={Boolean(busy) || !canSubmit || !content}
            onPress={() =>
              run("opinion", (requestId, token) =>
                submitErrandActionOpinion(errandId, actionId, { requestId, content }, token)
              )
            }
          />
        </>
      ) : null}
    </View>
  );
}

function MainButton({ label, accessibilityLabel, onPress, disabled, secondary, flex }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        flex && styles.flex,
        secondary && styles.buttonSecondary,
        disabled && styles.buttonDisabled,
        pressed && styles.buttonPressed,
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 28, gap: 10 },
  opinions: { gap: 8, marginBottom: 8 },
  opinion: {
    color: "#42464C",
    fontSize: 13,
    lineHeight: 19,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
  },
  sectionTitle: { color: "#25272A", fontSize: 14, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  muted: { color: "#858B94", fontSize: 13, lineHeight: 19 },
  link: { color: "#4D79C8", fontWeight: "700" },
  error: { color: "#B43C3C", fontSize: 13, marginBottom: 6, textAlign: "center" },
  status: {
    color: "#42464C",
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 6,
  },
  applicant: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
  },
  applicantInfo: { flex: 1, gap: 3 },
  applicantName: { color: "#202124", fontSize: 14, fontWeight: "700" },
  smallButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: "#6B9BFA",
  },
  smallButtonStrong: { backgroundColor: "#3F6FD8" },
  smallButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  actions: { flexDirection: "row", gap: 12, marginTop: 8 },
  flex: { flex: 1 },
  input: {
    minHeight: 80,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    padding: 14,
    fontSize: 14,
    textAlignVertical: "top",
  },
  button: {
    minHeight: 58,
    borderRadius: 32,
    backgroundColor: "#6B9BFA",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  buttonSecondary: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#6B9BFA" },
  buttonDisabled: { backgroundColor: "#AEBED9", borderColor: "#AEBED9" },
  buttonPressed: { opacity: 0.86 },
  buttonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
  buttonTextSecondary: { color: "#4D79C8" },
});
