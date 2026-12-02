import { useCallback, useRef, useState } from "react";
import { Platform } from "react-native";
import useForegroundEffect from "../../hooks/useForegroundEffect";

const IDLE_DELAY = 10000;

export default function useErrandStatusHint(enabled) {
  const [visible, setVisible] = useState(false);
  const timer = useRef(null);
  const active = useRef(false);
  const touching = useRef(false);

  const reset = useCallback(() => {
    clearTimeout(timer.current);
    setVisible(false);
    if (active.current && !touching.current)
      timer.current = setTimeout(() => setVisible(true), IDLE_DELAY);
  }, []);

  useForegroundEffect(
    useCallback(() => {
      if (!enabled) return;
      active.current = true;
      reset();
      return () => {
        active.current = false;
        touching.current = false;
        reset();
      };
    }, [enabled, reset])
  );

  const touchStart = () => {
    touching.current = true;
    reset();
  };
  const touchEnd = ({ nativeEvent }) => {
    touching.current = nativeEvent.touches.length > 0;
    reset();
  };
  const endPointer = ({ nativeEvent }) => {
    if (nativeEvent.pointerType === "touch" || !touching.current) return;
    touching.current = false;
    reset();
  };

  return {
    visible: enabled && visible,
    reset,
    touchHandlers: {
      onTouchStartCapture: touchStart,
      onTouchEndCapture: touchEnd,
      onTouchCancelCapture: touchEnd,
      ...(Platform.OS === "web" && {
        onPointerDown: ({ nativeEvent }) => {
          if (nativeEvent.pointerType !== "touch") touchStart();
        },
        onPointerUp: endPointer,
        onPointerCancel: endPointer,
        onPointerLeave: endPointer,
      }),
    },
  };
}
