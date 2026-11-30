import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TextInput, View } from "react-native";
import { Image } from "expo-image";
import ProfileAvatar from "../mypage/ProfileAvatar";
import detailStyles from "./detailStyles";
import {
  createComment,
  createReply,
  deleteComment,
  deleteReply,
  getLikeCount,
  likePost,
  listComments,
  listReplies,
  unlikePost,
  updateComment,
} from "../../services/api/community/communityApi";
import { Action, Icon } from "./CommunityUI";
export default function PostDetail({ post, token, currentUserId, onProfile }) {
  const isAuthor = item =>
    Number.isSafeInteger(currentUserId) && currentUserId > 0 && item?.authorId === currentUserId;
  const [comments, setComments] = useState([]);
  const [replies, setReplies] = useState({});
  const [count, setCount] = useState(null);
  const [content, setContent] = useState("");
  const [target, setTarget] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [mutating, setMutating] = useState(false);
  const [loaded, setLoaded] = useState(null);
  const busy = mutating || loaded?.postId !== post.id || loaded?.token !== token;
  const [confirm, setConfirm] = useState(null);
  const pending = useRef(false);
  const input = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    pending.current = true;
    Promise.all([
      listComments(post.id, token, controller.signal),
      getLikeCount(post.id, token, controller.signal),
    ])
      .then(([items, result]) => {
        if (!controller.signal.aborted) {
          setComments(items);
          setCount(result.count);
        }
      })
      .catch(e => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          pending.current = false;
          setLoaded({ postId: post.id, token });
        }
      });
    return () => controller.abort();
  }, [post.id, token]);
  async function run(task) {
    if (pending.current) return;
    pending.current = true;
    setMutating(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(e.message);
    } finally {
      pending.current = false;
      setMutating(false);
    }
  }
  function publish() {
    if (!content.trim() || content.length > 1000) return;
    if (editing && !isAuthor(editing)) return;
    return run(async () => {
      if (editing) await updateComment(post.id, editing.id, content.trim(), token);
      else if (target) await createReply(post.id, target, content.trim(), token);
      else await createComment(post.id, content.trim(), token);
      setContent("");
      setEditing(null);
      if (target) {
        const items = await listReplies(post.id, target, token);
        setReplies(current => ({ ...current, [target]: items }));
      } else setComments(await listComments(post.id, token));
    });
  }
  function loadReplies(commentId) {
    return run(async () => {
      const items = await listReplies(post.id, commentId, token);
      setReplies(current => ({ ...current, [commentId]: items }));
    });
  }
  function remove() {
    if (!isAuthor(confirm?.comment)) return;
    return run(async () => {
      const { comment, parent } = confirm;
      if (parent) await deleteReply(post.id, parent, comment.id, token);
      else await deleteComment(post.id, comment.id, token);
      // Clear deleted state before refreshing; a failed refresh must not leave a stale target.
      setConfirm(null);
      if (editing?.id === comment.id || (!parent && target === comment.id)) {
        setEditing(null);
        setTarget(null);
        setContent("");
      }
      if (parent) {
        setReplies(current => ({
          ...current,
          [parent]: current[parent]?.filter(item => item.id !== comment.id),
        }));
        const items = await listReplies(post.id, parent, token);
        setReplies(current => ({ ...current, [parent]: items }));
      } else {
        setComments(current => current.filter(item => item.id !== comment.id));
        setReplies(current => {
          const next = { ...current };
          delete next[comment.id];
          return next;
        });
        setComments(await listComments(post.id, token));
      }
    });
  }
  function row(comment, parent) {
    const name =
      comment.authorNickname ||
      comment.author?.nickname ||
      comment.nickname ||
      comment.authorName ||
      comment.author?.name ||
      `사용자 ${comment.authorId}`;
    return (
      <View key={comment.id} style={parent ? detailStyles.reply : detailStyles.comment}>
        <View style={detailStyles.bubble}>
          <View style={[detailStyles.commentAvatar, parent && detailStyles.replyAvatar]}>
            {Number.isSafeInteger(comment.authorId) && comment.authorId > 0 && onProfile ? (
              <Action label="댓글 작성자 프로필" onPress={() => onProfile(comment.authorId)}>
                <ProfileAvatar size={36} />
              </Action>
            ) : (
              <ProfileAvatar size={36} />
            )}
          </View>
          <Text style={detailStyles.commentName}>{name}</Text>
          <Text style={detailStyles.commentText}>{comment.content}</Text>
          <View style={detailStyles.commentActions}>
            {!parent && (
              <>
                <Action label="답글 보기" disabled={busy} onPress={() => loadReplies(comment.id)}>
                  <Text style={detailStyles.meta}>답글 보기</Text>
                </Action>
                <Action
                  label="답글 작성"
                  disabled={busy}
                  onPress={() => {
                    setTarget(comment.id);
                    setEditing(null);
                    setContent("");
                    input.current?.focus();
                  }}
                >
                  <Text style={detailStyles.meta}>답글</Text>
                </Action>
              </>
            )}
            {isAuthor(comment) && (
              <>
                <Action
                  label="댓글 수정"
                  disabled={busy}
                  onPress={() => {
                    setEditing(comment);
                    setTarget(parent || null);
                    setContent(comment.content);
                    input.current?.focus();
                  }}
                >
                  <Text style={detailStyles.meta}>수정</Text>
                </Action>
                <Action
                  label="댓글 삭제"
                  disabled={busy}
                  onPress={() => setConfirm({ comment, parent })}
                >
                  <Text style={detailStyles.meta}>삭제</Text>
                </Action>
              </>
            )}
          </View>
        </View>
        {!parent && replies[comment.id]?.map(item => row(item, comment.id))}
      </View>
    );
  }
  return (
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
          <Action
            label="좋아요 추가"
            disabled={busy}
            onPress={() =>
              run(async () => {
                await likePost(post.id, token);
                setCount((await getLikeCount(post.id, token)).count);
              })
            }
            style={detailStyles.stat}
          >
            <Icon name="heart-outline" size={23} color="#202020" />
          </Action>
          <Text accessibilityLiveRegion="polite" style={detailStyles.meta}>
            좋아요 {count ?? "—"}
          </Text>
          <Action
            label="댓글 작성으로 이동"
            onPress={() => {
              if (editing || target) setContent("");
              setEditing(null);
              setTarget(null);
              input.current?.focus();
            }}
          >
            <Icon name="chatbubble-outline" size={21} color="#202020" />
          </Action>
          <Action
            label="좋아요 취소"
            disabled={busy}
            onPress={() =>
              run(async () => {
                await unlikePost(post.id, token);
                setCount((await getLikeCount(post.id, token)).count);
              })
            }
          >
            <Text style={detailStyles.meta}>좋아요 취소</Text>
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
        {loaded?.postId !== post.id || loaded?.token !== token ? (
          <ActivityIndicator accessibilityLabel="댓글 불러오는 중" color="#737373" />
        ) : comments.length === 0 && !error ? (
          <Text style={detailStyles.empty}>첫 댓글을 남겨보세요.</Text>
        ) : null}
        {comments.filter(item => item.parentId == null).map(item => row(item, null))}
      </View>
      {confirm && (
        <View style={detailStyles.composer}>
          <Text>댓글을 삭제할까요?</Text>
          <Action label="댓글 삭제 확인" disabled={busy} onPress={remove}>
            <Text>삭제 확인</Text>
          </Action>
          <Action label="댓글 삭제 취소" disabled={busy} onPress={() => setConfirm(null)}>
            <Text>취소</Text>
          </Action>
        </View>
      )}
      <View style={detailStyles.composer}>
        {(target || editing) && (
          <Text style={detailStyles.meta}>{editing ? "댓글 수정" : "답글 작성"}</Text>
        )}
        <View style={detailStyles.composerRow}>
          <TextInput
            ref={input}
            accessibilityLabel="댓글 내용"
            placeholder="댓글을 남겨주세요"
            placeholderTextColor="#737373"
            multiline
            maxLength={1000}
            editable={!busy}
            value={content}
            onChangeText={setContent}
            style={detailStyles.input}
          />
          <Action label="댓글 저장" disabled={busy || !content.trim()} onPress={publish}>
            <Icon name="arrow-up-circle" size={32} color="#202020" />
          </Action>
        </View>
        {(target || editing) && (
          <Action
            label="댓글 작성 취소"
            disabled={busy}
            onPress={() => {
              setTarget(null);
              setEditing(null);
              setContent("");
            }}
          >
            <Text style={detailStyles.meta}>취소</Text>
          </Action>
        )}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={detailStyles.error}>
          {error}
        </Text>
      ) : null}
    </ScrollView>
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
