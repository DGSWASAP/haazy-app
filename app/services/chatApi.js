export const BRAND_COLOR = '#669EF6';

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
        id: String(rawMessage.id ?? rawMessage.messageId ?? Date.now()),
        text: rawMessage.text ?? rawMessage.content ?? '',
        from: sender === 'user' || sender === 'me' ? 'user' : 'other',
        createdAt: rawMessage.createdAt ?? rawMessage.created_at ?? new Date().toISOString(),
        readAt: rawMessage.readAt ?? rawMessage.read_at ?? rawMessage.readTimestamp ?? null,
        imageUrl: rawMessage.imageUrl ?? rawMessage.image_url ?? rawMessage.attachment?.uri ?? rawMessage.attachment?.url ?? null,
        attachment: rawMessage.attachment ?? null,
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

// ---------------------------------------------------------------------------
// 심부름 거래(당근 형태) 대화 및 메시지 저장소
// ---------------------------------------------------------------------------
let MOCK_CONVERSATIONS = [
    {
        id: '1',
        partnerId: 'p1',
        name: '김민수 (편의점 심부름)',
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&q=80',
        lastMessage: 'CU 삼각김밥이랑 생수 문 앞에 놓아드렸습니다!',
        unread: false,
        updatedAt: new Date(Date.now() - 1000 * 60 * 5).toISOString(), // 5분 전
    },
    {
        id: '2',
        partnerId: 'p2',
        name: '이지은 (서류 전달)',
        avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80',
        lastMessage: '본관 3층 행정실에 서류 전달 완료했습니다.',
        unread: true,
        updatedAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(), // 30분 전
    },
    {
        id: '3',
        partnerId: 'p3',
        name: '박도현 (도서관 대출)',
        avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=200&q=80',
        lastMessage: '요청하신 전공 서적 대출해서 로비에 있어요.',
        unread: false,
        updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(), // 2시간 전
    },
    {
        id: '4',
        partnerId: 'p4',
        name: '최서연 (카페 테이크아웃)',
        avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=200&q=80',
        lastMessage: '아이스 아메리카노 픽업해서 출발합니다!',
        unread: false,
        updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(), // 5시간 전
    },
    {
        id: '5',
        partnerId: 'p5',
        name: '정우성 (우체국 등기)',
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80',
        lastMessage: '등기 접수 영수증 사진 보내드립니다.',
        unread: true,
        updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // 1일 전
    },
];

const MOCK_MESSAGES_BY_CONVERSATION = {
    '1': [
        {
            id: 'm1-1',
            text: '안녕하세요! CU 편의점에서 생수랑 참치마요 삼각김밥 부탁드립니다.',
            from: 'user',
            createdAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
        },
        {
            id: 'm1-2',
            text: '네 확인했습니다! 바로 구매해서 가겠습니다.',
            from: 'other',
            createdAt: new Date(Date.now() - 1000 * 60 * 10).toISOString(),
        },
        {
            id: 'm1-3',
            text: 'CU 삼각김밥이랑 생수 문 앞에 놓아드렸습니다!',
            from: 'other',
            createdAt: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
            readAt: new Date(Date.now() - 1000 * 60 * 4).toISOString(),
        },
    ],
    '2': [
        {
            id: 'm2-1',
            text: '본관 3층 행정실에 서류 봉투 전달 가능하실까요?',
            from: 'user',
            createdAt: new Date(Date.now() - 1000 * 60 * 40).toISOString(),
        },
        {
            id: 'm2-2',
            text: '본관 3층 행정실에 서류 전달 완료했습니다.',
            from: 'other',
            createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
        },
    ],
};

export function getLocalConversationMessages(conversationId) {
    const key = String(conversationId || '1');
    if (!MOCK_MESSAGES_BY_CONVERSATION[key]) {
        MOCK_MESSAGES_BY_CONVERSATION[key] = [];
    }
    return [...MOCK_MESSAGES_BY_CONVERSATION[key]];
}

// 메시지 전송 시 해당 대화를 맨 위로 올리고 lastMessage 및 updatedAt 갱신
export function addLocalConversationMessage(conversationId, message) {
    const key = String(conversationId || '1');
    const existing = getLocalConversationMessages(key);
    const parsed = toMessage(message);
    const updated = [...existing, parsed];
    MOCK_MESSAGES_BY_CONVERSATION[key] = updated;

    // 대화 목록의 updatedAt과 lastMessage 즉시 갱신 후 맨 앞으로 이동
    const nowIso = new Date().toISOString();
    const targetConv = MOCK_CONVERSATIONS.find((c) => String(c.id) === key);
    if (targetConv) {
        targetConv.lastMessage = parsed.text || '사진을 보냈습니다.';
        targetConv.updatedAt = nowIso;
        targetConv.unread = false;
        MOCK_CONVERSATIONS = [
            targetConv,
            ...MOCK_CONVERSATIONS.filter((c) => String(c.id) !== key),
        ];
    } else {
        // 새 대화인 경우 상단에 추가
        const newConv = {
            id: key,
            partnerId: key,
            name: `심부름 이웃 ${key}`,
            avatar: null,
            lastMessage: parsed.text || '사진을 보냈습니다.',
            unread: false,
            updatedAt: nowIso,
        };
        MOCK_CONVERSATIONS = [newConv, ...MOCK_CONVERSATIONS];
    }

    return parsed;
}

export function getConversationMedia(conversationId) {
    const messages = getLocalConversationMessages(conversationId);
    return messages
        .filter((msg) => !!(msg.imageUrl || msg.attachment?.uri))
        .map((msg) => ({
            id: msg.id,
            uri: msg.imageUrl || msg.attachment?.uri,
            createdAt: msg.createdAt,
            from: msg.from,
        }))
        .reverse();
}

export async function fetchChatMessages({ conversationId, accessToken }) {
    if (getChatApiConfigError() || !API_BASE_URL) {
        return getLocalConversationMessages(conversationId);
    }

    try {
        const responseBody = await requestJson(messagesUrl(conversationId), {
            headers: {
                Accept: 'application/json',
                ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            },
        });
        const messages = Array.isArray(responseBody) ? responseBody : (responseBody.messages ?? responseBody.data ?? []);
        return messages.map(toMessage);
    } catch {
        return getLocalConversationMessages(conversationId);
    }
}

export async function fetchConversationInfo({ conversationId, accessToken }) {
    const localMedia = getConversationMedia(conversationId);
    return {
        conversationId: String(conversationId),
        sharedMediaCount: localMedia.length,
        media: localMedia,
        notificationsEnabled: true,
    };
}

export async function createChatMessage({ conversationId, message, accessToken }) {
    return addLocalConversationMessage(conversationId, message);
}

export async function fetchConversations({ accessToken } = {}) {
    // 항상 최신 시간순으로 정렬하여 반환
    return [...MOCK_CONVERSATIONS].sort((a, b) => {
        const timeA = Date.parse(a.updatedAt || 0) || 0;
        const timeB = Date.parse(b.updatedAt || 0) || 0;
        return timeB - timeA;
    });
}
