import { Tabs } from "expo-router";
import BottomMenuBar from "../../../src/components/BottomMenuBar";

export const unstable_settings = { initialRouteName: "main" };

export default function MainTabs() {
  return (
    <Tabs
      initialRouteName="main"
      backBehavior="history"
      tabBar={props => <BottomMenuBar {...props} />}
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: { backgroundColor: route.name === "random-matching" ? "#000D1E" : "#F2F2F2" },
        tabBarStyle: { position: "absolute", backgroundColor: "transparent", borderTopWidth: 0, elevation: 0 },
      })}
    >
      <Tabs.Screen name="errands" options={{ title: "대신해요" }} />
      <Tabs.Screen name="home/Home" options={{ title: "커뮤니티" }} />
      <Tabs.Screen name="random-matching" options={{ title: "랜덤 매칭" }} />
      <Tabs.Screen name="main" options={{ title: "홈" }} />
      <Tabs.Screen name="my-page" options={{ title: "마이페이지" }} />
      <Tabs.Screen name="chat" options={{ title: "채팅", href: null }} />
      <Tabs.Screen name="lost-found" options={{ title: "분실물 찾기", href: null }} />
    </Tabs>
  );
}
