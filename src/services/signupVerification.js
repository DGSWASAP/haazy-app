// One signup flow, kept out of URLs and persistent browser storage.
let verification = null;
export function clearSignupVerification() {
  verification = null;
}
export function saveSignupVerification(email, { verificationToken, expiresIn }) {
  if (
    typeof verificationToken !== "string" ||
    !verificationToken.trim() ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0
  )
    throw new Error("인증 응답이 올바르지 않습니다. 다시 인증해주세요.");
  verification = {
    email,
    emailVerificationToken: verificationToken,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  return verification;
}
export function getSignupVerification() {
  if (verification && Date.now() >= verification.expiresAt) clearSignupVerification();
  return verification;
}
