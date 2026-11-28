import Constants from "expo-constants";
import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

export function getPushMessaging() {
  if (Platform.OS !== "android" && Platform.OS !== "ios")
    throw new Error("웹에서는 기기 푸시 등록을 지원하지 않습니다.");
  if (Constants.executionEnvironment === "storeClient")
    throw new Error("푸시 알림은 개발 빌드 또는 설치된 앱에서 사용할 수 있습니다.");
  try {
    return Platform.OS === "android" ? androidMessaging() : iosMessaging();
  } catch {
    throw new Error(
      Platform.OS === "android"
        ? "푸시 알림 모듈이 포함된 새 Android 빌드를 설치해주세요."
        : "이 빌드의 Firebase 설정을 확인해주세요."
    );
  }
}

function androidMessaging() {
  // Expo Notifications resolves native modules while loading its JavaScript package.
  if (!requireOptionalNativeModule("ExpoNotificationsHandlerModule"))
    throw new Error("Expo Notifications native module is unavailable.");
  const notifications = require("expo-notifications");
  if (typeof notifications?.setNotificationHandler !== "function")
    throw new Error("Expo Notifications package did not load.");
  const readData = notification => notification?.request?.content?.data;
  const open = (response, receive) => {
    if (response?.actionIdentifier !== notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const data = readData(response.notification);
    const latest = notifications.getLastNotificationResponse();
    if (latest?.notification.request.identifier === response.notification.request.identifier)
      notifications.clearLastNotificationResponse();
    return receive(data);
  };

  return {
    async hasPermission(prompt) {
      await notifications.setNotificationChannelAsync("haazy_updates", {
        name: "채팅 및 심부름",
        importance: notifications.AndroidImportance.HIGH,
      });
      const permission = await notifications.getPermissionsAsync();
      if (permission.granted) return true;
      if (!prompt || !permission.canAskAgain) return false;
      return (await notifications.requestPermissionsAsync()).granted;
    },
    async getToken() {
      return (await notifications.getDevicePushTokenAsync()).data;
    },
    listen({ refresh, receive, opened }) {
      // Keep foreground alerts inside the app so recipients and the active chat can be checked.
      notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: false,
          shouldShowList: false,
          shouldPlaySound: false,
          shouldSetBadge: false,
        }),
      });
      const subscriptions = [
        notifications.addPushTokenListener(({ data }) => refresh(data)),
        notifications.addNotificationReceivedListener(notification =>
          receive(readData(notification))
        ),
        notifications.addNotificationResponseReceivedListener(response => open(response, opened)),
      ];
      open(notifications.getLastNotificationResponse(), opened);
      return () => {
        subscriptions.forEach(subscription => subscription.remove());
        notifications.setNotificationHandler(null);
      };
    },
  };
}

function iosMessaging() {
  const sdk = require("@react-native-firebase/messaging");
  const messaging = sdk.getMessaging();
  const { AUTHORIZED, NOT_DETERMINED, PROVISIONAL } = sdk.AuthorizationStatus;
  return {
    async hasPermission(prompt) {
      let status = await sdk.hasPermission(messaging);
      if (prompt && status === NOT_DETERMINED) status = await sdk.requestPermission(messaging);
      return status === AUTHORIZED || status === PROVISIONAL;
    },
    async getToken() {
      if (!sdk.isDeviceRegisteredForRemoteMessages(messaging))
        await sdk.registerDeviceForRemoteMessages(messaging);
      return sdk.getToken(messaging);
    },
    listen({ refresh, receive, opened }) {
      const stops = [
        sdk.onTokenRefresh(messaging, refresh),
        sdk.onMessage(messaging, message => receive(message.data)),
        sdk.onNotificationOpenedApp(messaging, message => opened(message.data)),
      ];
      sdk
        .getInitialNotification(messaging)
        .then(message => opened(message?.data))
        .catch(() => {});
      return () => stops.forEach(stop => stop());
    },
  };
}
