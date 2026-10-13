import { useEffect, useRef, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { Avatar, Action, styles } from "./CommunityUI";
import {
    listComments,
    createComment,
    updateComment,
    deleteComment,
    listReplies,
    createReply,
    deleteReply,
    likePost,
    unlikePost,
    getLikeCount,
} from "../services/communityApi";
export default function PostDetail({ post, token }) {
    const [comments, setComments] = useState([]);
    const [replies, setReplies] = useState({});
    const [count, setCount] = useState(0);
    const [content, setContent] = useState("");
    const [target, setTarget] = useState(null);
    const [editing, setEditing] = useState(null);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState(null);
    const pending = useRef(false);
    useEffect(() => {
        const controller = new AbortController();
        pending.current = true;
        setBusy(true);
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
                    setBusy(false);
                }
            });
        return () => controller.abort();
    }, [post.id, token]);
    async function run(task) {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        setError("");
        try {
            await task();
        } catch (e) {
            setError(e.message);
        } finally {
            pending.current = false;
            setBusy(false);
        }
    }
    async function refresh() {
        setComments(await listComments(post.id, token));
        if (target) setReplies(current => ({ ...current, [target]: undefined }));
    }
    function publish() {
        if (!content.trim() || content.length > 1000) return;
        return run(async () => {
            if (editing) await updateComment(post.id, editing.id, content.trim(), token);
            else if (target) await createReply(post.id, target, content.trim(), token);
            else await createComment(post.id, content.trim(), token);
            setContent("");
            setEditing(null);
            if (target) {
                const items = await listReplies(post.id, target, token);
                setReplies(current => ({ ...current, [target]: items }));
            } else await refresh();
        });
    }
    function loadReplies(commentId) {
        return run(async () => {
            const items = await listReplies(post.id, commentId, token);
            setReplies(current => ({ ...current, [commentId]: items }));
        });
    }
    function remove() {
        return run(async () => {
            const { comment, parent } = confirm;
            if (parent) await deleteReply(post.id, parent, comment.id, token);
            else await deleteComment(post.id, comment.id, token);
            if (parent) {
                const items = await listReplies(post.id, parent, token);
                setReplies(current => ({ ...current, [parent]: items }));
            } else await refresh();
            setConfirm(null);
            if (editing?.id === comment.id) {
                setEditing(null);
                setContent("");
            }
        });
    }
    function row(comment, parent) {
        return (
            <View
                key={comment.id}
                style={{
                    paddingVertical: 12,
                    paddingLeft: parent ? 20 : 0,
                    borderBottomWidth: 1,
                    borderColor: "#eee",
                }}
            >
                <Text>사용자 {comment.authorId}</Text>
                <Text style={{ marginVertical: 8 }}>{comment.content}</Text>
                <View style={{ flexDirection: "row", gap: 16 }}>
                    {!parent && (
                        <Action
                            label="답글 보기"
                            disabled={busy}
                            onPress={() => loadReplies(comment.id)}
                        >
                            <Text>답글 보기</Text>
                        </Action>
                    )}
                    {!parent && (
                        <Action
                            label="답글 작성"
                            disabled={busy}
                            onPress={() => {
                                setTarget(comment.id);
                                setEditing(null);
                                setContent("");
                            }}
                        >
                            <Text>답글</Text>
                        </Action>
                    )}
                    <Action
                        label="댓글 수정"
                        disabled={busy}
                        onPress={() => {
                            setEditing(comment);
                            setTarget(parent || null);
                            setContent(comment.content);
                        }}
                    >
                        <Text>수정</Text>
                    </Action>
                    <Action
                        label="댓글 삭제"
                        disabled={busy}
                        onPress={() => setConfirm({ comment, parent })}
                    >
                        <Text>삭제</Text>
                    </Action>
                </View>
                {!parent && replies[comment.id]?.map(item => row(item, comment.id))}
            </View>
        );
    }
    return (
        <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.detailContent}
        >
            <View style={styles.authorRow}>
                <Avatar name={post.name} />
                <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{post.name}</Text>
                    <Text style={styles.time}>{post.time}</Text>
                </View>
                <Text style={styles.tag}>{post.category}</Text>
            </View>
            <Text style={styles.detailTitle}>{post.title}</Text>
            <Text style={styles.detailBody}>{post.body}</Text>
            <View style={{ flexDirection: "row", gap: 16, marginVertical: 20 }}>
                <Text>좋아요 {count}</Text>
                <Action
                    label="좋아요 추가"
                    disabled={busy}
                    onPress={() =>
                        run(async () => {
                            await likePost(post.id, token);
                            setCount((await getLikeCount(post.id, token)).count);
                        })
                    }
                >
                    <Text>좋아요</Text>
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
                    <Text>취소</Text>
                </Action>
            </View>
            <Text style={styles.sectionTitle}>댓글</Text>
            {comments.filter(item => item.parentId == null).map(item => row(item, null))}
            {confirm && (
                <View>
                    <Text>댓글을 삭제할까요?</Text>
                    <Action label="댓글 삭제 확인" disabled={busy} onPress={remove}>
                        <Text>삭제 확인</Text>
                    </Action>
                    <Action label="댓글 삭제 취소" disabled={busy} onPress={() => setConfirm(null)}>
                        <Text>취소</Text>
                    </Action>
                </View>
            )}
            <Text>{editing ? "댓글 수정" : target ? "답글 작성" : "댓글 작성"}</Text>
            <TextInput
                accessibilityLabel="댓글 내용"
                placeholder="댓글을 입력해주세요"
                multiline
                maxLength={1000}
                editable={!busy}
                value={content}
                onChangeText={setContent}
                style={styles.searchInput}
            />
            <Action label="댓글 저장" disabled={busy || !content.trim()} onPress={publish}>
                <Text>저장</Text>
            </Action>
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
                    <Text>취소</Text>
                </Action>
            )}
            {error ? (
                <Text accessibilityRole="alert" style={{ color: "#B43C3C" }}>
                    {error}
                </Text>
            ) : null}
        </ScrollView>
    );
}
