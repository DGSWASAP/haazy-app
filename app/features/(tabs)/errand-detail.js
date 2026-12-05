import { SEMANTIC } from "../../../src/constants/theme/color";
import { Ionicons } from "@expo/vector-icons";
import PostDetailHeader, { PostDetailMenu } from "@components/PostDetailHeader";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { getErrandStatusLabel } from "../../../src/constants/errands";
import { ErrandActions, ErrandApplicants } from "@components/errand/ErrandWorkflow";
import OpenChatButton from "@components/chat/OpenChatButton";
import { ErrandPhoto, ErrandPhotoManager } from "@components/errand/ErrandPhoto";
import { useAuthorProfile } from "@components/errand/useAuthorProfile";
import { useCurrentUser } from "@/providers/CurrentUserProvider";
import { ROUTES } from "../../../src/routes/routes";
import {
  deleteErrand,
  getErrand,
  getErrandPhotos,
  getErrandRole,
} from "../../../src/services/api/errand/errandApi";
import { getAccessToken } from "../../../src/services/session";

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
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);

  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setItem(null);
    setPhotoIndex(0);
    setDetailRevision(revision => revision + 1);
    setConfirmDelete(false);
    setMenuOpen(false);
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

  const photos = getErrandPhotos(item);
  const heroPhoto = photos[Math.min(photoIndex, photos.length - 1)];
  const role = getErrandRole(item || {}, profile?.id);
  const own = role === "requested";
  const canManage = own && item.status === "MATCHING";
  const author = useAuthorProfile(item?.requesterId);

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace(ROUTES.LOST_FOUND);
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
      <PostDetailHeader
        key={item?.id}
        homeLabel="심부름 홈"
        onBack={back}
        onHome={() => router.navigate({ pathname: ROUTES.LOST_FOUND, params: { board: "errand" } })}
        onMore={
          item && (canManage || !own)
            ? () => {
                setMenuOpen(!menuOpen);
                setConfirmDelete(false);
                setDeleteError("");
              }
            : undefined
        }
        menuOpen={menuOpen}
        busy={busy}
        post={item && { path: ROUTES.ERRAND_DETAIL, params: { id: item.id }, title: item.title }}
      />
      {item && menuOpen ? (
        <PostDetailMenu>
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
                  style={styles.menuAction}
                >
                  <Text style={styles.retryText}>{confirmDelete ? "취소" : "수정"}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={confirmDelete ? "심부름 삭제 확인" : "심부름 삭제"}
                  disabled={busy}
                  onPress={confirmDelete ? remove : () => setConfirmDelete(true)}
                  style={styles.menuAction}
                >
                  <Text style={styles.deleteText}>{busy ? "삭제 중…" : "삭제"}</Text>
                </Pressable>
              </View>
            </>
          ) : !own ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="게시글 신고"
              onPress={() =>
                router.push({
                  pathname: ROUTES.REPORT,
                  params: { targetType: "ERRAND", targetId: item.id },
                })
              }
              style={styles.menuAction}
            >
              <Text style={styles.retryText}>게시글 신고</Text>
            </Pressable>
          ) : null}
        </PostDetailMenu>
      ) : null}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.hero, { height: Math.min(390, Math.max(250, height * 0.43)) }]}>
          {heroPhoto ? (
            <ErrandPhoto key={heroPhoto.id} photo={heroPhoto} style={StyleSheet.absoluteFill} />
          ) : (
            <View style={styles.heroFallback}>
              <Ionicons name="camera-outline" size={42} color="#BBC2CA" />
              <Text style={styles.heroFallbackText}>
                {loading ? "사진을 불러오는 중" : "등록된 사진이 없어요"}
              </Text>
            </View>
          )}
          {photos.length > 1 ? (
            <View style={styles.photoDots}>
              {photos.map((photo, index) => (
                <Pressable
                  key={photo.id}
                  accessibilityRole="button"
                  accessibilityLabel={`사진 ${index + 1}번 보기`}
                  onPress={() => setPhotoIndex(index)}
                  style={[styles.photoDot, index === photoIndex && styles.photoDotActive]}
                />
              ))}
            </View>
          ) : null}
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
                    {author?.nickname || (own && profile?.nickname) || "심부름 작성자"}
                  </Text>
                  <Text style={styles.authorSub}>
                    {author
                      ? [
                          author.tier,
                          author.completedErrandCount !== null &&
                            `심부름 ${author.completedErrandCount}건 완료`,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "프로필"
                      : author === undefined
                        ? "프로필 불러오는 중"
                        : "프로필 정보 준비 중"}
                  </Text>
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
                <Ionicons name="location-outline" size={20} color="#426EC1" />
                <View style={styles.locationInfo}>
                  <Text style={styles.locationTitle}>심부름 위치</Text>
                  <Text style={styles.locationText}>
                    {item.location || "등록된 장소가 없어요."}
                  </Text>
                </View>
              </View>
              {!own ? <OpenChatButton key={item.id} kind="ERRAND" targetId={item.id} /> : null}
              {role ? (
                <View style={styles.workflowActions}>
                  <ErrandActions key={detailRevision} item={item} role={role} onChanged={load} />
                </View>
              ) : null}
              {canManage ? (
                <>
                  <ErrandPhotoManager errandId={item.id} photos={photos} onChanged={load} />
                  <ErrandApplicants key={item.id} errandId={item.id} onChanged={load} />
                </>
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>

      {!role && (
        <View style={styles.bottomAction}>
          {item ? (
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
  screen: { flex: 1, backgroundColor: SEMANTIC.background },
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
  photoDots: {
    position: "absolute",
    bottom: 20,
    alignSelf: "center",
    flexDirection: "row",
    gap: 8,
  },
  photoDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.55)" },
  photoDotActive: { backgroundColor: "#FFFFFF" },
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
  locationInfo: { flex: 1, gap: 4 },
  locationText: { color: "#555B65", fontSize: 14 },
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
  manageActions: { flexDirection: "row", justifyContent: "flex-end", gap: 12 },
  menuAction: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  deleteText: { color: "#B43C3C", fontWeight: "700" },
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
