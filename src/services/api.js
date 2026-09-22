import { BASE_URL } from "../constants/api";

export async function request(
  path,
  token,
  { method = "GET", body, signal, authenticated = true } = {}
) {
  body.categoryId = 5;
  if (authenticated && !token) throw new Error("accessToken을 먼저 설정해주세요.");
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    signal,
    headers: {
      ...(authenticated ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  console.log(response);
  console.log("body");
  console.log(body);
  const text = await response.text();
  console.log(text);
  let payload;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`서버 응답이 JSON 형식이 아닙니다. (HTTP ${response.status})`);
  }
  if (!response.ok) {
    if (response.status === 401)
      throw new Error(
        authenticated
          ? "서버가 인증을 거부했습니다. (HTTP 401) 서버 인증 설정에서 다시 로그인해주세요."
          : "로그인에 실패했습니다. 이메일과 비밀번호를 확인해주세요. (HTTP 401)"
      );
    if (response.status === 403) throw new Error("이 작업을 수행할 권한이 없습니다.");
    throw new Error(`HTTP ${response.status}: ${payload?.message || "요청에 실패했습니다."}`);
  }
  return payload && Object.hasOwn(payload, "data") ? payload.data : payload;
}
