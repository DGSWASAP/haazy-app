import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Image } from "expo-image";
import ProfileAvatar from "../mypage/ProfileAvatar";
import detailStyles from "./detailStyles";
import {
  createComment,
  createReply,
  deleteComment,
  deleteReply,
  getLikeCount,
  getMyLike,
  likePost,
  listComments,
  listReplies,
  unlikePost,
  updateComment,
} from "../../services/api/community/communityApi";
import { Action, Icon } from "./CommunityUI";
export default function PostDetail({
  post,
  token,
  currentUserId,
  liked,
  onLikeChange,
  onProfile,
  onReport,
}) {
  const isAuthor = item =>
    Number.isSafeInteger(currentUserId) && currentUserId > 0 && item?.authorId === currentUserId;
  const [comments, setComments] = useState([]);
  const [commentsComplete, setCommentsComplete] = useState(false);
  const commentCount = commentsComplete ? comments.length : null;
  const [count, setCount] = useState(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const [content, setContent] = useState("");
  const [openCommentId, setOpenCommentId] = useState(null);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [loadingReplies, setLoadingReplies] = useState(false);
  const [editing, setEditing] = useState(null);
  const [readError, setReadError] = useState("");
  const [actionError, setActionError] = useState("");
  const error = actionError || readError;
  const [mutating, setMutating] = useState(false);
  const [loaded, setLoaded] = useState(null);
  const loadingReactions = loaded?.post !== post || loaded?.token !== token;
  const busy = mutating || loadingReactions;
  const [menu, setMenu] = useState(null);
  const pending = useRef(false);
  const input = useRef(null);
  const replyInput = useRef(null);
  useEffect(() => {
    if (mutating || !loadingReactions) return;
    const controller = new AbortController();
    pending.current = true;
    Promise.allSettled([
      listComments(post.id, token, controller.signal),
      getLikeCount(post.id, token, controller.signal),
    ]).then(([commentsResult, likesResult]) => {
      if (controller.signal.aborted) return;
      const commentsLoaded = commentsResult.status === "fulfilled";
      setComments(commentsLoaded ? commentsResult.value : []);
      setCommentsComplete(commentsLoaded);
      setCount(likesResult.status === "fulfilled" ? likesResult.value.count : null);
      const failure = [commentsResult, likesResult].find(result => result.status === "rejected");
      setReadError(failure?.reason?.message ?? "");
      pending.current = false;
      setLoaded({ post, token });
    });
    return () => controller.abort();
  }, [post, token, loadingReactions, mutating]);
  const [likeRead, setLikeRead] = useState(null);
  const checkingLike = likeRead?.post !== post || likeRead?.token !== token;
  useEffect(() => {
    if (mutating || !checkingLike) return;
    const controller = new AbortController();
    getMyLike(post.id, token, controller.signal)
      .then(value => {
        if (!controller.signal.aborted) onLikeChange(value);
      })
      .catch(() => {
        // Older servers lack likes/me. Keep the last confirmed choice, if any.
      })
      .finally(() => {
        if (!controller.signal.aborted) setLikeRead({ post, token });
      });
    return () => controller.abort();
  }, [post, token, checkingLike, mutating, onLikeChange]);
  async function run(task) {
    if (pending.current) return;
    pending.current = true;
    setMutating(true);
    setActionError("");
    setReadError("");
    try {
      await task();
    } catch (e) {
      setActionError(e.message);
    } finally {
      pending.current = false;
      setMutating(false);
    }
  }
  async function refreshComments() {
    setComments(await listComments(post.id, token));
    setCommentsComplete(true);
  }
  async function refreshReplies(commentId) {
    const items = await listReplies(post.id, commentId, token);
    setComments(current => [...current.filter(item => item.parentId !== commentId), ...items]);
  }
  function changeLike(nextLiked) {
    return run(async () => {
      const mutateLike = nextLiked ? likePost : unlikePost;
      try {
        await mutateLike(post.id, token);
      } catch (error) {
        if (error.status !== (nextLiked ? 409 : 404)) throw error;
      }
      onLikeChange(nextLiked);
      setCount(null);
      setCount((await getLikeCount(post.id, token)).count);
    });
  }
  function publish(parent, edit, draft) {
    if (!draft.trim() || draft.length > 1000) return;
    if (edit && !isAuthor(edit.comment)) return;
    return run(async () => {
      if (edit) {
        const updated = await updateComment(post.id, edit.comment.id, draft.trim(), token);
        if (updated?.id === edit.comment.id && typeof updated.content === "string") {
          setComments(current =>
            current.map(item =>
              item.id === updated.id ? { ...item, content: updated.content } : item
            )
          );
        }
        setEditing(null);
      } else {
        const added =
          parent === null
            ? await createComment(post.id, draft.trim(), token)
            : await createReply(post.id, parent, draft.trim(), token);
        if (added?.id != null) {
          setComments(current => [...current.filter(item => item.id !== added.id), added]);
        }
        if (parent === null) setContent("");
        else setReplyDrafts(current => ({ ...current, [parent]: "" }));
      }
      if (parent !== null) await refreshReplies(parent);
      else await refreshComments();
    });
  }
  function toggleReplies(commentId) {
    if (pending.current) return;
    setMenu(null);
    if (openCommentId === commentId) {
      setOpenCommentId(null);
      return;
    }
    setOpenCommentId(commentId);
    return run(async () => {
      setLoadingReplies(true);
      try {
        await refreshReplies(commentId);
      } finally {
        setLoadingReplies(false);
      }
    });
  }
  function remove(comment, parent) {
    if (!isAuthor(comment)) return;
    return run(async () => {
      if (parent !== null) await deleteReply(post.id, parent, comment.id, token);
      else await deleteComment(post.id, comment.id, token);
      // Clear deleted state before refreshing so it stays cleared if the request fails.
      setMenu(null);
      if (editing?.comment.id === comment.id || editing?.parent === comment.id) {
        setEditing(null);
      }
      setComments(current =>
        current.filter(item => item.id !== comment.id && item.parentId !== comment.id)
      );
      if (parent !== null) {
        await refreshReplies(parent);
      } else {
        if (openCommentId === comment.id) setOpenCommentId(null);
        setReplyDrafts(current => ({ ...current, [comment.id]: "" }));
        await refreshComments();
      }
    });
  }

  function composer(parent = null) {
    const isReply = parent !== null;
    const label = isReply ? "대댓글" : "댓글";
    const edit = editing?.parent === parent ? editing : null;
    const draft = edit ? edit.content : isReply ? (replyDrafts[parent] ?? "") : content;

    return (
      <View style={isReply ? detailStyles.replyComposer : detailStyles.composer}>
        {edit && <Text style={detailStyles.meta}>{label} 수정</Text>}
        <View style={detailStyles.composerRow}>
          <TextInput
            ref={isReply ? replyInput : input}
            accessibilityLabel={`${label} 내용`}
            placeholder={`${label}을 남겨주세요`}
            placeholderTextColor="#737373"
            multiline
            maxLength={1000}
            editable={!busy}
            value={draft}
            onChangeText={value => {
              if (edit) setEditing({ ...edit, content: value });
              else if (isReply) setReplyDrafts(current => ({ ...current, [parent]: value }));
              else setContent(value);
            }}
            style={detailStyles.input}
          />
          <Action
            label={`${label} 저장`}
            disabled={busy || !draft.trim()}
            onPress={() => publish(parent, edit, draft)}
          >
            <Icon name="arrow-up-circle" size={32} color="#202020" />
          </Action>
        </View>
        {edit && (
          <Action label={`${label} 수정 취소`} disabled={busy} onPress={() => setEditing(null)}>
            <Text style={detailStyles.meta}>취소</Text>
          </Action>
        )}
      </View>
    );
  }

  function commentMenu(comment, parent, menuOpen) {
    return (
      <>
        <Action
          label="댓글 더보기"
          disabled={busy}
          selected={menuOpen}
          style={detailStyles.commentMenuButton}
          onPress={() => setMenu(menuOpen ? null : { id: comment.id, parent })}
        >
          <Icon name="ellipsis-horizontal" color="#737373" />
        </Action>
        {menuOpen &&
          (menu.confirming ? (
            <View style={detailStyles.commentConfirmation}>
              <Text>댓글을 삭제할까요?</Text>
              <View style={detailStyles.commentMenu}>
                <Action label="댓글 삭제 취소" disabled={busy} onPress={() => setMenu(null)}>
                  <Text style={detailStyles.meta}>취소</Text>
                </Action>
                <Action
                  label="댓글 삭제 확인"
                  disabled={busy}
                  onPress={() => remove(comment, parent)}
                >
                  <Text style={detailStyles.deleteAction}>삭제 확인</Text>
                </Action>
              </View>
            </View>
          ) : (
            <View style={detailStyles.commentMenu}>
              <Action
                label="댓글 수정"
                disabled={busy}
                onPress={() => {
                  setMenu(null);
                  setEditing({ comment, parent, content: comment.content });
                  (parent === null ? input : replyInput).current?.focus();
                }}
              >
                <Text style={detailStyles.meta}>수정</Text>
              </Action>
              <Action
                label="댓글 삭제"
                disabled={busy}
                onPress={() => setMenu({ ...menu, confirming: true })}
              >
                <Text style={detailStyles.deleteAction}>삭제</Text>
              </Action>
            </View>
          ))}
      </>
    );
  }

  function row(comment, parent) {
    const isReply = parent !== null;
    const expanded = !isReply && openCommentId === comment.id;
    const replies = expanded ? comments.filter(item => item.parentId === comment.id) : [];
    const ownComment = isAuthor(comment);
    const menuOpen = menu?.id === comment.id && menu.parent === parent;
    const name =
      comment.authorNickname ||
      comment.author?.nickname ||
      comment.nickname ||
      comment.authorName ||
      comment.author?.name ||
      `사용자 ${comment.authorId}`;
    const body = (
      <>
        <Text style={[detailStyles.commentName, ownComment && detailStyles.commentNameWithMenu]}>
          {name}
        </Text>
        <View style={detailStyles.commentMessage}>
          <Text style={detailStyles.commentText}>{comment.content}</Text>
          {!isReply && (
            <Icon name={expanded ? "chevron-up" : "chevron-down"} size={16} color="#737373" />
          )}
        </View>
      </>
    );
    return (
      <View key={comment.id} style={isReply ? detailStyles.reply : detailStyles.comment}>
        <View style={detailStyles.bubble}>
          <View style={[detailStyles.commentAvatar, isReply && detailStyles.replyAvatar]}>
            {Number.isSafeInteger(comment.authorId) && comment.authorId > 0 && onProfile ? (
              <Action label="댓글 작성자 프로필" onPress={() => onProfile(comment.authorId)}>
                <ProfileAvatar size={36} />
              </Action>
            ) : (
              <ProfileAvatar size={36} />
            )}
          </View>
          {isReply ? (
            <View style={detailStyles.commentBody}>{body}</View>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${name}, ${comment.content}`}
              accessibilityHint={expanded ? "대댓글 접기" : "대댓글 목록과 입력창 열기"}
              accessibilityState={{ expanded, disabled: busy }}
              disabled={busy}
              onPress={() => toggleReplies(comment.id)}
              style={({ pressed }) => [
                detailStyles.commentBody,
                pressed && detailStyles.commentPressed,
              ]}
            >
              {body}
            </Pressable>
          )}
          {ownComment && commentMenu(comment, parent, menuOpen)}
          {!ownComment && onReport ? (
            <Action
              label="댓글 신고"
              disabled={busy}
              onPress={() => onReport("COMMUNITY_COMMENT", comment.id)}
            >
              <Text style={detailStyles.meta}>신고</Text>
            </Action>
          ) : null}
        </View>
        {expanded && (
          <>
            {replies.map(item => row(item, comment.id))}
            {loadingReplies && replies.length === 0 && (
              <ActivityIndicator accessibilityLabel="대댓글 불러오는 중" color="#737373" />
            )}
            {composer(comment.id)}
          </>
        )}
      </View>
    );
  }
  return (
    <View style={[detailStyles.detail, { paddingBottom: footerHeight }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={detailStyles.content}>
        <View style={detailStyles.author}>
          {Number.isSafeInteger(post.authorId) && post.authorId > 0 && onProfile ? (
            <Action label="게시글 작성자 프로필" onPress={() => onProfile(post.authorId)}>
              <ProfileAvatar size={40} />
            </Action>
          ) : (
            <ProfileAvatar size={40} />
          )}
          <View style={{ flex: 1 }}>
            <Text style={detailStyles.name}>{post.name}</Text>
            <Text style={detailStyles.date}>{post.time}</Text>
          </View>
        </View>
        {!!post.imageUrls?.length && (
          <View style={detailStyles.photos}>
            {post.imageUrls.map((uri, index) => (
              <PostPhoto key={`${uri}-${index}`} uri={uri} index={index} />
            ))}
          </View>
        )}
        <View style={detailStyles.article}>
          <View style={detailStyles.stats}>
            {liked === undefined ? (
              <>
                <Text style={detailStyles.meta}>
                  {checkingLike ? "내 좋아요 확인 중" : "내 좋아요 미확인"} · 좋아요 {count ?? "—"}
                  개
                </Text>
                {!checkingLike && (
                  <>
                    <Action label="좋아요 추가" disabled={busy} onPress={() => changeLike(true)}>
                      <Text>좋아요 추가</Text>
                    </Action>
                    <Action label="좋아요 취소" disabled={busy} onPress={() => changeLike(false)}>
                      <Text>좋아요 취소</Text>
                    </Action>
                  </>
                )}
              </>
            ) : (
              <Action
                label={`${liked ? "좋아요 취소" : "좋아요 추가"}, ${count == null ? "개수 미확인" : `${count}개`}`}
                disabled={busy || checkingLike}
                selected={liked}
                onPress={() => changeLike(!liked)}
                style={detailStyles.stat}
              >
                <Icon
                  name={liked ? "heart" : "heart-outline"}
                  size={23}
                  color={liked ? "#D32F2F" : "#202020"}
                />
                <Text accessibilityLiveRegion="polite" style={detailStyles.meta}>
                  {count ?? "—"}
                </Text>
              </Action>
            )}
            <Action
              label={`댓글 작성으로 이동, ${commentCount == null ? "개수 미확인" : `${commentCount}개`}`}
              disabled={busy}
              style={detailStyles.stat}
              onPress={() => {
                setMenu(null);
                setOpenCommentId(null);
                if (editing?.parent === null) setEditing(null);
                input.current?.focus();
              }}
            >
              <Icon name="chatbubble-outline" size={21} color="#202020" />
              <Text accessibilityLiveRegion="polite" style={detailStyles.meta}>
                {commentCount ?? "—"}
              </Text>
            </Action>
          </View>
          {!!post.title && (
            <Text accessibilityRole="header" style={detailStyles.title}>
              {post.title}
            </Text>
          )}
          <Text style={detailStyles.body}>{post.body}</Text>
        </View>
        <View accessibilityLabel="댓글" style={detailStyles.comments}>
          {loadingReactions ? (
            <ActivityIndicator accessibilityLabel="댓글 불러오는 중" color="#737373" />
          ) : commentCount === 0 && !error ? (
            <Text style={detailStyles.empty}>첫 댓글을 남겨보세요.</Text>
          ) : null}
          {comments.filter(item => item.parentId == null).map(item => row(item, null))}
        </View>
      </ScrollView>
      <View
        style={detailStyles.footer}
        onLayout={event => setFooterHeight(event.nativeEvent.layout.height)}
      >
        {composer()}
        {error ? (
          <Text accessibilityRole="alert" style={detailStyles.error}>
            {error}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function PostPhoto({ uri, index }) {
  const [ratio, setRatio] = useState(1);
  const [failed, setFailed] = useState(false);
  return (
    <View style={detailStyles.photoCard}>
      {failed ? (
        <View>
          <Text accessibilityRole="alert" style={detailStyles.photoError}>
            사진을 불러오지 못했습니다.
          </Text>
          <Action label={`게시글 사진 ${index + 1} 다시 불러오기`} onPress={() => setFailed(false)}>
            <Text style={detailStyles.meta}>다시 불러오기</Text>
          </Action>
        </View>
      ) : (
        <Image
          source={{ uri }}
          accessibilityLabel={`게시글 사진 ${index + 1}`}
          accessible
          contentFit="contain"
          style={[detailStyles.photo, { aspectRatio: ratio }]}
          onLoad={({ source }) => {
            if (source.width > 0 && source.height > 0) setRatio(source.width / source.height);
          }}
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}
