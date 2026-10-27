import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

let ImagePicker = null;
try {
    ImagePicker = require('expo-image-picker');
} catch {
    // The action handler explains how to enable photo picking after a rebuild.
}

export default function ChatScreen({
    conversationId,
    partnerId,
    partnerName = 'Lewis',
    partnerAvatar = null,
    initialMessages = [],
    onSendMessage,
    isLoading = false,
    isSending = false,
    errorMessage = '',
    onRetry,
    onBack,
    onMessageSent,
}) {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const [messages, setMessages] = useState(initialMessages);
    const [input, setInput] = useState('');
    const [attachment, setAttachment] = useState(null);
    const [keyboardVisible, setKeyboardVisible] = useState(false);
    const flatListRef = useRef(null);

    useEffect(() => {
        setMessages(initialMessages);
    }, [initialMessages]);

    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
        const showSubscription = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
        const hideSubscription = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

    async function pickPhoto() {
        if (!ImagePicker) {
            Alert.alert('사진 첨부 준비 중', '새 Android 빌드가 필요합니다. npx expo run:android로 다시 설치한 뒤 사진을 선택할 수 있습니다.');
            return;
        }
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) return;

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: false,
            quality: 0.85,
            selectionLimit: 1,
        });

        if (!result.canceled) {
            const asset = result.assets[0];
            setAttachment({ uri: asset.uri, mimeType: asset.mimeType || 'image/jpeg', name: asset.fileName || 'photo.jpg' });
        }
    }

    async function handleSend() {
        const text = input.trim();
        if (!text && !attachment) return;

        const newMessage = {
            id: Date.now().toString(),
            text,
            from: 'user',
            createdAt: new Date().toISOString(),
            attachment,
        };

        setInput('');
        if (onSendMessage) {
            const wasSaved = await onSendMessage(newMessage);
            if (wasSaved === false) {
                setInput(text);
                return;
            }
        } else {
            setMessages((currentMessages) => [...currentMessages, newMessage]);
        }
        // 대화 목록이 최근 메시지와 시간으로 즉시 갱신되도록 알립니다.
        onMessageSent?.(newMessage);
        setAttachment(null);
    }

    function renderAvatar(size) {
        if (partnerAvatar) {
            return <Image source={{ uri: partnerAvatar }} style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]} />;
        }
        return (
            <View style={[styles.avatarFallback, { width: size, height: size, borderRadius: size / 2 }]}>
                <Text style={[styles.avatarInitial, { fontSize: size * 0.42 }]}>{partnerName?.[0]?.toUpperCase() || 'U'}</Text>
            </View>
        );
    }

    function renderMessage({ item, index }) {
        const isMine = item.from === 'user';
        const reversed = [...messages].reverse();
        // inverted list에서는 앞 항목이 시간상 더 최신(화면상 아래) 메시지입니다.
        const newerMessage = reversed[index - 1];
        const olderMessage = reversed[index + 1];
        const connectsToNewer = newerMessage?.from === item.from;
        const connectsToOlder = olderMessage?.from === item.from;
        const showAvatar = !isMine && !connectsToNewer;
        const imageUrl = item.imageUrl || item.attachment?.uri;
        const latestOwnMessage = [...messages].reverse().find((message) => message.from === 'user');
        const showReadReceipt = isMine && !!item.readAt && item.id === latestOwnMessage?.id;
        const connectedCornerStyle = isMine
            ? {
                borderTopRightRadius: connectsToOlder ? 6 : 22,
                borderBottomRightRadius: connectsToNewer ? 6 : 22,
            }
            : {
                borderTopLeftRadius: connectsToOlder ? 6 : 22,
                borderBottomLeftRadius: connectsToNewer ? 6 : 22,
            };

        return (
            <View style={[styles.messageRow, isMine ? styles.mineRow : styles.otherRow, (connectsToNewer || connectsToOlder) && styles.groupedMessageRow]}>
                {!isMine && <View style={styles.avatarSlot}>{showAvatar && renderAvatar(30)}</View>}
                <View style={styles.messageBody}>
                    <View style={[styles.bubble, isMine ? styles.mineBubble : styles.otherBubble, connectedCornerStyle]}>
                        {!!imageUrl && <Image source={{ uri: imageUrl }} style={styles.messageImage} />}
                        {!!item.text && <Text style={[styles.messageText, { color: isMine ? '#FFFFFF' : '#000000' }]}>{item.text}</Text>}
                    </View>
                    {showReadReceipt && <Text style={styles.readReceipt}>읽음</Text>}
                </View>
            </View>
        );
    }

    return (
        <View style={styles.root}>
            <StatusBar style="dark" translucent backgroundColor="transparent" />
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                // Keep the composer inside the resized window on both platforms.
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                <SafeAreaView edges={['left', 'right']} style={styles.safeArea}>
                    <FlatList
                        ref={flatListRef}
                        data={[...messages].reverse()}
                        keyExtractor={(item) => item.id.toString()}
                        renderItem={renderMessage}
                        inverted
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                        contentContainerStyle={[styles.messageList, { paddingBottom: insets.top + 72 }]}
                        ListEmptyComponent={isLoading ? <Text style={styles.loadingText}>메시지를 불러오는 중...</Text> : <Text style={styles.emptyText}>첫 메시지를 보내 대화를 시작해 보세요.</Text>}
                    />

                    <View style={[styles.header, { height: insets.top + 64, paddingTop: insets.top }]}>
                        <Pressable accessibilityRole="button" accessibilityLabel="뒤로 가기" hitSlop={12} onPress={() => onBack ? onBack() : router.back()} style={styles.headerControl}>
                            <Ionicons name="chevron-back" size={29} color="#8A8A8A" />
                        </Pressable>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${partnerName} 프로필 보기`}
                            onPress={() => router.push({ pathname: '/profile', params: { partnerId: partnerId || '', partnerName, partnerAvatar: partnerAvatar || '' } })}
                            style={styles.profileArea}
                        >
                            {renderAvatar(40)}
                            <Text numberOfLines={1} style={styles.headerName}>{partnerName}</Text>
                        </Pressable>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="채팅 정보"
                            hitSlop={12}
                            onPress={() => router.push({ pathname: '/info', params: { conversationId: conversationId || '', partnerId: partnerId || '', partnerName, partnerAvatar: partnerAvatar || '' } })}
                            style={styles.headerControl}
                        >
                            <Ionicons name="information-circle-outline" size={27} color="#777777" />
                        </Pressable>
                    </View>

                    {!!errorMessage && (
                        <Pressable accessibilityRole="button" onPress={onRetry} disabled={!onRetry} style={[styles.errorBanner, { top: insets.top + 70 }]}>
                            <Text style={styles.errorText}>{errorMessage}{onRetry ? ' 다시 시도' : ''}</Text>
                        </Pressable>
                    )}

                    <View style={[styles.composerWrap, { paddingBottom: keyboardVisible ? 8 : Math.max(insets.bottom, 10) }]}>
                        <View style={styles.composer}>
                            {attachment && (
                                <View style={styles.attachmentPreview}>
                                    <Image source={{ uri: attachment.uri }} style={styles.attachmentImage} />
                                    <Pressable accessibilityRole="button" accessibilityLabel="첨부 사진 제거" onPress={() => setAttachment(null)} style={styles.removeAttachment}>
                                        <Ionicons name="close-circle" size={16} color="#555555" />
                                    </Pressable>
                                </View>
                            )}
                            <TextInput
                                accessibilityLabel="메시지 입력"
                                style={styles.input}
                                value={input}
                                onChangeText={setInput}
                                placeholder={attachment ? '사진에 메시지 추가' : '메시지를 입력하세요'}
                                placeholderTextColor="#8F8F8F"
                                multiline
                                maxLength={2000}
                                textAlignVertical="center"
                            />
                            <Pressable accessibilityRole="button" accessibilityLabel="사진 첨부" hitSlop={10} onPress={pickPhoto} style={styles.iconButton}>
                                <Ionicons name="add" size={23} color="#5D6672" />
                            </Pressable>
                        </View>
                        <Pressable accessibilityRole="button" accessibilityLabel="메시지 보내기" disabled={(!input.trim() && !attachment) || isSending} hitSlop={10} onPress={handleSend} style={[styles.sendButton, (input.trim() || attachment) && !isSending ? styles.sendButtonActive : styles.sendButtonInactive]}>
                            <Ionicons name={isSending ? 'time-outline' : 'arrow-up'} size={21} color="#FFFFFF" />
                        </Pressable>
                    </View>
                </SafeAreaView>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#FFFFFF' },
    safeArea: { flex: 1 },
    header: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', zIndex: 20, backgroundColor: '#FFFFFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E7E9ED' },
    headerControl: { width: 42, height: 48, alignItems: 'center', justifyContent: 'center' },
    profileArea: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
    avatar: { borderWidth: 1, borderColor: '#E2E5EA' },
    avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#5066F6', borderWidth: 0 },
    avatarInitial: { color: '#FFFFFF', fontWeight: '700' },
    headerName: { flexShrink: 1, color: '#172033', fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
    errorBanner: { position: 'absolute', zIndex: 25, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: '#FFF1F1', borderWidth: 1, borderColor: '#FFD8D8' },
    errorText: { color: '#B42318', fontSize: 13 },
    messageList: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
    loadingText: { marginTop: 28, textAlign: 'center', color: '#8E96A3', fontSize: 14 },
    emptyText: { marginTop: 28, textAlign: 'center', color: '#8E96A3', fontSize: 14 },
    messageRow: { flexDirection: 'row', alignItems: 'flex-end', marginVertical: 4 },
    groupedMessageRow: { marginVertical: 1 },
    mineRow: { justifyContent: 'flex-end' },
    otherRow: { justifyContent: 'flex-start' },
    avatarSlot: { width: 34, minHeight: 30, alignItems: 'flex-start', justifyContent: 'flex-end' },
    messageBody: { maxWidth: '78%' },
    bubble: { minHeight: 40, justifyContent: 'center', overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 10 },
    mineBubble: { backgroundColor: '#4065F6', borderRadius: 18 },
    otherBubble: { backgroundColor: '#F0F2F5', borderRadius: 18 },
    messageText: { fontSize: 16, lineHeight: 22, letterSpacing: -0.2 },
    readReceipt: { alignSelf: 'flex-end', marginTop: 3, marginRight: 2, color: '#8E96A3', fontSize: 11 },
    messageImage: { width: 208, height: 208, marginBottom: 7, borderRadius: 12, resizeMode: 'cover' },
    composerWrap: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, backgroundColor: '#FFFFFF', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E7E9ED' },
    composer: { flex: 1, minHeight: 48, maxHeight: 120, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', borderRadius: 24, backgroundColor: '#F2F4F7', borderWidth: 1, borderColor: '#E7E9ED' },
    attachmentPreview: { zIndex: 1, width: 38, height: 38, marginLeft: 8 },
    attachmentImage: { width: 38, height: 38, borderRadius: 9 },
    removeAttachment: { position: 'absolute', top: -5, right: -5, backgroundColor: '#FFFFFF', borderRadius: 8 },
    input: { flex: 1, minHeight: 48, maxHeight: 104, color: '#172033', fontSize: 16, lineHeight: 22, paddingLeft: 16, paddingRight: 4, paddingVertical: 11 },
    iconButton: { width: 42, height: 48, alignItems: 'center', justifyContent: 'center' },
    sendButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
    sendButtonActive: { backgroundColor: '#4065F6' },
    sendButtonInactive: { backgroundColor: '#C8CDD6' },
});
