import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { PrimaryButton } from "../../../src/components/PrimaryButton";
import {
  OperationsPage,
  operationStyles as styles,
} from "../../../src/components/mypage/OperationsUI";
import useAccountScope from "../../../src/hooks/useAccountScope";
import { useIdentityRevision } from "../../../src/providers/CurrentUserProvider";
import { ROUTES } from "../../../src/routes/routes";
import {
  confirmWithdrawal,
  previewWithdrawal,
  WITHDRAWAL_BLOCKERS,
} from "../../../src/services/api/settings/withdrawalApi";
import { clearSessionForIdentity } from "../../../src/services/session";

export default function Withdrawal() {
  const identityRevision = useIdentityRevision();
  return <WithdrawalContent key={identityRevision} identityRevision={identityRevision} />;
}

function WithdrawalContent({ identityRevision }) {
  const router = useRouter(),
    capture = useAccountScope();
  const [preview, setPreview] = useState(null),
    [error, setError] = useState("");
  const [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [confirmed, setConfirmed] = useState(false);
  const reading = useRef(null),
    writing = useRef(false);
  const load = useCallback(() => {
    reading.current?.abort();
    const controller = new AbortController();
    reading.current = controller;
    setPreview(null);
    setConsent(false);
    setError("");
    (async () => {
      try {
        const { token, signal } = await capture();
        if (signal.aborted || controller.signal.aborted) return;
        const value = await previewWithdrawal(token, controller.signal);
        if (!signal.aborted && !controller.signal.aborted) setPreview(value);
      } catch (error) {
        if (!controller.signal.aborted)
          setError(error.message || "탈퇴 상태를 조회하지 못했습니다.");
      }
    })();
  }, [capture]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => reading.current?.abort();
    }, [load])
  );
  const finish = async () => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError("");
    try {
      await clearSessionForIdentity(identityRevision);
    } catch {
      setError("탈퇴는 완료됐지만 이 기기의 로그인 정보 정리에 실패했습니다. 다시 시도해주세요.");
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  const submit = async () => {
    if (writing.current || !consent || !preview || preview.blockers.length || confirmed) return;
    writing.current = true;
    setBusy(true);
    setError("");
    let scope,
      remoteConfirmed = false;
    try {
      scope = await capture();
      if (scope.signal.aborted) return;
      // Once submitted, use the server receipt to clear this login even if the screen closes.
      await confirmWithdrawal(
        { consent: true, confirmationToken: preview.confirmationToken },
        scope.token
      );
      remoteConfirmed = true;
      setConfirmed(true);
      await clearSessionForIdentity(identityRevision);
    } catch (error) {
      if (remoteConfirmed) {
        setError("탈퇴는 완료됐지만 로그인 정보 정리에 실패했습니다. 아래에서 다시 정리해주세요.");
      } else if (!scope?.signal.aborted) {
        setPreview(null);
        setConsent(false);
        setError(
          error.status === 409
            ? "탈퇴 조건이나 잔액이 변경되었습니다. 다시 조회하고 동의해주세요."
            : "탈퇴 완료를 확인하지 못했습니다. 상태를 다시 조회해주세요."
        );
      }
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  return (
    <OperationsPage title="회원 탈퇴">
      {confirmed ? (
        <>
          <Text>회원 탈퇴가 완료되었습니다.</Text>
          <PrimaryButton title="로그인 정보 정리" loading={busy} onPress={finish} />
        </>
      ) : (
        <>
          <Text style={styles.text}>
            프로필과 로그인 정보가 삭제되고 모든 기기에서 로그아웃됩니다. 공동 게시글·댓글·채팅
            기록은 ‘탈퇴한 사용자’로 유지됩니다.
          </Text>
          {!preview && !error ? <ActivityIndicator accessibilityLabel="탈퇴 상태 확인 중" /> : null}
          {preview ? (
            <View style={styles.card}>
              <Text style={styles.label}>
                탈퇴 시 소멸할 포인트: {preview.pointBalance.toLocaleString()} P
              </Text>
              {preview.blockers.length ? (
                <>
                  {preview.blockers.map((code, index) => (
                    <Text key={`${code}:${index}`}>
                      {WITHDRAWAL_BLOCKERS[code] ||
                        "탈퇴 전에 처리할 항목이 있습니다. 운영자에게 문의해주세요."}
                    </Text>
                  ))}
                  <PrimaryButton
                    title="내 심부름 내역"
                    onPress={() => router.push(ROUTES.MYERRAND)}
                  />
                  <PrimaryButton
                    title="운영자에게 문의"
                    onPress={() => router.push(ROUTES.INQUIRIES)}
                  />
                </>
              ) : (
                <>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel="잔여 포인트 소멸 및 회원 탈퇴 동의"
                    accessibilityState={{ checked: consent, disabled: busy }}
                    disabled={busy}
                    onPress={() => setConsent(value => !value)}
                    style={styles.card}
                  >
                    <Text>
                      {consent ? "☑" : "☐"} 표시된 잔여 포인트 소멸과 회원 탈퇴에 동의합니다.
                    </Text>
                  </Pressable>
                  <PrimaryButton
                    title="회원 탈퇴 확정"
                    loading={busy}
                    disabled={!consent}
                    onPress={submit}
                  />
                </>
              )}
            </View>
          ) : null}
          <PrimaryButton title="탈퇴 상태 다시 조회" disabled={busy} onPress={load} />
          <PrimaryButton
            title="개인정보 처리방침"
            disabled={busy}
            onPress={() => router.push({ pathname: ROUTES.GUIDES, params: { kind: "privacy" } })}
          />
        </>
      )}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    </OperationsPage>
  );
}
