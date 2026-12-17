import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useNavigation, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { BackHandler, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useFrameCallback,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { HOME_VIEW_OPTIONS, HomeToggle } from "../../src/components/home/HomeUI";
import {
  machineBodyWithChuteSvg,
  machineBowlSvg,
  machineLeverSvg,
} from "../../src/components/home/randomMatchingArt";
import { SvgXml } from "react-native-svg";
import { useReducedMotion } from "../../src/components/GlassSelection";
import LiquidGlassBackdrop from "../../src/components/LiquidGlassBackdrop";
import SessionGate from "../../src/components/SessionGate";
import { ROUTES } from "../../src/routes/routes";
import useAccountScope from "../../src/hooks/useAccountScope";
import { useCurrentUser } from "../../src/providers/CurrentUserProvider";
import {
  applyToErrand,
  getRecruitingErrand,
  recommendErrand,
} from "../../src/services/api/errand/errandApi";
import { createRequestId } from "../../src/services/requestId";

const CANVAS_WIDTH = 402;
const CANVAS_HEIGHT = 874;
const RESULT_PAPER_SVG =
  '<svg width="254" height="247" viewBox="0 0 254 247" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M5 4H249V211L220 243H5C2.23858 243 0 240.761 0 238V9C0 6.23858 2.23858 4 5 4Z" fill="#FFFDF9"/><path d="M249 211L220 243V216C220 213.239 222.239 211 225 211H249Z" fill="#EDEAE4"/><path d="M220 243L249 211" stroke="#D8D5CF" stroke-width="1"/></svg>';
const RESULT_CREASE_SVG =
  '<svg width="254" height="247" viewBox="0 0 254 247" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M0 121.5H254" stroke="#E3E0DA" stroke-width="1"/><path d="M127 0V247" stroke="#E3E0DA" stroke-width="1"/></svg>';

const COLORS = {
  yellow: "#FFF204",
  blue: "#679EF6",
  red: "#FF3939",
  green: "#2CBE00",
};

const pause = duration => new Promise(resolve => setTimeout(resolve, duration));

function capsuleNoise(seed) {
  "worklet";
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function createCapsuleRestCenters() {
  const centers = Array.from({ length: 20 }, (_, index) => ({
    x: 38 + capsuleNoise(index * 2.17 + 8.3) * 234,
    y: 164 + capsuleNoise(index * 3.71 + 19.6) * 112,
  }));

  for (let iteration = 0; iteration < 420; iteration += 1) {
    for (const center of centers) center.y = Math.min(286, center.y + 0.055);

    for (let firstIndex = 0; firstIndex < centers.length; firstIndex += 1) {
      for (let secondIndex = firstIndex + 1; secondIndex < centers.length; secondIndex += 1) {
        const first = centers[firstIndex];
        const second = centers[secondIndex];
        const dx = second.x - first.x;
        const dy = second.y - first.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const minimumDistance = 40.15;
        if (distance >= minimumDistance) continue;
        const safeDistance = Math.max(distance, 0.001);
        const nx =
          distance > 0.001 ? dx / safeDistance : Math.cos((firstIndex + 1) * (secondIndex + 2));
        const ny =
          distance > 0.001 ? dy / safeDistance : Math.sin((firstIndex + 1) * (secondIndex + 2));
        const correction = (minimumDistance - safeDistance) * 0.54;
        first.x -= nx * correction;
        first.y -= ny * correction;
        second.x += nx * correction;
        second.y += ny * correction;
      }
    }

    for (const center of centers) {
      const dx = center.x - 155;
      const dy = center.y - 155;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance > 133.2) {
        center.x = 155 + (dx / distance) * 133.2;
        center.y = 155 + (dy / distance) * 133.2;
      }
      center.y = Math.max(154, center.y);
    }
  }

  return centers;
}

const CAPSULE_CENTERS = createCapsuleRestCenters();
const CAPSULE_COLORS = [COLORS.blue, COLORS.yellow, COLORS.green, COLORS.red];
const CAPSULE_ANGLES = [
  25, -40, 66, -120, 5, 140, -75, 52, 170, -15, 85, -92, 30, 157, -35, 118, -145, 12, 73, -58,
];
const CAPSULES = CAPSULE_CENTERS.map((center, index) => ({
  left: center.x - 20,
  top: center.y - 20,
  color: CAPSULE_COLORS[index % CAPSULE_COLORS.length],
  angle: CAPSULE_ANGLES[index],
  direction: index % 2 === 0 ? 1 : -1,
  mass: 0.86 + capsuleNoise(index * 5.83 + 41.2) * 0.28,
  size: 40,
}));

function createIdleCapsulePhysics() {
  return CAPSULES.map(item => ({
    x: item.left + item.size / 2,
    y: item.top + item.size / 2,
    vx: 0,
    vy: 0,
    angle: item.angle,
    spin: 0,
    mass: item.mass,
    lastBurst: -1,
  }));
}

function CapsuleShape({ size, color }) {
  const half = size / 2;
  const capRadius = size / 2;
  return (
    <View style={{ width: size, height: size, position: "relative" }}>
      <View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: size,
          height: half,
          backgroundColor: "rgba(217,217,217,0.2)",
          borderTopLeftRadius: capRadius,
          borderTopRightRadius: capRadius,
        }}
      />
      <View
        style={{
          position: "absolute",
          left: 0,
          top: half,
          width: size,
          height: half,
          backgroundColor: color,
          borderTopLeftRadius: capRadius,
          borderTopRightRadius: capRadius,
          transform: [{ rotate: "180deg" }],
        }}
      />
    </View>
  );
}

function AnimatedCapsule({ item, index, scale, physics, dropProgress, selected }) {
  const animatedStyle = useAnimatedStyle(() => {
    const ball = physics.get()[index];
    const progress = dropProgress.get();
    const approach = selected ? interpolate(progress, [0, 0.28, 0.45], [0, 0.55, 1]) : 0;
    const exitLeft = 133.5;
    const exitTop = 310;
    const left = ball.x - item.size / 2;
    const top = ball.y - item.size / 2;
    return {
      opacity: selected ? interpolate(progress, [0, 0.25, 0.4, 0.46], [1, 1, 0.42, 0]) : 1,
      transform: [
        { translateX: (left + (exitLeft - left) * approach) * scale },
        { translateY: (top + (exitTop - top) * approach) * scale },
        { rotateZ: `${ball.angle + approach * 180}deg` },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: 0,
          top: 0,
          width: item.size * scale,
          height: item.size * scale,
        },
        animatedStyle,
      ]}
    >
      <CapsuleShape size={item.size * scale} color={item.color} />
    </Animated.View>
  );
}

