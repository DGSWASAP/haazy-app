import { useRouter } from "expo-router";
import { Image, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SvgXml } from "react-native-svg";
import Animated, {
  LinearTransition,
  interpolate,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useEffect, useMemo, useRef, useState } from "react";
import HomeMatchSwitch from "../../../src/components/HomeMatchSwitch";
import { SearchGlyph } from "../../../src/components/FigmaIcons";
import { homeTooltipBubbleSvg } from "../../../src/components/figmaSvgData";
import { ROUTES } from "../../../src/routes/routes";
import { getHomeFeed } from "../../../src/services/api/homeApi";

const BRAND = require("../../../assets/figma/brand.png");
const CANVAS_WIDTH = 402;
const PAGE_HEIGHT = 1496;
const MATCH_ROUTE = "/features/random-matching";

const HOT_TASKS = [
  { title: "짐 옮기는거 도와주실분", points: "1000P", color: "#679EF6", pillLeft: 12 },
  { title: "동아리실 청소", points: "2000P", color: "#679EF6" },
  { title: "매점에서 빵 사오기", points: "3000P", color: "#FF3939", pillLeft: 12 },
  { title: "편의점 컵라면 배달", points: "1500P", color: "#679EF6" },
  { title: "강아지 산책 30분", points: "3000P", color: "#FF3939" },
  { title: "카페 아메리카노 픽업", points: "2000P", color: "#679EF6" },
];

const OPEN_TASKS = [
  { title: "책 옮기는거 도와주실분", points: "1000P", dot: "#2CBE00" },
  { title: "짐 옮기는거 도와주실분", points: "2000P", dot: "#FFD104" },
  { title: "짐 옮기는거 도와주실분", points: "2000P", dot: "#2CBE00" },
];

const LOST_TASKS = [
  { title: "지갑 찾아주세요!", points: "2000P" },
  { title: "일기장 찾아주세요(펼치지마셈)", points: "3000P" },
  { title: "핸드폰 찾아요", points: "4000P" },
];

function TaskCard({ task, top, left, imageLeft, titleLeft, scale, onPress, dot, dotTop, titleWidth, lightShadow = false }) {
  const s = value => value * scale;
  const imageSource = BRAND;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${task.title}, ${task.points}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.taskCard,
        lightShadow && styles.firstTaskCard,
        { top: s(top), left: s(left), width: s(350), height: s(120), borderRadius: s(30) },
        pressed && styles.cardPressed,
      ]}
    >
      <Image source={imageSource} resizeMode="cover" style={{ position: "absolute", left: s(imageLeft - left), top: s(20), width: s(76), height: s(76), borderRadius: s(20) }} />
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.76} maxFontSizeMultiplier={1} style={[styles.taskTitle, { left: s(titleLeft - left), top: s(38), width: s(titleWidth), fontSize: s(15), letterSpacing: s(0.6) }]}>
        {task.title}
      </Text>
      <Text style={[styles.taskPoints, { left: s(titleLeft - left), top: s(59), fontSize: s(15) }]}>{task.points || task.from || ""}</Text>
      {dot ? <View style={[styles.statusDot, { right: s(12), top: s(dotTop), width: s(10), height: s(10), borderRadius: s(5), backgroundColor: dot }]} /> : null}
    </Pressable>
  );
}

