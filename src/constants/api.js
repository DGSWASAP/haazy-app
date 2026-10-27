/*
백엔드 요청 경로, 타임아웃 설정, 기본 도메인 주소를 모아둡니다.
(단, API Key나 Secret Key, 서버 주소 같은 환경 정보는 .env로 관리합니다.)
*/

const BaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL || "";
export const BASE_URL = BaseUrl.trim().replace(/\/+$/, "");

export const API_ENDPOINTS = {
  SIGNUP: "/auth/user/signup",
  LOGIN: {
    BASE: "/auth/user/login",
    GOOGLE: "/auth/user/google-login",
    NAVER: "/auth/user/naver-login",
  },
  CHECK_EMAIL: "/auth/user/check-email",
  VERIFY: {
    EMAIL_SEND: "/auth/user/email-verification/send",
    EMAIL_CONFIRM: "/auth/user/email-verification/confirm",
  },
};
