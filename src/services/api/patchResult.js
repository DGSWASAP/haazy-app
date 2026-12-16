// 보내지 않은 필드는 다른 기기에서 바뀔 수 있다. 화면용 기본값을 채우기 전에 확인한다.
export function confirmPatch(changes, saved) {
  if (
    !saved ||
    Object.entries(changes).some(
      ([key, value]) => value != null && (!Object.hasOwn(saved, key) || value !== saved[key])
    )
  )
    throw Object.assign(
      new Error("저장 결과가 입력과 달라요. 내용을 확인하고 다시 시도해주세요."),
      {
        code: "UNCONFIRMED_PATCH",
      }
    );
  return saved;
}
