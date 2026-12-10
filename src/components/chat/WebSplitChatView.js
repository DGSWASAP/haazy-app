import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ConversationListScreen from './ConversationListScreen';
import ChatScreen from './ChatScreen';
import {
    fetchConversations,
    fetchChatMessages,
    createChatMessage,
    getLocalConversationMessages,
    BRAND_COLOR,
} from '../../services/chatApi';
import { publishConversationUpdate, subscribeToConversationUpdates } from '../../services/conversationEvents';

export default function WebSplitChatView({ initialConversationId = null }) {
    const [conversations, setConversations] = useState([]);
    const [selectedConversation, setSelectedConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [isLoadingMessages, setIsLoadingMessages] = useState(false);
    const [isSending, setIsSending] = useState(false);

    // 대화 목록 로드
    useEffect(() => {
        let isMounted = true;
        fetchConversations().then((data) => {
            if (!isMounted) return;
            setConversations(data);
            if (initialConversationId) {
                const found = data.find((c) => String(c.id) === String(initialConversationId));
                if (found) setSelectedConversation(found);
            } else if (data.length > 0) {
                setSelectedConversation(data[0]);
            }
        });
        return () => { isMounted = false; };
    }, [initialConversationId]);

    // 실시간 대화 갱신 구독 (메시지가 오거나 보낼 때 즉시 최상단으로 재정렬)
    useEffect(() => {
        return subscribeToConversationUpdates((updatedConv) => {
            setConversations((prev) => {
                const existing = prev.find((c) => String(c.id) === String(updatedConv.id));
                const merged = { ...existing, ...updatedConv };
                const rest = prev.filter((c) => String(c.id) !== String(updatedConv.id));
                return [merged, ...rest];
            });
        });
    }, []);

    // 선택된 대화의 메시지 로드
    useEffect(() => {
        if (!selectedConversation) {
            setMessages([]);
            return;
        }

        const convId = selectedConversation.id;
        setMessages(getLocalConversationMessages(convId));
        setIsLoadingMessages(true);

        let isMounted = true;
        fetchChatMessages({ conversationId: convId })
            .then((loadedMessages) => {
                if (isMounted) setMessages(loadedMessages);
            })
            .finally(() => {
                if (isMounted) setIsLoadingMessages(false);
            });

        return () => { isMounted = false; };
    }, [selectedConversation?.id]);

    const handleSelectConversation = (conversation) => {
        setSelectedConversation(conversation);
    };

    const handleSendMessage = useCallback(async (newMessage) => {
        if (!selectedConversation) return false;
        const convId = selectedConversation.id;
        setIsSending(true);
        try {
            const saved = await createChatMessage({ conversationId: convId, message: newMessage });
            setMessages((prev) => [...prev, saved]);

            // 대화 목록에서 현재 대화를 즉시 맨 위로 올림
            const nowIso = new Date().toISOString();
            setConversations((prev) => {
                const conv = prev.find((c) => String(c.id) === String(convId));
                const updatedConv = {
                    ...(conv || selectedConversation),
                    lastMessage: newMessage.text || '사진을 보냈습니다.',
                    updatedAt: nowIso,
                    unread: false,
                };
                const rest = prev.filter((c) => String(c.id) !== String(convId));
                return [updatedConv, ...rest];
            });

            return true;
        } catch {
            return false;
        } finally {
            setIsSending(false);
        }
    }, [selectedConversation]);

    const handleMessageSent = useCallback((newMessage) => {
        if (!selectedConversation) return;
        publishConversationUpdate({
            id: String(selectedConversation.id),
            name: selectedConversation.name,
            avatar: selectedConversation.avatar,
            lastMessage: newMessage.text || '사진을 보냈습니다.',
            unread: false,
            updatedAt: newMessage.createdAt || new Date().toISOString(),
        });
    }, [selectedConversation]);

    return (
        <View style={styles.webContainer}>
            {/* 좌측 1/3: 대화 목록 */}
            <View style={styles.leftColumn}>
                <ConversationListScreen
                    isSplitView
                    selectedConversationId={selectedConversation?.id}
                    onSelectConversation={handleSelectConversation}
                />
            </View>

            {/* 우측 2/3: 채팅 화면 */}
            <View style={styles.rightColumn}>
                {selectedConversation ? (
                    <ChatScreen
                        key={selectedConversation.id}
                        conversationId={selectedConversation.id}
                        partnerId={selectedConversation.partnerId || ''}
                        partnerName={selectedConversation.name}
                        partnerAvatar={selectedConversation.avatar}
                        initialMessages={messages}
                        isLoading={isLoadingMessages}
                        isSending={isSending}
                        onSendMessage={handleSendMessage}
                        onMessageSent={handleMessageSent}
                        isSplitView
                    />
                ) : (
                    <View style={styles.emptyContainer}>
                        <View style={styles.emptyIconCircle}>
                            <Ionicons name="chatbubbles-outline" size={44} color="#172033" />
                        </View>
                        <Text style={styles.emptyTitle}>내 메시지</Text>
                        <Text style={styles.emptySubtitle}>
                            이웃과 심부름 요청 및 진행 상황을 공유해보세요.
                        </Text>
                        {conversations.length > 0 && (
                            <Pressable
                                style={styles.startChatButton}
                                onPress={() => setSelectedConversation(conversations[0])}
                            >
                                <Text style={styles.startChatButtonText}>대화 시작하기</Text>
                            </Pressable>
                        )}
                    </View>
                )}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    webContainer: {
        flex: 1,
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        height: '100%',
        width: '100%',
    },
    leftColumn: {
        flex: 1,
        borderRightWidth: 1,
        borderRightColor: '#EEF0F3',
        maxWidth: 420,
        minWidth: 320,
        height: '100%',
        backgroundColor: '#FFFFFF',
    },
    rightColumn: {
        flex: 2,
        height: '100%',
        backgroundColor: '#FFFFFF',
    },
    emptyContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
        backgroundColor: '#FFFFFF',
    },
    emptyIconCircle: {
        width: 88,
        height: 88,
        borderRadius: 44,
        borderWidth: 2,
        borderColor: '#172033',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    emptyTitle: {
        fontSize: 22,
        fontWeight: '700',
        color: '#172033',
        marginBottom: 8,
    },
    emptySubtitle: {
        fontSize: 14,
        color: '#8E96A3',
        textAlign: 'center',
        maxWidth: 280,
        marginBottom: 20,
        lineHeight: 20,
    },
    startChatButton: {
        backgroundColor: BRAND_COLOR,
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 8,
    },
    startChatButtonText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
    },
});
