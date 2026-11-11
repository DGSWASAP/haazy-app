import { useCallback, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Pressable,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { fetchConversations } from "../../services/api/chat/chatApi";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import ConversationRow from "../../components/chat/ConversationRow";
import LiquidGlass from "../../components/LiquidGlass";
import ChatManagementForm from "./ChatManagementForm";

const REFRESH_INTERVAL_MS = 15000;
const SCREEN_BACKGROUND = "#F4F4F6";

export default function ConversationListScreen({ onSelectConversation }) {
  const [conversations, setConversations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const active = useRef(false);
  const pending = useRef(null);

  const loadConversations = useCallback(async ({ showLoader = false } = {}) => {
    if (!active.current || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    if (showLoader) setIsLoading(true);
    try {
      const data = await fetchConversations({ signal: controller.signal });
      if (controller.signal.aborted) return;
      setConversations(data);
      setError(null);
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message);
    } finally {
      if (pending.current === controller && !controller.signal.aborted) {
        pending.current = null;
        setIsLoading(false);
      }
    }
  }, []);

  useForegroundEffect(
    useCallback(() => {
      active.current = true;
      loadConversations({ showLoader: true });
      const timer = setInterval(loadConversations, REFRESH_INTERVAL_MS);
      return () => {
        active.current = false;
        pending.current?.abort();
        pending.current = null;
        clearInterval(timer);
      };
    }, [loadConversations])
  );

  // 이름 또는 최근 메시지 내용으로 대화 목록을 즉시 검색합니다.
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const visibleConversations = normalizedQuery
    ? conversations.filter(conversation =>
        `${conversation.name} ${conversation.lastMessage}`
          .toLocaleLowerCase()
          .includes(normalizedQuery)
      )
    : conversations;
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" backgroundColor={SCREEN_BACKGROUND} translucent={false} />
      <View style={styles.backdrop}>
        <View style={styles.content}>
          <LiquidGlass style={styles.searchBox} intensity={35}>
            <Ionicons name="search" size={22} color="#4D4D4D" />
            <TextInput
              accessibilityLabel="대화 검색"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="검색"
              placeholderTextColor="#6B6B6B"
              returnKeyType="search"
              style={styles.searchInput}
            />
          </LiquidGlass>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={creating ? "채팅방 만들기 닫기" : "새 채팅방 만들기"}
            onPress={() => setCreating(value => !value)}
            style={styles.createButton}
          >
            <Text style={styles.createLabel}>{creating ? "닫기" : "+ 새 채팅방"}</Text>
          </Pressable>
          {creating ? (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
              contentContainerStyle={{ paddingBottom: 30 }}
            >
              <ChatManagementForm
                onSuccess={room => {
                  setCreating(false);
                  setConversations(previous => [
                    room,
                    ...previous.filter(item => item.id !== room.id),
                  ]);
                  onSelectConversation?.(room);
                }}
              />
            </ScrollView>
          ) : (
            <LiquidGlass style={styles.listPanel} intensity={55}>
              {isLoading && (
                <ActivityIndicator size="large" color="#00AEFF" style={styles.loader} />
              )}
              {!!error && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="채팅방 다시 불러오기"
                  onPress={() => loadConversations({ showLoader: true })}
                >
                  <Text accessibilityRole="alert" style={styles.error}>
                    {error} 다시 시도
                  </Text>
                </Pressable>
              )}
              {!isLoading && (
                <FlatList
                  data={visibleConversations}
                  keyExtractor={item => item.id}
                  renderItem={({ item }) => (
                    <ConversationRow
                      conversation={item}
                      onPress={() => onSelectConversation?.(item)}
                    />
                  )}
                  ListEmptyComponent={
                    !error ? (
                      <Text style={styles.empty}>
                        {normalizedQuery ? "검색 결과가 없습니다." : "아직 대화가 없습니다."}
                      </Text>
                    ) : null
                  }
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.list}
                  refreshing={isLoading}
                  onRefresh={() => loadConversations({ showLoader: true })}
                />
              )}
            </LiquidGlass>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: SCREEN_BACKGROUND },
  backdrop: { flex: 1, backgroundColor: SCREEN_BACKGROUND },
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 30 },
  searchBox: {
    height: 48,
    marginHorizontal: 24,
    marginBottom: 16,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 24,
  },
  searchInput: { flex: 1, height: "100%", marginLeft: 10, color: "#1A1A1A", fontSize: 18 },
  createButton: { alignSelf: "flex-end", padding: 12 },
  createLabel: { color: "#007CB5", fontSize: 16, fontWeight: "600" },
  listPanel: { flex: 1, marginBottom: 14, borderRadius: 48, paddingHorizontal: 25 },
  list: { paddingTop: 54, paddingBottom: 30 },
  loader: { marginTop: 40 },
  error: { textAlign: "center", color: "#B42318", marginTop: 40 },
  empty: { paddingTop: 40, textAlign: "center", color: "#6B6B6B", fontSize: 15 },
});
