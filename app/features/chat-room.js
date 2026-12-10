import { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import ChatScreen from '../screens/ChatScreen';
import {
    createChatMessage,
    fetchChatMessages,
    getLocalConversationMessages,
} from '../services/chatApi';
import { publishConversationUpdate } from '../services/conversationEvents';

export default function ChatRoomRoute() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const conversationId = params.conversationId || '1';

    const [messages, setMessages] = useState(() => getLocalConversationMessages(conversationId));
    const [isLoading, setIsLoading] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    const loadMessages = useCallback(async ({ showLoading = false } = {}) => {
        if (showLoading) setIsLoading(true);
        setErrorMessage('');
        try {
            const data = await fetchChatMessages({ conversationId });
            setMessages(data);
        } catch (error) {
            setErrorMessage(error.message || '메시지를 불러오지 못했습니다.');
        } finally {
            if (showLoading) setIsLoading(false);
        }
    }, [conversationId]);

    useEffect(() => {
        loadMessages();
    }, [loadMessages]);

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
            onSendMessage={handleSendMessage}
            onMessageSent={handleConversationUpdate}
            onBack={() => router.back()}
            initialSearch={params.search === 'true'}
        />
    );
}
