const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, '');
const MESSAGES_PATH_TEMPLATE = process.env.EXPO_PUBLIC_CHAT_MESSAGES_PATH || '/conversations/:conversationId/messages';
const CONVERSATION_INFO_PATH_TEMPLATE = process.env.EXPO_PUBLIC_CONVERSATION_INFO_PATH || '/conversations/:conversationId';

function messagesUrl(conversationId) {
    const path = MESSAGES_PATH_TEMPLATE.replace(':conversationId', encodeURIComponent(conversationId));
    return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

function conversationInfoUrl(conversationId) {
    const path = CONVERSATION_INFO_PATH_TEMPLATE.replace(':conversationId', encodeURIComponent(conversationId));
    return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

function toMessage(rawMessage) {
    const sender = rawMessage.from ?? rawMessage.sender ?? rawMessage.senderType;
    return {
        id: String(rawMessage.id ?? rawMessage.messageId),
        text: rawMessage.text ?? rawMessage.content ?? '',
        from: sender === 'user' || sender === 'me' ? 'user' : 'other',
        createdAt: rawMessage.createdAt ?? rawMessage.created_at ?? new Date().toISOString(),
        readAt: rawMessage.readAt ?? rawMessage.read_at ?? rawMessage.readTimestamp ?? null,
        imageUrl: rawMessage.imageUrl ?? rawMessage.image_url ?? rawMessage.attachment?.url ?? null,
    };
}

async function requestJson(url, options = {}) {
    const response = await fetch(url, options);
    const body = await response.json().catch(() => null);

    if (!response.ok) {
        throw new Error(body?.message || body?.error || `요청에 실패했습니다. (${response.status})`);
    }

    return body;
}

export function getChatApiConfigError() {
    if (!API_BASE_URL || API_BASE_URL === 'https://api.example.com') {
        return 'EXPO_PUBLIC_API_BASE_URL을 실제 백엔드 주소로 설정하세요.';
    }
    return null;
}

export async function fetchChatMessages({ conversationId, accessToken }) {
    const responseBody = await requestJson(messagesUrl(conversationId), {
        headers: {
            Accept: 'application/json',
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
    });
    const messages = Array.isArray(responseBody) ? responseBody : (responseBody.messages ?? responseBody.data ?? []);
    return messages.map(toMessage);
}

// 기본 경로 또는 EXPO_PUBLIC_CONVERSATION_INFO_PATH로 대화 상세를 가져옵니다.
export async function fetchConversationInfo({ conversationId, accessToken }) {
    return requestJson(conversationInfoUrl(conversationId), {
        headers: {
            Accept: 'application/json',
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
    });
}

export async function createChatMessage({ conversationId, message, accessToken }) {
    const headers = {
        Accept: 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    };
    const hasAttachment = !!message.attachment;
    const requestBody = hasAttachment
        ? (() => {
            const formData = new FormData();
            formData.append('text', message.text);
            formData.append('createdAt', message.createdAt);
            formData.append('image', {
                uri: message.attachment.uri,
                name: message.attachment.name,
                type: message.attachment.mimeType,
            });
            return formData;
        })()
        : JSON.stringify({ text: message.text, createdAt: message.createdAt });

    const responseBody = await requestJson(messagesUrl(conversationId), {
        method: 'POST',
        headers: {
            ...headers,
            ...(!hasAttachment ? { 'Content-Type': 'application/json' } : {}),
        },
        // The server must derive the sender from the authenticated user; never send a user ID from the client.
        body: requestBody,
    });
    return toMessage(responseBody.message ?? responseBody.data ?? responseBody);
}

// ---------------------------------------------------------------------------
// 대화 목록
// ---------------------------------------------------------------------------
// TODO: 실제 엔드포인트로 교체
const CONVERSATIONS_PATH = process.env.EXPO_PUBLIC_CONVERSATIONS_PATH || '/conversations';

function toConversation(raw) {
    return {
        id: String(raw.id ?? raw.conversationId),
        partnerId: String(raw.partnerId ?? raw.userId ?? raw.partner?.id ?? ''),
        name: raw.partnerName ?? raw.name ?? raw.username ?? 'Unknown',
        avatar: raw.partnerAvatar ?? raw.avatar ?? raw.profileImage ?? null,
        lastMessage: raw.lastMessage ?? raw.lastMessageText ?? raw.preview ?? '',
        unread: raw.unread ?? raw.hasUnread ?? false,
        updatedAt: raw.updatedAt ?? raw.updated_at ?? raw.lastMessageAt ?? raw.last_message_at ?? null,
    };
}

export async function fetchConversations({ accessToken } = {}) {
    // 백엔드 주소가 없을 때도 첫 화면은 바로 사용할 수 있도록 기본 목록을 표시합니다.
    if (process.env.EXPO_PUBLIC_USE_MOCK_API === 'true' || !API_BASE_URL) {
        return MOCK_CONVERSATIONS;
    }

    const url = `${API_BASE_URL}${CONVERSATIONS_PATH}`;
    const body = await requestJson(url, {
        headers: {
            Accept: 'application/json',
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
    });

    const list = Array.isArray(body) ? body : (body.conversations ?? body.data ?? []);
    return list.map(toConversation);
}

// 백엔드 연결 전까지 쓰는 mock 데이터
const MOCK_CONVERSATIONS = [
    { id: '1',  name: 'User 1',  avatar: 'https://storage.googleapis.com/tagjs-prod.appspot.com/v1/MjLk0hkvaY/xokqhamu_expires_30_days.png',  lastMessage: 'message', unread: false, updatedAt: '2026-09-22T08:00:00.000Z' },
    { id: '2',  name: 'User 2',  avatar: 'https://storage.googleapis.com/tagjs-prod.appspot.com/v1/MjLk0hkvaY/uosd07gu_expires_30_days.png',  lastMessage: 'message', unread: true, updatedAt: '2026-09-22T08:01:00.000Z' },
    { id: '3',  name: 'User 3',  avatar: 'https://storage.googleapis.com/tagjs-prod.appspot.com/v1/MjLk0hkvaY/jmtljn8y_expires_30_days.png',  lastMessage: 'message', unread: false, updatedAt: '2026-09-22T08:02:00.000Z' },
    { id: '4',  name: 'User 4',  avatar: 'https://storage.googleapis.com/tagjs-prod.appspot.com/v1/MjLk0hkvaY/1vldcyqt_expires_30_days.png',  lastMessage: 'message', unread: false, updatedAt: '2026-09-22T08:03:00.000Z' },
    { id: '5',  name: 'User 5',  avatar: 'https://storage.googleapis.com/tagjs-prod.appspot.com/v1/MjLk0hkvaY/a7bglghh_expires_30_days.png',  lastMessage: 'message', unread: true, updatedAt: '2026-09-22T08:04:00.000Z' },
    { id: '6',  name: 'User 6',  avatar: 'https://storage.googleapis.com/tagjs-prod.appspot.com/v1/MjLk0hkvaY/mk3c80tc_expires_30_days.png',  lastMessage: 'message', unread: false, updatedAt: '2026-09-22T08:05:00.000Z' },
    { id: '7',  name: 'User 7',  avatar: 'https://storage.googleapis.com/tagjs-prod.appspot.com/v1/MjLk0hkvaY/762dxruj_expires_30_days.png',  lastMessage: 'message', unread: true, updatedAt: '2026-09-22T08:06:00.000Z' },
    { id: '8',  name: 'User 8',  avatar: 'https://storage.googleapis.com/tagjs-prod.appspot.com/v1/MjLk0hkvaY/7m2i5dea_expires_30_days.png',  lastMessage: 'message', unread: false, updatedAt: '2026-09-22T08:07:00.000Z' },
    { id: '9',  name: 'User 9',  avatar: 'https://storage.googleapis.com/tagjs-prod.appspot.com/v1/MjLk0hkvaY/wotkqk8f_expires_30_days.png',  lastMessage: 'message', unread: true, updatedAt: '2026-09-22T08:08:00.000Z' },
    { id: '10', name: 'User 10', avatar: 'https://storage.googleapis.com/tagjs-prod.appspot.com/v1/MjLk0hkvaY/2q9nrc0f_expires_30_days.png',  lastMessage: 'message', unread: false, updatedAt: '2026-09-22T08:09:00.000Z' },
];
