const BASE_URL = (
    process.env.EXPO_PUBLIC_API_BASE_URL ||
    'https://port-0-haazy-server-mt8d43ex834b4f92.sel3.cloudtype.app'
).replace(/\/$/, '');

export async function request(
    path,
    token,
    { method = 'GET', body, signal } = {},
) {
    if (!token) throw new Error('accessToken을 먼저 설정해주세요.');
    const response = await fetch(`${BASE_URL}${path}`, {
        method,
        signal,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    let payload;
    try {
        payload = text ? JSON.parse(text) : null;
    } catch {
        throw new Error(
            `서버 응답이 JSON 형식이 아닙니다. (HTTP ${response.status})`,
        );
    }
    if (!response.ok) {
        if (response.status === 401)
            throw new Error(
                '토큰이 없거나 만료되었습니다. accessToken을 다시 설정해주세요.',
            );
        if (response.status === 403)
            throw new Error('이 작업을 수행할 권한이 없습니다.');
        throw new Error(
            `HTTP ${response.status}: ${payload?.message || '요청에 실패했습니다.'}`,
        );
    }
    return payload && Object.hasOwn(payload, 'data') ? payload.data : payload;
}
