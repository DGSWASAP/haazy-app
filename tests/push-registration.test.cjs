const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

function harness({
  platform = "android",
  executionEnvironment = "bare",
  expoGo = false,
  androidNotificationsInstalled = true,
  androidNotificationsLoaded = true,
  androidGranted = false,
  firebaseAuthStatus = 0,
  fcmToken = "fcm-native-token",
  initialNotification = null,
  devices = [],
  storage = new Map(),
  failRegistration = () => false,
  failRemoval = () => false,
} = {}) {
  const calls = [];
  let listenerState;
  let current = { accessToken: "token", revision: 1, identityRevision: 1 };
  let previousToken;
  let onTokenRefreshListener;
  let onMessageListener;
  let onOpenedListener;
  let latestResponse;
  let notificationsLoads = 0;
  let permGranted = androidGranted;
  let fbStatus = firebaseAuthStatus;
  let remoteRegistered = false;

  const asNotification = ({ messageId, data }) => ({
    request: { identifier: messageId, content: { data } },
  });
  const asResponse = message => ({
    actionIdentifier: "default",
    notification: asNotification(message),
  });
  latestResponse = initialNotification ? asResponse(initialNotification) : null;
  const listen = (assign, listener) => {
    assign(listener);
    return { remove: () => assign(null) };
  };
  const expoNotifications = {
    AndroidImportance: { HIGH: 4 },
    DEFAULT_ACTION_IDENTIFIER: "default",
    setNotificationChannelAsync: async id => calls.push(["channel", id]),
    getPermissionsAsync: async () => ({ granted: permGranted, canAskAgain: true }),
    requestPermissionsAsync: async () => {
      calls.push("android:requestPermission");
      return { granted: permGranted };
    },
    getDevicePushTokenAsync: async () => ({ data: fcmToken }),
    setNotificationHandler: () => {},
    addPushTokenListener: listener => {
      if (expoGo) throw new Error("Android remote push is unavailable in Expo Go");
      return listen(fn => {
        onTokenRefreshListener = fn;
      }, listener);
    },
    addNotificationReceivedListener: listener =>
      listen(fn => {
        onMessageListener = fn;
      }, listener),
    addNotificationResponseReceivedListener: listener =>
      listen(fn => {
        onOpenedListener = fn;
      }, listener),
    getLastNotificationResponse: () => latestResponse,
    clearLastNotificationResponse: () => {
      latestResponse = null;
    },
  };

  const firebaseMessaging = {
    AuthorizationStatus: {
      NOT_DETERMINED: -1,
      DENIED: 0,
      AUTHORIZED: 1,
      PROVISIONAL: 2,
    },
    getMessaging: () => ({}),
    hasPermission: async () => fbStatus,
    requestPermission: async () => {
      calls.push("firebase:requestPermission");
      return fbStatus;
    },
    isDeviceRegisteredForRemoteMessages: () => remoteRegistered,
    registerDeviceForRemoteMessages: async () => {
      calls.push("firebase:registerDeviceForRemoteMessages");
      remoteRegistered = true;
    },
    getToken: async () => {
      calls.push("firebase:getToken");
      return fcmToken;
    },
    onTokenRefresh: (_m, fn) => {
      onTokenRefreshListener = fn;
      return () => {
        onTokenRefreshListener = null;
      };
    },
    onMessage: (_m, fn) => {
      onMessageListener = fn;
      return () => {
        onMessageListener = null;
      };
    },
    onNotificationOpenedApp: (_m, fn) => {
      onOpenedListener = fn;
      return () => {
        onOpenedListener = null;
      };
    },
    getInitialNotification: async () => initialNotification,
  };

  const load = createLoader({
    "react-native": {
      Platform: { OS: platform },
      AppState: {
        addEventListener: (_, listener) => {
          listenerState = listener;
          return {
            remove() {
              listenerState = null;
            },
          };
        },
      },
    },
    get "expo-notifications"() {
      notificationsLoads += 1;
      return androidNotificationsLoaded ? expoNotifications : undefined;
    },
    expo: { isRunningInExpoGo: () => expoGo },
    "expo-constants": { executionEnvironment },
    "expo-modules-core": {
      uuid: { v4: require("node:crypto").randomUUID },
      requireOptionalNativeModule: name =>
        name === "ExpoNotificationsHandlerModule" && androidNotificationsInstalled ? {} : null,
    },
    "@react-native-async-storage/async-storage": {
      getItem: async k => storage.get(k) || null,
      setItem: async (k, v) => storage.set(k, v),
      removeItem: async k => storage.delete(k),
    },
    "@react-native-firebase/messaging": firebaseMessaging,
    "./session": {
      getSession: async wanted =>
        wanted === undefined || wanted === current.accessToken || wanted === previousToken
          ? current
          : null,
    },
    "./api/api": { retryPreviousSessionLogouts: async () => {} },
    "./api/settings/settingsApi": {
      registerPushDevice: async (id, body, token) => {
        calls.push({ type: "register", id, body, token });
        if (failRegistration()) throw new Error("temporary failure");
        if (!devices.some(d => d.installationId === id))
          devices.push({ installationId: id, registered: true });
        return { installationId: id, ...body, registered: true };
      },
      deletePushDevice: async (id, token) => {
        calls.push({ type: "delete", id, token });
        if (failRemoval()) throw new Error("temporary failure");
        devices = devices.filter(d => d.installationId !== id);
      },
      listPushDevices: async () => devices,
    },
  });

  return {
    api: load("src/services/pushRegistration.js"),
    calls,
    notificationsLoads: () => notificationsLoads,
    storage,
    expoNotifications,
    grant: () => {
      permGranted = true;
      fbStatus = 1;
    },
    switchAccount: () => {
      current = { accessToken: "other-token", revision: 2, identityRevision: 2 };
      previousToken = undefined;
    },
    rotateSessionToken: nextToken => {
      previousToken = current.accessToken;
      current = { ...current, accessToken: nextToken, revision: current.revision + 1 };
    },
    rotateFcmToken: nextFcm =>
      onTokenRefreshListener?.(platform === "ios" ? nextFcm : { data: nextFcm }),
    emitForegroundMessage: msg =>
      onMessageListener?.(platform === "ios" ? msg : asNotification(msg)),
    emitNotificationOpened: msg => {
      if (platform === "ios") return onOpenedListener?.(msg);
      latestResponse = asResponse(msg);
      return onOpenedListener?.(latestResponse);
    },
    resume: () => listenerState?.("active"),
  };
}

