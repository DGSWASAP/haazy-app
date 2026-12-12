import { create, isAxiosError, isCancel } from "axios";
import { BASE_URL } from "../../constants/api";

const client = create({
  baseURL: BASE_URL,
  allowAbsoluteUrls: false,
  adapter: "fetch",
  // Pass FormData and redirect options directly to the Expo runtime's transport.
  env: { fetch, Request: null },
  withXSRFToken: false,
  headers: { Accept: false, "User-Agent": false },
  transformRequest: [],
  transformResponse: [],
  validateStatus: () => true,
  paramsSerializer: {
    serialize: query =>
      Object.entries(query)
        .filter(([, value]) => value !== undefined && value !== null && value !== "")
        .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
        .join("&"),
  },
});

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

function assertBaseUrl() {
  if (!BASE_URL) {
    throw new ApiError(
      "API 서버 주소(EXPO_PUBLIC_API_BASE_URL)에 올바른 HTTP 또는 HTTPS 주소를 설정해주세요.",
      0
    );
  }
}

export function apiUrl(path, query) {
  assertBaseUrl();
  return client.getUri({ url: path, params: query });
}

export async function sendRequest(
  path,
  token,
  {
    method = "GET",
    body,
    signal,
    authenticated = true,
    query,
    timeoutMs = 10000,
    responseType = "json",
    redirect,
    json = JSON,
  } = {}
) {
  assertBaseUrl();
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const binary = responseType === "blob" || responseType === "bytes";
  const isJson = body !== undefined && !isFormData;
  const data = isJson ? json.stringify(body) : body;
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const response = await client.request({
      url: path,
      params: query,
      method,
      data,
      responseType: responseType === "bytes" ? "arraybuffer" : binary ? "blob" : "text",
      fetchOptions: binary || redirect === "error" ? { redirect: "error" } : undefined,
      signal: controller.signal,
      headers: {
        ...(authenticated ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": isJson ? "application/json" : false,
      },
    });
    const ok = response.status >= 200 && response.status < 300;
    if (ok && responseType === "blob") return response.data;
    if (ok && responseType === "bytes") {
      const bytes = new Uint8Array(response.data);
      const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      return { bytes, type, size: bytes.byteLength };
    }
    let text = response.data;
    if (responseType === "bytes") text = new TextDecoder().decode(response.data);
    if (responseType === "blob") {
      try {
        text = await response.data.text();
      } finally {
        response.data.close?.();
      }
    }
    let payload = null;
    if (text) {
      try {
        payload = json.parse(text);
      } catch {
        if (ok)
          throw new ApiError(
            `서버 응답이 JSON 형식이 아닙니다. (HTTP ${response.status})`,
            response.status
          );
        payload = text;
      }
    }
    if (!ok) {
      const fallback = {
        400: "입력값을 확인해주세요.",
        401: "이메일과 비밀번호를 확인하거나 다시 로그인해주세요.",
        403: "이 작업을 수행할 권한이 없습니다.",
        404: "요청한 데이터를 찾을 수 없습니다.",
        409: "이미 처리되었거나 중복된 요청입니다.",
        429: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요.",
        503: "서비스를 일시적으로 사용할 수 없습니다.",
      };
      throw new ApiError(
        payload?.message ||
          fallback[response.status] ||
          `요청에 실패했습니다. (HTTP ${response.status})`,
        response.status,
        payload
      );
    }
    return payload && typeof payload === "object" && Object.hasOwn(payload, "data")
      ? payload.data
      : payload;
  } catch (error) {
    if (timedOut && !signal?.aborted)
      throw Object.assign(new ApiError("요청 시간이 초과되었습니다. 다시 시도해주세요.", 0), {
        code: "REQUEST_TIMEOUT",
      });
    if (controller.signal.aborted && isCancel(error))
      throw Object.assign(new Error("Aborted"), { name: "AbortError" });
    if (isAxiosError(error))
      throw Object.assign(new ApiError("서버에 연결할 수 없습니다. 네트워크를 확인해주세요.", 0), {
        code: "NETWORK_ERROR",
      });
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