function HotTaskCard({ task, left, scale, onPress }) {
  const s = value => value * scale;
  const imageSource = BRAND;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${task.title}, ${task.points}`}
      onPress={onPress}
      style={({ pressed }) => [styles.hotCard, { position: "absolute", left: s(left), top: 0, width: s(167), height: s(167), borderRadius: s(20) }, pressed && styles.cardPressed]}
    >
      <View style={[styles.hotCardFace, { width: s(167), height: s(167), borderRadius: s(20) }]}>
        <Image source={imageSource} resizeMode="cover" style={{ position: "absolute", left: s(-3.12), top: 0, width: s(173.24), height: s(167), borderRadius: s(20) }} />
      </View>
      <Animated.View
        layout={LinearTransition.springify().damping(20).stiffness(190)}
        style={[styles.hotPill, { top: s(11), left: s(task.pillLeft ?? 14), minHeight: s(18), paddingHorizontal: s(12), paddingVertical: s(4), borderRadius: s(15) }]}
      >
        <Text maxFontSizeMultiplier={1} style={[styles.hotPillText, { fontSize: s(8), lineHeight: s(10) }]}>
          {task.title}{task.points ? "  " : ""}{task.points ? <Text style={{ color: task.color, fontFamily: "Pretendard" }}>{task.points}</Text> : null}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export default function MainScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const scrollRef = useRef(null);
  const searchInputRef = useRef(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const scale = Math.min(width / CANVAS_WIDTH, 1);
  const canvasWidth = CANVAS_WIDTH * scale;
  const canvasOffset = (width - canvasWidth) / 2;
  const s = value => value * scale;
  const carouselOffset = useSharedValue(109 * scale);
  const carouselPaused = useSharedValue(false);
  const carouselDragStart = useSharedValue(0);
  const carouselCycleWidth = useSharedValue(0);
  const carouselSpeed = useSharedValue(26 * scale);
  const carouselTrackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -carouselOffset.value }],
  }));
  const searchProgress = useSharedValue(0);
  const searchFieldStyle = useAnimatedStyle(() => ({
    width: interpolate(searchProgress.value, [0, 1], [45 * scale, 160 * scale]),
  }));
  const searchBackgroundStyle = useAnimatedStyle(() => ({
    opacity: interpolate(searchProgress.value, [0, 0.18, 1], [0, 0.72, 1]),
  }));
  const searchInputStyle = useAnimatedStyle(() => ({
    opacity: interpolate(searchProgress.value, [0.52, 0.82, 1], [0, 0.7, 1]),
  }));
  const [feed, setFeed] = useState({ hot: HOT_TASKS, open: OPEN_TASKS, lost: LOST_TASKS });

  useEffect(() => {
    const frame = requestAnimationFrame(() => scrollRef.current?.scrollTo({ x: 0, y: 0, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, []);

  const carouselPanResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_event, gesture) =>
      Math.abs(gesture.dx) > 5 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderGrant: () => {
      carouselPaused.value = true;
      carouselDragStart.value = carouselOffset.value;
    },
    onPanResponderMove: (_event, gesture) => {
      const cycleWidth = carouselCycleWidth.value;
      if (cycleWidth <= 0) return;
      const baseOffset = 109 * scale;
      const relativeOffset = carouselDragStart.value - baseOffset - gesture.dx;
      carouselOffset.value = baseOffset + ((relativeOffset % cycleWidth) + cycleWidth) % cycleWidth;
    },
    onPanResponderRelease: () => {
      carouselPaused.value = false;
    },
    onPanResponderTerminate: () => {
      carouselPaused.value = false;
    },
  }), [carouselCycleWidth, carouselDragStart, carouselOffset, carouselPaused, scale]);

  useFrameCallback(frameInfo => {
    if (carouselPaused.value) return;
    const cycleWidth = carouselCycleWidth.value;
    if (cycleWidth <= 0) return;
    const dt = Math.min((frameInfo.timeSincePreviousFrame || 16) / 1000, 1 / 30);
    const baseOffset = 109 * scale;
    const nextOffset = carouselOffset.value + carouselSpeed.value * dt;
    const cycleEnd = baseOffset + cycleWidth;
    carouselOffset.value = nextOffset >= cycleEnd
      ? baseOffset + ((nextOffset - baseOffset) % cycleWidth)
      : nextOffset;
  }, true);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    getHomeFeed(controller.signal).then(home => {
      if (!mounted) return;
      const toCard = (item, index) => {
        const negotiation = /negotiat|trade|협의|거래/i.test(item.status);
        return {
          ...item,
          points: item.price ? `${item.price}P` : item.points || "",
          color: negotiation ? "#FFD104" : ["#679EF6", "#679EF6", "#FF3939"][index % 3],
          dot: negotiation ? "#FFD104" : "#2CBE00",
          pillLeft: undefined,
        };
      };
      const hot = home.hot.slice(0, 6).map(toCard);
      HOT_TASKS.forEach((fallback, index) => {
        if (hot.length < 6 && !hot.some(item => item.title === fallback.title)) {
          hot.push({ ...fallback, id: `figma-fallback-${index}` });
        }
      });
      setFeed({
        hot: hot.slice(0, 6),
        open: home.open.slice(0, 3).map(toCard),
        lost: home.lost.slice(0, 3),
      });
    }).catch(() => {});
    return () => {
      mounted = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const cycleWidth = 394 + (feed.hot.length - 3) * 191 + 167 + 24;
    carouselCycleWidth.value = cycleWidth * scale;
    carouselSpeed.value = 26 * scale;
    carouselOffset.value = 109 * scale;
    carouselPaused.value = false;
  }, [carouselCycleWidth, carouselOffset, carouselPaused, carouselSpeed, feed.hot.length, scale]);

  const carouselCycle = 394 + (feed.hot.length - 3) * 191 + 167 + 24;
  const pauseCarousel = () => { carouselPaused.value = true; };
  const resumeCarousel = () => { carouselPaused.value = false; };

  const openErrands = () => router.navigate(ROUTES.ERRANDS);
  const openMatch = () => router.navigate(MATCH_ROUTE);
  const openLostFound = () => router.navigate(ROUTES.LOST_FOUND);
  const submitSearch = () => {
    const query = searchText.trim();
    if (query) router.navigate({ pathname: ROUTES.ERRANDS, params: { search: query } });
    setSearchOpen(false);
    searchProgress.value = withTiming(0, { duration: 180 });
    searchInputRef.current?.blur();
  };
  const toggleSearch = () => {
    if (!searchOpen) {
      setSearchOpen(true);
      searchProgress.value = withTiming(1, { duration: 220 });
      setTimeout(() => searchInputRef.current?.focus(), 220);
      return;
    }
    if (searchText.trim()) {
      submitSearch();
      return;
    }
    setSearchOpen(false);
    searchProgress.value = withTiming(0, { duration: 180 });
    searchInputRef.current?.blur();
  };

  return (
    <View style={styles.root}>
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.58)", "rgba(255,255,255,0)"]}
        locations={[0, 0.52, 1]}
        style={{ position: "absolute", left: canvasOffset - s(11), top: s(182), width: canvasWidth, height: s(675), zIndex: 0 }}
      />
      <ScrollView
        ref={scrollRef}
        style={[styles.scroll, { zIndex: 1 }]}
        contentContainerStyle={{ width: canvasWidth, height: s(PAGE_HEIGHT), alignSelf: "center" }}
        showsVerticalScrollIndicator={false}
      >
          <View style={{ width: canvasWidth, height: s(PAGE_HEIGHT), position: "relative" }}>
          <View style={{ position: "absolute", left: s(38), top: s(82) }}>
            <HomeMatchSwitch active="home" theme="light" scale={scale} refreshKey="main" onHome={() => {}} onMatch={openMatch} />
          </View>
          <Animated.View
            pointerEvents="box-none"
            style={[styles.searchField, { right: s(40), top: s(78), height: s(53), borderRadius: s(27) }, searchFieldStyle]}
          >
            <Animated.View pointerEvents="none" style={[styles.searchFieldBackground, { borderRadius: s(27) }, searchBackgroundStyle]} />
            {searchOpen ? (
              <Animated.View style={[styles.searchInputWrap, { left: s(13), right: s(50), height: s(53) }, searchInputStyle]}>
                <TextInput
                  ref={searchInputRef}
                  value={searchText}
                  onChangeText={setSearchText}
                  onSubmitEditing={submitSearch}
                  returnKeyType="search"
                  placeholder="검색어 입력"
                  placeholderTextColor="#797979"
                  selectionColor="#111111"
                  maxFontSizeMultiplier={1}
                  style={[styles.searchInput, { fontSize: s(14) }]}
                />
              </Animated.View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={searchOpen && searchText ? "검색 실행" : "검색"}
              onPress={toggleSearch}
              style={[styles.searchButton, { right: 0, top: s(4), width: s(45), height: s(45), borderRadius: s(23) }]}
            >
              <View pointerEvents="none" style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                <SearchGlyph size={s(18)} />
              </View>
            </Pressable>
          </Animated.View>

          <Text style={[styles.sectionHeading, { left: s(33), top: s(169), fontSize: s(20) }]}>지금 핫한 심부름 🔥</Text>
          <View
            style={{ position: "absolute", left: 0, top: s(221), width: canvasWidth, height: s(177), overflow: "hidden" }}
            onTouchStart={pauseCarousel}
            onTouchEnd={resumeCarousel}
            onTouchCancel={resumeCarousel}
            {...carouselPanResponder.panHandlers}
          >
            <Animated.View style={[styles.carouselTrack, { width: s(carouselCycle * 2), height: s(177) }, carouselTrackStyle]}>
              {[0, 1].map(loop => feed.hot.map((task, index) => (
                <HotTaskCard
                  key={`hot-${loop}-${index}`}
                  task={task}
                  left={loop * carouselCycle + (index === 0 ? 0 : index === 1 ? 203 : 394 + (index - 2) * 191)}
                  scale={scale}
                  onPress={openErrands}
                />
              )))}
            </Animated.View>
          </View>

          <Text style={[styles.sectionHeading, { left: s(33), top: s(425), fontSize: s(20) }]}>모집중인 심부름</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="모집중인 심부름 전체보기" onPress={openErrands} style={[styles.seeAll, { left: s(276), top: s(422), width: s(93), height: s(30), borderRadius: s(15) }]}>
          <Text style={{ fontSize: s(15), lineHeight: s(19), color: "#111111", fontFamily: "Pretendard", includeFontPadding: false, textAlign: "center", textAlignVertical: "center" }}>전체보기</Text>
          </Pressable>
          <View
            pointerEvents="none"
            style={[styles.legend, { left: s(276), top: s(431), width: s(111), height: s(49.2) }]}
          >
            <SvgXml
              xml={homeTooltipBubbleSvg}
              width={s(131)}
              height={s(69.2)}
              style={{ position: "absolute", left: s(-8), top: s(-8) }}
            />
            <View style={[styles.tooltipDot, { left: s(19), top: s(9), backgroundColor: "#2CBE00" }]} />
            <View style={[styles.tooltipDot, { left: s(66), top: s(9), backgroundColor: "#FFD104" }]} />
            <Text style={[styles.tooltipText, { left: s(9), top: s(7), width: s(102), height: s(24), fontSize: s(10), lineHeight: s(12), textAlign: "center" }]}>은 모집,      은 {"\n"}거래 협의 중이에요.</Text>
          </View>

          {feed.open.map((task, index) => (
            <TaskCard key={task.id || `open-${index}`} task={task} top={[472, 612, 742][index]} left={[26, 27, 27][index]} imageLeft={[49, 49, 49][index]} titleLeft={[152, 153, 153][index]} titleWidth={161} dotTop={[11, 10, 15][index]} lightShadow={index === 0} scale={scale} dot={task.dot} onPress={openErrands} />
          ))}

          <Text style={[styles.sectionHeading, { left: s(33), top: s(894), fontSize: s(20) }]}>현재 찾는 분실물</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="분실물 전체보기" onPress={openLostFound} style={[styles.seeAll, { left: s(276), top: s(891), width: s(93), height: s(30), borderRadius: s(15) }]}>
          <Text style={{ fontSize: s(15), lineHeight: s(19), color: "#111111", fontFamily: "Pretendard", includeFontPadding: false, textAlign: "center", textAlignVertical: "center" }}>전체보기</Text>
          </Pressable>
          {feed.lost.map((task, index) => (
            <TaskCard key={task.id || `lost-${index}`} task={task} top={[937, 1067, 1197][index]} left={[27, 28, 26][index]} imageLeft={[49, 50, 48][index]} titleLeft={[153, 154, 152][index]} titleWidth={index === 1 ? 200 : 161} scale={scale} onPress={openLostFound} />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, width: "100%", position: "relative", backgroundColor: "#F2F2F2", overflow: "hidden" },
  scroll: { flex: 1, alignSelf: "stretch" },
  carouselTrack: { position: "relative" },
  searchField: { position: "absolute", zIndex: 8, overflow: "visible", justifyContent: "center" },
  searchFieldBackground: { position: "absolute", left: 0, top: 0, bottom: 0, right: 0, backgroundColor: "rgba(49,49,49,0.1)" },
  searchInputWrap: { position: "absolute", top: 0, justifyContent: "center" },
  searchInput: { padding: 0, color: "#111111", fontFamily: "Pretendard", includeFontPadding: false },
  searchButton: { position: "absolute", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.1)" },
  sectionHeading: { position: "absolute", color: "#111111", fontWeight: "400", fontFamily: "Pretendard", includeFontPadding: false },
  hotCard: { overflow: "visible", backgroundColor: "#FFFFFF", elevation: 2, shadowColor: "#000000", shadowOffset: { width: 1, height: 1 }, shadowOpacity: 0.1, shadowRadius: 10 },
  hotCardFace: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  hotPill: { position: "absolute", alignSelf: "flex-start", flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", elevation: 3, shadowColor: "#000000", shadowOpacity: 0.18, shadowRadius: 5, shadowOffset: { width: 1, height: 1 } },
  hotPillText: { color: "#111111", fontWeight: "400", fontFamily: "Pretendard", includeFontPadding: false },
  seeAll: { position: "absolute", alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", elevation: 4, shadowColor: "#000000", shadowOffset: { width: 1, height: 1 }, shadowOpacity: 0.25, shadowRadius: 10 },
  legend: { position: "absolute", zIndex: 5, overflow: "visible" },
  tooltipDot: { position: "absolute", width: 10, height: 10, borderRadius: 5 },
  tooltipText: { position: "absolute", color: "#767676", fontWeight: "400", fontFamily: "Pretendard", includeFontPadding: false },
  taskCard: { position: "absolute", backgroundColor: "#FFFFFF", elevation: 4, shadowColor: "#000000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 10 },
  firstTaskCard: { elevation: 2, shadowOffset: { width: 1, height: 1 }, shadowOpacity: 0.1, shadowRadius: 10 },
  taskTitle: { position: "absolute", color: "#111111", fontWeight: "400", fontFamily: "Pretendard", lineHeight: 18, includeFontPadding: false },
  taskPoints: { position: "absolute", color: "#111111", fontWeight: "800", fontFamily: "Pretendard", lineHeight: 24, includeFontPadding: false },
  statusDot: { position: "absolute" },
  cardPressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});
