import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator } from "react-native";
import { ROUTES } from "../src/routes/routes";
import { getAccessToken } from "../src/services/session";

export default function Index() {
  const [destination, setDestination] = useState(null);

  useEffect(() => {
    let active = true;
    getAccessToken()
      .then(token => {
        if (active) setDestination(token ? ROUTES.HOME : ROUTES.LOGIN);
      })
      .catch(() => {
        if (active) setDestination(ROUTES.LOGIN);
      });
    return () => {
      active = false;
    };
  }, []);

  return destination ? (
    <Redirect href={destination} />
  ) : (
    <ActivityIndicator accessibilityLabel="로그인 확인 중" />
  );
}
