import AsyncStorage from "@react-native-async-storage/async-storage";
import { uuid } from "expo-modules-core";
import { AppState, Platform } from "react-native";
import { ROUTES } from "../routes/routes";
import { retryPreviousSessionLogouts } from "./api/api";
import { deletePushDevice, listPushDevices, registerPushDevice } from "./api/settings/settingsApi";
import { getPushMessaging } from "./pushMessaging";
import { getSession } from "./session";

const INSTALLATION_KEY = "haazy.push.installation";
const registrationKey = userId => `haazy.push.registration.${userId}`;
const ERRAND_EVENTS = new Set([
  "ERRAND_APPLICATION",
  "ERRAND_SELECTED",
  "ERRAND_COMPLETION_REQUESTED",
  "ERRAND_CANCELLATION_REQUESTED",
  "ERRAND_REVIEW_REQUIRED",
  "ERRAND_REVIEW_OPINION",
  "ERRAND_COMPLETED",
  "ERRAND_CANCELLED",
]);
let installationFlight;
let lastRegistration;
let deviceWork = Promise.resolve();

function queueDeviceWork(work) {
  const result = deviceWork.then(work);
  deviceWork = result.catch(() => {});
  return result;
}

export function getInstallationId() {
  installationFlight ??= (async () => {
    const saved = await AsyncStorage.getItem(INSTALLATION_KEY);
    if (saved) return saved;
    const id = uuid.v4();
    await AsyncStorage.setItem(INSTALLATION_KEY, id);
    return id;
  })().catch(error => {
    installationFlight = undefined;
    throw error;
  });
  return installationFlight;
}

async function register(userId, token, signal, prompt, nextToken) {
  if (signal?.aborted) return;
  const owner = await getSession(token);
  if (!owner) throw new Error("로그인이 필요합니다.");
  if (signal?.aborted) return;
  const messaging = getPushMessaging();
  if (!(await messaging.hasPermission(prompt)))
    throw new Error("알림 권한이 필요합니다. 기기 설정에서 허용해주세요.");
  const installationId = await getInstallationId();
  const fcmToken = nextToken ?? (await messaging.getToken());
  await retryPreviousSessionLogouts();
  const current = await getSession(token);
  if (signal?.aborted) return;
  if (current?.identityRevision !== owner.identityRevision)
    throw new Error("로그인 계정이 변경되었습니다.");
  const device = await registerPushDevice(
    installationId,
    { platform: Platform.OS === "ios" ? "IOS" : "ANDROID", token: fcmToken },
    current.accessToken,
    signal
  );
  lastRegistration = { identityRevision: owner.identityRevision, token: fcmToken };
  await AsyncStorage.removeItem(registrationKey(userId));
  return device;
}

export function registerThisDevice(userId, token, signal, prompt = true) {
  return queueDeviceWork(async () => {
    if (!(await getSession(token)) || signal?.aborted) return;
    await AsyncStorage.setItem(registrationKey(userId), "pending");
    return register(userId, token, signal, prompt);
  });
}

async function removeRegistration(userId, token, signal) {
  await deletePushDevice(await getInstallationId(), token, signal);
  await AsyncStorage.setItem(registrationKey(userId), "removed");
  lastRegistration = undefined;
}

export function deregisterThisDevice(userId, token, signal) {
  return queueDeviceWork(async () => {
    if (!(await getSession(token)) || signal?.aborted) return;
    await AsyncStorage.setItem(registrationKey(userId), "removing");
    return removeRegistration(userId, token, signal);
  });
}

export function resolveNotificationTarget(data, userId) {
  if (
    !userId ||
    data?.recipientId !== String(userId) ||
    typeof data.eventId !== "string" ||
    !data.eventId.trim()
  )
    return null;
  if (data.type === "CHAT_INVITATION") return { pathname: ROUTES.NOTIFICATION_INBOX };
  const chat = data.type === "CHAT_MESSAGE";
  if (!chat && !ERRAND_EVENTS.has(data.type)) return null;
  const id = chat ? data.chatRoomId : data.errandId;
  if (typeof id !== "string" || !/^[1-9]\d*$/.test(id)) return null;
  return chat
    ? { pathname: ROUTES.CHAT_ROOM, params: { conversationId: id } }
    : { pathname: ROUTES.ERRAND_DETAIL, params: { id } };
}

export function startPushLifecycle({
  userId,
  identityRevision,
  freshLogin,
  onNavigate,
  onForegroundMessage,
}) {
  let client;
  try {
    client = getPushMessaging();
  } catch {
    return () => {};
  }
  const controller = new AbortController();
  const { signal } = controller;
  const currentSession = async () => {
    const snapshot = await getSession();
    return !signal.aborted && snapshot?.identityRevision === identityRevision ? snapshot : null;
  };
  const sync = (beginRegistration, nextToken) =>
    queueDeviceWork(async () => {
      const owner = await currentSession();
      if (!owner) return;
      const key = registrationKey(userId);
      const intent = await AsyncStorage.getItem(key);
      if (signal.aborted || intent === "removed") return;
      if (intent === "removing") {
        await removeRegistration(userId, owner.accessToken, signal);
        return;
      }
      if (
        nextToken &&
        lastRegistration?.identityRevision === identityRevision &&
        lastRegistration.token === nextToken
      )
        return;
      if (beginRegistration && intent !== "pending") await AsyncStorage.setItem(key, "pending");
      if (!beginRegistration && intent !== "pending") {
        const id = await getInstallationId();
        const devices = await listPushDevices(owner.accessToken, signal);
        if (!devices.some(device => device.installationId === id)) return;
      }
      await register(userId, owner.accessToken, signal, false, nextToken);
    }).catch(() => {});

  const opened = new Set();
  const shown = new Set();
  async function receive(data, foreground) {
    const target = resolveNotificationTarget(data, userId);
    if (!target || !(await currentSession())) return;
    const seen = foreground ? shown : opened;
    if (seen.has(data.eventId)) return;
    seen.add(data.eventId);
    if (seen.size > 256) seen.delete(seen.values().next().value);
    if (foreground) onForegroundMessage(target, () => receive(data, false));
    else onNavigate(target);
  }

  const stopListening = client.listen({
    refresh: token => sync(false, token),
    receive: data => receive(data, true).catch(() => {}),
    opened: data => receive(data, false).catch(() => {}),
  });
  const state = AppState.addEventListener("change", value => {
    if (value === "active") sync(false);
  });
  sync(freshLogin);
  return () => {
    controller.abort();
    stopListening();
    state.remove();
  };
}
