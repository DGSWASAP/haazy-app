import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { IMAGES } from "../../constants/images";
import { LOST_TYPES } from "../../constants/lostFound";
import { SEMANTIC } from "../../constants/theme/color";
import useScopedRead from "../../hooks/useScopedRead";
import { ROUTES } from "../../routes/routes";
import { getLikeCount, getPost, listComments } from "../../services/api/community/communityApi";
import { getErrand, getErrandPhotos } from "../../services/api/errand/errandApi";
import { getLostItem } from "../../services/api/lostFound/lostFoundApi";
import CommunityPhoto from "../community/CommunityPhoto";
import { ErrandPhoto } from "../errand/ErrandPhoto";
import { useAuthorProfile } from "../errand/useAuthorProfile";
import LostPhoto from "../lostFound/LostPhoto";
import ProfileAvatar from "../mypage/ProfileAvatar";

const readPost = {
  [ROUTES.HOME]: getPost,
  [ROUTES.ERRAND_DETAIL]: getErrand,
  [ROUTES.LOST_FOUND_DETAIL]: getLostItem,
};

export default function SharedPostCard({ shared }) {
  const read = useScopedRead();
  const { pathname, params } = shared.href;
  const postId = params.postId ?? params.id;
  const community = pathname === ROUTES.HOME;
  const errand = pathname === ROUTES.ERRAND_DETAIL;
  const [preview, setPreview] = useState(null);
  const current = preview?.pathname === pathname && preview.postId === postId ? preview : null;
  const post = current?.post;
  const author = useAuthorProfile(community ? null : (post?.requesterId ?? post?.authorId));

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      const { signal } = controller;
      setPreview(null);
      async function load() {
        let post;
        try {
          post = await read("post:" + pathname + ":" + postId, signal, sharedSignal =>
            readPost[pathname](postId, undefined, sharedSignal)
          );
          if (String(post.id) !== postId) throw new Error("다른 게시글의 응답을 받았습니다.");
        } catch {
          if (!signal.aborted) setPreview({ pathname, postId, post: null });
          return;
        }
        if (signal.aborted) return;
        setPreview({ pathname, postId, post });
        if (!community || (post.likesCount != null && post.commentsCount != null)) return;
        const [likes, comments] = await Promise.allSettled([
          post.likesCount ??
            read("likes:" + postId, signal, sharedSignal =>
              getLikeCount(postId, undefined, sharedSignal).then(result => result.count)
            ),
          post.commentsCount ??
            read("comments:" + postId, signal, sharedSignal =>
              listComments(postId, undefined, sharedSignal).then(result =>
                Array.isArray(result) ? result.length : undefined
              )
            ),
        ]);
        if (!signal.aborted)
          setPreview({
            pathname,
            postId,
            post: {
              ...post,
              likesCount: likes.value,
              commentsCount: comments.value,
            },
          });
      }
      void load();
      return () => controller.abort();
    }, [community, pathname, postId, read])
  );

  const photo = errand ? getErrandPhotos(post)[0] : post?.photos?.[0];
  const communityPhoto = post?.imageUrls?.[0];
  const name = community ? post?.name : author?.nickname;
  const reward = errand
    ? post && `${post.price.toLocaleString("ko-KR")}P`
    : LOST_TYPES.find(({ value }) => value === post?.type)?.label;

  return (
    <View style={styles.card}>
      <View style={styles.cover}>
        {communityPhoto ? (
          <CommunityPhoto path={communityPhoto} postId={postId} style={styles.image} thumbnail />
        ) : photo && errand ? (
          <ErrandPhoto
            photo={photo}
            style={styles.image}
            fallbackSource={IMAGES.LOGO}
            accessibilityLabel=""
          />
        ) : photo ? (
          <LostPhoto itemId={postId} photo={photo} thumbnailStyle={styles.image} />
        ) : (
          <Image
            source={IMAGES.LOGO}
            accessible={false}
            style={styles.image}
            resizeMode="contain"
          />
        )}
      </View>
      <View style={styles.details}>
        <Text numberOfLines={2} style={styles.title}>
          {post?.title || shared.title}
        </Text>
        {post ? (
          <View style={styles.footer}>
            <ProfileAvatar avatarId={author?.avatarId} size={23} />
            <Text numberOfLines={1} style={styles.author}>
              {typeof name === "string" && name ? name : "작성자"}
            </Text>
            {community ? (
              <>
                <Reaction icon="heart-outline" label="좋아요" count={post.likesCount} />
                <Reaction icon="chatbubble-outline" label="댓글" count={post.commentsCount} />
              </>
            ) : (
              <Text style={styles.reward}>{reward}</Text>
            )}
          </View>
        ) : (
          <Text accessibilityLiveRegion="polite" style={styles.status}>
            {current ? "게시글 정보를 불러오지 못했어요." : `${shared.board} 게시글 불러오는 중`}
          </Text>
        )}
      </View>
    </View>
  );
}

function Reaction({ icon, label, count }) {
  const known = Number.isSafeInteger(count) && count >= 0;
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${known ? `${count}개` : "개수 미확인"}`}
      style={styles.reaction}
    >
      <Ionicons name={icon} size={14} color={SEMANTIC.textPrimary} />
      <Text style={styles.count}>{known ? count : "—"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 238,
    maxWidth: "100%",
    borderRadius: 26,
    padding: 14,
    gap: 12,
    backgroundColor: SEMANTIC.surfaceElevated,
  },
  cover: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 19,
    backgroundColor: "#FAF9F6",
    boxShadow: "0 4px 9px rgba(0, 0, 0, 0.12)",
  },
  image: { width: "100%", height: "100%", borderRadius: 19 },
  details: { paddingHorizontal: 8, paddingBottom: 4, gap: 11 },
  title: { fontSize: 17, fontWeight: "700", color: SEMANTIC.textPrimary },
  footer: { minHeight: 24, flexDirection: "row", alignItems: "center", gap: 6 },
  author: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: "600", color: SEMANTIC.textPrimary },
  reaction: { flexDirection: "row", alignItems: "center", gap: 3 },
  count: { fontSize: 12, color: SEMANTIC.textPrimary },
  reward: { fontSize: 13, fontWeight: "700", color: SEMANTIC.primaryDark },
  status: { fontSize: 12, minHeight: 24, color: SEMANTIC.textSecondary },
});
