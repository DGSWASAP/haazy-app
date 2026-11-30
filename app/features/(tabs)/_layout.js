import { SEMANTIC } from "../../../src/constants/theme/color";
import { Tabs } from "expo-router";
import BottomMenuBar from "../../../src/components/BottomMenuBar";
import SessionGate from "../../../src/components/SessionGate";

export const unstable_settings = { initialRouteName: "home/Home" };

export default function MainTabs() {
  return (
    <SessionGate>
      <Tabs
        initialRouteName={unstable_settings.initialRouteName}
        backBehavior="history"
        tabBar={props => <BottomMenuBar {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: SEMANTIC.background } }}
      >
        <Tabs.Screen name="errands" options={{ title: "대신해요" }} />
        <Tabs.Screen name="errands-write" />
        <Tabs.Screen name="errand-detail" />
        <Tabs.Screen name="chat" options={{ title: "채팅" }} />
        <Tabs.Screen
          name="lost-found"
          options={{ title: "분실물", tabBarAccessibilityLabel: "분실물 찾기" }}
        />
        <Tabs.Screen name="home/Home" options={{ title: "커뮤니티" }} />
        <Tabs.Screen name="mypage" options={{ title: "마이페이지" }} />
      </Tabs>
    </SessionGate>
  );
}
