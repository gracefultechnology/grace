// spec/app/videos.md, "Story: Find, watch, and revisit YouTube videos"; spec/app/videos.md, "Story: Watch what my family sent"; spec/app/videos.md, "Captions are on unless she turns them off"; spec/app/videos.md, "The end screen's Next names the video that comes next, and there is none after the last"
import { personOf } from "@repo/shared";
import {
  AppWindow,
  Button,
  EmptyState,
  Input,
  PageHeading,
  PageText,
  Panel,
  RetryNotice,
  SegmentedControl,
  SignalBadge,
  Skeleton,
} from "@repo/ui";
import { Film, Play, RotateCcw, Search, Subtitles, Trash2, Video, X } from "lucide-react";
import { type FormEvent, useCallback, useMemo, useState } from "react";
import { fromHistoryItem, type VideoErrorKind, type VideoItem, type Videos as VideosState, type WatchingVideo } from "../gen/app__videos.ts";
import { resolveCircleMemberId, type VideoClipInfo } from "./carePlatform.vibe";
import { OfflineSurfaceBanner } from "./NoInternet.tsx";
import { type Covered, useCareSurface, useFileLibrarySnapshot } from "./useApp.ts";

const rawMediaOrigin: unknown = import.meta.env.VITE_MEDIA_ORIGIN;
const mediaOrigin = typeof rawMediaOrigin === "string" ? rawMediaOrigin.trim().replace(/\/+$/, "") : "";

const starterTopics = [
  { id: "music", label: "Music" },
  { id: "nature", label: "Nature" },
  { id: "cooking", label: "Cooking" },
  { id: "classic-tv", label: "Classic TV" },
  { id: "news", label: "News" },
] as const;

const skeletonPlaceholders = [0, 1, 2, 3, 4, 5] as const;

function clipStreamUrl(id: string): string | undefined {
  return mediaOrigin ? `${mediaOrigin}/clips/${encodeURIComponent(id)}.mp4` : undefined;
}

function showStreamUrl(id: string): string | undefined {
  return mediaOrigin ? `${mediaOrigin}/shows/${encodeURIComponent(id)}.mp4` : undefined;
}

const safeYoutubeIdPattern = /^[A-Za-z0-9_-]{1,64}$/;

