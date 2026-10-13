export const BASE_URL = (
    process.env.EXPO_PUBLIC_API_BASE_URL ||
    "https://port-0-haazy-mt9yq5ogb830faf7.sel3.cloudtype.app"
).replace(/\/$/, "");
export const API_ENDPOINTS = { SIGNUP: "/auth/user/signup", LOGIN: "/auth/user/login" };
