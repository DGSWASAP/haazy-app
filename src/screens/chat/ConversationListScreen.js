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
import { useRouter } from "expo-router";
import { fetchConversations } from "../../services/api/chat/chatApi";
import { openNotificationSettings } from "../../services/notificationSettings";
import { ROUTES } from "../../routes/routes";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import ConversationRow from "../../components/chat/ConversationRow";
import ChatManagementForm from "./ChatManagementForm";

const REFRESH_INTERVAL_MS = 15000;
const SCREEN_BACKGROUND = "#F2F2F2";

export default function ConversationListScreen({ onSelectConversation }) {
  const router = useRouter();
  const listRef = useRef(null);
  const [conversations, setConversations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [showRoomSettings, setShowRoomSettings] = useState(false);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [requiresListReview, setRequiresListReview] = useState(false);
  const creationPending = useRef(false);
  const active = useRef(false);
  const pending = useRef(null);

  const onCreationPendingChange = useCallback(value => {
    creationPending.current = value;
    setIsCreatingRoom(value);
  }, []);
  const onCreationUncertain = useCallback(() => setRequiresListReview(true), []);

  const loadConversations = useCallback(async ({ showLoader = false, force = false } = {}) => {
    if (!active.current || (pending.current && !force)) return false;
    if (force) pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    if (showLoader) setIsLoading(true);
    try {
      const data = await fetchConversations({ signal: controller.signal });
      if (controller.signal.aborted) return false;
      setConversations(data);
      setError(null);
      return true;
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message);
      return false;
    } finally {
      if (pending.current === controller && !controller.signal.aborted) {
        pending.current = null;
        setIsLoading(false);
      }
    }
  }, []);

  const reviewRooms = useCallback(async () => {
    if (!(await loadConversations({ showLoader: true, force: true })) || !active.current)
      return false;
    setSearchQuery("");
    setRequiresListReview(false);
    setCreating(false);
    return true;
  }, [loadConversations]);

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
        `${conversation.name} ${conversation.lastMessage || ""}`
          .toLocaleLowerCase()
          .includes(normalizedQuery)
      )
    : conversations;
  return (
    <SafeAreaView
      edges={{ top: "off", right: "additive", bottom: "additive", left: "additive" }}
      style={styles.safeArea}
    >
      <StatusBar style="dark" backgroundColor={SCREEN_BACKGROUND} translucent={false} />
      <View style={styles.backdrop}>
        <View style={styles.content}>
          <View style={styles.toolbar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="알림 설정"
              onPress={openNotificationSettings}
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
            >
              <Ionicons name="notifications" size={24} color="#484848" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="설정"
              disabled={isCreatingRoom}
              accessibilityHint="채팅방별 설정 버튼을 표시하거나 숨깁니다"
              accessibilityState={{ expanded: showRoomSettings, disabled: isCreatingRoom }}
              onPress={() => {
                if (creationPending.current) return;
                setCreating(false);
                setShowRoomSettings(value => !value);
              }}
              style={({ pressed }) => [
                styles.iconButton,
                (pressed || isCreatingRoom) && styles.pressed,
              ]}
            >
              <Ionicons name="settings-sharp" size={23} color="#484848" />
            </Pressable>
          </View>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={24} color="#606060" />
            <TextInput
              accessibilityLabel="대화 검색"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="검색"
              placeholderTextColor="#6B6B6B"
              returnKeyType="search"
              style={styles.searchInput}
            />
            {!!searchQuery && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="검색어 지우기"
                onPress={() => setSearchQuery("")}
                style={styles.clearButton}
              >
                <Ionicons name="close-circle" size={20} color="#606060" />
              </Pressable>
            )}
          </View>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {creating ? "새 채팅방" : "메시지"}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={creating ? "채팅방 만들기 닫기" : "새 채팅방 만들기"}
              disabled={isCreatingRoom}
              accessibilityState={{ expanded: creating, disabled: isCreatingRoom }}
              onPress={() => {
                if (!creationPending.current) setCreating(value => !value);
              }}
              style={({ pressed }) => [
                styles.iconButton,
                (pressed || isCreatingRoom) && styles.pressed,
              ]}
            >
              <Ionicons
                name={creating ? "close-outline" : "add-outline"}
                size={24}
                color="#555555"
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="전체 메시지 보기"
              disabled={isCreatingRoom}
              accessibilityState={{ disabled: isCreatingRoom }}
              onPress={() => {
                if (creationPending.current) return;
                setSearchQuery("");
                setCreating(false);
                listRef.current?.scrollToOffset({ offset: 0, animated: true });
                loadConversations();
              }}
              style={({ pressed }) => [
                styles.showAll,
                (pressed || isCreatingRoom) && styles.pressed,
              ]}
            >
              <Text style={styles.showAllLabel}>전체</Text>
              <Ionicons name="chevron-forward" size={20} color="#555555" />
            </Pressable>
          </View>
          {creating ? (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
              contentContainerStyle={styles.form}
            >
              <ChatManagementForm
                onPendingChange={onCreationPendingChange}
                onUncertainResult={onCreationUncertain}
                requiresListReview={requiresListReview}
                onReviewRooms={reviewRooms}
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
            <View style={styles.listPanel}>
              {isLoading && !conversations.length && (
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
              {(!isLoading || !!conversations.length) && (
                <FlatList
                  ref={listRef}
                  data={visibleConversations}
                  keyExtractor={item => item.id}
                  renderItem={({ item }) => (
                    <ConversationRow
                      conversation={item}
                      onPress={() => onSelectConversation?.(item)}
                      onOpenSettings={
                        showRoomSettings
                          ? () =>
                              router.push({
                                pathname: ROUTES.CONVERSATION_INFO,
                                params: { conversationId: item.id },
                              })
                          : undefined
                      }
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
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: SCREEN_BACKGROUND },
  backdrop: { flex: 1, backgroundColor: SCREEN_BACKGROUND },
  content: { flex: 1 },
  toolbar: {
    height: 60,
    paddingHorizontal: 4,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.55 },
  searchBox: {
    height: 48,
    marginTop: 14,
    marginHorizontal: 16,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 24,
    backgroundColor: "#E8E8E8",
  },
  searchInput: { flex: 1, height: "100%", marginLeft: 10, color: "#1A1A1A", fontSize: 18 },
  clearButton: {
    width: 40,
    height: 44,
    marginRight: -16,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeader: {
    marginTop: 24,
    paddingLeft: 24,
    paddingRight: 16,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
  },
  sectionTitle: { flex: 1, fontSize: 20, color: "#111111" },
  showAll: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 3 },
  showAllLabel: { fontSize: 16, color: "#555555" },
  listPanel: { flex: 1 },
  list: { paddingHorizontal: 32, paddingBottom: 100, flexGrow: 1 },
  form: { paddingHorizontal: 24, paddingBottom: 100 },
  loader: { marginTop: 40 },
  error: { textAlign: "center", color: "#B42318", marginTop: 40 },
  empty: { paddingTop: 40, textAlign: "center", color: "#6B6B6B", fontSize: 15 },
});
