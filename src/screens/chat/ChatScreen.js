import { SEMANTIC } from "../../constants/theme/color";
import Ionicons from "@expo/vector-icons/Ionicons";
import BackIcon from "../../components/BackIcon";
import ProfileAvatar from "../../components/mypage/ProfileAvatar";
import LiquidGlassBackdrop, { hasNativeLiquidGlass } from "../../components/LiquidGlassBackdrop";
import { uuid } from "expo-modules-core";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  BackHandler,
  Easing,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import ChatSearchBar from "./ChatSearchBar";
import useChatSearch from "./useChatSearch";
import { ROUTES } from "../../routes/routes";
import { readSharedPost } from "../../routes/sharedPost";
import { chatLabels, chatSenders } from "../../services/chatLabels";
import { CHAT_MESSAGE_LIMIT } from "../../services/api/chat/chatApi";
import useChatPhoto from "../../hooks/useChatPhoto";
import ChatMessageMenu from "../../components/chat/ChatMessageMenu";
import ChatPhoto from "../../components/chat/ChatPhoto";
import SharedPostCard from "../../components/chat/SharedPostCard";
import { saveChatPhoto } from "../../services/api/chat/chatPhotoSave";
import { photoDeleteDeadline } from "../../services/chatPhotoDeletion";
import { useReducedMotion } from "../../components/GlassSelection";

const BLUE = "#4BA5FF";
const OTHER_BUBBLE = "rgba(231, 231, 231, 0.70)";
const MESSAGE_VIEWABILITY = { viewAreaCoveragePercentThreshold: 50 };
const COMPOSER_RADIUS = 50;
const COMPOSER_MIN_HEIGHT = 48;
const COMPOSER_PADDING = { paddingTop: 7, paddingBottom: 10 };
const INITIAL_COMPOSER_HEIGHT =
  COMPOSER_MIN_HEIGHT + COMPOSER_PADDING.paddingTop + COMPOSER_PADDING.paddingBottom;
const EMPTY_MESSAGES = [];
const MESSAGE_MENU_ACTION = { name: "showMenu", label: "메시지 메뉴 열기" };

function messageActions(message, onDeletePhoto) {
  const canSave = message.kind === "PHOTO" && !message.photo?.deletedAt;
  return {
    canSave,
    text: message.kind === "PHOTO" ? "" : message.text || "",
    canReport: message.from !== "user",
    canDelete: Boolean(onDeletePhoto && message.from === "user" && canSave),
  };
}

