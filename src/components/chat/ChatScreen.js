import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
    Alert,
    FlatList,
    Image,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { BRAND_COLOR } from '../../services/chatApi';

let ImagePicker = null;
try {
    ImagePicker = require('expo-image-picker');
} catch {}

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
    initialSearch = false,
    isSplitView = false,
}) {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const [messages, setMessages] = useState(initialMessages);
    const [input, setInput] = useState('');
    const [attachment, setAttachment] = useState(null);
    const [keyboardVisible, setKeyboardVisible] = useState(false);
    const [selectedFullImage, setSelectedFullImage] = useState(null);

    // 검색 관련 상태
    const [isSearching, setIsSearching] = useState(initialSearch);
    const [searchQuery, setSearchQuery] = useState('');
    const searchInputRef = useRef(null);

    const flatListRef = useRef(null);

    useEffect(() => {
        setMessages(initialMessages);
    }, [initialMessages]);

    useEffect(() => {
        if (initialSearch) {
            setIsSearching(true);
            setTimeout(() => searchInputRef.current?.focus(), 250);
        }
    }, [initialSearch]);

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
            Alert.alert('사진 첨부 준비 중', '새 빌드가 필요합니다.');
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
            setAttachment({
                uri: asset.uri,
                mimeType: asset.mimeType || 'image/jpeg',
                name: asset.fileName || 'photo.jpg',
            });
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
            imageUrl: attachment?.uri || null,
        };

        setInput('');
        setAttachment(null);

        if (onSendMessage) {
            const wasSaved = await onSendMessage(newMessage);
            if (wasSaved === false) {
                setInput(text);
                return;
            }
        } else {
            setMessages((currentMessages) => [...currentMessages, newMessage]);
        }
        onMessageSent?.(newMessage);
    }

    function renderAvatar(size) {
        if (partnerAvatar) {
            return (
                <Image
                    source={{ uri: partnerAvatar }}
                    style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
                />
            );
        }
        return (
            <View style={[styles.avatarFallback, { width: size, height: size, borderRadius: size / 2 }]}>
                <Text style={[styles.avatarInitial, { fontSize: size * 0.42 }]}>
                    {partnerName?.[0]?.toUpperCase() || 'U'}
                </Text>
            </View>
        );
    }

    const normalizedQuery = searchQuery.trim().toLowerCase();
    const matchedCount = normalizedQuery
        ? messages.filter((m) => m.text?.toLowerCase().includes(normalizedQuery)).length
        : 0;

    function renderMessage({ item, index }) {
        const isMine = item.from === 'user';
        const reversed = [...messages].reverse();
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
                borderTopRightRadius: connectsToOlder ? 6 : 20,
                borderBottomRightRadius: connectsToNewer ? 6 : 20,
            }
            : {
                borderTopLeftRadius: connectsToOlder ? 6 : 20,
                borderBottomLeftRadius: connectsToNewer ? 6 : 20,
            };

        const hasImage = !!imageUrl;
        const hasText = !!item.text && item.text.trim().length > 0;
        const isMatched = normalizedQuery && item.text?.toLowerCase().includes(normalizedQuery);

        return (
            <View style={[styles.messageRow, isMine ? styles.mineRow : styles.otherRow, (connectsToNewer || connectsToOlder) && styles.groupedMessageRow]}>
                {!isMine && <View style={styles.avatarSlot}>{showAvatar && renderAvatar(32)}</View>}
                <View style={styles.messageBody}>
                    {/* 사진만 있는 경우: 말풍선 배경/패딩 없이 사진만 단독으로 표시 및 borderRadius 적용 */}
                    {hasImage && !hasText && (
                        <Pressable onPress={() => setSelectedFullImage(imageUrl)} style={styles.standaloneImageWrap}>
                            <Image
                                source={{ uri: imageUrl }}
                                style={styles.standaloneImage}
                            />
                        </Pressable>
                    )}

                    {/* 사진과 텍스트가 모두 있는 경우 */}
                    {hasImage && hasText && (
                        <View style={styles.compoundMessageWrap}>
                            <Pressable onPress={() => setSelectedFullImage(imageUrl)}>
                                <Image
                                    source={{ uri: imageUrl }}
                                    style={[styles.standaloneImage, styles.compoundImage]}
                                />
                            </Pressable>
                            <View style={[
                                styles.bubble,
                                isMine ? styles.mineBubble : styles.otherBubble,
                                connectedCornerStyle,
                                isMatched && styles.matchedBubble,
                            ]}>
                                <Text style={[styles.messageText, { color: isMine ? '#FFFFFF' : '#111111' }]}>{item.text}</Text>
                            </View>
                        </View>
                    )}

                    {/* 텍스트만 있는 경우 */}
                    {!hasImage && (
                        <View style={[
                            styles.bubble,
                            isMine ? styles.mineBubble : styles.otherBubble,
                            connectedCornerStyle,
                            isMatched && styles.matchedBubble,
                        ]}>
                            <Text style={[styles.messageText, { color: isMine ? '#FFFFFF' : '#111111' }]}>{item.text}</Text>
                        </View>
                    )}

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
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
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
                        contentContainerStyle={[
                            styles.messageList,
                            { paddingBottom: insets.top + (isSearching ? 116 : 72) },
                        ]}
                        ListEmptyComponent={
                            isLoading ? (
                                <Text style={styles.loadingText}>메시지를 불러오는 중...</Text>
                            ) : (
                                <Text style={styles.emptyText}>첫 메시지를 보내 심부름 대화를 시작해 보세요.</Text>
                            )
                        }
                    />

                    {/* 상단 헤더 */}
                    <View style={[styles.header, { height: insets.top + 60, paddingTop: insets.top }]}>
                        {!isSplitView && (
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="뒤로 가기"
                                hitSlop={12}
                                onPress={() => (onBack ? onBack() : router.back())}
                                style={styles.headerControl}
                            >
                                <Ionicons name="chevron-back" size={28} color="#222222" />
                            </Pressable>
                        )}
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${partnerName} 프로필 보기`}
                            onPress={() =>
                                router.push({
                                    pathname: '/profile',
                                    params: {
                                        partnerId: partnerId || '',
                                        partnerName,
                                        partnerAvatar: partnerAvatar || '',
                                    },
                                })
                            }
                            style={[styles.profileArea, isSplitView && { paddingLeft: 16 }]}
                        >
                            {renderAvatar(38)}
                            <Text numberOfLines={1} style={styles.headerName}>
                                {partnerName}
                            </Text>
                        </Pressable>

                        <View style={styles.headerActions}>
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="대화 검색"
                                hitSlop={10}
                                onPress={() => {
                                    setIsSearching((prev) => {
                                        if (!prev) setTimeout(() => searchInputRef.current?.focus(), 150);
                                        return !prev;
                                    });
                                }}
                                style={styles.headerControl}
                            >
                                <Ionicons
                                    name={isSearching ? 'search' : 'search-outline'}
                                    size={23}
                                    color={isSearching ? BRAND_COLOR : '#666666'}
                                />
                            </Pressable>

                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="채팅 정보"
                                hitSlop={10}
                                onPress={() =>
                                    router.push({
                                        pathname: '/info',
                                        params: {
                                            conversationId: conversationId || '',
                                            partnerId: partnerId || '',
                                            partnerName,
                                            partnerAvatar: partnerAvatar || '',
                                        },
                                    })
                                }
                                style={styles.headerControl}
                            >
                                <Ionicons name="information-circle-outline" size={25} color="#666666" />
                            </Pressable>
                        </View>
                    </View>

                    {/* 대화 검색창 바 */}
                    {isSearching && (
                        <View style={[styles.searchBarWrap, { top: insets.top + 60 }]}>
                            <View style={styles.searchBarInner}>
                                <Ionicons name="search" size={18} color="#697386" />
                                <TextInput
                                    ref={searchInputRef}
                                    style={styles.searchBarInput}
                                    value={searchQuery}
                                    onChangeText={setSearchQuery}
                                    placeholder="대화 내용 검색..."
                                    placeholderTextColor="#8F8F8F"
                                    returnKeyType="search"
                                />
                                {normalizedQuery.length > 0 && (
                                    <View style={styles.searchBadge}>
                                        <Text style={styles.searchBadgeText}>{matchedCount}건 일치</Text>
                                    </View>
                                )}
                                <Pressable
                                    onPress={() => {
                                        if (searchQuery) {
                                            setSearchQuery('');
                                        } else {
                                            setIsSearching(false);
                                        }
                                    }}
                                    hitSlop={8}
                                    style={styles.searchCloseBtn}
                                >
                                    <Ionicons name="close-circle" size={18} color="#8E96A3" />
                                </Pressable>
                            </View>
                        </View>
                    )}

                    {!!errorMessage && (
                        <Pressable accessibilityRole="button" onPress={onRetry} disabled={!onRetry} style={[styles.errorBanner, { top: insets.top + 66 }]}>
                            <Text style={styles.errorText}>{errorMessage}{onRetry ? ' 다시 시도' : ''}</Text>
                        </Pressable>
                    )}

                    {/* 메시지 입력바 (비율 조정 및 일체형 캡슐 바, 사진 2 스타일) */}
                    <View style={[styles.composerContainer, { paddingBottom: keyboardVisible ? 8 : Math.max(insets.bottom, 12) }]}>
                        <View style={styles.capsuleInputBar}>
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
                                placeholderTextColor="#9E9E9E"
                                multiline={false}
                                returnKeyType="send"
                                blurOnSubmit={false}
                                onSubmitEditing={handleSend}
                                onKeyPress={(e) => {
                                    if (Platform.OS === 'web' && e.nativeEvent?.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault?.();
                                        handleSend();
                                    }
                                }}
                            />

                            {/* (+) 사진 첨부 아이콘 */}
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="사진 첨부"
                                hitSlop={10}
                                onPress={pickPhoto}
                                style={styles.actionIconBtn}
                            >
                                <Ionicons name="add-circle-outline" size={26} color="#8E96A3" />
                            </Pressable>

                            {/* (➤) 전송 아이콘 (사진 2와 동일한 스타일 및 브랜드 컬러 #669EF6) */}
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="메시지 보내기"
                                disabled={(!input.trim() && !attachment) || isSending}
                                hitSlop={10}
                                onPress={handleSend}
                                style={styles.actionIconBtn}
                            >
                                <Ionicons
                                    name="send"
                                    size={22}
                                    color={(input.trim() || attachment) && !isSending ? BRAND_COLOR : '#CBD2DA'}
                                />
                            </Pressable>
                        </View>
                    </View>
                </SafeAreaView>
            </KeyboardAvoidingView>

            {/* 전체 화면 이미지 모달 */}
            <Modal visible={!!selectedFullImage} transparent animationType="fade">
                <View style={styles.modalOverlay}>
                    <Pressable style={styles.modalCloseButton} onPress={() => setSelectedFullImage(null)}>
                        <Ionicons name="close" size={28} color="#FFFFFF" />
                    </Pressable>
                    {selectedFullImage && (
                        <Image source={{ uri: selectedFullImage }} style={styles.fullImage} resizeMode="contain" />
                    )}
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#FFFFFF' },
    safeArea: { flex: 1 },
    header: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        zIndex: 20,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#EEF0F3',
    },
    headerControl: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    profileArea: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
    avatar: { borderWidth: 1, borderColor: '#E2E5EA' },
    avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: BRAND_COLOR },
    avatarInitial: { color: '#FFFFFF', fontWeight: '700' },
    headerName: { flexShrink: 1, color: '#172033', fontSize: 18, fontWeight: '700', letterSpacing: -0.2 },
    searchBarWrap: {
        position: 'absolute',
        left: 0,
        right: 0,
        zIndex: 19,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#EEF0F3',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 2,
    },
    searchBarInner: {
        height: 38,
        backgroundColor: '#F2F4F7',
        borderRadius: 19,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
    },
    searchBarInput: {
        flex: 1,
        height: '100%',
        marginLeft: 8,
        fontSize: 14,
        color: '#172033',
    },
    searchBadge: {
        backgroundColor: '#E0E7FF',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
        marginRight: 6,
    },
    searchBadgeText: { fontSize: 11, color: BRAND_COLOR, fontWeight: '600' },
    searchCloseBtn: { padding: 4 },
    errorBanner: {
        position: 'absolute',
        zIndex: 25,
        alignSelf: 'center',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 10,
        backgroundColor: '#FFF1F1',
        borderWidth: 1,
        borderColor: '#FFD8D8',
    },
    errorText: { color: '#B42318', fontSize: 13 },
    messageList: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
    loadingText: { marginTop: 28, textAlign: 'center', color: '#8E96A3', fontSize: 14 },
    emptyText: { marginTop: 28, textAlign: 'center', color: '#8E96A3', fontSize: 14 },
    messageRow: { flexDirection: 'row', alignItems: 'flex-end', marginVertical: 4 },
    groupedMessageRow: { marginVertical: 1 },
    mineRow: { justifyContent: 'flex-end' },
    otherRow: { justifyContent: 'flex-start' },
    avatarSlot: { width: 36, minHeight: 32, alignItems: 'flex-start', justifyContent: 'flex-end', marginRight: 6 },
    messageBody: { maxWidth: '75%' },
    bubble: {
        minHeight: 40,
        justifyContent: 'center',
        overflow: 'hidden',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
    },
    // 사용자 사진과 동일한 특징 컬러 #669EF6
    mineBubble: {
        backgroundColor: BRAND_COLOR,
    },
    otherBubble: {
        backgroundColor: 'rgba(235, 237, 240, 0.95)',
    },
    matchedBubble: {
        borderWidth: 2,
        borderColor: '#F59E0B',
    },
    messageText: { fontSize: 15, lineHeight: 21, letterSpacing: -0.2 },
    readReceipt: { alignSelf: 'flex-end', marginTop: 3, marginRight: 2, color: '#8E96A3', fontSize: 11 },

    // 사진 단독 표시 스타일
    standaloneImageWrap: {
        borderRadius: 18,
        overflow: 'hidden',
    },
    standaloneImage: {
        width: 230,
        height: 230,
        borderRadius: 18,
        resizeMode: 'cover',
        backgroundColor: '#F0F2F5',
    },
    compoundMessageWrap: { gap: 6 },
    compoundImage: { borderRadius: 16 },

    // 일체형 캡슐 바 디자인 (사진 2와 동일)
    composerContainer: {
        paddingHorizontal: 16,
        paddingTop: 8,
        backgroundColor: '#FFFFFF',
    },
    capsuleInputBar: {
        minHeight: 48,
        borderRadius: 25,
        backgroundColor: '#F1F3F6',
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 18,
        paddingRight: 8,
    },
    input: {
        flex: 1,
        minHeight: 42,
        color: '#111111',
        fontSize: 15,
        paddingVertical: 8,
        paddingRight: 8,
    },
    actionIconBtn: {
        width: 38,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    attachmentPreview: {
        width: 32,
        height: 32,
        marginRight: 8,
    },
    attachmentImage: {
        width: 32,
        height: 32,
        borderRadius: 8,
    },
    removeAttachment: {
        position: 'absolute',
        top: -4,
        right: -4,
        backgroundColor: '#FFFFFF',
        borderRadius: 8,
    },

    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.92)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCloseButton: {
        position: 'absolute',
        top: 50,
        right: 20,
        zIndex: 10,
        padding: 8,
        backgroundColor: 'rgba(0,0,0,0.5)',
        borderRadius: 20,
    },
    fullImage: {
        width: '92%',
        height: '80%',
    },
});
