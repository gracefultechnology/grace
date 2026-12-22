(() => {
  "use strict";

  const PARAMS = new URLSearchParams(location.search);
  const VIDEO_CALLING_ENABLED = PARAMS.get("calling") === "1";
  const REMOTE_CONTROL_REQUESTED = PARAMS.get("remoteControl") === "1";
  const REMOTE_CONTROL_ENABLED = VIDEO_CALLING_ENABLED && REMOTE_CONTROL_REQUESTED;
  const COMPANION_ROLES = ["Admin", "Nurse / Caregiver", "Family"];
  const NAME_CHOICES = ["Margaret", "Grandma", "Mom", "Other"];
  const PLANS = [
    { id: "Independent", label: "On her own", meaning: (name) => `${name} says yes to everything herself, except spending over your limits.` },
    { id: "Together", label: "With her OK", meaning: (name) => `You can help when ${name} says yes.` },
    { id: "Managed", label: "Without waiting", meaning: (name) => `You can help on ${name}’s screen 6 seconds after you ask, unless she taps Not now.` },
  ];
  const ME = "Susan";

  const ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/>',
    shieldAlert: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="M12 8v4M12 16h.01"/>',
    battery: '<rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2"/><path d="M6 10v4M10 10v4"/>',
    wifi: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.86a10 10 0 0 1 14 0"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
    utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    octagonX: '<polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><path d="m15 9-6 6M9 9l6 6"/>',
    receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
    car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
    video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
    file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/>',
    fingerprint: '<path d="M2 12C2 6.5 6.5 2 12 2a10 10 0 0 1 8 4"/><path d="M5 19.5C5.5 18 6 15 6 12c0-.7.12-1.37.34-2"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M9 6.8a6 6 0 0 1 9 5.2c0 .47 0 1.17-.02 2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    radio: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1"/>',
    film: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18M3 7.5h4M3 12h18M3 16.5h4M17 3v18M17 7.5h4M17 16.5h4"/>',
    pointer: '<path d="m4 4 7.07 17 2.51-7.39L21 11.07z"/>',
  };

  function ico(name, size) {
    const px = size || 18;
    const body = ICONS[name] || ICONS.shield;
    return `<svg aria-hidden="true" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const SEND_KINDS = [
    { id: "photos", label: "Photos", icon: "camera" },
    { id: "videos", label: "Videos", icon: "video" },
    { id: "radio", label: "Radio stations", icon: "radio" },
    { id: "shows", label: "Shows", icon: "film" },
  ];

  const SEND_CHOICES = {
    photos: [
      { id: "garden", kind: "photos", label: "Garden roses", sub: "Photo · Today", icon: "sun" },
      { id: "dinner", kind: "photos", label: "Sunday roast", sub: "Photo · Nov 29", icon: "utensils" },
      { id: "recital-pic", kind: "photos", label: "Lily’s recital", sub: "Photo · Yesterday", icon: "heart" },
      { id: "card", kind: "photos", label: "Dr. Patel card", sub: "Photo · Nov 24", icon: "file" },
    ],
    videos: [
      { id: "leo-soccer", kind: "videos", label: "Leo at soccer", sub: "14s clip · Yesterday", icon: "video" },
      { id: "lily-piano", kind: "videos", label: "Lily’s piano piece", sub: "38s clip · Today", icon: "video" },
    ],
    radio: [
      { id: "oldies", kind: "radio", label: "Oldies 101", sub: "Radio station · Classics", icon: "radio" },
      { id: "classical", kind: "radio", label: "Classical 89.5", sub: "Radio station · Calm", icon: "radio" },
    ],
    shows: [
      { id: "baking", kind: "shows", label: "Great British Baking", sub: "Show · Episode 4", icon: "film" },
      { id: "nature", kind: "shows", label: "Gardeners’ World", sub: "Show · Spring special", icon: "film" },
    ],
  };

  const ROUTE_CHIPS = [
    { hash: "home", label: "#home" },
    { hash: "calendar", label: "#calendar" },
    { hash: "people", label: "#people" },
    { hash: "approvals", label: "#approvals" },
    { hash: "reminders", label: "#reminders" },
    { hash: "pairing", label: "#pairing" },
    ...(REMOTE_CONTROL_ENABLED ? [{ hash: "mirror", label: "#mirror" }] : []),
    { hash: "vault", label: "#vault", adminOnly: true },
    { hash: "dark", label: "#dark" },
  ];

  function createInitialState() {
    return {
      dark: false,
      activeRole: "Admin",
      tab: "home",
      homeSub: "today",
      servicesSub: "approvals",
      vaultSub: "circle",
      seniorName: "Margaret",
      callsHer: "Margaret",
      callsHerCustom: "",
      careMode: "Together",
      pairing: { active: false, step: "InviteOpened", photoSaved: false, notificationsOn: true, paired: true },
      quietHours: false,
      tabletSettings: {
        textSize: "Normal",
        volume: 70,
        homeAddress: "48 Elm Street, Springfield",
      },
      tablet: {
        offline: false,
        talkedAgo: "20 minutes ago",
        stuckTask: "Chase bill payment review",
      },
      rhythm: [
        { id: "r1", kind: "sun", title: "Woke up", time: "7:45 AM", tone: "ok" },
        { id: "r2", kind: "check", title: "Morning routine checked in", time: "8:30 AM", tone: "ok" },
        { id: "r3", kind: "utensils", title: "Breakfast logged", time: "9:00 AM", tone: "info" },
        { id: "r4", kind: "heart", title: "Morning check-in · Feeling good", time: "9:15 AM", tone: "lavender" },
      ],
      sentToHer: [
        { id: "s1", kind: "photos", label: "Lily’s piano recital", caption: "Thought you’d love this!", time: "Yesterday" },
      ],
      calSearch: "",
      calSyncConnected: true,
      events: [
        {
          id: "ev1",
          title: "Cardiology checkup with Dr. Patel",
          day: "Today",
          time: "2:00 PM – 3:00 PM",
          location: "Main St Clinic, 2nd floor",
          transport: "Book a ride",
          kind: "Appointment",
          by: "Susan",
          receipt: "Grace told Margaret",
          vetoed: false,
          deleted: false,
          deleteReason: "",
        },
        {
          id: "ev2",
          title: "Dinner with David & Lily",
          day: "Tomorrow",
          time: "5:30 PM – 7:30 PM",
          location: "Home",
          transport: "David drives",
          kind: "Visit",
          by: "David",
          receipt: "Will tell Margaret",
          vetoed: false,
          deleted: false,
          deleteReason: "",
        },
        {
          id: "ev3",
          title: "Library book club",
          day: "Thu, Dec 4",
          time: "11:00 AM – 12:00 PM",
          location: "Springfield Library",
          transport: "Susan drives",
          kind: "Appointment",
          by: "Susan",
          receipt: "Grace told Margaret",
          vetoed: false,
          deleted: false,
          deleteReason: "",
        },
      ],
      approvals: [
        {
          id: "ap1",
          category: "bill",
          label: "Bill Pay",
          tone: "info",
          icon: "receipt",
          title: "Chase — November Statement",
          vendor: "Chase Card Services",
          amount: "$84.20",
          anomaly: "",
          requireInspection: true,
          inspected: false,
          privacyNote: "Account number stays masked; Margaret makes the final payment tap.",
          items: [
            { label: "Statement balance", amount: "$84.20" },
          ],
          status: "pending",
        },
        {
          id: "ap2",
          category: "grocery",
          label: "Groceries",
          tone: "ok",
          icon: "bag",
          title: "Weekly Pantry Staples",
          vendor: "Hillside Market",
          amount: "$64.20",
          anomaly: "",
          requireInspection: false,
          inspected: true,
          privacyNote: "Delivery notes exclude health details; Margaret confirms final checkout.",
          items: [
            { label: "Organic milk, oats, bananas, eggs", amount: "$38.40" },
            { label: "Rotisserie chicken & soup", amount: "$25.80" },
          ],
          status: "pending",
        },
        {
          id: "ap3",
          category: "ride",
          label: "Ride",
          tone: "lavender",
          icon: "car",
          title: "Ride to Main St Clinic",
          vendor: "Uber",
          amount: "$24.00",
          anomaly: "",
          requireInspection: false,
          inspected: true,
          privacyNote: "Driver sees pickup & drop-off only — zero medical info shared.",
          items: [
            { label: "1:35 PM pickup · Return leg flexible", amount: "$24.00" },
          ],
          status: "approved",
          returnDispatched: false,
        },
        {
          id: "ap4",
          category: "home-service",
          label: "Home Service",
          tone: "warn",
          icon: "wrench",
          title: "Kitchen Sink Trap Repair",
          vendor: "Grace’s vetted plumber",
          amount: "$165.00",
          anomaly: "Over $150 cap",
          requireInspection: true,
          inspected: false,
          privacyNote: "Home address stays hidden from vendor until you co-sign.",
          items: [
            { label: "P-trap seal replacement & labor", amount: "$145.00" },
            { label: "Parts & warranty check", amount: "$20.00" },
          ],
          status: "pending",
        },
      ],
      reminders: [
        { id: "rem1", title: "Water the plants", time: "8:30 AM", repeat: "Every day", status: "done", tellFamily: false },
        { id: "rem2", title: "Glass of water", time: "12:00 PM", repeat: "Every day", status: "due", tellFamily: false },
        { id: "rem3", title: "Evening walk", time: "5:30 PM", repeat: "Every day", status: "pending", tellFamily: false },
      ],
      remote: {
        biometricVerified: true,
        active: false,
        mode: "CoPilotPointer",
        rcAction: "tap",
        zoom: "fit",
        typeDraft: "",
        lastCommand: "Ready",
        flagSecure: false,
        pointerX: 62,
        pointerY: 48,
        surface: "Chase — Pay Bill",
      },
      call: {
        phase: "Idle",
        foldedScreenHelp: false,
        rttDraft: "",
        captions: [
          { who: "Margaret", text: "Hi Susan, I see the Chase bill on my screen." },
        ],
      },
      vaultUnlocked: true,
      vaultMode: "SeniorAutofillOnly",
      kekEpoch: 4,
      executorRecovery: "Idle",
      passwords: [
        { id: "pw1", title: "Chase", subtitle: "margaret.h · chase.example", autofillOnly: true, needsRotation: false },
        { id: "pw2", title: "Medicare Portal", subtitle: "mhollis41 · medicare.gov", autofillOnly: true, needsRotation: false },
        { id: "pw3", title: "Main St Pharmacy", subtitle: "margaret.h@mail.com · mainstrx.example", autofillOnly: true, needsRotation: true },
      ],
      documents: [
        {
          id: "d1",
          title: "Medicare Health Insurance Card",
          subtitle: "InsuranceCard · Verified",
          quarantined: false,
          scopes: { seniorVisible: true, graceRag: true, outboundCalls: false, highSensitivity: false },
        },
        {
          id: "d2",
          title: "Kitchen Sticky Note (Bank PIN)",
          subtitle: "Blocked pre-index by secret scanner",
          quarantined: true,
          scopes: { seniorVisible: false, graceRag: false, outboundCalls: false, highSensitivity: true },
        },
      ],
      circle: [
        { id: "c1", name: "Margaret", role: "SeniorOwner", relation: "Senior owner", status: "Active", avatar: "a1", canSeeScreen: false, canControlScreen: false },
        { id: "c2", name: "Susan", role: "Admin", relation: "Daughter", status: "Active", avatar: "a2", canSeeScreen: false, canControlScreen: false },
        { id: "c3", name: "David", role: "Family", relation: "Son", status: "Active", avatar: "a3", canSeeScreen: false, canControlScreen: false },
        { id: "c4", name: "Lily", role: "Family", relation: "Granddaughter", status: "Active", avatar: "a4", canSeeScreen: false, canControlScreen: false },
        { id: "c5", name: "Rosa", role: "Nurse / Caregiver", relation: "Weekday aide", status: "Active", avatar: "a5", canSeeScreen: false, canControlScreen: false },
      ],
      pushPreview: {
        lockText: "Grace · Open app for update",
        rawPayload: '{"tier":"LogisticsUpdate","badge":1,"phi":null}',
      },
      audit: [
        { seq: 104, category: "RemoteControl", actor: "Susan", summary: "Biometric session ready (Face ID <= 120s)", hash: "9f4b2c...e1a8", time: "9:40 AM" },
        { seq: 103, category: "Vault", actor: "DeviceHost", summary: "Quarantined scanned note containing PIN before RAG index", hash: "7d3e1a...9c04", time: "9:22 AM" },
        { seq: 102, category: "Phi", actor: "Margaret", summary: "Morning check-in logged (Feeling good · non-SaMD)", hash: "5a81f0...4b22", time: "9:15 AM" },
        { seq: 101, category: "Auth", actor: "Susan", summary: "Calendar synced (Margaret shared calendar only)", hash: "3c19b4...8810", time: "8:55 AM" },
      ],
      sheet: null,
      sendDraft: { kind: "photos", pick: "garden", caption: "", sent: false },
      toast: null,
    };
  }

  let S = createInitialState();
  let toastTimer = null;

  function her() {
    if (S.callsHer === "Other") return (S.callsHerCustom || "").trim() || S.seniorName;
    return (S.callsHer || "").trim() || S.seniorName;
  }

  function herPossessive() {
    return `${her()}’s`;
  }

  function appendAudit(actor, category, summary) {
    const seq = S.audit.length ? S.audit[0].seq + 1 : 101;
    const raw = (seq * 2654435761) >>> 0;
    const hex = raw.toString(16).padStart(8, "0");
    S.audit.unshift({
      seq,
      category,
      actor,
      summary,
      hash: `${hex.slice(0, 6)}...${hex.slice(4, 8)}`,
      time: "9:42 AM",
    });
  }

  function showToast(message) {
    S.toast = message;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      S.toast = null;
      render();
    }, 3200);
  }

  function applyHash(rawHash) {
    const clean = String(rawHash || "").replace(/^#/, "").trim().toLowerCase();
    if (!clean) return;
    const parts = clean.split("&");
    for (const part of parts) {
      if (part === "dark") {
        S.dark = true;
      } else if (part === "light") {
        S.dark = false;
      } else if (part === "home" || part === "today") {
        S.tab = "home";
        S.homeSub = "today";
      } else if (part === "calendar") {
        S.tab = "calendar";
      } else if (part === "services") {
        S.tab = "home";
        S.homeSub = "services";
      } else if (part === "approvals") {
        S.tab = "home";
        S.homeSub = "services";
        S.servicesSub = "approvals";
      } else if (part === "reminders") {
        S.tab = "home";
        S.homeSub = "services";
        S.servicesSub = "reminders";
      } else if (part === "pairing") {
        S.pairing.active = true;
        S.pairing.step = "InviteOpened";
      } else if (part === "help") {
        if (VIDEO_CALLING_ENABLED) {
          S.pairing.active = false;
          S.tab = "home";
          S.homeSub = "help";
        }
      } else if (part === "mirror") {
        if (REMOTE_CONTROL_ENABLED) {
          S.pairing.active = false;
          S.tab = "home";
          S.homeSub = "help";
          S.remote.active = true;
          S.remote.biometricVerified = true;
        }
      } else if (part === "people") {
        S.pairing.active = false;
        S.tab = "people";
        S.vaultSub = "circle";
      } else if (part === "vault") {
        S.pairing.active = false;
        if (S.activeRole === "Admin") {
          S.tab = "people";
          S.vaultSub = "passwords";
        } else {
          S.tab = "people";
          S.vaultSub = "circle";
        }
      }
    }
  }

  function careModeLabel(mode) {
    const found = PLANS.find((p) => p.id === mode);
    return found ? found.label : "With her OK";
  }

  function carePlanMeaning(mode) {
    const found = PLANS.find((p) => p.id === mode) || PLANS[1];
    return found.meaning(her());
  }

  function tabBadges() {
    const pendingApprovals = S.approvals.filter((a) => a.status === "pending").length;
    const pwAlerts = S.activeRole === "Admin" ? S.passwords.filter((p) => p.needsRotation).length : 0;
    return {
      home: (S.tablet.stuckTask ? 1 : 0) + pendingApprovals + (REMOTE_CONTROL_ENABLED && S.remote.active ? 1 : 0),
      calendar: 0,
      people: pwAlerts + S.documents.filter((d) => d.quarantined).length,
    };
  }

  function renderHomeTab() {
    const pendingCount = S.approvals.filter((a) => a.status === "pending").length;
    if (!VIDEO_CALLING_ENABLED && S.homeSub === "help") S.homeSub = "today";
    return `
      <div data-proto-id="tab-home" style="display:flex;flex-direction:column;gap:12px;">
        <div class="p-seg" role="group" aria-label="Home sections" data-proto-id="home-subtabs">
          <button type="button" class="p-seg-btn ${S.homeSub === "today" ? "active" : ""}" aria-pressed="${S.homeSub === "today"}" data-act="home-sub" data-sub="today" data-proto-id="sub-today" data-story='spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"' data-quint="heroLine">Today</button>
          <button type="button" class="p-seg-btn ${S.homeSub === "services" ? "active" : ""}" aria-pressed="${S.homeSub === "services"}" data-act="home-sub" data-sub="services" data-proto-id="sub-services" data-story='spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"' data-quint="spendingLimits">Services (${pendingCount})</button>
          ${VIDEO_CALLING_ENABLED ? `<button type="button" class="p-seg-btn ${S.homeSub === "help" ? "active" : ""}" aria-pressed="${S.homeSub === "help"}" data-act="home-sub" data-sub="help" data-proto-id="sub-help" data-story='spec/companion/index.md, "Story: Be in a call with Margaret from my phone"' data-quint="showsCallAndScreenControlUi">Help${REMOTE_CONTROL_ENABLED && S.remote.active ? " · Live" : ""}</button>` : ""}
        </div>

        ${S.homeSub === "today" ? renderTodayTab() : S.homeSub === "services" ? renderServicesTab() : VIDEO_CALLING_ENABLED ? renderHelpTab() : renderTodayTab()}
      </div>
    `;
  }

  function renderTodayTab() {
    const heroText = S.tablet.offline
      ? "Tablet offline · Updates when it’s back"
      : `Talked to Grace ${S.tablet.talkedAgo}`;
    return `
      <div data-proto-id="tab-today" style="display:flex;flex-direction:column;gap:12px;">
        <section class="p-card" aria-label="${esc(her())} status" data-proto-id="card-tablet-status" data-story='spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"' data-quint="heroLine">
          <div class="p-card-hdr">
            <div>
              <h2 class="p-card-title">${esc(her())}</h2>
              <div class="p-muted">${esc(heroText)}</div>
            </div>
            <button type="button" class="p-badge ${S.tablet.offline ? "warn" : "ok"}" data-act="toggle-tablet-offline" data-proto-id="tablet-offline-toggle" data-story='spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"' data-quint="tabletWentOffline" style="border:0;cursor:pointer;">
              <span class="p-badge-dot"></span>${S.tablet.offline ? "Offline" : "With Grace"}
            </button>
          </div>
          <div class="c-actions-row">
            ${VIDEO_CALLING_ENABLED && !S.tablet.offline ? `<button type="button" class="p-btn sm primary" data-act="home-sub" data-sub="help" data-proto-id="hero-video-call" data-story='spec/companion/index.md, "Story: Be in a call with Margaret from my phone"' data-quint="callButtonWords">${ico("video", 14)} Video call</button>` : `<button type="button" class="p-btn sm primary" data-act="call-her-phone" data-proto-id="hero-call-phone">${ico("phone", 14)} Call ${esc(herPossessive())} phone</button>`}
            ${REMOTE_CONTROL_ENABLED && !S.tablet.offline ? `<button type="button" class="p-btn sm" data-act="open-mirror-now" data-proto-id="hero-see-screen" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="askScreen">${ico("monitor", 14)} See ${esc(herPossessive())} screen</button>` : ""}
          </div>
        </section>

        ${S.tablet.stuckTask ? `
          <section class="p-card warn-tint" aria-label="Needs you" data-proto-id="card-stuck-nudge" data-story='spec/companion/todayDigest.md, "Story: See first what needs me, and what is happening now"' data-quint="needsShown">
            <div class="p-card-hdr">
              <h2 class="p-card-title">${ico("alert", 17)} Needs a hand</h2>
              <span class="p-badge warn">Paused</span>
            </div>
            <div>${esc(her())} paused on <strong>${esc(S.tablet.stuckTask)}</strong></div>
            <div class="c-actions-row">
              ${REMOTE_CONTROL_ENABLED ? `<button type="button" class="p-btn sm primary" data-act="open-mirror-now" data-proto-id="nudge-help-screen" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="askScreen">${ico("monitor", 15)} Help on Screen</button>` : ""}
              <button type="button" class="p-btn sm" data-act="dismiss-stuck" data-proto-id="nudge-dismiss" data-story='spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"' data-quint="clearStuckTask">Dismiss</button>
            </div>
          </section>
        ` : ""}

        <section class="p-card" aria-label="Send to ${esc(her())}" data-proto-id="card-send-to-her" data-story='spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"' data-quint="sendWords">
          <div class="p-card-hdr">
            <h2 class="p-card-title">${ico("send", 17)} Send to ${esc(her())}</h2>
            <button type="button" class="p-btn sm primary" data-act="open-sheet" data-sheet="send-to-her" data-proto-id="btn-open-send-to-her" data-story='spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"' data-quint="sendWords">${ico("camera", 14)} Send</button>
          </div>
          <div class="c-actions-row">
            ${SEND_KINDS.map((k) => `<button type="button" class="p-btn sm" data-act="open-send-kind" data-kind="${k.id}" data-proto-id="btn-send-kind-${k.id}" data-story='spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"' data-quint="sendWords">${ico(k.icon, 13)} ${esc(k.label)}</button>`).join("")}
          </div>
          ${S.sentToHer.slice(0, 2).map((item) => `
            <div class="c-row">
              <div class="c-row-lead">
                <span class="c-row-icon ok">${ico("check", 16)}</span>
                <div class="c-row-body">
                  <div class="c-row-title">${esc(item.label)}</div>
                  <div class="c-row-sub">${esc(item.caption || "Delivered to tablet")} · ${esc(item.time)}</div>
                </div>
              </div>
              <span class="p-badge ok">Sent</span>
            </div>
          `).join("")}
        </section>

        <section class="p-card" aria-label="Daily rhythm" data-proto-id="card-daily-rhythm" data-story="spec/companion/todayDigest.md, &quot;Story: See Margaret's day: her reminders and appointments, and how each went&quot;" data-quint="recordToday">
          <div class="p-card-hdr">
            <h2 class="p-card-title">${ico("sun", 17)} Today</h2>
            <span class="p-badge ok">Non-SaMD</span>
          </div>
          ${S.rhythm.map((entry) => `
            <div class="c-row">
              <div class="c-row-lead">
                <span class="c-row-icon ${entry.tone}">${ico(entry.kind, 16)}</span>
                <div class="c-row-body">
                  <div class="c-row-title">${esc(entry.title)}</div>
                  <div class="c-row-sub">${esc(entry.time)}</div>
                </div>
              </div>
            </div>
          `).join("")}
        </section>
      </div>
    `;
  }

  function renderCalendarTab() {
    const q = S.calSearch.trim().toLowerCase();
    const visible = S.events.filter(
      (ev) => !q || ev.title.toLowerCase().includes(q) || ev.location.toLowerCase().includes(q) || ev.by.toLowerCase().includes(q),
    );
    return `
      <div data-proto-id="tab-calendar" style="display:flex;flex-direction:column;gap:12px;">
        <div class="c-actions-row">
          <input class="p-input" id="calSearchInput" value="${esc(S.calSearch)}" placeholder="Search ${esc(herPossessive())} schedule" aria-label="Search calendar" data-proto-id="cal-search" style="flex:1;min-width:120px;">
          <button type="button" class="p-btn sm" data-act="open-sheet" data-sheet="cal-sync" data-proto-id="btn-cal-sync" data-story='spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"' data-quint="connectExternalSync">Sync</button>
          <button type="button" class="p-btn sm primary" data-act="open-sheet" data-sheet="new-event" data-proto-id="btn-cal-add" data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"' data-quint="createSharedEvent">${ico("plus", 15)} Add</button>
        </div>

        <div class="p-card" style="padding:12px 14px;" data-proto-id="cal-sync-status">
          <div class="p-card-hdr">
            <span class="p-muted"><strong>Google Calendar</strong> · Margaret (shared)</span>
            <span class="p-badge ${S.calSyncConnected ? "ok" : "warn"}">${S.calSyncConnected ? "Synced · Private personal" : "Paused"}</span>
          </div>
        </div>

        ${visible.map((ev) => {
          const inactive = ev.vetoed || ev.deleted;
          const kindTone = ev.kind === "Appointment" ? "lavender" : ev.kind === "Visit" ? "ok" : "info";
          return `
            <article class="p-card" data-proto-id="cal-event-${esc(ev.id)}" style="${inactive ? "opacity:0.74;" : ""}">
              <div class="p-card-hdr">
                <h3 class="p-card-title ${inactive ? "c-strike" : ""}">${esc(ev.title)}</h3>
                <span class="p-badge ${kindTone}">${esc(ev.kind)}</span>
              </div>
              <div class="p-muted">${esc(ev.day)} · ${esc(ev.time)} · ${esc(ev.location)}</div>
              <div class="p-muted">Transport: <strong>${esc(ev.transport)}</strong> · Added by ${esc(ev.by)}</div>
              ${ev.vetoed ? `
                <div class="c-receipt vetoed">${ico("alert", 14)} ${esc(S.seniorName)} took it off via Grace</div>
              ` : ev.deleted ? `
                <div class="c-receipt vetoed">${ico("x", 14)} Removed · ${esc(ev.deleteReason || "Cancelled")}</div>
              ` : `
                <div class="c-receipt">${ico("check", 14)} ${esc(ev.receipt)}</div>
                <div class="c-actions-row">
                  <button type="button" class="p-btn sm" data-act="open-sheet" data-sheet="edit-event" data-id="${esc(ev.id)}" data-proto-id="btn-edit-${esc(ev.id)}" data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"' data-quint="editAppointment">Edit</button>
                  <button type="button" class="p-btn sm" data-act="sim-veto" data-id="${esc(ev.id)}" data-proto-id="btn-veto-${esc(ev.id)}" data-story="spec/companion/sharedCalendar.md, &quot;Story: Let Margaret take anything off, and give a reason when deleting someone else's entry&quot;" data-quint="seniorTakeItOff">Sim ${esc(her())} Veto</button>
                  <button type="button" class="p-btn sm destructive-soft" data-act="open-sheet" data-sheet="del-event" data-id="${esc(ev.id)}" data-proto-id="btn-del-${esc(ev.id)}" data-story="spec/companion/sharedCalendar.md, &quot;Story: Let Margaret take anything off, and give a reason when deleting someone else's entry&quot;" data-quint="deleteSharedEvent">Delete</button>
                </div>
              `}
            </article>
          `;
        }).join("")}
      </div>
    `;
  }

  function renderServicesTab() {
    const pendingCount = S.approvals.filter((a) => a.status === "pending").length;
    if (S.servicesSub !== "approvals" && S.servicesSub !== "reminders") S.servicesSub = "approvals";
    return `
      <div data-proto-id="tab-services" style="display:flex;flex-direction:column;gap:12px;">
        <div class="p-seg" role="group" aria-label="Services sections" data-proto-id="services-subtabs">
          <button type="button" class="p-seg-btn ${S.servicesSub === "approvals" ? "active" : ""}" aria-pressed="${S.servicesSub === "approvals"}" data-act="services-sub" data-sub="approvals" data-proto-id="sub-approvals">Approvals (${pendingCount})</button>
          <button type="button" class="p-seg-btn ${S.servicesSub === "reminders" ? "active" : ""}" aria-pressed="${S.servicesSub === "reminders"}" data-act="services-sub" data-sub="reminders" data-proto-id="sub-reminders">Reminders &amp; Tablet</button>
        </div>

        ${S.servicesSub === "approvals" ? renderApprovalsSub() : renderRemindersSub()}
      </div>
    `;
  }

  function renderApprovalsSub() {
    return S.approvals.map((ap) => {
      const needsInspect = ap.requireInspection && !ap.inspected && ap.status === "pending";
      return `
        <article class="p-card" data-proto-id="approval-card-${esc(ap.id)}">
          <div class="p-card-hdr">
            <span class="p-badge ${ap.tone}">${ico(ap.icon, 13)} ${esc(ap.label)}</span>
            ${ap.anomaly ? `<span class="p-badge warn">${ico("alert", 13)} ${esc(ap.anomaly)}</span>` : ""}
          </div>
          <div class="p-card-hdr" style="align-items:flex-start;">
            <div>
              <h3 class="p-card-title">${esc(ap.title)}</h3>
              <div class="p-muted">${esc(ap.vendor)}</div>
            </div>
            <span class="c-approval-amount">${esc(ap.amount)}</span>
          </div>
          <div class="c-line-items">
            ${ap.items.map((item) => `
              <div class="c-line-item">
                <span>${esc(item.label)}</span>
                <strong class="p-num">${esc(item.amount)}</strong>
              </div>
            `).join("")}
          </div>
          <div class="c-privacy-note">${ico("shield", 14)} ${esc(ap.privacyNote)}</div>
          ${ap.status === "pending" ? `
            <div class="c-actions-row">
              ${needsInspect ? `
                <button type="button" class="p-btn sm warn" data-act="inspect-approval" data-id="${esc(ap.id)}" data-proto-id="btn-inspect-${esc(ap.id)}">${ico("eye", 14)} Confirm Quote</button>
              ` : ""}
              <button type="button" class="p-btn sm primary" data-act="approve-card" data-id="${esc(ap.id)}" data-proto-id="btn-approve-${esc(ap.id)}" data-story='spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"' data-quint="approveSends" ${needsInspect ? "disabled" : ""}>${ico("check", 14)} Approve</button>
              <button type="button" class="p-btn sm destructive-soft" data-act="decline-card" data-id="${esc(ap.id)}" data-proto-id="btn-decline-${esc(ap.id)}" data-story='spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"' data-quint="approveSends">${ico("x", 14)} Decline</button>
            </div>
          ` : ap.status === "approved" ? `
            <div class="p-card-hdr">
              <span class="p-badge ok">${ico("check", 13)} Co-signed · Margaret final tap</span>
              ${ap.category === "ride" && !ap.returnDispatched ? `
                <button type="button" class="p-btn sm" data-act="dispatch-return" data-id="${esc(ap.id)}" data-proto-id="btn-return-ride">Ready Home</button>
              ` : ap.returnDispatched ? `<span class="p-badge signal">WAV ETA 6m</span>` : ""}
            </div>
          ` : `
            <span class="p-badge destructive">${ico("x", 13)} Declined</span>
          `}
        </article>
      `;
    }).join("");
  }

  function renderRemindersSub() {
    return `
      <section class="p-card" data-proto-id="card-reminders-list" data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"' data-quint="createReminder">
        <div class="p-card-hdr">
          <h2 class="p-card-title">${ico("clock", 17)} Reminders</h2>
          <button type="button" class="p-btn sm primary" data-act="open-sheet" data-sheet="new-reminder" data-proto-id="btn-add-reminder" data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"' data-quint="createReminder">${ico("plus", 14)} Add</button>
        </div>
        ${S.reminders.length === 0 ? `<div class="p-muted">No reminders yet.</div>` : S.reminders.map((r) => `
          <div class="c-row" style="flex-direction:column;align-items:stretch;gap:8px;" data-proto-id="reminder-row-${esc(r.id)}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div class="c-row-lead">
                <span class="c-row-icon ${r.status === "done" ? "ok" : r.status === "due" ? "warn" : "info"}">${ico(r.status === "done" ? "check" : "clock", 16)}</span>
                <div class="c-row-body">
                  <div class="c-row-title">${esc(r.title)}</div>
                  <div class="c-row-sub">${esc(r.time)} · ${esc(r.repeat)}${r.tellFamily ? " · Tell family" : ""}</div>
                </div>
              </div>
              <span class="p-badge ${r.status === "done" ? "ok" : r.status === "skipped" ? "neutral" : r.status === "snoozed" ? "info" : r.status === "due" ? "warn" : "signal"}">${esc(r.status)}</span>
            </div>
            <div class="c-actions-row">
              ${r.status !== "done" ? `<button type="button" class="p-btn sm ok" data-act="rem-done" data-id="${esc(r.id)}" data-proto-id="btn-rem-done-${esc(r.id)}">Done</button>` : ""}
              ${r.status === "due" || r.status === "pending" ? `<button type="button" class="p-btn sm" data-act="rem-snooze" data-id="${esc(r.id)}">Snooze 15m</button>` : ""}
              ${r.status !== "skipped" && r.status !== "done" ? `<button type="button" class="p-btn sm" data-act="rem-skip" data-id="${esc(r.id)}">Skip</button>` : ""}
              <button type="button" class="p-btn sm" data-act="open-sheet" data-sheet="edit-reminder" data-id="${esc(r.id)}">Edit</button>
              <button type="button" class="p-btn sm destructive-soft" data-act="rem-delete" data-id="${esc(r.id)}">Delete</button>
            </div>
          </div>
        `).join("")}
      </section>

      <section class="p-card" data-proto-id="card-tablet-settings">
        <h2 class="p-card-title">${ico("shield", 17)} Tablet Settings &amp; Saved Details</h2>
        <div class="p-seg" role="group" aria-label="Tablet text size">
          ${["Normal", "Larger", "Largest"].map((sz) => `
            <button type="button" class="p-seg-btn ${S.tabletSettings.textSize === sz ? "active" : ""}" aria-pressed="${S.tabletSettings.textSize === sz}" data-act="set-tablet-text" data-size="${sz}">${sz}</button>
          `).join("")}
        </div>
        <div class="c-row">
          <div><strong>Tablet volume</strong><div class="p-muted">${S.tabletSettings.volume}%</div></div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="p-btn sm" data-act="tablet-vol" data-delta="-10">-</button>
            <button type="button" class="p-btn sm" data-act="tablet-vol" data-delta="10">+</button>
          </div>
        </div>
        <div class="p-field">
          <label for="tabletHomeAddr">Saved home address</label>
          <input class="p-input" id="tabletHomeAddr" value="${esc(S.tabletSettings.homeAddress)}" placeholder="Home address">
        </div>
        <div class="p-switch-row" data-act="toggle-quiet" data-proto-id="switch-quiet-hours">
          <span><strong>Quiet hours</strong> · Hold non-urgent nudges</span>
          <button type="button" role="switch" class="p-switch" aria-checked="${S.quietHours}" aria-label="Quiet hours"><span class="p-switch-thumb"></span></button>
        </div>
      </section>
    `;
  }

  function renderHelpTab() {
    const r = S.remote;
    return `
      <div data-proto-id="tab-help" style="display:flex;flex-direction:column;gap:12px;">
        ${REMOTE_CONTROL_ENABLED ? `
          <section class="p-card" aria-label="Remote Screen Mirror" data-proto-id="card-remote-mirror" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="sendScreenMsg">
            <div class="p-card-hdr">
              <h2 class="p-card-title">${ico("monitor", 17)} Remote Screen Mirror</h2>
              <span class="p-badge ${r.flagSecure ? "destructive" : r.active ? "signal" : "neutral"}">
                ${r.flagSecure ? "FLAG_SECURE" : r.active ? "Live" : "Ready"}
              </span>
            </div>

            <div class="p-seg" role="group" aria-label="Remote mode" data-proto-id="mirror-mode-seg">
              ${[
                ["ViewOnly", "View"],
                ["CoPilotPointer", "Co-Pilot"],
                ["AssistTouch", "Assist"],
              ].map(([mode, lbl]) => `
                <button type="button" class="p-seg-btn ${r.mode === mode ? "active" : ""}" aria-pressed="${r.mode === mode}" data-act="remote-mode" data-mode="${mode}" data-proto-id="mirror-mode-${mode.toLowerCase()}" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="takeControl">${lbl}</button>
              `).join("")}
            </div>

            <div class="c-mirror-viewport" id="mirrorViewport" data-act="mirror-point" data-proto-id="remote-mirror-frame" role="application" aria-label="Live tablet mirror. Click to place co-pilot pointer." style="${r.zoom === "zoom" ? "transform:scale(1.12);transform-origin:center;" : ""}">
              <div class="c-mirror-mock">
                <div class="c-mirror-rail">
                  <span>9:41</span>
                  <span>Home</span>
                  <span>Vol</span>
                </div>
                <div class="c-mirror-page">
                  <div>
                    <div class="p-muted">${esc(r.surface)}</div>
                    <strong>$84.20 due Dec 10</strong>
                  </div>
                  <div class="c-actions-row">
                    <span class="p-badge info">Pay Bill</span>
                    <span class="p-badge neutral">${r.active ? `${esc(r.lastCommand)} · ${r.pointerX}%, ${r.pointerY}%` : "Standby"}</span>
                  </div>
                </div>
              </div>
              ${r.active && !r.flagSecure ? `
                <div class="c-mirror-pointer" style="left:${r.pointerX}%;top:${r.pointerY}%;" aria-hidden="true"></div>
              ` : ""}
              ${r.flagSecure ? `
                <div class="c-mirror-blackout" data-proto-id="mirror-flag-secure-blackout">
                  ${ico("lock", 26)}
                  <strong>Protected screen hidden</strong>
                  <span style="font-size:12px;opacity:0.85;">FLAG_SECURE banking / passwords blackout active</span>
                </div>
              ` : ""}
            </div>

            ${r.active && !r.flagSecure ? `
              <div class="c-actions-row" role="toolbar" aria-label="Remote gesture modes">
                ${[["tap", "Tap"], ["longpress", "Long-press"], ["drag", "Scroll/Drag"]].map(([id, lbl]) => `
                  <button type="button" class="p-btn sm ${r.rcAction === id ? "primary" : ""}" aria-pressed="${r.rcAction === id}" data-act="rc-action" data-rc="${id}" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="sendScreenMsg">${lbl}</button>
                `).join("")}
                <button type="button" class="p-btn sm" data-act="rc-zoom" aria-pressed="${r.zoom === "zoom"}">${r.zoom === "zoom" ? "Fit" : "Zoom"}</button>
              </div>
              <div class="c-actions-row" role="toolbar" aria-label="Remote navigation keys">
                <button type="button" class="p-btn sm" data-act="rc-scroll" data-dir="up" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="sendScreenMsg">Scroll up</button>
                <button type="button" class="p-btn sm" data-act="rc-scroll" data-dir="down" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="sendScreenMsg">Scroll down</button>
                ${["Back", "Home", "Enter", "Backspace"].map((key) => `
                  <button type="button" class="p-btn sm" data-act="rc-key" data-key="${key}" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="sendScreenMsg">${key}</button>
                `).join("")}
              </div>
              <div class="c-actions-row">
                <input class="p-input" id="rcTypeInput" value="${esc(r.typeDraft)}" placeholder="Type text to tablet…" aria-label="Type text to tablet" style="flex:1;min-height:38px;">
                <button type="button" class="p-btn sm primary" data-act="rc-type" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="sendScreenMsg">Type</button>
              </div>
            ` : ""}

            <div class="c-actions-row">
              ${r.active ? `
                <button type="button" class="p-btn sm destructive" data-act="remote-stop" data-proto-id="btn-mirror-stop" data-story='spec/shared/calling.md, "Story: Stop sharing at once and keep talking"' data-quint="stopSeeing">${ico("x", 14)} Stop Sharing (Kill Switch)</button>
              ` : `
                <button type="button" class="p-btn sm primary" data-act="remote-start" data-proto-id="btn-mirror-start" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="startSharing">${ico("pointer", 14)} Start Mirror</button>
              `}
              <button type="button" class="p-btn sm ${r.flagSecure ? "destructive" : ""}" data-act="toggle-flag-secure" data-proto-id="btn-toggle-flag-secure" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="showScreen">${ico("lock", 14)} ${r.flagSecure ? "Exit Banking Screen" : "FLAG_SECURE Blackout"}</button>
            </div>
          </section>
        ` : ""}

        <section class="p-card" aria-label="Family Video Call" data-proto-id="card-family-call" data-story='spec/companion/index.md, "Story: Be in a call with Margaret from my phone"' data-quint="callButtonWords">
          <div class="p-card-hdr">
            <h2 class="p-card-title">${ico("video", 17)} Family Video Call</h2>
            <span class="p-badge ${S.call.phase === "Active" ? "ok" : "neutral"}">${esc(S.call.phase)}</span>
          </div>
          ${S.call.phase === "Idle" ? `
            <div class="c-actions-row">
              <button type="button" class="p-btn sm primary" data-act="call-start" data-mode="Video" data-proto-id="btn-call-video" data-story='spec/shared/calling.md, "Story: Call someone from the tablet"' data-quint="ringFromPhone">${ico("video", 15)} Video Call</button>
              <button type="button" class="p-btn sm" data-act="call-start" data-mode="DropIn" data-proto-id="btn-call-dropin" data-story='spec/shared/calling.md, "Story: Call someone from the tablet"' data-quint="ringFromPhone">${ico("phone", 15)} Drop-In</button>
            </div>
          ` : `
            <div class="c-line-items">
              ${S.call.captions.slice(-3).map((c) => `
                <div class="p-muted"><strong>${esc(c.who)}:</strong> ${esc(c.text)}</div>
              `).join("")}
            </div>
            <div class="c-actions-row">
              <input class="p-input" id="rttInput" value="${esc(S.call.rttDraft)}" placeholder="Live RTT caption..." aria-label="RTT caption" style="flex:1;min-height:38px;">
              <button type="button" class="p-btn sm primary" data-act="call-send-rtt" data-proto-id="btn-send-rtt">Send</button>
            </div>
            <div class="c-actions-row">
              ${REMOTE_CONTROL_ENABLED ? `<button type="button" class="p-btn sm ok" data-act="call-fold-screen" data-proto-id="btn-fold-screen-help" data-story='spec/shared/calling.md, "Story: Help on the screen during a call"' data-quint="askScreen">${ico("monitor", 14)} Fold into Screen Help</button>` : ""}
              <button type="button" class="p-btn sm destructive-soft" data-act="call-end" data-proto-id="btn-call-end" data-story='spec/shared/calling.md, "Story: Answer a call"' data-quint="leaveCall">End Call</button>
            </div>
          `}
        </section>
      </div>
    `;
  }

  function renderVaultTab() {
    const isAdmin = S.activeRole === "Admin";
    if (!isAdmin && S.vaultSub === "passwords") S.vaultSub = "circle";
    if (!S.vaultUnlocked) {
      return `
        <section class="p-card" data-proto-id="vault-locked-card">
          <h2 class="p-card-title">${ico("lock", 18)} Household Vault Locked</h2>
          <div class="p-muted">Biometric authentication (&le;120s) + hardware attestation required.</div>
          <button type="button" class="p-btn primary" data-act="vault-unlock" data-proto-id="btn-vault-unlock">${ico("fingerprint", 18)} Unlock with Face ID</button>
        </section>
      `;
    }

    const subtabs = [
      ...(isAdmin ? [["passwords", "Passwords"]] : []),
      ["documents", "Docs"],
      ["circle", "Circle"],
      ["audit", "Audit"],
    ];

    return `
      <div data-proto-id="tab-vault" style="display:flex;flex-direction:column;gap:12px;">
        <div class="p-card" style="padding:10px 14px;" data-proto-id="vault-status-bar">
          <div class="p-card-hdr">
            <span class="p-badge ok"><span class="p-badge-dot"></span>${isAdmin ? `Admin · KEK Epoch #${S.kekEpoch}` : `${esc(S.activeRole)} · Passwords hidden`}</span>
            <button type="button" class="p-btn sm" data-act="vault-lock" data-proto-id="btn-vault-lock">${ico("lock", 14)} Lock</button>
          </div>
        </div>

        <div class="p-seg" role="group" aria-label="Vault sections" data-proto-id="vault-subtabs">
          ${subtabs.map(([id, lbl]) => `
            <button type="button" class="p-seg-btn ${S.vaultSub === id ? "active" : ""}" aria-pressed="${S.vaultSub === id}" data-act="vault-sub" data-sub="${id}" data-proto-id="vault-tab-${id}">${lbl}</button>
          `).join("")}
        </div>

        ${S.vaultSub === "passwords" && isAdmin ? renderPasswordsSub()
          : S.vaultSub === "documents" ? renderDocumentsSub()
          : S.vaultSub === "circle" ? renderCircleSub()
          : renderAuditSub()}
      </div>
    `;
  }

  function renderPasswordsSub() {
    return `
      <section class="p-card" data-proto-id="card-vault-passwords" data-story='spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"' data-quint="openPasswords">
        <div class="p-card-hdr">
          <h2 class="p-card-title">${ico("key", 17)} E2EE Passwords</h2>
          <button type="button" class="p-btn sm primary" data-act="open-sheet" data-sheet="new-pw" data-proto-id="btn-add-pw" data-story='spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"' data-quint="managePasswordItem">${ico("plus", 14)} Add</button>
        </div>

        <div class="c-actions-row">
          <button type="button" class="p-btn sm" data-act="toggle-vault-mode" data-proto-id="btn-vault-mode" data-story='spec/shared/vaultCrypto.md, "Story: Pair the senior tablet and enforce zero-knowledge secret isolation"' data-quint="setSeniorVaultMode">Mode: ${esc(S.vaultMode)}</button>
          ${S.executorRecovery === "Idle" ? `
            <button type="button" class="p-btn sm warn" data-act="exec-rec-start" data-proto-id="btn-exec-start" data-story='spec/shared/vaultCrypto.md, "Story: Execute or veto 72-hour 2-of-2 Shamir Executor Vault Recovery"' data-quint="initiateExecutorRecovery">72h Recovery</button>
          ` : `
            <button type="button" class="p-btn sm destructive" data-act="exec-rec-veto" data-proto-id="btn-exec-veto" data-story='spec/shared/vaultCrypto.md, "Story: Execute or veto 72-hour 2-of-2 Shamir Executor Vault Recovery"' data-quint="vetoExecutorRecovery">Veto 72h Recovery</button>
          `}
        </div>

        ${S.passwords.map((pw) => `
          <div class="c-vault-row ${pw.needsRotation ? "needs-rotation" : ""}" data-proto-id="vault-pw-${esc(pw.id)}">
            <span class="c-row-icon">${ico("key", 17)}</span>
            <div class="c-row-body">
              <div class="c-row-title">${esc(pw.title)}</div>
              <div class="c-row-sub">${esc(pw.subtitle)}</div>
              <div class="c-badge-wrap">
                ${pw.needsRotation ? `<span class="p-badge warn">${ico("refresh", 12)} Change password</span>` : ""}
                ${pw.autofillOnly ? `<span class="p-badge info">${ico("shield", 12)} Autofill only</span>` : ""}
              </div>
            </div>
            ${pw.needsRotation ? `
              <button type="button" class="p-btn sm primary" data-act="rotate-pw" data-id="${esc(pw.id)}" data-proto-id="btn-rotate-${esc(pw.id)}">Rotated</button>
            ` : ""}
          </div>
        `).join("")}
      </section>
    `;
  }

  function renderDocumentsSub() {
    return `
      <section class="p-card" data-proto-id="card-vault-documents" data-story="spec/companion/vaultManager.md, &quot;Story: Choose who sees each of Margaret's documents and whether Grace may use it&quot;" data-quint="setDocumentSwitches">
        <div class="p-card-hdr">
          <h2 class="p-card-title">${ico("file", 17)} Documents &amp; Quarantine</h2>
          <button type="button" class="p-btn sm warn" data-act="sim-quarantine" data-proto-id="btn-sim-quarantine" data-story='spec/shared/documentVault.md, "Story: Ingest, sanitize, quarantine secrets, and verify household documents"' data-quint="ingestDocument">Scan Note</button>
        </div>

        ${S.documents.map((doc) => `
          <div class="c-vault-row ${doc.quarantined ? "quarantined" : ""}" data-proto-id="vault-doc-${esc(doc.id)}" style="flex-direction:column;">
            <div style="display:flex;align-items:center;gap:10px;width:100%;">
              <span class="c-row-icon ${doc.quarantined ? "destructive" : "info"}">${ico("file", 17)}</span>
              <div class="c-row-body">
                <div class="c-row-title">${esc(doc.title)}</div>
                <div class="c-row-sub">${esc(doc.subtitle)}</div>
              </div>
            </div>
            <div class="c-badge-wrap">
              ${doc.quarantined
                ? `<span class="p-badge destructive">${ico("shieldAlert", 12)} Held back: contains a password</span>`
                : `
                  <button type="button" class="p-btn sm ${doc.scopes.seniorVisible ? "ok" : ""}" data-act="doc-scope" data-id="${esc(doc.id)}" data-scope="seniorVisible">Margaret: ${doc.scopes.seniorVisible ? "Yes" : "No"}</button>
                  <button type="button" class="p-btn sm ${doc.scopes.graceRag ? "ok" : ""}" data-act="doc-scope" data-id="${esc(doc.id)}" data-scope="graceRag">Grace RAG: ${doc.scopes.graceRag ? "On" : "Off"}</button>
                  <button type="button" class="p-btn sm ${doc.scopes.outboundCalls ? "warn" : ""}" data-act="doc-scope" data-id="${esc(doc.id)}" data-scope="outboundCalls">Calls: ${doc.scopes.outboundCalls ? "Yes" : "No"}</button>
                  <button type="button" class="p-btn sm ${doc.scopes.highSensitivity ? "destructive-soft" : ""}" data-act="doc-scope" data-id="${esc(doc.id)}" data-scope="highSensitivity">Step-Up: ${doc.scopes.highSensitivity ? "Req" : "Off"}</button>
                `}
            </div>
          </div>
        `).join("")}
      </section>
    `;
  }

  function renderCircleSub() {
    return `
      <section class="p-card" data-proto-id="card-care-plan" data-story='spec/shared/careCircle.md, "Story: Change care plan mode and vault protection mode with proper authority"' data-quint="changeCarePlanMode">
        <div class="p-card-hdr">
          <h2 class="p-card-title">${ico("shield", 17)} How ${esc(her())} gets help</h2>
          <button type="button" class="p-btn sm" data-act="start-pairing" data-proto-id="btn-open-pairing" data-story="spec/companion/index.md, &quot;Story: Join Margaret's circle&quot;" data-quint="openInvite">Pair flow</button>
        </div>
        <div class="p-seg" role="group" aria-label="Care plan" data-proto-id="care-plan-seg">
          ${PLANS.map((plan) => `
            <button type="button" class="p-seg-btn ${S.careMode === plan.id ? "active" : ""}" aria-pressed="${S.careMode === plan.id}" data-act="set-care-mode" data-mode="${plan.id}" data-proto-id="plan-${plan.id.toLowerCase()}" data-story='spec/shared/careCircle.md, "Story: Change care plan mode and vault protection mode with proper authority"' data-quint="changeCarePlanMode">${esc(plan.label)}</button>
          `).join("")}
        </div>
        <div class="p-muted">${esc(carePlanMeaning(S.careMode))}</div>
        <div class="p-field">
          <label>What do you call her?</label>
          <div class="p-seg" role="group" aria-label="What do you call her?" data-proto-id="calls-her-seg">
            ${NAME_CHOICES.map((choice) => `
              <button type="button" class="p-seg-btn ${S.callsHer === choice ? "active" : ""}" aria-pressed="${S.callsHer === choice}" data-act="set-calls-her" data-name="${esc(choice)}" data-story='spec/shared/careCircle.md, "Story: Choose what my phone calls her"' data-quint="chooseCallsHer">${esc(choice)}</button>
            `).join("")}
          </div>
          ${S.callsHer === "Other" ? `<input class="p-input" id="callsHerCustomInput" value="${esc(S.callsHerCustom)}" placeholder="Her name" aria-label="Custom name for her">` : ""}
        </div>
      </section>

      <section class="p-card" data-proto-id="card-care-circle" data-story="spec/shared/careCircle.md, &quot;Story: Invite and verify members of the senior's care circle&quot;" data-quint="acceptInvite">
        <div class="p-card-hdr">
          <h2 class="p-card-title">${ico("users", 17)} Care Circle</h2>
          <button type="button" class="p-btn sm primary" data-act="open-sheet" data-sheet="invite" data-proto-id="btn-invite-member" data-story="spec/shared/careCircle.md, &quot;Story: Invite and verify members of the senior's care circle&quot;" data-quint="mayInviteRole">${ico("plus", 14)} Invite</button>
        </div>

        ${S.circle.map((m) => `
          <div class="c-row" style="flex-direction:column;align-items:stretch;gap:8px;" data-proto-id="circle-member-${esc(m.id)}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div class="c-row-lead">
                <span class="c-avatar ${esc(m.avatar)}">${esc(m.name.slice(0, 1))}</span>
                <div class="c-row-body">
                  <div class="c-row-title">${esc(m.name)} · ${esc(m.relation)}</div>
                  <div class="c-row-sub">${esc(m.role)}</div>
                </div>
              </div>
              ${m.role === "Nurse / Caregiver" && m.status === "Active" ? `
                <button type="button" class="p-btn sm destructive-soft" data-act="revoke-member" data-id="${esc(m.id)}" data-proto-id="btn-revoke-${esc(m.id)}" data-story="spec/shared/careCircle.md, &quot;Story: Invite and verify members of the senior's care circle&quot;" data-quint="revokeMember">Revoke</button>
              ` : `
                <span class="p-badge ${m.status === "Revoked" ? "destructive" : "ok"}">${esc(m.status)}</span>
              `}
            </div>
            ${m.role !== "SeniorOwner" && m.status === "Active" && REMOTE_CONTROL_ENABLED ? `
              <div class="p-switch-row" data-act="toggle-perm-see" data-id="${esc(m.id)}" data-proto-id="switch-see-${esc(m.id)}" data-story='spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"' data-quint="setScreenView">
                <span>Can see ${esc(herPossessive())} screen</span>
                <button type="button" role="switch" class="p-switch" aria-checked="${Boolean(m.canSeeScreen)}" aria-label="Can see screen"><span class="p-switch-thumb"></span></button>
              </div>
              <div class="p-switch-row" data-act="toggle-perm-control" data-id="${esc(m.id)}" data-proto-id="switch-control-${esc(m.id)}" data-story='spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"' data-quint="setScreenControl">
                <span>Can control ${esc(herPossessive())} screen</span>
                <button type="button" role="switch" class="p-switch" aria-checked="${Boolean(m.canControlScreen)}" aria-label="Can control screen"><span class="p-switch-thumb"></span></button>
              </div>
            ` : ""}
          </div>
        `).join("")}
      </section>
    `;
  }

  function renderPairingView() {
    const step = S.pairing.step;
    const grants = [
      ...(VIDEO_CALLING_ENABLED ? [`Can video call ${her()}`] : []),
      ...(REMOTE_CONTROL_ENABLED ? [`Can see ${herPossessive()} screen (default off)`, `Can control ${herPossessive()} screen (default off)`] : []),
      `Can see and change ${herPossessive()} calendar`,
      `Gets alerts when ${her()} needs you`,
    ];
    let body = "";
    if (step === "InviteOpened") {
      body = `
        <h2 class="p-card-title">${esc(S.seniorName)} invited you to help her</h2>
        <div class="p-muted">${esc(S.seniorName)} says yes on her tablet before you join. You confirm with Face ID.</div>
        <div class="c-line-items">${grants.map((g) => `<div class="c-line-item"><span>${esc(g)}</span></div>`).join("")}</div>
        <div class="p-field">
          <label>What do you call her?</label>
          <div class="p-seg" role="group" aria-label="What do you call her?">
            ${NAME_CHOICES.map((choice) => `
              <button type="button" class="p-seg-btn ${S.callsHer === choice ? "active" : ""}" aria-pressed="${S.callsHer === choice}" data-act="set-calls-her" data-name="${esc(choice)}" data-story='spec/shared/careCircle.md, "Story: Choose what my phone calls her"' data-quint="chooseCallsHer">${esc(choice)}</button>
            `).join("")}
          </div>
          ${S.callsHer === "Other" ? `<input class="p-input" id="callsHerCustomInput" value="${esc(S.callsHerCustom)}" placeholder="Her name" aria-label="Custom name for her">` : ""}
        </div>
        <button type="button" class="p-btn primary full" data-act="pair-step" data-next="PhotoStep" data-story="spec/companion/index.md, &quot;Story: Join Margaret's circle&quot;" data-quint="joinCircle">Join</button>
      `;
    } else if (step === "PhotoStep") {
      body = `
        <h2 class="p-card-title">Your photo</h2>
        <div class="p-muted">${esc(her())} sees it when you ask to join.</div>
        <button type="button" class="p-btn primary full" data-act="pair-step" data-next="AwaitingSeniorYes" data-photo="1" data-story="spec/companion/index.md, &quot;Story: Join Margaret's circle&quot;" data-quint="photoStored">${ico("camera", 16)} Take photo &amp; continue</button>
        <button type="button" class="p-btn full" data-act="pair-step" data-next="AwaitingSeniorYes" data-story="spec/companion/index.md, &quot;Story: Join Margaret's circle&quot;" data-quint="skipPhoto">Later</button>
      `;
    } else if (step === "AwaitingSeniorYes") {
      body = `
        <h2 class="p-card-title">Waiting for ${esc(her())}</h2>
        <div class="p-muted">Her tablet is asking her now to approve Susan joining her circle.</div>
        <button type="button" class="p-btn primary full" data-act="pair-step" data-next="NotificationsStep" data-story="spec/companion/index.md, &quot;Story: Join Margaret's circle&quot;" data-quint="seniorAnswerJoin">Simulate ${esc(her())} taps Yes on tablet</button>
        <button type="button" class="p-btn full" data-act="pair-cancel">Cancel</button>
      `;
    } else {
      body = `
        <h2 class="p-card-title">Get ${esc(herPossessive())} alerts</h2>
        <div class="p-muted">A missed reminder, a request for your OK, or when she asks for you. Problems at home always come through.</div>
        <button type="button" class="p-btn primary full" data-act="pair-finish" data-alerts="1" data-story="spec/companion/index.md, &quot;Story: Join Margaret's circle&quot;" data-quint="notificationsAnswered">Turn on</button>
        <button type="button" class="p-btn full" data-act="pair-finish" data-alerts="0" data-story="spec/companion/index.md, &quot;Story: Join Margaret's circle&quot;" data-quint="skipNotifications">Not now</button>
      `;
    }
    return `
      <section class="p-card" data-proto-id="card-pairing-flow" data-story="spec/companion/index.md, &quot;Story: Join Margaret's circle&quot;" data-quint="openInvite">
        <div class="p-card-hdr">
          <span class="p-badge lavender">Pairing · ${esc(step)}</span>
          <button type="button" class="p-icon-btn" data-act="pair-cancel" aria-label="Close pairing">${ico("x", 16)}</button>
        </div>
        ${body}
      </section>
    `;
  }

  function renderAuditSub() {
    return `
      <section class="p-card" data-proto-id="card-zero-phi-push" data-story='spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"' data-quint="payloadFor">
        <div class="p-card-hdr">
          <h2 class="p-card-title">Zero-PHI Push Preview</h2>
          <span class="p-badge ok">0 PHI</span>
        </div>
        <div class="c-push-preview">
          <strong>${esc(S.pushPreview.lockText)}</strong>
          <span class="c-push-raw">${esc(S.pushPreview.rawPayload)}</span>
        </div>
      </section>

      <section class="p-card" data-proto-id="card-worm-activity" data-story='spec/companion/vaultManager.md, "Story: Read what happened in the household"' data-quint="inspectAuditLog">
        <div class="p-card-hdr">
          <h2 class="p-card-title">WORM Audit Activity</h2>
          <span class="p-badge info">6-Yr</span>
        </div>
        ${S.audit.slice(0, 8).map((a) => `
          <div class="c-row" style="flex-direction:column;align-items:flex-start;gap:3px;">
            <div style="display:flex;justify-content:space-between;width:100%;font-size:12px;">
              <strong>#${a.seq} · ${esc(a.actor)}</strong>
              <span class="p-badge">${esc(a.category)}</span>
            </div>
            <div class="p-muted">${esc(a.summary)}</div>
            <div class="p-mono" style="font-size:11px;color:var(--info);">chain:${esc(a.hash)} · ${esc(a.time)}</div>
          </div>
        `).join("")}
      </section>
    `;
  }

  function renderSheet() {
    if (!S.sheet) return "";
    let body = "";

    if (S.sheet.type === "send-to-her") {
      const kind = S.sendDraft.kind || "photos";
      const choices = SEND_CHOICES[kind] || SEND_CHOICES.photos;
      body = `
        <div class="p-card-hdr">
          <h2 class="p-card-title">${ico("send", 17)} Send to ${esc(her())}</h2>
          <button type="button" class="p-icon-btn" data-act="close-sheet" aria-label="Close">${ico("x", 16)}</button>
        </div>
        <div class="p-seg" role="group" aria-label="What to send">
          ${SEND_KINDS.map((k) => `
            <button type="button" class="p-seg-btn ${kind === k.id ? "active" : ""}" aria-pressed="${kind === k.id}" data-act="send-kind" data-kind="${k.id}" data-story='spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"' data-quint="sendWords">${esc(k.label)}</button>
          `).join("")}
        </div>
        <div class="c-photo-grid">
          ${choices.map((p) => `
            <button type="button" class="c-photo-tile ${S.sendDraft.pick === p.id ? "selected" : ""}" data-act="send-pick" data-pick="${p.id}" data-proto-id="send-tile-${p.id}">
              <span class="c-row-icon ${S.sendDraft.pick === p.id ? "ok" : "info"}">${ico(p.icon, 20)}</span>
              <strong>${esc(p.label)}</strong>
              <span class="p-muted">${esc(p.sub)}</span>
            </button>
          `).join("")}
        </div>
        <div class="p-field">
          <label for="sendCaptionInput">Note</label>
          <input class="p-input" id="sendCaptionInput" value="${esc(S.sendDraft.caption)}" placeholder="Add a short note for ${esc(her())}">
        </div>
        <button type="button" class="p-btn primary full" data-act="send-to-her-submit" data-proto-id="btn-send-to-her-go" data-story='spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"' data-quint="sendWords">${ico("send", 16)} Send to ${esc(herPossessive())} Tablet</button>
      `;
    } else if (S.sheet.type === "cal-sync") {
      body = `
        <div class="p-card-hdr">
          <h2 class="p-card-title">External Calendar Sync</h2>
          <button type="button" class="p-icon-btn" data-act="close-sheet" aria-label="Close">${ico("x", 16)}</button>
        </div>
        <div class="p-muted">Only &ldquo;${esc(S.seniorName)} (shared)&rdquo; syncs. Personal caregiver events stay strictly private.</div>
        <div class="c-row">
          <div><strong>Google Calendar</strong><div class="p-muted">susan.hill@gmail.com</div></div>
          <span class="p-badge ok">Synced</span>
        </div>
        <button type="button" class="p-btn primary full" data-act="cal-sim-import" data-proto-id="btn-cal-import" data-story='spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"' data-quint="syncExternalItem">Simulate Incoming Google Event</button>
      `;
    } else if (S.sheet.type === "new-event" || S.sheet.type === "edit-event") {
      const ev = S.sheet.type === "edit-event" ? S.events.find((x) => x.id === S.sheet.id) : null;
      body = `
        <div class="p-card-hdr">
          <h2 class="p-card-title">${ev ? "Edit Appointment" : "New Shared Event"}</h2>
          <button type="button" class="p-icon-btn" data-act="close-sheet" aria-label="Close">${ico("x", 16)}</button>
        </div>
        <div class="p-field"><label for="neTitle">Title</label><input class="p-input" id="neTitle" value="${esc(ev ? ev.title : "Dental checkup with Dr. Lin")}"></div>
        <div class="p-field"><label for="neDay">Day</label><input class="p-input" id="neDay" value="${esc(ev ? ev.day : "Wed, Dec 3")}"></div>
        <div class="p-field"><label for="neTime">Time</label><input class="p-input" id="neTime" value="${esc(ev ? ev.time : "1:00 PM – 2:00 PM")}"></div>
        <div class="p-field"><label for="neLoc">Location</label><input class="p-input" id="neLoc" value="${esc(ev ? ev.location : "Main St Dental")}"></div>
        <div class="p-field">
          <label for="neTrans">Getting there</label>
          <select class="p-select" id="neTrans">
            ${["Book a ride", "Susan drives", "David drives", "She gets there herself"].map((opt) => `<option ${ev && ev.transport === opt ? "selected" : ""}>${opt}</option>`).join("")}
          </select>
        </div>
        ${ev ? "" : `<label style="display:flex;align-items:center;gap:8px;font-weight:600;"><input type="checkbox" id="neTell" checked> Tell ${esc(her())} via Grace</label>`}
        <button type="button" class="p-btn primary full" data-act="cal-save-event" data-id="${esc(ev ? ev.id : "")}" data-proto-id="btn-save-event" data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"' data-quint="${ev ? "editAppointment" : "createSharedEvent"}">${ev ? "Save Changes" : "Add &amp; Sync"}</button>
      `;
    } else if (S.sheet.type === "new-reminder" || S.sheet.type === "edit-reminder") {
      const rem = S.sheet.type === "edit-reminder" ? S.reminders.find((x) => x.id === S.sheet.id) : null;
      body = `
        <div class="p-card-hdr">
          <h2 class="p-card-title">${rem ? "Edit Reminder" : "New Reminder"}</h2>
          <button type="button" class="p-icon-btn" data-act="close-sheet" aria-label="Close">${ico("x", 16)}</button>
        </div>
        <div class="p-field"><label for="nrTitle">What</label><input class="p-input" id="nrTitle" value="${esc(rem ? rem.title : "")}" placeholder="e.g. Water the plants"></div>
        <div class="p-field"><label for="nrTime">Time</label><input class="p-input" id="nrTime" value="${esc(rem ? rem.time : "9:00 AM")}"></div>
        <div class="p-field">
          <label for="nrRepeat">Repeats</label>
          <select class="p-select" id="nrRepeat">
            ${["Every day", "Weekdays", "Once"].map((opt) => `<option ${rem && rem.repeat === opt ? "selected" : ""}>${opt}</option>`).join("")}
          </select>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-weight:600;">
          <input type="checkbox" id="nrTell" ${rem && rem.tellFamily ? "checked" : ""}> Tell family if not done (off by default)
        </label>
        <button type="button" class="p-btn primary full" data-act="rem-save" data-id="${esc(rem ? rem.id : "")}" data-proto-id="btn-save-reminder">Save Reminder</button>
      `;
    } else if (S.sheet.type === "del-event") {
      const ev = S.events.find((x) => x.id === S.sheet.id);
      const reqReason = ev && ev.by !== ME;
      body = `
        <div class="p-card-hdr">
          <h2 class="p-card-title">Delete Event</h2>
          <button type="button" class="p-icon-btn" data-act="close-sheet" aria-label="Close">${ico("x", 16)}</button>
        </div>
        <div class="p-muted">Remove &ldquo;${esc(ev ? ev.title : "")}&rdquo; from Margaret&rsquo;s tablet.</div>
        <div class="p-field">
          <label for="delReasonInput">Reason ${reqReason ? "(required — added by " + esc(ev.by) + ")" : "(optional)"}</label>
          <input class="p-input" id="delReasonInput" placeholder="Rescheduled to next week">
        </div>
        <button type="button" class="p-btn destructive full" data-act="cal-delete-confirm" data-id="${esc(S.sheet.id)}" data-proto-id="btn-confirm-del">Confirm Delete</button>
      `;
    } else if (S.sheet.type === "new-pw" && S.activeRole === "Admin") {
      body = `
        <div class="p-card-hdr">
          <h2 class="p-card-title">Add E2EE Login</h2>
          <button type="button" class="p-icon-btn" data-act="close-sheet" aria-label="Close">${ico("x", 16)}</button>
        </div>
        <div class="p-field"><label for="npTitle">Service</label><input class="p-input" id="npTitle" value="Electric Company Portal"></div>
        <div class="p-field"><label for="npUser">Username</label><input class="p-input" id="npUser" value="margaret.h@mail.com"></div>
        <div class="p-muted">Wrapped on-device to HPKE KEK Epoch #${S.kekEpoch} (Autofill only).</div>
        <button type="button" class="p-btn primary full" data-act="pw-save" data-proto-id="btn-save-pw">Encrypt &amp; Save</button>
      `;
    } else if (S.sheet.type === "invite") {
      body = `
        <div class="p-card-hdr">
          <h2 class="p-card-title">Invite to Care Circle</h2>
          <button type="button" class="p-icon-btn" data-act="close-sheet" aria-label="Close">${ico("x", 16)}</button>
        </div>
        <div class="p-field"><label for="invName">Name</label><input class="p-input" id="invName" value="David (Neighbor)"></div>
        <div class="p-field">
          <label for="invRole">Role</label>
          <select class="p-select" id="invRole">
            <option>FamilyMember</option>
            <option>CareHelper</option>
            <option>CaregiverEditor</option>
          </select>
        </div>
        <button type="button" class="p-btn primary full" data-act="invite-save" data-proto-id="btn-save-invite">Send Verified Invite</button>
      `;
    }

    return `
      <div class="c-sheet-backdrop" data-act="sheet-backdrop">
        <div class="c-sheet" role="dialog" aria-modal="true" data-proto-id="sheet-${esc(S.sheet.type)}">
          <div class="c-sheet-grab" aria-hidden="true"></div>
          ${body}
        </div>
      </div>
    `;
  }

  function renderSafeZone() {
    if (!REMOTE_CONTROL_ENABLED || !S.remote.active) return "";
    return `
      <div class="c-safe-zone" data-proto-id="companion-safe-zone">
        <button type="button" class="p-stop-pill" data-safe-zone="stop-sharing" data-act="remote-stop" data-proto-id="safe-zone-stop-sharing" data-story='spec/shared/calling.md, "Story: Stop sharing at once and keep talking"' data-quint="stopSeeing">
          ${ico("x", 17)} Stop Sharing
        </button>
      </div>
    `;
  }

  function renderTabBar() {
    const badges = tabBadges();
    const tabs = [
      { id: "home", label: "Home", icon: "sun" },
      { id: "calendar", label: "Calendar", icon: "calendar" },
      { id: "people", label: "People", icon: "users" },
    ];
    return `
      <div class="c-tabbar-wrap">
        <nav class="c-tabbar" aria-label="Companion navigation" data-proto-id="companion-tabbar">
          ${tabs.map((t) => {
            const active = S.tab === t.id;
            const count = badges[t.id] || 0;
            return `
              <button type="button" class="c-tab" data-act="nav-tab" data-tab="${t.id}" data-proto-id="tab-btn-${t.id}" data-story='spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"' data-quint="tabRoute" ${active ? 'aria-current="page"' : ""}>
                <span class="c-tab-icon">
                  ${ico(t.icon, 20)}
                  ${count > 0 ? `<span class="c-tab-badge" aria-hidden="true">${count}</span>` : ""}
                </span>
                <span>${t.label}</span>
              </button>
            `;
          }).join("")}
        </nav>
      </div>
    `;
  }

  function renderRouteBar() {
    const bar = document.getElementById("routeBar");
    if (!bar) return;
    bar.innerHTML = ROUTE_CHIPS.filter((c) => !c.adminOnly || S.activeRole === "Admin").map((c) => {
      const isActive =
        (c.hash === "dark" && S.dark) ||
        (c.hash === "pairing" && S.pairing.active) ||
        (c.hash === "mirror" && REMOTE_CONTROL_ENABLED && S.tab === "home" && S.homeSub === "help" && S.remote.active) ||
        (c.hash === "approvals" && S.tab === "home" && S.homeSub === "services" && S.servicesSub === "approvals") ||
        (c.hash === "reminders" && S.tab === "home" && S.homeSub === "services" && S.servicesSub === "reminders") ||
        (c.hash === "vault" && S.activeRole === "Admin" && S.tab === "people" && S.vaultSub === "passwords") ||
        (c.hash === S.tab && !S.pairing.active && !["mirror", "approvals", "reminders", "vault", "dark", "pairing"].includes(c.hash));
      return `<button type="button" class="c-route-chip ${isActive ? "active" : ""}" data-act="jump-route" data-route="${c.hash}" data-proto-id="route-${c.hash}">${c.label}</button>`;
    }).join("");
  }

  function render() {
    const htmlEl = document.documentElement;
    htmlEl.classList.toggle("dark", S.dark);
    htmlEl.classList.toggle("light", !S.dark);

    const toggleBtn = document.getElementById("themeToggle");
    if (toggleBtn) {
      toggleBtn.textContent = S.dark ? "Light" : "Dark";
      toggleBtn.setAttribute("aria-pressed", String(S.dark));
    }

    renderRouteBar();

    const screen = document.getElementById("phoneScreen");
    if (!screen) return;
    screen.classList.toggle("dark", S.dark);
    screen.classList.toggle("light", !S.dark);

    const content = S.pairing.active
      ? renderPairingView()
      : S.tab === "home" ? renderHomeTab()
      : S.tab === "calendar" ? renderCalendarTab()
      : renderVaultTab();

    screen.innerHTML = `
      <div class="c-status-bar" aria-hidden="true">
        <span class="p-num">9:41</span>
        <span class="c-notch"></span>
        <span>5G</span>
      </div>

      <header class="c-header" data-proto-id="companion-header">
        <div class="c-header-left">
          <h2 class="c-header-name">${esc(her())}</h2>
          <span class="p-badge lavender" data-proto-id="companion-care-badge">${ico("shield", 13)} ${esc(S.activeRole)}</span>
        </div>
        <div class="c-header-actions">
          <button type="button" class="p-icon-btn" data-act="open-sheet" data-sheet="send-to-her" aria-label="Send to ${esc(her())}" data-proto-id="hdr-send-to-her" data-story='spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"' data-quint="sendWords">${ico("send", 16)}</button>
          <button type="button" class="p-icon-btn" data-act="toggle-theme" aria-label="Toggle theme" data-proto-id="hdr-theme-toggle">${ico(S.dark ? "sun" : "moon", 16)}</button>
        </div>
      </header>

      <div style="padding:0 14px 8px;">
        <div class="p-seg" role="group" aria-label="Companion role" data-proto-id="companion-role-switcher">
          ${COMPANION_ROLES.map((r) => `
            <button type="button" class="p-seg-btn ${S.activeRole === r ? "active" : ""}" aria-pressed="${S.activeRole === r}" data-act="set-role" data-role="${esc(r)}" data-proto-id="role-${esc(r.toLowerCase().replace(/[^a-z]+/g, "-"))}">${esc(r)}</button>
          `).join("")}
        </div>
      </div>

      <div class="c-scroll" id="phoneScroll">${content}</div>
      ${renderSafeZone()}
      ${renderTabBar()}
      ${renderSheet()}
      ${S.toast ? `<div class="c-toast" role="status" data-proto-id="companion-toast">${esc(S.toast)}</div>` : ""}
    `;
  }

  function handleAction(target, event) {
    const act = target.dataset.act;
    if (!act) return;

    if (act === "jump-route") {
      const route = target.dataset.route;
      if (route === "dark") {
        S.dark = !S.dark;
      } else {
        applyHash(route);
      }
      render();
      return;
    }

    if (act === "toggle-theme") {
      S.dark = !S.dark;
      render();
      return;
    }

    if (act === "nav-tab") {
      S.pairing.active = false;
      S.tab = target.dataset.tab;
      S.sheet = null;
      render();
      return;
    }

    if (act === "toggle-tablet-offline") {
      S.tablet.offline = !S.tablet.offline;
      showToast(S.tablet.offline ? "Tablet offline" : "Tablet back with Grace");
      render();
      return;
    }

    if (act === "call-her-phone") {
      showToast(`Dialing ${herPossessive()} phone`);
      render();
      return;
    }

    if (act === "start-pairing") {
      S.pairing.active = true;
      S.pairing.step = "InviteOpened";
      S.sheet = null;
      render();
      return;
    }

    if (act === "pair-step") {
      if (target.dataset.photo === "1") S.pairing.photoSaved = true;
      S.pairing.step = target.dataset.next || "NotificationsStep";
      render();
      return;
    }

    if (act === "pair-cancel") {
      S.pairing.active = false;
      render();
      return;
    }

    if (act === "pair-finish") {
      S.pairing.notificationsOn = target.dataset.alerts === "1";
      S.pairing.paired = true;
      S.pairing.active = false;
      appendAudit(ME, "Auth", `Paired with ${S.seniorName} as ${her()} (alerts ${S.pairing.notificationsOn ? "on" : "off"})`);
      showToast(`Paired with ${her()}`);
      render();
      return;
    }

    if (act === "set-calls-her") {
      S.callsHer = target.dataset.name || S.seniorName;
      appendAudit(ME, "Auth", `Updated companion display name to "${her()}"`);
      showToast(`Companion calls her ${her()}`);
      render();
      return;
    }

    if (act === "set-role") {
      const nextRole = target.dataset.role;
      if (COMPANION_ROLES.includes(nextRole)) {
        S.activeRole = nextRole;
        if (S.activeRole !== "Admin") {
          if (S.vaultSub === "passwords") S.vaultSub = "circle";
          if (S.sheet && S.sheet.type === "new-pw") S.sheet = null;
        }
        showToast(`Switched companion role to ${S.activeRole}`);
        render();
      }
      return;
    }

    if (act === "toggle-perm-see") {
      if (!REMOTE_CONTROL_ENABLED) return;
      const m = S.circle.find((x) => x.id === target.dataset.id);
      if (m) {
        m.canSeeScreen = !m.canSeeScreen;
        appendAudit(S.activeRole, "Auth", `${m.name}: Can see screen = ${String(m.canSeeScreen)}`);
        showToast(`${m.name}: Can see screen ${m.canSeeScreen ? "on" : "off"}`);
        render();
      }
      return;
    }

    if (act === "toggle-perm-control") {
      if (!REMOTE_CONTROL_ENABLED) return;
      const m = S.circle.find((x) => x.id === target.dataset.id);
      if (m) {
        m.canControlScreen = !m.canControlScreen;
        appendAudit(S.activeRole, "Auth", `${m.name}: Can control screen = ${String(m.canControlScreen)}`);
        showToast(`${m.name}: Can control screen ${m.canControlScreen ? "on" : "off"}`);
        render();
      }
      return;
    }

    if (act === "home-sub") {
      if (target.dataset.sub === "help" && !VIDEO_CALLING_ENABLED) return;
      S.homeSub = target.dataset.sub;
      render();
      return;
    }

    if (act === "open-mirror-now") {
      if (!REMOTE_CONTROL_ENABLED) return;
      S.tab = "home";
      S.homeSub = "help";
      S.remote.active = true;
      S.remote.biometricVerified = true;
      appendAudit(ME, "RemoteControl", "Launched Co-Pilot screen help from stuck-task nudge");
      showToast("Live Co-Pilot mirror started");
      render();
      return;
    }

    if (act === "dismiss-stuck") {
      S.tablet.stuckTask = "";
      showToast("Stuck-task nudge dismissed");
      render();
      return;
    }

    if (act === "open-sheet") {
      S.sheet = { type: target.dataset.sheet, id: target.dataset.id || null };
      render();
      return;
    }

    if (act === "close-sheet") {
      S.sheet = null;
      render();
      return;
    }

    if (act === "sheet-backdrop") {
      if (event.target === target) {
        S.sheet = null;
        render();
      }
      return;
    }

    if (act === "open-send-kind") {
      const kind = target.dataset.kind || "photos";
      const list = SEND_CHOICES[kind] || SEND_CHOICES.photos;
      S.sendDraft.kind = kind;
      S.sendDraft.pick = list[0].id;
      S.sheet = { type: "send-to-her", id: null };
      render();
      return;
    }

    if (act === "send-kind") {
      const kind = target.dataset.kind || "photos";
      const list = SEND_CHOICES[kind] || SEND_CHOICES.photos;
      S.sendDraft.kind = kind;
      S.sendDraft.pick = list[0].id;
      render();
      return;
    }

    if (act === "send-pick") {
      S.sendDraft.pick = target.dataset.pick;
      render();
      return;
    }

    if (act === "send-to-her-submit") {
      const captionInput = document.getElementById("sendCaptionInput");
      const caption = captionInput ? captionInput.value.trim() : S.sendDraft.caption;
      const list = SEND_CHOICES[S.sendDraft.kind || "photos"] || SEND_CHOICES.photos;
      const picked = list.find((p) => p.id === S.sendDraft.pick) || list[0];
      S.sentToHer.unshift({ id: `s${Date.now()}`, kind: picked.kind, label: picked.label, caption, time: "Just now" });
      S.sendDraft.caption = "";
      S.sheet = null;
      appendAudit(ME, "Phi", `Sent "${picked.label}" (${picked.kind}) to ${S.seniorName}'s tablet`);
      showToast(`Sent "${picked.label}" to ${herPossessive()} tablet`);
      render();
      return;
    }

    if (act === "cal-sim-import") {
      S.events.unshift({
        id: `ev${Date.now()}`,
        title: "Physical therapy session",
        day: "Fri, Dec 5",
        time: "10:00 AM – 11:00 AM",
        location: "Oakwood Rehab",
        transport: "Uber Health (WAV)",
        kind: "Appointment",
        by: "Google Sync",
        receipt: "Will tell Margaret",
        vetoed: false,
        deleted: false,
        deleteReason: "",
      });
      S.sheet = null;
      appendAudit("GoogleSync", "Phi", "Imported shared Google event (personal events isolated)");
      showToast("Imported shared Google Calendar event");
      render();
      return;
    }

    if (act === "cal-save-event") {
      const editId = target.dataset.id || "";
      const title = (document.getElementById("neTitle")?.value || "").trim() || "Shared Event";
      const day = (document.getElementById("neDay")?.value || "").trim() || "Wed, Dec 3";
      const time = (document.getElementById("neTime")?.value || "").trim() || "1:00 PM – 2:00 PM";
      const location = (document.getElementById("neLoc")?.value || "").trim() || "Home";
      const transport = document.getElementById("neTrans")?.value || "Susan drives";
      const tell = Boolean(document.getElementById("neTell")?.checked);
      if (editId) {
        const existing = S.events.find((x) => x.id === editId);
        if (existing) {
          Object.assign(existing, { title, day, time, location, transport });
          appendAudit(S.activeRole, "Phi", `Updated appointment "${title}"`);
          showToast(`Updated "${title}"`);
        }
      } else {
        S.events.unshift({
          id: `ev${Date.now()}`,
          title,
          day,
          time,
          location,
          transport,
          kind: "Appointment",
          by: ME,
          receipt: tell ? `Will tell ${S.seniorName}` : "On calendar only",
          vetoed: false,
          deleted: false,
          deleteReason: "",
        });
        appendAudit(S.activeRole, "Phi", `Added shared event "${title}"`);
        showToast(`Added "${title}" to ${herPossessive()} calendar`);
      }
      S.sheet = null;
      render();
      return;
    }

    if (act === "rem-save") {
      const editId = target.dataset.id || "";
      const title = (document.getElementById("nrTitle")?.value || "").trim();
      if (!title) { showToast("Enter a reminder title"); return; }
      const time = (document.getElementById("nrTime")?.value || "").trim() || "9:00 AM";
      const repeat = document.getElementById("nrRepeat")?.value || "Every day";
      const tellFamily = Boolean(document.getElementById("nrTell")?.checked);
      if (editId) {
        const existing = S.reminders.find((x) => x.id === editId);
        if (existing) Object.assign(existing, { title, time, repeat, tellFamily });
        showToast(`Updated reminder "${title}"`);
      } else {
        S.reminders.unshift({ id: `rem${Date.now()}`, title, time, repeat, status: "pending", tellFamily });
        showToast(`Added reminder "${title}"`);
      }
      S.sheet = null;
      render();
      return;
    }

    if (act === "rem-done") {
      const r = S.reminders.find((x) => x.id === target.dataset.id);
      if (r) { r.status = "done"; showToast(`Marked "${r.title}" done`); render(); }
      return;
    }

    if (act === "rem-skip") {
      const r = S.reminders.find((x) => x.id === target.dataset.id);
      if (r) { r.status = "skipped"; showToast(`Skipped "${r.title}" today`); render(); }
      return;
    }

    if (act === "rem-snooze") {
      const r = S.reminders.find((x) => x.id === target.dataset.id);
      if (r) { r.status = "snoozed"; showToast(`Snoozed "${r.title}" for 15 minutes`); render(); }
      return;
    }

    if (act === "rem-delete") {
      const r = S.reminders.find((x) => x.id === target.dataset.id);
      S.reminders = S.reminders.filter((x) => x.id !== target.dataset.id);
      if (r) showToast(`Deleted "${r.title}"`);
      render();
      return;
    }

    if (act === "set-tablet-text") {
      S.tabletSettings.textSize = target.dataset.size || "Normal";
      showToast(`Tablet text size: ${S.tabletSettings.textSize}`);
      render();
      return;
    }

    if (act === "tablet-vol") {
      const delta = Number(target.dataset.delta || 0);
      S.tabletSettings.volume = Math.max(0, Math.min(100, S.tabletSettings.volume + delta));
      showToast(`Tablet volume: ${S.tabletSettings.volume}%`);
      render();
      return;
    }

    if (act === "sim-veto") {
      const ev = S.events.find((x) => x.id === target.dataset.id);
      if (ev) {
        ev.vetoed = true;
        appendAudit("Margaret", "Phi", `Margaret vetoed "${ev.title}" ("Take it off")`);
        showToast(`Margaret took "${ev.title}" off her calendar`);
        render();
      }
      return;
    }

    if (act === "cal-delete-confirm") {
      const ev = S.events.find((x) => x.id === target.dataset.id);
      const reason = (document.getElementById("delReasonInput")?.value || "").trim();
      if (ev && ev.by !== ME && !reason) {
        showToast(`Reason required to delete ${ev.by}'s event`);
        render();
        return;
      }
      if (ev) {
        ev.deleted = true;
        ev.deleteReason = reason || `Removed by ${ME}`;
        S.sheet = null;
        appendAudit(ME, "Phi", `Deleted "${ev.title}" (${ev.deleteReason})`);
        showToast(`Deleted "${ev.title}"`);
        render();
      }
      return;
    }

    if (act === "services-sub") {
      S.servicesSub = target.dataset.sub;
      render();
      return;
    }

    if (act === "inspect-approval") {
      const ap = S.approvals.find((x) => x.id === target.dataset.id);
      if (ap) {
        ap.inspected = true;
        showToast(`Quote inspected — Approve enabled`);
        render();
      }
      return;
    }

    if (act === "approve-card") {
      const ap = S.approvals.find((x) => x.id === target.dataset.id);
      if (ap && (!ap.requireInspection || ap.inspected)) {
        ap.status = "approved";
        appendAudit(ME, "Phi", `Co-signed ${ap.title} (${ap.amount}); awaiting ${S.seniorName} final tap`);
        showToast(`Co-signed ${ap.amount} — waiting on ${herPossessive()} final tap`);
        render();
      }
      return;
    }

    if (act === "decline-card") {
      const ap = S.approvals.find((x) => x.id === target.dataset.id);
      if (ap) {
        ap.status = "declined";
        appendAudit(ME, "Phi", `Declined ${ap.title} (${ap.amount})`);
        showToast(`Declined ${ap.title}`);
        render();
      }
      return;
    }

    if (act === "dispatch-return") {
      const ap = S.approvals.find((x) => x.id === target.dataset.id);
      if (ap) {
        ap.returnDispatched = true;
        appendAudit("ConciergeAgent", "Phi", "Dispatched WAV return leg (zero PHI to driver)");
        showToast("WAV return ride dispatched · ETA 6 min");
        render();
      }
      return;
    }

    if (act === "set-care-mode") {
      S.careMode = target.dataset.mode;
      appendAudit(ME, "Auth", `CarePlanMode changed to ${S.careMode} (${careModeLabel(S.careMode)})`);
      showToast(`Care plan: ${careModeLabel(S.careMode)}`);
      render();
      return;
    }

    if (act === "toggle-quiet") {
      S.quietHours = !S.quietHours;
      showToast(`Quiet hours ${S.quietHours ? "on" : "off"}`);
      render();
      return;
    }

    if (act === "remote-mode") {
      if (!REMOTE_CONTROL_ENABLED) return;
      S.remote.mode = target.dataset.mode;
      render();
      return;
    }

    if (act === "rc-action") {
      if (!REMOTE_CONTROL_ENABLED) return;
      S.remote.rcAction = target.dataset.rc || "tap";
      S.remote.lastCommand = `Mode: ${S.remote.rcAction}`;
      render();
      return;
    }

    if (act === "rc-zoom") {
      if (!REMOTE_CONTROL_ENABLED) return;
      S.remote.zoom = S.remote.zoom === "zoom" ? "fit" : "zoom";
      render();
      return;
    }

    if (act === "rc-scroll") {
      if (!REMOTE_CONTROL_ENABLED || !S.remote.active || S.remote.flagSecure) return;
      const dir = target.dataset.dir === "up" ? "up" : "down";
      S.remote.lastCommand = `Scroll ${dir}`;
      appendAudit(ME, "RemoteControl", `Sent Scroll(${dir}) to live tablet mirror`);
      showToast(`Scrolled tablet ${dir}`);
      render();
      return;
    }

    if (act === "rc-key") {
      if (!REMOTE_CONTROL_ENABLED || !S.remote.active || S.remote.flagSecure) return;
      const key = target.dataset.key || "Back";
      S.remote.lastCommand = `Key: ${key}`;
      appendAudit(ME, "RemoteControl", `Sent PressKey(${key}) to live tablet mirror`);
      showToast(`Pressed ${key} on tablet`);
      render();
      return;
    }

    if (act === "rc-type") {
      if (!REMOTE_CONTROL_ENABLED || !S.remote.active || S.remote.flagSecure) return;
      const input = document.getElementById("rcTypeInput");
      const text = (input ? input.value : S.remote.typeDraft).trim();
      if (!text) return;
      S.remote.typeDraft = "";
      S.remote.lastCommand = `Typed text`;
      appendAudit(ME, "RemoteControl", "Sent TypeText to non-secret field on live mirror");
      showToast("Typed text to tablet");
      render();
      return;
    }

    if (act === "remote-start") {
      if (!REMOTE_CONTROL_ENABLED) return;
      S.remote.active = true;
      appendAudit(ME, "RemoteControl", `Started ${S.remote.mode} live tablet mirror`);
      showToast(`Remote mirror active (${S.remote.mode})`);
      render();
      return;
    }

    if (act === "remote-stop") {
      S.remote.active = false;
      S.remote.flagSecure = false;
      appendAudit(ME, "RemoteControl", "Stopped remote screen sharing via kill switch");
      showToast("Screen sharing stopped");
      render();
      return;
    }

    if (act === "toggle-flag-secure") {
      if (!REMOTE_CONTROL_ENABLED) return;
      S.remote.flagSecure = !S.remote.flagSecure;
      S.remote.surface = S.remote.flagSecure ? "Passwords (FLAG_SECURE)" : "Chase — Pay Bill";
      if (S.remote.flagSecure) {
        appendAudit("DeviceHost", "RemoteControl", "Hardware FLAG_SECURE blacked out remote mirror & blocked input");
        showToast("FLAG_SECURE blackout engaged");
      } else {
        showToast("Returned to bill payment screen");
      }
      render();
      return;
    }

    if (act === "mirror-point") {
      if (!REMOTE_CONTROL_ENABLED) return;
      if (!S.remote.active) S.remote.active = true;
      if (S.remote.flagSecure) {
        showToast("Input blocked while FLAG_SECURE is active");
        render();
        return;
      }
      const rect = target.getBoundingClientRect();
      const x = Math.max(8, Math.min(92, Math.round(((event.clientX - rect.left) / rect.width) * 100)));
      const y = Math.max(10, Math.min(90, Math.round(((event.clientY - rect.top) / rect.height) * 100)));
      S.remote.pointerX = x;
      S.remote.pointerY = y;
      S.remote.lastCommand = S.remote.rcAction === "longpress" ? "Long-press" : S.remote.rcAction === "drag" ? "Drag" : "Tap";
      render();
      return;
    }

    if (act === "call-start") {
      if (!VIDEO_CALLING_ENABLED) return;
      S.call.phase = "Active";
      const mode = target.dataset.mode;
      S.call.captions.push({ who: ME, text: mode === "DropIn" ? `Drop-in connected — hi ${her()}!` : "Video call connected." });
      appendAudit(ME, "Phi", `Started trusted family ${mode} call`);
      showToast(`${mode} call active`);
      render();
      return;
    }

    if (act === "call-send-rtt") {
      const rttInput = document.getElementById("rttInput");
      const text = (rttInput ? rttInput.value : S.call.rttDraft).trim();
      if (text) {
        S.call.captions.push({ who: `${ME} (RTT)`, text });
        S.call.rttDraft = "";
        render();
      }
      return;
    }

    if (act === "call-fold-screen") {
      if (!REMOTE_CONTROL_ENABLED) return;
      S.call.foldedScreenHelp = true;
      S.remote.active = true;
      S.remote.mode = "CoPilotPointer";
      appendAudit(ME, "RemoteControl", "Folded active family video call into Co-Pilot Screen Help");
      showToast("Folded video call into Co-Pilot Screen Help");
      render();
      return;
    }

    if (act === "call-end") {
      S.call.phase = "Idle";
      S.call.foldedScreenHelp = false;
      showToast("Family call ended");
      render();
      return;
    }

    if (act === "vault-lock") {
      S.vaultUnlocked = false;
      render();
      return;
    }

    if (act === "vault-unlock") {
      S.vaultUnlocked = true;
      appendAudit(ME, "Auth", "Household Vault unlocked via Face ID + attestation");
      showToast("Vault unlocked");
      render();
      return;
    }

    if (act === "vault-sub") {
      if (target.dataset.sub === "passwords" && S.activeRole !== "Admin") return;
      S.vaultSub = target.dataset.sub;
      render();
      return;
    }

    if (act === "toggle-vault-mode") {
      if (S.activeRole !== "Admin") return;
      S.vaultMode = S.vaultMode === "SeniorAutofillOnly" ? "SeniorFull" : "SeniorAutofillOnly";
      appendAudit(ME, "Vault", `Switched senior VaultMode to ${S.vaultMode}`);
      showToast(`VaultMode: ${S.vaultMode}`);
      render();
      return;
    }

    if (act === "rotate-pw") {
      if (S.activeRole !== "Admin") return;
      const pw = S.passwords.find((x) => x.id === target.dataset.id);
      if (pw) {
        pw.needsRotation = false;
        appendAudit(ME, "Vault", `Confirmed password rotation for ${pw.title}`);
        showToast(`${pw.title} marked rotated`);
        render();
      }
      return;
    }

    if (act === "pw-save") {
      if (S.activeRole !== "Admin") return;
      const title = (document.getElementById("npTitle")?.value || "").trim() || "New Login";
      const user = (document.getElementById("npUser")?.value || "").trim() || "margaret.h@mail.com";
      S.passwords.unshift({ id: `pw${Date.now()}`, title, subtitle: user, autofillOnly: true, needsRotation: false });
      S.sheet = null;
      appendAudit(ME, "Vault", `Added E2EE login "${title}" (Epoch #${S.kekEpoch}, 0 plaintext logged)`);
      showToast(`Encrypted "${title}" to Household Vault`);
      render();
      return;
    }

    if (act === "exec-rec-start") {
      S.executorRecovery = "DelayActive";
      appendAudit(ME, "Vault", "Initiated 72h 2-of-2 Shamir Executor Vault Recovery");
      showToast("72h Executor Recovery started (vetoable)");
      render();
      return;
    }

    if (act === "exec-rec-veto") {
      S.executorRecovery = "Idle";
      appendAudit("Margaret", "Vault", "Active VETO cancelled Executor Vault Recovery");
      showToast("Executor Vault Recovery vetoed");
      render();
      return;
    }

    if (act === "doc-scope") {
      const doc = S.documents.find((d) => d.id === target.dataset.id);
      const scope = target.dataset.scope;
      if (doc && scope && Object.hasOwn(doc.scopes, scope)) {
        doc.scopes[scope] = !doc.scopes[scope];
        appendAudit(ME, "Phi", `Updated ${doc.title} scope ${scope}=${String(doc.scopes[scope])}`);
        render();
      }
      return;
    }

    if (act === "sim-quarantine") {
      S.documents.unshift({
        id: `dq${Date.now()}`,
        title: "Scanned Envelope (Checking Password)",
        subtitle: "Blocked pre-index by secret scanner",
        quarantined: true,
        scopes: { seniorVisible: false, graceRag: false, outboundCalls: false, highSensitivity: true },
      });
      appendAudit("DeviceHost", "Vault", "Quarantined scanned envelope containing password pre-index");
      showToast("Secret scanner quarantined password note");
      render();
      return;
    }

    if (act === "revoke-member") {
      const member = S.circle.find((m) => m.id === target.dataset.id);
      if (member) {
        member.status = "Revoked";
        S.kekEpoch += 1;
        S.passwords.forEach((p) => { p.needsRotation = true; });
        appendAudit(ME, "Vault", `Revoked ${member.name} · rotated KEK Epoch #${S.kekEpoch}`);
        showToast(`Revoked ${member.name} · KEK Epoch #${S.kekEpoch}`);
        render();
      }
      return;
    }

    if (act === "invite-save") {
      const name = (document.getElementById("invName")?.value || "").trim() || "New Member";
      const role = document.getElementById("invRole")?.value || "FamilyMember";
      S.circle.push({ id: `c${Date.now()}`, name, role, relation: "Invited", status: "Active", avatar: "a6", canSeeScreen: false, canControlScreen: false });
      S.sheet = null;
      appendAudit(ME, "Auth", `Invited ${name} (${role}) to Care Circle`);
      showToast(`Invited ${name} to Care Circle`);
      render();
    }
  }

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-act]") : null;
    if (target) {
      handleAction(target, event);
    }
  });

  document.addEventListener("input", (event) => {
    const el = event.target;
    if (!(el instanceof HTMLInputElement)) return;
    if (el.id === "calSearchInput") {
      const selStart = el.selectionStart ?? el.value.length;
      const selEnd = el.selectionEnd ?? el.value.length;
      const scrollTop = document.getElementById("phoneScroll")?.scrollTop ?? 0;
      S.calSearch = el.value;
      render();
      const restoredScroll = document.getElementById("phoneScroll");
      if (restoredScroll) restoredScroll.scrollTop = scrollTop;
      const restored = document.getElementById("calSearchInput");
      if (restored) {
        restored.focus();
        restored.setSelectionRange(selStart, selEnd);
      }
    } else if (el.id === "rttInput") {
      S.call.rttDraft = el.value;
    } else if (el.id === "rcTypeInput") {
      S.remote.typeDraft = el.value;
    } else if (el.id === "callsHerCustomInput") {
      S.callsHerCustom = el.value;
    } else if (el.id === "sendCaptionInput") {
      S.sendDraft.caption = el.value;
    } else if (el.id === "tabletHomeAddr") {
      S.tabletSettings.homeAddress = el.value;
    }
  });

  document.getElementById("themeToggle")?.addEventListener("click", () => {
    S.dark = !S.dark;
    render();
  });

  document.getElementById("resetCompanion")?.addEventListener("click", () => {
    const dark = S.dark;
    S = createInitialState();
    S.dark = dark;
    showToast("Companion state reset");
    render();
  });

  window.addEventListener("hashchange", () => {
    applyHash(window.location.hash);
    render();
  });

  applyHash(window.location.hash);
  render();
})();
