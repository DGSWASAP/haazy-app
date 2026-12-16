import { newPasswordError } from "../../../constants/password";
import { REGEX } from "../../../constants/regex";
import { request } from "../api";

const validToken = value => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

export function schoolEmail(value) {
  const address = typeof value === "string" ? value.trim().toLowerCase() : "";
  return address.length <= 254 && address.endsWith("@dgsw.hs.kr") && REGEX.EMAIL.test(address)
    ? address
    : "";
}

function post(step, email, fields, signal) {
  const address = schoolEmail(email);
  if (!address) throw new Error("학교 이메일 주소를 확인해주세요.");
  return request("/auth/user/password-reset/otp/" + step, null, {
    authenticated: false,
    redirect: "error",
    method: "POST",
    body: { email: address, ...fields },
    signal,
  });
}

export async function sendPasswordReset(email, signal) {
  const response = await post("send", email, {}, signal);
  if (response != null) throw new Error("코드 요청 결과를 확인하지 못했습니다.");
}

export async function verifyPasswordReset(email, code, signal) {
  if (typeof code !== "string" || !REGEX.VERIFICATION_CODE.test(code))
    throw new Error("인증번호 6자리를 입력해주세요.");
  const { resetToken, expiresIn } = (await post("verify", email, { code }, signal)) ?? {};
  if (!validToken(resetToken) || !Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 300)
    throw new Error("비밀번호 변경 가능 시간을 확인할 수 없습니다.");
  return { resetToken, expiresAt: Date.now() + expiresIn * 1000, expiresIn };
}

export async function completePasswordReset(email, resetToken, newPassword, signal) {
  if (!validToken(resetToken)) throw new Error("코드를 다시 확인해주세요.");
  const error = newPasswordError(newPassword);
  if (error) throw new Error(error);
  const response = await post("complete", email, { resetToken, newPassword }, signal);
  if (response != null) throw new Error("비밀번호 변경 결과를 확인하지 못했습니다.");
}
