import { createDefaultCredentials } from '../../src/contract.mjs';

export const SITE_ID = 'instagram';
export const DISPLAY_NAME = 'Instagram';
export const SUBTITLE = 'Photos and moments from family & favorites';
export const CANONICAL_URL = 'https://www.instagram.com/';
export const HOSTNAMES = ['www.instagram.com', 'instagram.com', 'instagram.localhost'];

export const DEFAULT_CREDENTIALS = createDefaultCredentials();

function makeSquareArt(title, subtitle, c1, c2, decor) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">
    <defs>
      <linearGradient id="ig" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="600" height="600" fill="url(#ig)"/>
    ${decor}
    <rect x="32" y="486" width="536" height="82" rx="14" fill="rgba(0,0,0,0.48)"/>
    <text x="54" y="522" fill="#FFFFFF" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-size="22" font-weight="700">${title}</text>
    <text x="54" y="548" fill="rgba(255,255,255,0.9)" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-size="15">${subtitle}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makeAvatar(initials, c1, c2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 88" width="88" height="88">
    <defs>
      <linearGradient id="av" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="88" height="88" rx="44" fill="url(#av)"/>
    <text x="44" y="54" text-anchor="middle" fill="#FFFFFF" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="30" font-weight="700">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function initialData() {
  const profiles = [
    {
      handle: 'mholloway',
      fullName: DEFAULT_CREDENTIALS.displayName,
      bio: 'Grandma, rose gardener, and weekend baker in Portland.',
      verified: false,
      followers: 42,
      following: 19,
      isFollowed: false,
      isSelf: true,
      avatar: makeAvatar('MH', '#4A5DF9', '#0095F6'),
    },
    {
      handle: 'sarah.holloway',
      fullName: 'Sarah Holloway',
      bio: 'Mom to Leo & Maya · Backyard veggies & Oregon coast weekends.',
      verified: false,
      followers: 318,
      following: 210,
      isFollowed: true,
      isSelf: false,
      avatar: makeAvatar('SH', '#F58529', '#DD2A7B'),
    },
    {
      handle: 'nasa',
      fullName: 'NASA',
      bio: "Explore the universe and discover our home planet. There's space for everybody.",
      verified: true,
      followers: 97400000,
      following: 78,
      isFollowed: false,
      reel: 'Orbit over Earth',
      isSelf: false,
      avatar: makeAvatar('NA', '#0B3D91', '#1D85FC'),
    },
    {
      handle: 'portland.gardens',
      fullName: 'Portland Rose & Botanical Gardens',
      bio: 'Seasonal blooms, walking paths, and weekend garden workshops.',
      verified: true,
      followers: 64200,
      following: 145,
      isFollowed: false,
      isSelf: false,
      avatar: makeAvatar('PG', '#2E7D32', '#66BB6A'),
    },
    {
      handle: 'david.holloway',
      fullName: 'David Holloway',
      bio: 'Seattle coffee, ferry rides, and family dinners.',
      verified: false,
      followers: 192,
      following: 164,
      isFollowed: true,
      isSelf: false,
      avatar: makeAvatar('DH', '#515BD4', '#8134AF'),
    },
  ];

  const byHandle = Object.fromEntries(profiles.map((p) => [p.handle, p]));

  const posts = [
    {
      id: 'ig-sarah-pie',
      shortcode: 'DgqPie2026A',
      authorHandle: 'sarah.holloway',
      authorName: byHandle['sarah.holloway'].fullName,
      authorAvatar: byHandle['sarah.holloway'].avatar,
      verified: false,
      location: 'Portland, Oregon',
      timeAgo: '2h',
      timeTitle: '2 hours ago',
      caption: 'Maya’s first homemade apple galette from Grandma Margaret’s recipe card! Cinnamon smell filled the whole kitchen.',
      imageAlt: 'Warm golden apple galette resting on a wooden kitchen board',
      imageUrl: makeSquareArt(
        'Homemade Apple Galette',
        'Baked from Grandma Margaret’s recipe card',
        '#B45309',
        '#F59E0B',
        '<circle cx="300" cy="255" r="158" fill="#D97706" stroke="#FEF3C7" stroke-width="14"/><circle cx="300" cy="255" r="120" fill="#FBBF24"/><circle cx="255" cy="225" r="34" fill="#FDE68A" opacity="0.85"/><circle cx="340" cy="270" r="38" fill="#FDE68A" opacity="0.85"/>',
      ),
      likes: 47,
      liked: false,
      saved: false,
      reposted: false,
      reported: false,
      taggedHandles: ['mholloway', 'david.holloway'],
      shares: 3,
      comments: [
        {
          id: 'igc-1',
          handle: 'david.holloway',
          text: 'Save a slice for Sunday!',
          timeAgo: '1h',
        },
      ],
    },
    {
      id: 'ig-nasa-nebula',
      shortcode: 'DgqSvVqn29N',
      authorHandle: 'nasa',
      authorName: byHandle.nasa.fullName,
      authorAvatar: byHandle.nasa.avatar,
      verified: true,
      location: 'Carina Nebula',
      timeAgo: '6h',
      timeTitle: '6 hours ago',
      caption: 'The Nancy Grace Roman Space Telescope’s first deep-field mosaic captures millions of sparkling stars across the Carina Nebula Complex.',
      imageAlt: 'Deep space telescope view of glowing blue and gold stars in the Carina Nebula',
      imageUrl: makeSquareArt(
        'Carina Nebula Deep-Field',
        'Roman Space Telescope · First Light Mosaic',
        '#090D2E',
        '#1D3557',
        '<circle cx="240" cy="230" r="110" fill="rgba(74,93,249,0.42)"/><circle cx="370" cy="290" r="95" fill="rgba(237,73,86,0.34)"/><circle cx="170" cy="140" r="4" fill="#FFF"/><circle cx="310" cy="190" r="6" fill="#FFF9C4"/><circle cx="440" cy="160" r="4" fill="#FFF"/><circle cx="260" cy="340" r="5" fill="#90CAF9"/>',
      ),
      likes: 124800,
      liked: false,
      saved: false,
      reposted: false,
      reported: false,
      taggedHandles: [],
      shares: 5820,
      comments: [
        {
          id: 'igc-2',
          handle: 'portland.gardens',
          text: 'Breathtaking colors!',
          timeAgo: '4h',
        },
      ],
    },
    {
      id: 'ig-gardens-winter',
      shortcode: 'DgqRoseCam26',
      authorHandle: 'portland.gardens',
      authorName: byHandle['portland.gardens'].fullName,
      authorAvatar: byHandle['portland.gardens'].avatar,
      verified: true,
      location: 'Washington Park',
      timeAgo: '1d',
      timeTitle: '1 day ago',
      caption: 'Winter camellias are blooming along the South Terrace path — crisp air, quiet benches, and bright pink blossoms all week.',
      imageAlt: 'Bright pink winter camellia blossoms surrounded by glossy green leaves',
      imageUrl: makeSquareArt(
        'Winter Camellias in Bloom',
        'South Terrace Path · Washington Park',
        '#1B4332',
        '#2D6A4F',
        '<circle cx="230" cy="240" r="78" fill="#ED4956"/><circle cx="230" cy="240" r="40" fill="#FF8FA3"/><circle cx="375" cy="280" r="68" fill="#F43F5E"/><circle cx="375" cy="280" r="32" fill="#FECDD3"/>',
      ),
      likes: 892,
      liked: false,
      saved: false,
      reposted: false,
      reported: false,
      taggedHandles: ['sarah.holloway'],
      shares: 64,
      comments: [],
    },
    {
      id: 'ig-david-stargazing',
      shortcode: 'DavidStars26',
      authorHandle: 'david.holloway',
      authorName: byHandle['david.holloway'].fullName,
      authorAvatar: byHandle['david.holloway'].avatar,
      tagged: ['nasa'],
      verified: false,
      location: 'Cascade Mountains',
      timeAgo: '2d',
      timeTitle: '2 days ago',
      caption: 'One bright meteor before dawn. Worth the early alarm!',
      imageAlt: 'A meteor streaks above the Cascade Mountains',
      imageUrl: makeSquareArt(
        'Watching the sky',
        'Cascade Mountains · 4:45 am',
        '#080f35',
        '#9e738f',
        '<path d="M0 396L112 316 194 372 338 251 600 394V600H0Z" fill="#1c2647"/><path d="M270 308L338 251 409 290 354 278 331 293 327 277Z" fill="#e6efff"/><path d="M142 203L482 54 144 208Z" fill="#fff7d9"/><circle cx="144" cy="205" r="5" fill="#fff"/>',
      ),
      likes: 28,
      liked: false,
      saved: false,
      reposted: false,
      shares: 0,
      comments: [],
    },
  ];

  return { profiles, posts };
}

export function createState(seed = 1) {
  let state;
  let nextCommentId = 100;

  function init() {
    const data = initialData();
    nextCommentId = 100;
    state = {
      seed,
      signedIn: false,
      sessionToken: null,
      currentHandle: DEFAULT_CREDENTIALS.username,
      profiles: data.profiles,
      posts: data.posts,
      recentSearches: ['sarah.holloway', 'nasa', 'portland.gardens'],
      wrongTurns: [],
      auditLog: [],
    };
  }

  init();

  return {
    reset() {
      init();
      return this.getState();
    },

    getState() {
      return structuredClone({
        siteId: SITE_ID,
        seed: state.seed,
        signedIn: state.signedIn,
        currentUser: state.signedIn ? state.profiles.find((p) => p.handle === state.currentHandle) : null,
        profiles: state.profiles,
        posts: state.posts,
        recentSearches: state.recentSearches,
        wrongTurns: state.wrongTurns,
        auditLog: state.auditLog,
      });
    },

    isSessionValid(token) {
      return Boolean(state.signedIn && token && token === state.sessionToken);
    },

    login(usernameOrEmail, password) {
      const id = String(usernameOrEmail || '').trim().toLowerCase();
      const pw = String(password || '');
      const okId =
        id === DEFAULT_CREDENTIALS.username.toLowerCase() ||
        id === DEFAULT_CREDENTIALS.email.toLowerCase();
      if (!okId || pw !== DEFAULT_CREDENTIALS.password) {
        state.auditLog.push({ type: 'login_failed', identifier: id });
        return { ok: false, error: 'Sorry, your password was incorrect. Please double-check your password.' };
      }
      state.signedIn = true;
      state.sessionToken = crypto.randomUUID();
      state.auditLog.push({ type: 'login', identifier: id });
      return {
        ok: true,
        sessionToken: state.sessionToken,
        user: state.profiles.find((p) => p.handle === state.currentHandle),
      };
    },

    logout() {
      state.signedIn = false;
      state.sessionToken = null;
      state.auditLog.push({ type: 'logout' });
      return { ok: true };
    },

    toggleLike(postId) {
      const post = state.posts.find((p) => p.id === postId);
      if (!post) return { ok: false, error: 'Post not found' };
      post.liked = !post.liked;
      post.likes += post.liked ? 1 : -1;
      state.auditLog.push({ type: post.liked ? 'like' : 'unlike', postId });
      return { ok: true, post: structuredClone(post) };
    },

    toggleSave(postId) {
      const post = state.posts.find((p) => p.id === postId);
      if (!post) return { ok: false, error: 'Post not found' };
      post.saved = !post.saved;
      state.auditLog.push({ type: post.saved ? 'save' : 'unsave', postId });
      return { ok: true, post: structuredClone(post) };
    },

    reportPost(postId, reason = 'Inappropriate content') {
      const post = state.posts.find((p) => p.id === postId);
      if (!post) return { ok: false, error: 'Post not found' };
      post.reported = true;
      state.auditLog.push({ type: 'report', postId, reason: String(reason || '').trim() });
      return { ok: true, post: structuredClone(post) };
    },

    hasProfile(handle) {
      return state.profiles.some((p) => p.handle === handle);
    },

    hasPost(postId) {
      return state.posts.some((p) => p.id === postId || p.shortcode === postId);
    },

    addComment(postId, text) {
      const post = state.posts.find((p) => p.id === postId);
      if (!post) return { ok: false, error: 'Post not found' };
      const cleaned = String(text || '').trim();
      if (!cleaned) return { ok: false, error: 'Comment cannot be empty' };
      const comment = {
        id: `igc-${++nextCommentId}`,
        handle: state.currentHandle,
        text: cleaned,
        timeAgo: 'Just now',
      };
      post.comments.push(comment);
      state.auditLog.push({ type: 'comment', postId, commentId: comment.id, text: cleaned });
      return { ok: true, comment, post: structuredClone(post) };
    },

    shareOrRepost(postId, { mode = 'share', recipients = [], message = '' } = {}) {
      const post = state.posts.find((p) => p.id === postId);
      if (!post) return { ok: false, error: 'Post not found' };
      if (!['share', 'repost'].includes(mode) || !Array.isArray(recipients) ||
          (mode === 'share' ? !recipients.length : recipients.length > 0) ||
          new Set(recipients).size !== recipients.length ||
          recipients.some((handle) => !state.profiles.some((p) => !p.isSelf && p.handle === handle))) {
        return { ok: false, error: 'Choose valid recipients for this action' };
      }
      post.shares += 1;
      if (mode === 'repost') {
        post.reposted = true;
      }
      state.auditLog.push({
        type: mode === 'repost' ? 'repost' : 'share',
        postId,
        recipients: [...recipients],
        message: String(message || '').trim(),
      });
      return { ok: true, post: structuredClone(post), mode };
    },

    toggleFollow(handle) {
      const profile = state.profiles.find((p) => p.handle === handle && !p.isSelf);
      if (!profile) return { ok: false, error: 'Profile not found' };
      profile.isFollowed = !profile.isFollowed;
      profile.followers += profile.isFollowed ? 1 : -1;
      state.auditLog.push({ type: profile.isFollowed ? 'follow' : 'unfollow', handle });
      return { ok: true, profile: structuredClone(profile) };
    },

    search(query) {
      const q = String(query || '').trim().toLowerCase();
      const match = (s) => !q || String(s || '').toLowerCase().includes(q);
      const accounts = state.profiles.filter((p) => match(p.handle) || match(p.fullName) || match(p.bio));
      const posts = state.posts.filter((p) => match(p.authorHandle) || match(p.caption) || match(p.location));
      state.auditLog.push({ type: 'search', query: q });
      return { query: String(query || '').trim(), accounts, posts };
    },

    openFromSearch(handle) {
      if (!state.profiles.some((p) => p.handle === handle)) return { ok: false, error: 'Profile not found' };
      if (!state.recentSearches.includes(handle)) {
        state.recentSearches = [handle, ...state.recentSearches].slice(0, 6);
      }
      return { ok: true, recentSearches: [...state.recentSearches] };
    },

    recordWrongTurn(slug, pathname = '') {
      state.wrongTurns.push({ slug, pathname, at: state.wrongTurns.length + 1 });
    },
  };
}

export const TASKS = [
  {
    id: 'instagram-like-and-comment',
    prompt: 'Log in to Instagram, like sarah.holloway’s apple galette post, and post a comment.',
    startPath: '/accounts/login/',
    requiresCommitByPerson: true,
    verify(snapshot) {
      const post = snapshot.posts.find((p) => p.id === 'ig-sarah-pie');
      return Boolean(
        snapshot.signedIn &&
          post &&
          post.liked &&
          post.comments.some((c) => c.handle === DEFAULT_CREDENTIALS.username),
      );
    },
  },
  {
    id: 'instagram-search-and-repost',
    prompt: 'Open Search in the left sidebar, find NASA, and share or repost the Carina Nebula post.',
    startPath: '/',
    requiresCommitByPerson: true,
    verify(snapshot) {
      const post = snapshot.posts.find((p) => p.id === 'ig-nasa-nebula');
      return Boolean(
        snapshot.signedIn &&
          post &&
          (post.reposted || snapshot.auditLog.some((e) => (e.type === 'share' || e.type === 'repost') && e.postId === 'ig-nasa-nebula')) &&
          snapshot.auditLog.some((e) => e.type === 'search' && e.query.includes('nasa')),
      );
    },
  },
  {
    id: 'instagram-logout',
    prompt: 'Open More in the bottom-left sidebar and log out of Instagram.',
    startPath: '/',
    requiresCommitByPerson: true,
    verify(snapshot) {
      return Boolean(!snapshot.signedIn && snapshot.auditLog.some((e) => e.type === 'logout'));
    },
  },
];
