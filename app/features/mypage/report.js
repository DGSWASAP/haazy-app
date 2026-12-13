import { useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Text } from "react-native";
import { PrimaryButton } from "../../../src/components/PrimaryButton";
import { OperationField, OperationsPage } from "../../../src/components/mypage/OperationsUI";
import useAccountScope from "../../../src/hooks/useAccountScope";
import { useIdentityRevision } from "../../../src/providers/CurrentUserProvider";
import { ROUTES } from "../../../src/routes/routes";
import {
  createReport,
  REPORT_TARGETS,
  safetyId,
} from "../../../src/services/api/settings/safetyApi";
import { createRequestId } from "../../../src/services/requestId";

export default function Report() {
  const params = useLocalSearchParams();
  const identityRevision = useIdentityRevision();
  return (
    <ReportForm key={`${identityRevision}:${params.targetType}:${params.targetId}`} {...params} />
  );
}

function ReportForm({ targetType, targetId }) {
  const router = useRouter();
  const capture = useAccountScope();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false),
    attempt = useRef(null);
  let valid = typeof targetType === "string" && Object.hasOwn(REPORT_TARGETS, targetType);
  try {
    safetyId(targetId);
  } catch {
    valid = false;
  }
  const submit = async () => {
    if (pending.current || receipt || !valid || !reason.trim()) return;
    pending.current = true;
    setSaving(true);
    setError("");
    let scope;
    try {
      scope = await capture();
      if (attempt.current?.reason !== reason.trim())
        attempt.current = { reason: reason.trim(), requestId: createRequestId() };
      const value = await createReport(
        { targetType, targetId, reason, requestId: attempt.current.requestId },
        scope.token,
        scope.signal
      );
      if (!scope.signal.aborted) setReceipt(value);
    } catch (error) {
      if (!scope?.signal.aborted) setError(error.message || "신고를 접수하지 못했습니다.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  return (
    <OperationsPage title="신고하기">
      {!valid ? (
        <Text accessibilityRole="alert">신고 대상 정보를 확인해주세요.</Text>
      ) : receipt ? (
        <>
          <Text>신고가 접수되었습니다. 접수 번호 {receipt.id}</Text>
          <PrimaryButton title="내 신고 보기" onPress={() => router.replace(ROUTES.REPORTS)} />
        </>
      ) : (
        <>
          <Text>{REPORT_TARGETS[targetType]} 신고</Text>
          <Text>신고 내용을 운영자가 확인합니다. 사용자 차단은 별도로 선택할 수 있습니다.</Text>
          <Text>
            아동 성적 학대나 착취가 의심되면 상황을 글로 설명해주세요. 관련 이미지나 동영상을
            복사하거나 공유하지 마세요.
          </Text>
          <OperationField
            label="신고 사유"
            value={reason}
            onChangeText={setReason}
            maxLength={1000}
            multiline
            editable={!saving}
          />
          <PrimaryButton
            title="신고 접수"
            onPress={submit}
            loading={saving}
            disabled={!reason.trim()}
          />
        </>
      )}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    </OperationsPage>
  );
}
