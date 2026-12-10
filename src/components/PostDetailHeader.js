import * as Linking from "expo-linking";
import { useState } from "react";
import { Platform, Share, StyleSheet, Text, View } from "react-native";
import { Colors } from "../constants/theme/color";
import BackIcon from "./BackIcon";
import LiquidGlass from "./LiquidGlass";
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
  children,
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
  const showShareMenu = Boolean(post && shareMenuOpen && !busy);
  const showMoreMenu = Boolean(menuOpen && children);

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
    <View style={showShareMenu || showMoreMenu ? styles.raisedHeader : undefined}>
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
        {showShareMenu ? (
          <PostDetailMenu palette={palette} style={styles.popover}>
            <PostDetailMenuItem
              label="채팅으로 공유"
              icon="chatbubble-outline"
              palette={palette}
              onPress={() => {
                setShareMenuOpen(false);
                setFeedback(null);
                setChoosingRoom(true);
              }}
            />
            <PostDetailMenuItem
              label="외부로 공유"
              icon="share-outline"
              palette={palette}
              onPress={shareExternally}
            />
          </PostDetailMenu>
        ) : null}
        {showMoreMenu ? (
          <PostDetailMenu palette={palette} style={styles.popover}>
            {children}
          </PostDetailMenu>
        ) : null}
      </View>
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
    <LiquidGlass
      colorScheme={palette === Colors.dark ? "dark" : "light"}
      style={[styles.menu, style]}
    >
      {children}
    </LiquidGlass>
  );
}

export function PostDetailMenuItem({
  label,
  title = label,
  icon,
  palette = Colors.light,
  destructive,
  ...action
}) {
  const danger = palette === Colors.dark ? palette.error : "#B42318";
  const color = destructive ? danger : palette.textPrimary;
  return (
    <Action {...action} label={label} style={styles.menuItem}>
      <Icon name={icon} color={destructive ? color : palette.textSecondary} size={19} />
      <Text style={[styles.menuLabel, { color }]}>{title}</Text>
    </Action>
  );
}

const styles = StyleSheet.create({
  raisedHeader: { zIndex: 3, overflow: "visible" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 28,
    paddingBottom: 12,
    overflow: "visible",
  },
  glass: { backgroundColor: "#F8F8F8", borderWidth: 1, borderColor: "#FFFFFF", borderRadius: 24 },
  tools: { flexDirection: "row" },
  feedback: { marginHorizontal: 28, marginBottom: 8, textAlign: "right", fontSize: 13 },
  menu: { padding: 8 },
  popover: {
    position: "absolute",
    top: "100%",
    right: 28,
    marginTop: -8,
    width: 172,
    maxWidth: "80%",
    zIndex: 1,
  },
  menuItem: {
    flexDirection: "row",
    justifyContent: "flex-start",
    alignSelf: "stretch",
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  menuLabel: { flexShrink: 1 },
});
