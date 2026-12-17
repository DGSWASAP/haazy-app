import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import CommunityPhoto from "./CommunityPhoto";
import PostReactions from "./PostReactions";
import ProfileAvatar from "../mypage/ProfileAvatar";
import { SEMANTIC } from "../../constants/theme/color";
import { useStartedPost } from "../../hooks/usePostWindow";

export default function PostCard({
  post,
  token,
  liked,
  onOpen,
  onLikeChange,
  onCountsChange,
  near = true,
}) {
  const started = useStartedPost(near);
  return (
    <View style={styles.post}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${post.name}, ${post.category}, ${post.title}, 게시글 보기`}
        onPress={() => onOpen(post.id)}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <View style={styles.postAuthor}>
          <ProfileAvatar size={24} />
          <Text style={styles.name}>{post.name}</Text>
          <Text style={styles.muted}>{post.time}</Text>
          <Ionicons name="chevron-forward" size={15} color={SEMANTIC.textSecondary} />
        </View>
        {post.imageUrls?.length > 0 && (
          <View style={styles.imageSlot}>
            {started && (
              <CommunityPhoto
                key={post.imageUrls[0]}
                path={post.imageUrls[0]}
                postId={post.id}
                label={`${post.title} 사진`}
                style={styles.postImage}
              />
            )}
          </View>
        )}
        <Text style={styles.postTitle}>{post.title}</Text>
        <Text numberOfLines={6} style={styles.body}>
          {post.body}
        </Text>
      </Pressable>
      <PostReactions
        post={post}
        token={started ? token : null}
        liked={liked}
        onLikeChange={onLikeChange}
        onCountsChange={onCountsChange}
      />
    </View>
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
  imageSlot: { width: "100%", aspectRatio: 1, marginBottom: 16, justifyContent: "center" },
  postImage: { width: "100%", height: "100%", borderRadius: 24 },
  body: { fontSize: 13, lineHeight: 20, color: SEMANTIC.secondary },
  muted: { fontSize: 12, lineHeight: 18, color: SEMANTIC.textSecondary },
  pressed: { opacity: 0.7 },
});
