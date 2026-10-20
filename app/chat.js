import { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import ChatScreen from './screens/ChatScreen';
import {
    createChatMessage,
    fetchChatMessages,
    getChatApiConfigError,
} from './services/chatApi';
import { publishConversationUpdate } from './services/conversationEvents';

// 채팅 화면과 API 상태를 연결하는 라우트입니다.
export default function ChatPage() {
    const params = useLocalSearchParams();
    const conversationId = params.conversationId || process.env.EXPO_PUBLIC_DEFAULT_CONVERSATION_ID;
    const [messages, setMessages] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSending, setIsSending] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const configError = getChatApiConfigError();
    const apiEnabled = !configError && !!conversationId;

    const loadMessages = useCallback(async ({ showLoading = true } = {}) => {
        // Keep the chat UI immediately usable before a backend is configured.
        if (!apiEnabled) {
            setIsLoading(false);
            return;
        }

        if (showLoading) setIsLoading(true);
        setErrorMessage('');
        try {
            // Add the signed-in user's token here when authentication is added.
            setMessages(await fetchChatMessages({ conversationId }));
        } catch (error) {
            setErrorMessage(error.message || '메시지를 불러오지 못했습니다.');
        } finally {
            if (showLoading) setIsLoading(false);
        }
    }, [apiEnabled, conversationId]);

    useEffect(() => {
        loadMessages();
    }, [loadMessages]);

    useEffect(() => {
        if (!apiEnabled) return undefined;

        // 상대방의 읽음 상태와 새 메시지를 주기적으로 반영합니다.
        const refreshTimer = setInterval(() => loadMessages({ showLoading: false }), 10000);
        return () => clearInterval(refreshTimer);
    }, [apiEnabled, loadMessages]);

    const handleSendMessage = useCallback(async (message) => {
        if (!conversationId) return;

        setIsSending(true);
        setErrorMessage('');
        try {
            const savedMessage = await createChatMessage({ conversationId, message });
            setMessages((currentMessages) => [...currentMessages, savedMessage]);
            return true;
        } catch (error) {
            setErrorMessage(error.message || '메시지를 보내지 못했습니다.');
            return false;
        } finally {
            setIsSending(false);
        }
    }, [conversationId]);

    const handleConversationUpdate = useCallback((message) => {
        if (!conversationId) return;

        publishConversationUpdate({
            id: String(conversationId),
            name: params.partnerName || 'Lewis',
            avatar: params.partnerAvatar || null,
            lastMessage: message.text || '사진을 보냈습니다.',
            unread: false,
            updatedAt: message.createdAt || new Date().toISOString(),
        });
    }, [conversationId, params.partnerAvatar, params.partnerName]);

    return (
        <ChatScreen
            conversationId={conversationId}
            partnerId={params.partnerId || ''}
            partnerName={params.partnerName || 'Lewis'}
            partnerAvatar={params.partnerAvatar || null}
            initialMessages={messages}
            isLoading={isLoading}
            isSending={isSending}
            errorMessage={errorMessage}
            onRetry={loadMessages}
            onSendMessage={apiEnabled ? handleSendMessage : undefined}
            onMessageSent={handleConversationUpdate}
        />
    );
}