test("Android development build registers a native FCM token with a stable installation ID", async () => {
  const h = harness({ executionEnvironment: "storeClient" });
  await assert.rejects(() => h.api.registerThisDevice(7, "token"), /권한/);
  assert.deepEqual(JSON.parse(JSON.stringify(h.calls[0])), ["channel", "haazy_updates"]);
  assert.equal(h.calls[1], "android:requestPermission");

  h.grant();
  await h.api.registerThisDevice(7, "token");
  await h.api.registerThisDevice(7, "token");

  const registrations = h.calls.filter(c => c.type === "register");
  assert.equal(registrations.length, 2);
  assert.equal(registrations[0].id, registrations[1].id);
  assert.match(registrations[0].id, /^[0-9a-f-]{36}$/i);
  assert.equal(registrations[0].body.platform, "ANDROID");
  assert.equal(registrations[0].body.token, "fcm-native-token");

  await h.api.deregisterThisDevice(7, "token");
  assert.equal(h.calls.at(-1).type, "delete");
  assert.equal(h.calls.at(-1).id, registrations[0].id);
});

test("Android builds without working Expo Notifications keep startup available and explain registration failure", async () => {
  const missingNative = harness({ androidNotificationsInstalled: false });
  const missingPackage = harness({ androidNotificationsLoaded: false });
  for (const h of [missingNative, missingPackage]) {
    const stop = h.api.startPushLifecycle({ userId: 7, identityRevision: 1, freshLogin: true });
    stop();
    await assert.rejects(h.api.registerThisDevice(7, "token"), /새 Android 빌드를 설치/);
    assert.deepEqual(h.calls, []);
  }
  assert.equal(missingNative.notificationsLoads(), 0);
  assert.equal(missingPackage.notificationsLoads(), 2);
});

test("iOS registers for remote messages and submits IOS platform FCM token", async () => {
  const h = harness({ platform: "ios" });
  h.grant();
  await h.api.registerThisDevice(7, "token");

  assert.ok(h.calls.includes("firebase:registerDeviceForRemoteMessages"));
  const reg = h.calls.find(c => c.type === "register");
  assert.equal(reg.body.platform, "IOS");
  assert.equal(reg.body.token, "fcm-native-token");
});

test("background silent refresh never prompts and web never reaches FCM registration", async () => {
  const h = harness({ platform: "android" });
  await assert.rejects(() => h.api.registerThisDevice(7, "token", undefined, false), /권한/);
  assert.equal(h.calls.includes("android:requestPermission"), false);
  assert.equal(h.calls.includes("firebase:requestPermission"), false);

  const web = harness({ platform: "web" });
  await assert.rejects(() => web.api.registerThisDevice(7, "token"), /웹/);
  assert.equal(web.calls.length, 0);
});

test("Android Expo Go skips the push lifecycle even if constants report a bare environment", async () => {
  const h = harness({ expoGo: true });
  const stop = h.api.startPushLifecycle({ userId: 7, identityRevision: 1, freshLogin: true });
  stop();
  await assert.rejects(() => h.api.registerThisDevice(7, "token"), /개발 빌드/);
  assert.equal(h.notificationsLoads(), 0);
});

