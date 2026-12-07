import { Ionicons } from "@expo/vector-icons";
import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import PostDetailHeader, { PostDetailMenu } from "../../components/PostDetailHeader";
import { PrimaryButton } from "../../components/PrimaryButton";
import OpenChatButton from "../../components/chat/OpenChatButton";
import { getLostStatusLabel } from "../../constants/lostFound";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import { ROUTES } from "../../routes/routes";
import {
  completeLostItem,
  deleteLostItem,
  deleteLostPhoto,
  getLostItem,
  uploadLostPhoto,
} from "../../services/api/lostFound/lostFoundApi";
import { getAccessToken } from "../../services/session";
import { useLostTheme } from "./styles";
import LostItemPhotos from "./LostItemPhotos";

export default function LostItemDetailScreen() {
  const { palette, styles } = useLostTheme();
  const { id } = useLocalSearchParams(),
    router = useRouter(),
    { profile } = useCurrentUser();
  const [item, setItem] = useState(null),
    [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false),
    [error, setError] = useState("");
  const [changing, setChanging] = useState(false),
    [confirmComplete, setConfirmComplete] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pending = useRef(null),
    generation = useRef(0),
    token = useRef(null),
    mutation = useRef(false);
  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setItem(null);
    setLoading(true);
    setError("");
    try {
      if (typeof id !== "string" || !/^[1-9]\d*$/.test(id))
        throw new Error("게시글 정보를 확인해주세요.");
      const accessToken = await getAccessToken();
      const data = await getLostItem(id, accessToken, controller.signal);
      if (!controller.signal.aborted) {
        token.current = accessToken;
        setItem(data);
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message || "게시글을 불러오지 못했습니다.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      generation.current += 1;
      mutation.current = false;
      setDeleting(false);
      setChanging(false);
      setConfirmComplete(false);
      setMenuOpen(false);
      load();
      return () => {
        generation.current += 1;
        pending.current?.abort();
      };
    }, [load])
  );

  const mutate = async action => {
    if (!item || item.authorId !== profile.id || mutation.current) return false;
    const revision = generation.current,
      controller = new AbortController();
    mutation.current = true;
    pending.current = controller;
    setChanging(true);
    setError("");
    try {
      const updated = await action(controller.signal);
      if (revision !== generation.current || controller.signal.aborted) return false;
      setItem(updated);
      return true;
    } catch (error) {
      if (revision === generation.current)
        setError(error.message || "처리 결과를 확인하지 못했습니다. 다시 시도해주세요.");
      return false;
    } finally {
      if (revision === generation.current) {
        mutation.current = false;
        setChanging(false);
      }
    }
  };

  const remove = () => {
    if (!item || item.authorId !== profile.id || mutation.current) return;
    const revision = generation.current;
    Alert.alert("게시글 삭제", "이 게시글을 삭제하시겠습니까?", [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: async () => {
          if (revision !== generation.current || mutation.current) return;
          mutation.current = true;
          setDeleting(true);
          setError("");
          try {
            await deleteLostItem(item.id, token.current);
            if (revision === generation.current) router.replace(ROUTES.LOST_FOUND);
          } catch (error) {
            if (revision === generation.current)
              setError(error.message || "게시글 삭제 결과를 확인하지 못했습니다.");
          } finally {
            if (revision === generation.current) {
              mutation.current = false;
              setDeleting(false);
            }
          }
        },
      },
    ]);
  };
  const own = item?.authorId === profile.id;
  const itemType = item?.type === "FOUND" ? "습득물" : "분실물";
  const closed = ["COMPLETED", "CLOSED"].includes(item?.status);
  return (
    <View style={styles.screen}>
      <PostDetailHeader
        key={item?.id}
        palette={palette}
        homeLabel="분실물·습득물 홈"
        onBack={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.LOST_FOUND))}
        onHome={() => router.navigate({ pathname: ROUTES.LOST_FOUND, params: { board: "lost" } })}
        onMore={item ? () => setMenuOpen(!menuOpen) : undefined}
        menuOpen={menuOpen}
        busy={deleting || changing}
        post={
          item && { path: ROUTES.LOST_FOUND_DETAIL, params: { id: item.id }, title: item.title }
        }
      />
      {item && menuOpen ? (
        <PostDetailMenu palette={palette}>
          {own ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="게시글 수정"
                disabled={deleting || changing}
                onPress={() =>
                  router.push({ pathname: ROUTES.LOST_FOUND_WRITE, params: { id: item.id } })
                }
                style={styles.secondaryAction}
              >
                <Text style={styles.detailValue}>게시글 수정</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="게시글 삭제"
                disabled={deleting || changing}
                onPress={remove}
                style={styles.destructive}
              >
                <Text style={styles.error}>{deleting ? "삭제 중..." : "게시글 삭제"}</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="게시글 신고"
              onPress={() =>
                router.push({
                  pathname: ROUTES.REPORT,
                  params: { targetType: "LOST_ITEM", targetId: item.id },
                })
              }
              style={styles.secondaryAction}
            >
              <Text style={styles.detailValue}>게시글 신고</Text>
            </Pressable>
          )}
        </PostDetailMenu>
      ) : null}
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? <ActivityIndicator accessibilityLabel="게시글 불러오는 중" /> : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {!loading && !item ? <PrimaryButton title="게시글 다시 불러오기" onPress={load} /> : null}
        {item ? (
          <>
            <View style={styles.card}>
              <View style={styles.row}>
                <Text style={[styles.badge, styles.typeBadge]}>{itemType}</Text>
                <Text style={[styles.badge, closed ? styles.typeBadge : styles.activeBadge]}>
                  {getLostStatusLabel(item)}
                </Text>
              </View>
              <Text accessibilityRole="header" style={styles.heading}>
                {item.title}
              </Text>
              {own && profile.nickname ? <Text style={styles.note}>{profile.nickname}</Text> : null}
              <View style={styles.details}>
                <View style={styles.detailRow}>
                  <Ionicons
                    name="location-outline"
                    size={20}
                    color={palette.textSecondary}
                    accessible={false}
                  />
                  <View style={styles.detailText}>
                    <Text style={styles.note}>장소</Text>
                    <Text style={styles.detailValue}>{item.location || "장소 정보 미제공"}</Text>
                  </View>
                </View>
                <View style={styles.detailRow}>
                  <Ionicons
                    name="calendar-outline"
                    size={20}
                    color={palette.textSecondary}
                    accessible={false}
                  />
                  <View style={styles.detailText}>
                    <Text style={styles.note}>발생 날짜·시간</Text>
                    <Text style={styles.detailValue}>
                      {item.occurredDate || "날짜 정보 미제공"}
                      {item.occurredTime ? ` ${item.occurredTime.slice(0, 5)}` : ""}
                    </Text>
                  </View>
                </View>
              </View>
              {item.content ? <Text style={styles.description}>{item.content}</Text> : null}
              {item.characteristics ? (
                <View style={styles.detailText}>
                  <Text style={styles.label}>특징</Text>
                  <Text style={styles.description}>{item.characteristics}</Text>
                </View>
              ) : null}
              {item.completedAt ? (
                <Text style={styles.note}>
                  완료 일시 {new Date(item.completedAt).toLocaleString("ko-KR")}
                </Text>
              ) : null}
            </View>
            {own || item.photos?.length ? (
              <View style={styles.card}>
                <LostItemPhotos
                  key={`${profile.id}:${item.id}`}
                  item={item}
                  editable={own}
                  busy={deleting || changing}
                  onUpload={(asset, requestId) =>
                    mutate(async signal => {
                      const photo = await uploadLostPhoto(
                        item.id,
                        asset,
                        requestId,
                        token.current,
                        signal
                      );
                      return {
                        ...item,
                        photos: [
                          ...(item.photos ?? []).filter(existing => existing.id !== photo.id),
                          photo,
                        ],
                      };
                    })
                  }
                  onDelete={photoId =>
                    mutate(async signal => {
                      await deleteLostPhoto(item.id, photoId, token.current, signal);
                      return {
                        ...item,
                        photos: (item.photos ?? []).filter(photo => photo.id !== photoId),
                      };
                    })
                  }
                />
              </View>
            ) : null}
            {own && !closed ? (
              <View style={styles.card}>
                <PrimaryButton
                  title={item.type === "LOST" ? "찾았어요" : "반환 완료"}
                  disabled={deleting || changing}
                  onPress={() => setConfirmComplete(true)}
                />
                {confirmComplete ? (
                  <View style={styles.details}>
                    <Text style={styles.text}>
                      이 게시글을 {item.type === "LOST" ? "찾았어요" : "반환 완료"} 상태로
                      완료할까요?
                    </Text>
                    <PrimaryButton
                      title="완료 처리 확인"
                      loading={changing}
                      disabled={deleting}
                      onPress={async () => {
                        if (
                          await mutate(signal => completeLostItem(item.id, token.current, signal))
                        )
                          setConfirmComplete(false);
                      }}
                    />
                    <PrimaryButton
                      title="완료 확인 취소"
                      disabled={deleting || changing}
                      onPress={() => setConfirmComplete(false)}
                    />
                  </View>
                ) : null}
              </View>
            ) : !own ? (
              <OpenChatButton key={item.id} kind="LOST_ITEM" targetId={item.id} />
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
