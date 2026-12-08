import {
  asRecord,
  asString,
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export type YoutubeEmulatorMode = "normal" | "quota_exceeded" | "upstream_error";

export interface EmulatedYoutubeVideo {
  readonly id: string;
  readonly title: string;
  readonly rawTitle?: string;
  readonly channelTitle: string;
  readonly thumbnailUrl: string;
  readonly duration: string;
  readonly embeddable: boolean;
  readonly topics: readonly string[];
  readonly keywords: readonly string[];
}

export interface YoutubeEmulatorState {
  videos: EmulatedYoutubeVideo[];
  searches: string[];
  detailLookups: string[][];
  mode: YoutubeEmulatorMode;
}

export interface YoutubeEmulatorOptions extends EmulatorOptions {
  readonly requireApiKey?: boolean;
}

export function createSeedYoutubeVideos(): EmulatedYoutubeVideo[] {
  return [
    {
      id: "yt-music-1",
      title: "Peaceful Piano & Strings Concert — Evening Classics",
      rawTitle: "Peaceful Piano &amp; Strings Concert — Evening Classics",
      channelTitle: "Symphony Hall Live",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-music-1/hqdefault.jpg",
      duration: "PT42M18S",
      embeddable: true,
      topics: ["music", "featured"],
      keywords: ["music", "piano", "classical", "concert", "relaxing", "strings", "symphony", "evening", "performance"],
    },
    {
      id: "yt-music-2",
      title: "Golden Era Swing & Big Band Favorites",
      rawTitle: "Golden Era Swing &amp; Big Band Favorites",
      channelTitle: "Golden Era Music",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-music-2/hqdefault.jpg",
      duration: "PT28M5S",
      embeddable: true,
      topics: ["music"],
      keywords: ["music", "jazz", "swing", "big band", "classic", "sinatra", "favorites", "concert", "performance"],
    },
    {
      id: "yt-music-3",
      title: "Acoustic Guitar Hymns & Folk Melodies",
      channelTitle: "Porchlight Sessions",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-music-3/hqdefault.jpg",
      duration: "PT19M40S",
      embeddable: true,
      topics: ["music"],
      keywords: ["music", "guitar", "folk", "hymns", "acoustic", "melodies", "relaxing", "classic"],
    },
    {
      id: "yt-blocked-music",
      title: "Studio Restricted Live Recording (Non-Embeddable)",
      channelTitle: "Restricted Label Vault",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-blocked-music/hqdefault.jpg",
      duration: "PT3M45S",
      embeddable: false,
      topics: ["music"],
      keywords: ["music", "concert", "nonembeddable", "blocked", "piano", "performance"],
    },
    {
      id: "yt-nature-1",
      title: "Rocky Mountain Wildlife & Alpine Streams in 4K",
      rawTitle: "Rocky Mountain Wildlife &amp; Alpine Streams in 4K",
      channelTitle: "National Parks Cinema",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-nature-1/hqdefault.jpg",
      duration: "PT34M12S",
      embeddable: true,
      topics: ["nature", "featured"],
      keywords: ["nature", "wildlife", "mountains", "4k", "documentary", "peaceful", "streams", "parks", "relaxing"],
    },
    {
      id: "yt-nature-2",
      title: "Morning Songbirds in an English Garden",
      channelTitle: "Backyard Birding HD",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-nature-2/hqdefault.jpg",
      duration: "PT15M20S",
      embeddable: true,
      topics: ["nature"],
      keywords: ["nature", "birds", "songbirds", "garden", "peaceful", "morning", "wildlife", "documentary"],
    },
    {
      id: "yt-nature-3",
      title: "Autumn Scenic Train Journey Through New England",
      channelTitle: "Scenic Rails",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-nature-3/hqdefault.jpg",
      duration: "PT1H2M5S",
      embeddable: true,
      topics: ["nature"],
      keywords: ["nature", "train", "autumn", "scenic", "new england", "peaceful", "relaxing", "4k"],
    },
    {
      id: "yt-cooking-1",
      title: "Easy Homemade Chicken Noodle Soup Step by Step",
      channelTitle: "Kitchen Table Classics",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-cooking-1/hqdefault.jpg",
      duration: "PT11M45S",
      embeddable: true,
      topics: ["cooking", "featured"],
      keywords: ["cooking", "recipe", "soup", "chicken", "homemade", "easy", "step", "home"],
    },
    {
      id: "yt-cooking-2",
      title: "Old-Fashioned Apple Pie From Scratch",
      rawTitle: "Old-Fashioned Apple Pie From Scratch &#39;Grandma&#39;s Way&#39;",
      channelTitle: "Grandma's Bakehouse",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-cooking-2/hqdefault.jpg",
      duration: "PT14M30S",
      embeddable: true,
      topics: ["cooking"],
      keywords: ["cooking", "baking", "apple", "pie", "recipe", "dessert", "easy", "home"],
    },
    {
      id: "yt-cooking-3",
      title: "Simple One-Pan Roast Chicken & Vegetables",
      channelTitle: "Everyday Home Chef",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-cooking-3/hqdefault.jpg",
      duration: "PT9M15S",
      embeddable: true,
      topics: ["cooking"],
      keywords: ["cooking", "dinner", "roast", "chicken", "vegetables", "recipe", "easy", "home"],
    },
    {
      id: "yt-classic-1",
      title: "Classic Variety Hour — Comedy Sketches & Songs",
      channelTitle: "Vintage Television Archive",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-classic-1/hqdefault.jpg",
      duration: "PT48M10S",
      embeddable: true,
      topics: ["classic-tv", "featured"],
      keywords: ["classic", "tv", "television", "comedy", "variety", "show", "episode", "vintage", "lawrence welk"],
    },
    {
      id: "yt-classic-2",
      title: "Golden Age Mystery Theater — Full Episode",
      channelTitle: "Retro Broadcast Vault",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-classic-2/hqdefault.jpg",
      duration: "PT52M33S",
      embeddable: true,
      topics: ["classic-tv"],
      keywords: ["classic", "tv", "television", "mystery", "drama", "full", "episode", "show"],
    },
    {
      id: "yt-classic-3",
      title: "Timeless Game Show Moments Compilation",
      channelTitle: "TV Nostalgia Network",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-classic-3/hqdefault.jpg",
      duration: "PT22M8S",
      embeddable: true,
      topics: ["classic-tv"],
      keywords: ["classic", "tv", "television", "game show", "comedy", "variety", "nostalgia"],
    },
    {
      id: "yt-news-1",
      title: "Today's Evening News Summary & Weather",
      channelTitle: "Public Broadcast News",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-news-1/hqdefault.jpg",
      duration: "PT12M0S",
      embeddable: true,
      topics: ["news", "featured"],
      keywords: ["news", "today", "world", "evening", "broadcast", "summary", "weather", "headlines"],
    },
    {
      id: "yt-news-2",
      title: "Weekly Science & Health Discoveries",
      channelTitle: "Morning Digest TV",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-news-2/hqdefault.jpg",
      duration: "PT8M50S",
      embeddable: true,
      topics: ["news"],
      keywords: ["news", "science", "health", "today", "world", "broadcast", "summary"],
    },
    {
      id: "yt-news-3",
      title: "World Headlines & Community Stories",
      channelTitle: "Daily Chronicle News",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-news-3/hqdefault.jpg",
      duration: "PT10M25S",
      embeddable: true,
      topics: ["news"],
      keywords: ["news", "world", "headlines", "community", "today", "broadcast", "summary"],
    },
    {
      id: "yt-garden-1",
      title: "Container Tomato Gardening for Beginners",
      channelTitle: "Sunny Patio Garden",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-garden-1/hqdefault.jpg",
      duration: "PT13M10S",
      embeddable: true,
      topics: ["featured"],
      keywords: ["gardening", "garden", "tomato", "plants", "patio", "vegetables", "beginners"],
    },
    {
      id: "yt-blocked-garden",
      title: "Private Gardening Clip (Non-Embeddable)",
      channelTitle: "Locked Media",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-blocked-garden/hqdefault.jpg",
      duration: "PT5M10S",
      embeddable: false,
      topics: [],
      keywords: ["gardening", "tomato", "nonembeddable", "blocked"],
    },
    {
      id: "yt-travel-1",
      title: "Walking Tour of Historic Savannah Squares",
      channelTitle: "Gentle Travels",
      thumbnailUrl: "https://i.ytimg.com/vi/yt-travel-1/hqdefault.jpg",
      duration: "PT26M45S",
      embeddable: true,
      topics: ["featured"],
      keywords: ["travel", "walking", "tour", "savannah", "historic", "documentary", "relaxing"],
    },
  ];
}

function searchRoute(pathname: string): boolean {
  return pathname === "/youtube/v3/search" || pathname === "/search";
}

function videosRoute(pathname: string): boolean {
  return pathname === "/youtube/v3/videos" || pathname === "/videos";
}

function scoreVideo(video: EmulatedYoutubeVideo, tokens: readonly string[]): number {
  const haystack = `${video.title} ${video.channelTitle} ${video.topics.join(" ")} ${video.keywords.join(" ")}`.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (haystack.includes(token)) score += 1;
  }
  return score;
}

