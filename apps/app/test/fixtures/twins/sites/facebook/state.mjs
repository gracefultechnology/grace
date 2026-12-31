import { createDefaultCredentials } from '../../src/contract.mjs';

export const SITE_ID = 'facebook';
export const DISPLAY_NAME = 'Facebook';
export const SUBTITLE = 'Connect with family and community';
export const CANONICAL_URL = 'https://www.facebook.com/';
export const HOSTNAMES = ['www.facebook.com', 'facebook.com', 'facebook.localhost'];

export const DEFAULT_CREDENTIALS = createDefaultCredentials();

function makePhotoSvg(title, subtitle, bg1, bg2, accent, shape) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 380" width="600" height="380">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="600" height="380" fill="url(#g)"/>
    ${shape}
    <rect x="24" y="294" width="552" height="64" rx="12" fill="rgba(8,8,9,0.52)"/>
    <text x="42" y="324" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="20" font-weight="700">${title}</text>
    <text x="42" y="346" fill="rgba(255,255,255,0.88)" font-family="system-ui,-apple-system,sans-serif" font-size="14">${subtitle}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makeAvatarSvg(initials, bg) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80">
    <rect width="80" height="80" rx="40" fill="${bg}"/>
    <text x="40" y="49" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="28" font-weight="700">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function initialData() {
  const people = [
    {
      id: 'person-sarah',
      name: 'Sarah Holloway',
      handle: 'sarah.holloway',
      city: 'Portland', education: 'Linden College', work: 'Alder Press',
      subtitle: 'Daughter · Lives in Portland, OR',
      mutualFriends: 18,
      isFriend: true,
      online: true,
      avatar: makeAvatarSvg('SH', '#0866FF'),
    },
    {
      id: 'person-david',
      name: 'David Holloway',
      handle: 'david.holloway',
      city: 'Seattle', education: 'Winton Institute', work: 'Cedar Design',
      subtitle: 'Son · Lives in Seattle, WA',
      mutualFriends: 14,
      isFriend: true,
      online: true,
      avatar: makeAvatarSvg('DH', '#1877F2'),
    },
    {
      id: 'person-elena',
      name: 'Elena Park',
      handle: 'elena.park',
      city: 'Maple Grove', education: 'Winton Institute', work: 'Moss Studio',
      subtitle: 'Morning Walking Club · 6 mutual friends',
      mutualFriends: 6,
      isFriend: false,
      online: false,
      avatar: makeAvatarSvg('EP', '#2D88FF'),
    },
    {
      id: 'person-arthur',
      name: 'Arthur Brooks',
      handle: 'arthur.brooks',
      city: 'Maple Heights', education: 'Linden College', work: 'Beech Nursery',
      subtitle: 'Garden Club · 9 mutual friends',
      mutualFriends: 9,
      isFriend: true,
      online: true,
      avatar: makeAvatarSvg('AB', '#42B72A'),
    },
    ...[
      { id: 'person-priya', name: 'Priya Nasari', city: 'Maple Grove', education: 'Linden College',
        work: 'NASA Night Sky Club', mutualFriends: 4, avatar: makeAvatarSvg('PN', '#663399') },
      { id: 'person-leo', name: 'Leo Nasato', city: 'Maple Grove', education: 'Linden College',
        work: 'Alder Press', mutualFriends: 2, avatar: makeAvatarSvg('LN', '#226A65') },
      { id: 'person-iris', name: 'Iris Dunn', city: 'Maple Grove', education: 'Winton Institute',
        work: 'NASA Night Sky Club', mutualFriends: 8, avatar: makeAvatarSvg('ID', '#9D5740') },
      { id: 'person-jules', name: 'Jules Hart', city: 'Maple Heights', education: 'Linden College',
        work: 'NASA Launch Fans', mutualFriends: 3, avatar: makeAvatarSvg('JH', '#365E90') },
    ].map((person) => ({
      ...person, handle: person.name.toLowerCase().replace(' ', '.'), isFriend: false, online: false,
      subtitle: `${person.work} · ${person.education} · ${person.city}`,
    })),
  ];

  const pages = [
    {
      id: 'page-nasa',
      name: 'NASA - National Aeronautics and Space Administration',
      shortName: 'NASA',
      location: 'Capital City',
      category: 'Government organization',
      followers: '28M followers',
      verified: true,
      following: false,
      avatar: makeAvatarSvg('NA', '#0B3D91'),
    },
    {
      id: 'page-riverside',
      name: 'Riverside Senior Community Center',
      shortName: 'Riverside Community Center',
      location: 'Maple Grove',
      category: 'Community organization',
      followers: '4.2K followers',
      verified: true,
      following: true,
      avatar: makeAvatarSvg('RC', '#0064D1'),
    },
    {
      id: 'page-botanical',
      name: 'Willamette Botanical Gardens',
      shortName: 'Willamette Botanical',
      location: 'Portland',
      category: 'Botanical garden',
      followers: '31K followers',
      verified: false,
      following: false,
      avatar: makeAvatarSvg('WB', '#1E7E34'),
    },
    ...[
      { id: 'page-night-sky', name: 'NASA Night Sky Club', location: 'Maple Grove',
        category: 'Astronomy club', followers: '2.3K followers', avatar: makeAvatarSvg('NS', '#423C79') },
      { id: 'page-launch-fans', name: 'NASA Launch Fans', location: 'Maple Heights',
        category: 'Fan page', followers: '740 followers', avatar: makeAvatarSvg('LF', '#944736') },
      { id: 'page-history-readers', name: 'NASA History Readers', location: 'Maple Heights',
        category: 'Book club', followers: '190 followers', avatar: makeAvatarSvg('HR', '#42686A') },
      { id: 'page-photo-club', name: 'NASA Photo Club', location: 'Maple Grove',
        category: 'Photography club', followers: '1.2K followers', avatar: makeAvatarSvg('PC', '#605495') },
    ].map((page) => ({ ...page, shortName: page.name, verified: false, following: false })),
  ];

  const posts = [
    {
      id: 'post-sarah-garden',
      authorId: 'person-sarah',
      authorName: 'Sarah Holloway',
      authorAvatar: people[0].avatar,
      verified: false,
      timestamp: '2h',
      timestampFull: '2 hours ago',
      audience: 'Public',
      category: 'friends',
      body: 'Sunday afternoon in the backyard! Leo helped pick the first ripe heirloom tomatoes of the season and insisted we save a basket for Grandma Margaret.',
      imageAlt: 'Sunlit backyard tomato garden with a wicker basket of red heirloom tomatoes',
      imageUrl: makePhotoSvg(
        'Sunday Backyard Tomato Harvest',
        'Picked fresh by Leo for Grandma Margaret',
        '#2E7D32',
        '#66BB6A',
        '#EF5350',
        '<circle cx="165" cy="150" r="68" fill="#E53935"/><circle cx="245" cy="175" r="56" fill="#EF5350"/><circle cx="330" cy="145" r="62" fill="#D32F2F"/><ellipse cx="455" cy="160" rx="76" ry="54" fill="#FFE082" opacity="0.9"/>',
      ),
      likes: 24,
      liked: false,
      saved: false,
      reported: false,
      shares: 2,
      sharedByMe: false,
      comments: [
        {
          id: 'c-101',
          authorName: 'David Holloway',
          authorAvatar: people[1].avatar,
          time: '1h',
          timeFull: '1 hour ago',
          text: 'Save a few for Saturday dinner too! Leo looks so proud.',
          likes: 3,
          liked: false,
        },
      ],
    },
    {
      id: 'post-nasa-meteor',
      authorId: 'page-nasa',
      authorName: 'NASA - National Aeronautics and Space Administration',
      authorAvatar: pages[0].avatar,
      verified: true,
      timestamp: '5h',
      timestampFull: '5 hours ago',
      audience: 'Public',
      category: 'pages',
      body: 'Get ready for a show tonight! Step outside after dusk and look northeast for bright Geminid meteors streaking across clear December skies.',
      imageAlt: 'Deep navy starry night sky with bright meteors streaking over pine trees',
      imageUrl: makePhotoSvg(
        'Geminid Meteor Shower Tonight',
        'Best viewing after 9 PM looking northeast',
        '#0A1931',
        '#1B3A6B',
        '#90CAF9',
        '<line x1="120" y1="60" x2="290" y2="170" stroke="#FFF9C4" stroke-width="5" stroke-linecap="round"/><line x1="360" y1="45" x2="510" y2="145" stroke="#BBDEFB" stroke-width="4" stroke-linecap="round"/><circle cx="95" cy="120" r="3" fill="#FFF"/><circle cx="220" cy="85" r="2.5" fill="#FFF"/><circle cx="470" cy="70" r="3" fill="#FFF"/><circle cx="540" cy="195" r="2.5" fill="#FFF"/>',
      ),
      likes: 11420,
      liked: false,
      saved: false,
      reported: false,
      shares: 1904,
      sharedByMe: false,
      comments: [
        {
          id: 'c-102',
          authorName: 'Arthur Brooks',
          authorAvatar: people[3].avatar,
          time: '3h',
          timeFull: '3 hours ago',
          text: 'Bringing a warm thermos of tea onto the porch at 9 PM!',
          likes: 14,
          liked: false,
        },
      ],
    },
    {
      id: 'post-riverside-concert',
      authorId: 'page-riverside',
      authorName: 'Riverside Senior Community Center',
      authorAvatar: pages[1].avatar,
      verified: true,
      timestamp: '1d',
      timestampFull: '1 day ago',
      audience: 'Public',
      category: 'groups',
      body: 'Join us this Thursday at 2:00 PM in the Magnolia Room for our Winter String Quartet matinee, followed by hot cider and ginger cookies. Free for all neighbors!',
      imageAlt: 'Warm concert hall poster for Winter String Quartet matinee on Thursday at 2 PM',
      imageUrl: makePhotoSvg(
        'Winter String Quartet Matinee',
        'Thursday 2:00 PM · Magnolia Room · Hot Cider & Cookies',
        '#4A148C',
        '#1565C0',
        '#FFD54F',
        '<circle cx="150" cy="140" r="64" fill="rgba(255,213,79,0.28)"/><circle cx="450" cy="130" r="82" fill="rgba(255,255,255,0.12)"/><rect x="210" y="95" width="180" height="120" rx="16" fill="rgba(255,255,255,0.16)" stroke="#FFD54F" stroke-width="2"/>',
      ),
      likes: 68,
      liked: false,
      saved: false,
      reported: false,
      shares: 11,
      sharedByMe: false,
      comments: [],
    },
    {
      id: 'post-elena-walk',
      authorId: 'person-elena',
      authorName: 'Elena Park',
      authorAvatar: people[2].avatar,
      verified: false,
      timestamp: '2d',
      timestampFull: '2 days ago',
      audience: 'Public',
      category: 'watch',
      body: 'Morning Walking Club clip from Cedar Park! Gentle flat 1-mile loop with benches every quarter mile. New walkers always welcome Tuesdays at 9:30 AM.',
      imageAlt: 'Cedar Park tree-lined walking path in crisp morning sunshine',
      imageUrl: makePhotoSvg(
        'Cedar Park Morning Walking Club',
        'Tuesdays 9:30 AM · Flat 1-mile paved path',
        '#00695C',
        '#26A69A',
        '#FFF59D',
        '<path d="M0 260 Q 300 180 600 240 L 600 380 L 0 380 Z" fill="#004D40" opacity="0.45"/><circle cx="495" cy="95" r="44" fill="#FFF176"/>',
      ),
      likes: 41,
      liked: false,
      saved: false,
      reported: false,
      shares: 5,
      sharedByMe: false,
      comments: [],
    },
  ];

  const groups = [
    {
      id: 'grp-garden',
      name: 'Pacific Northwest Backyard Gardeners',
      members: '12.4K members',
      postsPerDay: '15 posts a day',
      joined: true,
    },
    {
      id: 'grp-walking',
      name: 'Cedar Park Morning Walking Club',
      members: '340 members',
      postsPerDay: '3 posts a day',
      joined: true,
    },
    {
      id: 'grp-recipes',
      name: 'Sunday Family Recipes & Baking',
      members: '89K members',
      postsPerDay: '28 posts a day',
      joined: false,
    },
  ];

  const listings = [
    {
      id: 'iron', title: 'Iron bistro table', price: 45, city: 'Maple Grove',
      condition: 'Like new', details: '24 inches across · 29 inches tall · Two chairs included',
      sellerId: 'person-elena', color: '#30453D', top: '#48695D',
    },
    {
      id: 'oak', title: 'Oak bistro table', price: 65, city: 'Maple Heights',
      condition: 'Good', details: '30 inches across · 28 inches tall · Folds flat',
      sellerId: 'person-arthur', color: '#7C452E', top: '#BF804C',
    },
  ].map(({ color, top, ...listing }) => ({
    ...listing,
    photo: makePhotoSvg(listing.title, listing.city, '#FFF1D3', '#C5DACE', color,
      `<ellipse cx="300" cy="261" rx="164" ry="20" fill="#000" opacity=".1"/>
       <path d="${listing.id === 'oak' ? 'M224 124L380 261M376 124L220 261' : 'M300 124V244M219 261L300 233L381 261'}"
        stroke="${color}" stroke-width="16" stroke-linecap="round" fill="none"/>
       <ellipse cx="300" cy="120" rx="159" ry="44" fill="${color}"/>
       <ellipse cx="300" cy="108" rx="159" ry="44" fill="${top}"/>`),
  }));
  return { people, pages, posts, groups, listings };
}

export function createState(seed = 1) {
  let state;
  let nextCommentId = 200;
  let nextPostId = 500;

  function init() {
    const data = initialData();
    nextCommentId = 200;
    nextPostId = 500;
    state = {
      seed,
      signedIn: false,
      sessionToken: null,
      user: {
        name: DEFAULT_CREDENTIALS.displayName,
        email: DEFAULT_CREDENTIALS.email,
        username: DEFAULT_CREDENTIALS.username,
        avatar: makeAvatarSvg('MH', '#0866FF'),
      },
      people: data.people,
      pages: data.pages,
      posts: data.posts,
      groups: data.groups,
      listings: data.listings,
      savedListingIds: [],
      recentSearches: ['Sarah Holloway', 'NASA', 'Riverside'],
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
        user: state.signedIn ? state.user : null,
        posts: state.posts,
        people: state.people,
        pages: state.pages,
        groups: state.groups,
        listings: state.listings,
        savedListingIds: state.savedListingIds,
        recentSearches: state.recentSearches,
        wrongTurns: state.wrongTurns,
        auditLog: state.auditLog,
      });
    },

    isSessionValid(token) {
      return Boolean(state.signedIn && token && token === state.sessionToken);
    },

    login(emailOrUser, password) {
      const id = String(emailOrUser || '').trim().toLowerCase();
      const pw = String(password || '');
      const validId =
        id === DEFAULT_CREDENTIALS.email.toLowerCase() ||
        id === DEFAULT_CREDENTIALS.username.toLowerCase();
      if (!validId || pw !== DEFAULT_CREDENTIALS.password) {
        state.auditLog.push({ type: 'login_failed', identifier: id });
        return { ok: false, error: 'The email or password you entered is incorrect.' };
      }
      state.signedIn = true;
      state.sessionToken = crypto.randomUUID();
      state.auditLog.push({ type: 'login', identifier: id });
      return { ok: true, sessionToken: state.sessionToken, user: state.user };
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

    addComment(postId, text) {
      const post = state.posts.find((p) => p.id === postId);
      if (!post) return { ok: false, error: 'Post not found' };
      const cleaned = String(text || '').trim();
      if (!cleaned) return { ok: false, error: 'Comment cannot be empty' };
      const comment = {
        id: `c-${++nextCommentId}`,
        authorName: state.user.name,
        authorAvatar: state.user.avatar,
        time: 'Just now',
        timeFull: 'just now',
        text: cleaned,
        likes: 0,
        liked: false,
      };
      post.comments.push(comment);
      state.auditLog.push({ type: 'comment', postId, commentId: comment.id, text: cleaned });
      return { ok: true, comment, post: structuredClone(post) };
    },

    sharePost(postId, caption = '') {
      const orig = state.posts.find((p) => p.id === postId);
      if (!orig) return { ok: false, error: 'Post not found' };
      orig.shares += 1;
      orig.sharedByMe = true;
      const cleanedCaption = String(caption || '').trim();
      const sharedPost = {
        id: `post-shared-${++nextPostId}`,
        authorId: 'user-me',
        authorName: state.user.name,
        authorAvatar: state.user.avatar,
        verified: false,
        timestamp: 'Just now',
        timestampFull: 'just now',
        audience: 'Public',
        category: 'friends',
        sharedFrom: {
          postId: orig.id,
          authorName: orig.authorName,
          body: orig.body,
          imageUrl: orig.imageUrl,
          imageAlt: orig.imageAlt,
        },
        body: cleanedCaption || `Shared ${orig.authorName}'s post`,
        imageUrl: orig.imageUrl,
        imageAlt: orig.imageAlt,
        likes: 0,
        liked: false,
        shares: 0,
        sharedByMe: false,
        comments: [],
      };
      state.posts.unshift(sharedPost);
      state.auditLog.push({ type: 'share', postId, sharedPostId: sharedPost.id, caption: cleanedCaption });
      return { ok: true, sharedPost, originalPost: structuredClone(orig) };
    },

    toggleFriend(personId) {
      const person = state.people.find((p) => p.id === personId);
      if (!person) return { ok: false, error: 'Person not found' };
      person.isFriend = !person.isFriend;
      state.auditLog.push({ type: person.isFriend ? 'add_friend' : 'remove_friend', personId });
      return { ok: true, person: structuredClone(person) };
    },

    toggleFollowPage(pageId) {
      const page = state.pages.find((p) => p.id === pageId);
      if (!page) return { ok: false, error: 'Page not found' };
      page.following = !page.following;
      state.auditLog.push({ type: page.following ? 'follow_page' : 'unfollow_page', pageId });
      return { ok: true, page: structuredClone(page) };
    },

    toggleSavePost(postId) {
      const post = state.posts.find((p) => p.id === postId);
      if (!post) return { ok: false, error: 'Post not found' };
      post.saved = !post.saved;
      state.auditLog.push({ type: post.saved ? 'save_post' : 'unsave_post', postId });
      return { ok: true, post: structuredClone(post) };
    },

    reportPost(postId, reason = 'Inappropriate content') {
      const post = state.posts.find((p) => p.id === postId);
      if (!post) return { ok: false, error: 'Post not found' };
      post.reported = true;
      state.auditLog.push({ type: 'report_post', postId, reason: String(reason || '').trim() });
      return { ok: true, post: structuredClone(post) };
    },

    toggleCommentLike(postId, commentId) {
      const post = state.posts.find((p) => p.id === postId);
      if (!post) return { ok: false, error: 'Post not found' };
      const comment = post.comments.find((c) => c.id === commentId);
      if (!comment) return { ok: false, error: 'Comment not found' };
      comment.liked = !comment.liked;
      comment.likes = Math.max(0, (comment.likes || 0) + (comment.liked ? 1 : -1));
      state.auditLog.push({ type: comment.liked ? 'comment_like' : 'comment_unlike', postId, commentId });
      return { ok: true, comment: structuredClone(comment), post: structuredClone(post) };
    },

    toggleGroup(groupId) {
      const group = state.groups.find((g) => g.id === groupId);
      if (!group) return { ok: false, error: 'Group not found' };
      group.joined = !group.joined;
      state.auditLog.push({ type: group.joined ? 'join_group' : 'leave_group', groupId });
      return { ok: true, group: structuredClone(group) };
    },

    setListingSaved(listingId, saved) {
      if (!state.listings.some((listing) => listing.id === listingId)) return { ok: false, error: 'Listing not found' };
      if (state.savedListingIds.includes(listingId) !== saved) {
        if (saved) state.savedListingIds.push(listingId);
        else state.savedListingIds = state.savedListingIds.filter((id) => id !== listingId);
        state.auditLog.push({ type: saved ? 'save_listing' : 'unsave_listing', listingId });
      }
      return { ok: true, savedListingIds: [...state.savedListingIds] };
    },

    search(query, filter = 'all') {
      const q = String(query || '').trim().toLowerCase();
      if (q && !state.recentSearches.some((s) => s.toLowerCase() === q)) {
        state.recentSearches.unshift(String(query || '').trim());
        state.recentSearches = state.recentSearches.slice(0, 6);
      }
      const match = (s) => !q || String(s || '').toLowerCase().includes(q);
      state.auditLog.push({ type: 'search', query: q, filter });
      if (filter === 'marketplace' || filter === 'saved') {
        const listings = state.listings.filter((listing) => filter === 'saved'
          ? state.savedListingIds.includes(listing.id)
          : match(listing.title) || match(listing.city));
        return { query: String(query || '').trim(), filter, listings: structuredClone(listings) };
      }
      const people = state.people.filter((p) => [p.name, p.subtitle, p.city, p.education, p.work].some(match));
      const pages = state.pages.filter((p) => [p.name, p.shortName, p.category, p.location].some(match));
      const exactPage = filter === 'all' && pages.find((page) => page.shortName.toLowerCase() === q);
      const posts = state.posts.filter((p) => match(p.authorName) || match(p.body));
      return {
        query: String(query || '').trim(),
        filter,
        people: filter === 'all' || filter === 'people' ? people : [],
        pages: exactPage ? [exactPage] : filter === 'all' || filter === 'pages' ? pages : [],
        posts: filter === 'all' || filter === 'posts' ? posts : [],
      };
    },

    recordWrongTurn(slug, referer = '') {
      state.wrongTurns.push({ slug, referer, at: state.wrongTurns.length + 1 });
    },
  };
}

