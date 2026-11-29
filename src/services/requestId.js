import { randomUUID } from "expo-crypto";

// 서버 멱등 처리용 요청 ID. 같은 동작을 재시도할 때는 새로 만들지 말고 처음 값을 재사용한다.
export function createRequestId() {
  return randomUUID();
}
