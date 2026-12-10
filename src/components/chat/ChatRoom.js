import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { Alert, FlatList, Image, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BLUE = "#4BA5FF";
const OTHER_BUBBLE = "rgba(231, 231, 231, 0.70)";

function GlassBlur({ style }) {
  return <View style={style} />;
}

export default function ChatRoom({ partnerName }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", e => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // 입력창 bottom = 키보드 높이 or safe area bottom
  const composerBottom = keyboardHeight > 0 ? keyboardHeight : insets.bottom;

  function sendMessage() {
    const text = input.trim();
    if (!text) return;
    setMessages(current => [
      ...current,
      { id: String(Date.now()), text, from: "user", createdAt: new Date().toISOString() },
    ]);
    setInput("");
  }

  async function pickImage() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("권한 필요", "사진 라이브러리 접근 권한이 필요해요.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
      allowsMultipleSelection: false,
    });
    if (!result.canceled && result.assets.length > 0) {
      const uri = result.assets[0].uri;
      setMessages(current => [
        ...current,
        { id: String(Date.now()), imageUri: uri, from: "user", createdAt: new Date().toISOString() },
      ]);
    }
  }

  function renderMessage({ item, index }) {
    const isMine = item.from === "user";
    const reversed = [...messages].reverse();
    const newerMessage = reversed[index - 1];
    const olderMessage = reversed[index + 1];
    const connectsToNewer = newerMessage?.from === item.from;
    const connectsToOlder = olderMessage?.from === item.from;
    const connectedCorners = isMine
      ? {
          borderTopRightRadius: connectsToOlder ? 6 : 22,
          borderBottomRightRadius: connectsToNewer ? 6 : 22,
        }
      : {
          borderTopLeftRadius: connectsToOlder ? 6 : 22,
          borderBottomLeftRadius: connectsToNewer ? 6 : 22,
        };

    return (
      <View
        style={[
          styles.messageRow,
          isMine ? styles.mineRow : styles.otherRow,
          (connectsToNewer || connectsToOlder) && styles.groupedRow,
        ]}
      >
        {!isMine && (
          <View style={styles.avatarSlot}>
            <Text style={styles.avatarInitial}>{partnerName[0]}</Text>
          </View>
        )}
        <View
          style={[
            styles.bubble,
            isMine ? styles.mineBubble : styles.otherBubble,
            connectedCorners,
            item.imageUri && styles.bubbleImage,
          ]}
        >
          {item.imageUri ? (
            <Image
              source={{ uri: item.imageUri }}
              style={styles.imageBubble}
              resizeMode="cover"
              accessibilityLabel="전송한 사진"
            />
          ) : (
            <Text style={[styles.messageText, { color: isMine ? "#FFFFFF" : "#000000" }]}>
              {item.text}
            </Text>
          )}
        </View>
      </View>
    );
  }

  // 입력창 높이(패딩 포함) 약 65
  const COMPOSER_HEIGHT = 65;

  return (
    <View ref={rootRef} style={styles.root}>
      {/* 헤더 */}
      <GlassBlur style={[styles.topBlur, { height: insets.top + 104 }]} />
      <View style={[styles.header, { height: insets.top + 72, paddingTop: insets.top + 13 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          hitSlop={12}
          onPress={() => router.back()}
          style={styles.headerControl}
        >
          <Ionicons name="chevron-back" size={29} color="#8A8A8A" />
        </Pressable>
        <View style={styles.profileArea}>
          <View style={styles.avatar}>
            <Text style={styles.avatarInitial}>{partnerName[0]}</Text>
          </View>
          <Text numberOfLines={1} style={styles.headerName}>
            {partnerName}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="채팅 정보"
          hitSlop={12}
          style={styles.headerControl}
        >
          <Ionicons name="information-circle-outline" size={27} color="#777777" />
        </Pressable>
      </View>

      {/* 메시지 목록 */}
      <FlatList
        ref={listRef}
        data={[...messages].reverse()}
        keyExtractor={item => item.id}
        renderItem={renderMessage}
        inverted
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
        contentContainerStyle={[
          styles.messageList,
          { paddingTop: composerBottom + COMPOSER_HEIGHT, paddingBottom: insets.top + 72 },
        ]}
        style={styles.root}
      />

      {/* 입력창 */}
      <View style={[styles.composerWrap, { bottom: composerBottom }]}>
        <View style={styles.composer}>
          <GlassBlur style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={styles.composerRim} />
          <TextInput
            accessibilityLabel="메시지 입력"
            value={input}
            onChangeText={setInput}
            onSubmitEditing={sendMessage}
            onFocus={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
            placeholder="메시지를 입력하세요"
            placeholderTextColor="#8F8F8F"
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="사진 첨부"
            onPress={pickImage}
            style={styles.iconButton}
          >
            <Ionicons name="add-circle-outline" size={28} color="#929292" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="메시지 보내기"
            onPress={sendMessage}
            style={styles.sendButton}
          >
            <Ionicons
              name="send-outline"
              size={29}
              color={input.trim() ? "#0088FF" : "#A9A9A9"}
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FFFFFF" },
  topBlur: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: "rgba(255,255,255,0.88)",
  },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 11,
    flexDirection: "row",
    alignItems: "flex-start",
    zIndex: 20,
  },
  headerControl: { width: 33, height: 40, alignItems: "center", justifyContent: "center" },
  profileArea: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 15 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#272727",
    borderWidth: 1,
    borderColor: "#949494",
  },
  avatarSlot: { width: 35, minHeight: 30, alignItems: "flex-start", justifyContent: "flex-end" },
  avatarInitial: { color: "#FFFFFF", fontWeight: "700" },
  headerName: {
    flexShrink: 1,
    color: "#000000",
    fontSize: 23,
    fontWeight: "400",
    letterSpacing: -0.25,
  },
  messageList: { flexGrow: 1, paddingHorizontal: 11 },
  messageRow: { flexDirection: "row", alignItems: "flex-end", marginVertical: 5 },
  groupedRow: { marginVertical: 1 },
  mineRow: { justifyContent: "flex-end" },
  otherRow: { justifyContent: "flex-start" },
  bubble: {
    maxWidth: "74%",
    minHeight: 42,
    justifyContent: "center",
    overflow: "hidden",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 22,
  },
  imageBubble: {
    width: 200,
    height: 200,
    borderRadius: 16,
  },
  bubbleImage: {
    padding: 0,
    paddingHorizontal: 0,
    paddingVertical: 0,
    minHeight: 0,
    backgroundColor: "transparent",
  },
  mineBubble: { backgroundColor: BLUE },
  otherBubble: { backgroundColor: OTHER_BUBBLE },
  messageText: { fontSize: 17, lineHeight: 22, letterSpacing: -0.43 },
  composerWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    paddingHorizontal: 11,
    paddingTop: 7,
    paddingBottom: 10,
  },
  composer: {
    minHeight: 48,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 50,
    backgroundColor: "rgba(230,230,230,0.50)",
    elevation: 3,
  },
  composerRim: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 50,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.72)",
  },
  input: {
    zIndex: 1,
    flex: 1,
    minHeight: 48,
    color: "#000000",
    fontSize: 18,
    paddingLeft: 22,
    paddingRight: 3,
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
