import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import RandomMatchIcon from "../../../assets/images/figma/rmicon.svg";
import { getErrandStatusLabel } from "../../constants/errands";
import { getLostStatusLabel } from "../../constants/lostFound";
import { SEMANTIC } from "../../constants/theme/color";
import useHomePreviews from "../../hooks/useHomePreviews";
import { ROUTES } from "../../routes/routes";
import { IMAGES } from "../../constants/images";
import { getErrandPhotos } from "../../services/api/errand/errandApi";
import { ErrandPhoto } from "../errand/ErrandPhoto";
import LostPhoto from "../lostFound/LostPhoto";
import ComingSoonScreen from "../ComingSoonScreen";
import PostCard from "../community/PostCard";
import ErrandCarousel from "./ErrandCarousel";
import HomeHighlights from "./HomeHighlights";
import { HomeToggle, PreviewCard, PreviewState, SectionHeading } from "./HomeUI";
import styles, { HOME_HEADER_HEIGHT } from "./styles";
import useErrandStatusHint from "./useErrandStatusHint";

const HOME_MODES = [
  { value: "home", label: "홈", icon: "home-outline" },
  { value: "matching", label: "랜덤 매칭", Icon: RandomMatchIcon },
];
const COMMUNITY_MODES = [
  { value: "highlights", label: "공지·홍보 포스터", icon: "globe-outline" },
  { value: "feed", label: "커뮤니티 피드", icon: "location-outline" },
];

