import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { ROUTES } from "../../routes/routes";
import { listReportMessages } from "../../services/api/admin/supportApi";
import { REPORT_TARGETS } from "../../services/api/settings/safetyApi";
import ChatPhoto from "../chat/ChatPhoto";
import ProfileAvatar from "./ProfileAvatar";
import OperationPagination from "./OperationPagination";
import { operationStyles as styles } from "./OperationsUI";

export function reportTitle(report) {
  const title = REPORT_TARGETS[report.targetType] ?? "기타";
  return report.targetType === "USER" && report.targetAuthor
    ? `${report.targetAuthor.nickname}님에 대한 신고`
    : `${title} 신고`;
}

function Profile({ label, profile }) {
  const router = useRouter();
  if (!profile) return <Text style={styles.muted}>{label} · 프로필 정보 없음</Text>;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${label} ${profile.nickname} 프로필`}
      style={[styles.row, { minHeight: 44 }]}
      onPress={() =>
        router.push({ pathname: ROUTES.PUBLIC_PROFILE, params: { userId: profile.id } })
      }
    >
      <ProfileAvatar avatarId={profile.avatarId} size={36} />
      <View>
        <Text style={styles.muted}>{label}</Text>
        <Text style={styles.label}>{profile.nickname}</Text>
      </View>
    </Pressable>
  );
}

function Action({ label, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ minHeight: 44, justifyContent: "center" }}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

function postRoute({ targetType, targetId, containerId }) {
  switch (targetType) {
    case "COMMUNITY_COMMENT":
      return containerId && { pathname: ROUTES.HOME, params: { postId: containerId } };
    case "COMMUNITY_POST":
      return { pathname: ROUTES.HOME, params: { postId: targetId } };
    case "ERRAND":
      return { pathname: ROUTES.ERRAND_DETAIL, params: { id: targetId } };
    case "LOST_ITEM":
      return { pathname: ROUTES.LOST_FOUND_DETAIL, params: { id: targetId } };
    default:
      return null;
  }
}

function ChatLog({ report }) {
  const [page, setPage] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const [photoId, setPhotoId] = useState(null);
  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      setResult(null);
      setPhotoId(null);
      listReportMessages(report.id, page, controller.signal)
        .then(data => {
          if (!controller.signal.aborted) setResult({ page, attempt, data });
        })
        .catch(error => {
          if (!controller.signal.aborted)
            setResult({
              page,
              attempt,
              error: error.message || "대화 기록을 불러오지 못했습니다.",
            });
        });
      return () => controller.abort();
    }, [report.id, page, attempt])
  );
  if (result?.page !== page || result.attempt !== attempt)
    return <ActivityIndicator accessibilityLabel="대화 기록 불러오는 중" />;
  if (result.error)
    return (
      <View>
        <Text accessibilityRole="alert">{result.error}</Text>
        <Action label="대화 기록 다시 불러오기" onPress={() => setAttempt(n => n + 1)} />
      </View>
    );
  return (
    <>
      {!result.data.content.length && <Text style={styles.muted}>저장된 대화가 없습니다.</Text>}
      {result.data.content.map(message => (
        <View key={message.id} style={styles.card}>
          {message.id === report.targetId && <Text style={styles.label}>신고된 메시지</Text>}
          <Profile label="보낸 사람" profile={message.sender} />
          <Text style={styles.muted}>{message.createdAt.replace("T", " ")}</Text>
          {message.kind === "TEXT" ? (
            <Text selectable style={styles.text}>
              {message.content}
            </Text>
          ) : !message.photoAvailable ? (
            <Text style={styles.muted}>삭제된 사진</Text>
          ) : photoId === message.id ? (
            <ChatPhoto
              message={message}
              reportId={report.id}
              preview
              reduceMotion
              onClose={() => setPhotoId(null)}
              style={{ width: "100%", height: 220 }}
            />
          ) : (
            <Action label="사진 보기" onPress={() => setPhotoId(message.id)} />
          )}
        </View>
      ))}
      <OperationPagination page={page} hasNext={result.data.hasNext} onPage={setPage} />
    </>
  );
}

export default function ReportContext({ report }) {
  const router = useRouter();
  const [showLog, setShowLog] = useState(false);
  const route = report.target.available && postRoute(report);
  const preview = [report.target.title, report.target.text].filter(Boolean).join("\n");
  return (
    <>
      <Profile label="신고자" profile={report.reporter} />
      <Profile
        label={report.targetType === "USER" ? "신고 대상" : "대상 작성자"}
        profile={report.targetAuthor}
      />
      <Text style={styles.label}>대상 미리보기</Text>
      <Text selectable style={styles.text}>
        {report.target.available ? preview || "미리보기 없음" : "대상을 확인할 수 없습니다."}
      </Text>
      {route && <Action label="게시물 상세 보기" onPress={() => router.push(route)} />}
      {report.targetType === "CHAT_MESSAGE" && (
        <>
          <Action
            label={showLog ? "대화 기록 닫기" : "전체 대화 기록 보기"}
            onPress={() => setShowLog(value => !value)}
          />
          {showLog && <ChatLog report={report} />}
        </>
      )}
      {report.processedAt && (
        <>
          <Text style={styles.muted}>처리 {report.processedAt}</Text>
          <Profile label="처리 관리자" profile={report.processor} />
        </>
      )}
    </>
  );
}