test("cancelled requests and account switches during FCM token resolution cannot register for either account", async () => {
  const h = harness({ platform: "android" });
  h.grant();

  const controller = new AbortController();
  controller.abort();
  await h.api.registerThisDevice(7, "token", controller.signal);
  assert.equal(h.calls.filter(c => c.type === "register").length, 0);

  h.expoNotifications.getDevicePushTokenAsync = async () => {
    h.switchAccount();
    return { data: "late-fcm-token" };
  };
  await assert.rejects(() => h.api.registerThisDevice(7, "token"), /변경/);
  assert.equal(h.calls.filter(c => c.type === "register").length, 0);
});

for (const platform of ["android", "ios"]) {
  test(`${platform} refreshes the active device token and routes notification taps safely`, async () => {
    const navigated = [];
    const foreground = [];
    const h = harness({
      platform,
      androidGranted: true,
      firebaseAuthStatus: 1,
      initialNotification: {
        messageId: "msg-initial",
        data: { type: "CHAT_MESSAGE", eventId: "chat-1", recipientId: "7", chatRoomId: "42" },
      },
    });

    await h.api.registerThisDevice(7, "token");
    const stop = h.api.startPushLifecycle({
      userId: 7,
      identityRevision: 1,
      freshLogin: false,
      onNavigate: target => navigated.push(target),
      onForegroundMessage: msg => foreground.push(msg),
    });

    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(JSON.parse(JSON.stringify(navigated)), [
      { pathname: "/chat", params: { conversationId: "42" } },
    ]);

    // Firebase can retry the same server event with a new delivery ID.
    h.emitNotificationOpened({
      messageId: "msg-retry",
      data: { type: "CHAT_MESSAGE", eventId: "chat-1", recipientId: "7", chatRoomId: "42" },
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(navigated.length, 1);

    // Errand notification routes to errand detail
    h.emitNotificationOpened({
      messageId: "msg-errand-1",
      data: { type: "ERRAND_SELECTED", eventId: "errand-1", recipientId: "7", errandId: "99" },
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(navigated.length, 2);
    assert.deepEqual(JSON.parse(JSON.stringify(navigated[1])), {
      pathname: "/features/(tabs)/errand-detail",
      params: { id: "99" },
    });

    h.emitNotificationOpened({
      messageId: "invite-notification",
      data: { type: "CHAT_INVITATION", eventId: "invite-1", recipientId: "7", chatRoomId: "42" },
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(navigated.at(-1).pathname, "/features/mypage/notification-inbox");

    // Session token refresh updates registration token used for FCM rotation
    h.rotateSessionToken("rotated-session-token");
    h.rotateFcmToken("rotated-fcm-token");
    await new Promise(resolve => setImmediate(resolve));

    const lastReg = h.calls.filter(c => c.type === "register").at(-1);
    assert.equal(lastReg.token, "rotated-session-token");
    assert.equal(lastReg.body.token, "rotated-fcm-token");
    const registrations = h.calls.filter(call => call.type === "register").length;
    await h.rotateFcmToken("rotated-fcm-token");
    assert.equal(h.calls.filter(call => call.type === "register").length, registrations);

    await h.emitForegroundMessage({
      data: { type: "CHAT_MESSAGE", eventId: "fg-1", recipientId: "7", chatRoomId: "42" },
    });
    assert.equal(foreground.length, 1);

    for (const invalid of [
      { recipientId: "8" },
      { type: "OTHER" },
      { chatRoomId: "../42" },
      { eventId: "" },
    ]) {
      await h.emitNotificationOpened({
        data: {
          type: "CHAT_MESSAGE",
          recipientId: "7",
          eventId: "new",
          chatRoomId: "42",
          ...invalid,
        },
      });
    }
    assert.equal(navigated.length, 3);
    await h.api.deregisterThisDevice(7, "rotated-session-token");
    const before = h.calls.length;
    h.resume();
    await h.rotateFcmToken("after-removal");
    assert.equal(h.calls.length, before);
    h.switchAccount();
    await h.emitNotificationOpened({
      data: { type: "CHAT_MESSAGE", eventId: "new", recipientId: "7", chatRoomId: "42" },
    });
    assert.equal(navigated.length, 3);
    stop();
  });
}

test("a fresh mobile login enrolls an authorized installation without prompting", async () => {
  const h = harness({ androidGranted: true });
  const stop = h.api.startPushLifecycle({ userId: 7, identityRevision: 1, freshLogin: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.filter(call => call.type === "register").length, 1);
  assert.equal(h.calls.includes("android:requestPermission"), false);
  stop();
});

test("push settings API uses the six deployed operations and rejects malformed device data", async () => {
  const calls = [];
  const id = "2aed7582-bb57-42e8-8a0e-cd87c0bb6280";
  const device = {
    installationId: id,
    platform: "ANDROID",
    registered: true,
    enabled: true,
    chatEnabled: true,
    errandEnabled: true,
    dispatchEnabled: false,
  };
  const preferences = { pushEnabled: true, chatEnabled: true, errandEnabled: false };
  let reply;
  const api = createLoader({
    "../api": {
      request: async (path, token, options) => {
        calls.push([path, token, options.method ?? "GET", options.body && { ...options.body }]);
        return reply;
      },
    },
  })("src/services/api/settings/settingsApi.js");
  reply = [device];
  assert.equal((await api.listPushDevices("token"))[0], device);
  reply = preferences;
  await api.getNotificationPreferences("token");
  await api.updateNotificationPreferences({ errandEnabled: false }, "token");
  await api.registerPushDevice(id, { platform: "ANDROID", token: "fcm:token" }, "token");
  reply = { ...device, chatEnabled: false, errandEnabled: false };
  assert.equal(await api.updatePushDevice(id, { chatEnabled: false }, "token"), reply);
  await api.deletePushDevice(id, "token");
  assert.deepEqual(calls, [
    ["/api/push/devices", "token", "GET", undefined],
    ["/api/users/me/notification-settings", "token", "GET", undefined],
    ["/api/users/me/notification-settings", "token", "PATCH", { errandEnabled: false }],
    [`/api/push/devices/${id}`, "token", "PUT", { platform: "ANDROID", token: "fcm:token" }],
    [`/api/push/devices/${id}`, "token", "PATCH", { chatEnabled: false }],
    [`/api/push/devices/${id}`, "token", "DELETE", undefined],
  ]);
  reply = [{ ...device, installationId: "../foreign" }];
  await assert.rejects(api.listPushDevices("token"), /기기 식별자/);
  reply = { ...device, installationId: "4c5a2dac-d4ba-4e38-a9b8-c6edecfb9def", chatEnabled: false };
  await assert.rejects(api.updatePushDevice(id, { chatEnabled: false }, "token"), {
    code: "UNCONFIRMED_PATCH",
  });
  reply = device;
  await assert.rejects(api.updatePushDevice(id, { chatEnabled: false }, "token"), {
    code: "UNCONFIRMED_PATCH",
  });
  for (const invalid of [
    { installationId: id, chatEnabled: false },
    { ...device, platform: {} },
    { ...device, updatedAt: {} },
    { ...device, registered: "true" },
  ]) {
    reply = invalid;
    await assert.rejects(api.updatePushDevice(id, { chatEnabled: false }, "token"), /기기/);
  }
  assert.throws(
    () => api.registerPushDevice(id, { platform: "ANDROID", token: "broken token" }, "token"),
    /FCM/
  );
});

test("the first push registration retries on foreground and restart until explicitly removed", async () => {
  const options = { userId: 7, identityRevision: 1 };
  let unavailable = true;
  const first = harness({ androidGranted: true, failRegistration: () => unavailable });
  const registrations = h => h.calls.filter(call => call.type === "register");
  const stop = first.api.startPushLifecycle({ ...options, freshLogin: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(registrations(first).length, 1);
  first.resume();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(registrations(first).length, 2);
  stop();

  unavailable = false;
  const restored = harness({ androidGranted: true, storage: first.storage });
  const stopRestored = restored.api.startPushLifecycle(options);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(registrations(restored).length, 1);
  assert.equal(registrations(restored)[0].id, registrations(first)[0].id);
  await restored.api.deregisterThisDevice(7, "token");
  stopRestored();

  const removed = harness({ androidGranted: true, storage: first.storage });
  const stopRemoved = removed.api.startPushLifecycle({ ...options, freshLogin: true });
  removed.resume();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(registrations(removed).length, 0);
  await removed.api.registerThisDevice(7, "token");
  assert.equal(registrations(removed).length, 1);
  stopRemoved();
});

test("a failed explicit removal is retried before restoring push registration", async () => {
  const options = { userId: 7, identityRevision: 1, freshLogin: true };
  const first = harness({ androidGranted: true, failRemoval: () => true });
  const device = await first.api.registerThisDevice(7, "token");
  await assert.rejects(first.api.deregisterThisDevice(7, "token"), /temporary failure/);

  const restored = harness({
    androidGranted: true,
    storage: first.storage,
    devices: [{ installationId: device.installationId, registered: true }],
  });
  const stop = restored.api.startPushLifecycle(options);
  await new Promise(resolve => setImmediate(resolve));
  restored.resume();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(restored.calls, [{ type: "delete", id: device.installationId, token: "token" }]);
  stop();
});
