import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import { getErrandStatusLabel } from "../../constants/errands";
import { getLostStatusLabel } from "../../constants/lostFound";
import { SEMANTIC } from "../../constants/theme/color";
import useHomePreviews from "../../hooks/useHomePreviews";
import { POST_VISIBILITY, usePostWindow } from "../../hooks/usePostWindow";
import { ROUTES } from "../../routes/routes";
import { IMAGES } from "../../constants/images";
import { useIdentityRevision } from "../../providers/CurrentUserProvider";
import { getErrandPhotos } from "../../services/api/errand/errandApi";
import { openBoardDetail } from "../../services/boardNavigation";
import { ErrandPhoto } from "../errand/ErrandPhoto";
import LostPhoto from "../lostFound/LostPhoto";
import PostCard from "../community/PostCard";
import ErrandCarousel from "./ErrandCarousel";
import HomeHighlights from "./HomeHighlights";
import { HOME_VIEW_OPTIONS, HomeToggle, PreviewCard, PreviewState, SectionHeading } from "./HomeUI";
import styles, { HOME_HEADER_HEIGHT } from "./styles";
import useErrandStatusHint from "./useErrandStatusHint";

const COMMUNITY_MODES = [
  { value: "highlights", label: "공지·홍보 포스터", icon: "globe-outline" },
  { value: "feed", label: "커뮤니티 피드", icon: "location-outline" },
];
const COMMUNITY_LEAD = 240;

export default function HomeFeed({
  posts,
  token,
  likedPosts,
  onLikeChange,
  onCountsChange,
  community,
  onCommunityChange,
  onCommunityApproach,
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
  const openingMatching = useRef(false);
  useFocusEffect(
    useCallback(() => {
      openingMatching.current = false;
    }, [])
  );
  const identityRevision = useIdentityRevision();
  const list = useRef(null);
  const communityTop = useRef(null);
  const viewportHeight = useRef(0);
  const [headerHeight, setHeaderHeight] = useState(HOME_HEADER_HEIGHT);
  const searching = searchQuery !== null;
  const previews = useHomePreviews(searching);
  const keyword = searchQuery?.trim().toLowerCase() ?? "";
  const matches = (...values) => values.join(" ").toLowerCase().includes(keyword);
  const canLoadMore = community === "feed" && hasMore && !loading && !loadingMore && !error;
  const { onViewableItemsChanged, isNear } = usePostWindow();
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
  const statusHint = useErrandStatusHint(!searching && activeErrands.length > 0);
  const lost = previews.lost.items.filter(
    item =>
      item.type === "LOST" &&
      !["COMPLETED", "CLOSED"].includes(item.status) &&
      matches(item.title, item.location)
  );
  const filteredPosts = keyword
    ? posts.filter(post => matches(post.title, post.body, post.name))
    : posts;
  const openErrand = id => openBoardDetail(router, "errand", id, identityRevision);
  const refresh = () => Promise.all([onRefresh(), previews.refresh()]);

  function approachCommunity(offset) {
    if (
      !onCommunityApproach ||
      communityTop.current === null ||
      previews.errands.loading ||
      previews.lost.loading
    )
      return;
    const bottom = offset + viewportHeight.current;
    const lead = offset > 0 ? COMMUNITY_LEAD : 0;
    if (bottom + lead >= headerHeight + communityTop.current) onCommunityApproach();
  }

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
              onPress={() => openBoardDetail(router, "lost", item.id, identityRevision)}
            />
          );
        })}
      </View>
      {/* Mount the measurement point after the preview placeholders have settled. */}
      {!previews.errands.loading && !previews.lost.loading && (
        <View
          collapsable={false}
          onLayout={({ nativeEvent }) => {
            communityTop.current = nativeEvent.layout.y;
            approachCommunity(0);
          }}
        />
      )}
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
            options={HOME_VIEW_OPTIONS}
            value="home"
            onChange={next => {
              if (next === "home") return onSearchQueryChange(null);
              if (openingMatching.current) return;
              openingMatching.current = true;
              router.push(ROUTES.RANDOM_MATCHING);
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={searching ? "홈 검색 닫기" : "홈 검색"}
            accessibilityState={{ expanded: searching }}
            onPress={() => {
              onSearchQueryChange(searching ? null : "");
            }}
            style={[styles.headerButton, styles.searchButton]}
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
      <FlatList
        ref={list}
        data={community === "feed" ? filteredPosts : []}
        viewabilityConfig={POST_VISIBILITY}
        onViewableItemsChanged={onViewableItemsChanged}
        keyExtractor={item => item.id}
        renderItem={({ item, index }) => (
          <PostCard
            post={item}
            near={isNear(index)}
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
        onLayout={({ nativeEvent }) => {
          viewportHeight.current = nativeEvent.layout.height;
          approachCommunity(0);
        }}
        onScroll={({ nativeEvent }) => {
          statusHint.reset();
          viewportHeight.current = nativeEvent.layoutMeasurement.height;
          approachCommunity(nativeEvent.contentOffset.y);
        }}
        scrollEventThrottle={100}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: headerHeight }]}
      />
    </View>
  );
}
