export const BASE_URL = (
    process.env.EXPO_PUBLIC_API_BASE_URL ||
    "https://port-0-haazy-server-mt8d43ex834b4f92.sel3.cloudtype.app"
).replace(/\/$/, "");

/*
  백엔드 요청 경로, 타임아웃 설정, 기본 도메인 주소를 모아둡니다.
  (단, API Key나 Secret Key 같은 보안 정보는 .env로 관리해야 합니다.)
*/

export const API_ENDPOINTS = {
  SIGNUP: "/auth/user/signup",
  LOGIN: {
    BASE: "/auth/user/login",
    GOOGLE: "/auth/user/google-login",
  },
  VERIFY: {
    EMAIL_SEND: "/auth/user/email-verification/send",
    EMAIL_CONFIRM: "/auth/user/email-verification/confirm",
  },
};
