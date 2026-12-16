import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SEMANTIC } from "../../constants/theme/color";
import {
  getLikeCount,
  getMyLike,
  likePost,
  listComments,
  unlikePost,
} from "../../services/api/community/communityApi";
import { Action, Icon } from "./CommunityUI";

export async function changePostLike(nextLiked, ...request) {
  try {
    await (nextLiked ? likePost : unlikePost)(...request);
  } catch (error) {
    if (error.status !== (nextLiked ? 409 : 404)) throw error;
  }
}

export function PostLikeButton({ liked, count, missingCount, disabled, onChange, style }) {
  const cancelUnknown = liked === undefined ? () => onChange(false) : undefined;
  return (
    <Action
      label={`${liked ? "좋아요 취소" : "좋아요 추가"}, ${count == null ? "개수 미확인" : `${count}개`}`}
      disabled={disabled}
      selected={liked}
      onPress={() => onChange(!liked)}
      onLongPress={cancelUnknown}
      accessibilityHint={
        cancelUnknown ? "내 상태를 모르면 길게 눌러 좋아요를 취소할 수 있습니다." : undefined
      }
      accessibilityActions={
        cancelUnknown ? [{ name: "cancelLike", label: "좋아요 취소" }] : undefined
      }
      onAccessibilityAction={
        cancelUnknown
          ? ({ nativeEvent }) => {
              if (nativeEvent.actionName === "cancelLike" && !disabled) cancelUnknown();
            }
          : undefined
      }
      style={[styles.reaction, style]}
    >
      <Icon
        name={liked ? "heart" : "heart-outline"}
        size={23}
        color={liked ? "#D32F2F" : "#202020"}
      />
      <Text accessibilityLiveRegion="polite" style={styles.count}>
        {count ?? missingCount}
      </Text>
    </Action>
  );
}

export default function PostReactions({ post, token, liked, onLikeChange, onCountsChange }) {
  const { id, likesCount, commentsCount } = post;
  const [reaction, setReaction] = useState({ checking: true });
  const request = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    const scope = { controller, writing: false, likeRevision: 0 };
    const { signal } = controller;
    request.current = scope;
    setReaction({ checking: Boolean(token) });
    const update = patch => {
      if (!signal.aborted) setReaction(current => ({ ...current, ...patch }));
    };
    if (token) {
      getMyLike(id, token, signal)
        .then(confirmed => {
          if (signal.aborted) return;
          update({ liked: confirmed });
          onLikeChange?.(id, confirmed);
        })
        .catch(() => {})
        .finally(() => update({ checking: false }));
      if (commentsCount == null) {
        listComments(id, token, signal)
          .then(comments => update({ commentsCount: comments.length }))
          .catch(() => {});
      }
    }
    return () => controller.abort();
  }, [id, token, commentsCount, onLikeChange]);

  // Updating the feed with a confirmed count should not restart the other reads.
  useEffect(() => {
    if (!token) return;
    if (likesCount != null) {
      setReaction(current =>
        current.likesCount == null ? current : { ...current, likesCount: undefined }
      );
      return;
    }
    const scope = request.current;
    const { signal } = scope.controller;
    const revision = scope.likeRevision;
    let current = true;
    getLikeCount(id, token, signal)
      .then(({ count }) => {
        if (current && !signal.aborted && revision === scope.likeRevision)
          setReaction(previous => ({ ...previous, likesCount: count }));
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [id, token, likesCount, commentsCount, onLikeChange]);

  async function toggle(nextLiked) {
    const scope = request.current;
    if (!token || !scope || scope.writing || scope.controller.signal.aborted) return;
    const { signal } = scope.controller;
    scope.writing = true;
    setReaction(current => ({ ...current, saving: true, error: "" }));
    try {
      await changePostLike(nextLiked, id, token, signal);
      if (signal.aborted) return;
      scope.likeRevision += 1;
      setReaction(current => ({ ...current, liked: nextLiked }));
      onLikeChange?.(id, nextLiked);
      const { count } = await getLikeCount(id, token, signal);
      if (signal.aborted) return;
      setReaction(current => ({ ...current, likesCount: count }));
      onCountsChange?.(id, { likesCount: count });
    } catch (error) {
      if (!signal.aborted) {
        setReaction(current => ({
          ...current,
          error: error.message || "좋아요를 처리하지 못했습니다.",
        }));
      }
    } finally {
      scope.writing = false;
      if (!signal.aborted) setReaction(current => ({ ...current, saving: false }));
    }
  }

  const commentCount = reaction.commentsCount ?? commentsCount;
  return (
    <View>
      <View style={styles.row}>
        <PostLikeButton
          liked={liked ?? reaction.liked}
          count={reaction.likesCount ?? likesCount}
          disabled={!token || reaction.checking || reaction.saving}
          onChange={toggle}
        />
        <View
          accessible
          accessibilityLabel={commentCount == null ? "댓글 개수 미확인" : `댓글 ${commentCount}개`}
          style={styles.reaction}
        >
          <Icon name="chatbubble-outline" size={21} color="#202020" />
          <Text style={styles.count}>{commentCount}</Text>
        </View>
      </View>
      {reaction.error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {reaction.error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  reaction: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 6 },
  count: { color: SEMANTIC.textSecondary, fontSize: 12 },
  error: { color: "#B43C3C", fontSize: 12 },
});