function youtubeEmbedUrl(id: string): string | undefined {
  return safeYoutubeIdPattern.test(id)
    ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&cc_load_policy=1&playsinline=1&modestbranding=1`
    : undefined;
}

function safeThumbnailUrl(url: string): string | undefined {
  return /^https:\/\//i.test(url) ? url : undefined;
}

function videoErrorCopy(kind: VideoErrorKind): string {
  switch (kind) {
    case "Offline":
      return "Connect to Wi-Fi to search and watch YouTube videos.";
    case "Quota":
      return "YouTube is taking a short break right now. Please try again in a little while.";
    case "Unavailable":
    case "None":
      return "We couldn’t load videos right now. Please try again.";
  }
}

function videoTitle(
  id: string,
  clipsMeta: Readonly<Record<string, VideoClipInfo>>,
  shows: readonly { id: string; title: string; addedBy: string }[],
): string {
  const clip = clipsMeta[id];
  if (clip) return clip.title;
  return shows.find((s) => s.id === id)?.title ?? id;
}

function VideoTile({
  video,
  disabled,
  onSelect,
}: {
  readonly video: VideoItem;
  readonly disabled: boolean;
  readonly onSelect: () => void;
}) {
  const meta = [video.channel, video.durationLabel].filter(Boolean).join(" · ");
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      className="group flex w-full min-w-0 cursor-pointer flex-col gap-2.5 rounded-row bg-panel/70 p-2.5 text-left transition-colors duration-150 hover:bg-panel focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-45"
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-row bg-device">
        {safeThumbnailUrl(video.thumbnailUrl) !== undefined ? (
          <img
            src={safeThumbnailUrl(video.thumbnailUrl)}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02] motion-reduce:transition-none"
          />
        ) : null}
        <span
          aria-hidden
          className="absolute inset-0 flex items-center justify-center bg-scrim/20 transition-colors duration-150 group-hover:bg-scrim/35"
        >
          <span className="flex size-14 items-center justify-center rounded-full bg-device/80 text-primary-foreground">
            <Play size={26} fill="currentColor" className="translate-x-0.5" aria-hidden />
          </span>
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-1 px-1 pb-1">
        <span className="line-clamp-2 text-body-lg leading-snug font-bold text-foreground">
          {video.title}
        </span>
        {meta !== "" ? (
          <span className="truncate text-detail font-medium text-muted-foreground">
            {meta}
          </span>
        ) : null}
      </div>
    </button>
  );
}

function YoutubeWatchView({
  active,
  videos,
  online,
  embedNonce,
  onRetry,
  onWatch,
  onBack,
  onClose,
  cover,
}: {
  readonly active: Extract<WatchingVideo, { tag: "Watching" }>;
  readonly videos: VideosState;
  readonly online: boolean;
  readonly embedNonce: number;
  readonly onRetry: () => void;
  readonly onWatch: (item: VideoItem) => void;
  readonly onBack: () => void;
  readonly onClose: () => void;
  readonly cover: Covered;
}) {
  const moreVideos = videos.results.filter((item) => item.id !== active.id).slice(0, 3);
  const meta = [active.channel, active.durationLabel].filter(Boolean).join(" · ");
  const embedUrl = youtubeEmbedUrl(active.id);
  return (
    <AppWindow
      {...cover}
      title={active.title}
      backLabel="Videos"
      closeLabel="Close Videos"
      onBack={onBack}
      onClose={onClose}
    >
      <div className="mx-auto flex w-full max-w-[820px] flex-col gap-4 pb-6">
        {!online || embedUrl === undefined ? (
          <div className="flex flex-col gap-4">
            <RetryNotice onRetry={online ? undefined : onRetry}>
              {online ? "This video couldn’t play right now." : "Connect to Wi-Fi to watch this video."}
            </RetryNotice>
            <div>
              <Button variant="tinted" size="pill" onClick={onBack}>
                Back to videos
              </Button>
            </div>
          </div>
        ) : (
          <div className="mx-auto aspect-video max-h-[52vh] w-full overflow-hidden rounded-row bg-device">
            <iframe
              key={`${active.id}-${embedNonce}`}
              src={embedUrl}
              title={active.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
        )}

        <div className="flex flex-col gap-0.5">
          <p className="m-0 text-body-lg leading-snug font-bold text-foreground">{active.title}</p>
          {meta !== "" ? <PageText tone="secondary">{meta}</PageText> : null}
        </div>

        {moreVideos.length > 0 ? (
          <section aria-label="More videos" className="flex flex-col gap-3 pt-1">
            <PageHeading level="title">More videos</PageHeading>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {moreVideos.map((item) => (
                <VideoTile
                  key={item.id}
                  video={item}
                  disabled={videos.inCall}
                  onSelect={() => onWatch(item)}
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </AppWindow>
  );
}

function FamilyClipWatchView({
  videos,
  clipsMeta,
  online,
  canCallSender,
  resolvedSenderId,
  bindVideo,
  onBack,
  onClose,
  onResume,
  onPlay,
  onPlaying,
  onEnded,
  onFailed,
  onToggleCaptions,
  onCallSender,
  cover,
}: {
  readonly videos: VideosState;
  readonly clipsMeta: Readonly<Record<string, VideoClipInfo>>;
  readonly online: boolean;
  readonly canCallSender: boolean;
  readonly resolvedSenderId: string | undefined;
  readonly bindVideo: (el: HTMLVideoElement | null) => void;
  readonly onBack: () => void;
  readonly onClose: () => void;
  readonly onResume: () => void;
  readonly onPlay: (id: string) => void;
  readonly onPlaying: () => void;
  readonly onEnded: () => void;
  readonly onFailed: () => void;
  readonly onToggleCaptions: () => void;
  readonly onCallSender: (senderId: string) => void;
  readonly cover: Covered;
}) {
  const orderedIds = [...videos.clips, ...videos.shows.map((s) => s.id)];
  const currentIndex = orderedIds.indexOf(videos.current);
  const nextId = currentIndex >= 0 && currentIndex + 1 < orderedIds.length ? orderedIds[currentIndex + 1] : undefined;
  const currentClip = videos.current ? clipsMeta[videos.current] : undefined;
  const title = videoTitle(videos.current, clipsMeta, videos.shows);
  const ended = videos.playback === "VideoEnded";
  const src = currentClip?.url ?? (currentClip ? clipStreamUrl(videos.current) : showStreamUrl(videos.current));

  return (
    <AppWindow
      {...cover}
      title={title}
      backLabel="Videos"
      closeLabel="Close Videos"
      onBack={onBack}
      onClose={onClose}
    >
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-5 pb-6">
        {ended ? (
          <Panel className="flex flex-col items-center gap-5 py-10 text-center">
            <PageHeading level="title">Finished watching {title}</PageHeading>
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="prominent" size="pill" onClick={onResume}>
                <RotateCcw size={22} aria-hidden />
                Watch again
              </Button>
              {nextId ? (
                <Button variant="tinted" size="pill" onClick={() => onPlay(nextId)}>
                  <Play size={22} aria-hidden />
                  Next: {videoTitle(nextId, clipsMeta, videos.shows)}
                </Button>
              ) : null}
              {currentClip && canCallSender && resolvedSenderId ? (
                <Button
                  variant="tinted"
                  size="pill"
                  disabled={!online}
                  onClick={() => onCallSender(resolvedSenderId)}
                >
                  <Video size={22} aria-hidden />
                  Video call {currentClip.sender}
                </Button>
              ) : null}
            </div>
          </Panel>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="aspect-video w-full overflow-hidden rounded-row bg-device">
              <video
                key={videos.current}
                ref={bindVideo}
                data-video-id={videos.current}
                src={src}
                controls
                playsInline
                aria-label={title}
                className="h-full w-full object-contain"
                onPlaying={onPlaying}
                onEnded={onEnded}
                onError={onFailed}
              >
                <track kind="captions" src={currentClip?.captionsUrl} label="English" default={videos.captions} />
              </video>
            </div>

            {videos.playback === "VideoFailed" ? (
              <RetryNotice onRetry={() => onPlay(videos.current)}>
                This video couldn’t play.
              </RetryNotice>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <PageHeading level="title">{title}</PageHeading>
                <PageText tone="secondary">
                  {videos.playback === "VideoLoading"
                    ? "Loading video…"
                    : videos.playback === "VideoPaused"
                      ? videos.inCall
                        ? "Paused for a call"
                        : "Paused"
                      : currentClip
                        ? `From ${currentClip.sender}`
                        : "Playing now"}
                </PageText>
              </div>
              <Button
                variant="tinted"
                size="pill"
                aria-pressed={videos.captions}
                onClick={onToggleCaptions}
              >
                <Subtitles size={22} aria-hidden />
                {videos.captions ? "Captions on" : "Captions off"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </AppWindow>
  );
}

function BrowseTabView({
  videos,
  clipsMeta,
  online,
  onSelectTopic,
  onPlayClipOrShow,
  onWatchYoutube,
  onRetry,
  onResetToBrowse,
}: {
  readonly videos: VideosState;
  readonly clipsMeta: Readonly<Record<string, VideoClipInfo>>;
  readonly online: boolean;
  readonly onSelectTopic: (topicId: string) => void;
  readonly onPlayClipOrShow: (id: string) => void;
  readonly onWatchYoutube: (item: VideoItem) => void;
  readonly onRetry: () => void;
  readonly onResetToBrowse: () => void;
}) {
  const activeTopicLabel = starterTopics.find((topic) => topic.id === videos.activeTopic)?.label;
  const discoveryHeading = videos.query !== ""
    ? `Results for “${videos.query}”`
    : activeTopicLabel ?? "Featured videos";
  const showTopics = videos.query === "" || (videos.searchStatus === "Ready" && videos.results.length === 0);
  const showFamilyStrip = videos.query === "" && videos.activeTopic === "" && videos.clips.length > 0;
  const showSavedShowsStrip = videos.query === "" && videos.activeTopic === "" && videos.shows.length > 0;

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {showTopics ? (
        <div
          role="group"
          aria-label="Starter topics"
          className="flex flex-nowrap gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0"
        >
          {starterTopics.map((topic) => {
            const selected = videos.query === "" && videos.activeTopic === topic.id;
            return (
              <Button
                key={topic.id}
                type="button"
                variant={selected ? "prominent" : "tinted"}
                size="pill"
                aria-pressed={selected}
                className="h-12 shrink-0 px-4 sm:h-14"
                onClick={() => onSelectTopic(topic.id)}
              >
                {topic.label}
              </Button>
            );
          })}
        </div>
      ) : null}

      {showFamilyStrip ? (
        <section aria-label="From family" className="flex flex-col gap-3">
          <PageHeading level="title">From family</PageHeading>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {videos.clips.map((id) => {
              const meta = clipsMeta[id];
              const watched = videos.watched.includes(id);
              const title = meta?.title ?? id;
              const subtitle = meta
                ? `From ${meta.sender}${meta.duration ? ` · ${meta.duration}` : ""}`
                : "Family clip";
              return (
                <button
                  key={id}
                  type="button"
                  disabled={videos.inCall}
                  onClick={() => onPlayClipOrShow(id)}
                  className="group flex w-full min-w-0 cursor-pointer items-center gap-4 rounded-row bg-panel/75 p-4 text-left transition-colors duration-150 hover:bg-panel focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
                    <Play size={24} fill="currentColor" className="translate-x-0.5" aria-hidden />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-body-lg font-bold text-foreground">{title}</span>
                      {!watched ? <SignalBadge tone="info" size="sm">New</SignalBadge> : null}
                    </span>
                    <span className="truncate text-detail font-medium text-muted-foreground">{subtitle}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {showSavedShowsStrip ? (
        <section aria-label="Saved shows" className="flex flex-col gap-3">
          <PageHeading level="title">Saved shows</PageHeading>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {videos.shows.map((show) => (
              <button
                key={show.id}
                type="button"
                disabled={!online || videos.inCall}
                onClick={() => onPlayClipOrShow(show.id)}
                className="group flex w-full min-w-0 cursor-pointer items-center gap-4 rounded-row bg-panel/75 p-4 text-left transition-colors duration-150 hover:bg-panel focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
                  <Play size={24} fill="currentColor" className="translate-x-0.5" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate text-body-lg font-bold text-foreground">{show.title}</span>
                  <span className="truncate text-detail font-medium text-muted-foreground">Added by {show.addedBy}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-label={discoveryHeading} className="flex flex-col gap-3">
        <PageHeading level="title">{discoveryHeading}</PageHeading>

        {videos.searchStatus === "Loading" ? (
          <div role="status" aria-label="Loading videos" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {skeletonPlaceholders.map((slot) => (
              <div key={slot} className="flex flex-col gap-2.5">
                <Skeleton className="aspect-video h-auto w-full rounded-row" />
                <Skeleton className="h-5 w-4/5 rounded-md" />
                <Skeleton className="h-4 w-1/2 rounded-md" />
              </div>
            ))}
          </div>
        ) : videos.searchStatus === "Failed" ? (
          <RetryNotice onRetry={onRetry}>
            {videoErrorCopy(videos.errorKind)}
          </RetryNotice>
        ) : videos.results.length === 0 ? (
          <EmptyState title={videos.query !== "" ? `No videos found for “${videos.query}”` : "No videos to show right now"}>
            <PageText tone="secondary">
              {videos.query !== ""
                ? "Try another word, or tap one of the topics above."
                : "Tap a topic above or type what you want to watch."}
            </PageText>
            {videos.query !== "" ? (
              <Button variant="prominent" size="pill" onClick={onResetToBrowse}>
                Clear search
              </Button>
            ) : (
              <Button variant="prominent" size="pill" onClick={onResetToBrowse}>
                Load videos
              </Button>
            )}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {videos.results.map((item) => (
              <VideoTile
                key={item.id}
                video={item}
                disabled={videos.inCall}
                onSelect={() => onWatchYoutube(item)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function WatchedTabView({
  videos,
  onFindVideo,
  onWatchYoutube,
  onRemoveItem,
  onClearHistory,
}: {
  readonly videos: VideosState;
  readonly onFindVideo: () => void;
  readonly onWatchYoutube: (item: VideoItem) => void;
  readonly onRemoveItem: (id: string) => void;
  readonly onClearHistory: () => void;
}) {
  const [confirmClear, setConfirmClear] = useState(false);

  if (videos.history.length === 0 && confirmClear) {
    setConfirmClear(false);
  }

  return (
    <section aria-label="Watched videos" className="flex flex-col gap-4">
      {videos.history.length === 0 ? (
        <EmptyState title="Videos you watch will appear here.">
          <Button variant="prominent" size="pill" onClick={onFindVideo}>
            Find a video
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PageHeading level="title">Recently watched</PageHeading>
            {confirmClear ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="tinted-warn"
                  size="pill"
                  onClick={() => {
                    setConfirmClear(false);
                    onClearHistory();
                  }}
                >
                  Clear all
                </Button>
                <Button variant="tinted" size="pill" onClick={() => setConfirmClear(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button variant="tinted-warn" size="pill" onClick={() => setConfirmClear(true)}>
                <Trash2 size={20} aria-hidden />
                Clear history
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {videos.history.map((entry) => {
              const video = fromHistoryItem(entry);
              const meta = [video.channel, video.durationLabel].filter(Boolean).join(" · ");
              return (
                <div
                  key={entry.id}
                  className="flex min-w-0 flex-col gap-2 rounded-row bg-panel/70 p-2.5"
                >
                  <button
                    type="button"
                    disabled={videos.inCall}
                    onClick={() => onWatchYoutube(video)}
                    className="group flex w-full min-w-0 cursor-pointer flex-col gap-2.5 rounded-row text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <div className="relative aspect-video w-full overflow-hidden rounded-row bg-device">
                      {safeThumbnailUrl(video.thumbnailUrl) !== undefined ? (
                        <img
                          src={safeThumbnailUrl(video.thumbnailUrl)}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02] motion-reduce:transition-none"
                        />
                      ) : null}
                      <span
                        aria-hidden
                        className="absolute inset-0 flex items-center justify-center bg-scrim/20 transition-colors duration-150 group-hover:bg-scrim/35"
                      >
                        <span className="flex size-14 items-center justify-center rounded-full bg-device/80 text-primary-foreground">
                          <Play size={26} fill="currentColor" className="translate-x-0.5" aria-hidden />
                        </span>
                      </span>
                    </div>
                    <span className="line-clamp-2 px-1 text-body-lg leading-snug font-bold text-foreground">
                      {video.title}
                    </span>
                  </button>
                  <div className="flex items-center justify-between gap-2 pl-1">
                    <span className="min-w-0 flex-1 truncate text-detail font-medium text-muted-foreground">
                      {meta || "Watched recently"}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${entry.title} from history`}
                      onClick={() => onRemoveItem(entry.id)}
                      className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40"
                    >
                      <X size={20} aria-hidden />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