function EjectedCapsule({ color, scale, openingProgress, onPress }) {
  const topStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(openingProgress.get(), [0, 1], [0, -24 * scale]) },
      { rotateZ: `${interpolate(openingProgress.get(), [0, 1], [0, -22])}deg` },
    ],
  }));
  const bottomStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(openingProgress.get(), [0, 1], [0, 13 * scale]) },
      { rotateZ: `${interpolate(openingProgress.get(), [0, 1], [0, 12])}deg` },
    ],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(openingProgress.get(), [0, 0.12, 0.48, 1], [0, 0.9, 1, 0.35]),
    transform: [{ scale: interpolate(openingProgress.get(), [0, 1], [0.6, 1.7]) }],
  }));
  const s = value => value * scale;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="캡슐 열기"
      onPress={onPress}
      style={{ width: s(40), height: s(40) }}
    >
      <Animated.View
        style={[
          {
            position: "absolute",
            left: s(-5),
            top: s(17),
            width: s(50),
            height: s(5),
            borderRadius: s(3),
            backgroundColor: "rgba(255,241,139,0.88)",
          },
          glowStyle,
        ]}
      />
      <Animated.View
        style={[
          {
            position: "absolute",
            left: 0,
            top: 0,
            width: s(40),
            height: s(20),
            overflow: "hidden",
            borderTopLeftRadius: s(20),
            borderTopRightRadius: s(20),
            backgroundColor: "rgba(217,217,217,0.52)",
            borderColor: "rgba(255,255,255,0.75)",
            borderWidth: s(0.7),
          },
          topStyle,
        ]}
      >
        <LiquidGlassBackdrop style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View
        style={[
          {
            position: "absolute",
            left: 0,
            top: s(20),
            width: s(40),
            height: s(20),
            borderBottomLeftRadius: s(20),
            borderBottomRightRadius: s(20),
            backgroundColor: color,
            borderColor: "rgba(255,255,255,0.55)",
            borderWidth: s(0.7),
          },
          bottomStyle,
        ]}
      />
    </Pressable>
  );
}

