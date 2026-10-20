/* 로그인, 회원가입 등 폼 유효성 검사에 쓰이는 정규식 패턴입니다. */

export const REGEX = {
  EMAIL: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  PASSWORD: /^(?=.*\d)(?=.*[^a-zA-Z0-9\s])(?=.*[a-zA-Z])\S+$/,
  USER_ID: /^[가-힣a-zA-Z0-9]+$/,
  NAME: /^[가-힣]+$/,
  VERIFICATION_CODE: /^\d{6}$/,
};
