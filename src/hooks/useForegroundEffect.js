import { useCallback } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";

export default function useForegroundEffect(effect) {
  useFocusEffect(
    useCallback(() => {
      let foreground =
        AppState.currentState !== "background" && AppState.currentState !== "inactive";
      let cleanup = foreground ? effect() : undefined;
      const subscription = AppState.addEventListener("change", state => {
        const next = state === "active";
        if (next === foreground) return;
        foreground = next;
        if (next) cleanup = effect();
        else {
          cleanup?.();
          cleanup = undefined;
        }
      });
      return () => {
        cleanup?.();
        subscription.remove();
      };
    }, [effect])
  );
}