export async function createYoutubeEmulator(
  options: YoutubeEmulatorOptions = {},
): Promise<RunningEmulator<YoutubeEmulatorState>> {
  const requireApiKey = options.requireApiKey ?? true;

  return createEmulatorServer<YoutubeEmulatorState>({
    options,
    createInitial: () => ({
      videos: createSeedYoutubeVideos(),
      searches: [],
      detailLookups: [],
      mode: "normal",
    }),
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();

      if (req.method === "POST" && req.pathname === "/__control/mode") {
        const body = asRecord(req.body);
        const mode = asString(body?.mode);
        if (mode === "normal" || mode === "quota_exceeded" || mode === "upstream_error") {
          state.mode = mode;
          sendJson(res, 200, { ok: true, mode: state.mode });
          return;
        }
        sendJson(res, 400, { error: "invalid_mode" });
        return;
      }

      if (req.method === "GET" && searchRoute(req.pathname)) {
        const apiKey = (req.query.key ?? "").trim();
        if (requireApiKey && apiKey === "") {
          sendJson(res, 403, {
            error: {
              code: 403,
              message: "The request is missing a valid API key.",
              errors: [{ domain: "global", reason: "keyInvalid", message: "Bad Request" }],
            },
          });
          return;
        }
        const q = (req.query.q ?? "").trim();
        state.searches.push(q);
        const lower = q.toLowerCase();
        if (state.mode === "quota_exceeded" || lower.includes("__quota__")) {
          sendJson(res, 403, {
            error: {
              code: 403,
              message: "The request cannot be completed because you have exceeded your quota.",
              errors: [{ domain: "youtube.quota", reason: "quotaExceeded" }],
            },
          });
          return;
        }
        if (state.mode === "upstream_error" || lower.includes("__error__")) {
          sendJson(res, 500, {
            error: {
              code: 500,
              message: "Backend Error",
              errors: [{ domain: "global", reason: "backendError" }],
            },
          });
          return;
        }
        if (lower.includes("__empty__") || lower.includes("zzznomatch")) {
          sendJson(res, 200, { kind: "youtube#searchListResponse", items: [] });
          return;
        }
        const maxResultsRaw = Number(req.query.maxResults ?? "12");
        const maxResults = Number.isFinite(maxResultsRaw) ? Math.min(50, Math.max(1, Math.trunc(maxResultsRaw))) : 12;
        const tokens = lower.split(/[^a-z0-9-]+/).filter((token) => token.length > 1);
        const scored = tokens.length === 0
          ? state.videos.filter((v) => v.topics.includes("featured")).map((video) => ({ video, score: 1 }))
          : state.videos
              .map((video) => ({ video, score: scoreVideo(video, tokens) }))
              .filter((entry) => entry.score > 0)
              .sort((a, b) => b.score - a.score);
        const selected = scored.slice(0, maxResults).map(({ video }) => ({
          kind: "youtube#searchResult",
          id: { kind: "youtube#video", videoId: video.id },
          snippet: {
            title: video.rawTitle ?? video.title,
            channelTitle: video.channelTitle,
            thumbnails: {
              high: { url: video.thumbnailUrl, width: 480, height: 360 },
              medium: { url: video.thumbnailUrl, width: 320, height: 180 },
              default: { url: video.thumbnailUrl, width: 120, height: 90 },
            },
          },
        }));
        sendJson(res, 200, { kind: "youtube#searchListResponse", items: selected });
        return;
      }

      if (req.method === "GET" && videosRoute(req.pathname)) {
        const apiKey = (req.query.key ?? "").trim();
        if (requireApiKey && apiKey === "") {
          sendJson(res, 403, {
            error: {
              code: 403,
              message: "The request is missing a valid API key.",
              errors: [{ domain: "global", reason: "keyInvalid" }],
            },
          });
          return;
        }
        if (state.mode === "quota_exceeded") {
          sendJson(res, 403, {
            error: {
              code: 403,
              message: "The request cannot be completed because you have exceeded your quota.",
              errors: [{ domain: "youtube.quota", reason: "quotaExceeded" }],
            },
          });
          return;
        }
        if (state.mode === "upstream_error") {
          sendJson(res, 500, {
            error: {
              code: 500,
              message: "Backend Error",
              errors: [{ domain: "global", reason: "backendError" }],
            },
          });
          return;
        }
        const ids = (req.query.id ?? "")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
        state.detailLookups.push(ids);
        const byId = new Map(state.videos.map((video) => [video.id, video]));
        const items = ids
          .map((id) => byId.get(id))
          .filter((video): video is EmulatedYoutubeVideo => video !== undefined)
          .map((video) => ({
            kind: "youtube#video",
            id: video.id,
            contentDetails: { duration: video.duration },
            status: { embeddable: video.embeddable },
          }));
        sendJson(res, 200, { kind: "youtube#videoListResponse", items });
        return;
      }

      sendJson(res, 404, { error: `Unhandled YouTube route: ${req.method} ${req.pathname}` });
    },
  });
}