export function Videos({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const { snapshot, run, send, online } = useCareSurface();
  const fileSnapshot = useFileLibrarySnapshot();
  const { videos, circle, remote } = snapshot;

  const [syncedQuery, setSyncedQuery] = useState(videos.query);
  const [draftQuery, setDraftQuery] = useState(videos.query);
  const [embedNonce, setEmbedNonce] = useState(0);

  if (videos.query !== syncedQuery) {
    setSyncedQuery(videos.query);
    setDraftQuery(videos.query);
  }

  const clipsMeta = useMemo<Readonly<Record<string, VideoClipInfo>>>(() => {
    const merged: Record<string, VideoClipInfo> = { ...snapshot.clipsMeta };
    if (fileSnapshot.kind === "ready") {
      for (const entry of fileSnapshot.model.entries) {
        if (entry.kind !== "Video") continue;
        const senderId = entry.origin === "companion" ? entry.account : "";
        const senderName = senderId
          ? (personOf(circle, senderId).name || fileSnapshot.origins[entry.id]?.from || senderId)
          : (fileSnapshot.origins[entry.id]?.from || "Family");
        merged[entry.id] = {
          title: entry.name.replace(/\.\w+$/, ""),
          sender: senderName,
          senderId,
          duration: "Family clip",
          url: clipStreamUrl(entry.contentRef || entry.id),
        };
      }
    }
    return merged;
  }, [snapshot.clipsMeta, fileSnapshot, circle]);

  const isPlaying = videos.playback === "VideoPlaying" || videos.playback === "VideoLoading";
  const bindVideo = useCallback((el: HTMLVideoElement | null) => {
    if (!el) return;
    for (const track of Array.from(el.textTracks)) {
      track.mode = videos.captions ? "showing" : "hidden";
    }
    if (isPlaying) {
      const p = el.play();
      if (p !== undefined) void p.catch(() => undefined);
    } else {
      el.pause();
    }
  }, [isPlaying, videos.captions]);

  const resetToBrowse = () => {
    setDraftQuery("");
    setSyncedQuery("");
    void run((care) => care.browseVideos(""));
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = draftQuery.trim();
    if (trimmed === "") {
      resetToBrowse();
      return;
    }
    void run((care) => care.searchVideos(trimmed));
  };

  const handleTopicSelect = (topicId: string) => {
    setDraftQuery("");
    setSyncedQuery("");
    const nextTopic = videos.activeTopic === topicId && videos.query === "" ? "" : topicId;
    void run((care) => care.browseVideos(nextTopic));
  };

  const handleRetryDiscovery = () => {
    if (videos.query !== "") void run((care) => care.searchVideos(videos.query));
    else void run((care) => care.browseVideos(videos.activeTopic));
  };

  if (videos.watching.tag === "Watching") {
    return (
      <YoutubeWatchView
        active={videos.watching}
        videos={videos}
        online={online}
        embedNonce={embedNonce}
        onRetry={() => setEmbedNonce((n) => n + 1)}
        onWatch={(item) => void run((care) => care.watchYouTubeVideo(item))}
        onBack={() => void run((care) => care.stopWatchingVideo())}
        onClose={() => {
          void run((care) => care.stopWatchingVideo());
          onClose();
        }}
        cover={cover}
      />
    );
  }

  if (videos.playback !== "VideoIdle" && videos.current !== "") {
    const currentClip = clipsMeta[videos.current];
    const resolvedSenderId = currentClip
      ? (resolveCircleMemberId(circle, currentClip.senderId) ?? resolveCircleMemberId(circle, currentClip.sender) ?? (currentClip.senderId || undefined))
      : undefined;
    const canCallSender = resolvedSenderId !== undefined && remote.callable.includes(resolvedSenderId);
    return (
      <FamilyClipWatchView
        videos={videos}
        clipsMeta={clipsMeta}
        online={online}
        canCallSender={canCallSender}
        resolvedSenderId={resolvedSenderId}
        bindVideo={bindVideo}
        onBack={() => void run((care) => care.closeVideo())}
        onClose={onClose}
        onResume={() => void run((care) => care.resumeVideo())}
        onPlay={(id) => void run((care) => care.playVideo(id))}
        onPlaying={() => void run((care) => care.reportVideoPlaying())}
        onEnded={() => void run((care) => care.endVideo())}
        onFailed={() => void run((care) => care.reportVideoFailed())}
        onToggleCaptions={() => void run((care) => care.setVideoCaptions(!videos.captions))}
        onCallSender={(senderId) => {
          void run((care) => care.closeVideo());
          void run((care) => care.placeCall(senderId));
          void send({ type: "visit", destination: "VideoCalling" });
        }}
        cover={cover}
      />
    );
  }

  return (
    <AppWindow
      {...cover}
      title="Videos"
      icon={<Film size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Videos"
      onClose={onClose}
    >
      <div className="flex flex-col gap-6 pb-6">
        <OfflineSurfaceBanner line="Searching and watching YouTube needs the internet. Saved family clips can still play on this tablet." />

        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full min-w-0 sm:flex-1">
            <Input
              type="text"
              value={draftQuery}
              onChange={(event) => setDraftQuery(event.currentTarget.value)}
              placeholder="Search videos…"
              aria-label="Search videos"
              className={draftQuery !== "" ? "h-16 w-full pr-12 pl-4 sm:pr-14 sm:pl-5" : "h-16 w-full px-4 sm:px-5"}
            />
            {draftQuery !== "" ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={resetToBrowse}
                className="absolute top-1/2 right-1.5 flex size-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-panel hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40"
              >
                <X size={22} aria-hidden />
              </button>
            ) : null}
          </div>
          <Button type="submit" variant="prominent" size="pill" className="h-16 w-full shrink-0 sm:w-auto">
            <Search size={22} aria-hidden />
            Search
          </Button>
        </form>

        <SegmentedControl
          aria-label="Videos sections"
          value={videos.tab}
          onValueChange={(next) => {
            if (next === "Browse" || next === "Watched") {
              void run((care) => care.selectVideosTab(next));
            }
          }}
          options={[
            { value: "Browse", label: "Browse" },
            {
              value: "Watched",
              label: videos.history.length > 0 ? (
                <>
                  Watched<span className="hidden sm:inline"> ({videos.history.length})</span>
                </>
              ) : "Watched",
            },
          ]}
        />

        {videos.tab === "Browse" ? (
          <BrowseTabView
            videos={videos}
            clipsMeta={clipsMeta}
            online={online}
            onSelectTopic={handleTopicSelect}
            onPlayClipOrShow={(id) => void run((care) => care.playVideo(id))}
            onWatchYoutube={(item) => void run((care) => care.watchYouTubeVideo(item))}
            onRetry={handleRetryDiscovery}
            onResetToBrowse={resetToBrowse}
          />
        ) : (
          <WatchedTabView
            videos={videos}
            onFindVideo={() => void run((care) => care.selectVideosTab("Browse"))}
            onWatchYoutube={(item) => void run((care) => care.watchYouTubeVideo(item))}
            onRemoveItem={(id) => void run((care) => care.removeVideoHistoryItem(id))}
            onClearHistory={() => void run((care) => care.clearVideoHistory())}
          />
        )}
      </div>
    </AppWindow>
  );
}
