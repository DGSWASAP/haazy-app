import { Ionicons } from "@expo/vector-icons";
import BackIcon from "../../../src/components/BackIcon";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { getErrandStatusLabel } from "../../../src/constants/errands";
import { ErrandActions, ErrandApplicants } from "@components/errand/ErrandWorkflow";
import { useCurrentUser } from "@/providers/CurrentUserProvider";
import { ROUTES } from "../../../src/routes/routes";
import { deleteErrand, getErrand, getErrandRole } from "../../../src/services/api/errand/errandApi";
import { getAccessToken } from "../../../src/services/session";

function getImage(item) {
  const image =
    item?.thumbnailUrl ??
    item?.imageUrl ??
    (Array.isArray(item?.images) ? (item.images[0]?.url ?? item.images[0]) : null);
  return typeof image === "string" && image.length > 0 ? image : null;
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
}

export default function ErrandDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const { profile } = useCurrentUser();
  const pending = useRef(null);
  const deleting = useRef(false);
  const { height } = useWindowDimensions();
  const [item, setItem] = useState(null);
  const [detailRevision, setDetailRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setItem(null);
    setDetailRevision(revision => revision + 1);
    setConfirmDelete(false);
    setDeleteError("");
    if (typeof id !== "string" || !/^[1-9]\d*$/.test(id)) {
      setError("게시물 정보를 찾을 수 없어요.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await getErrand(id, await getAccessToken(), controller.signal);
      if (!controller.signal.aborted) setItem(result);
    } catch (loadError) {
      if (!controller.signal.aborted) setError(loadError?.message || "게시물을 불러오지 못했어요.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => pending.current?.abort();
    }, [load])
  );

  const image = getImage(item);
  const role = getErrandRole(item || {}, profile?.id);
  const own = role === "requested";
  const canManage = own && item.status === "MATCHING";

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace(ROUTES.ERRANDS);
  }

  async function remove() {
    if (!canManage || deleting.current) return;
    const controller = pending.current;
    deleting.current = true;
    setBusy(true);
    setDeleteError("");
    try {
      await deleteErrand(item.id, await getAccessToken());
      if (!controller?.signal.aborted) back();
    } catch (error) {
      if (!controller?.signal.aborted) setDeleteError(error.message || "삭제하지 못했어요.");
    } finally {
      deleting.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.hero, { height: Math.min(390, Math.max(250, height * 0.43)) }]}>
          {image ? (
            <Image source={{ uri: image }} resizeMode="cover" style={StyleSheet.absoluteFill} />
          ) : (
            <View style={styles.heroFallback}>
              <Ionicons name="camera-outline" size={42} color="#BBC2CA" />
              <Text style={styles.heroFallbackText}>사진 정보 제공 준비 중</Text>
            </View>
          )}
          <Pressable
            accessibilityLabel="뒤로 가기"
            accessibilityRole="button"
            onPress={back}
            style={styles.backButton}
          >
            <BackIcon />
          </Pressable>
          {item?.status ? (
            <View style={styles.statusBadge}>
              <Text style={styles.statusBadgeText}>{getErrandStatusLabel(item.status)}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.body}>
          {loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator color="#6395F8" />
              <Text style={styles.stateText}>게시물을 불러오는 중이에요</Text>
            </View>
          ) : error ? (
            <View style={styles.centerState}>
              <Text style={styles.stateTitle}>게시물을 불러오지 못했어요</Text>
              <Text style={styles.stateText}>{error}</Text>
              <Pressable onPress={load} style={styles.retryButton}>
                <Text style={styles.retryText}>다시 시도</Text>
              </Pressable>
            </View>
          ) : item ? (
            <>
              <View style={styles.authorRow}>
                <View style={styles.avatar}>
                  <Ionicons name="person" size={22} color="#777F8C" />
                </View>
                <View style={styles.authorInfo}>
                  <Text style={styles.authorName}>
                    {(own && profile?.nickname) || "심부름 작성자"}
                  </Text>
                  <Text style={styles.authorSub}>프로필 정보 준비 중</Text>
                </View>
                <View style={styles.pointBadge}>
                  <Text style={styles.pointBadgeText}>
                    {Number(item.price || 0).toLocaleString("ko-KR")}P
                  </Text>
                </View>
              </View>

              <View style={styles.rule} />
              <View style={styles.titleRow}>
                <Text style={styles.title}>{item.title || "제목 없는 심부름"}</Text>
                {formatDate(item.createdAt) ? (
                  <Text style={styles.date}>{formatDate(item.createdAt)}</Text>
                ) : null}
              </View>
              <Text style={styles.description}>{item.content || "등록된 상세 내용이 없어요."}</Text>
              <View style={styles.rewardLine}>
                <Ionicons name="sparkles-outline" size={18} color="#6D92DB" />
                <Text style={styles.rewardText}>
                  {Number(item.price || 0).toLocaleString("ko-KR")}포인트를 드려요
                </Text>
              </View>

              <View style={styles.locationHeader}>
                <Text style={styles.locationTitle}>심부름 위치</Text>
                <Text style={styles.locationUnavailable}>위치 정보 제공 준비 중</Text>
              </View>
              <View style={styles.mapPlaceholder}>
                <View style={styles.mapGrid} />
                <View style={styles.mapPin}>
                  <Ionicons name="location" size={28} color="#6596F4" />
                </View>
                <Text style={styles.mapCaption}>위치 정보 제공 준비 중</Text>
              </View>
              {role ? (
                <View style={styles.workflowActions}>
                  <ErrandActions key={detailRevision} item={item} role={role} onChanged={load} />
                </View>
              ) : null}
              {canManage ? (
                <ErrandApplicants key={item.id} errandId={item.id} onChanged={load} />
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>

      {(!role || canManage) && (
        <View style={styles.bottomAction}>
          {canManage ? (
            <>
              {deleteError ? <Text accessibilityRole="alert">{deleteError}</Text> : null}
              {confirmDelete ? <Text>이 심부름을 삭제할까요?</Text> : null}
              <View style={styles.manageActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={confirmDelete ? "심부름 삭제 취소" : "심부름 수정"}
                  disabled={busy}
                  onPress={() => {
                    if (confirmDelete) {
                      setConfirmDelete(false);
                      setDeleteError("");
                    } else {
                      router.push({ pathname: ROUTES.ERRAND_WRITE, params: { id: item.id } });
                    }
                  }}
                  style={[styles.helpButton, styles.manageButton]}
                >
                  <Text style={styles.helpButtonText}>{confirmDelete ? "취소" : "수정"}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={confirmDelete ? "심부름 삭제 확인" : "심부름 삭제"}
                  disabled={busy}
                  onPress={confirmDelete ? remove : () => setConfirmDelete(true)}
                  style={[styles.helpButton, styles.manageButton, styles.deleteButton]}
                >
                  <Text style={styles.helpButtonText}>{busy ? "삭제 중…" : "삭제"}</Text>
                </Pressable>
              </View>
            </>
          ) : item ? (
            <ErrandActions key={item.id} item={item} role={role} onChanged={load} />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="심부름 도움 신청"
              disabled
              style={[styles.helpButton, styles.helpButtonDisabled]}
            >
              <Text style={styles.helpButtonText}>
                {loading ? "불러오는 중…" : "내가 도와주기"}
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F2F2F2" },
  scrollContent: { flexGrow: 1, paddingBottom: 12 },
  hero: {
    width: "100%",
    backgroundColor: "#E8E9E8",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  heroFallback: { alignItems: "center", gap: 9 },
  heroFallbackText: { color: "#858B93", fontSize: 14 },
  backButton: {
    position: "absolute",
    top: 16,
    left: 18,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.94)",
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
  },
  statusBadge: {
    position: "absolute",
    right: 16,
    bottom: 16,
    backgroundColor: "rgba(255,255,255,0.94)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
  },
  statusBadgeText: { color: "#42464C", fontSize: 12, fontWeight: "600" },
  body: { flex: 1, paddingHorizontal: 30, paddingTop: 14, paddingBottom: 18 },
  authorRow: { minHeight: 48, flexDirection: "row", alignItems: "center" },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 1,
  },
  authorInfo: { flex: 1, marginLeft: 11 },
  authorName: { color: "#202124", fontSize: 14, fontWeight: "700" },
  authorSub: { color: "#8A8D92", fontSize: 12, marginTop: 3 },
  pointBadge: {
    minWidth: 88,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: "#6B9BFA",
    alignItems: "center",
  },
  pointBadgeText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  rule: { height: 1, backgroundColor: "#D8D8D8", marginTop: 12, marginBottom: 15 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { flex: 1, color: "#17191C", fontSize: 21, fontWeight: "800", lineHeight: 29 },
  date: { color: "#92969C", fontSize: 11 },
  description: { color: "#777B81", fontSize: 14, lineHeight: 22, marginTop: 5 },
  rewardLine: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 15 },
  rewardText: { color: "#777B81", fontSize: 14 },
  locationHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 28,
    marginBottom: 8,
  },
  locationTitle: { color: "#25272A", fontSize: 14, fontWeight: "700" },
  locationUnavailable: { color: "#93979E", fontSize: 12 },
  mapPlaceholder: {
    minHeight: 112,
    borderRadius: 24,
    backgroundColor: "#E9ECEE",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  mapGrid: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.45,
    backgroundColor: "#E9ECEE",
    borderColor: "#D6DADD",
    borderWidth: 1,
  },
  mapPin: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
  },
  mapCaption: { color: "#8A9098", fontSize: 12, marginTop: 5 },
  centerState: { flex: 1, minHeight: 260, justifyContent: "center", alignItems: "center", gap: 10 },
  stateTitle: { color: "#292D33", fontSize: 17, fontWeight: "700" },
  stateText: { color: "#858B94", fontSize: 14, textAlign: "center" },
  retryButton: {
    marginTop: 7,
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: "#FFFFFF",
  },
  retryText: { color: "#4D79C8", fontWeight: "700" },
  workflowActions: { marginTop: 24 },
  bottomAction: {
    paddingHorizontal: 44,
    paddingTop: 8,
    paddingBottom: 14,
    backgroundColor: "#F2F2F2",
  },
  manageActions: { flexDirection: "row", gap: 12, marginTop: 8 },
  manageButton: { flex: 1 },
  deleteButton: { backgroundColor: "#B43C3C" },
  helpButton: {
    minHeight: 58,
    borderRadius: 32,
    backgroundColor: "#6B9BFA",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  helpButtonDisabled: { backgroundColor: "#AEBED9" },
  helpButtonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
});