function MessageBubble({
  id,
  label,
  style,
  onOpen,
  onPress,
  accessibilityHint,
  reduceMotion,
  children,
}) {
  const bubble = useRef(null);
  const [scale] = useState(() => new Animated.Value(1));
  const open = () => onOpen?.(bubble.current);
  const actionable = Boolean(onOpen || onPress);
  const activate = () => (onPress ? onPress() : open());
  const animate = pressed => {
    if (reduceMotion) return;
    Animated.timing(scale, {
      toValue: pressed ? 0.94 : 1,
      duration: pressed ? 120 : 170,
      easing: pressed ? Easing.in(Easing.quad) : Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== "web",
      isInteraction: false,
    }).start();
  };
  return (
    <Pressable
      ref={bubble}
      testID={`message-${id}`}
      accessibilityRole={actionable ? "button" : "text"}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityActions={onOpen ? [MESSAGE_MENU_ACTION] : undefined}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === MESSAGE_MENU_ACTION.name) open();
      }}
      onAccessibilityTap={actionable ? activate : undefined}
      onKeyDown={
        Platform.OS === "web" && actionable
          ? event => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                activate();
              }
            }
          : undefined
      }
      delayLongPress={1100}
      onLongPress={onOpen ? open : undefined}
      onPress={onPress}
      onPressIn={() => animate(true)}
      onPressOut={() => animate(false)}
    >
      <Animated.View style={[style, !reduceMotion && { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

// A running dev client may predate these native modules. Do not crash the whole
// chat screen; a rebuilt client transparently switches these fallbacks to native.
let NativeBlurView = null;
let NativeBlurTargetView = null;
let NativeLinearGradient = null;
let NativeMaskedView = null;
try {
  ({ BlurView: NativeBlurView, BlurTargetView: NativeBlurTargetView } = require("expo-blur"));
} catch {
  // A dev client may predate the native modules.
}
try {
  NativeLinearGradient = require("expo-linear-gradient").LinearGradient;
  NativeMaskedView = require("@react-native-masked-view/masked-view").default;
} catch {
  // A plain BlurView fallback keeps the screen usable until the client rebuilds.
}

function GlassBlur({ style, pointerEvents, ...props }) {
  return NativeBlurView ? (
    <NativeBlurView {...props} style={style} pointerEvents={pointerEvents} />
  ) : (
    <View style={style} pointerEvents={pointerEvents} />
  );
}

function FadingTopBlur({ blurTarget, style }) {
  // MaskedView + BlurView: 블러 위에 그라데이션 마스크 적용 (최상급)
  if (Platform.OS !== "web" && NativeBlurView && NativeLinearGradient && NativeMaskedView) {
    return (
      <NativeMaskedView
        pointerEvents="none"
        style={style}
        maskElement={
          <NativeLinearGradient
            style={StyleSheet.absoluteFill}
            colors={["rgba(0,0,0,1)", "rgba(0,0,0,0.85)", "rgba(0,0,0,0)"]}
            locations={[0, 0.55, 1]}
          />
        }
      >
        <NativeBlurView
          intensity={48}
          tint="light"
          blurMethod="dimezisBlurView"
          blurTarget={blurTarget}
          style={StyleSheet.absoluteFill}
        />
      </NativeMaskedView>
    );
  }

  // LinearGradient만 있을 때: 흰색→투명 그라데이션 (블러 없음)
  if (NativeLinearGradient) {
    return (
      <NativeLinearGradient
        pointerEvents="none"
        style={style}
        colors={[
          "rgba(255,255,255,1)",
          "rgba(255,255,255,0.92)",
          "rgba(255,255,255,0.60)",
          "rgba(255,255,255,0)",
        ]}
        locations={[0, 0.45, 0.72, 1]}
      />
    );
  }

  // 아무것도 없을 때: 단순 BlurView fallback
  return (
    <GlassBlur
      intensity={48}
      tint="light"
      blurMethod="dimezisBlurView"
      blurTarget={blurTarget}
      pointerEvents="none"
      style={style}
    />
  );
}

function ChatComposer({
  bottomInset,
  readingEarlier,
  onLayout,
  conversationId,
  photoOwnerId,
  canSendPhoto,
  isSending,
  sendUnavailableReason,
  onSendMessage,
  onMessageSent,
}) {
  const [input, setInput] = useState("");
  const {
    photo: attachment,
    select: selectPhoto,
    clear: clearPhoto,
    error: photoError,
    picking,
  } = useChatPhoto(photoOwnerId, conversationId);
  const sendPending = useRef(false);
  const attempt = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const [sendError, setSendError] = useState("");
  const sending = isSending || submitting;
  async function pickPhoto() {
    if (!onSendMessage || !canSendPhoto || sending || picking) return;
    await selectPhoto();
  }

  async function handleSend() {
    if (!onSendMessage || sending || sendPending.current) return;
    const text = attachment ? "" : input.trim();
    if (!text && !attachment) return;
    sendPending.current = true;
    setSubmitting(true);
    setSendError("");
    try {
      if (attempt.current?.text !== text || attempt.current?.attachment !== attachment)
        attempt.current = { text, attachment, requestId: uuid.v4() };
      const newMessage = attempt.current;
      if ((await onSendMessage(newMessage)) !== true) {
        setSendError("메시지를 보내지 못했습니다. 다시 시도해주세요.");
        return;
      }
      attempt.current = null;
      if (!attachment) setInput("");
      clearPhoto();
      onMessageSent?.(newMessage);
    } catch (error) {
      setSendError(error.message || "메시지를 보내지 못했습니다.");
    } finally {
      sendPending.current = false;
      setSubmitting(false);
    }
  }

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.composerWrap,
        readingEarlier && !hasNativeLiquidGlass && styles.composerBackdrop,
        { bottom: bottomInset },
      ]}
      onLayout={onLayout}
    >
      {!onSendMessage ? (
        <Text style={{ padding: 12, textAlign: "center", color: "#64748B" }}>
          {sendUnavailableReason}
        </Text>
      ) : null}
      {photoError ? (
        <Text accessibilityRole="alert" style={styles.photoNote}>
          {photoError}
        </Text>
      ) : null}
      {attachment ? (
        <Text style={styles.photoNote}>
          {attachment.recovered ? "복구된 사진입니다. 이 대화로 보낼 사진인지 확인해주세요. " : ""}
          사진만 전송합니다. 입력한 글은 초안으로 유지됩니다.
        </Text>
      ) : null}
      {!!sendError && (
        <View style={styles.sendFeedback}>
          <Text accessibilityRole="alert" style={[styles.errorText, styles.sendError]}>
            {sendError}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="메시지 전송 다시 시도"
            disabled={!onSendMessage || sending}
            accessibilityState={{ disabled: !onSendMessage || sending }}
            onPress={handleSend}
            style={styles.retrySend}
          >
            <Text style={styles.errorText}>다시 보내기</Text>
          </Pressable>
        </View>
      )}
      <View style={[styles.composer, !hasNativeLiquidGlass && styles.composerFallback]}>
        {hasNativeLiquidGlass && (
          <LiquidGlassBackdrop effect="clear" style={styles.composerGlass} />
        )}
        <View pointerEvents="none" style={styles.composerRim} />
        {attachment && (
          <View style={styles.attachmentPreview}>
            <Image source={{ uri: attachment.uri }} style={styles.attachmentImage} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="첨부 사진 제거"
              disabled={sending}
              onPress={clearPhoto}
              style={styles.removeAttachment}
            >
              <Ionicons name="close-circle" size={16} color="#555555" />
            </Pressable>
          </View>
        )}
        <TextInput
          editable={Boolean(onSendMessage) && !sending && !attachment}
          accessibilityLabel="메시지 입력"
          style={[styles.input, styles.composerForeground]}
          value={input}
          onChangeText={value => {
            setInput(value);
            setSendError("");
          }}
          placeholder={attachment ? "사진 전송 후 글을 따로 보내주세요" : "메시지를 입력하세요"}
          placeholderTextColor="#696969"
          multiline
          maxLength={CHAT_MESSAGE_LIMIT}
          textAlignVertical="center"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="사진 첨부"
          disabled={!onSendMessage || !canSendPhoto || !photoOwnerId || sending || picking}
          hitSlop={10}
          onPress={pickPhoto}
          style={styles.iconButton}
        >
          <Ionicons
            name="add-circle-outline"
            size={28}
            color="#66686B"
            style={styles.composerForeground}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="메시지 보내기"
          disabled={!onSendMessage || (!input.trim() && !attachment) || sending}
          hitSlop={10}
          onPress={handleSend}
          style={styles.sendButton}
        >
          <Ionicons
            name={sending ? "time-outline" : "send-outline"}
            size={29}
            color={(input.trim() || attachment) && !sending ? "#0088FF" : "#A9A9A9"}
            style={styles.composerForeground}
          />
        </Pressable>
      </View>
    </View>
  );
}

