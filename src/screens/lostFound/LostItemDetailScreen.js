import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import SubPageHeader from "../../components/mypage/SubPageHeader";
import { PrimaryButton } from "../../components/PrimaryButton";
import { getLostStatusLabel } from "../../constants/lostFound";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import { ROUTES } from "../../routes/routes";
import { deleteLostItem, getLostItem } from "../../services/api/lostFound/lostFoundApi";
import { getAccessToken } from "../../services/session";
import { useLostStyles } from "./styles";

export default function LostItemDetailScreen() {
  const styles = useLostStyles();
  const { id } = useLocalSearchParams(),
    router = useRouter(),
    { profile } = useCurrentUser();
  const [item, setItem] = useState(null),
    [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false),
    [error, setError] = useState("");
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
      load();
      return () => {
        generation.current += 1;
        pending.current?.abort();
      };
    }, [load])
  );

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
  return (
    <SafeAreaView edges={["top"]} style={styles.screen}>
      <SubPageHeader
        title="분실물·습득물"
        onBack={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.LOST_FOUND))}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? <ActivityIndicator /> : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {!loading && !item ? <PrimaryButton title="게시글 다시 불러오기" onPress={load} /> : null}
        {item ? (
          <>
            <View style={styles.card}>
              <Text style={styles.note}>
                {item.type === "LOST" ? "분실물" : "습득물"} · {getLostStatusLabel(item)}
              </Text>
              <Text accessibilityRole="header" style={styles.heading}>
                {item.title}
              </Text>
              <Text style={styles.note}>{own ? profile.nickname : "작성자 정보 준비 중"}</Text>
              <Text style={styles.text}>{item.content || "설명 정보 미제공"}</Text>
              <Text style={styles.label}>장소</Text>
              <Text style={styles.text}>{item.location || "장소 정보 미제공"}</Text>
              <Text style={styles.label}>날짜·시간</Text>
              <Text style={styles.text}>
                {item.occurredDate || "날짜 정보 미제공"}
                {item.occurredTime ? ` ${item.occurredTime}` : ""}
              </Text>
              {item.characteristics ? (
                <>
                  <Text style={styles.label}>특징</Text>
                  <Text style={styles.text}>{item.characteristics}</Text>
                </>
              ) : null}
              <Text style={styles.note}>사진 첨부는 준비 중입니다.</Text>
            </View>
            {own ? (
              <>
                <PrimaryButton
                  title="게시글 수정"
                  disabled={deleting}
                  onPress={() =>
                    router.push({ pathname: ROUTES.LOST_FOUND_WRITE, params: { id: item.id } })
                  }
                />
                {!["COMPLETED", "CLOSED"].includes(item.status) ? (
                  <PrimaryButton
                    title={item.type === "LOST" ? "찾았어요 (준비 중)" : "반환 완료 (준비 중)"}
                    disabled
                  />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="게시글 삭제"
                  disabled={deleting}
                  onPress={remove}
                  style={styles.destructive}
                >
                  <Text style={styles.error}>{deleting ? "삭제 중..." : "게시글 삭제"}</Text>
                </Pressable>
              </>
            ) : (
              <PrimaryButton title="작성자와 채팅 (준비 중)" disabled />
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
