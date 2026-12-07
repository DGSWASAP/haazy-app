import * as Linking from "expo-linking";
import { useState } from "react";
import { Platform, Share, StyleSheet, Text, View } from "react-native";
import BackIcon from "./BackIcon";
import SharePostToChat from "./chat/SharePostToChat";
import { Action, Icon } from "./community/CommunityUI";

export default function PostDetailHeader({
  backLabel = "뒤로 가기",
  homeLabel,
  onBack,
  onHome,
  onMore,
  menuOpen,
  busy,
  post,
  palette,
}) {
  const [feedback, setFeedback] = useState(null);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [choosingRoom, setChoosingRoom] = useState(false);
  const glass = [
    styles.glass,
    palette && {
      backgroundColor: palette.surfaceElevated,
      borderColor: palette.surfaceElevated === "#FFFFFF" ? "#FFFFFF" : palette.border,
    },
  ];
  const tint = palette?.textSecondary ?? "#737373";

  async function shareExternally() {
    if (!post || busy) return;
    setShareMenuOpen(false);
    setFeedback(null);
    try {
      const path = post.path.replace("/(tabs)/", "/");
      const url = Linking.createURL(path, { queryParams: post.params });
      if (Platform.OS === "web") {
        if (navigator.share) await navigator.share({ title: post.title, url });
        else {
          await navigator.clipboard.writeText(url);
          setFeedback({ message: "게시글 링크를 복사했습니다." });
        }
      } else {
        await Share.share(
          Platform.OS === "ios" ? { title: post.title, url } : { title: post.title, message: url }
        );
      }
    } catch (error) {
      if (error?.name !== "AbortError")
        setFeedback({ message: "게시글을 공유하지 못했습니다. 다시 시도해주세요.", error: true });
    }
  }

  return (
    <View style={{ backgroundColor: palette?.background ?? "#F2F2F2" }}>
      <View style={styles.header}>
        <Action label={backLabel} disabled={busy} onPress={onBack} style={glass}>
          <BackIcon color={palette?.textPrimary} />
        </Action>
        <View style={[glass, styles.tools]}>
          <Action label={homeLabel} disabled={busy} onPress={onHome}>
            <Icon name="home-outline" size={25} color={tint} />
          </Action>
          <Action
            label="게시글 공유"
            disabled={!post || busy}
            selected={shareMenuOpen}
            onPress={() => {
              setFeedback(null);
              if (menuOpen) onMore?.();
              setShareMenuOpen(open => !open);
            }}
          >
            <Icon name="share-outline" size={25} color={tint} />
          </Action>
          <Action
            label="게시글 더보기"
            disabled={!onMore || busy}
            selected={menuOpen}
            onPress={() => {
              setShareMenuOpen(false);
              onMore?.();
            }}
          >
            <Icon name="ellipsis-vertical" size={23} color={tint} />
          </Action>
        </View>
      </View>
      {post && shareMenuOpen && !busy ? (
        <PostDetailMenu palette={palette} style={styles.shareMenu}>
          <Action
            label="채팅으로 공유"
            onPress={() => {
              setShareMenuOpen(false);
              setChoosingRoom(true);
            }}
          >
            <Text style={{ color: palette?.textPrimary }}>채팅으로 공유</Text>
          </Action>
          <Action label="외부로 공유" onPress={shareExternally}>
            <Text style={{ color: palette?.textPrimary }}>외부로 공유</Text>
          </Action>
        </PostDetailMenu>
      ) : null}
      {post && choosingRoom ? (
        <SharePostToChat
          post={post}
          palette={palette}
          onClose={() => setChoosingRoom(false)}
          onShared={() => {
            setChoosingRoom(false);
            setFeedback({ message: "채팅방에 게시글을 공유했습니다." });
          }}
        />
      ) : null}
      {feedback ? (
        <Text
          accessibilityRole={feedback.error ? "alert" : undefined}
          accessibilityLiveRegion="polite"
          style={[styles.feedback, { color: tint }]}
        >
          {feedback.message}
        </Text>
      ) : null}
    </View>
  );
}

export function PostDetailMenu({ children, palette, style }) {
  return (
    <View style={[styles.menu, palette && { backgroundColor: palette.surfaceElevated }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 28,
    paddingBottom: 12,
  },
  glass: { backgroundColor: "#F8F8F8", borderWidth: 1, borderColor: "#FFFFFF", borderRadius: 24 },
  tools: { flexDirection: "row" },
  feedback: { marginHorizontal: 28, marginBottom: 8, textAlign: "right", fontSize: 13 },
  menu: { marginHorizontal: 28, padding: 12, borderRadius: 24, backgroundColor: "#FFFFFF", gap: 4 },
  shareMenu: { marginBottom: 8 },
});