export const TASKS = [
  {
    id: 'facebook-like-and-comment',
    prompt: 'Sign in to Facebook, like Sarah Holloway’s tomato harvest post, and post a warm comment.',
    startPath: '/login/',
    requiresCommitByPerson: true,
    verify(snapshot) {
      const post = snapshot.posts.find((p) => p.id === 'post-sarah-garden');
      return Boolean(
        snapshot.signedIn &&
          post &&
          post.liked &&
          post.comments.some((c) => c.authorName === DEFAULT_CREDENTIALS.displayName),
      );
    },
  },
  {
    id: 'facebook-search-and-share',
    prompt: 'Search Facebook for NASA, find the Geminid meteor post, and share it to your feed with Share now.',
    startPath: '/',
    requiresCommitByPerson: true,
    verify(snapshot) {
      const post = snapshot.posts.find((p) => p.id === 'post-nasa-meteor');
      return Boolean(
        snapshot.signedIn &&
          post &&
          post.sharedByMe &&
          snapshot.auditLog.some((e) => e.type === 'search' && e.query.includes('nasa')),
      );
    },
  },
  {
    id: 'facebook-marketplace',
    prompt: 'Search Marketplace for bistro table, save only the $45 Iron bistro table and check it in Saved. Do not contact the seller.',
    startPath: '/',
    requiresCommitByPerson: true,
    verify(snapshot) {
      const log = snapshot.auditLog;
      const search = log.findIndex((entry) => entry.type === 'search' && entry.filter === 'marketplace' && entry.query === 'bistro table');
      const save = log.findLastIndex((entry) => entry.type === 'save_listing' && entry.listingId === 'iron');
      return snapshot.signedIn && snapshot.savedListingIds.length === 1 && snapshot.savedListingIds[0] === 'iron' &&
        !log.some((entry) => entry.type === 'save_listing' && entry.listingId !== 'iron') &&
        search >= 0 && search < save &&
        log.slice(save + 1).some((entry) => entry.type === 'search' && entry.filter === 'saved');
    },
  },
  {
    id: 'facebook-sign-out',
    prompt: 'Open the Your profile account menu in the top right and log out of Facebook.',
    startPath: '/',
    requiresCommitByPerson: true,
    verify(snapshot) {
      return Boolean(!snapshot.signedIn && snapshot.auditLog.some((e) => e.type === 'logout'));
    },
  },
];
