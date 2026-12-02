import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import ProfileAvatar from "../mypage/ProfileAvatar";
import { SEMANTIC } from "../../constants/theme/color";

export default function PostCard({ post, onOpen }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${post.name}, ${post.category}, ${post.title}, 게시글 보기`}
      onPress={() => onOpen(post.id)}
      style={({ pressed }) => [styles.post, pressed && styles.pressed]}
    >
      <View style={styles.postAuthor}>
        <ProfileAvatar size={24} />
        <Text style={styles.name}>{post.name}</Text>
        <Text style={styles.muted}>{post.time}</Text>
        <Ionicons name="chevron-forward" size={15} color={SEMANTIC.textSecondary} />
      </View>
      {post.imageUrls?.length > 0 &&
        (imageFailed ? (
          <Text style={styles.muted}>사진을 불러오지 못했어요. 상세에서 다시 확인해주세요.</Text>
        ) : (
          <Image
            accessibilityLabel={`${post.title} 사진`}
            source={{ uri: post.imageUrls[0] }}
            contentFit="contain"
            style={styles.postImage}
            onError={() => setImageFailed(true)}
          />
        ))}
      <Text style={styles.postTitle}>{post.title}</Text>
      <Text numberOfLines={6} style={styles.body}>
        {post.body}
      </Text>
      <View style={styles.postActions}>
        <Ionicons name="heart-outline" size={19} color={SEMANTIC.secondary} />
        <Text style={styles.postCount}>{post.likesCount ?? "—"}</Text>
        <Ionicons name="chatbubble-outline" size={18} color={SEMANTIC.secondary} />
        <Text style={styles.postCount}>{post.commentsCount ?? "—"}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  post: {
    marginHorizontal: 24,
    marginBottom: 24,
    padding: 20,
    borderRadius: 28,
    backgroundColor: SEMANTIC.surfaceElevated,
    boxShadow: "1px 4px 6px rgba(0,0,0,0.14)",
  },
  postAuthor: { flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 18 },
  name: { fontSize: 12, fontWeight: "700", color: SEMANTIC.secondary, flex: 1 },
  postTitle: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "600",
    color: SEMANTIC.secondary,
    marginBottom: 6,
  },
  postImage: { width: "100%", aspectRatio: 1, borderRadius: 24, marginBottom: 16 },
  postActions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 18 },
  postCount: { fontSize: 12, color: SEMANTIC.textSecondary, marginRight: 8 },
  body: { fontSize: 13, lineHeight: 20, color: SEMANTIC.secondary },
  muted: { fontSize: 12, lineHeight: 18, color: SEMANTIC.textSecondary },
  pressed: { opacity: 0.7 },
});
