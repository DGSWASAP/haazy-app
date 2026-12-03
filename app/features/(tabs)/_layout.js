import { SEMANTIC } from "../../../src/constants/theme/color";
import { Tabs } from "expo-router";
import BottomMenuBar from "../../../src/components/BottomMenuBar";
import SessionGate from "../../../src/components/SessionGate";

export default function MainTabs() {
  return (
    <SessionGate>
      <Tabs
        backBehavior="history"
        tabBar={props => <BottomMenuBar {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: SEMANTIC.background } }}
      >
        <Tabs.Screen
          name="lost-found"
          options={{ title: "찾기", tabBarAccessibilityLabel: "심부름·분실물 찾기" }}
        />
        <Tabs.Screen
          name="register"
          options={{ title: "등록", tabBarAccessibilityLabel: "심부름·분실물 등록" }}
        />
        <Tabs.Screen name="errands-write" />
        <Tabs.Screen name="errand-detail" />
        <Tabs.Screen name="lost-found/write" />
        <Tabs.Screen name="lost-found/detail" />
        <Tabs.Screen name="chat" options={{ title: "채팅" }} />
        <Tabs.Screen name="home/Home" options={{ title: "홈" }} />
        <Tabs.Screen name="mypage" options={{ title: "마이페이지" }} />
      </Tabs>
    </SessionGate>
  );
}