export default function HomeFeed({
  posts,
  token,
  likedPosts,
  onLikeChange,
  onCountsChange,
  community,
  onCommunityChange,
  searchQuery,
  onSearchQueryChange,
  loading,
  error,
  hasMore,
  loadingMore,
  loadMoreError,
  notice,
  onRefresh,
  onLoadMore,
  onOpen,
  onCompose,
  canCompose,
  authenticated = true,
  onLogin,
}) {
  const router = useRouter();
  const list = useRef(null);
  const previews = useHomePreviews();
  const [mode, setMode] = useState("home");
  const [headerHeight, setHeaderHeight] = useState(HOME_HEADER_HEIGHT);
  const searching = searchQuery !== null;
  const keyword = searchQuery?.trim().toLowerCase() ?? "";
  const matches = (...values) => values.join(" ").toLowerCase().includes(keyword);
  const canLoadMore = community === "feed" && hasMore && !loading && !loadingMore && !error;
  const activeErrands = previews.errands.items.filter(
    item =>
      [
        "MATCHING",
        "MATCHED",
        "IN_PROGRESS",
        "COMPLETION_PENDING",
        "CANCELLATION_PENDING",
        "UNDER_REVIEW",
      ].includes(item.status) && matches(item.title, item.content, item.location)
  );
  const errands = activeErrands.filter(item => item.status === "MATCHING");
  const statusHint = useErrandStatusHint(mode === "home" && !searching && activeErrands.length > 0);
  const lost = previews.lost.items.filter(
    item =>
      item.type === "LOST" &&
      !["COMPLETED", "CLOSED"].includes(item.status) &&
      matches(item.title, item.location)
  );
  const filteredPosts = keyword
    ? posts.filter(post => matches(post.title, post.body, post.name))
    : posts;
  const openErrand = id => router.push({ pathname: ROUTES.ERRAND_DETAIL, params: { id } });
  const refresh = () => Promise.all([onRefresh(), previews.refresh()]);

  const header = (
    <>
      <ErrandCarousel items={errands} onOpen={openErrand} />
      <View style={styles.section}>
        <PreviewState
          {...previews.errands}
          empty={
            activeErrands.length === 0
              ? keyword
                ? "검색된 심부름이 없어요."
                : "새로운 심부름을 기다리고 있어요."
              : ""
          }
          onRetry={previews.refresh}
        />
        <SectionHeading
          title="모집중인 심부름"
          onAll={() =>
            router.navigate({ pathname: ROUTES.LOST_FOUND, params: { board: "errand" } })
          }
        />
        {activeErrands.slice(0, 3).map((item, index) => {
          const [photo] = getErrandPhotos(item);
          return (
            <PreviewCard
              key={item.id}
              title={item.title}
              subtitle={`${item.price.toLocaleString("ko-KR")}P`}
              status={getErrandStatusLabel(item.status)}
              matched={item.status !== "MATCHING"}
              statusHint={index === 0 ? statusHint.visible : undefined}
              thumbnail={
                photo && (
                  <ErrandPhoto
                    photo={photo}
                    fallbackSource={IMAGES.LOGO}
                    style={styles.previewImage}
                    accessibilityLabel=""
                  />
                )
              }
              onPress={() => openErrand(item.id)}
            />
          );
        })}
      </View>
      <View style={styles.section}>
        <SectionHeading
          title="현재 찾는 분실물"
          onAll={() => router.navigate({ pathname: ROUTES.LOST_FOUND, params: { board: "lost" } })}
        />
        <PreviewState
          {...previews.lost}
          empty={
            lost.length === 0
              ? keyword
                ? "검색된 분실물이 없어요."
                : "현재 찾고 있는 분실물이 없어요."
              : ""
          }
          onRetry={previews.refresh}
        />
        {lost.slice(0, 3).map(item => {
          const photo = item.photos?.[0];
          return (
            <PreviewCard
              key={item.id}
              title={item.title}
              subtitle={[item.location, getLostStatusLabel(item)].filter(Boolean).join(" · ")}
              thumbnail={
                photo && (
                  <LostPhoto
                    key={photo.id}
                    itemId={item.id}
                    photo={photo}
                    thumbnailStyle={styles.previewImage}
                  />
                )
              }
              onPress={() =>
                router.push({ pathname: ROUTES.LOST_FOUND_DETAIL, params: { id: item.id } })
              }
            />
          );
        })}
      </View>
      <View style={styles.community}>
        <View style={styles.communityHeading}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            현재 일어나는 일들 👀
          </Text>
          <HomeToggle options={COMMUNITY_MODES} value={community} onChange={onCommunityChange} />
        </View>
        {community === "feed" && <Text style={styles.communitySubtitle}>친구들은 어떤 일이?</Text>}
      </View>
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {notice}
        </Text>
      )}
      {community === "feed" && (
        <>
          <PreviewState loading={loading} error={error} onRetry={onRefresh} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="새 게시글 쓰기"
            accessibilityState={{ disabled: !canCompose }}
            disabled={!canCompose}
            onPress={onCompose}
            style={styles.write}
          >
            <Ionicons name="create-outline" size={19} color={SEMANTIC.textInverse} />
            <Text style={styles.writeText}>이야기 쓰기</Text>
          </Pressable>
        </>
      )}
    </>
  );

  return (
    <View style={styles.root} {...statusHint.touchHandlers}>
      <View
        pointerEvents="box-none"
        style={styles.headerOverlay}
        onLayout={event => setHeaderHeight(event.nativeEvent.layout.height)}
      >
        <View pointerEvents="box-none" style={styles.header}>
          <HomeToggle
            glass
            options={HOME_MODES}
            value={mode}
            onChange={next => {
              setMode(next);
              onSearchQueryChange(null);
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={searching ? "홈 검색 닫기" : "홈 검색"}
            accessibilityState={{ expanded: searching }}
            onPress={() => {
              setMode("home");
              onSearchQueryChange(searching ? null : "");
            }}
            style={styles.searchButton}
          >
            <Ionicons
              name={searching ? "close-outline" : "search-outline"}
              size={21}
              color={SEMANTIC.textSecondary}
            />
          </Pressable>
        </View>
        {!authenticated && !loading && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="로그인하기"
            onPress={onLogin}
            style={styles.retry}
          >
            <Text style={styles.body}>로그인하고 친구들의 이야기를 만나보세요</Text>
          </Pressable>
        )}
        {searching && (
          <View style={styles.search}>
            <Ionicons name="search-outline" size={18} color={SEMANTIC.textSecondary} />
            <TextInput
              accessibilityLabel="홈 검색어"
              placeholder="홈에 불러온 글 검색"
              placeholderTextColor={SEMANTIC.textSecondary}
              autoFocus={searchQuery === ""}
              value={searchQuery}
              onChangeText={value => {
                onSearchQueryChange(value);
                onCommunityChange("feed");
                list.current?.scrollToOffset({ offset: 0, animated: false });
              }}
              style={styles.searchInput}
              returnKeyType="search"
            />
          </View>
        )}
      </View>
      {mode === "matching" ? (
        <ComingSoonScreen
          topInset={headerHeight}
          title="랜덤 매칭"
          icon={
            <RandomMatchIcon
              width={27}
              height={36}
              color={SEMANTIC.textSecondary}
              accessible={false}
            />
          }
          heading="새로운 연결을 준비하고 있어요"
          description="매칭 방식과 참여 조건을 정한 뒤 만날 수 있어요."
        />
      ) : (
        <FlatList
          ref={list}
          data={community === "feed" ? filteredPosts : []}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <PostCard
              post={item}
              token={token}
              liked={likedPosts?.get(item.id)}
              onOpen={onOpen}
              onLikeChange={onLikeChange}
              onCountsChange={onCountsChange}
            />
          )}
          ListHeaderComponent={header}
          ListEmptyComponent={
            community === "feed" && !loading && !error ? (
              <Text style={styles.state}>
                {keyword
                  ? hasMore
                    ? "불러온 게시글에서 검색 결과가 없어요."
                    : "검색 결과가 없어요."
                  : "첫 번째 이야기를 들려주세요."}
              </Text>
            ) : null
          }
          ListFooterComponent={
            community === "highlights" ? (
              <HomeHighlights />
            ) : loadingMore || loadMoreError ? (
              <PreviewState loading={loadingMore} error={loadMoreError} onRetry={onLoadMore} />
            ) : keyword && canLoadMore ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="이전 게시글 더 불러오기"
                onPress={onLoadMore}
                style={styles.retry}
              >
                <Text style={styles.body}>이전 게시글 더 불러오기</Text>
              </Pressable>
            ) : null
          }
          onEndReached={canLoadMore && !keyword && !loadMoreError ? onLoadMore : undefined}
          onEndReachedThreshold={0.35}
          refreshing={Boolean(loading || previews.errands.loading || previews.lost.loading)}
          progressViewOffset={headerHeight}
          onRefresh={refresh}
          onScroll={statusHint.reset}
          scrollEventThrottle={100}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingTop: headerHeight }]}
        />
      )}
    </View>
  );
}
