import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import SubPageHeader from "../../../src/components/mypage/SubPageHeader";
import { PrimaryButton } from "../../../src/components/PrimaryButton";
import { useCurrentUser } from "../../../src/providers/CurrentUserProvider";
import { getSession } from "../../../src/services/session";
import {
  REPORT_STATUSES,
  INQUIRY_STATUSES,
  listAdminReports,
  listAdminInquiries,
  getAdminReport,
  getAdminInquiry,
  processReport,
  processInquiry,
} from "../../../src/services/api/admin/supportApi";

export default function AdminSupport() {
  const { status, profile } = useCurrentUser();
  if (status !== "authenticated" || profile?.grade !== "ADMIN")
    return <Text accessibilityRole="alert">관리자 권한이 필요합니다.</Text>;
  return <SupportPage key={profile.id} />;
}

function SupportPage() {
  const [kind, setKind] = useState("reports");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  return (
    <SafeAreaView edges={["top"]} style={styles.screen}>
      <SubPageHeader title="신고·문의 처리" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {selected == null && (
          <>
            <View style={styles.row}>
              {[
                ["reports", "신고"],
                ["inquiries", "문의"],
              ].map(([value, label]) => (
                <Choice
                  key={value}
                  label={label}
                  selected={kind === value}
                  onPress={() => {
                    setKind(value);
                    setPage(0);
                    setFilter("");
                  }}
                />
              ))}
            </View>
            {kind === "reports" && (
              <View style={styles.row}>
                {Object.entries({ "": "전체", ...REPORT_STATUSES }).map(([value, label]) => (
                  <Choice
                    key={value}
                    label={label}
                    selected={filter === value}
                    onPress={() => {
                      setFilter(value);
                      setPage(0);
                    }}
                  />
                ))}
              </View>
            )}
          </>
        )}
        <SupportContent
          key={`${kind}:${filter}:${page}:${selected}`}
          kind={kind}
          filter={filter}
          page={page}
          selected={selected}
          onSelect={setSelected}
          onPage={setPage}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function Choice({ label, selected, disabled, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choice, selected && styles.selected, disabled && { opacity: 0.5 }]}
    >
      <Text style={[styles.text, selected && { color: "#FFFFFF" }]}>{label}</Text>
    </Pressable>
  );
}

