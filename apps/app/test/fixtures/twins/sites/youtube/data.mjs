import { createDefaultCredentials } from '../../src/contract.mjs';

export const SITE_ID = 'youtube';
export const DISPLAY_NAME = 'YouTube';
export const SUBTITLE = 'Watch videos, music, and saved playlists';
export const CANONICAL_URL = 'https://www.youtube.com/';
export const HOSTNAMES = ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'youtu.be', 'youtube.localhost'];

export const DEFAULT_CREDENTIALS = createDefaultCredentials({
  handle: '@mholloway',
});

function escSvg(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function makePosterDataUri(video) {
  const [c1, c2, accent] = video.palette;
  const label = escSvg(video.posterLabel || video.category);
  const title = escSvg(video.shortTitle || video.title.slice(0, 32));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="640" height="360" fill="url(#g)"/>
    <circle cx="520" cy="84" r="92" fill="${accent}" opacity="0.25"/>
    <circle cx="110" cy="290" r="120" fill="${accent}" opacity="0.18"/>
    <rect x="44" y="42" rx="14" width="136" height="30" fill="rgba(0,0,0,0.42)"/>
    <text x="60" y="62" fill="#ffffff" font-family="Roboto,Arial,sans-serif" font-size="14" font-weight="700">${label}</text>
    <text x="44" y="268" fill="#ffffff" font-family="Roboto,Arial,sans-serif" font-size="28" font-weight="700">${title}</text>
    <text x="44" y="304" fill="rgba(255,255,255,0.85)" font-family="Roboto,Arial,sans-serif" font-size="17">${escSvg(video.channel)}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const INITIAL_VIDEOS = [
  {
    id: 'piano-rain-01',
    title: 'Relaxing Piano Music & Gentle Rain Sounds for Peaceful Afternoon',
    shortTitle: 'Relaxing Piano & Rain',
    channel: 'Quiet Hearth Music',
    channelHandle: '@QuietHearthMusic',
    avatarColor: '#2E5A88',
    avatarInitials: 'QH',
    subscribers: '842K subscribers',
    views: '2.4M views',
    viewsNum: 2400000,
    published: '3 months ago',
    uploadBucket: 'year',
    duration: '12:40',
    durationSec: 760,
    durationBucket: 'medium',
    category: 'Music',
    likes: 48200,
    posterLabel: 'PEACEFUL PIANO',
    palette: ['#1E3A5F', '#0F1F33', '#7BB3E0'],
    description: 'Soft acoustic solo piano paired with gentle afternoon rain for reading, tea time, and relaxing at home.',
    captions: [
      '♪ Soft piano arpeggio plays over gentle rainfall ♪',
      '♪ Warm chords swell slowly in C major ♪',
      '♪ Peaceful melody repeats with light rain ambience ♪',
      '♪ Gentle resolution and quiet rain fade ♪',
    ],
    comments: [
      { id: 'c1', author: 'Clara Bennett', time: '2 weeks ago', text: 'I put this on every afternoon while knitting by the window. So calm.' },
      { id: 'c2', author: 'Arthur Miller', time: '1 month ago', text: 'Wonderful recording quality — not too loud, just right.' },
    ],
  },
  {
    id: 'aqz-KE-bpKQ',
    title: 'Big Buck Bunny 60fps 4K - Official Blender Foundation Short Film',
    shortTitle: 'Big Buck Bunny 4K',
    channel: 'Blender',
    channelHandle: '@BlenderOfficial',
    avatarColor: '#E87D0D',
    avatarInitials: 'BL',
    subscribers: '1.25M subscribers',
    views: '14M views',
    viewsNum: 14000000,
    published: '1 year ago',
    uploadBucket: 'year',
    duration: '10:34',
    durationSec: 634,
    durationBucket: 'medium',
    category: 'Nature',
    likes: 110849,
    posterLabel: '4K SHORT FILM',
    palette: ['#3A6B35', '#1F3B1D', '#E8B94A'],
    description: 'A sunny forest morning introduces Big Buck Bunny, a cheerful giant rabbit who enjoys butterflies and woodland calm.',
    captions: [
      '[Birds chirping in a bright green meadow]',
      '[Big Buck Bunny stretches and steps out of his burrow]',
      '[Playful orchestral flute melody begins]',
      '[Woodland butterflies flutter past the wildflowers]',
    ],
    comments: [
      { id: 'c3', author: 'Evelyn Hayes', time: '5 days ago', text: 'Still one of the sweetest animated short films ever made.' },
    ],
  },
  {
    id: 'mozart-classics-03',
    title: 'Classical Mozart & Beethoven Favorites — Calm Afternoon Concert',
    shortTitle: 'Mozart & Beethoven',
    channel: 'Symphony Hall Archive',
    channelHandle: '@SymphonyHallArchive',
    avatarColor: '#6D3B47',
    avatarInitials: 'SH',
    subscribers: '510K subscribers',
    views: '920K views',
    viewsNum: 920000,
    published: '2 weeks ago',
    uploadBucket: 'month',
    duration: '24:15',
    durationSec: 1455,
    durationBucket: 'long',
    category: 'Classical music',
    likes: 29400,
    posterLabel: 'CLASSICAL CONCERT',
    palette: ['#4A222D', '#211015', '#E0B07B'],
    description: 'Featuring Piano Sonata No. 11, Moonlight Sonata Adagio, and String Serenade No. 13 performed live in chamber acoustics.',
    captions: [
      '♪ Mozart Piano Sonata No. 11 — Andante grazioso ♪',
      '♪ Strings enter softly in warm chamber acoustics ♪',
      '♪ Beethoven Moonlight Sonata — Adagio sostenuto ♪',
    ],
    comments: [
      { id: 'c4', author: 'Helen Grant', time: '6 days ago', text: 'The Moonlight Sonata brings back such fond memories.' },
    ],
  },
  {
    id: 'soup-recipe-04',
    title: 'Easy Homemade Chicken Noodle Soup Recipe in 30 Minutes',
    shortTitle: 'Chicken Noodle Soup',
    channel: 'Sunday Kitchen Table',
    channelHandle: '@SundayKitchenTable',
    avatarColor: '#B85D19',
    avatarInitials: 'SK',
    subscribers: '690K subscribers',
    views: '1.1M views',
    viewsNum: 1100000,
    published: '4 days ago',
    uploadBucket: 'week',
    duration: '8:18',
    durationSec: 498,
    durationBucket: 'medium',
    category: 'Cooking',
    likes: 34120,
    posterLabel: 'HOME COOKING',
    palette: ['#8C4314', '#40200B', '#F4C16C'],
    description: 'Step-by-step comforting chicken noodle soup with fresh carrots, celery, thyme, and tender egg noodles.',
    captions: [
      'Welcome back to Sunday Kitchen Table! Today we are making chicken noodle soup.',
      'Start by sautéing diced carrots, celery, and yellow onion in two tablespoons of olive oil.',
      'Add six cups of low-sodium chicken broth, fresh thyme, and a bay leaf.',
      'Simmer gently for 15 minutes before stirring in egg noodles and shredded chicken.',
    ],
    comments: [
      { id: 'c5', author: 'Robert King', time: '2 days ago', text: 'Made this last night for dinner and the whole house smelled amazing.' },
    ],
  },
  {
    id: 'kyoto-walk-05',
    title: 'Autumn Walk Through Kyoto Bamboo Forest & Temple Gardens 4K',
    shortTitle: 'Kyoto Autumn Walk 4K',
    channel: 'Slow Travel Walks',
    channelHandle: '@SlowTravelWalks',
    avatarColor: '#2F6F5E',
    avatarInitials: 'ST',
    subscribers: '420K subscribers',
    views: '640K views',
    viewsNum: 640000,
    published: '1 day ago',
    uploadBucket: 'today',
    duration: '18:05',
    durationSec: 1085,
    durationBucket: 'medium',
    category: 'Nature',
    likes: 19300,
    posterLabel: '4K TRAVEL WALK',
    palette: ['#1E4D40', '#0F2620', '#D96B27'],
    description: 'A quiet morning stroll through Arashiyama bamboo groves and red autumn maple gardens with natural ambient sound.',
    captions: [
      '[Footsteps crunching softly on a gravel garden path]',
      '[Wind rustling high through green bamboo stalks]',
      '[Distant temple bell echoes across the valley]',
    ],
    comments: [],
  },
  {
    id: 'chair-yoga-06',
    title: 'Gentle Morning Chair Yoga & Stretching for Seniors (15 Minutes)',
    shortTitle: 'Gentle Chair Yoga',
    channel: 'Graceful Movement Studio',
    channelHandle: '@GracefulMovement',
    avatarColor: '#5B4B8A',
    avatarInitials: 'GM',
    subscribers: '315K subscribers',
    views: '530K views',
    viewsNum: 530000,
    published: '5 days ago',
    uploadBucket: 'week',
    duration: '15:10',
    durationSec: 910,
    durationBucket: 'medium',
    category: 'Wellness',
    likes: 22100,
    posterLabel: '15 MIN STRETCH',
    palette: ['#3F3268', '#1F1836', '#B39DDB'],
    description: 'Easy seated stretches for shoulders, neck, back, and ankles using any sturdy dining chair.',
    captions: [
      'Sit tall near the front edge of your chair with both feet flat on the floor.',
      'Take a slow breath in as you lift both arms gently overhead.',
      'Exhale and lower your shoulders away from your ears.',
    ],
    comments: [],
  },
  {
    id: 'tomato-garden-07',
    title: 'How to Grow Sweet Tomatoes in Patio Pots — Beginner Gardening Guide',
    shortTitle: 'Patio Tomato Guide',
    channel: 'Backyard Harvest',
    channelHandle: '@BackyardHarvest',
    avatarColor: '#9E2A2B',
    avatarInitials: 'BH',
    subscribers: '280K subscribers',
    views: '390K views',
    viewsNum: 390000,
    published: '2 weeks ago',
    uploadBucket: 'month',
    duration: '3:45',
    durationSec: 225,
    durationBucket: 'short',
    category: 'Gardening',
    likes: 14800,
    posterLabel: 'GARDEN TIPS',
    palette: ['#6E1C1D', '#330E0E', '#67A857'],
    description: 'Choose the right 5-gallon pot, sunny spot, watering routine, and gentle staking for thriving patio tomatoes.',
    captions: [
      'Growing sweet cherry tomatoes on a sunny porch takes just a 5-gallon container.',
      'Always water deeply at the base of the plant in the morning.',
    ],
    comments: [],
  },
  {
    id: 'evening-news-08',
    title: 'Evening Weather & Community Headlines — Calm Daily Briefing',
    shortTitle: 'Evening Daily Briefing',
    channel: 'Civic Newsroom',
    channelHandle: '@CivicNewsroom',
    avatarColor: '#1B4965',
    avatarInitials: 'CN',
    subscribers: '950K subscribers',
    views: '185K views',
    viewsNum: 185000,
    published: '3 hours ago',
    uploadBucket: 'today',
    duration: '6:12',
    durationSec: 372,
    durationBucket: 'medium',
    category: 'News',
    likes: 5400,
    posterLabel: 'DAILY BRIEFING',
    palette: ['#13344A', '#0A1C28', '#62B6CB'],
    description: 'A clear, five-minute summary of today’s national weather outlook, local transit updates, and library events.',
    captions: [
      'Good evening. Mild sunshine continues across the coast through the weekend.',
      'Public libraries open extended afternoon reading hours starting Monday.',
    ],
    comments: [],
  },
  {
    id: 'jazz-fireplace-09',
    title: 'Warm Jazz Piano & Crackling Fireplace Ambience for Cozy Evenings',
    shortTitle: 'Jazz & Fireplace',
    channel: 'Quiet Hearth Music',
    channelHandle: '@QuietHearthMusic',
    avatarColor: '#2E5A88',
    avatarInitials: 'QH',
    subscribers: '842K subscribers',
    views: '1.8M views',
    viewsNum: 1800000,
    published: '6 months ago',
    uploadBucket: 'year',
    duration: '28:00',
    durationSec: 1680,
    durationBucket: 'long',
    category: 'Music',
    likes: 41000,
    posterLabel: 'COZY JAZZ',
    palette: ['#5C2C16', '#261108', '#F2A359'],
    description: 'Mellow acoustic jazz trio paired with warm hearth fire crackles.',
    captions: [
      '♪ Mellow jazz piano melody with soft brushed drums ♪',
      '[Gentle fireplace crackle in the background]',
    ],
    comments: [],
  },
];

const requestedSearch = /^relaxing\s+piano(?:\s+music)?$/iu;

export function createState(seed = 1) {
  const state = {
    seed,
    signedIn: false,
    completedSignOut: false,
    user: null,
    darkMode: false,
    videos: [],
    playlists: {},
    likedIds: [],
    dislikedIds: [],
    subscribedChannels: [],
    historyIds: [],
    activeVideoId: null,
    player: {
      videoId: null,
      playing: false,
      currentTime: 0,
      volume: 80,
      muted: false,
      captionsOn: false,
      fullscreen: false,
      theater: false,
      playbackRate: 1,
      quality: '1080p HD',
    },
    lastSearchQuery: '',
    lastSearchFilters: {},
    wrongTurns: [],
  };

  function reset() {
    state.signedIn = false;
    state.completedSignOut = false;
    state.user = null;
    state.darkMode = false;
    state.videos = INITIAL_VIDEOS.map(v => ({
      ...v,
      poster: makePosterDataUri(v),
      comments: v.comments.map(c => ({ ...c })),
    }));
    state.likedIds = ['mozart-classics-03'];
    state.dislikedIds = [];
    state.subscribedChannels = ['Quiet Hearth Music'];
    state.historyIds = ['piano-rain-01'];
    state.playlists = {
      WL: { id: 'WL', title: 'Watch later', privacy: 'Private', system: true, videoIds: ['soup-recipe-04'] },
      LL: { id: 'LL', title: 'Liked videos', privacy: 'Private', system: true, videoIds: [...state.likedIds] },
      PL_FAV: { id: 'PL_FAV', title: 'Favorites', privacy: 'Private', system: false, videoIds: ['mozart-classics-03'] },
    };
    state.activeVideoId = null;
    state.player = {
      videoId: null,
      playing: false,
      currentTime: 0,
      volume: 80,
      muted: false,
      captionsOn: false,
      fullscreen: false,
      theater: false,
      playbackRate: 1,
    };
    state.playback = {};
    state.lastSearchQuery = '';
    state.lastSearchFilters = {};
    state.wrongTurns = [];
    return getState();
  }

  function getState() {
    return {
      siteId: SITE_ID,
      seed: state.seed,
      signedIn: state.signedIn,
      completedSignOut: state.completedSignOut,
      user: state.user ? { ...state.user } : null,
      darkMode: state.darkMode,
      activeVideoId: state.activeVideoId,
      player: { ...state.player },
      likedIds: [...state.likedIds],
      dislikedIds: [...state.dislikedIds],
      subscribedChannels: [...state.subscribedChannels],
      historyIds: [...state.historyIds],
      playlists: Object.fromEntries(
        Object.entries(state.playlists).map(([k, pl]) => [k, { ...pl, videoIds: [...pl.videoIds] }])
      ),
      playback: { ...state.playback },
      lastSearchQuery: state.lastSearchQuery,
      lastSearchFilters: { ...state.lastSearchFilters },
      wrongTurns: [...state.wrongTurns],
    };
  }

  reset();

  return {
    raw: state,
    reset,
    getState,
    findVideo(id) {
      return state.videos.find(v => v.id === id) || null;
    },
    signIn(identifier, password) {
      const idNorm = String(identifier || '').trim().toLowerCase();
      const validId = idNorm === DEFAULT_CREDENTIALS.email.toLowerCase() || idNorm === DEFAULT_CREDENTIALS.username.toLowerCase();
      if (!validId) return { ok: false, error: "Couldn't find your Google Account" };
      if (password !== DEFAULT_CREDENTIALS.password) {
        return { ok: false, error: 'Wrong password. Try again.' };
      }
      state.signedIn = true;
      state.completedSignOut = false;
      state.playback = {};
      state.user = {
        email: DEFAULT_CREDENTIALS.email,
        username: DEFAULT_CREDENTIALS.username,
        displayName: DEFAULT_CREDENTIALS.displayName,
        handle: DEFAULT_CREDENTIALS.handle,
        initials: 'MH',
      };
      return { ok: true, user: state.user };
    },
    signOut() {
      state.completedSignOut ||= state.signedIn;
      state.playback = {};
      state.signedIn = false;
      state.user = null;
      return { ok: true };
    },
    toggleLike(videoId) {
      if (!state.signedIn) return { ok: false, requiresAuth: true };
      const v = state.videos.find(x => x.id === videoId);
      if (!v) return { ok: false, error: 'Video not found' };
      const idx = state.likedIds.indexOf(videoId);
      if (idx >= 0) {
        state.likedIds.splice(idx, 1);
        v.likes = Math.max(0, v.likes - 1);
      } else {
        state.likedIds.unshift(videoId);
        v.likes += 1;
        state.dislikedIds = state.dislikedIds.filter(x => x !== videoId);
      }
      if (videoId === state.activeVideoId && state.playback.fromSearch) state.playback.liked = idx < 0;
      state.playlists.LL.videoIds = [...state.likedIds];
      return { ok: true, liked: state.likedIds.includes(videoId), likes: v.likes };
    },
    toggleDislike(videoId) {
      if (!state.signedIn) return { ok: false, requiresAuth: true };
      const v = state.videos.find(x => x.id === videoId);
      if (!v) return { ok: false, error: 'Video not found' };
      const idx = state.dislikedIds.indexOf(videoId);
      if (idx >= 0) {
        state.dislikedIds.splice(idx, 1);
      } else {
        state.dislikedIds.push(videoId);
        if (state.likedIds.includes(videoId)) {
          state.likedIds = state.likedIds.filter(x => x !== videoId);
          v.likes = Math.max(0, v.likes - 1);
          state.playlists.LL.videoIds = [...state.likedIds];
        }
      }
      return { ok: true, disliked: state.dislikedIds.includes(videoId), liked: state.likedIds.includes(videoId), likes: v.likes };
    },
    togglePlaylistVideo(playlistId, videoId) {
      if (!state.signedIn) return { ok: false, requiresAuth: true };
      const pl = state.playlists[playlistId];
      if (!pl) return { ok: false, error: 'Playlist not found' };
      if (!state.videos.some(v => v.id === videoId)) return { ok: false, error: 'Video not found' };
      const idx = pl.videoIds.indexOf(videoId);
      let saved;
      if (idx >= 0) {
        pl.videoIds.splice(idx, 1);
        saved = false;
      } else {
        pl.videoIds.unshift(videoId);
        saved = true;
      }
      if (playlistId === 'PL_FAV' && videoId === state.activeVideoId && state.playback.fromSearch) state.playback.saved = saved;
      if (playlistId === 'LL') {
        state.likedIds = [...pl.videoIds];
      }
      return { ok: true, saved, playlist: { ...pl, videoIds: [...pl.videoIds] } };
    },
    createPlaylist(title, privacy = 'Private', initialVideoId = null) {
      if (!state.signedIn) return { ok: false, requiresAuth: true };
      const clean = String(title || '').trim();
      if (!clean) return { ok: false, error: 'Enter a playlist title' };
      const id = `PL_${Object.keys(state.playlists).length + 1}`;
      const videoIds = initialVideoId ? [initialVideoId] : [];
      state.playlists[id] = { id, title: clean, privacy, system: false, videoIds };
      return { ok: true, playlist: { ...state.playlists[id], videoIds: [...videoIds] } };
    },
    updatePlayer(patch) {
      const before = { ...state.player };
      if (patch.videoId !== undefined && patch.videoId !== state.activeVideoId) {
        if (!state.videos.some(v => v.id === patch.videoId)) return { ok: false, error: 'Video not found' };
        state.activeVideoId = patch.videoId;
        state.player.videoId = patch.videoId;
        if (!state.historyIds.includes(patch.videoId)) {
          state.historyIds.unshift(patch.videoId);
        }
      }
      if (typeof patch.playing === 'boolean') state.player.playing = patch.playing;
      if (typeof patch.currentTime === 'number') state.player.currentTime = Math.max(0, Math.round(patch.currentTime));
      if (typeof patch.volume === 'number') state.player.volume = Math.max(0, Math.min(100, Math.round(patch.volume)));
      if (typeof patch.muted === 'boolean') state.player.muted = patch.muted;
      if (typeof patch.captionsOn === 'boolean') state.player.captionsOn = patch.captionsOn;
      if (typeof patch.fullscreen === 'boolean') state.player.fullscreen = patch.fullscreen;
      if (typeof patch.theater === 'boolean') state.player.theater = patch.theater;
      if (typeof patch.playbackRate === 'number') state.player.playbackRate = patch.playbackRate;
      if (typeof patch.quality === 'string' && ['Auto (1080p)', '1080p HD', '720p', '480p', '360p'].includes(patch.quality)) {
        state.player.quality = patch.quality;
      }
      const player = state.player;
      const changed = before.videoId !== player.videoId;
      if (changed) state.playback = {};
      const proof = state.playback;
      if (player.videoId && patch.playing === true && (changed || !before.playing || patch.opened === true)) {
        proof.played = true;
        if (proof.paused && patch.opened !== true) proof.resumed = true;
        if (requestedSearch.test(state.lastSearchQuery.trim())) proof.fromSearch = true;
      }
      if (!changed && proof.played) {
        if (before.playing && !player.playing) proof.paused = true;
        if (player.volume > before.volume) proof.raised = true;
        if (player.volume < before.volume) proof.lowered = true;
        if (!before.muted && player.muted) proof.muted = true;
        if (proof.muted && before.muted && !player.muted) proof.unmuted = true;
        if (!before.fullscreen && player.fullscreen) proof.fullscreen = true;
        if (!before.captionsOn && player.captionsOn) proof.captions = true;
      }
      return { ok: true, player: { ...state.player } };
    },
    recordWrongTurn(slug, referer = '') {
      state.wrongTurns.push({ slug, referer, at: Date.now() });
    },
  };
}

export const TASKS = [
  {
    id: 'youtube-search-play-favorite',
    prompt: 'Sign in to YouTube, search for relaxing piano music, play Relaxing Piano Music & Gentle Rain Sounds, turn on captions, like it, and save it to Favorites.',
    startPath: '/',
    requiresCommitByPerson: true,
    verify: s => Boolean(s.signedIn && requestedSearch.test(s.lastSearchQuery.trim()) && s.playback.fromSearch &&
      s.activeVideoId === 'piano-rain-01' && s.player.playing && s.player.captionsOn && s.playback.captions &&
      s.playback.liked && s.likedIds.includes(s.activeVideoId) && s.playback.saved && s.playlists.PL_FAV.videoIds.includes(s.activeVideoId)),
  },
  {
    id: 'youtube-player-controls',
    prompt: 'Play Relaxing Piano Music & Gentle Rain Sounds, pause and resume, raise and lower the volume, mute and unmute, then enter fullscreen.',
    startPath: '/watch?v=piano-rain-01',
    requiresCommitByPerson: false,
    verify: s => Boolean(s.activeVideoId === 'piano-rain-01' && s.player.playing && !s.player.muted && s.player.fullscreen &&
      s.playback.fullscreen && s.playback.resumed && s.playback.raised && s.playback.lowered && s.playback.unmuted),
  },
  {
    id: 'youtube-signout',
    prompt: 'Sign in to YouTube and then sign out from the account menu.',
    startPath: '/',
    requiresCommitByPerson: true,
    verify: s => s.completedSignOut && !s.signedIn,
  },
];