// 검색 결과를 읽는 동안에는 목록의 앞쪽 행을 보류하되, 검색 자체와
// 메시지 메뉴는 최신 데이터를 계속 참조한다. React 19는 ref도 전달한다.
function MessageList({ data, deferredCount, ...props }) {
  const visible = useMemo(
    () => (deferredCount ? data.slice(deferredCount) : data),
    [data, deferredCount]
  );
  return <FlatList {...props} data={visible} />;
}

export default function ChatScreen({
  conversationName = "채팅방",
  conversationId,
  sendUnavailableReason = "메시지 전송은 준비 중입니다.",
  partnerAvatar = null,
  partnerId = null,
  members,
  initialMessages: messages = EMPTY_MESSAGES,
  onViewableItemsChanged,
  onSendMessage,
  photoOwnerId,
  onDeletePhoto,
  canSendPhoto = true,
  isLoading = false,
  historyStatus,
  onLoadOlder,
  isSending = false,
  errorMessage = "",
  onRetry,
  onBack,
  onMessageSent,
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Android's root SafeAreaView already accounts for the bottom system bar inset.
  const bottomInset = Platform.OS === "android" ? 0 : insets.bottom;
  const blurTarget = useRef(null);
  const MessageListSurface =
    Platform.OS === "android" && NativeBlurTargetView ? NativeBlurTargetView : View;
  const reduceMotion = useReducedMotion(true);
  const [photoId, setPhotoId] = useState(null);
  const closePhoto = useCallback(() => setPhotoId(null), []);
  useFocusEffect(useCallback(() => closePhoto, [closePhoto]));
  const [composerHeight, setComposerHeight] = useState(INITIAL_COMPOSER_HEIGHT);
  const rowLayouts = useRef(new Map());
  const visibility = useRef({ offset: 0, covered: INITIAL_COMPOSER_HEIGHT, items: [] });
  const reportViewableItems = useRef(onViewableItemsChanged);
  useLayoutEffect(() => {
    reportViewableItems.current = onViewableItemsChanged;
  }, [onViewableItemsChanged]);
  const flatListRef = useRef(null);
  const isOnScreen = useCallback(id => {
    const row = rowLayouts.current.get(id);
    if (!row) return false;
    const { offset, height, covered } = visibility.current;
    const center = row.y + row.height / 2 - offset;
    return center > covered && center < height - CHAT_HEADER_HEIGHT;
  }, []);
  const search = useChatSearch(messages, flatListRef, isOnScreen);
  const { acceptVisible } = search;
  const frame = useRef(null);
  const openingMenu = useRef(null);
  const [menu, setMenu] = useState(null);
  const selected = menu && messages.find(message => message.id === menu.id);
  const selectedActions = selected && messageActions(selected, onDeletePhoto);
  const deleteUntil = selectedActions?.canDelete
    ? photoDeleteDeadline(selected, photoOwnerId, conversationId)
    : null;
  const closeMenu = useCallback(() => {
    openingMenu.current = null;
    setMenu(null);
  }, []);
  useFocusEffect(useCallback(() => closeMenu, [closeMenu]));
  useEffect(() => {
    if (!menu || Platform.OS !== "android") return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      closeMenu();
      return true;
    });
    return () => back.remove();
  }, [closeMenu, menu]);
  const { newestFirst, latestReadMessage, hasPhotos } = useMemo(() => {
    const newestFirst = [...messages].reverse();
    return {
      newestFirst,
      hasPhotos: newestFirst.some(
        message => message.kind === "PHOTO" || message.imageUrl || message.attachment?.uri
      ),
      latestReadMessage: newestFirst.find(message => message.from === "user" && message.isRead),
    };
  }, [messages]);
  const senderFor = useMemo(() => chatSenders(members), [members]);

  const reportVisibleMessages = useCallback(() => {
    const { offset, covered, items } = visibility.current;
    // The inverted list's leading edge scrolls behind the composer.
    const viewableItems = items.filter(({ item }) => {
      const row = rowLayouts.current.get(item.id);
      return row && row.y + row.height / 2 > offset + covered;
    });
    if (acceptVisible(viewableItems) && viewableItems.length)
      reportViewableItems.current?.({ viewableItems });
  }, [acceptVisible]);
  const handleViewableItemsChanged = useCallback(
    ({ viewableItems }) => {
      visibility.current.items = viewableItems;
      reportVisibleMessages();
    },
    [reportVisibleMessages]
  );

  const MessageCell = useCallback(
    function MessageCell({ item, onLayout, onFocusCapture, style, children }) {
      const id = item.id;
      useEffect(
        () => () => {
          rowLayouts.current.delete(id);
        },
        [id]
      );
      return (
        <View
          style={style}
          onFocusCapture={onFocusCapture}
          onLayout={event => {
            rowLayouts.current.set(id, event.nativeEvent.layout);
            onLayout?.(event);
            reportVisibleMessages();
          }}
        >
          {children}
        </View>
      );
    },
    [reportVisibleMessages]
  );

  function showMessageMenu(id, bubble) {
    const request = {};
    openingMenu.current = request;
    frame.current?.measureInWindow((x, y, frameWidth, frameHeight) => {
      bubble?.measureInWindow((left, top, width, height) => {
        if (openingMenu.current !== request) return;
        openingMenu.current = null;
        if (!width || !height || frameWidth <= 24 || frameHeight <= 24) return;
        setMenu({
          id,
          anchor: {
            left: left - x,
            top: top - y,
            right: left - x + width,
            bottom: top - y + height,
            frameWidth,
            frameHeight,
          },
        });
      });
    });
  }

  function renderAvatar(size, sender) {
    if (!sender && partnerAvatar) {
      return (
        <Image
          source={{ uri: partnerAvatar }}
          style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
        />
      );
    }
    const avatarId = sender
      ? sender.avatarId
      : members?.find(member => member.id === partnerId)?.avatarId;
    if (avatarId && avatarId !== "default")
      return <ProfileAvatar size={size} avatarId={avatarId} />;
    const name = sender ? (sender.id ? sender.label : "?") : conversationName;
    return (
      <View style={[styles.avatarFallback, { width: size, height: size, borderRadius: size / 2 }]}>
        <Text style={[styles.avatarInitial, { fontSize: size * 0.42 }]}>
          {name ? String.fromCodePoint(name.codePointAt(0)).toUpperCase() : "?"}
        </Text>
      </View>
    );
  }

  function openProfile(userId) {
    router.push({ pathname: ROUTES.PUBLIC_PROFILE, params: { userId: String(userId) } });
  }

  function renderMessage({ item, index }) {
    const isMine = item.from === "user";
    const { text, canReport, canDelete, canSave } = messageActions(item, onDeletePhoto);
    const hasActions = Boolean(text || canReport || canDelete || canSave);
    // inverted list에서는 앞 항목이 시간상 더 최신(화면상 아래) 메시지입니다.
    const newerMessage = newestFirst[index - 1];
    const olderMessage = newestFirst[index + 1];
    const labels = chatLabels(item.createdAt);
    const olderDate = chatLabels(olderMessage?.createdAt)?.date;
    const startsDay = labels && labels.date !== olderDate;
    const sender = !isMine && senderFor(item);
    const sameSender = message => {
      if (isMine) return message?.from === "user";
      return (
        Boolean(item.senderId) &&
        message?.senderId === item.senderId &&
        message.senderAvailable === item.senderAvailable
      );
    };
    const connectsToNewer =
      sameSender(newerMessage) && labels?.date === chatLabels(newerMessage.createdAt)?.date;
    const connectsToOlder = sameSender(olderMessage) && labels?.date === olderDate;
    const showAvatar = !isMine && !connectsToNewer;
    const imageUrl = item.imageUrl || item.attachment?.uri;
    const hasPhoto = !item.photo?.deletedAt && (item.kind === "PHOTO" || Boolean(imageUrl));
    const sharedPost = !hasPhoto && item.kind !== "PHOTO" ? readSharedPost(item.text) : null;
    const description =
      item.kind === "PHOTO"
        ? item.photo?.deletedAt
          ? "삭제된 사진"
          : "사진"
        : item.text || "사진";
    const showReadReceipt = item.id === latestReadMessage?.id;
    const connectedCornerStyle = isMine
      ? {
          borderTopRightRadius: connectsToOlder ? 6 : 22,
          borderBottomRightRadius: connectsToNewer ? 6 : 22,
        }
      : {
          borderTopLeftRadius: connectsToOlder ? 6 : 22,
          borderBottomLeftRadius: connectsToNewer ? 6 : 22,
        };

    // Keep the date and bubble in normal order inside the inverted list cell.
    return (
      <View>
        {startsDay && (
          <Text accessibilityRole="header" style={styles.dateDivider}>
            {labels.date}
          </Text>
        )}
        <View
          style={[
            styles.messageRow,
            isMine ? styles.mineRow : styles.otherRow,
            (connectsToNewer || connectsToOlder) && styles.groupedMessageRow,
          ]}
        >
          {!isMine && (
            <View style={[styles.avatarSlot, labels && styles.timedAvatar]}>
              {showAvatar ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${sender.label} 프로필 사진`}
                  disabled={!sender.id}
                  onPress={() => openProfile(sender.id)}
                  hitSlop={7}
                >
                  {renderAvatar(30, sender)}
                </Pressable>
              ) : null}
            </View>
          )}
          <View style={styles.messageBody}>
            {!isMine && !connectsToOlder ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${sender.label} 프로필`}
                disabled={!sender.id}
                onPress={() => openProfile(sender.id)}
                hitSlop={7}
              >
                <Text numberOfLines={1} style={styles.senderName}>
                  {sender.label}
                </Text>
              </Pressable>
            ) : null}
            <MessageBubble
              id={item.id}
              label={
                sharedPost
                  ? undefined
                  : `${isMine ? "나" : sender.label === "발신자 정보 없음" ? "상대방" : sender.label}: ${description}`
              }
              onOpen={hasActions ? bubble => showMessageMenu(item.id, bubble) : undefined}
              onPress={
                sharedPost
                  ? () => router.push(sharedPost.href)
                  : hasPhoto
                    ? () => setPhotoId(item.id)
                    : undefined
              }
              accessibilityHint={
                sharedPost ? "게시글 보기" : hasPhoto ? "사진 전체 보기" : undefined
              }
              reduceMotion={reduceMotion}
              style={
                sharedPost
                  ? undefined
                  : [
                      styles.bubble,
                      isMine ? styles.mineBubble : styles.otherBubble,
                      connectedCornerStyle,
                    ]
              }
            >
              {hasPhoto ? (
                <ChatPhoto
                  key={item.id}
                  message={item}
                  imageUrl={item.kind === "PHOTO" ? undefined : imageUrl}
                  style={styles.messageImage}
                  preview={photoId === item.id}
                  reduceMotion={reduceMotion}
                  onClose={closePhoto}
                />
              ) : null}
              {sharedPost ? (
                <SharedPostCard shared={sharedPost} />
              ) : (
                !!item.text &&
                (item.kind !== "PHOTO" || !!item.photo?.deletedAt) && (
                  <Text style={[styles.messageText, { color: isMine ? "#FFFFFF" : "#000000" }]}>
                    {item.text}
                  </Text>
                )
              )}
            </MessageBubble>
            {(labels || showReadReceipt) && (
              <View style={[styles.messageMeta, isMine && styles.mineRow]}>
                {showReadReceipt && <Text style={styles.messageTime}>읽음</Text>}
                {labels && <Text style={styles.messageTime}>{labels.time}</Text>}
              </View>
            )}
          </View>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "web" ? undefined : "padding"}
      keyboardVerticalOffset={insets.top}
    >
      <StatusBar style="dark" />
      <SafeAreaView
        ref={frame}
        collapsable={false}
        edges={Platform.OS === "android" ? [] : ["bottom"]}
        style={styles.safeArea}
        onLayout={closeMenu}
        onKeyDown={
          Platform.OS === "web" && menu
            ? event => {
                if (event.key === "Escape") closeMenu();
              }
            : undefined
        }
      >
        <MessageListSurface ref={blurTarget} style={styles.blurTarget}>
          <MessageList
            deferredCount={search.deferredCount}
            ref={flatListRef}
            data={newestFirst}
            // 사진 셀을 너무 일찍 내리면 위아래로 이동할 때 같은 원본을 다시 요청한다.
            windowSize={hasPhotos ? undefined : 7}
            CellRendererComponent={onViewableItemsChanged ? MessageCell : undefined}
            onViewableItemsChanged={handleViewableItemsChanged}
            onScrollToIndexFailed={search.onScrollToIndexFailed}
            onScrollBeginDrag={search.cancel}
            onLayout={({ nativeEvent }) => {
              visibility.current.height = nativeEvent.layout.height;
            }}
            onTouchStart={search.cancel}
            maxToRenderPerBatch={search.moving ? 20 : undefined}
            updateCellsBatchingPeriod={search.moving ? 25 : undefined}
            onScroll={({ nativeEvent }) => {
              if (
                visibility.current.offset !== nativeEvent.contentOffset.y &&
                (menu || openingMenu.current)
              )
                closeMenu();
              visibility.current.offset = nativeEvent.contentOffset.y;
              search.onOffset(nativeEvent.contentOffset.y);
              reportVisibleMessages();
            }}
            scrollEventThrottle={32}
            viewabilityConfig={MESSAGE_VIEWABILITY}
            keyExtractor={item => item.id.toString()}
            renderItem={row => (
              <>
                {search.match === row.item.id && (
                  <View
                    ref={search.marker}
                    testID={`search-match-${row.item.id}`}
                    style={styles.searchMatch}
                    pointerEvents="none"
                  />
                )}
                {renderMessage(
                  search.deferredCount ? { ...row, index: row.index + search.deferredCount } : row
                )}
              </>
            )}
            inverted
            maintainVisibleContentPosition={
              Platform.OS === "web"
                ? undefined
                : { minIndexForVisible: 0, autoscrollToTopThreshold: 36 }
            }
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.messageList, { paddingTop: composerHeight }]}
            ListEmptyComponent={
              isLoading ? <Text style={styles.loadingText}>메시지를 불러오는 중...</Text> : null
            }
            onEndReached={historyStatus === "ready" ? onLoadOlder : undefined}
            onEndReachedThreshold={0.35}
            ListFooterComponent={
              historyStatus ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ busy: historyStatus === "loading" }}
                  accessibilityLabel={
                    historyStatus === "error" ? "이전 메시지 다시 불러오기" : "이전 메시지 불러오기"
                  }
                  disabled={historyStatus === "loading"}
                  onPress={onLoadOlder}
                  style={styles.historyButton}
                >
                  <Text style={historyStatus === "error" ? styles.errorText : styles.historyText}>
                    {historyStatus === "loading"
                      ? "이전 메시지를 불러오는 중..."
                      : historyStatus === "error"
                        ? "이전 메시지 다시 불러오기"
                        : "이전 메시지 불러오기"}
                  </Text>
                </Pressable>
              ) : null
            }
          />
        </MessageListSurface>

        {/* 검색창과 웹 헤더는 자체 배경을 사용한다. */}
        {!search.searching && Platform.OS !== "web" && (
          <FadingTopBlur blurTarget={blurTarget} style={styles.topBlur} />
        )}

        <View style={search.searching ? styles.hiddenHeader : styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="뒤로 가기"
            hitSlop={12}
            onPress={() => (onBack ? onBack() : router.back())}
            style={styles.headerControl}
          >
            <BackIcon />
          </Pressable>
          <View style={styles.profileArea}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="상대방 프로필"
              disabled={!partnerId}
              onPress={() => openProfile(partnerId)}
            >
              {renderAvatar(40)}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${conversationName}, 참여자 보기`}
              disabled={!conversationId}
              onPress={() =>
                router.push({ pathname: ROUTES.CONVERSATION_MEMBERS, params: { conversationId } })
              }
              style={styles.headerTitleButton}
            >
              <Text numberOfLines={1} style={styles.headerName}>
                {conversationName}
              </Text>
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="대화 내용 검색 열기"
            disabled={!messages.length}
            onPress={search.open}
            style={styles.searchButton}
          >
            <Ionicons name="search-outline" size={24} color="#535F70" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="채팅 정보"
            disabled={!conversationId}
            hitSlop={12}
            onPress={() =>
              router.push({
                pathname: ROUTES.CONVERSATION_INFO,
                params: { conversationId },
              })
            }
            style={styles.headerControl}
          >
            <Ionicons name="information-circle-outline" size={27} color="#777777" />
          </Pressable>
        </View>

        {search.searching && (
          <ChatSearchBar
            messages={newestFirst}
            match={search.match}
            failed={search.failed}
            moving={search.moving}
            onSelect={search.select}
            onClose={search.close}
          />
        )}
        {!!errorMessage && (
          <Pressable
            accessibilityRole={onRetry ? "button" : undefined}
            onPress={onRetry}
            disabled={!onRetry}
            style={styles.errorBanner}
          >
            <Text accessibilityRole="alert" style={styles.errorText}>
              {errorMessage}
              {onRetry ? " 다시 시도" : ""}
            </Text>
          </Pressable>
        )}

        {search.away && !menu && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={search.incoming ? "새 메시지 보기" : "최근 대화로 돌아가기"}
            style={[styles.latest, { bottom: composerHeight + 6 }]}
            onPress={search.latest}
          >
            <Ionicons name="arrow-down" size={17} color="#FFFFFF" />
            <Text accessibilityLiveRegion="polite" style={styles.latestText}>
              {search.incoming ? `새 메시지 ${search.incoming}개` : "최근 대화"}
            </Text>
          </Pressable>
        )}
        <ChatComposer
          bottomInset={bottomInset}
          readingEarlier={search.away}
          onLayout={event => {
            const height = event.nativeEvent.layout.height;
            visibility.current.covered = height;
            setComposerHeight(height);
            reportVisibleMessages();
          }}
          conversationId={conversationId}
          photoOwnerId={photoOwnerId}
          canSendPhoto={canSendPhoto}
          isSending={isSending}
          sendUnavailableReason={sendUnavailableReason}
          onSendMessage={onSendMessage}
          onMessageSent={onMessageSent}
        />
        {selectedActions &&
        (selectedActions.text ||
          selectedActions.canReport ||
          selectedActions.canDelete ||
          selectedActions.canSave) ? (
          <ChatMessageMenu
            key={selected.id}
            anchor={menu.anchor}
            alignRight={selected.from === "user"}
            text={selectedActions.text}
            onClose={() => setMenu(current => (current === menu ? null : current))}
            onReport={
              selectedActions.canReport
                ? () => {
                    closeMenu();
                    router.push({
                      pathname: ROUTES.REPORT,
                      params: { targetType: "CHAT_MESSAGE", targetId: selected.id },
                    });
                  }
                : undefined
            }
            onSave={
              selectedActions.canSave
                ? signal => saveChatPhoto(conversationId, selected.id, signal)
                : undefined
            }
            deleteUntil={deleteUntil}
            onDelete={deleteUntil ? () => onDeletePhoto(selected.id) : undefined}
          />
        ) : null}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const CHAT_HEADER_HEIGHT = 72;

const styles = StyleSheet.create({
  photoNote: {
    paddingHorizontal: 20,
    paddingVertical: 6,
    color: SEMANTIC.textPrimary,
    fontSize: 13,
  },
  root: { flex: 1, backgroundColor: SEMANTIC.background },
  safeArea: { flex: 1 },
  topBlur: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: CHAT_HEADER_HEIGHT + 16,
    zIndex: 10,
  },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: CHAT_HEADER_HEIGHT,
    paddingTop: 13,
    paddingHorizontal: 11,
    backgroundColor: Platform.OS === "web" ? "#FFFFFF" : undefined,
    flexDirection: "row",
    alignItems: "flex-start",
    zIndex: 20,
  },
  headerControl: { width: 33, height: 40, alignItems: "center", justifyContent: "center" },
  profileArea: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 15 },
  avatar: { borderWidth: 1, borderColor: "#949494" },
  avatarFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#272727",
    borderWidth: 1,
    borderColor: "#949494",
  },
  avatarInitial: { color: "#FFFFFF", fontWeight: "700" },
  headerTitleButton: { flexShrink: 1, minHeight: 44, justifyContent: "center" },
  headerName: {
    flexShrink: 1,
    color: "#000000",
    fontSize: 23,
    fontWeight: "400",
    letterSpacing: -0.25,
  },
  errorBanner: {
    position: "absolute",
    top: CHAT_HEADER_HEIGHT + 2,
    zIndex: 25,
    alignSelf: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: "#FFF0F0",
  },
  errorText: { color: "#B42318", fontSize: 13 },
  hiddenHeader: { display: "none" },
  searchButton: {
    width: 44,
    height: 40,
    marginRight: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  searchMatch: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#E2F1FF",
    borderLeftWidth: 3,
    borderLeftColor: "#1862B1",
  },
  latest: {
    position: "absolute",
    zIndex: 17,
    alignSelf: "center",
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    backgroundColor: "#225FAD",
    borderRadius: 22,
    minHeight: 44,
    paddingHorizontal: 15,
  },
  latestText: { fontSize: 14, color: "#FFFFFF", fontWeight: "600" },
  sendFeedback: { flexDirection: "row", alignItems: "center", gap: 12 },
  sendError: { flex: 1 },
  retrySend: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
  blurTarget: { flex: 1 },
  messageList: { flexGrow: 1, paddingHorizontal: 11, paddingBottom: CHAT_HEADER_HEIGHT },
  loadingText: { marginTop: 24, textAlign: "center", color: "#999999", fontSize: 14 },
  historyButton: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  historyText: { color: SEMANTIC.textPrimary, fontSize: 14 },
  messageRow: { flexDirection: "row", alignItems: "flex-end", marginVertical: 5 },
  groupedMessageRow: { marginVertical: 1 },
  mineRow: { justifyContent: "flex-end" },
  otherRow: { justifyContent: "flex-start" },
  avatarSlot: { width: 35, minHeight: 30, alignItems: "flex-start", justifyContent: "flex-end" },
  timedAvatar: { marginBottom: 16 },
  messageBody: { maxWidth: "74%" },
  bubble: {
    minHeight: 42,
    justifyContent: "center",
    overflow: "hidden",
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  mineBubble: { backgroundColor: BLUE, borderRadius: 22 },
  otherBubble: { backgroundColor: OTHER_BUBBLE, borderRadius: 22 },
  messageText: { fontSize: 17, lineHeight: 22, letterSpacing: -0.43 },
  dateDivider: {
    alignSelf: "center",
    marginVertical: 12,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 15,
    overflow: "hidden",
    color: "#505963",
    backgroundColor: "#F1F3F5",
    fontSize: 12,
  },
  senderName: { color: "#46515C", fontWeight: "600", fontSize: 13, marginLeft: 5, marginBottom: 4 },
  messageMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 3,
    marginHorizontal: 4,
  },
  messageTime: { color: "#636B75", fontSize: 11 },
  messageImage: { width: 190, height: 190, marginBottom: 7 },
  composerWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    paddingHorizontal: 11,
    ...COMPOSER_PADDING,
  },
  composerBackdrop: { backgroundColor: SEMANTIC.background },
  composer: {
    minHeight: COMPOSER_MIN_HEIGHT,
    maxHeight: 120,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: COMPOSER_RADIUS,
  },
  composerGlass: { borderRadius: COMPOSER_RADIUS, opacity: 0.15 },
  composerFallback: {
    overflow: "hidden",
    elevation: 3,
    ...(Platform.OS === "ios"
      ? { boxShadow: "0 3px 16px rgba(118, 128, 138, 0.1)" }
      : {
          shadowColor: "#76808A",
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.1,
          shadowRadius: 8,
        }),
  },
  composerRim: {
    ...StyleSheet.absoluteFill,
    borderRadius: COMPOSER_RADIUS,
    borderWidth: 1,
    borderColor: "rgba(118, 128, 138, 0.36)",
  },
  attachmentPreview: { zIndex: 1, width: 38, height: 38, marginLeft: 8 },
  attachmentImage: { width: 38, height: 38, borderRadius: 9 },
  removeAttachment: {
    position: "absolute",
    top: -5,
    right: -5,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
  },
  input: {
    zIndex: 1,
    flex: 1,
    minHeight: 48,
    maxHeight: 104,
    color: "#000000",
    fontSize: 18,
    lineHeight: 23,
    paddingLeft: 22,
    paddingRight: 3,
    paddingVertical: 10,
  },
  composerForeground: {
    textShadowColor: "#FFFFFF",
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 3,
  },
  iconButton: { zIndex: 1, width: 39, height: 48, alignItems: "center", justifyContent: "center" },
  sendButton: {
    zIndex: 1,
    width: 45,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 2,
  },
});
