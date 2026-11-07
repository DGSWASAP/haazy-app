import { request } from "../api";

function itemId(value) {
  if (
    (typeof value === "number" && !Number.isSafeInteger(value)) ||
    !/^[1-9]\d*$/.test(String(value))
  )
    throw new Error("게시글 정보를 확인해주세요.");
  return String(value);
}
function calendarDate(value) {
  const date =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00Z`)
      : null;
  if (!date || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value)
    throw new Error("날짜를 YYYY-MM-DD 형식의 실제 날짜로 입력해주세요.");
  return value;
}
function localTime(value) {
  if (value === "") return undefined;
  if (
    typeof value !== "string" ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?$/.test(value)
  )
    throw new Error("시간을 00:00~23:59 범위로 입력해주세요.");
  return value.length === 5 ? `${value}:00` : value;
}
function text(value, label, maxLength) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength)
    throw new Error(`${label}을(를) 올바르게 입력해주세요.`);
  return value.trim();
}
function fields(payload) {
  const { type, categoryId, occurredDate, occurredTime = "", characteristics = "" } = payload;
  if (!["LOST", "FOUND"].includes(type)) throw new Error("분실·습득 유형을 선택해주세요.");
  if (!Number.isSafeInteger(categoryId) || categoryId < 0) throw new Error("분류를 선택해주세요.");
  if (typeof characteristics !== "string" || characteristics.trim().length > 1000)
    throw new Error("특징은 1,000자 이하로 입력해주세요.");
  const time = localTime(typeof occurredTime === "string" ? occurredTime.trim() : occurredTime);
  return {
    type,
    categoryId,
    title: text(payload.title, "제목", 100),
    content: text(payload.content, "설명", Infinity),
    location: text(payload.location, "장소", 255),
    occurredDate: calendarDate(occurredDate),
    ...(time === undefined ? {} : { occurredTime: time }),
    characteristics: characteristics.trim(),
  };
}
function normalizeItem(raw, expectedId) {
  if (
    !raw ||
    !["LOST", "FOUND"].includes(raw.type) ||
    typeof raw.title !== "string" ||
    !Number.isSafeInteger(raw.categoryId) ||
    raw.categoryId < 0 ||
    (raw.authorId != null && (!Number.isSafeInteger(raw.authorId) || raw.authorId <= 0))
  )
    throw new Error("분실물 정보가 올바르지 않습니다.");
  const id = itemId(raw.id);
  if (expectedId !== undefined && id !== expectedId)
    throw new Error("다른 게시글의 응답을 받았습니다.");
  for (const name of ["content", "location", "characteristics", "status", "occurredTime"])
    if (raw[name] != null && typeof raw[name] !== "string")
      throw new Error("분실물 정보가 올바르지 않습니다.");
  return {
    id,
    type: raw.type,
    authorId: raw.authorId ?? null,
    categoryId: raw.categoryId,
    title: raw.title,
    content: raw.content ?? null,
    location: raw.location ?? null,
    occurredDate: raw.occurredDate == null ? null : calendarDate(raw.occurredDate),
    occurredTime: raw.occurredTime ?? null,
    characteristics: raw.characteristics ?? null,
    status: raw.status ?? null,
    createdAt: raw.createdAt ?? null,
    updatedAt: raw.updatedAt ?? null,
  };
}
export async function listLostItems(token, signal) {
  const items = await request("/lost/items", token, { signal });
  if (!Array.isArray(items)) throw new Error("분실물 목록 응답이 올바르지 않습니다.");
  return items.map(item => normalizeItem(item));
}
export async function getLostItem(id, token, signal) {
  const key = itemId(id);
  return normalizeItem(await request(`/lost/items/${key}`, token, { signal }), key);
}
export async function getLostCategories(token, signal) {
  const categories = await request("/lost/items/categories", token, { signal });
  if (!Array.isArray(categories)) throw new Error("분류 목록 응답이 올바르지 않습니다.");
  return categories.map(category => {
    if (
      !Number.isSafeInteger(category?.id) ||
      category.id < 0 ||
      typeof category.name !== "string" ||
      !category.name.trim()
    )
      throw new Error("분류 정보가 올바르지 않습니다.");
    return { id: category.id, name: category.name };
  });
}
export async function createLostItem(payload, token) {
  return normalizeItem(
    await request("/lost/items", token, { method: "POST", body: fields(payload) })
  );
}
export async function updateLostItem(id, payload, token) {
  const key = itemId(id);
  return normalizeItem(
    await request(`/lost/items/${key}`, token, { method: "PATCH", body: fields(payload) }),
    key
  );
}
export function deleteLostItem(id, token) {
  return request(`/lost/items/${itemId(id)}`, token, { method: "DELETE" });
}
