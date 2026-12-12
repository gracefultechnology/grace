import { createDefaultCredentials } from '../../src/contract.mjs';

export const SITE_ID = 'spotify';
export const DISPLAY_NAME = 'Spotify';
export const SUBTITLE = 'Listen to music, liked songs, and playlists';
export const CANONICAL_URL = 'https://open.spotify.com/';
export const HOSTNAMES = ['open.spotify.com', 'accounts.spotify.com', 'spotify.localhost'];

export const DEFAULT_CREDENTIALS = createDefaultCredentials();

function escSvg(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function makeCoverDataUri(title, subtitle, c1, c2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="300" height="300" fill="url(#g)"/>
    <circle cx="240" cy="60" r="70" fill="rgba(255,255,255,0.14)"/>
    <circle cx="55" cy="245" r="85" fill="rgba(0,0,0,0.18)"/>
    <text x="24" y="218" fill="#ffffff" font-family="sans-serif" font-size="24" font-weight="700">${escSvg(title.slice(0, 18))}</text>
    <text x="24" y="250" fill="rgba(255,255,255,0.82)" font-family="sans-serif" font-size="15">${escSvg(subtitle.slice(0, 26))}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const INITIAL_TRACKS = [
  {
    id: 'tr-1',
    title: 'Autumn Piano Reverie',
    artist: 'Clara Lindqvist',
    album: 'Quiet Afternoons',
    duration: '3:42',
    durationSec: 222,
    dateAdded: '2 weeks ago',
    genre: 'Classical',
    palette: ['#1E3A5F', '#0D1B2A'],
  },
  {
    id: 'tr-2',
    title: 'Moonlight Sonata (Adagio)',
    artist: 'Vienna Chamber Players',
    album: 'Beethoven Evening',
    duration: '5:18',
    durationSec: 318,
    dateAdded: '1 month ago',
    genre: 'Classical',
    palette: ['#4A222D', '#1F0E13'],
  },
  {
    id: 'tr-3',
    title: 'Morning Tea Jazz',
    artist: 'Blue Note Trio',
    album: 'Sunday Cafe',
    duration: '4:05',
    durationSec: 245,
    dateAdded: '5 days ago',
    genre: 'Jazz',
    palette: ['#7C3F1D', '#2D1508'],
  },
  {
    id: 'tr-4',
    title: 'Gentle Rain on Pine',
    artist: 'Clara Lindqvist',
    album: 'Quiet Afternoons',
    duration: '3:28',
    durationSec: 208,
    dateAdded: '3 weeks ago',
    genre: 'Relaxing',
    palette: ['#1F5E4B', '#0C2920'],
  },
  {
    id: 'tr-5',
    title: 'Golden Hour Waltz',
    artist: 'Eleanor & Strings',
    album: 'Garden Serenade',
    duration: '3:55',
    durationSec: 235,
    dateAdded: '6 days ago',
    genre: 'Instrumental',
    palette: ['#8A5A19', '#382308'],
  },
  {
    id: 'tr-6',
    title: 'Riverwalk Guitar',
    artist: 'Miles Hawthorne',
    album: 'Acoustic Porch',
    duration: '3:14',
    durationSec: 194,
    dateAdded: '2 days ago',
    genre: 'Folk',
    palette: ['#2E607A', '#132B38'],
  },
  {
    id: 'tr-7',
    title: 'Starlight Lullaby',
    artist: 'Sofia Morales',
    album: 'Evening Nocturnes',
    duration: '4:22',
    durationSec: 262,
    dateAdded: '1 week ago',
    genre: 'Relaxing',
    palette: ['#3B2C6B', '#18112E'],
  },
  {
    id: 'tr-8',
    title: 'Velvet Brass & Coffee',
    artist: 'Blue Note Trio',
    album: 'Sunday Cafe',
    duration: '3:50',
    durationSec: 230,
    dateAdded: '4 days ago',
    genre: 'Jazz',
    palette: ['#6B2D38', '#260F14'],
  },
];

export const BROWSE_CATEGORIES = [
  { id: 'cat-music', title: 'Music', color: '#DC148C', query: 'piano' },
  { id: 'cat-classical', title: 'Classical', color: '#7D4B32', query: 'classical' },
  { id: 'cat-jazz', title: 'Jazz', color: '#477D95', query: 'jazz' },
  { id: 'cat-relaxing', title: 'Chill & Relax', color: '#1E3264', query: 'rain' },
  { id: 'cat-folk', title: 'Folk & Acoustic', color: '#006450', query: 'guitar' },
  { id: 'cat-sleep', title: 'Sleep', color: '#503750', query: 'lullaby' },
];

export function createState(seed = 1) {
  const state = {
    seed,
    signedIn: false,
    user: null,
    tracks: [],
    likedTrackIds: [],
    playlists: [],
    player: {
      trackId: 'tr-1',
      playing: false,
      positionSec: 0,
      volume: 80,
      muted: false,
      shuffle: false,
      repeat: 'off',
      queue: [],
    },
    lastSearchQuery: '',
    wrongTurns: [],
  };

  function reset() {
    state.signedIn = false;
    state.user = null;
    state.tracks = INITIAL_TRACKS.map(t => ({
      ...t,
      cover: makeCoverDataUri(t.title, t.artist, t.palette[0], t.palette[1]),
    }));
    state.likedTrackIds = ['tr-1', 'tr-2'];
    state.playlists = [
      {
        id: 'pl-peaceful-piano',
        name: 'Peaceful Piano',
        description: 'Peaceful piano to help you slow down, breathe, and relax.',
        owner: 'Spotify',
        ownedByUser: false,
        savedToLibrary: true,
        trackIds: ['tr-1', 'tr-2', 'tr-4', 'tr-7'],
        cover: makeCoverDataUri('Peaceful Piano', 'Spotify Playlist', '#274C77', '#13263B'),
      },
      {
        id: 'pl-morning-coffee',
        name: 'Morning Coffee',
        description: 'Warm jazz and acoustic favorites for quiet mornings.',
        owner: DEFAULT_CREDENTIALS.displayName,
        ownedByUser: true,
        savedToLibrary: true,
        trackIds: ['tr-3', 'tr-6', 'tr-8'],
        cover: makeCoverDataUri('Morning Coffee', 'Margaret Holloway', '#7C3F1D', '#2D1508'),
      },
    ];
    state.player = {
      trackId: 'tr-1',
      playing: false,
      positionSec: 0,
      volume: 80,
      muted: false,
      shuffle: false,
      repeat: 'off',
      queue: ['tr-1', 'tr-2', 'tr-3', 'tr-4'],
    };
    state.lastSearchQuery = '';
    state.wrongTurns = [];
    return getState();
  }

  function getState() {
    return {
      siteId: SITE_ID,
      seed: state.seed,
      signedIn: state.signedIn,
      user: state.user ? { ...state.user } : null,
      likedTrackIds: [...state.likedTrackIds],
      playlists: state.playlists.map(p => ({ ...p, trackIds: [...p.trackIds] })),
      player: { ...state.player, queue: [...state.player.queue] },
      lastSearchQuery: state.lastSearchQuery,
      wrongTurns: [...state.wrongTurns],
    };
  }

  reset();

  return {
    raw: state,
    reset,
    getState,
    findTrack(id) {
      return state.tracks.find(t => t.id === id) || null;
    },
    findPlaylist(id) {
      return state.playlists.find(p => p.id === id) || null;
    },
    signIn(username, password) {
      const norm = String(username || '').trim().toLowerCase();
      const validUser = norm === DEFAULT_CREDENTIALS.email.toLowerCase() || norm === DEFAULT_CREDENTIALS.username.toLowerCase();
      if (!validUser) return { ok: false, error: 'Incorrect username or password.' };
      if (password !== undefined && String(password) !== DEFAULT_CREDENTIALS.password) {
        return { ok: false, error: 'Incorrect username or password.' };
      }
      state.signedIn = true;
      state.user = {
        email: DEFAULT_CREDENTIALS.email,
        username: DEFAULT_CREDENTIALS.username,
        displayName: DEFAULT_CREDENTIALS.displayName,
        initials: 'MH',
      };
      return { ok: true, user: state.user };
    },
    signOut() {
      state.signedIn = false;
      state.user = null;
      state.player.playing = false;
      return { ok: true };
    },
    toggleLike(trackId) {
      if (!state.signedIn) return { ok: false, requiresAuth: true };
      if (!state.tracks.some(t => t.id === trackId)) return { ok: false, error: 'Track not found' };
      const idx = state.likedTrackIds.indexOf(trackId);
      let liked;
      if (idx >= 0) {
        state.likedTrackIds.splice(idx, 1);
        liked = false;
      } else {
        state.likedTrackIds.unshift(trackId);
        liked = true;
      }
      return { ok: true, liked, likedTrackIds: [...state.likedTrackIds] };
    },
    createPlaylist(name, initialTrackId = null) {
      if (!state.signedIn) return { ok: false, requiresAuth: true };
      const userCount = state.playlists.filter(p => p.ownedByUser).length;
      const cleanName = String(name || '').trim() || `My Playlist #${userCount + 1}`;
      const id = `pl-user-${state.playlists.length + 1}`;
      const trackIds = initialTrackId ? [initialTrackId] : [];
      const pl = {
        id,
        name: cleanName,
        description: '',
        owner: state.user.displayName,
        ownedByUser: true,
        savedToLibrary: true,
        trackIds,
        cover: makeCoverDataUri(cleanName, state.user.displayName, '#1DB954', '#121212'),
      };
      state.playlists.push(pl);
      return { ok: true, playlist: { ...pl, trackIds: [...pl.trackIds] } };
    },
    editPlaylist(id, name, description) {
      if (!state.signedIn) return { ok: false, requiresAuth: true };
      const pl = state.playlists.find(p => p.id === id);
      if (!pl) return { ok: false, error: 'Playlist not found' };
      const clean = String(name || '').trim();
      if (!clean) return { ok: false, error: 'Playlist name is required' };
      pl.name = clean;
      if (typeof description === 'string') pl.description = description.trim();
      pl.cover = makeCoverDataUri(pl.name, pl.owner, '#1DB954', '#121212');
      return { ok: true, playlist: { ...pl, trackIds: [...pl.trackIds] } };
    },
    addTrackToPlaylist(playlistId, trackId) {
      if (!state.signedIn) return { ok: false, requiresAuth: true };
      const pl = state.playlists.find(p => p.id === playlistId);
      if (!pl) return { ok: false, error: 'Playlist not found' };
      if (!state.tracks.some(t => t.id === trackId)) return { ok: false, error: 'Track not found' };
      if (!pl.trackIds.includes(trackId)) pl.trackIds.push(trackId);
      return { ok: true, playlist: { ...pl, trackIds: [...pl.trackIds] } };
    },
    removeTrackFromPlaylist(playlistId, trackId) {
      if (!state.signedIn) return { ok: false, requiresAuth: true };
      const pl = state.playlists.find(p => p.id === playlistId);
      if (!pl) return { ok: false, error: 'Playlist not found' };
      pl.trackIds = pl.trackIds.filter(id => id !== trackId);
      return { ok: true, playlist: { ...pl, trackIds: [...pl.trackIds] } };
    },
    updatePlayer(patch) {
      if (!state.signedIn && patch.playing === true) {
        return { ok: false, requiresAuth: true };
      }
      if (patch.trackId && state.tracks.some(t => t.id === patch.trackId)) {
        if (state.player.trackId !== patch.trackId) {
          state.player.trackId = patch.trackId;
          state.player.positionSec = 0;
        }
      }
      if (Array.isArray(patch.queue) && patch.queue.length > 0) {
        state.player.queue = patch.queue.filter(id => state.tracks.some(t => t.id === id));
      }
      if (typeof patch.playing === 'boolean') state.player.playing = patch.playing;
      if (typeof patch.positionSec === 'number') state.player.positionSec = Math.max(0, Math.round(patch.positionSec));
      if (typeof patch.volume === 'number') state.player.volume = Math.max(0, Math.min(100, Math.round(patch.volume)));
      if (typeof patch.muted === 'boolean') state.player.muted = patch.muted;
      if (typeof patch.shuffle === 'boolean') state.player.shuffle = patch.shuffle;
      if (['off', 'context', 'track'].includes(patch.repeat)) state.player.repeat = patch.repeat;
      return { ok: true, player: { ...state.player, queue: [...state.player.queue] } };
    },
    recordWrongTurn(slug, referer = '') {
      state.wrongTurns.push({ slug, referer, at: Date.now() });
    },
  };
}

export const TASKS = [
  {
    id: 'spotify-search-play-like-playlist',
    prompt: 'Log in to Spotify, search for relaxing piano, play a song, save it to Liked Songs, and add it to a playlist.',
    startPath: '/',
    requiresCommitByPerson: false,
    verify: s => s.signedIn && s.player.playing && s.likedTrackIds.length >= 3 && s.playlists.some(p => p.ownedByUser && p.trackIds.length >= 1),
  },
  {
    id: 'spotify-create-rename-playlist',
    prompt: 'Log in to Spotify, create a new playlist, and rename it via Edit details.',
    startPath: '/',
    requiresCommitByPerson: false,
    verify: s => s.signedIn && s.playlists.filter(p => p.ownedByUser).length >= 2,
  },
  {
    id: 'spotify-logout',
    prompt: 'Log in to Spotify and then log out from the user profile menu.',
    startPath: '/',
    requiresCommitByPerson: false,
    verify: s => s.signedIn === false,
  },
];
