import { Platform, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import ConversationListScreen from './ConversationListScreen';
import WebSplitChatView from './WebSplitChatView';

// 대화 선택 시 필요한 상대 정보를 채팅 라우트로 전달합니다.
// 웹 환경이거나 화면 너비가 넓은 경우 인스타그램 DM 스타일의 1/3:2/3 분할 뷰를 표시합니다.
export default function App() {
    const router = useRouter();
    const { width } = useWindowDimensions();
    const isSplitLayout = Platform.OS === 'web' || width >= 768;

    if (isSplitLayout) {
        return <WebSplitChatView />;
    }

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
