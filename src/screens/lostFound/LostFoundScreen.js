import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PrimaryButton } from "../../components/PrimaryButton";
import { getLostStatusLabel, LOST_TYPES } from "../../constants/lostFound";
import { ROUTES } from "../../routes/routes";
import { listLostItems } from "../../services/api/lostFound/lostFoundApi";
import { getAccessToken } from "../../services/session";
import { useLostStyles } from "./styles";

export default function LostFoundScreen() {
  const styles = useLostStyles();
  const router = useRouter();
  const [items, setItems] = useState([]),
    [type, setType] = useState("ALL");
  const [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const pending = useRef(null);
  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setError("");
    try {
      const token = await getAccessToken();
      const data = await listLostItems(token, controller.signal);
      if (!controller.signal.aborted) setItems(data);
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message || "목록을 불러오지 못했습니다.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => pending.current?.abort();
    }, [load])
  );

  return (
    <SafeAreaView edges={["top"]} style={styles.screen}>
      <FlatList
        data={items.filter(item => type === "ALL" || item.type === type)}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.content}
        refreshing={loading}
        onRefresh={load}
        ListHeaderComponent={
          <View style={{ gap: 16 }}>
            <Text accessibilityRole="header" style={styles.heading}>
              분실물 찾기
            </Text>
            <PrimaryButton
              title="분실물·습득물 등록"
              onPress={() => router.push(ROUTES.LOST_FOUND_WRITE)}
            />
            <View style={styles.row}>
              {[{ value: "ALL", label: "전체" }, ...LOST_TYPES].map(option => (
                <Pressable
                  key={option.value}
                  accessibilityRole="tab"
                  accessibilityLabel={option.label}
                  accessibilityState={{ selected: type === option.value }}
                  style={[styles.chip, type === option.value && styles.selected]}
                  onPress={() => setType(option.value)}
                >
                  <Text style={styles.text}>{option.label}</Text>
                </Pressable>
              ))}
            </View>
            {error ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="분실물 다시 불러오기"
                onPress={load}
              >
                <Text accessibilityRole="alert" style={styles.error}>
                  {error} 다시 시도
                </Text>
              </Pressable>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator />
          ) : error ? null : (
            <Text style={styles.note}>등록된 게시글이 없습니다.</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.title} 게시글 보기`}
            style={styles.card}
            onPress={() =>
              router.push({ pathname: ROUTES.LOST_FOUND_DETAIL, params: { id: item.id } })
            }
          >
            <Text style={styles.note}>
              {item.type === "LOST" ? "분실물" : "습득물"} · {getLostStatusLabel(item)}
            </Text>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.text}>{item.location || "장소 정보 미제공"}</Text>
            <Text style={styles.note}>
              {item.occurredDate || "날짜 정보 미제공"}
              {item.occurredTime ? ` ${item.occurredTime}` : ""}
            </Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}
