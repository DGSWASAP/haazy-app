import { REGEX } from "./regex";

// 회원 설정과 로그인 전 비밀번호 찾기에 같은 문자·바이트 제한을 적용한다.
export function newPasswordError(value) {
  if (
    typeof value === "string" &&
    value.length >= 8 &&
    value.length <= 72 &&
    REGEX.PASSWORD.test(value)
  ) {
    try {
      if (encodeURIComponent(value).replace(/%[0-9A-F]{2}/g, "x").length <= 72) return null;
    } catch {
      // UTF-8로 바꿀 수 없는 문자열도 거절한다.
    }
  }
  return "새 비밀번호는 영문·숫자·특수문자를 포함한 8~72자이며 UTF-8 72바이트 이하여야 합니다.";
}
