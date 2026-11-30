import SubPageHeader from "@components/mypage/SubPageHeader";
import { PALETTE, SEMANTIC } from "@constants/theme/color";
import { Ionicons } from "@expo/vector-icons";
import { ROUTES } from "@routes/routes";
import { deletePost } from "@services/api/community/communityApi";
import { getMyPosts } from "@services/api/mypageApi";
import { getAccessToken } from "@services/session";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function MyPost() {
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState("전체");
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const pending = useRef(null);
  const [selectedPost, setSelectedPost] = useState(null);

  const loadPosts = useCallback(() => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setError(null);

    getAccessToken()
      .then(token => getMyPosts(token, controller.signal))
      .then(data => {
        if (!controller.signal.aborted) setPosts(data);
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadPosts();
      return () => pending.current?.abort();
    }, [loadPosts])
  );

  const handleDeletePost = post => {
    const doDelete = async () => {
      try {
        const token = await getAccessToken();
        await deletePost(post.id, token);
        setPosts(prev => prev.filter(p => p.id !== post.id));
        setSelectedPost(current => (current?.id === post.id ? null : current));
        Alert.alert("삭제 완료", "게시글이 삭제되었습니다.");
      } catch {
        Alert.alert("오류", "게시글 삭제에 실패했습니다.");
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm("정말 이 게시글을 삭제하시겠습니까?")) {
        doDelete();
      }
    } else {
      Alert.alert("게시글 삭제", "이 게시글을 정말 삭제하시겠습니까?", [
        { text: "취소", style: "cancel" },
        { text: "삭제", style: "destructive", onPress: doDelete },
      ]);
    }
  };

  const filteredPosts = posts.filter(post => {
    if (selectedCategory === "전체") return true;
    return post.category === selectedCategory;
  });

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <SubPageHeader title="내 게시글" />

      {/* 카테고리 필터 칩 */}
      <View style={styles.categoryRow}>
        {["전체", ...new Set(posts.map(post => post.category).filter(Boolean))].map(cat => {
          const isSelected = selectedCategory === cat;
          return (
            <Pressable
              key={cat}
              accessibilityRole="tab"
              accessibilityLabel={cat}
              onPress={() => setSelectedCategory(cat)}
              style={[styles.catChip, isSelected && styles.catChipActive]}
            >
              <Text style={[styles.catChipText, isSelected && styles.catChipTextActive]}>
                {cat}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={PALETTE.green} />
          <Text style={styles.loadingText}>게시글을 불러오는 중...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Text accessibilityRole="alert">게시글을 불러오지 못했습니다.</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="내 게시글 다시 불러오기"
            onPress={loadPosts}
          >
            <Text>다시 시도</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredPosts}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => setSelectedPost(item)}
              style={({ pressed }) => [styles.postCard, pressed && styles.cardPressed]}
            >
              <View style={styles.cardHeader}>
                <View style={styles.catBadge}>
                  <Text style={styles.catBadgeText}>{item.category || "일반"}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="게시글 삭제"
                  onPress={() => handleDeletePost(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={styles.deleteButton}
                >
                  <Ionicons name="trash-outline" size={16} color="#94A3B8" />
                </Pressable>
              </View>

              <Text style={styles.postTitle}>{item.title}</Text>
              <Text style={styles.postSnippet} numberOfLines={2}>
                {item.body}
              </Text>

              <View style={styles.cardFooter}>
                <Text style={styles.postDate}>{item.time || "최근"}</Text>
                <View style={styles.engagementRow}>
                  <View style={styles.engagementItem}>
                    <Ionicons name="heart-outline" size={14} color="#64748B" />
                    <Text style={styles.engagementText}>{item.likesCount ?? "—"}</Text>
                  </View>
                  <View style={styles.engagementItem}>
                    <Ionicons name="chatbubble-outline" size={14} color="#64748B" />
                    <Text style={styles.engagementText}>{item.commentsCount ?? "—"}</Text>
                  </View>
                </View>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="document-text-outline" size={56} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>작성한 게시글이 없습니다.</Text>
              <Text style={styles.emptySubtitle}>
                캠퍼스 커뮤니티에 질문이나 유용한 정보를 남겨보세요!
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.navigate(ROUTES.HOME)}
                style={styles.writeButton}
              >
                <Text style={styles.writeButtonText}>게시글 작성하러 가기</Text>
              </Pressable>
            </View>
          }
        />
      )}

      {/* 게시글 상세 팝업 모달 */}
      <Modal
        visible={Boolean(selectedPost)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedPost(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.catBadge}>
                <Text style={styles.catBadgeText}>{selectedPost?.category || "일반"}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => setSelectedPost(null)}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={22} color="#111111" />
              </Pressable>
            </View>

            <Text style={styles.modalTitle}>{selectedPost?.title}</Text>
            <Text style={styles.modalDate}>{selectedPost?.time}</Text>

            <View style={styles.modalDivider} />

            <Text style={styles.modalBody}>{selectedPost?.body}</Text>

            <View style={styles.modalFooter}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  const postId = selectedPost?.id;
                  if (postId == null) return;
                  setSelectedPost(null);
                  router.push({ pathname: ROUTES.HOME, params: { postId } });
                }}
                style={styles.communityLinkBtn}
              >
                <Text style={styles.communityLinkText}>커뮤니티에서 보기</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: SEMANTIC.background,
  },
  categoryRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  catChipActive: {
    backgroundColor: "#111111",
    borderColor: "#111111",
  },
  catChipText: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "500",
  },
  catChipTextActive: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 110,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  postCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.04)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 10,
    elevation: 1,
  },
  cardPressed: {
    opacity: 0.8,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  catBadge: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  catBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
  deleteButton: {
    padding: 4,
  },
  postTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1E293B",
    marginBottom: 6,
  },
  postSnippet: {
    fontSize: 13,
    lineHeight: 19,
    color: "#64748B",
    marginBottom: 12,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  postDate: {
    fontSize: 12,
    color: "#94A3B8",
  },
  engagementRow: {
    flexDirection: "row",
    gap: 12,
  },
  engagementItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  engagementText: {
    fontSize: 12,
    color: "#64748B",
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 80,
  },
  loadingText: {
    fontSize: 14,
    color: "#94A3B8",
    marginTop: 12,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1E293B",
    marginTop: 14,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#94A3B8",
    marginTop: 6,
    textAlign: "center",
  },
  writeButton: {
    marginTop: 20,
    backgroundColor: PALETTE.green,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  writeButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalContent: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 22,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  closeBtn: {
    padding: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111111",
    marginTop: 12,
  },
  modalDate: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 4,
  },
  modalDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 14,
  },
  modalBody: {
    fontSize: 14,
    lineHeight: 22,
    color: "#334155",
    marginBottom: 20,
  },
  modalFooter: {
    alignItems: "flex-end",
  },
  communityLinkBtn: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  communityLinkText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1E293B",
  },
});
