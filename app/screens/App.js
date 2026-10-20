import { useRouter } from 'expo-router';
import ConversationListScreen from './ConversationListScreen';

// 대화 선택 시 필요한 상대 정보를 채팅 라우트로 전달합니다.
export default function App() {
    const router = useRouter();

    return (
        <ConversationListScreen
            onSelectConversation={(conversation) => router.push({
                pathname: '/chat',
                params: {
                    conversationId: conversation.id,
                    partnerId: conversation.partnerId || '',
                    partnerName: conversation.name,
                    partnerAvatar: conversation.avatar || '',
                },
            })}
        />
    );
}
