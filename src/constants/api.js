export const BASE_URL = (
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ||
  "https://port-0-haazy-mt9yq5ogb830faf7.sel3.cloudtype.app"
).replace(/\/+$/, "");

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