function RandomDrawScreen({
  scale,
  onDraw,
  onHome,
  onProfile,
  machineState,
  drawMessage,
  cameraProgress,
  dropProgress,
  openingProgress,
  ejectProgress,
  leverRotation,
  capsulePhysics,
  capsuleSettleProgress,
  leverPanHandlers,
  onOpenCapsule,
  selectedCapsule,
}) {
  const s = value => value * scale;
  const isDrawing = machineState !== "idle";
  const cameraPanStyle = useAnimatedStyle(() => {
    const progress = cameraProgress.get();
    const zoom = 1 + progress * 0.72;
    return {
      transform: [
        { translateX: progress * zoom * (CANVAS_WIDTH / 2 - 199.5) * scale },
        { translateY: progress * zoom * (CANVAS_HEIGHT / 2 - 637) * scale },
      ],
    };
  });
  const cameraScaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + cameraProgress.get() * 0.72 }],
  }));
  const chuteCapsuleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dropProgress.get(), [0, 0.16, 0.32, 0.78, 1], [0, 0.72, 1, 1, 0]),
    transform: [
      {
        translateY: interpolate(
          dropProgress.get(),
          [0, 0.18, 0.42, 0.72, 1],
          [-36 * scale, -24 * scale, -8 * scale, 2 * scale, 5 * scale]
        ),
      },
      {
        translateX: interpolate(
          dropProgress.get(),
          [0, 0.34, 0.7, 1],
          [0, 0, 3 * scale, 5 * scale]
        ),
      },
      { rotateZ: `${interpolate(dropProgress.get(), [0, 0.26, 0.58, 1], [-20, 8, 76, 136])}deg` },
      {
        scale: interpolate(
          dropProgress.get(),
          [0, 0.22, 0.52, 0.82, 1],
          [0.78, 0.82, 0.94, 1.02, 1.04]
        ),
      },
    ],
  }));
  const bounceStyle = useAnimatedStyle(() => ({
    opacity: interpolate(ejectProgress.get(), [0, 0.015, 1], [0, 1, 1]),
    transform: [
      {
        translateX: interpolate(
          ejectProgress.get(),
          [0, 0.2, 0.62, 1],
          [0, 9 * scale, 36 * scale, 54 * scale]
        ),
      },
      {
        translateY: interpolate(
          ejectProgress.get(),
          [0, 0.24, 0.58, 0.8, 1],
          [0, -4 * scale, -2 * scale, 1 * scale, 0]
        ),
      },
      { rotateZ: `${interpolate(ejectProgress.get(), [0, 0.22, 0.62, 1], [0, 52, 132, 150])}deg` },
      { scale: interpolate(ejectProgress.get(), [0, 0.2, 0.48, 1], [0.9, 1.08, 1.04, 1]) },
    ],
  }));
  const leverStyle = useAnimatedStyle(() => ({
    transform: [{ rotateZ: `${52.35 + leverRotation.get()}deg` }],
  }));

  return (
    <View style={styles.root}>
      <View style={[styles.canvas, { width: s(CANVAS_WIDTH), height: s(CANVAS_HEIGHT) }]}>
        <Animated.View
          pointerEvents="box-none"
          style={[StyleSheet.absoluteFillObject, cameraPanStyle]}
        >
          <Animated.View
            pointerEvents="box-none"
            style={[StyleSheet.absoluteFillObject, cameraScaleStyle]}
          >
            <View style={{ position: "absolute", left: s(38), top: s(82) }}>
              <HomeToggle
                glass
                options={HOME_VIEW_OPTIONS}
                value="matching"
                onChange={value => {
                  if (value === "home") onHome();
                }}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="마이페이지"
              onPress={onProfile}
              style={[
                styles.profileButton,
                { left: s(334), top: s(86), width: s(40), height: s(40) },
              ]}
            >
              <View pointerEvents="none" style={{ position: "absolute", left: s(5), top: s(4) }}>
                <Ionicons name="person-circle-outline" size={s(30)} color="#FFFFFF" />
              </View>
            </Pressable>

            <Text
              style={[
                styles.headline,
                {
                  left: s(31),
                  top: s(142),
                  width: s(287),
                  height: s(71),
                  fontSize: s(35),
                  lineHeight: s(40),
                },
              ]}
            >
              오늘은 어떤 일을{"\n"}하게될까요?
            </Text>

            <View
              style={[styles.machine, { left: s(46), top: s(244), width: s(310), height: s(439) }]}
            >
              <View
                style={[
                  styles.bowl,
                  { left: 0, top: 0, width: s(310), height: s(310), borderRadius: s(155) },
                ]}
              >
                <SvgXml
                  xml={machineBowlSvg}
                  width={s(310)}
                  height={s(310)}
                  style={StyleSheet.absoluteFillObject}
                />
                {CAPSULES.map((item, index) => (
                  <AnimatedCapsule
                    key={`${index}-${item.left}-${item.top}`}
                    item={item}
                    index={index}
                    scale={scale}
                    physics={capsulePhysics}
                    dropProgress={dropProgress}
                    selected={isDrawing && selectedCapsule === index}
                  />
                ))}
                <LiquidGlassBackdrop colorScheme="dark" style={StyleSheet.absoluteFill} />
              </View>
              <View
                pointerEvents="none"
                style={[
                  styles.chuteTunnel,
                  { left: s(130), top: s(363), width: s(47), height: s(60) },
                ]}
              />
              <Animated.View
                pointerEvents="none"
                style={[styles.leverPivot, { left: s(217), top: s(376) }, leverStyle]}
              >
                <SvgXml
                  xml={machineLeverSvg}
                  width={s(25)}
                  height={s(98.5)}
                  style={{ position: "absolute", left: s(-12.5), top: s(-98.5) }}
                />
              </Animated.View>
              <SvgXml
                xml={machineBodyWithChuteSvg}
                width={s(171)}
                height={s(155)}
                style={{ position: "absolute", left: s(67), top: s(283.5), zIndex: 6 }}
              />
              <View
                pointerEvents="none"
                style={[
                  styles.chuteAperture,
                  {
                    left: s(130),
                    top: s(363),
                    width: s(47),
                    height: s(60),
                    borderTopLeftRadius: s(24),
                    borderTopRightRadius: s(24),
                  },
                ]}
              />
              {selectedCapsule !== null && machineState === "dropping" ? (
                <View
                  style={[
                    styles.chuteMask,
                    {
                      left: s(130),
                      top: s(363),
                      width: s(47),
                      height: s(60),
                      borderTopLeftRadius: s(24),
                      borderTopRightRadius: s(24),
                    },
                  ]}
                >
                  <Animated.View
                    style={[
                      { position: "absolute", left: s(3.5), top: 0, width: s(40), height: s(40) },
                      chuteCapsuleStyle,
                    ]}
                  >
                    <CapsuleShape size={s(40)} color={CAPSULES[selectedCapsule].color} />
                  </Animated.View>
                </View>
              ) : null}
              <View
                pointerEvents="none"
                style={[
                  styles.handleBase,
                  { left: s(122), top: s(422), width: s(66), height: s(5), zIndex: 9 },
                ]}
              />
              <Animated.View
                {...leverPanHandlers}
                accessible={false}
                importantForAccessibility="no"
                style={[
                  styles.leverHitBox,
                  { left: s(211), top: s(291), width: s(120), height: s(155), zIndex: 11 },
                ]}
              />

              {selectedCapsule !== null &&
              (machineState === "ejected" || machineState === "opening") ? (
                <Animated.View
                  style={[
                    { position: "absolute", left: s(133.5), top: s(384), zIndex: 10 },
                    bounceStyle,
                  ]}
                >
                  <EjectedCapsule
                    color={CAPSULES[selectedCapsule].color}
                    scale={scale}
                    openingProgress={openingProgress}
                    onPress={onOpenCapsule}
                  />
                </Animated.View>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="레버를 눌러 랜덤 뽑기"
              hitSlop={12}
              disabled={isDrawing}
              onPress={onDraw}
              style={{
                position: "absolute",
                left: s(61),
                top: s(769),
                width: s(280),
                height: s(33),
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={[styles.drawLabel, { fontSize: s(25), lineHeight: s(33) }]}>
                {machineState === "loading" ? "심부름 찾는 중…" : "레버를 눌러 랜덤 뽑기"}
              </Text>
            </Pressable>
            {drawMessage ? (
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.status, { top: s(809), fontSize: s(15) }]}
              >
                {drawMessage}
              </Text>
            ) : null}
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

function ResultScreen({
  scale,
  task,
  onNo,
  onYes,
  onDetails,
  accepting,
  applied,
  applicationError,
}) {
  const s = value => value * scale;
  const taskTitle = task?.title || "";
  const taskDescription = task?.content || "";
  const taskFontSize = taskTitle.length > 28 ? 18 : taskTitle.length > 18 ? 21 : 25;

  return (
    <View style={styles.root}>
      <View style={[styles.canvas, { width: s(CANVAS_WIDTH), height: s(CANVAS_HEIGHT) }]}>
        <View
          style={[styles.paperShadow, { left: s(89), top: s(260), width: s(244), height: s(236) }]}
        />
        <SvgXml
          xml={RESULT_PAPER_SVG}
          width={s(254)}
          height={s(247)}
          style={{ position: "absolute", left: s(84.5), top: s(254.25) }}
        />
        <SvgXml
          xml={RESULT_CREASE_SVG}
          width={s(254)}
          height={s(247)}
          style={{ position: "absolute", left: s(84.5), top: s(254.25) }}
        />

        <Text
          numberOfLines={2}
          style={[
            styles.noteTitle,
            {
              left: s(102),
              top: s(349),
              width: s(199),
              height: s(60),
              fontSize: s(taskFontSize),
              lineHeight: s(taskFontSize + 5),
            },
          ]}
        >
          {taskTitle}
        </Text>
        {taskDescription ? (
          <Text
            numberOfLines={2}
            style={[
              styles.noteDescription,
              {
                left: s(102),
                top: s(411),
                width: s(199),
                height: s(32),
                fontSize: s(10),
                lineHeight: s(12),
              },
            ]}
          >
            {taskDescription}
          </Text>
        ) : null}
        <Text
          style={[
            styles.noteFrom,
            { left: s(220), top: s(470), width: s(91), fontSize: s(15), lineHeight: s(16) },
          ]}
        >
          보상 {task.price.toLocaleString("ko-KR")}P
        </Text>

        <View
          pointerEvents="none"
          style={[
            styles.resultWing,
            { left: s(-0.6), top: s(503.15), width: s(109.77), height: s(100.553) },
          ]}
        >
          <View
            style={{
              width: s(100),
              height: s(50),
              overflow: "hidden",
              borderTopLeftRadius: s(50),
              borderTopRightRadius: s(50),
              transform: [{ rotate: "-142.49deg" }],
            }}
          >
            <LiquidGlassBackdrop style={StyleSheet.absoluteFill} />
            <View
              style={{
                width: "100%",
                height: "100%",
                backgroundColor: "rgba(217,217,217,0.2)",
                borderTopLeftRadius: s(50),
                borderTopRightRadius: s(50),
              }}
            />
          </View>
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.resultWing,
            { left: s(296.2), top: s(506.69), width: s(109.768), height: s(100.557) },
          ]}
        >
          <View
            style={{
              width: s(100),
              height: s(50),
              backgroundColor: "#679EF6",
              borderTopLeftRadius: s(50),
              borderTopRightRadius: s(50),
              transform: [{ rotate: "142.49deg" }],
            }}
          />
        </View>

        {!applied && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="심부름 상세 보기"
            disabled={accepting}
            onPress={onDetails}
            hitSlop={8}
            style={[styles.detailsButton, { top: s(570), minHeight: 44 }]}
          >
            <Text style={styles.detailsLabel}>상세 보기</Text>
          </Pressable>
        )}
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.question, { top: s(636), fontSize: s(25), lineHeight: s(32) }]}
        >
          {applied ? "심부름을 신청했어요" : "이 심부름을 신청할까요?"}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="다시 뽑기"
          hitSlop={8}
          disabled={accepting}
          onPress={onNo}
          style={[
            styles.answerButton,
            styles.noButton,
            { left: s(56), top: s(720), width: s(120), height: s(50), borderRadius: s(25) },
          ]}
        >
          <Text style={[styles.answerLabel, { fontSize: s(21), lineHeight: s(32) }]}>
            다시 뽑기
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={applied ? "완료" : "심부름 신청하기"}
          hitSlop={8}
          disabled={accepting}
          onPress={onYes}
          style={[
            styles.answerButton,
            styles.yesButton,
            { left: s(226), top: s(720), width: s(120), height: s(50), borderRadius: s(25) },
          ]}
        >
          <Text style={[styles.answerLabel, { fontSize: s(21), lineHeight: s(32) }]}>
            {applied ? "완료" : accepting ? "신청 중…" : "신청하기"}
          </Text>
        </Pressable>
        {applicationError ? (
          <Text accessibilityRole="alert" style={[styles.status, { top: s(781), fontSize: s(15) }]}>
            {applicationError}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export default function RandomMatchingRoute() {
  return (
    <SessionGate>
      <RandomMatchingScreen />
    </SessionGate>
  );
}

function RandomMatchingScreen() {
  const router = useRouter();
  const getAccountScope = useAccountScope();
  const reduceMotion = useReducedMotion(true);
  const { profile } = useCurrentUser();
  const profileId = profile?.id;
  const [scale, setScale] = useState(0);
  const measureCanvas = useCallback(event => {
    const { width, height } = event.nativeEvent.layout;
    setScale(Math.min(width / CANVAS_WIDTH, height / CANVAS_HEIGHT, 1));
  }, []);
  const cameraProgress = useSharedValue(0);
  const dropProgress = useSharedValue(0);
  const openingProgress = useSharedValue(0);
  const ejectProgress = useSharedValue(0);
  const leverRotation = useSharedValue(0);
  const capsuleAgitation = useSharedValue(0);
  const capsulePhysics = useSharedValue(createIdleCapsulePhysics());
  const capsuleSettleProgress = useSharedValue(1);
  const capsuleMotionActive = useSharedValue(false);
  const capsuleSimulationTime = useSharedValue(0);
  const capsuleRunSeed = useSharedValue(0);
  const [machineState, setMachineState] = useState("idle");
  const [drawMessage, setDrawMessage] = useState("");
  const [showResult, setShowResult] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [selectedCapsule, setSelectedCapsule] = useState(null);
  const [accepting, setAccepting] = useState(false);
  const [applied, setApplied] = useState(false);
  const [applicationError, setApplicationError] = useState("");
  const busyRef = useRef(false);
  const machineStateRef = useRef(machineState);
  const openingStarted = useRef(false);
  const requestController = useRef(null);
  const drawAccount = useRef(null);
  const drag = useRef({ start: 0, checkpoint: 0 });

  useFrameCallback(
    useCallback(
      frameInfo => {
        "worklet";

        if (!capsuleMotionActive.get()) return;

        const frameDt = Math.min((frameInfo.timeSincePreviousFrame || 16) / 1000, 1 / 30);
        const previousTime = capsuleSimulationTime.get();
        capsuleSimulationTime.set(previousTime + frameDt);
        const agitation = capsuleAgitation.get();
        const settle = capsuleSettleProgress.get();
        const runSeed = capsuleRunSeed.get();
        const runPhase = runSeed * 0.00037;
        const swirlDirection = runSeed % 2 === 0 ? 1 : -1;
        const balls = [];
        for (let index = 0; index < capsulePhysics.get().length; index += 1) {
          const ball = capsulePhysics.get()[index];
          balls.push({
            x: ball.x,
            y: ball.y,
            vx: ball.vx,
            vy: ball.vy,
            angle: ball.angle,
            spin: ball.spin,
            mass: ball.mass,
            lastBurst: ball.lastBurst,
          });
        }
        const substepCount = 2;
        const stepDt = frameDt / substepCount;

        for (let substep = 0; substep < substepCount; substep += 1) {
          const time = previousTime + stepDt * (substep + 1);
          const jetCenterX = 155 + Math.sin(time * 1.83 + runPhase) * 58;

          for (let index = 0; index < balls.length; index += 1) {
            const ball = balls[index];
            const target = CAPSULES[index];
            const targetX = target.left + target.size / 2;
            const targetY = target.top + target.size / 2;
            const targetAngle = target.angle + 360 * Math.round((ball.angle - target.angle) / 360);
            const vortexX = ball.x - (155 + Math.sin(time * 1.61 + runPhase) * 15);
            const vortexY = ball.y - (207 + Math.cos(time * 1.37 + runPhase) * 12);
            const vortexRadius = Math.max(1, Math.sqrt(vortexX * vortexX + vortexY * vortexY));
            const tangentX = (-vortexY / vortexRadius) * swirlDirection;
            const tangentY = (vortexX / vortexRadius) * swirlDirection;
            const lowerZone = Math.max(0, Math.min(1, (ball.y - 143) / 138));
            const jetProximity = Math.max(0, 1 - Math.abs(ball.x - jetCenterX) / 70);
            const liftWave = Math.max(
              0,
              Math.sin(time * (6.35 + (index % 5) * 0.19) + index * 2.399 + runPhase)
            );
            const liftPulse = liftWave * liftWave * liftWave;
            const turbulenceX =
              Math.sin(time * 7.17 + index * 9.31 + runPhase) * 185 +
              Math.cos(time * 3.73 + index * 2.71 + runPhase * 1.7) * 125;
            const turbulenceY = Math.cos(time * 6.41 + index * 5.17 + runPhase * 1.3) * 170;
            const swirlStrength = 420 + Math.sin(time * 1.49 + index * 0.17 + runPhase) * 115;
            const jetLift = lowerZone * jetProximity * (430 + liftPulse * 860);
            const airX = (tangentX * swirlStrength + turbulenceX) * agitation;
            const airY =
              (tangentY * swirlStrength * 0.82 + turbulenceY - lowerZone * 255 - jetLift) *
              agitation;
            const burstFrequency = 5.2 + (index % 5) * 0.23;
            const burstOffsetRaw =
              Math.sin((runSeed + index * 13.7) * 12.9898 + 78.233) * 43758.5453;
            const burstOffset = (burstOffsetRaw - Math.floor(burstOffsetRaw)) * 0.3;
            const burstBucket = Math.floor((time + burstOffset) * burstFrequency);

            if (agitation > 0.16 && settle < 0.48 && burstBucket !== ball.lastBurst) {
              const burstSeed = runSeed + index * 37.1 + burstBucket * 71.9;
              const burstAngleRaw = Math.sin(burstSeed * 12.9898 + 78.233) * 43758.5453;
              const burstAngle = (burstAngleRaw - Math.floor(burstAngleRaw)) * Math.PI * 2;
              const burstStrengthRaw = Math.sin((burstSeed + 1.7) * 12.9898 + 78.233) * 43758.5453;
              const burstStrength = 24 + (burstStrengthRaw - Math.floor(burstStrengthRaw)) * 72;
              const burstSpinRaw = Math.sin((burstSeed + 2.9) * 12.9898 + 78.233) * 43758.5453;
              ball.vx += Math.cos(burstAngle) * burstStrength * agitation;
              ball.vy += (Math.sin(burstAngle) * burstStrength - 18) * agitation;
              ball.spin += (burstSpinRaw - Math.floor(burstSpinRaw) - 0.5) * 440 * agitation;
              ball.lastBurst = burstBucket;
            }

            ball.vx += (airX + (targetX - ball.x) * 12 * settle - ball.vx * 7.2 * settle) * stepDt;
            ball.vy +=
              (930 * (1 - settle) +
                airY +
                (targetY - ball.y) * 12 * settle -
                ball.vy * 7.2 * settle) *
              stepDt;
            ball.spin +=
              (Math.sin(time * 9.1 + index * 4.73 + runPhase) * 290 * agitation +
                (targetAngle - ball.angle) * 16 * settle -
                ball.spin * 6.8 * settle) *
              stepDt;

            const linearDrag = Math.exp(-(0.08 + (1 - agitation) * 0.22 + settle * 0.34) * stepDt);
            const spinDrag = Math.exp(-(0.22 + (1 - agitation) * 0.62 + settle * 0.42) * stepDt);
            ball.vx *= linearDrag;
            ball.vy *= linearDrag;
            ball.spin *= spinDrag;

            const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
            if (speed > 1080) {
              const speedScale = 1080 / speed;
              ball.vx *= speedScale;
              ball.vy *= speedScale;
            }
            ball.spin = Math.max(-1500, Math.min(1500, ball.spin));
            ball.x += ball.vx * stepDt;
            ball.y += ball.vy * stepDt;
            ball.angle += ball.spin * stepDt;
          }

          for (let pass = 0; pass < 4; pass += 1) {
            for (let firstIndex = 0; firstIndex < balls.length; firstIndex += 1) {
              for (let secondIndex = firstIndex + 1; secondIndex < balls.length; secondIndex += 1) {
                const first = balls[firstIndex];
                const second = balls[secondIndex];
                const dx = second.x - first.x;
                const dy = second.y - first.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                if (distance >= 40) continue;

                const safeDistance = Math.max(distance, 0.001);
                const nx =
                  distance > 0.001
                    ? dx / safeDistance
                    : Math.cos((firstIndex + 1) * (secondIndex + 2));
                const ny =
                  distance > 0.001
                    ? dy / safeDistance
                    : Math.sin((firstIndex + 1) * (secondIndex + 2));
                const inverseMassFirst = 1 / first.mass;
                const inverseMassSecond = 1 / second.mass;
                const inverseMassSum = inverseMassFirst + inverseMassSecond;
                const overlap = 40 - safeDistance;
                const correction = (Math.max(0, overlap - 0.12) * 0.76) / inverseMassSum;
                first.x -= nx * correction * inverseMassFirst;
                first.y -= ny * correction * inverseMassFirst;
                second.x += nx * correction * inverseMassSecond;
                second.y += ny * correction * inverseMassSecond;

                const relativeX = second.vx - first.vx;
                const relativeY = second.vy - first.vy;
                const normalSpeed = relativeX * nx + relativeY * ny;
                if (normalSpeed < 0) {
                  const restitution = 0.18 + agitation * 0.44;
                  const normalImpulse = (-(1 + restitution) * normalSpeed) / inverseMassSum;
                  first.vx -= normalImpulse * nx * inverseMassFirst;
                  first.vy -= normalImpulse * ny * inverseMassFirst;
                  second.vx += normalImpulse * nx * inverseMassSecond;
                  second.vy += normalImpulse * ny * inverseMassSecond;

                  const contactTangentX = -ny;
                  const contactTangentY = nx;
                  const tangentSpeed = relativeX * contactTangentX + relativeY * contactTangentY;
                  const frictionLimit = normalImpulse * (0.22 + (1 - agitation) * 0.42);
                  const tangentImpulse = Math.max(
                    -frictionLimit,
                    Math.min(frictionLimit, -tangentSpeed / inverseMassSum)
                  );
                  first.vx -= tangentImpulse * contactTangentX * inverseMassFirst;
                  first.vy -= tangentImpulse * contactTangentY * inverseMassFirst;
                  second.vx += tangentImpulse * contactTangentX * inverseMassSecond;
                  second.vy += tangentImpulse * contactTangentY * inverseMassSecond;
                  const spinTransfer = ((tangentImpulse * (180 / Math.PI)) / 20) * 0.24;
                  first.spin -= spinTransfer * inverseMassFirst;
                  second.spin += spinTransfer * inverseMassSecond;
                }
              }
            }
          }

          for (let index = 0; index < balls.length; index += 1) {
            const ball = balls[index];
            const dx = ball.x - 155;
            const dy = ball.y - 155;
            const distance = Math.sqrt(dx * dx + dy * dy);
            const bowlRadius = 133.2;
            if (distance <= bowlRadius) continue;

            const nx = dx / Math.max(distance, 0.001);
            const ny = dy / Math.max(distance, 0.001);
            ball.x = 155 + nx * bowlRadius;
            ball.y = 155 + ny * bowlRadius;
            const normalSpeed = ball.vx * nx + ball.vy * ny;
            let wallImpulse = 0;
            if (normalSpeed > 0) {
              const wallRestitution = 0.2 + agitation * 0.34;
              wallImpulse = (1 + wallRestitution) * normalSpeed * ball.mass;
              ball.vx -= (1 + wallRestitution) * normalSpeed * nx;
              ball.vy -= (1 + wallRestitution) * normalSpeed * ny;
            }
            const wallTangentX = -ny;
            const wallTangentY = nx;
            const tangentSpeed = ball.vx * wallTangentX + ball.vy * wallTangentY;
            const wallFriction = 0.18 + (1 - agitation) * 0.32;
            ball.vx -= tangentSpeed * wallFriction * wallTangentX;
            ball.vy -= tangentSpeed * wallFriction * wallTangentY;
            ball.spin += tangentSpeed * wallFriction * 0.11 + wallImpulse * 0.018;
          }
        }

        capsulePhysics.set(balls);
      },
      [
        capsuleAgitation,
        capsuleMotionActive,
        capsulePhysics,
        capsuleRunSeed,
        capsuleSettleProgress,
        capsuleSimulationTime,
      ]
    ),
    true
  );

  useFocusEffect(
    useCallback(() => {
      drawAccount.current = null;
      busyRef.current = false;
      openingStarted.current = false;
      machineStateRef.current = "idle";
      setMachineState("idle");
      setDrawMessage("");
      setAccepting(false);
      setApplied(false);
      setApplicationError("");
      setShowResult(false);
      setSelectedTask(null);
      setSelectedCapsule(null);
      cameraProgress.set(0);
      dropProgress.set(0);
      openingProgress.set(0);
      ejectProgress.set(0);
      leverRotation.set(0);
      capsuleAgitation.set(0);
      capsuleSettleProgress.set(1);
      capsuleMotionActive.set(false);
      capsuleSimulationTime.set(0);
      capsuleRunSeed.set(0);
      capsulePhysics.set(createIdleCapsulePhysics());

      return () => {
        capsuleMotionActive.set(false);
        requestController.current?.abort();
        requestController.current = null;
        drawAccount.current = null;
      };
    }, [
      cameraProgress,
      capsuleAgitation,
      capsuleMotionActive,
      capsulePhysics,
      capsuleRunSeed,
      capsuleSettleProgress,
      capsuleSimulationTime,
      dropProgress,
      ejectProgress,
      leverRotation,
      openingProgress,
    ])
  );

  const resetDraw = useCallback(() => {
    requestController.current?.abort();
    requestController.current = null;
    busyRef.current = false;
    openingStarted.current = false;
    setShowResult(false);
    setSelectedTask(null);
    setSelectedCapsule(null);
    drawAccount.current = null;
    setDrawMessage("");
    ejectProgress.set(0);
    machineStateRef.current = "idle";
    setMachineState("idle");
    dropProgress.set(0);
    cameraProgress.set(0);
    openingProgress.set(0);
    capsuleMotionActive.set(false);
    capsuleAgitation.set(0);
    capsuleSettleProgress.set(1);
    capsulePhysics.set(createIdleCapsulePhysics());
    capsuleRunSeed.set(0);
    leverRotation.set(reduceMotion ? 0 : withSpring(0, { damping: 9, stiffness: 110 }));
  }, [
    cameraProgress,
    capsuleAgitation,
    capsuleMotionActive,
    capsulePhysics,
    capsuleRunSeed,
    capsuleSettleProgress,
    dropProgress,
    ejectProgress,
    leverRotation,
    openingProgress,
    reduceMotion,
  ]);

  const revealResult = useCallback(
    async signal => {
      const account = drawAccount.current;
      const scope = await getAccountScope();
      if (signal.aborted) return;
      if (!account || scope.signal !== account.signal) {
        throw new Error("로그인이 변경됐어요. 다시 뽑아주세요.");
      }
      const latest = await getRecruitingErrand(account.recommendation.id, scope.token, signal);
      if (signal.aborted) return;
      if (!latest || String(latest.requesterId) !== String(account.recommendation.requesterId)) {
        throw new Error("추천한 심부름의 모집이 끝났어요. 다시 뽑아주세요.");
      }
      setSelectedTask(latest);
      machineStateRef.current = "revealed";
      setMachineState("revealed");
      setShowResult(true);
      busyRef.current = false;
    },
    [getAccountScope]
  );

  const failDraw = useCallback(
    (error, signal) => {
      if (signal.aborted) return;
      resetDraw();
      setDrawMessage(error.message || "심부름을 불러오지 못했어요. 다시 시도해주세요.");
    },
    [resetDraw]
  );

  const openCapsule = useCallback(async () => {
    const signal = requestController.current?.signal;
    if (
      !signal ||
      signal.aborted ||
      openingStarted.current ||
      machineStateRef.current !== "ejected"
    ) {
      return;
    }
    openingStarted.current = true;
    machineStateRef.current = "opening";
    setMachineState("opening");
    openingProgress.set(
      withSequence(
        withTiming(0.12, { duration: 110, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 560, easing: Easing.out(Easing.back(1.35)) })
      )
    );
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await pause(780);
    if (signal.aborted) return;
    try {
      await revealResult(signal);
    } catch (error) {
      failDraw(error, signal);
    }
  }, [failDraw, openingProgress, revealResult]);

  const draw = useCallback(async () => {
    if (busyRef.current) return;
    const controller = new AbortController();
    requestController.current?.abort();
    requestController.current = controller;
    const { signal } = controller;
    busyRef.current = true;
    openingStarted.current = false;
    drawAccount.current = null;
    setDrawMessage("");
    setApplied(false);
    setApplicationError("");
    setShowResult(false);
    setSelectedTask(null);
    machineStateRef.current = "loading";
    setMachineState("loading");

    try {
      const scope = await getAccountScope();
      if (signal.aborted) return;
      const recommendation = await recommendErrand(profileId, scope.token, signal);
      if (signal.aborted) return;
      if (!recommendation) {
        resetDraw();
        setDrawMessage("지금 신청할 수 있는 심부름이 없어요.");
        return;
      }

      drawAccount.current = { signal: scope.signal, recommendation, requestId: null };
      if (reduceMotion) {
        await revealResult(signal);
        return;
      }

      setSelectedCapsule(Math.floor(Math.random() * CAPSULES.length));
      ejectProgress.set(0);
      capsuleSettleProgress.set(0);
      const runSeed = Math.floor(Date.now() % 1000000);
      capsuleRunSeed.set(runSeed);
      machineStateRef.current = "turning";
      setMachineState("turning");
      dropProgress.set(0);
      openingProgress.set(0);
      capsuleAgitation.set(1);
      capsulePhysics.set(
        CAPSULES.map((item, index) => {
          const launchSeed = runSeed + index * 83.17;
          const launchAngle = capsuleNoise(launchSeed) * Math.PI * 2;
          const launchSpeed = 230 + capsuleNoise(launchSeed + 1.9) * 330;
          return {
            x: item.left + item.size / 2,
            y: item.top + item.size / 2,
            vx: Math.cos(launchAngle) * launchSpeed + (capsuleNoise(launchSeed + 2.8) - 0.5) * 180,
            vy:
              Math.sin(launchAngle) * launchSpeed -
              90 +
              (capsuleNoise(launchSeed + 3.7) - 0.5) * 150,
            angle: item.angle,
            spin: (capsuleNoise(launchSeed + 4.6) - 0.5) * 1500,
            mass: item.mass,
            lastBurst: -1,
          };
        })
      );
      capsuleSimulationTime.set(0);
      capsuleMotionActive.set(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

      const dragAngle = Math.max(0, Math.min(52.35, leverRotation.get()));
      leverRotation.set(
        withSequence(
          withTiming(52.35, {
            duration: Math.max(190, 520 * (1 - dragAngle / 64)),
            easing: Easing.out(Easing.cubic),
          }),
          withTiming(58, { duration: 130, easing: Easing.inOut(Easing.quad) }),
          withSpring(0, { damping: 9, stiffness: 105, mass: 0.8 })
        )
      );

      await pause(360);
      if (signal.aborted) return;
      machineStateRef.current = "agitating";
      setMachineState("agitating");
      await pause(2550);
      if (signal.aborted) return;

      capsuleAgitation.set(withTiming(0, { duration: 1050, easing: Easing.out(Easing.quad) }));
      capsuleSettleProgress.set(
        withTiming(1, {
          duration: 1750,
          easing: Easing.inOut(Easing.cubic),
        })
      );
      await pause(650);
      if (signal.aborted) return;

      const settleStartedAt = Date.now();
      let quietDuration = 0;
      while (!signal.aborted && quietDuration < 240 && Date.now() - settleStartedAt < 4800) {
        await pause(80);
        if (signal.aborted) return;
        const balls = capsulePhysics.get();
        let fastestBall = 0;
        let fastestSpin = 0;
        let furthestFromRest = 0;
        let largestAngleError = 0;
        for (let index = 0; index < balls.length; index += 1) {
          const ball = balls[index];
          const item = CAPSULES[index];
          fastestBall = Math.max(fastestBall, Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy));
          fastestSpin = Math.max(fastestSpin, Math.abs(ball.spin));
          furthestFromRest = Math.max(
            furthestFromRest,
            Math.hypot(ball.x - (item.left + item.size / 2), ball.y - (item.top + item.size / 2))
          );
          const targetAngle = item.angle + 360 * Math.round((ball.angle - item.angle) / 360);
          largestAngleError = Math.max(largestAngleError, Math.abs(targetAngle - ball.angle));
        }
        const elapsed = Date.now() - settleStartedAt;
        if (
          capsuleSettleProgress.get() >= 0.999 &&
          elapsed >= 500 &&
          fastestBall < 8 &&
          fastestSpin < 24 &&
          furthestFromRest < 1.8 &&
          largestAngleError < 3
        ) {
          quietDuration += 80;
        } else {
          quietDuration = 0;
        }
      }
      if (signal.aborted) return;
      capsuleMotionActive.set(false);
      capsulePhysics.set(createIdleCapsulePhysics());

      machineStateRef.current = "dropping";
      setMachineState("dropping");
      cameraProgress.set(withTiming(1, { duration: 680, easing: Easing.inOut(Easing.cubic) }));
      dropProgress.set(withTiming(1, { duration: 920, easing: Easing.in(Easing.cubic) }));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      await pause(940);
      if (signal.aborted) return;

      machineStateRef.current = "ejected";
      setMachineState("ejected");
      ejectProgress.set(
        withSequence(
          withTiming(0.34, { duration: 180, easing: Easing.out(Easing.cubic) }),
          withTiming(0.68, { duration: 180, easing: Easing.inOut(Easing.quad) }),
          withSpring(1, { damping: 12, stiffness: 145, mass: 0.7 })
        )
      );
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      await pause(400);
      if (signal.aborted) return;
      cameraProgress.set(withTiming(0, { duration: 460, easing: Easing.inOut(Easing.cubic) }));
      await pause(680);
      if (signal.aborted) return;
      openCapsule();
    } catch (error) {
      failDraw(error, signal);
    }
  }, [
    cameraProgress,
    capsuleAgitation,
    capsuleMotionActive,
    capsulePhysics,
    capsuleRunSeed,
    capsuleSettleProgress,
    capsuleSimulationTime,
    dropProgress,
    ejectProgress,
    failDraw,
    getAccountScope,
    leverRotation,
    openCapsule,
    openingProgress,
    profileId,
    reduceMotion,
    resetDraw,
    revealResult,
  ]);

  const leverPanHandlers = useMemo(() => {
    const ready = machineState === "idle" && !reduceMotion;
    // PanResponder stores these callbacks and only invokes them during touch events.
    // eslint-disable-next-line react-hooks/refs
    return PanResponder.create({
      onStartShouldSetPanResponder: () => ready,
      onMoveShouldSetPanResponder: (_event, { dx, dy }) =>
        ready && (Math.abs(dx) > 2 || Math.abs(dy) > 2),
      onPanResponderGrant: () => {
        drag.current = { start: leverRotation.get(), checkpoint: 0 };
      },
      onPanResponderMove: (_event, { dx, dy }) => {
        const progress = Math.max(0, Math.min(52.35, drag.current.start + dy * 0.8 - dx * 0.16));
        leverRotation.set(progress);
        const checkpoint = Math.floor(progress / 25);
        if (checkpoint > drag.current.checkpoint) {
          drag.current.checkpoint = checkpoint;
          Haptics.selectionAsync().catch(() => {});
        }
      },
      onPanResponderRelease: (_event, { dx, dy }) => {
        if ((Math.abs(dx) > 8 || Math.abs(dy) > 8) && dy < 8) {
          leverRotation.set(withSpring(0, { damping: 11, stiffness: 125, mass: 0.72 }));
          return;
        }
        draw();
      },
      onPanResponderTerminate: () => {
        leverRotation.set(withSpring(0, { damping: 11, stiffness: 125, mass: 0.72 }));
      },
    });
  }, [draw, leverRotation, machineState, reduceMotion]);

  const navigation = useNavigation();
  const leaving = useRef(false);
  const goHome = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    // 다른 탭이나 딥링크에서 열린 경우에는 이전 화면을 홈으로 간주하지 않는다.
    const { routes, index } = navigation.getState();
    const previous = routes[index - 1];
    const tabs = previous?.state;
    const tab = tabs?.routes[tabs.index]?.name ?? previous?.params?.screen;
    if (previous?.name === "(tabs)" && tab === "home/Home" && router.canGoBack()) {
      router.back();
    } else {
      router.replace(ROUTES.HOME);
    }
  }, [navigation, router]);

  useFocusEffect(
    useCallback(() => {
      leaving.current = false;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        if (leaving.current) return true;
        if (router.canGoBack()) return false;
        goHome();
        return true;
      });
      return () => subscription.remove();
    }, [goHome, router])
  );
  const goProfile = useCallback(() => router.navigate(ROUTES.MY_PAGE), [router]);

  const openDetails = useCallback(() => {
    if (selectedTask) {
      router.push({ pathname: ROUTES.ERRAND_DETAIL, params: { id: selectedTask.id } });
    }
  }, [router, selectedTask]);

  const onYes = useCallback(async () => {
    if (applied) {
      openDetails();
      return;
    }
    const signal = requestController.current?.signal;
    const account = drawAccount.current;
    if (!selectedTask?.id || !signal || signal.aborted || !account || busyRef.current) return;
    busyRef.current = true;
    setAccepting(true);
    setApplicationError("");
    try {
      const scope = await getAccountScope();
      if (signal.aborted) return;
      if (scope.signal !== account.signal) throw new Error("로그인이 변경됐어요. 다시 뽑아주세요.");
      account.requestId ??= createRequestId();
      const application = await applyToErrand(
        selectedTask.id,
        { requestId: account.requestId },
        scope.token,
        signal
      );
      if (signal.aborted) return;
      if (application.errandId !== selectedTask.id || application.status !== "APPLIED") {
        throw new Error("심부름 신청 결과를 확인하지 못했어요.");
      }
      setApplied(true);
    } catch (error) {
      if (!signal.aborted) {
        setApplicationError(error.message || "심부름을 신청하지 못했어요. 다시 시도해주세요.");
      }
    } finally {
      if (!signal.aborted) {
        busyRef.current = false;
        setAccepting(false);
      }
    }
  }, [applied, getAccountScope, openDetails, selectedTask]);

  return (
    <View style={styles.root} onLayout={measureCanvas}>
      {scale > 0 &&
        (showResult ? (
          <ResultScreen
            scale={scale}
            task={selectedTask}
            onNo={resetDraw}
            onYes={onYes}
            onDetails={openDetails}
            accepting={accepting}
            applied={applied}
            applicationError={applicationError}
          />
        ) : (
          <RandomDrawScreen
            scale={scale}
            onDraw={draw}
            machineState={machineState}
            drawMessage={drawMessage}
            cameraProgress={cameraProgress}
            dropProgress={dropProgress}
            openingProgress={openingProgress}
            ejectProgress={ejectProgress}
            leverRotation={leverRotation}
            capsulePhysics={capsulePhysics}
            capsuleSettleProgress={capsuleSettleProgress}
            leverPanHandlers={leverPanHandlers.panHandlers}
            onOpenCapsule={openCapsule}
            selectedCapsule={selectedCapsule}

            onHome={goHome}
            onProfile={goProfile}
          />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000D1E", overflow: "hidden" },
  canvas: {
    flexGrow: 0,
    flexShrink: 0,
    alignSelf: "center",
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#000D1E",
  },
  profileButton: { position: "absolute", alignItems: "center", justifyContent: "center" },
  headline: {
    position: "absolute",
    color: "#FFFFFF",
    fontWeight: "400",
    includeFontPadding: false,
  },
  machine: { position: "absolute" },
  bowl: { position: "absolute", overflow: "hidden", backgroundColor: "transparent" },
  chuteTunnel: { position: "absolute", backgroundColor: "#172331", zIndex: 4 },
  chuteMask: { position: "absolute", overflow: "hidden", zIndex: 8 },
  chuteAperture: {
    position: "absolute",
    overflow: "hidden",
    backgroundColor: "#6D6D6D",
    zIndex: 7,
  },
  leverPivot: { position: "absolute", width: 0, height: 0, overflow: "visible", zIndex: 5 },
  leverHitBox: { position: "absolute", backgroundColor: "transparent", zIndex: 7 },
  handleBase: {
    position: "absolute",
    backgroundColor: "#575757",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 6,
  },
  drawLabel: {
    color: "#FFFFFF",
    textAlign: "center",
    fontWeight: "400",
    includeFontPadding: false,
  },
  status: { position: "absolute", left: "8%", right: "8%", color: "#FFFFFF", textAlign: "center" },
  noteTitle: {
    position: "absolute",
    textAlign: "center",
    color: "#111111",
    fontWeight: "400",
    includeFontPadding: false,
  },
  noteDescription: {
    position: "absolute",
    textAlign: "center",
    color: "#111111",
    fontWeight: "400",
    includeFontPadding: false,
  },
  noteFrom: {
    position: "absolute",
    textAlign: "center",
    color: "#111111",
    fontWeight: "400",
    includeFontPadding: false,
  },
  paperShadow: {
    position: "absolute",
    backgroundColor: "#FFFDF9",
    boxShadow: "1px 3px 8px rgba(0, 0, 0, 0.18)",
  },
  detailsButton: {
    position: "absolute",
    left: "20%",
    right: "20%",
    alignItems: "center",
    justifyContent: "center",
  },
  detailsLabel: { color: "#FFFFFF", fontSize: 16, textDecorationLine: "underline" },
  resultWing: { position: "absolute", alignItems: "center", justifyContent: "center" },
  question: {
    position: "absolute",
    left: 0,
    right: 0,
    textAlign: "center",
    color: "#FFFFFF",
    fontWeight: "400",
    includeFontPadding: false,
  },
  answerButton: { position: "absolute", alignItems: "center", justifyContent: "center" },
  noButton: { backgroundColor: "#FFA5A5" },
  yesButton: { backgroundColor: "#FFFFFF" },
  answerLabel: { color: "#111111", fontWeight: "400", includeFontPadding: false },
});