function SupportContent({ kind, filter, page, selected, onSelect, onPage }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const controller = useRef(null),
    owner = useRef(null),
    pending = useRef(false);
  const reports = kind === "reports";
  const statuses = reports ? REPORT_STATUSES : INQUIRY_STATUSES;
  const detail = selected != null;
  const load = useCallback(async () => {
    if (pending.current) return;
    controller.current?.abort();
    const view = new AbortController();
    controller.current = view;
    setLoading(true);
    setData(null);
    setError("");
    setSaved(false);
    setConflict(false);
    try {
      const snapshot = await getSession();
      if (view.signal.aborted) return;
      if (!snapshot) throw new Error("로그인이 필요합니다.");
      const result =
        selected != null
          ? await (kind === "reports" ? getAdminReport : getAdminInquiry)(
              selected,
              snapshot.accessToken,
              view.signal
            )
          : await (kind === "reports" ? listAdminReports : listAdminInquiries)(
              { page, status: filter },
              snapshot.accessToken,
              view.signal
            );
      const latest = await getSession();
      if (view.signal.aborted) return;
      if (snapshot.identityRevision !== latest?.identityRevision)
        throw new Error("로그인 세션이 변경되었습니다.");
      owner.current = snapshot.identityRevision;
      setData(result);
      if (selected != null) {
        setStatus(kind === "reports" && result.status === "PENDING" ? "RESOLVED" : result.status);
        setNote((kind === "reports" ? result.resolutionNote : result.answer) ?? "");
      }
    } catch (e) {
      if (!view.signal.aborted) setError(e.message || "불러오지 못했습니다.");
    } finally {
      if (!view.signal.aborted) setLoading(false);
    }
  }, [kind, filter, page, selected]);
  useEffect(() => () => controller.current?.abort(), []);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        // A submitted write may still commit while the screen is blurred.
        if (!pending.current) controller.current?.abort();
      };
    }, [load])
  );

  async function save() {
    if (pending.current || !data || conflict || (reports && data.status !== "PENDING")) return;
    const view = controller.current;
    if (!view || view.signal.aborted) return;
    pending.current = true;
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const snapshot = await getSession();
      if (view.signal.aborted) return;
      if (!snapshot || snapshot.identityRevision !== owner.current) {
        setData(null);
        throw new Error("로그인 세션이 변경되었습니다.");
      }
      const result = reports
        ? await processReport(selected, { status, resolutionNote: note }, snapshot.accessToken)
        : await processInquiry(selected, { status, answer: note }, snapshot.accessToken);
      const latest = await getSession();
      if (view.signal.aborted) return;
      if (latest?.identityRevision !== owner.current) {
        setData(null);
        throw new Error("로그인 세션이 변경되었습니다.");
      }
      setData(current => ({ ...current, ...result }));
      setStatus(result.status);
      setNote((reports ? result.resolutionNote : result.answer) ?? "");
      setSaved(true);
    } catch (e) {
      if (!view.signal.aborted) {
        if ([401, 403].includes(e.status)) setData(null);
        if (e.status === 409) setConflict(true);
        setError(
          e.status === 409
            ? "다른 관리자가 이미 처리했습니다. 최신 정보를 다시 불러오세요."
            : e.message || "저장하지 못했습니다."
        );
      }
    } finally {
      pending.current = false;
      if (!view.signal.aborted) setSaving(false);
    }
  }
  return (
    <View style={styles.section}>
      {detail && <Choice label="목록으로" disabled={saving} onPress={() => onSelect(null)} />}
      {loading && <ActivityIndicator accessibilityLabel="관리 내역 불러오는 중" />}
      {error ? (
        <View style={styles.section}>
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
          <Choice label="다시 불러오기" disabled={saving} onPress={load} />
        </View>
      ) : null}
      {saved && (
        <Text accessibilityRole="alert" style={styles.text}>
          처리 결과를 저장했습니다.
        </Text>
      )}
      {data &&
        (detail ? (
          <>
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.title}>
                {reports ? `${data.targetType} #${data.targetId}` : data.title}
              </Text>
              <Text style={styles.text}>현재 상태 {statuses[data.status]}</Text>
              <Text selectable style={styles.text}>
                {reports ? data.reason : data.content}
              </Text>
              {data.createdAt && <Text style={styles.meta}>접수 {data.createdAt}</Text>}
              {reports && (
                <>
                  <Text style={styles.meta}>
                    신고자 #{data.reporterId ?? "—"} · 대상 작성자 #{data.targetAuthorId ?? "—"}
                  </Text>
                  <Text style={styles.title}>대상 미리보기</Text>
                  <Text selectable style={styles.text}>
                    {data.target.available
                      ? [data.target.title, data.target.text].filter(Boolean).join("\n")
                      : "대상을 확인할 수 없습니다."}
                  </Text>
                  {data.processedAt && (
                    <Text style={styles.meta}>
                      처리 {data.processedAt} · 관리자 #{data.processedBy ?? "—"}
                    </Text>
                  )}
                </>
              )}
            </View>
            <Text style={styles.title}>{reports ? "처리 결과" : "문의 상태"}</Text>
            <View style={styles.row}>
              {Object.entries(statuses)
                .filter(([value]) => value !== "PENDING")
                .map(([value, label]) => (
                  <Choice
                    key={value}
                    label={label}
                    selected={status === value}
                    disabled={saving || conflict || (reports && data.status !== "PENDING")}
                    onPress={() => {
                      setStatus(value);
                      setSaved(false);
                    }}
                  />
                ))}
            </View>
            <Text style={styles.text}>{reports ? "처리 메모" : "답변"}</Text>
            <TextInput
              accessibilityLabel={reports ? "처리 메모" : "답변"}
              multiline
              maxLength={reports ? 1000 : 5000}
              editable={!saving && !conflict && (!reports || data.status === "PENDING")}
              value={note}
              onChangeText={value => {
                setNote(value);
                setSaved(false);
              }}
              style={styles.input}
            />
            <Text style={styles.meta}>
              {note.length} / {reports ? 1000 : 5000}
            </Text>
            {(!reports || data.status === "PENDING") && (
              <PrimaryButton
                title="처리 저장"
                onPress={save}
                loading={saving}
                disabled={saving || conflict || (!reports && status === "ANSWERED" && !note.trim())}
              />
            )}
          </>
        ) : (
          <>
            {!data.content.length && <Text style={styles.text}>접수된 내역이 없습니다.</Text>}
            {data.content.map(item => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`${reports ? "신고" : "문의"} ${item.id} 상세`}
                style={styles.card}
                onPress={() => onSelect(item.id)}
              >
                <Text style={styles.title}>
                  {reports ? `${item.targetType} #${item.targetId}` : item.title}
                </Text>
                <Text style={styles.text} numberOfLines={2}>
                  {reports ? item.reason : item.content}
                </Text>
                <Text style={styles.meta}>{statuses[item.status]}</Text>
              </Pressable>
            ))}
            <View style={styles.row}>
              <Choice label="이전 페이지" disabled={page === 0} onPress={() => onPage(page - 1)} />
              <Text style={styles.text}>
                {page + 1} / {Math.max(1, data.totalPages)}
              </Text>
              <Choice
                label="다음 페이지"
                disabled={page + 1 >= data.totalPages}
                onPress={() => onPage(page + 1)}
              />
            </View>
          </>
        ))}
    </View>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F7F8FA" },
  content: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    padding: 20,
    gap: 16,
    paddingBottom: 80,
  },
  section: { gap: 16 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  card: { backgroundColor: "#FFFFFF", padding: 20, borderRadius: 18, gap: 12 },
  title: { fontSize: 18, fontWeight: "700", color: "#111111" },
  text: { fontSize: 15, color: "#334155", lineHeight: 23 },
  meta: { fontSize: 12, color: "#64748B" },
  choice: { padding: 12, minHeight: 44, borderRadius: 12, backgroundColor: "#E4E7EC" },
  selected: { backgroundColor: "#35804B" },
  input: {
    minHeight: 140,
    padding: 14,
    borderWidth: 1,
    borderColor: "#94A3B8",
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    textAlignVertical: "top",
    fontSize: 15,
    color: "#111111",
  },
  error: { color: "#B43C3C", fontSize: 14 },
});
