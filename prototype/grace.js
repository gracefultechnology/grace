(() => {
  "use strict";

  const ICONS = {
    home: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/></svg>',
    settings: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    wifi: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/></svg>',
    wifiOff: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/></svg>',
    volume: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    volumeOff: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>',
    mail: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
    calendar: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    globe: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
    folder: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>',
    key: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>',
    sparkle: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 14.8 9.2 22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8L12 2z"/></svg>',
    mic: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
    micOff: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"/><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/><path d="M5 10v2a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
    send: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>',
    close: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    forward: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
    reload: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>',
    lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    shield: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    alert: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><circle cx="12" cy="17" r=".8" fill="currentColor"/></svg>',
    check: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    plus: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    trash: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>',
    reply: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>',
    search: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
    bell: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    paperclip: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
    file: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/></svg>',
    eye: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
    sun: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    moon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
    expand: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
    collapse: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>',
    pause: '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1.5"/><rect x="14" y="4" width="4" height="16" rx="1.5"/></svg>',
    play: '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    download: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    user: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/></svg>',
    info: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><circle cx="12" cy="8" r=".8" fill="currentColor"/></svg>',
    text: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M4 7V4h16v3M9 20h6M12 4v16"/></svg>',
    copy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    share: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>',
    camera: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  };

  function photoArt(kind) {
    const scenes = {
      lake: '<svg viewBox="0 0 400 300" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sk1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#8ec5fc"/><stop offset="100%" stop-color="#e0f2fe"/></linearGradient><linearGradient id="wt1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#60a5fa"/><stop offset="100%" stop-color="#2563eb"/></linearGradient></defs><rect width="400" height="180" fill="url(#sk1)"/><circle cx="315" cy="58" r="28" fill="#fef08a"/><path d="M0 165 Q90 95 190 155 T400 140 L400 185 L0 185 Z" fill="#4d7c59"/><path d="M120 170 Q240 108 400 160 L400 185 L120 185 Z" fill="#3b6e4c"/><rect y="180" width="400" height="120" fill="url(#wt1)"/><path d="M40 218 Q120 210 200 218 T360 218" stroke="rgba(255,255,255,.45)" stroke-width="4" fill="none"/><path d="M90 250 Q170 244 260 250" stroke="rgba(255,255,255,.35)" stroke-width="3" fill="none"/><path d="M148 184 L214 184 L204 202 L158 202 Z" fill="#f97316"/><path d="M180 140 L180 184 L212 174 Z" fill="#fff"/></svg>',
      dahlias: '<svg viewBox="0 0 400 300" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"><rect width="400" height="300" fill="#1e3a2f"/><circle cx="135" cy="140" r="62" fill="#f43f5e"/><circle cx="135" cy="140" r="42" fill="#fb7185"/><circle cx="135" cy="140" r="18" fill="#fde047"/><circle cx="268" cy="120" r="54" fill="#c084fc"/><circle cx="268" cy="120" r="34" fill="#e9d5ff"/><circle cx="268" cy="120" r="14" fill="#facc15"/><circle cx="235" cy="215" r="46" fill="#fb923c"/><circle cx="235" cy="215" r="28" fill="#fed7aa"/><circle cx="235" cy="215" r="12" fill="#fef08a"/></svg>',
      pancakes: '<svg viewBox="0 0 400 300" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"><rect width="400" height="300" fill="#fef3c7"/><ellipse cx="200" cy="222" rx="132" ry="34" fill="#fff" stroke="#e5e7eb" stroke-width="4"/><ellipse cx="200" cy="204" rx="94" ry="26" fill="#d97706"/><ellipse cx="200" cy="182" rx="92" ry="25" fill="#f59e0b"/><ellipse cx="200" cy="160" rx="88" ry="24" fill="#fbbf24"/><rect x="184" y="138" width="32" height="16" rx="4" fill="#fef08a"/><circle cx="165" cy="152" r="9" fill="#312e81"/><circle cx="230" cy="155" r="9" fill="#312e81"/><circle cx="212" cy="142" r="8" fill="#dc2626"/></svg>',
      autumn: '<svg viewBox="0 0 400 300" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="au1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fde68a"/><stop offset="100%" stop-color="#fed7aa"/></linearGradient></defs><rect width="400" height="300" fill="url(#au1)"/><path d="M160 300 L195 165 L212 165 L258 300 Z" fill="#92400e" opacity=".45"/><circle cx="105" cy="112" r="72" fill="#ea580c"/><circle cx="295" cy="106" r="76" fill="#dc2626"/><circle cx="200" cy="92" r="64" fill="#f59e0b"/><rect x="96" y="164" width="18" height="136" fill="#78350f"/><rect x="286" y="160" width="20" height="140" fill="#78350f"/></svg>',
      bread: '<svg viewBox="0 0 400 300" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"><rect width="400" height="300" fill="#f5e6d3"/><rect x="44" y="180" width="312" height="72" rx="16" fill="#a16207"/><path d="M88 192 C88 102 312 102 312 192 Z" fill="#b45309"/><path d="M126 144 Q164 128 196 146" stroke="#fef3c7" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M210 144 Q246 128 278 148" stroke="#fef3c7" stroke-width="5" fill="none" stroke-linecap="round"/></svg>',
      harbor: '<svg viewBox="0 0 400 300" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="hb1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6366f1"/><stop offset="55%" stop-color="#f472b6"/><stop offset="100%" stop-color="#fb923c"/></linearGradient></defs><rect width="400" height="190" fill="url(#hb1)"/><circle cx="200" cy="166" r="42" fill="#fef08a"/><rect y="190" width="400" height="110" fill="#312e81"/><rect x="165" y="196" width="70" height="8" rx="4" fill="#fde047" opacity=".75"/><rect x="148" y="214" width="104" height="6" rx="3" fill="#fb923c" opacity=".6"/><path d="M0 190 L80 156 L130 190 Z" fill="#1e1b4b"/><path d="M290 190 L355 152 L400 190 Z" fill="#1e1b4b"/></svg>',
    };
    return scenes[kind] || scenes.lake;
  }

  function esc(s) {
    return String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  const CONTACTS = [
    { name: "Susan Miller", email: "susan.miller@example.com", initials: "SM", color: "var(--avatar-1)" },
    { name: "David Chen", email: "david.chen@example.com", initials: "DC", color: "var(--avatar-2)" },
    { name: "Dr. Priya Patel", email: "clinic@oakridgefamily.example", initials: "PP", color: "var(--avatar-3)" },
    { name: "Hannah Brooks", email: "hannah.brooks@example.com", initials: "HB", color: "var(--avatar-5)" },
  ];

  const INITIAL_EMAILS = [
    {
      id: "m1", account: "gmail", folder: "inbox", unread: true, answered: false, scam: false, bill: false,
      from: "Susan Miller", email: "susan.miller@example.com", initials: "SM", color: "var(--avatar-1)",
      subject: "Photos from the lake this weekend", time: "9:14 AM",
      preview: "We had the best afternoon out on the water. I attached three photos for you!",
      body: "Hi!\n\nWe had the best afternoon out on the water with the kids. Leo caught his very first sunfish and insisted we send you a picture right away.\n\nLet me know if Thursday tea still works for you.\n\nLove,\nSusan",
      photos: [
        { id: "ep1", title: "Grandkids at the Lake", art: "lake", saved: false },
        { id: "ep2", title: "Garden Dahlias", art: "dahlias", saved: false },
        { id: "ep3", title: "Sunday Pancakes", art: "pancakes", saved: false },
      ],
      pdfs: [],
    },
    {
      id: "m2", account: "gmail", folder: "inbox", unread: true, answered: false, scam: false, bill: true,
      from: "Pacific Electric", email: "billing@pacificelectric.example", initials: "PE", color: "var(--avatar-2)",
      subject: "Your November electric bill is ready — $142.80", time: "8:05 AM",
      preview: "Statement #PE-88412 for $142.80 is due Friday, November 15.",
      body: "Hello,\n\nYour monthly electric statement is ready to view.\n\nAmount due: $142.80\nDue date: Friday, November 15\nAccount ending in: 4821\n\nYou can review and pay your statement online through Chase Bill Pay or Pacific Electric.",
      billInfo: { biller: "Pacific Electric", amount: "$142.80", due: "Fri, Nov 15", account: "Checking ••4821", ref: "PE-88412" },
      photos: [],
      pdfs: [{ id: "pdf-bill", title: "Pacific_Electric_Nov_Statement.pdf", pages: 2, saved: false }],
    },
    {
      id: "m3", account: "outlook", folder: "inbox", unread: false, answered: true, scam: false, bill: false,
      from: "Oakridge Family Clinic", email: "appointments@oakridgefamily.example", initials: "OC", color: "var(--avatar-3)",
      subject: "Visit summary & forms for Dr. Patel", time: "Yesterday",
      preview: "Please review the attached wellness visit guide before your 10:30 AM appointment.",
      body: "Hello,\n\nWe look forward to seeing you tomorrow at 10:30 AM with Dr. Priya Patel at Oakridge Family Clinic, Suite 210.\n\nPlease review the attached 3-page visit guide. No fasting is needed.",
      photos: [],
      pdfs: [{ id: "pdf-clinic", title: "Dr_Patel_Visit_Guide.pdf", pages: 3, saved: true }],
    },
    {
      id: "m4", account: "gmail", folder: "inbox", unread: false, answered: false, scam: true, bill: false,
      from: "Account Security Desk", email: "urgent-verify@prize-claim-notice.invalid", initials: "AS", color: "var(--avatar-5)",
      subject: "URGENT: Confirm your bank card within 2 hours", time: "Yesterday",
      preview: "Tap this link immediately to avoid suspension of your checking account.",
      body: "Dear Customer,\n\nYour account will be locked unless you verify your PIN and routing number immediately using the link below.",
      scamLink: "https://prize-claim-notice.invalid/verify-card",
      photos: [],
      pdfs: [],
    },
    {
      id: "m5", account: "gmail", folder: "sent", unread: false, answered: false, scam: false, bill: false, selfSent: true,
      from: "Me", email: "eleanor.home@example.com", initials: "ME", color: "var(--avatar-6)",
      subject: "Re: Visit summary & forms for Dr. Patel", time: "Yesterday",
      preview: "Thank you, I will see Dr. Patel at 10:30 AM tomorrow.",
      body: "Thank you, I will see Dr. Patel at 10:30 AM tomorrow.",
      photos: [],
      pdfs: [],
    },
    {
      id: "m6", account: "gmail", folder: "drafts", unread: false, answered: false, scam: false, bill: false,
      from: "Draft to Hannah Brooks", email: "hannah.brooks@example.com", initials: "HB", color: "var(--avatar-5)",
      subject: "Thanksgiving pie recipe", time: "Nov 11",
      preview: "Here is the apple crisp topping I promised to send over…",
      body: "Hi Hannah,\n\nHere is the apple crisp topping I promised to send over.",
      photos: [],
      pdfs: [],
    },
    {
      id: "m7", account: "gmail", folder: "trash", unread: false, answered: false, scam: false, bill: false, prevFolder: "inbox",
      from: "Neighborhood Hardware", email: "offers@hardware.example", initials: "NH", color: "var(--avatar-4)",
      subject: "Weekend garden bulb sale", time: "Nov 9",
      preview: "Tulip and daffodil bulbs 20% off through Sunday.",
      body: "Stop by Neighborhood Hardware this weekend for 20% off autumn bulbs.",
      photos: [],
      pdfs: [],
    },
  ];

  const INITIAL_EVENTS = [
    {
      id: "ev1", dayOffset: 0, dateLabel: "Today", time: "2:00 PM", durationMin: 60,
      title: "Book Club at Elm Library", where: "Elm Street Public Library", who: "Hannah Brooks",
      account: "On this tablet", repeat: "Every month", remind: "1 hour before", important: false, dueReminder: false,
      note: "Chapters 8 through 12.",
    },
    {
      id: "ev2", dayOffset: 1, dateLabel: "Tomorrow", time: "10:30 AM", durationMin: 45,
      title: "Dr. Patel — Annual Checkup", where: "Oakridge Family Clinic, Suite 210", who: "Dr. Priya Patel",
      account: "Gmail", repeat: "Never", remind: "Day before", important: true, dueReminder: true,
      note: "Bring medication list. No fasting needed.",
    },
    {
      id: "ev3", dayOffset: 2, dateLabel: "Fri, Nov 15", time: "9:00 AM", durationMin: 30,
      title: "Pacific Electric Bill Due — $142.80", where: "Chase Bill Pay", who: "Pacific Electric",
      account: "Gmail", repeat: "Every month", remind: "Day before", important: true, dueReminder: false, isBill: true,
      note: "Statement #PE-88412 · Account ••4821.",
    },
    {
      id: "ev4", dayOffset: 3, dateLabel: "Sat, Nov 16", time: "3:30 PM", durationMin: 90,
      title: "Tea with Susan", where: "418 Maple Avenue", who: "Susan Miller",
      account: "On this tablet", repeat: "Never", remind: "1 hour before", important: false, dueReminder: false,
      note: "Look through lake photos together.",
    },
  ];

  const INITIAL_PHOTOS = [
    { id: "p1", title: "Grandkids at the Lake", date: "Nov 13", art: "lake" },
    { id: "p2", title: "Garden Dahlias", date: "Nov 10", art: "dahlias" },
    { id: "p3", title: "Sunday Pancakes", date: "Nov 8", art: "pancakes" },
    { id: "p4", title: "Autumn Maple Walk", date: "Nov 4", art: "autumn" },
    { id: "p5", title: "Baking Sourdough", date: "Nov 1", art: "bread" },
    { id: "p6", title: "Harbor Sunset", date: "Oct 28", art: "harbor" },
  ];

  const INITIAL_DOCS = [
    { id: "d1", title: "Dr_Patel_Visit_Guide.pdf", date: "Nov 12", pages: 3 },
    { id: "d2", title: "Pacific_Electric_Oct_Receipt.pdf", date: "Oct 15", pages: 2 },
    { id: "d3", title: "Library_Autumn_Schedule.pdf", date: "Oct 4", pages: 4 },
  ];

  const INITIAL_PASSWORDS = [
    { id: "pw1", site: "Chase Bill Pay", origin: "chase.example", user: "eleanor.home@example.com", secret: "Maple-Harbor-4821!", updated: "Oct 12" },
    { id: "pw2", site: "Oakridge Patient Portal", origin: "oakridgefamily.example", user: "eleanor.home@example.com", secret: "Clinic-Sun-904!", updated: "Sep 28" },
    { id: "pw3", site: "Elm Public Library", origin: "elmlibrary.example", user: "Card 29018442", secret: "Autumn-Read-55", updated: "Aug 14" },
  ];

  const INITIAL_NETWORKS = [
    { ssid: "Home-WiFi-5G", remembered: true, connected: true, secure: true, bars: 3, captive: false },
    { ssid: "MapleGuest", remembered: true, connected: false, secure: true, bars: 2, captive: false },
    { ssid: "ElmLibrary-Public", remembered: false, connected: false, secure: false, bars: 3, captive: true },
    { ssid: "Neighbors-Mesh", remembered: false, connected: false, secure: true, bars: 2, captive: false },
    { ssid: "Oakridge-Clinic-Guest", remembered: false, connected: false, secure: true, bars: 1, captive: true },
  ];

  const SETUP_STEPS = [
    { n: 1, key: "WifiStep", title: "Connect to Wi-Fi", prompt: "First, let’s connect your tablet to Wi-Fi so I can help with email, websites, and voice.", skippable: true, cost: "Skipping leaves internet and voice off until you connect in Settings." },
    { n: 2, key: "AccountStep", title: "Sign in to Grace", prompt: "Sign in to your Grace account. I can read your email and calendar when you ask — I never send mail or change your calendar unless you say yes.", skippable: true, cost: "You can carry on setting up later from Home." },
    { n: 3, key: "NameStep", title: "What should I call you?", prompt: "Tell me the name you’d like to see on your Home screen. You can change or remove it any time in Settings.", skippable: true, cost: "Skipping keeps your Home greeting without a name." },
    { n: 4, key: "PaceStep", title: "Choose Grace’s speaking speed", prompt: "Try each speed so I sound comfortable to listen to.", skippable: true, cost: "Keeps Normal speaking speed." },
    { n: 5, key: "TextSizeStep", title: "Choose your text size", prompt: "Pick the text size that is easiest to read. Everything on the tablet adjusts right away.", skippable: true, cost: "Keeps Normal (100%) text size." },
    { n: 6, key: "ExplainStep", title: "How Grace works", prompt: "Tap Ask Grace or say “Hey Grace” anytime you want a hand — when you talk to Grace, your voice goes to Grace’s cloud service to be understood.", skippable: false, cost: "" },
    { n: 7, key: "TalkStep", title: "Try talking to Grace", prompt: "Tap the highlighted Talk button below to try speaking to me.", skippable: true, cost: "You can always type instead of talking." },
    { n: 8, key: "TypeStep", title: "Try typing to Grace", prompt: "You can also type any time. Tap the highlighted text box below.", skippable: true, cost: "You can type whenever you like." },
    { n: 9, key: "CloseStep", title: "Closing Grace", prompt: "When you want the full screen back, tap the highlighted Close button at the top right.", skippable: true, cost: "Close is always in the top right of Grace’s window." },
    { n: 10, key: "ReopenStep", title: "Bringing Grace back", prompt: "Great! Now tap the highlighted Ask Grace button on the left rail to finish set-up.", skippable: true, cost: "Ask Grace is always at the top of the left rail." },
  ];

  const state = {
    // Prototype toolbar state
    barCollapsed: false,
    darkTheme: false,
    scenario: "happy", // happy | empty | offline | loading | error

    // Device shell & readiness
    readiness: "Ready", // Ready | Starting | StartupFailed | Sleeping
    surface: "Home", // Home | Calendar | Email | Browser | Files | Passwords | DeviceSettings | Setup
    returnSurface: "Home",
    homePage: 0, // 0=MainCards, 1=FilesCard, 2=PasswordsCard
    railPopover: null, // null | WifiPopover | VolumePopover
    online: true,
    connectivity: "Online", // Online | Offline | CaptivePortal | WrongPassword
    battery: 88,

    // Preferences
    textSize: 100, // 90 | 100 | 115 | 130
    prevTextSize: null,
    brightness: 100, // 20..100
    nightDimming: false,
    volume: 70, // 0..100
    muted: false,
    voiceOutput: true,
    pace: "Normal", // Slower | Normal | Faster
    wakeEnabled: true,
    wakeUnavailable: false,
    wakePhase: "Dormant", // Dormant | AwaitingSpeech | SilenceNotice
    prefSaveFailed: false,

    // Grace account & Setup
    graceSignedIn: true,
    gracePlan: "PlanActive", // PlanActive | PlanInactive | PlanInactiveManaged
    setupStep: 1,
    setupClosedWindow: false,
    setupEndFailed: false,
    signInCode: "482-917",

    // Saved Details / Personal Memory (Name fact governs greeting — omitted when unset/deleted)
    savedDetails: [
      { id: "sd1", kind: "Name", label: "Name", value: "Eleanor", scope: "Tablet" },
      { id: "sd2", kind: "ContactEmail", label: "Email address", value: "eleanor.home@example.com", scope: "Tablet" },
      { id: "sd3", kind: "Phone", label: "Phone number", value: "(503) 555-0148", scope: "Tablet" },
      { id: "sd4", kind: "Address", label: "Home address", value: "418 Maple Avenue, Portland, OR", scope: "Tablet" },
      { id: "sd5", kind: "ProviderAssociation", label: "Electric utility", value: "Pacific Electric · Account ••4821", scope: "chase.example" },
    ],

    // Grace Assistant & Conversation
    gracePresentation: "Closed", // Closed | Compact | Expanded
    graceReopenExpanded: true,
    graceVoiceMenuOpen: false,
    voiceDisclosureAccepted: false,
    micOn: false,
    turn: "Ready", // Ready | Listening | Thinking | Speaking | Paused
    speechPausedWord: false,
    speechFailure: null, // null | NoInternet | SignedOut | NoAllowance | ServiceBusy | MicrophoneProblem | WebsiteMicrophone | CannotPlay
    websiteKeyboard: false,
    draftText: "",
    graceScrollUp: false,
    messages: [
      { author: "Grace", text: "Good morning. What can I help with today?" },
    ],
    chips: [
      { label: "Pay my electric bill", action: "startBillPay" },
      { label: "Add an appointment", action: "proposeCalendar" },
      { label: "Find a photo", action: "findPhoto" },
    ],

    // Commitment / Bill Pay Walkthrough State
    taskActive: false,
    commitmentStage: "None", // None | ConfirmFacts | FillOffer | Review | Outcome
    commitmentOutcome: "Scheduled", // Scheduled | Pending | Accepted | Completed | VerifiedFailure | Unknown | Returned
    commitmentStale: false,
    guideTarget: null, // { id, label, done }

    // Email state
    emailAccounts: [
      { id: "gmail", name: "Gmail", address: "eleanor.home@example.com", color: "var(--primary)", emailOn: true, calOn: true, contactsOn: true, needsSignIn: false, syncing: false },
      { id: "outlook", name: "Outlook", address: "eleanor@outlook.example", color: "var(--info)", emailOn: true, calOn: false, contactsOn: true, needsSignIn: false, syncing: false },
    ],
    emails: INITIAL_EMAILS.map((m) => ({ ...m, photos: m.photos.map((p) => ({ ...p })), pdfs: m.pdfs.map((p) => ({ ...p })) })),
    outbox: [],
    mailFolder: "inbox", // inbox | gmail | outlook | sent | drafts | outbox | trash
    mailSearch: "",
    selectedMailId: null,
    mailCompose: null, // null | { step: "picker"|"editor", to, cc, bcc, showCopies, from, subject, body, attachments, replyId }
    mailLoading: false,
    mailError: false,
    mailHighlightSave: false,

    // Calendar state
    events: INITIAL_EVENTS.map((e) => ({ ...e })),
    calView: "week", // week | month
    calSelectedDay: 0, // 0..6 relative to today
    calSelectedEventId: null,
    calDraftProposal: null, // null | { title, dayOffset, dateLabel, time, where, account }
    calConfirmedId: null,
    calForm: null, // null | { id?, title, dayOffset, time, where, repeat, remind, important, picker: null|"day"|"time", saving, error }
    calBannerDismissed: false,
    calDeleteDialogId: null,

    // Browser state
    tabs: [
      { id: "t1", title: "New Tab", url: "", page: "newtab", secure: false, status: "Blank", privateTab: false, siteStep: "signin" },
    ],
    activeTabId: "t1",
    addressDraft: "",
    editingAddress: false,
    addressNotice: "",
    recentSites: [
      { title: "Chase Bill Pay", url: "https://chase.example/billpay", page: "chase", short: "CB", color: "var(--site-brand)" },
      { title: "Oakridge Clinic", url: "https://oakridgefamily.example/portal", page: "clinic", short: "OC", color: "var(--avatar-3)" },
      { title: "Practice Page", url: "https://practice.grace.example", page: "practice", short: "GP", color: "var(--lavender)" },
    ],
    clearRecentConfirm: false,
    browserReadAllowed: true,
    signInHelpOpen: false,
    watchInboxActive: false,
    downloads: [], // { name, status: "Saving"|"Saved"|"SaveFailed" }

    // Website Request Dialog (holds Grace tasks & notices while open)
    websiteRequest: null, // null | { type: "alert"|"confirm"|"prompt"|"leave"|"download"|"file"|"permission"|"otherApp"|"refusedLink"|"blockedSignIn", ... }

    // Files state
    filesTab: "photos", // photos | docs
    photos: INITIAL_PHOTOS.map((p) => ({ ...p })),
    docs: INITIAL_DOCS.map((d) => ({ ...d })),
    filesHighlightId: null,
    filesLoading: false,
    filesError: false,

    // Viewers
    photoViewer: null, // null | { source: "email"|"files", items, index }
    pdfViewer: null, // null | { title, pages, page, canSave, saved }

    // Passwords Vault state
    passwordsMode: "OpenVault", // OpenVault | LockedVault | UnavailableVault
    passwords: INITIAL_PASSWORDS.map((p) => ({ ...p })),
    passwordSearch: "",
    revealedPasswordIds: {},
    passwordFormOpen: false,
    passwordBackupEnabled: true,
    passwordBackupModal: false,

    // Settings state
    settingsPage: "text", // text | brightness | voice | wifi | accounts | account | privacy
    wifiNetworks: INITIAL_NETWORKS.map((n) => ({ ...n })),
    wifiShowAll: false,
    wifiJoinTarget: null, // null | { ssid, showPw, pw, attempts, err }
    wifiTrustTarget: null, // null | ssid
    accountsSubpage: "list", // list | add | other | detail
    selectedAccountId: null,
    clearBrowsingModal: false,
    removeAccountModal: null, // null | { id, stage: 1|2 }

    // Modals & Toasts
    modal: null, // null | { type: "voiceDisclosure"|"scamLink"|"clearSavedDetails"|"redeemCode", ... }
    toastQueue: [], // [{ id, text, actionLabel?, action?, undo? }]
    reminderDismissed: false,
    snoozedUntil: null,
  };

  let toastSeq = 1;
  let toastTimer = null;

  function pushToast(text, opts = {}) {
    const item = { id: toastSeq++, text, actionLabel: opts.actionLabel || null, onAction: opts.onAction || null, duration: opts.actionLabel ? 6000 : 2600 };
    state.toastQueue.push(item);
    scheduleToast();
    render();
  }

  function scheduleToast() {
    if (toastTimer || !state.toastQueue.length || state.websiteRequest || state.commitmentStage === "Review") return;
    const head = state.toastQueue[0];
    toastTimer = setTimeout(() => {
      toastTimer = null;
      state.toastQueue.shift();
      render();
      scheduleToast();
    }, head.duration);
  }

  function dismissToast() {
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    state.toastQueue.shift();
    render();
    scheduleToast();
  }

  function savedName() {
    const f = state.savedDetails.find((d) => d.kind === "Name");
    return f && f.value.trim() ? f.value.trim() : "";
  }

  function activeTab() {
    return state.tabs.find((t) => t.id === state.activeTabId) || state.tabs[0];
  }

  function isPrivateSurface() {
    if (state.surface === "Passwords") return true;
    if (state.surface === "Browser" && activeTab().privateTab) return true;
    return false;
  }

  function setHashSafe(h) {
    try {
      const target = "#" + h;
      if (window.location.hash !== target) window.location.hash = target;
    } catch { /* opaque sandbox hash guard */ }
  }

  function navigateSurface(dest) {
    if (dest !== "DeviceSettings") state.returnSurface = dest;
    state.surface = dest;
    state.railPopover = null;
    if ((dest === "Home" || dest === "DeviceSettings") && state.gracePresentation === "Expanded") {
      state.gracePresentation = "Compact";
    }
    if (dest === "Passwords") {
      state.gracePresentation = "Closed";
      state.micOn = false;
    }
    const slug = dest === "DeviceSettings" ? "settings" : dest.toLowerCase();
    setHashSafe(slug);
    render();
  }

  function openGrace(mode) {
    if (isPrivateSurface()) {
      pushToast("Grace stays off on private screens.");
      return;
    }
    if (state.surface === "Setup" && state.setupStep === 10) {
      state.setupClosedWindow = false;
      finishSetup();
      return;
    }
    if (mode) {
      state.gracePresentation = mode;
    } else if (state.gracePresentation === "Closed") {
      state.gracePresentation = state.surface === "Home" && state.graceReopenExpanded ? "Expanded" : "Compact";
    } else if (state.gracePresentation === "Compact") {
      state.gracePresentation = "Expanded";
    } else {
      state.gracePresentation = "Compact";
    }
    if (state.gracePresentation !== "Closed") {
      state.graceReopenExpanded = state.gracePresentation === "Expanded";
    }
    render();
  }

  function closeGrace() {
    if (state.surface === "Setup" && state.setupStep === 9) {
      state.setupStep = 10;
      state.setupClosedWindow = true;
      render();
      return;
    }
    state.graceReopenExpanded = state.gracePresentation === "Expanded";
    state.gracePresentation = "Closed";
    state.graceVoiceMenuOpen = false;
    state.micOn = false;
    if (state.turn === "Speaking" || state.turn === "Listening") state.turn = "Paused";
    render();
  }

  function finishSetup() {
    if (!state.online || !state.graceSignedIn) {
      state.setupEndFailed = true;
      render();
      return;
    }
    state.setupEndFailed = false;
    state.surface = "Home";
    state.gracePresentation = "Expanded";
    state.messages = [{ author: "Grace", text: "You’re all set. What would you like to do?" }];
    state.chips = [
      { label: "Pay my electric bill", action: "startBillPay" },
      { label: "Check my calendar", action: "openCalendar" },
      { label: "Look at my email", action: "openEmail" },
    ];
    setHashSafe("home");
    pushToast("Set-up finished");
    render();
  }

  function startBillPayFlow() {
    state.readiness = "Ready";
    state.online = true;
    state.connectivity = "Online";
    state.scenario = "happy";
    state.surface = "Browser";
    let tab = state.tabs.find((t) => t.page === "chase");
    if (!tab) {
      tab = { id: "t-chase", title: "Chase Bill Pay", url: "https://chase.example/billpay", page: "chase", secure: true, status: "Loaded", privateTab: false, siteStep: "account" };
      state.tabs.push(tab);
    } else {
      tab.status = "Loaded";
      tab.secure = true;
      tab.siteStep = "account";
    }
    state.activeTabId = tab.id;
    state.addressDraft = tab.url;
    state.gracePresentation = "Compact";
    state.taskActive = true;
    state.commitmentStage = "ConfirmFacts";
    state.commitmentStale = false;
    state.guideTarget = { id: "chase-pay-btn", label: "Pacific Electric · $142.80", done: false };
    state.messages = [
      { author: "User", text: "Can you help me pay my electric bill?" },
      { author: "Action", text: "Opened Chase Bill Pay · Read Pacific Electric statement" },
      { author: "Grace", text: "I see Pacific Electric — $142.80 due Friday, November 15 from Checking ••4821 with a $0.00 fee. Does that look right to you?", speaking: true, rest: "Does that look right to you?" },
    ];
    state.chips = [
      { label: "Yes, that’s right", action: "confirmBillFacts", primary: true },
      { label: "That doesn’t look right", action: "disputeBillFacts" },
    ];
    setHashSafe("browser");
    render();
  }

  function handleGraceChip(action) {
    if (action === "startBillPay") { startBillPayFlow(); return; }
    if (action === "openCalendar") { navigateSurface("Calendar"); return; }
    if (action === "openEmail") { navigateSurface("Email"); return; }
    if (action === "proposeCalendar") {
      state.surface = "Calendar";
      state.calView = "week";
      state.calSelectedDay = 3;
      state.gracePresentation = "Compact";
      state.calDraftProposal = { title: "Lunch with David", dayOffset: 3, dateLabel: "Sat, Nov 16", time: "12:30 PM", where: "Harbor Café", account: "On this tablet" };
      state.messages.push(
        { author: "User", text: "Add lunch with David on Saturday at 12:30 PM" },
        { author: "Action", text: "Drafted calendar appointment (not added yet)" },
        { author: "Grace", text: "I placed a draft for Lunch with David on Saturday at 12:30 PM at Harbor Café. Would you like me to save it to your calendar?" }
      );
      state.chips = [
        { label: "Yes, save to calendar", action: "approveCalDraft", primary: true },
        { label: "No, leave it out", action: "rejectCalDraft" },
      ];
      render();
      return;
    }
    if (action === "approveCalDraft" && state.calDraftProposal) {
      const d = state.calDraftProposal;
      const newEv = {
        id: "ev-" + Date.now(), dayOffset: d.dayOffset, dateLabel: d.dateLabel, time: d.time, durationMin: 60,
        title: d.title, where: d.where, who: "David Chen", account: d.account, repeat: "Never", remind: "1 hour before", important: false, dueReminder: false, note: "",
      };
      state.events.push(newEv);
      state.calDraftProposal = null;
      state.calConfirmedId = newEv.id;
      state.messages.push(
        { author: "User", text: "Yes, save to calendar" },
        { author: "Grace", text: "Saved Lunch with David for Saturday at 12:30 PM." }
      );
      state.chips = [];
      pushToast("Saved to your calendar");
      render();
      return;
    }
    if (action === "rejectCalDraft") {
      state.calDraftProposal = null;
      state.messages.push(
        { author: "User", text: "No, leave it out" },
        { author: "Grace", text: "Okay, I removed the draft and didn’t change your calendar." }
      );
      state.chips = [];
      render();
      return;
    }
    if (action === "findPhoto") {
      state.surface = "Files";
      state.filesTab = "photos";
      state.filesHighlightId = "p1";
      state.gracePresentation = "Compact";
      state.messages.push(
        { author: "User", text: "Find the photo of the grandkids at the lake" },
        { author: "Action", text: "Found 1 matching photo in Files" },
        { author: "Grace", text: "Here it is — Grandkids at the Lake from November 13. Tap the highlighted photo to open it." }
      );
      state.chips = [];
      render();
      return;
    }
    if (action === "confirmBillFacts") {
      state.commitmentStage = "FillOffer";
      const t = activeTab();
      if (t.page === "chase") t.siteStep = "pay";
      state.guideTarget = { id: "chase-amount-input", label: "Amount & date", done: false };
      state.messages.push(
        { author: "User", text: "Yes, that’s right" },
        { author: "Grace", text: "Would you like me to fill in $142.80 for today from Checking ••4821, or would you rather type it yourself?" }
      );
      state.chips = [
        { label: "Yes, fill it in", action: "fillBillForm", primary: true },
        { label: "No, I’ll do it", action: "manualBillForm" },
      ];
      render();
      return;
    }
    if (action === "disputeBillFacts") {
      state.commitmentStage = "None";
      state.taskActive = false;
      state.guideTarget = null;
      state.messages.push(
        { author: "User", text: "That doesn’t look right" },
        { author: "Grace", text: "I stopped and didn’t pay anything. Tell me what looks wrong and I’ll re-read the page." }
      );
      state.chips = [];
      render();
      return;
    }
    if (action === "fillBillForm" || action === "manualBillForm") {
      state.commitmentStage = "Review";
      const t = activeTab();
      if (t.page === "chase") t.siteStep = "review";
      state.guideTarget = { id: "chase-submit-btn", label: "Waiting for your approval", done: false };
      state.messages.push(
        { author: "User", text: action === "fillBillForm" ? "Yes, fill it in" : "No, I’ll do it" },
        { author: "Action", text: action === "fillBillForm" ? "Filled payment form · Verified readback matches" : "Adopted your form entries · Verified readback" },
        { author: "Grace", text: "Everything on the page matches. Please review the card below — nothing is submitted until you approve." }
      );
      state.chips = [];
      render();
      return;
    }
    if (action === "approveBill") {
      if (state.commitmentStale) {
        pushToast("Details changed — re-verify before approving.");
        return;
      }
      state.commitmentStage = "Outcome";
      state.commitmentOutcome = "Scheduled";
      state.taskActive = false;
      const t = activeTab();
      if (t.page === "chase") t.siteStep = "done";
      state.guideTarget = { id: "chase-receipt", label: "Payment scheduled", done: true };
      state.messages.push(
        { author: "User", text: "Yes, pay $142.80 today" },
        { author: "Action", text: "Submitted Pacific Electric payment · Receipt saved" },
        { author: "Grace", text: "Chase shows your $142.80 payment to Pacific Electric is scheduled for today (confirmation #CH-90412). Scheduled is not settled yet — I’ve saved the receipt on this tablet." }
      );
      state.chips = [];
      pushToast("Payment scheduled — receipt saved");
      render();
      return;
    }
    if (action === "editBill") {
      state.commitmentStage = "ConfirmFacts";
      const t = activeTab();
      if (t.page === "chase") t.siteStep = "pay";
      state.messages.push(
        { author: "User", text: "Edit payment details" },
        { author: "Grace", text: "Okay, I didn’t submit anything. You can adjust the amount or date on the page." }
      );
      state.chips = [
        { label: "Review again", action: "fillBillForm", primary: true },
        { label: "Cancel payment", action: "disputeBillFacts" },
      ];
      render();
      return;
    }
  }

  function sendGraceDraft() {
    const raw = state.draftText.trim();
    if (!raw) return;
    state.draftText = "";
    // Privacy purge invariant: secrets are purged immediately
    if (/\b\d{3}-\d{2}-\d{4}\b|\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b|password\s+is/i.test(raw)) {
      state.messages.push(
        { author: "User", text: "[Private information removed]" },
        { author: "Grace", text: "I removed private information from the chat so it isn’t saved or sent. Use Private sign-in or Passwords for sensitive details." }
      );
      state.micOn = false;
      render();
      return;
    }
    state.messages.push({ author: "User", text: raw });
    const lower = raw.toLowerCase();
    if (lower.includes("bill") || lower.includes("electric") || lower.includes("pay")) {
      startBillPayFlow();
      return;
    }
    if (lower.includes("photo") || lower.includes("picture") || lower.includes("lake")) {
      handleGraceChip("findPhoto");
      return;
    }
    if (lower.includes("calendar") || lower.includes("appointment") || lower.includes("lunch")) {
      handleGraceChip("proposeCalendar");
      return;
    }
    if (lower.includes("wi-fi") || lower.includes("wifi") || lower.includes("internet")) {
      navigateSurface("DeviceSettings");
      state.settingsPage = "wifi";
      state.gracePresentation = "Compact";
      state.messages.push({ author: "Grace", text: "I opened Wi-Fi settings for you. Tap your home network to connect." });
      render();
      return;
    }
    state.messages.push({ author: "Grace", text: "I can help with that. Would you like me to open Email, Calendar, Internet, or Files?" });
    state.chips = [
      { label: "Pay my electric bill", action: "startBillPay" },
      { label: "Add an appointment", action: "proposeCalendar" },
      { label: "Find a photo", action: "findPhoto" },
    ];
    render();
  }

  // Exact 11-step Android Hardware Back priority (spec/app/deviceKeys.md)
  function handleHardwareBack() {
    if (state.readiness !== "Ready") return;
    if (state.photoViewer) { state.photoViewer = null; render(); return; }
    if (state.pdfViewer) { state.pdfViewer = null; render(); return; }
    if (state.modal) { state.modal = null; render(); return; }
    if (state.clearBrowsingModal) { state.clearBrowsingModal = false; render(); return; }
    if (state.clearRecentConfirm) { state.clearRecentConfirm = false; render(); return; }
    if (state.websiteRequest) {
      const lbl = state.websiteRequest.type === "alert" ? "OK" : "Declined";
      state.websiteRequest = null;
      pushToast(`Website request: ${lbl}`);
      scheduleToast();
      render();
      return;
    }
    if (state.railPopover) { state.railPopover = null; render(); return; }
    if (state.graceVoiceMenuOpen) { state.graceVoiceMenuOpen = false; render(); return; }
    if (state.editingAddress) { state.editingAddress = false; state.addressNotice = ""; render(); return; }
    if (state.websiteKeyboard) { state.websiteKeyboard = false; render(); return; }
    if (state.gracePresentation === "Expanded") { state.gracePresentation = "Compact"; render(); return; }
    if (state.surface === "Browser") {
      const t = activeTab();
      if (t.page !== "newtab") {
        t.page = "newtab"; t.url = ""; t.title = "New Tab"; t.secure = false; t.status = "Blank";
        state.addressDraft = "";
        render();
        return;
      }
    }
    if (state.surface === "Email" && state.mailCompose) { saveOrCloseCompose(); return; }
    if (state.surface === "Email" && state.selectedMailId) { state.selectedMailId = null; render(); return; }
    if (state.surface === "Calendar" && state.calForm) { state.calForm = null; render(); return; }
    if (state.surface === "Calendar" && state.calSelectedEventId) { state.calSelectedEventId = null; render(); return; }
    if (state.surface !== "Home") { navigateSurface("Home"); return; }
    if (state.homePage !== 0) { state.homePage = 0; render(); return; }
    pushToast("Already on Home (Back unconsumed)");
  }

  function applyScenario(kind) {
    state.scenario = kind;
    state.readiness = "Ready";
    state.mailLoading = false;
    state.mailError = false;
    state.filesLoading = false;
    state.filesError = false;
    state.prefSaveFailed = false;
    state.speechFailure = null;
    if (kind === "happy") {
      state.online = true;
      state.connectivity = "Online";
      state.graceSignedIn = true;
      state.emailAccounts = [
        { id: "gmail", name: "Gmail", address: "eleanor.home@example.com", color: "var(--primary)", emailOn: true, calOn: true, contactsOn: true, needsSignIn: false, syncing: false },
        { id: "outlook", name: "Outlook", address: "eleanor@outlook.example", color: "var(--info)", emailOn: true, calOn: false, contactsOn: true, needsSignIn: false, syncing: false },
      ];
      state.emails = INITIAL_EMAILS.map((m) => ({ ...m, photos: m.photos.map((p) => ({ ...p })), pdfs: m.pdfs.map((p) => ({ ...p })) }));
      state.events = INITIAL_EVENTS.map((e) => ({ ...e }));
      state.photos = INITIAL_PHOTOS.map((p) => ({ ...p }));
      state.docs = INITIAL_DOCS.map((d) => ({ ...d }));
      state.passwords = INITIAL_PASSWORDS.map((p) => ({ ...p }));
      if (!savedName()) state.savedDetails.unshift({ id: "sd1", kind: "Name", label: "Name", value: "Eleanor", scope: "Tablet" });
    } else if (kind === "empty") {
      state.online = true;
      state.connectivity = "Online";
      state.emailAccounts = [];
      state.emails = [];
      state.events = [];
      state.photos = [];
      state.docs = [];
      state.passwords = [];
      state.savedDetails = state.savedDetails.filter((d) => d.kind !== "Name");
    } else if (kind === "offline") {
      state.online = false;
      state.connectivity = "Offline";
      state.wifiNetworks.forEach((n) => { n.connected = false; });
    } else if (kind === "loading") {
      state.mailLoading = true;
      state.filesLoading = true;
      state.emailAccounts.forEach((a) => { a.syncing = true; });
    } else if (kind === "error") {
      state.mailError = true;
      state.filesError = true;
      state.prefSaveFailed = true;
      if (state.emailAccounts[0]) state.emailAccounts[0].needsSignIn = true;
      const t = activeTab();
      if (t) { t.status = "LoadFailed"; t.title = "chase.example"; }
    }
    render();
  }

  function triggerWebsiteRequest(type) {
    state.readiness = "Ready";
    state.surface = "Browser";
    const t = activeTab();
    if (t.page === "newtab") {
      t.page = "chase"; t.url = "https://chase.example/billpay"; t.title = "Chase Bill Pay"; t.secure = true; t.status = "Loaded";
      state.addressDraft = t.url;
    }
    const defs = {
      alert: { type: "alert", site: "chase.example", title: "Session notice", body: "Your statement PDF is ready to view in your account." },
      confirm: { type: "confirm", site: "chase.example", title: "Confirm change", body: "Discard your unsaved changes to this payee?" },
      prompt: { type: "prompt", site: "chase.example", title: "Enter nickname", body: "Choose a short nickname for this account:", value: "Home Electric" },
      download: { type: "download", site: "chase.example", file: "Pacific_Electric_Nov_2026.pdf", size: "184 KB" },
      file: { type: "file", site: "oakridgefamily.example", accept: "PDF or photo", label: "Upload insurance card" },
      permission: { type: "permission", site: "oakridgefamily.example", device: "Camera and Microphone" },
      otherApp: { type: "otherApp", site: "oakridgefamily.example", scheme: "mailto:", target: "appointments@oakridgefamily.example", appName: "Grace Email" },
      refusedLink: { type: "refusedLink", site: "unknown.example", target: "intent://grace.internal/admin" },
      blockedSignIn: { type: "blockedSignIn", site: "accounts.google.example", reason: "Google doesn’t allow signing in inside this built-in window." },
    };
    state.websiteRequest = defs[type] || defs.alert;
    render();
  }

  function saveOrCloseCompose() {
    const c = state.mailCompose;
    if (!c) return;
    if (c.body.trim() || c.subject.trim() || c.attachments.length) {
      state.emails.unshift({
        id: "draft-" + Date.now(), account: c.from || "gmail", folder: "drafts", unread: false, answered: false, scam: false, bill: false,
        from: c.to ? "Draft to " + c.to : "Draft", email: c.to || "", initials: "DR", color: "var(--avatar-4)",
        subject: c.subject || "(No subject)", time: "Just now", preview: c.body.slice(0, 70) || "Saved draft",
        body: c.body, photos: [], pdfs: [],
      });
      pushToast("Saved to Drafts");
    }
    state.mailCompose = null;
    render();
  }

  // =========================================================================
  // RENDERERS
  // =========================================================================

  function renderProtoBar() {
    const bar = document.getElementById("protoBar");
    const is = (s) => state.readiness === "Ready" && state.surface === s ? "on" : "";
    bar.className = "proto-bar" + (state.barCollapsed ? " collapsed" : "");
    bar.innerHTML = `
      <button class="pbtn pbtn-ghost" data-act="toggleProtoBar" data-proto-id="proto-bar-toggle">${state.barCollapsed ? "Prototype ▸" : "Grace Prototype ▾"}</button>
      <div class="proto-bar-items">
        <span class="proto-sep"></span>
        <button class="pbtn ${is("Home")}" data-act="jumpSurface" data-val="Home" data-proto-id="jump-home">Home</button>
        <button class="pbtn ${state.gracePresentation !== "Closed" && state.readiness === "Ready" ? "on" : ""}" data-act="toggleGraceQuick" data-proto-id="jump-grace">Grace (${state.gracePresentation})</button>
        <button class="pbtn ${state.commitmentStage !== "None" ? "on" : ""}" data-act="startBillPay" data-proto-id="jump-billpay">Bill Pay</button>
        <button class="pbtn ${is("Calendar")}" data-act="jumpSurface" data-val="Calendar" data-proto-id="jump-calendar">Calendar</button>
        <button class="pbtn ${is("Email")}" data-act="jumpSurface" data-val="Email" data-proto-id="jump-email">Email</button>
        <button class="pbtn ${is("Browser")}" data-act="jumpSurface" data-val="Browser" data-proto-id="jump-browser">Browser</button>
        <button class="pbtn ${is("Files")}" data-act="jumpSurface" data-val="Files" data-proto-id="jump-files">Files</button>
        <button class="pbtn ${is("Passwords")}" data-act="jumpSurface" data-val="Passwords" data-proto-id="jump-passwords">Passwords</button>
        <button class="pbtn ${is("DeviceSettings")}" data-act="jumpSurface" data-val="DeviceSettings" data-proto-id="jump-settings">Settings</button>
        <button class="pbtn ${is("Setup")}" data-act="startSetup" data-proto-id="jump-setup">Setup</button>
        <button class="pbtn ${state.readiness === "Sleeping" ? "on" : ""}" data-act="enterSleep" data-proto-id="jump-sleep">Sleep</button>
        <button class="pbtn ${state.readiness === "Starting" || state.readiness === "StartupFailed" ? "on" : ""}" data-act="cycleStartup" data-proto-id="jump-startup">Startup</button>
        <span class="proto-sep"></span>
        <button class="pbtn ${state.scenario === "happy" ? "on" : ""}" data-act="scenario" data-val="happy" data-proto-id="state-happy">Happy</button>
        <button class="pbtn ${state.scenario === "empty" ? "on" : ""}" data-act="scenario" data-val="empty" data-proto-id="state-empty">Empty</button>
        <button class="pbtn ${state.scenario === "offline" ? "warn-on" : ""}" data-act="scenario" data-val="offline" data-proto-id="state-offline">Offline</button>
        <button class="pbtn ${state.scenario === "loading" ? "on" : ""}" data-act="scenario" data-val="loading" data-proto-id="state-loading">Loading</button>
        <button class="pbtn ${state.scenario === "error" ? "warn-on" : ""}" data-act="scenario" data-val="error" data-proto-id="state-error">Error</button>
        <span class="proto-sep"></span>
        <button class="pbtn" data-act="cycleSiteDialog" data-proto-id="trigger-site-dialog">Site Dialog</button>
        <button class="pbtn" data-act="triggerWakeWord" data-proto-id="trigger-wake">“Hey Grace”</button>
        <button class="pbtn" data-act="hwBack" data-proto-id="trigger-back">← Back</button>
        <button class="pbtn" data-act="toggleTheme" data-proto-id="toggle-theme">${state.darkTheme ? "Light" : "Dark"}</button>
      </div>
    `;
  }

  function renderRail() {
    const privateLocked = isPrivateSurface();
    const setupLock = state.surface === "Setup";
    const ringAskGrace = setupLock && state.setupStep === 10;
    const isBrowser = state.surface === "Browser";
    return `
      <aside class="rail" aria-label="Tablet navigation" data-proto-id="tablet-rail">
        <div class="rail-clock" data-proto-id="rail-clock">
          <div class="rail-time">9:42</div>
          <div class="rail-date">Thu, Nov 13</div>
          <div class="rail-batt" aria-label="Battery ${state.battery}%">
            <span style="display:inline-block;width:18px;height:10px;border:1.5px solid currentColor;border-radius:3px;padding:1px;"><span style="display:block;height:100%;width:${state.battery}%;background:currentColor;border-radius:1px;"></span></span>
            <span>${state.battery}%</span>
          </div>
        </div>

        <button class="rail-btn ${state.gracePresentation !== "Closed" ? "active" : ""} ${ringAskGrace ? "guide-ring" : ""}"
          data-act="railGrace" ${privateLocked || (setupLock && !ringAskGrace) ? "disabled" : ""}
          data-proto-id="rail-ask-grace" aria-label="Ask Grace">
          ${ringAskGrace ? '<span class="guide-tag">Tap here</span>' : ""}
          <span class="grace-orb"><span class="grace-orb-inner">G</span></span>
          <span>Ask Grace</span>
        </button>

        <button class="rail-btn ${state.surface === "Home" ? "active" : ""}"
          data-act="jumpSurface" data-val="Home" ${setupLock ? "disabled" : ""}
          data-proto-id="rail-home">
          ${ICONS.home}
          <span>Home</span>
        </button>

        ${isBrowser ? `
          <button class="rail-btn warn" data-act="closeBrowser" data-proto-id="rail-close-browser">
            ${ICONS.close}
            <span>Close browser</span>
          </button>
        ` : ""}

        <button class="rail-btn ${state.surface === "DeviceSettings" ? "active" : ""}"
          data-act="jumpSurface" data-val="DeviceSettings" ${setupLock ? "disabled" : ""}
          data-proto-id="rail-settings">
          ${ICONS.settings}
          <span>Settings</span>
        </button>

        <div class="rail-spacer"></div>

        <div class="rail-utils">
          <button class="rail-util ${state.railPopover === "WifiPopover" ? "active" : ""} ${!state.online ? "offline" : ""}"
            data-act="togglePopover" data-val="WifiPopover" ${setupLock ? "disabled" : ""}
            aria-label="Wi-Fi status" data-proto-id="rail-wifi">
            ${state.online ? ICONS.wifi : ICONS.wifiOff}
          </button>
          <button class="rail-util ${state.railPopover === "VolumePopover" ? "active" : ""}"
            data-act="togglePopover" data-val="VolumePopover" ${setupLock ? "disabled" : ""}
            aria-label="Volume controls" data-proto-id="rail-volume">
            ${state.muted || state.volume === 0 ? ICONS.volumeOff : ICONS.volume}
          </button>
        </div>
      </aside>
    `;
  }

  function renderRailPopover() {
    if (!state.railPopover) return "";
    if (state.railPopover === "WifiPopover") {
      const current = state.wifiNetworks.find((n) => n.connected);
      const statusText = !state.online ? "Not connected" : state.connectivity === "CaptivePortal" ? "Needs sign-in" : `Connected to ${current ? current.ssid : "Home-WiFi-5G"}`;
      return `
        <div class="popover-scrim" data-act="dismissPopover"></div>
        <div class="rail-popover" role="dialog" aria-label="Wi-Fi status" data-proto-id="popover-wifi">
          <div style="display:flex;align-items:center;gap:12px;">
            <span style="color:${state.online ? "var(--primary)" : "var(--offline)"}">${state.online ? ICONS.wifi : ICONS.wifiOff}</span>
            <div>
              <div style="font-size:var(--text-body);font-weight:700;">Wi-Fi</div>
              <div style="font-size:var(--text-caption);color:var(--muted-foreground);">${esc(statusText)}</div>
            </div>
          </div>
          <div style="display:flex;gap:10px;">
            <button class="btn compact tinted" style="flex:1;" data-act="toggleOnline" data-proto-id="popover-wifi-toggle">${state.online ? "Go offline" : "Reconnect"}</button>
            <button class="btn compact prominent" style="flex:1;" data-act="openSettingsPage" data-val="wifi" data-proto-id="popover-wifi-settings">Wi-Fi settings</button>
          </div>
        </div>
      `;
    }
    return `
      <div class="popover-scrim" data-act="dismissPopover"></div>
      <div class="rail-popover" role="dialog" aria-label="Volume controls" data-proto-id="popover-volume">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div style="font-size:var(--text-body);font-weight:700;">Volume · ${state.muted ? "Muted" : state.volume + "%"}</div>
          <button class="btn sm tinted" data-act="toggleMute" data-proto-id="popover-mute">${state.muted ? "Unmute" : "Mute"}</button>
        </div>
        <input type="range" min="0" max="100" value="${state.muted ? 0 : state.volume}" data-input="volume" aria-label="Volume slider" style="width:100%;accent-color:var(--primary);" data-proto-id="popover-volume-slider">
        <button class="btn compact tinted" data-act="testSound" data-proto-id="popover-test-sound">Test sound</button>
      </div>
    `;
  }

  function renderHomeBanner() {
    if (state.gracePresentation === "Expanded") return "";
    // Strict priority from spec/app/notices.md: 1) Offline, 2) Signed-out account, 3) No email added, 4) Earliest due reminder
    if (!state.online) {
      return `
        <div class="home-banner offline" data-proto-id="home-banner-offline">
          <div class="home-banner-icon">${ICONS.wifiOff}</div>
          <div class="home-banner-body">
            <div class="home-banner-title">No internet right now</div>
            <div class="home-banner-note">Saved calendar, email, and files still show. Connect to Wi-Fi for new messages and websites.</div>
          </div>
          <button class="btn compact prominent" data-act="openSettingsPage" data-val="wifi" data-proto-id="banner-fix-wifi">Fix Wi-Fi</button>
        </div>
      `;
    }
    const signedOutAcct = state.emailAccounts.find((a) => a.needsSignIn);
    if (signedOutAcct) {
      return `
        <div class="home-banner" data-proto-id="home-banner-sign-in">
          <div class="home-banner-icon">${ICONS.alert}</div>
          <div class="home-banner-body">
            <div class="home-banner-title">Sign in to ${esc(signedOutAcct.name)}</div>
            <div class="home-banner-note">Your saved items are still here. Sign in again to get new mail and updates.</div>
          </div>
          <button class="btn compact prominent" data-act="fixAccountSignIn" data-val="${signedOutAcct.id}" data-proto-id="banner-sign-in">Sign in</button>
        </div>
      `;
    }
    if (!state.emailAccounts.some((a) => a.emailOn)) {
      return `
        <div class="home-banner" data-proto-id="home-banner-add-email">
          <div class="home-banner-icon">${ICONS.mail}</div>
          <div class="home-banner-body">
            <div class="home-banner-title">Add your email</div>
            <div class="home-banner-note">Connect Gmail, Outlook, or another account to read mail and keep your calendar up to date.</div>
          </div>
          <button class="btn compact prominent" data-act="openSettingsPage" data-val="accounts" data-proto-id="banner-add-email">Add email</button>
        </div>
      `;
    }
    const dueEv = !state.reminderDismissed ? state.events.find((e) => e.dueReminder) : null;
    if (dueEv) {
      return `
        <div class="home-banner reminder" data-proto-id="home-banner-reminder">
          <div class="home-banner-icon">${ICONS.bell}</div>
          <div class="home-banner-body">
            <div class="home-banner-title">Reminder: ${esc(dueEv.title)}</div>
            <div class="home-banner-note">${esc(dueEv.dateLabel)} at ${esc(dueEv.time)} · ${esc(dueEv.where)}</div>
          </div>
          <button class="btn compact prominent" data-act="openEventFromReminder" data-val="${dueEv.id}" data-proto-id="banner-see-details">See details</button>
          <button class="btn compact tinted" data-act="dismissHomeReminder" data-proto-id="banner-dismiss-reminder">Dismiss</button>
        </div>
      `;
    }
    return "";
  }

  function renderCalendarHomeCard() {
    const providerCal = state.emailAccounts.some((a) => a.calOn);
    const calSignedOut = state.emailAccounts.some((a) => a.calOn && a.needsSignIn);
    const todayEvents = state.events.filter((e) => e.dayOffset === 0);
    let status = "Nothing planned";
    let statusCls = "";
    if ((!state.online && providerCal) || calSignedOut) {
      status = "Last updated 9:02 AM";
    } else if (todayEvents.length) {
      status = "Today";
      statusCls = "alert";
    } else if (state.events.length) {
      status = "Nothing today";
    }
    const rows = state.events.slice(0, 2);
    return `
      <div class="launcher-card" role="button" tabindex="0" data-act="jumpSurface" data-val="Calendar" data-proto-id="home-card-calendar">
        <div class="lc-top">
          <div class="lc-icon cal"><span class="m">Nov</span><span class="d">13</span></div>
          <div>
            <div class="lc-title">Calendar</div>
            <div class="lc-status ${statusCls}">${esc(status)}</div>
          </div>
        </div>
        <div class="lc-body">
          ${rows.length ? rows.map((ev) => `
            <div class="lc-row">
              <div class="lc-row-bar ${ev.important ? "important" : ""}"></div>
              <div style="min-width:0;flex:1;">
                <div class="lc-row-title">${esc(ev.title)}</div>
                <div class="lc-row-meta">${esc(ev.dateLabel)} · ${esc(ev.time)}</div>
              </div>
            </div>
          `).join("") : `
            <div class="lc-placeholder"></div>
            <div class="lc-placeholder"></div>
          `}
        </div>
        ${!rows.length ? `
          <button class="grace-offer-line" data-act="homeOfferCalendar" data-stop="1" data-proto-id="home-calendar-offer">
            <span class="grace-offer-sparkle">${ICONS.sparkle}</span>
            <span>Ask Grace to add to your calendar.</span>
          </button>
        ` : ""}
      </div>
    `;
  }

  function renderEmailHomeCard() {
    const hasEmail = state.emailAccounts.some((a) => a.emailOn);
    const needsSignIn = state.emailAccounts.some((a) => a.emailOn && a.needsSignIn);
    const inbox = state.emails.filter((m) => m.folder === "inbox");
    const unread = inbox.filter((m) => m.unread);
    let status = "All caught up";
    let statusCls = "";
    if (!hasEmail) { status = "No email added yet"; }
    else if (!state.online || needsSignIn) { status = "Last updated 9:02 AM"; }
    else if (unread.length) { status = `${unread.length} new`; statusCls = "accent"; }
    const shown = (unread.length ? unread : inbox).slice(0, 2);
    return `
      <div class="launcher-card" role="button" tabindex="0" data-act="jumpSurface" data-val="Email" data-proto-id="home-card-email">
        <div class="lc-top">
          <div class="lc-icon mail">${ICONS.mail}</div>
          <div>
            <div class="lc-title">Email</div>
            <div class="lc-status ${statusCls}">${esc(status)}</div>
          </div>
        </div>
        <div class="lc-body">
          ${hasEmail && shown.length ? shown.map((m) => `
            <div class="lc-row">
              <div class="avatar" style="width:42px;height:42px;font-size:var(--text-caption);background:${m.color};">${esc(m.initials)}</div>
              <div style="min-width:0;flex:1;">
                <div class="lc-row-title">${esc(m.from)}</div>
                <div class="lc-row-meta">${esc(m.subject)}</div>
              </div>
              ${m.unread ? '<span class="unread-dot"></span>' : ""}
            </div>
          `).join("") : `
            <div class="lc-placeholder"></div>
            <div class="lc-placeholder"></div>
          `}
        </div>
      </div>
    `;
  }

  function renderInternetHomeCard() {
    const t = activeTab();
    const status = !state.online ? "" : (t.page !== "newtab" ? t.title : "Open a website");
    return `
      <div class="launcher-card" role="button" tabindex="0" data-act="jumpSurface" data-val="Browser" data-proto-id="home-card-internet">
        <div class="lc-top">
          <div class="lc-icon net">${ICONS.globe}</div>
          <div>
            <div class="lc-title">Internet</div>
            ${status ? `<div class="lc-status">${esc(status)}</div>` : ""}
          </div>
        </div>
        <div class="lc-body">
          <div class="lc-row" style="flex:1;flex-direction:column;align-items:flex-start;justify-content:center;gap:6px;">
            <div style="font-size:var(--text-caption);font-weight:700;color:var(--primary);">${state.online ? (t.page !== "newtab" ? esc(t.url) : "Chase Bill Pay · Oakridge Clinic") : "Offline page ready"}</div>
            <div style="font-size:var(--text-caption);color:var(--muted-foreground);">${state.online ? "Browse recent websites or ask Grace to guide you step by step." : "Open Internet to view offline guidance or reconnect Wi-Fi."}</div>
          </div>
        </div>
        <div class="lc-foot">
          <button class="btn compact tinted" data-act="jumpSurface" data-val="Browser" data-stop="1" data-proto-id="home-internet-open">Open</button>
        </div>
      </div>
    `;
  }

  function renderFilesHomeCard() {
    const hasPhotos = state.photos.length > 0;
    const hasDocs = state.docs.length > 0;
    const status = hasPhotos ? `${state.photos.length} photos · ${state.docs.length} documents` : "No photos yet";
    return `
      <div class="launcher-card" role="button" tabindex="0" data-act="jumpSurface" data-val="Files" data-proto-id="home-card-files">
        <div class="lc-top">
          <div class="lc-icon files">${ICONS.folder}</div>
          <div>
            <div class="lc-title">Files</div>
            <div class="lc-status">${esc(status)}</div>
          </div>
        </div>
        <div class="lc-body">
          ${hasPhotos ? `
            <div class="lc-photo-grid">
              ${state.photos.slice(0, 2).map((p) => `<div class="lc-photo-frame filled">${photoArt(p.art)}</div>`).join("")}
            </div>
          ` : `
            <div class="lc-photo-grid">
              <div class="lc-photo-frame"><span class="lc-empty-hint">${!hasDocs ? "Photos you save from email will appear here." : "No photos yet"}</span></div>
              <div class="lc-photo-frame"></div>
            </div>
          `}
        </div>
      </div>
    `;
  }

  function renderPasswordsHomeCard() {
    // Spec invariant: SomeSaved NEVER exposes count, site names, or accounts on Home!
    const hasSome = state.passwords.length > 0;
    return `
      <div class="launcher-card" role="button" tabindex="0" data-act="jumpSurface" data-val="Passwords" data-proto-id="home-card-passwords">
        <div class="lc-top">
          <div class="lc-icon pass">${ICONS.key}</div>
          <div>
            <div class="lc-title">Passwords</div>
            <div class="lc-status">${hasSome ? "Kept only on this tablet" : "None saved yet"}</div>
          </div>
        </div>
        <div class="lc-body">
          ${hasSome ? `
            <div class="lc-row" style="gap:10px;">
              <span style="color:var(--primary);">${ICONS.shield}</span>
              <div class="lc-row-meta" style="white-space:normal;">Private vault protected on this tablet. Grace never sees your saved passwords.</div>
            </div>
          ` : `
            <div class="grace-offer-line" style="cursor:default;">
              <span class="grace-offer-sparkle">${ICONS.sparkle}</span>
              <span>Grace offers to save them as you sign in</span>
            </div>
          `}
        </div>
        <div class="lc-foot">
          ${hasSome ? `
            <button class="btn compact tinted" data-act="jumpSurface" data-val="Passwords" data-stop="1" data-proto-id="home-passwords-open">Open</button>
            <button class="btn compact icon-only tinted" data-act="addPasswordFromHome" data-stop="1" aria-label="Add password" data-proto-id="home-passwords-add">${ICONS.plus}</button>
          ` : `
            <button class="btn compact prominent" data-act="addPasswordFromHome" data-stop="1" data-proto-id="home-passwords-add-one">Add one</button>
          `}
        </div>
      </div>
    `;
  }

  function renderHome() {
    const name = savedName();
    const greeting = name ? `Good morning, ${name}` : "Good morning";
    const compact = state.gracePresentation === "Compact";
    const pages = [
      [renderCalendarHomeCard(), renderEmailHomeCard(), renderInternetHomeCard()],
      [renderEmailHomeCard(), renderInternetHomeCard(), renderFilesHomeCard()],
      [renderFilesHomeCard(), renderPasswordsHomeCard()],
    ];
    return `
      <main class="home-surface ${compact ? "compact" : ""}" data-proto-id="home-screen">
        <header class="home-header">
          <div>
            <h1 class="home-greeting" data-proto-id="home-greeting">${esc(greeting)}</h1>
            <p class="home-sub">Thursday, November 13</p>
          </div>
          ${!state.graceSignedIn ? `<button class="btn compact prominent" data-act="startSetup" data-proto-id="home-carry-on-setup">Carry on setting up</button>` : ""}
        </header>
        ${renderHomeBanner()}
        <div class="carousel-wrap" data-proto-id="home-carousel">
          <div class="carousel-track ${state.homePage === 2 ? "page-2" : ""}">
            ${pages[state.homePage].join("")}
          </div>
        </div>
        <div class="carousel-controls" data-proto-id="home-pager">
          <button class="btn sm icon-only capsule" data-act="homePrev" ${state.homePage === 0 ? "disabled" : ""} aria-label="Previous home page" data-proto-id="home-prev">${ICONS.back}</button>
          ${[0, 1, 2].map((i) => `<button class="pager-dot ${state.homePage === i ? "active" : ""}" data-act="homePage" data-val="${i}" aria-label="Home page ${i + 1}" data-proto-id="home-dot-${i}"></button>`).join("")}
          <button class="btn sm icon-only capsule" data-act="homeNext" ${state.homePage === 2 ? "disabled" : ""} aria-label="Next home page" data-proto-id="home-next">${ICONS.forward}</button>
        </div>
      </main>
    `;
  }

  function renderGraceWindow() {
    if (state.gracePresentation === "Closed" || state.surface === "Setup") return "";
    const compact = state.gracePresentation === "Compact";
    const speechErrCopy = {
      NoInternet: "No internet right now — you can still type to Grace when back online.",
      SignedOut: "Sign in to Grace in Settings to talk.",
      NoAllowance: "Cloud voice allowance reached — you can still type.",
      ServiceBusy: "Grace’s voice service is busy right now — use Type or try Talk again.",
      MicrophoneProblem: "There’s a microphone problem on this tablet — you can still type.",
      WebsiteMicrophone: "A website is using the microphone — Grace stopped listening.",
      CannotPlay: "Grace couldn’t play voice audio — every reply is written here.",
    };
    const outcomeLabels = {
      Scheduled: { cls: "ok", label: "Scheduled", msg: "Chase scheduled this payment. Scheduled is not settled yet." },
      Pending: { cls: "warn", label: "Pending", msg: "Please don’t submit again until you’ve checked chase.example." },
      Accepted: { cls: "ok", label: "Accepted", msg: "Pacific Electric accepted the payment instruction." },
      Completed: { cls: "ok", label: "Completed", msg: "Payment completed and settled." },
      VerifiedFailure: { cls: "fail", label: "Not paid", msg: "The payment was declined. You can review and try again if you’d like." },
      Unknown: { cls: "warn", label: "Status unknown", msg: "Please don’t submit again until you’ve checked chase.example." },
      Returned: { cls: "fail", label: "Returned", msg: "The payment was returned by the bank." },
    };
    const out = outcomeLabels[state.commitmentOutcome] || outcomeLabels.Scheduled;
    return `
      <section class="grace-window ${compact ? "compact" : ""}" aria-label="Grace assistant" data-proto-id="grace-window">
        <div class="soft-edge top" aria-hidden="true">
          <div class="soft-edge-layer se-1"></div>
          <div class="soft-edge-layer se-2"></div>
          <div class="soft-edge-layer se-3"></div>
          <div class="soft-edge-layer se-4"></div>
          <div class="soft-edge-layer se-5"></div>
          <div class="soft-edge-layer se-veil"></div>
        </div>
        <div class="soft-edge bottom" aria-hidden="true">
          <div class="soft-edge-layer se-1"></div>
          <div class="soft-edge-layer se-2"></div>
          <div class="soft-edge-layer se-3"></div>
          <div class="soft-edge-layer se-4"></div>
          <div class="soft-edge-layer se-5"></div>
          <div class="soft-edge-layer se-veil"></div>
        </div>

        <header class="grace-header" data-proto-id="grace-header">
          <div class="grace-capsule title-cap liquid-glass">
            <span class="grace-orb"><span class="grace-orb-inner">G</span></span>
            <span class="grace-name">Grace</span>
          </div>
          <div class="grace-capsule liquid-glass">
            <button class="btn compact plain" data-act="toggleSpeechPause" data-proto-id="grace-pause">
              ${state.turn === "Paused" ? ICONS.play : ICONS.pause}
              <span>${state.turn === "Paused" ? "Resume" : "Pause"}</span>
            </button>
            <button class="btn compact plain" data-act="toggleGraceVoiceMenu" data-proto-id="grace-voice-menu-btn">
              ${state.voiceOutput ? ICONS.volume : ICONS.volumeOff}
              <span>Voice</span>
            </button>
            <button class="btn compact icon-only plain" data-act="toggleGraceSize" aria-label="${compact ? "Expand Grace" : "Make Grace compact"}" data-proto-id="grace-resize">
              ${compact ? ICONS.expand : ICONS.collapse}
            </button>
            <button class="btn compact icon-only plain" data-act="closeGrace" aria-label="Close Grace" data-proto-id="grace-close">
              ${ICONS.close}
            </button>
          </div>
        </header>

        ${state.graceVoiceMenuOpen ? `
          <div class="voice-menu" role="dialog" aria-label="Grace voice options" data-proto-id="grace-voice-menu">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <span style="font-size:var(--text-body);font-weight:700;">Read replies aloud</span>
              <button class="toggle-switch ${state.voiceOutput ? "on" : ""}" data-act="toggleVoiceOutput" aria-label="Toggle voice output" data-proto-id="voice-menu-toggle"><span class="toggle-knob"></span></button>
            </div>
            <div>
              <div style="font-size:var(--text-caption);font-weight:700;color:var(--muted-foreground);margin-bottom:6px;">Speaking speed</div>
              <div class="segmented" style="width:100%;">
                ${["Slower", "Normal", "Faster"].map((sp) => `<button class="seg-opt ${state.pace === sp ? "active" : ""}" data-act="setPace" data-val="${sp}" data-proto-id="voice-speed-${sp.toLowerCase()}">${sp}</button>`).join("")}
              </div>
            </div>
            <div style="display:flex;gap:8px;">
              <button class="btn sm tinted" style="flex:1;" data-act="repeatGraceReply" data-proto-id="voice-repeat">Repeat</button>
              <button class="btn sm tinted-warn" style="flex:1;" data-act="newConversation" ${state.taskActive ? "disabled" : ""} data-proto-id="voice-start-over">Start over</button>
            </div>
          </div>
        ` : ""}

        <div class="grace-messages" id="graceMessages" data-proto-id="grace-messages">
          ${state.messages.map((m, idx) => {
            if (m.author === "Action") {
              return `<div class="action-line" data-proto-id="grace-action-${idx}">${ICONS.sparkle}<span>${esc(m.text)}</span></div>`;
            }
            if (m.author === "User") {
              return `<div class="bubble-user" data-proto-id="user-msg-${idx}">${esc(m.text)}</div>`;
            }
            const isSpeaking = m.speaking && state.turn !== "Paused";
            const headText = m.rest ? m.text.replace(m.rest, "").trim() : m.text;
            return `
              <div class="bubble-grace" data-proto-id="grace-msg-${idx}">
                ${isSpeaking ? '<span class="voice-bars" aria-label="Grace is speaking"><i></i><i></i><i></i><i></i></span>' : ""}
                <span>${esc(headText)}</span>
                ${m.rest ? ` <span class="unspoken" data-prototype-ink="1">${esc(m.rest)}</span>` : ""}
              </div>
            `;
          }).join("")}

          ${state.turn === "Thinking" ? `
            <div class="bubble-grace" aria-label="Grace is thinking" data-proto-id="grace-thinking">
              <span class="thinking-dots"><span></span><span></span><span></span></span>
            </div>
          ` : ""}

          ${state.speechFailure ? `
            <div class="caution-box" data-proto-id="grace-speech-error">
              ${ICONS.alert}
              <div>${esc(speechErrCopy[state.speechFailure])}</div>
            </div>
          ` : ""}

          ${state.commitmentStage === "Review" ? `
            <div class="review-card" data-proto-id="task-review-card">
              <div class="review-head">
                <h3 class="review-title">Review Pacific Electric</h3>
                <button class="btn sm tinted" data-act="toggleStaleReview" data-proto-id="review-toggle-stale">${state.commitmentStale ? "Re-verify" : "Simulate change"}</button>
              </div>
              <div class="review-note">Nothing is submitted until you approve.</div>
              ${state.commitmentStale ? `<div class="caution-box">${ICONS.alert}<span>These details changed on the page. Re-verify before approving.</span></div>` : ""}
              <div class="review-rows">
                <div class="review-row"><span class="k">Biller</span><span class="v">Pacific Electric (#PE-88412)</span></div>
                <div class="review-row"><span class="k">Amount</span><span class="v">$142.80</span></div>
                <div class="review-row"><span class="k">Fee</span><span class="v">$0.00</span></div>
                <div class="review-row"><span class="k">Pay date</span><span class="v">Today, November 13</span></div>
                <div class="review-row"><span class="k">From account</span><span class="v">Checking ••4821</span></div>
              </div>
              <div class="review-actions">
                <button class="btn compact prominent" data-act="graceChip" data-val="approveBill" ${state.commitmentStale || state.websiteRequest ? "disabled" : ""} data-proto-id="review-approve">Approve · Pay $142.80</button>
                <button class="btn compact tinted" data-act="graceChip" data-val="editBill" data-proto-id="review-edit">Edit</button>
              </div>
            </div>
          ` : ""}

          ${state.commitmentStage === "Outcome" ? `
            <div class="review-card outcome-${out.cls}" data-proto-id="outcome-check-card">
              <div class="review-head">
                <h3 class="review-title">Pacific Electric · $142.80</h3>
                <span class="status-tag ${out.cls}">${esc(out.label)}</span>
              </div>
              <div class="review-note">${esc(out.msg)}</div>
              <div class="review-rows">
                <div class="review-row"><span class="k">Confirmation</span><span class="v">#CH-90412</span></div>
                <div class="review-row"><span class="k">Status</span><span class="v">${esc(out.label)}</span></div>
                <div class="review-row"><span class="k">Website</span><span class="v">chase.example</span></div>
              </div>
              <div class="review-actions">
                <button class="btn sm tinted" data-act="cycleCommitmentOutcome" data-proto-id="outcome-cycle">Next status (${esc(state.commitmentOutcome)})</button>
              </div>
            </div>
          ` : ""}

          ${state.chips.length ? `
            <div class="answer-chips" data-proto-id="grace-answer-chips">
              ${state.chips.map((c, i) => `<button class="answer-chip ${c.primary ? "primary-chip" : ""}" data-act="graceChip" data-val="${esc(c.action)}" data-proto-id="grace-chip-${i}">${esc(c.label)}</button>`).join("")}
            </div>
          ` : ""}
        </div>

        <div class="grace-dock" data-proto-id="grace-dock">
          <div class="grace-input-wrap liquid-field">
            <input class="grace-input" id="graceInput" type="text" value="${esc(state.draftText)}"
              placeholder="${state.micOn ? "Listening… or type here" : "Type your request to Grace"}"
              data-input="graceDraft" data-proto-id="grace-input">
            <button class="btn compact icon-only prominent" data-act="sendGrace" ${!state.draftText.trim() ? "disabled" : ""} aria-label="Send message" data-proto-id="grace-send">
              ${ICONS.send}
            </button>
          </div>
          <button class="mic-btn ${state.micOn ? "on" : "off"}" data-act="toggleGraceMic" data-proto-id="grace-mic">
            ${state.micOn ? ICONS.mic : ICONS.micOff}
            <span>${state.micOn ? "Listening" : "Talk"}</span>
          </button>
        </div>
      </section>
    `;
  }

  function renderCaptionStrip() {
    if (!state.websiteKeyboard || state.gracePresentation === "Closed" || isPrivateSurface()) return "";
    return `
      <div class="caption-strip" data-proto-id="caption-strip">
        <span class="grace-orb"><span class="grace-orb-inner">G</span></span>
        <span class="voice-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <div class="caption-text">Grace: I’m keeping an eye on the form while you type.</div>
        <button class="btn compact capsule" data-act="showChatFromCaption" data-proto-id="caption-show-chat">Show chat</button>
      </div>
    `;
  }

  function renderCalendarApp() {
    const providerCal = state.emailAccounts.some((a) => a.calOn);
    const days = [
      { off: 0, dow: "Thu", num: 13, label: "Today" },
      { off: 1, dow: "Fri", num: 14, label: "Tomorrow" },
      { off: 2, dow: "Sat", num: 15, label: "Saturday, Nov 15" },
      { off: 3, dow: "Sun", num: 16, label: "Sunday, Nov 16" },
      { off: 4, dow: "Mon", num: 17, label: "Monday, Nov 17" },
      { off: 5, dow: "Tue", num: 18, label: "Tuesday, Nov 18" },
      { off: 6, dow: "Wed", num: 19, label: "Wednesday, Nov 19" },
    ];

    if (state.calForm) {
      const f = state.calForm;
      const times = ["9:00 AM", "10:00 AM", "10:30 AM", "12:00 PM", "12:30 PM", "2:00 PM", "3:30 PM", "5:00 PM"];
      return `
        <div class="app-window" data-proto-id="calendar-form">
          <header class="app-header">
            <div class="app-capsule">
              <button class="btn compact plain" data-act="calCloseForm" data-proto-id="cal-form-back">${ICONS.back}<span>Calendar</span></button>
              <h1 class="app-title">${f.id ? "Edit appointment" : "New appointment"}</h1>
            </div>
            <div class="app-capsule right">
              <button class="btn compact prominent" data-act="calSaveForm" ${!f.title.trim() ? "disabled" : ""} data-proto-id="cal-form-save">Save</button>
            </div>
          </header>
          <div class="app-body">
            <div style="max-width:760px;display:flex;flex-direction:column;gap:18px;">
              ${f.error ? `<div class="caution-box">${ICONS.alert}<span>Couldn’t save right now. Check your connection or try again.</span></div>` : ""}
              <div>
                <label style="display:block;font-size:var(--text-label);font-weight:700;margin-bottom:6px;">What</label>
                <input class="text-field" type="text" value="${esc(f.title)}" placeholder="Doctor, lunch, family visit…" data-input="calFormTitle" data-proto-id="cal-input-title">
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
                <div class="panel">
                  <div style="font-size:var(--text-caption);color:var(--muted-foreground);font-weight:700;">Day</div>
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-top:6px;">
                    <span style="font-size:var(--text-body);font-weight:700;">${esc(days[f.dayOffset]?.label || "Today")}</span>
                    <button class="btn sm tinted" data-act="calTogglePicker" data-val="day" data-proto-id="cal-pick-day">Change</button>
                  </div>
                  ${f.picker === "day" ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">${days.map((d) => `<button class="btn sm ${f.dayOffset === d.off ? "prominent" : "tinted"}" data-act="calFormSetDay" data-val="${d.off}">${d.dow} ${d.num}</button>`).join("")}</div>` : ""}
                </div>
                <div class="panel">
                  <div style="font-size:var(--text-caption);color:var(--muted-foreground);font-weight:700;">Time</div>
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-top:6px;">
                    <span style="font-size:var(--text-body);font-weight:700;">${esc(f.time)}</span>
                    <button class="btn sm tinted" data-act="calTogglePicker" data-val="time" data-proto-id="cal-pick-time">Change</button>
                  </div>
                  ${f.picker === "time" ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">${times.map((tm) => `<button class="btn sm ${f.time === tm ? "prominent" : "tinted"}" data-act="calFormSetTime" data-val="${esc(tm)}">${esc(tm)}</button>`).join("")}</div>` : ""}
                </div>
              </div>
              <div>
                <label style="display:block;font-size:var(--text-label);font-weight:700;margin-bottom:6px;">Where (optional)</label>
                <input class="text-field" type="text" value="${esc(f.where)}" placeholder="Address or place" data-input="calFormWhere" data-proto-id="cal-input-where">
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
                <div>
                  <div style="font-size:var(--text-label);font-weight:700;margin-bottom:8px;">Repeats</div>
                  <div class="segmented" style="width:100%;">
                    ${["Never", "Every week", "Every month"].map((r) => `<button class="seg-opt ${f.repeat === r ? "active" : ""}" data-act="calFormSetRepeat" data-val="${esc(r)}">${esc(r)}</button>`).join("")}
                  </div>
                </div>
                <div>
                  <div style="font-size:var(--text-label);font-weight:700;margin-bottom:8px;">Remind me</div>
                  <div class="segmented" style="width:100%;">
                    ${["No", "1 hour before", "Day before"].map((r) => `<button class="seg-opt ${f.remind === r ? "active" : ""}" data-act="calFormSetRemind" data-val="${esc(r)}">${esc(r)}</button>`).join("")}
                  </div>
                </div>
              </div>
              <div class="list-row" style="justify-content:space-between;">
                <div>
                  <div style="font-size:var(--text-body);font-weight:700;">Important</div>
                  <div style="font-size:var(--text-caption);color:var(--muted-foreground);">Shows in red on your calendar</div>
                </div>
                <button class="toggle-switch important ${f.important ? "on" : ""}" data-act="calFormToggleImportant" aria-label="Toggle Important" data-proto-id="cal-input-important"><span class="toggle-knob"></span></button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (state.calSelectedEventId) {
      const ev = state.events.find((e) => e.id === state.calSelectedEventId);
      if (ev) {
        return `
          <div class="app-window" data-proto-id="calendar-detail">
            <header class="app-header">
              <div class="app-capsule">
                <button class="btn compact plain" data-act="calBackToList" data-proto-id="cal-detail-back">${ICONS.back}<span>Calendar</span></button>
                <h1 class="app-title">${esc(ev.title)}</h1>
              </div>
              <div class="app-capsule right">
                <button class="btn compact tinted" data-act="calEditEvent" data-val="${ev.id}" data-proto-id="cal-detail-edit">Edit</button>
                <button class="btn compact tinted-warn" data-act="calAskDelete" data-val="${ev.id}" data-proto-id="cal-detail-delete">Delete</button>
              </div>
            </header>
            <div class="app-body">
              <div class="panel" style="max-width:820px;display:flex;flex-direction:column;gap:16px;">
                <div style="display:flex;align-items:center;gap:12px;font-size:var(--text-body-lg);font-weight:700;">
                  <span style="color:${ev.important ? "var(--alert)" : "var(--primary)"}">${ICONS.calendar}</span>
                  <span>${esc(ev.dateLabel)} · ${esc(ev.time)} (${ev.durationMin} min)</span>
                  ${providerCal ? `<span class="status-tag info">${esc(ev.account)}</span>` : ""}
                </div>
                ${ev.where ? `<div style="font-size:var(--text-body);color:var(--muted-foreground);">Where: <strong style="color:var(--foreground);">${esc(ev.where)}</strong></div>` : ""}
                ${ev.who ? `<div style="font-size:var(--text-body);color:var(--muted-foreground);">With: <strong style="color:var(--foreground);">${esc(ev.who)}</strong></div>` : ""}
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;border-radius:var(--r-row);background:var(--card);">
                  <div style="display:flex;align-items:center;gap:10px;color:${ev.dueReminder ? "var(--alert)" : "var(--foreground)"};font-weight:700;">
                    ${ICONS.bell}
                    <span>${ev.dueReminder ? "Reminder due now" : `Reminder: ${esc(ev.remind)}`}</span>
                  </div>
                  ${ev.dueReminder ? `
                    <div style="display:flex;gap:8px;">
                      <button class="btn sm tinted" data-act="snoozeReminder" data-val="${ev.id}" data-proto-id="cal-reminder-snooze">Snooze 10 min</button>
                      <button class="btn sm prominent" data-act="dismissEventReminder" data-val="${ev.id}" data-proto-id="cal-reminder-dismiss">Dismiss</button>
                    </div>
                  ` : ""}
                </div>
                <div style="font-size:var(--text-label);color:var(--muted-foreground);">Repeats: ${esc(ev.repeat)}</div>
                ${ev.note ? `<div style="font-size:var(--text-body);padding-top:6px;border-top:1px solid var(--border);">${esc(ev.note)}</div>` : ""}
                ${ev.isBill ? `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;padding:16px 18px;border-radius:var(--r-row);background:var(--accent);">
                    <div>
                      <div style="font-size:var(--text-body);font-weight:700;color:var(--primary);">Bill payment · ${state.commitmentStage === "Outcome" ? esc(state.commitmentOutcome) : "Not paid yet"}</div>
                      <div style="font-size:var(--text-caption);color:var(--muted-foreground);">Nothing is paid until you review and approve.</div>
                    </div>
                    <button class="btn compact prominent" data-act="startBillPay" data-proto-id="cal-open-bill">Open bill</button>
                  </div>
                ` : ""}
              </div>
            </div>
            ${state.calDeleteDialogId === ev.id ? `
              <div class="modal-scrim" data-proto-id="cal-delete-dialog">
                <div class="modal-card" role="alertdialog" aria-label="Delete appointment">
                  <h2 class="modal-title">Delete ${esc(ev.title)}?</h2>
                  <p style="margin:0;font-size:var(--text-body);color:var(--muted-foreground);">${ev.repeat !== "Never" ? "This appointment repeats. Choose whether to delete only this one or every occurrence." : "This removes the appointment from your calendar."}</p>
                  <div class="modal-actions">
                    <button class="btn compact tinted" data-act="calCancelDelete" data-proto-id="cal-del-keep">Keep it</button>
                    ${ev.repeat !== "Never" ? `<button class="btn compact tinted-warn" data-act="calConfirmDelete" data-val="${ev.id}" data-proto-id="cal-del-one">Delete only this one</button>` : ""}
                    <button class="btn compact prominent" style="background:var(--destructive);" data-act="calConfirmDelete" data-val="${ev.id}" data-proto-id="cal-del-all">${ev.repeat !== "Never" ? "Delete every one" : "Delete it"}</button>
                  </div>
                </div>
              </div>
            ` : ""}
          </div>
        `;
      }
    }

    const dayEvents = state.events.filter((e) => e.dayOffset === state.calSelectedDay);
    const comingUp = state.events.filter((e) => e.dayOffset > state.calSelectedDay).slice(0, 4);
    const showDraft = state.calDraftProposal && state.calDraftProposal.dayOffset === state.calSelectedDay;

    return `
      <div class="app-window" data-proto-id="calendar-app">
        <header class="app-header">
          <div class="app-capsule">
            <div class="lc-icon cal" style="width:42px;height:42px;border-radius:12px;"><span class="m" style="font-size:9px;">Nov</span><span class="d" style="font-size:18px;">13</span></div>
            <h1 class="app-title">Calendar</h1>
          </div>
          <div class="app-capsule right">
            <button class="btn compact plain" data-act="calGoToday" data-proto-id="cal-today">Today</button>
            <button class="btn compact prominent" data-act="calNewForm" data-proto-id="cal-add">${ICONS.plus}<span>Add</span></button>
          </div>
        </header>
        <div class="app-body">
          ${!providerCal && !state.calBannerDismissed ? `
            <div class="home-banner dark-banner" data-proto-id="cal-connect-banner">
              <div class="home-banner-body">
                <div class="home-banner-title">Connect your email to keep your calendar up to date</div>
              </div>
              <button class="btn compact capsule" data-act="openSettingsPage" data-val="accounts" data-proto-id="cal-banner-connect">Connect email</button>
              <button class="btn sm icon-only plain" style="color:inherit;" data-act="calDismissBanner" aria-label="Dismiss">${ICONS.close}</button>
            </div>
          ` : ""}

          <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:10px;">
              <button class="btn sm icon-only capsule" data-act="calStepDay" data-val="-1" aria-label="Earlier">${ICONS.back}</button>
              <div style="font-size:var(--text-title);font-weight:700;">${state.calView === "week" ? "November 13 – 19" : "November 2026"}</div>
              <button class="btn sm icon-only capsule" data-act="calStepDay" data-val="1" aria-label="Later">${ICONS.forward}</button>
            </div>
            <div class="segmented" style="width:280px;" data-proto-id="cal-view-switch">
              <button class="seg-opt ${state.calView === "week" ? "active" : ""}" data-act="calSetView" data-val="week" data-proto-id="cal-tab-week">Week</button>
              <button class="seg-opt ${state.calView === "month" ? "active" : ""}" data-act="calSetView" data-val="month" data-proto-id="cal-tab-month">Month</button>
            </div>
          </div>

          ${state.calView === "week" ? `
            <div class="cal-week-strip" data-proto-id="cal-week-strip">
              ${days.map((d) => {
                const busy = state.events.some((e) => e.dayOffset === d.off) || (state.calDraftProposal && state.calDraftProposal.dayOffset === d.off);
                return `
                  <button class="cal-day-cell ${d.off === 0 ? "today" : ""} ${state.calSelectedDay === d.off ? "selected" : ""}"
                    data-act="calSelectDay" data-val="${d.off}" data-proto-id="cal-day-${d.off}">
                    <span class="dow">${d.dow}</span>
                    <span class="num">${d.num}</span>
                    <span class="cal-day-dot" style="opacity:${busy ? 1 : 0};"></span>
                  </button>
                `;
              }).join("")}
            </div>

            <div style="font-size:var(--text-title-sm);font-weight:700;margin-bottom:12px;">${esc(days[state.calSelectedDay]?.label || "Today")}</div>
            <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:26px;">
              ${showDraft ? `
                <div class="list-row draft-row guide-ring" data-proto-id="cal-draft-row">
                  <div style="width:96px;font-weight:700;color:var(--guide);">${esc(state.calDraftProposal.time)}</div>
                  <div style="flex:1;">
                    <div style="font-size:var(--text-body);font-weight:700;">${esc(state.calDraftProposal.title)}</div>
                    <div style="font-size:var(--text-caption);color:var(--guide);font-weight:700;">Not added yet · Grace is asking you</div>
                  </div>
                  <button class="btn sm prominent" data-act="graceChip" data-val="approveCalDraft" data-proto-id="cal-draft-save">Save</button>
                </div>
              ` : ""}
              ${dayEvents.length ? dayEvents.map((ev) => `
                <button class="list-row clickable ${state.calConfirmedId === ev.id ? "guide-ring done" : ""}" data-act="calOpenEvent" data-val="${ev.id}" data-proto-id="cal-event-${ev.id}">
                  <div style="width:96px;font-size:var(--text-label);font-weight:700;color:${ev.important ? "var(--alert)" : "var(--muted-foreground)"};">${esc(ev.time)}</div>
                  <div class="lc-row-bar ${ev.important ? "important" : ""}" style="height:44px;"></div>
                  <div style="flex:1;min-width:0;">
                    <div style="font-size:var(--text-body);font-weight:700;">${esc(ev.title)}</div>
                    <div style="font-size:var(--text-caption);color:var(--muted-foreground);">${esc(ev.where || ev.who)}</div>
                  </div>
                  ${providerCal ? `<span class="status-tag info">${esc(ev.account)}</span>` : ""}
                  <span style="color:var(--chevron);">${ICONS.forward}</span>
                </button>
              `).join("") : (!showDraft ? `
                <div class="panel" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
                  <span style="font-size:var(--text-body);color:var(--muted-foreground);font-weight:600;">Nothing planned</span>
                  <button class="grace-offer-line" style="width:auto;" data-act="homeOfferCalendar" data-proto-id="cal-empty-offer">${ICONS.sparkle}<span>Ask Grace to add to your calendar.</span></button>
                </div>
              ` : "")}
            </div>

            ${comingUp.length ? `
              <div style="font-size:var(--text-title-sm);font-weight:700;margin-bottom:12px;">Coming up</div>
              <div style="display:flex;flex-direction:column;gap:10px;">
                ${comingUp.map((ev) => `
                  <button class="list-row clickable" data-act="calOpenEvent" data-val="${ev.id}" data-proto-id="cal-upcoming-${ev.id}">
                    <div style="width:128px;font-size:var(--text-caption);font-weight:700;color:${ev.important ? "var(--alert)" : "var(--muted-foreground)"};">${esc(ev.dateLabel)}<br>${esc(ev.time)}</div>
                    <div class="lc-row-bar ${ev.important ? "important" : ""}" style="height:44px;"></div>
                    <div style="flex:1;min-width:0;">
                      <div style="font-size:var(--text-body);font-weight:700;">${esc(ev.title)}</div>
                      <div style="font-size:var(--text-caption);color:var(--muted-foreground);">${esc(ev.where)}</div>
                    </div>
                    ${providerCal ? `<span class="status-tag info">${esc(ev.account)}</span>` : ""}
                    <span style="color:var(--chevron);">${ICONS.forward}</span>
                  </button>
                `).join("")}
              </div>
            ` : ""}
          ` : `
            <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px;margin-top:16px;text-align:center;font-size:var(--text-caption);font-weight:700;color:var(--muted-foreground);">
              <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
            </div>
            <div class="cal-month-grid" data-proto-id="cal-month-grid">
              ${Array.from({ length: 35 }, (_, i) => {
                const dayNum = i - 5; // Nov 1 is Sat (index 6)
                const outside = dayNum < 1 || dayNum > 30;
                const display = outside ? (dayNum < 1 ? 31 + dayNum : dayNum - 30) : dayNum;
                const off = !outside ? dayNum - 13 : -99;
                const ev = state.events.find((e) => e.dayOffset === off);
                return `
                  <button class="cal-month-cell ${outside ? "outside" : ""} ${off === 0 ? "today" : ""} ${off === state.calSelectedDay ? "selected" : ""}"
                    ${off >= 0 && off <= 6 ? `data-act="calPickMonthDay" data-val="${off}"` : ""}>
                    <span class="mnum" style="font-size:var(--text-label);font-weight:700;">${display}</span>
                    ${ev ? `<span class="cal-month-ev ${ev.important ? "important" : ""}">${esc(ev.title)}</span>` : ""}
                  </button>
                `;
              }).join("")}
            </div>
          `}
        </div>
      </div>
    `;
  }

  function renderEmailApp() {
    const enabledAccounts = state.emailAccounts.filter((a) => a.emailOn);
    if (!enabledAccounts.length) {
      return `
        <div class="app-window" data-proto-id="email-empty-no-account">
          <header class="app-header">
            <div class="app-capsule">
              <div class="lc-icon mail" style="width:42px;height:42px;border-radius:12px;">${ICONS.mail}</div>
              <h1 class="app-title">Email</h1>
            </div>
          </header>
          <div class="app-body" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;">
            <div class="lc-icon mail" style="width:92px;height:92px;border-radius:26px;">${ICONS.mail}</div>
            <h2 style="margin:0;font-size:var(--text-title-lg);">Get your email on this tablet</h2>
            <p style="margin:0;max-width:460px;font-size:var(--text-body);color:var(--muted-foreground);">Connect Gmail, Outlook, Yahoo, iCloud, or another provider to read and send messages here.</p>
            <div style="display:flex;gap:12px;margin-top:6px;">
              <button class="btn prominent" data-act="openSettingsPage" data-val="accounts" data-proto-id="email-connect-btn">Connect your email</button>
              <button class="btn tinted" data-act="askGraceHelpEmail" data-proto-id="email-ask-grace">Ask Grace to help</button>
            </div>
          </div>
        </div>
      `;
    }

    if (state.mailCompose) {
      const c = state.mailCompose;
      if (c.step === "picker") {
        return `
          <div class="app-window" data-proto-id="email-recipient-picker">
            <header class="app-header">
              <div class="app-capsule">
                <button class="btn compact plain" data-act="mailCancelCompose" data-proto-id="picker-back">${ICONS.back}<span>Inbox</span></button>
                <h1 class="app-title">Who is it to?</h1>
              </div>
            </header>
            <div class="app-body">
              <div style="max-width:680px;display:flex;flex-direction:column;gap:12px;">
                <input class="text-field" type="text" value="${esc(c.pickQuery || "")}" placeholder="Type a name or email address" data-input="mailPickQuery" data-proto-id="picker-search">
                ${CONTACTS.filter((p) => !c.pickQuery || (p.name + p.email).toLowerCase().includes(c.pickQuery.toLowerCase())).map((p) => `
                  <button class="list-row clickable" data-act="mailPickContact" data-val="${esc(p.email)}" data-proto-id="picker-contact-${esc(p.initials)}">
                    <div class="avatar" style="background:${p.color};">${esc(p.initials)}</div>
                    <div>
                      <div style="font-size:var(--text-body);font-weight:700;">${esc(p.name)}</div>
                      <div style="font-size:var(--text-caption);color:var(--muted-foreground);">${esc(p.email)}</div>
                    </div>
                  </button>
                `).join("")}
                ${c.pickQuery && c.pickQuery.includes("@") ? `
                  <button class="btn prominent" data-act="mailPickContact" data-val="${esc(c.pickQuery)}">Send to ${esc(c.pickQuery)}</button>
                ` : ""}
              </div>
            </div>
          </div>
        `;
      }
      return `
        <div class="app-window" data-proto-id="email-compose">
          <header class="app-header">
            <div class="app-capsule">
              <button class="btn compact plain" data-act="mailCloseCompose" data-proto-id="compose-back">${ICONS.back}<span>Back</span></button>
              <h1 class="app-title">${c.replyId ? "Reply" : "New email"}</h1>
            </div>
            <div class="app-capsule right">
              <button class="btn compact tinted-warn" data-act="mailDiscardCompose" data-proto-id="compose-discard">Discard</button>
              <button class="btn compact prominent" data-act="mailSendCompose" ${!c.to.trim() ? "disabled" : ""} data-proto-id="compose-send">${ICONS.send}<span>${state.online ? "Send" : "Queue to Outbox"}</span></button>
            </div>
          </header>
          <div class="app-body">
            <div style="max-width:820px;display:flex;flex-direction:column;gap:14px;">
              ${enabledAccounts.length >= 2 ? `
                <div style="display:flex;align-items:center;gap:10px;">
                  <span style="width:70px;font-weight:700;color:var(--muted-foreground);">From</span>
                  <div class="segmented">
                    ${enabledAccounts.map((a) => `<button class="seg-opt ${c.from === a.id ? "active" : ""}" data-act="composeSetFrom" data-val="${a.id}">${esc(a.name)}</button>`).join("")}
                  </div>
                </div>
              ` : ""}
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="width:70px;font-weight:700;color:var(--muted-foreground);">To</span>
                <input class="text-field" type="text" value="${esc(c.to)}" data-input="composeTo" data-proto-id="compose-to">
                <button class="btn sm tinted" data-act="composeToggleCopies" data-proto-id="compose-cc-btn">Cc / Bcc</button>
              </div>
              ${c.showCopies ? `
                <div style="display:flex;align-items:center;gap:10px;">
                  <span style="width:70px;font-weight:700;color:var(--muted-foreground);">Cc</span>
                  <input class="text-field" type="text" value="${esc(c.cc || "")}" placeholder="Optional copy" data-input="composeCc">
                </div>
              ` : ""}
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="width:70px;font-weight:700;color:var(--muted-foreground);">Subject</span>
                <input class="text-field" type="text" value="${esc(c.subject)}" placeholder="What is this about?" data-input="composeSubject" data-proto-id="compose-subject">
              </div>
              <textarea class="text-field" rows="6" placeholder="Write your message here…" data-input="composeBody" data-proto-id="compose-body" style="resize:vertical;line-height:1.45;">${esc(c.body)}</textarea>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <button class="btn sm tinted" data-act="composeAttachPhoto" data-proto-id="compose-attach">${ICONS.paperclip}<span>Attach photo</span></button>
                ${c.attachments.map((att, idx) => `<span class="status-tag info">${esc(att)} <button style="border:0;background:none;font-weight:800;margin-left:4px;" data-act="composeRemoveAtt" data-val="${idx}">×</button></span>`).join("")}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (state.selectedMailId) {
      const m = state.emails.find((x) => x.id === state.selectedMailId) || state.outbox.find((x) => x.id === state.selectedMailId);
      if (m) {
        const canReply = m.folder === "inbox" && !m.selfSent;
        return `
          <div class="app-window" data-proto-id="email-message-view">
            <header class="app-header">
              <div class="app-capsule">
                <button class="btn compact plain" data-act="mailCloseRead" data-proto-id="mail-read-back">${ICONS.back}<span>Back</span></button>
              </div>
              <div class="app-capsule right">
                ${m.folder === "trash" ? `
                  <button class="btn compact tinted" data-act="mailRestore" data-val="${m.id}" data-proto-id="mail-restore">Restore</button>
                  <button class="btn compact tinted-warn" data-act="mailDeleteForever" data-val="${m.id}" data-proto-id="mail-delete-forever">Delete forever</button>
                ` : `
                  ${canReply ? `<button class="btn compact prominent" data-act="mailReply" data-val="${m.id}" data-proto-id="mail-reply">${ICONS.reply}<span>Reply</span></button>` : ""}
                  <button class="btn compact tinted" data-act="mailForward" data-val="${m.id}" data-proto-id="mail-forward">Forward</button>
                  ${m.folder === "inbox" ? `<button class="btn compact tinted" data-act="mailMarkUnread" data-val="${m.id}" data-proto-id="mail-unread">Mark unread</button>` : ""}
                  <button class="btn compact tinted-warn" data-act="mailTrash" data-val="${m.id}" data-proto-id="mail-delete">${ICONS.trash}<span>Delete</span></button>
                `}
              </div>
            </header>
            <div class="app-body">
              <div style="max-width:840px;display:flex;flex-direction:column;gap:18px;">
                ${m.scam ? `
                  <div class="caution-box" data-proto-id="mail-scam-warning">
                    ${ICONS.alert}
                    <div>
                      <div style="font-size:var(--text-body);font-weight:800;">Grace thinks this email is a scam. Don’t tap its links.</div>
                      <div style="font-size:var(--text-caption);margin-top:4px;">Real sender: ${esc(m.email)}</div>
                    </div>
                  </div>
                ` : ""}
                <h2 style="margin:0;font-size:var(--text-title-lg);">${esc(m.subject)}</h2>
                <div style="display:flex;align-items:center;gap:14px;">
                  <div class="avatar" style="background:${m.color};">${esc(m.initials)}</div>
                  <div>
                    <div style="font-size:var(--text-body);font-weight:700;">${esc(m.from)}</div>
                    <div style="font-size:var(--text-caption);color:var(--muted-foreground);">${esc(m.email)} · ${esc(m.time)}</div>
                  </div>
                  ${m.answered ? '<span class="status-tag info" style="margin-left:auto;">You replied</span>' : ""}
                </div>
                <div style="font-size:var(--text-body);line-height:1.55;white-space:pre-line;">${esc(m.body)}</div>

                ${m.scam && m.scamLink ? `
                  <div>
                    <button class="btn compact tinted-warn" data-act="mailTapScamLink" data-val="${esc(m.scamLink)}" data-proto-id="mail-scam-link">Open suspicious link (${esc(m.scamLink)})</button>
                  </div>
                ` : ""}

                ${m.bill && m.billInfo && !m.scam ? `
                  <div class="panel" style="display:flex;align-items:center;justify-content:space-between;gap:16px;" data-proto-id="mail-bill-card">
                    <div>
                      <div style="font-size:var(--text-body);font-weight:700;">${esc(m.billInfo.biller)} · ${esc(m.billInfo.amount)}</div>
                      <div style="font-size:var(--text-caption);color:var(--muted-foreground);">Due ${esc(m.billInfo.due)} · ${esc(m.billInfo.account)}</div>
                    </div>
                    <button class="btn compact prominent" data-act="startBillPay" data-proto-id="mail-pay-with-grace">Pay with Grace</button>
                  </div>
                ` : ""}

                ${m.photos && m.photos.length ? `
                  <div class="panel" style="display:flex;flex-direction:column;gap:12px;" data-proto-id="mail-photos-bar">
                    <div style="display:flex;align-items:center;justify-content:space-between;">
                      <span style="font-size:var(--text-body);font-weight:700;">${m.photos.length} photos attached</span>
                      <button class="btn sm tinted ${state.mailHighlightSave ? "guide-ring" : ""}" data-act="mailSaveAllPhotos" data-val="${m.id}" data-proto-id="mail-save-all">
                        ${m.photos.every((p) => p.saved) ? "Saved to Files" : "Save all"}
                      </button>
                    </div>
                    <div class="files-grid">
                      ${m.photos.map((p, idx) => `
                        <button class="photo-tile" data-act="openMailPhoto" data-val="${m.id}:${idx}" data-proto-id="mail-photo-${idx}">
                          ${photoArt(p.art)}
                          <span class="photo-tile-label">${esc(p.title)}</span>
                        </button>
                      `).join("")}
                    </div>
                  </div>
                ` : ""}

                ${m.pdfs && m.pdfs.length ? `
                  <div style="display:flex;flex-direction:column;gap:10px;">
                    ${m.pdfs.map((pdf) => `
                      <button class="list-row clickable" data-act="openPdf" data-val="${esc(pdf.title)}:${pdf.pages}:${pdf.saved ? 1 : 0}" data-proto-id="mail-pdf-${esc(pdf.id)}">
                        <span style="color:var(--primary);">${ICONS.file}</span>
                        <div style="flex:1;">
                          <div style="font-size:var(--text-body);font-weight:700;">${esc(pdf.title)}</div>
                          <div style="font-size:var(--text-caption);color:var(--muted-foreground);">${pdf.pages} pages · PDF</div>
                        </div>
                        <span class="btn sm tinted">Open</span>
                      </button>
                    `).join("")}
                  </div>
                ` : ""}
              </div>
            </div>
          </div>
        `;
      }
    }

    const inboxUnread = state.emails.filter((m) => m.folder === "inbox" && m.unread).length;
    const draftsCount = state.emails.filter((m) => m.folder === "drafts").length;
    const filtered = (state.mailFolder === "outbox" ? state.outbox : state.emails.filter((m) => {
      if (state.mailFolder === "inbox") return m.folder === "inbox";
      if (state.mailFolder === "gmail" || state.mailFolder === "outlook") return m.folder === "inbox" && m.account === state.mailFolder;
      return m.folder === state.mailFolder;
    })).filter((m) => !state.mailSearch.trim() || (m.from + " " + m.subject + " " + m.preview).toLowerCase().includes(state.mailSearch.toLowerCase()));

    return `
      <div class="app-window split" data-proto-id="email-app">
        <aside class="split-sidebar" data-proto-id="email-sidebar">
          <div style="display:flex;align-items:center;gap:10px;padding:6px 8px 14px;">
            <div class="lc-icon mail" style="width:40px;height:40px;border-radius:12px;">${ICONS.mail}</div>
            <span style="font-size:var(--text-title-sm);font-weight:700;">Email</span>
          </div>
          <button class="sidenav-item ${state.mailFolder === "inbox" ? "active" : ""}" data-act="mailFolder" data-val="inbox" data-proto-id="mail-folder-inbox">
            <span>${enabledAccounts.length >= 2 ? "All inboxes" : "Inbox"}</span>
            ${inboxUnread ? `<span class="sidenav-count">${inboxUnread}</span>` : ""}
          </button>
          ${enabledAccounts.length >= 2 ? enabledAccounts.map((a) => {
            const cnt = state.emails.filter((m) => m.folder === "inbox" && m.account === a.id && m.unread).length;
            return `
              <button class="sidenav-item sub ${state.mailFolder === a.id ? "active" : ""}" data-act="mailFolder" data-val="${a.id}" data-proto-id="mail-folder-${a.id}">
                <span class="acct-dot" style="background:${a.color};"></span>
                <span>${esc(a.name)}</span>
                ${a.needsSignIn ? `<span class="sidenav-count" style="color:var(--destructive);">!</span>` : (cnt ? `<span class="sidenav-count">${cnt}</span>` : "")}
              </button>
            `;
          }).join("") : ""}
          <button class="sidenav-item ${state.mailFolder === "sent" ? "active" : ""}" data-act="mailFolder" data-val="sent" data-proto-id="mail-folder-sent"><span>Sent</span></button>
          <button class="sidenav-item ${state.mailFolder === "drafts" ? "active" : ""}" data-act="mailFolder" data-val="drafts" data-proto-id="mail-folder-drafts"><span>Drafts</span>${draftsCount ? `<span class="sidenav-count">${draftsCount}</span>` : ""}</button>
          ${state.outbox.length ? `<button class="sidenav-item ${state.mailFolder === "outbox" ? "active" : ""}" data-act="mailFolder" data-val="outbox" data-proto-id="mail-folder-outbox"><span>Outbox</span><span class="sidenav-count">${state.outbox.length}</span></button>` : ""}
          <button class="sidenav-item ${state.mailFolder === "trash" ? "active" : ""}" data-act="mailFolder" data-val="trash" data-proto-id="mail-folder-trash"><span>Trash</span></button>
        </aside>
        <div class="split-main">
          <header class="app-header no-fade">
            <div class="app-capsule">
              <h1 class="app-title">${state.mailFolder === "inbox" ? (enabledAccounts.length >= 2 ? "All inboxes" : "Inbox") : esc(state.mailFolder[0].toUpperCase() + state.mailFolder.slice(1))}</h1>
            </div>
            <div class="app-capsule right">
              <button class="btn compact prominent" data-act="mailStartCompose" data-proto-id="mail-write-btn">Write</button>
            </div>
          </header>
          <div class="app-body">
            ${!state.online ? `
              <div class="home-banner dark-banner" data-proto-id="mail-offline-banner">
                <div class="home-banner-body"><div class="home-banner-title">No internet right now</div><div class="home-banner-note">Emails you send wait in Outbox until you reconnect.</div></div>
                <button class="btn compact capsule" data-act="openSettingsPage" data-val="wifi">Fix Wi-Fi</button>
              </div>
            ` : ""}
            ${enabledAccounts.filter((a) => a.needsSignIn).map((a) => `
              <div class="home-banner dark-banner" data-proto-id="mail-signin-banner-${a.id}">
                <div class="home-banner-body"><div class="home-banner-title">Your ${esc(a.name)} emails are still here. New ones arrive once you sign in.</div></div>
                <button class="btn compact capsule" data-act="fixAccountSignIn" data-val="${a.id}">Sign in</button>
              </div>
            `).join("")}
            ${enabledAccounts.some((a) => a.syncing) ? `<div class="panel" style="margin-bottom:12px;font-weight:700;color:var(--primary);">Getting your email…</div>` : ""}

            <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
              <input class="text-field" type="text" value="${esc(state.mailSearch)}" placeholder="Search this folder" data-input="mailSearch" data-proto-id="mail-search">
            </div>

            ${state.mailError ? `
              <div class="caution-box" style="margin-bottom:14px;">
                ${ICONS.alert}
                <div style="flex:1;">Couldn’t refresh email right now.</div>
                <button class="btn sm tinted" data-act="scenario" data-val="happy">Try again</button>
              </div>
            ` : ""}

            ${state.mailLoading ? `
              <div style="display:flex;flex-direction:column;gap:10px;"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
            ` : filtered.length ? `
              <div style="display:flex;flex-direction:column;gap:10px;">
                ${filtered.map((m) => `
                  <button class="mail-row ${m.unread ? "unread" : ""}" data-act="mailOpen" data-val="${m.id}" data-proto-id="mail-row-${m.id}">
                    <div class="avatar" style="background:${m.color};">${esc(m.initials)}</div>
                    <div style="flex:1;min-width:0;">
                      <div style="display:flex;align-items:center;gap:8px;">
                        <span style="font-size:var(--text-body);font-weight:${m.unread ? 800 : 700};">${esc(m.from)}</span>
                        ${m.unread ? '<span class="unread-dot"></span>' : ""}
                        ${m.scam ? '<span class="status-tag fail">Possible scam</span>' : ""}
                        ${m.bill ? '<span class="status-tag info">Bill</span>' : ""}
                        <span style="margin-left:auto;font-size:var(--text-caption);color:var(--muted-foreground);">${esc(m.time)}</span>
                      </div>
                      <div style="font-size:var(--text-label);font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(m.subject)}</div>
                      <div style="font-size:var(--text-caption);color:var(--muted-foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${m.answered ? "You replied: " : ""}${esc(m.preview)}</div>
                    </div>
                  </button>
                `).join("")}
              </div>
            ` : `<div class="panel" style="text-align:center;color:var(--muted-foreground);font-size:var(--text-body);padding:34px;">${state.mailSearch ? "Nothing found in this folder." : "No messages here."}</div>`}
          </div>
        </div>
      </div>
    `;
  }

  function renderBrowserApp() {
    const t = activeTab();
    // Spec invariant: Padlock ONLY when Loaded && secure && !editingAddress
    const showPadlock = state.online && t.status === "Loaded" && t.secure && !state.editingAddress;
    let pageHtml = "";

    if (!state.online) {
      pageHtml = `
        <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center;padding:36px;" data-proto-id="browser-offline">
          <div style="color:var(--offline);">${ICONS.wifiOff}</div>
          <h2 style="margin:0;font-size:var(--text-title-lg);">You’re offline</h2>
          <p style="margin:0;font-size:var(--text-body);color:var(--site-muted);max-width:440px;">Websites need the internet. Grace can help you reconnect.</p>
          <button class="btn prominent" data-act="openSettingsPage" data-val="wifi" data-proto-id="browser-offline-fix">Fix Wi-Fi</button>
        </div>
      `;
    } else if (t.status === "LoadFailed") {
      pageHtml = `
        <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center;padding:36px;" data-proto-id="browser-load-failed">
          <h2 style="margin:0;font-size:var(--text-title-lg);">This page didn’t open.</h2>
          <p style="margin:0;font-size:var(--text-body);color:var(--site-muted);">The website took too long to answer or couldn’t be reached.</p>
          <button class="btn prominent" data-act="browserReload" data-proto-id="browser-retry">Try again</button>
        </div>
      `;
    } else if (t.status === "SecurityBlocked") {
      pageHtml = `
        <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center;padding:36px;" data-proto-id="browser-security-blocked">
          <div style="color:var(--destructive);">${ICONS.shield}</div>
          <h2 style="margin:0;font-size:var(--text-title-lg);color:var(--destructive);">Grace stopped this page</h2>
          <p style="margin:0;font-size:var(--text-body);color:var(--site-muted);max-width:460px;">This site’s security certificate isn’t safe. There is no bypass here.</p>
          <button class="btn prominent" data-act="browserGoNewTab" data-proto-id="browser-blocked-back">Back</button>
        </div>
      `;
    } else if (t.page === "newtab") {
      pageHtml = `
        <div style="max-width:740px;margin:46px auto;padding:0 24px;text-align:center;" data-proto-id="browser-newtab">
          <h2 style="margin:0 0 10px;font-size:var(--text-title-lg);color:var(--foreground);">You’re ready to browse the internet.</h2>
          <p style="margin:0 0 28px;font-size:var(--text-body);color:var(--muted-foreground);">Type a website or search above, or tap a recent website below.</p>
          ${state.recentSites.length ? `
            <div style="display:flex;justify-content:center;gap:18px;flex-wrap:wrap;margin-bottom:24px;">
              ${state.recentSites.map((s, idx) => `
                <div style="position:relative;width:154px;">
                  <button class="list-row clickable" style="flex-direction:column;align-items:center;padding:18px 12px;gap:10px;background:var(--card);box-shadow:var(--shadow-float);"
                    data-act="browserOpenSite" data-val="${esc(s.page)}" data-proto-id="recent-site-${esc(s.page)}">
                    <div class="avatar" style="background:${s.color};">${esc(s.short)}</div>
                    <span style="font-size:var(--text-caption);font-weight:700;text-align:center;">${esc(s.title)}</span>
                  </button>
                  <button style="position:absolute;top:6px;right:6px;width:28px;height:28px;border-radius:50%;border:0;background:var(--panel);font-weight:700;" data-act="removeRecentSite" data-val="${idx}" aria-label="Remove ${esc(s.title)}">×</button>
                </div>
              `).join("")}
            </div>
            <button class="btn sm tinted" data-act="askClearRecent" data-proto-id="recent-clear">Clear recent websites</button>
          ` : `<p style="color:var(--muted-foreground);">No recent websites.</p>`}
          <div style="margin-top:24px;display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
            <button class="btn sm tinted" data-act="openPrivateTab" data-proto-id="newtab-private-signin">${ICONS.shield}<span>Open Private sign-in</span></button>
            <button class="btn sm tinted" data-act="simulateBlockedSite" data-proto-id="newtab-test-blocked">Test blocked certificate</button>
          </div>
        </div>
      `;
    } else if (t.page === "chase") {
      const g = state.guideTarget;
      pageHtml = `
        <div class="site-brand-bar">
          <span>Chase Bill Pay · Online Portal</span>
          <span style="font-size:14px;opacity:.85;">${t.privateTab ? "Private Sign-In Session" : "Signed in · Checking ••4821"}</span>
        </div>
        <div class="site-card" data-proto-id="site-chase-${esc(t.siteStep)}">
          ${t.siteStep === "signin" ? `
            <h3 style="margin:0 0 12px;font-size:24px;">Sign in to Chase</h3>
            <p style="margin:0 0 16px;color:var(--site-muted);font-size:16px;">${t.privateTab ? "Private tab active — Grace stays off while you sign in." : "Enter your username and password."}</p>
            <div style="display:flex;flex-direction:column;gap:12px;">
              <input class="text-field" type="text" value="eleanor.home@example.com" aria-label="Username">
              <input class="text-field" type="password" value="••••••••••••" data-sensitive="true" aria-label="Password">
              <div style="display:flex;gap:10px;">
                <button class="btn compact prominent" data-act="chaseStep" data-val="account" data-proto-id="chase-signin-submit">Sign in</button>
                <button class="btn compact tinted" data-act="triggerSiteDialogType" data-val="blockedSignIn">Sign in with Google</button>
              </div>
            </div>
          ` : t.siteStep === "account" ? `
            <h3 style="margin:0 0 10px;font-size:24px;">Upcoming Bills</h3>
            <div style="padding:16px;border:1px solid var(--site-line);border-radius:14px;display:flex;align-items:center;justify-content:space-between;gap:14px;">
              <div>
                <div style="font-size:20px;font-weight:700;">Pacific Electric</div>
                <div style="color:var(--site-muted);font-size:15px;">Statement #PE-88412 · Due Fri, Nov 15</div>
                <div style="font-size:24px;font-weight:800;margin-top:6px;">$142.80</div>
              </div>
              <button class="btn compact prominent ${g && g.id === "chase-pay-btn" ? "guide-ring" : ""}" data-act="chaseStep" data-val="pay" data-proto-id="chase-pay-btn">
                ${g && g.id === "chase-pay-btn" ? `<span class="guide-tag">${esc(g.label)}</span>` : ""}
                Pay bill
              </button>
            </div>
            <div style="margin-top:16px;display:flex;gap:10px;">
              <button class="btn sm tinted" data-act="triggerSiteDialogType" data-val="download">Download PDF statement</button>
              <button class="btn sm tinted" data-act="toggleWebsiteKeyboard">Toggle Website Keyboard</button>
            </div>
          ` : t.siteStep === "pay" ? `
            <h3 style="margin:0 0 12px;font-size:24px;">Pay Pacific Electric</h3>
            <div style="display:flex;flex-direction:column;gap:12px;">
              <div class="${g && g.id === "chase-amount-input" ? "guide-ring" : ""}" style="border-radius:18px;">
                <label style="display:block;font-size:14px;font-weight:700;margin-bottom:4px;">Amount</label>
                <input class="text-field" type="text" value="$142.80" data-proto-id="chase-amount-input">
              </div>
              <div>
                <label style="display:block;font-size:14px;font-weight:700;margin-bottom:4px;">Pay date</label>
                <input class="text-field" type="text" value="Today, November 13">
              </div>
              <div>
                <label style="display:block;font-size:14px;font-weight:700;margin-bottom:4px;">From account</label>
                <input class="text-field" type="text" value="Checking ••4821 ($0.00 fee)">
              </div>
              <button class="btn compact prominent" data-act="chaseStep" data-val="review" data-proto-id="chase-continue-review">Continue to review</button>
            </div>
          ` : t.siteStep === "review" ? `
            <h3 style="margin:0 0 12px;font-size:24px;">Review Payment</h3>
            <div class="review-rows" style="margin-bottom:16px;">
              <div class="review-row"><span class="k">Payee</span><span class="v">Pacific Electric</span></div>
              <div class="review-row"><span class="k">Amount</span><span class="v">$142.80 (Fee $0.00)</span></div>
              <div class="review-row"><span class="k">Delivery date</span><span class="v">Today, November 13</span></div>
              <div class="review-row"><span class="k">From</span><span class="v">Checking ••4821</span></div>
            </div>
            <button class="btn compact prominent ${g && g.id === "chase-submit-btn" ? "guide-ring" : ""}" data-act="graceChip" data-val="approveBill" data-proto-id="chase-submit-btn">
              ${g && g.id === "chase-submit-btn" ? `<span class="guide-tag">${esc(g.label)}</span>` : ""}
              Submit payment
            </button>
          ` : `
            <div class="${g && g.id === "chase-receipt" ? "guide-ring done" : ""}" style="border-radius:16px;padding:12px;" data-proto-id="chase-receipt">
              <div style="display:flex;align-items:center;gap:10px;color:var(--ok);font-size:22px;font-weight:800;">${ICONS.check}<span>Payment Scheduled</span></div>
              <p style="margin:10px 0 0;font-size:16px;color:var(--site-muted);">Confirmation <strong>#CH-90412</strong> · $142.80 to Pacific Electric from Checking ••4821.</p>
            </div>
          `}
        </div>
      `;
    } else if (t.page === "clinic") {
      pageHtml = `
        <div class="site-brand-bar" style="background:var(--avatar-3);">
          <span>Oakridge Family Clinic</span>
          <span style="font-size:14px;">Patient Portal</span>
        </div>
        <div class="site-card" data-proto-id="site-clinic">
          <h3 style="margin:0 0 8px;font-size:24px;">Dr. Priya Patel — Wellness Visit</h3>
          <p style="margin:0 0 16px;color:var(--site-muted);">Tomorrow, Friday Nov 14 · 10:30 AM · Suite 210 · No prepayment required.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button class="btn sm tinted" data-act="triggerSiteDialogType" data-val="file">Upload insurance card</button>
            <button class="btn sm tinted" data-act="triggerSiteDialogType" data-val="permission">Start video check-in</button>
            <button class="btn sm tinted" data-act="triggerSiteDialogType" data-val="otherApp">Email clinic</button>
          </div>
        </div>
      `;
    } else {
      pageHtml = `
        <div class="site-brand-bar" style="background:var(--primary);">
          <span>Grace Practice Page</span>
          <span style="font-size:14px;">Safe sandbox</span>
        </div>
        <div class="site-card" data-proto-id="site-practice">
          <h3 style="margin:0 0 8px;font-size:24px;">Practice tapping & typing safely</h3>
          <p style="margin:0 0 16px;color:var(--site-muted);">Nothing on this page sends real money or changes real accounts.</p>
          <button class="btn compact prominent" data-act="practiceDone">Tap this practice button</button>
        </div>
      `;
    }

    return `
      <div class="browser-win" data-proto-id="browser-window">
        <div class="bz-tabs" data-proto-id="browser-tabs">
          ${state.tabs.map((tab) => `
            <button class="bz-tab ${tab.id === t.id ? "active" : ""} ${tab.privateTab ? "private" : ""}" data-act="browserSelectTab" data-val="${tab.id}" data-proto-id="browser-tab-${tab.id}">
              ${tab.privateTab ? ICONS.shield : ICONS.globe}
              <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;">${esc(tab.privateTab ? "Private · " + tab.title : tab.title)}</span>
              <span data-act="browserCloseTab" data-val="${tab.id}" data-stop="1" style="padding:2px 4px;font-weight:800;">×</span>
            </button>
          `).join("")}
          <button class="btn sm icon-only capsule" data-act="browserNewTab" aria-label="New tab" data-proto-id="browser-new-tab">${ICONS.plus}</button>
        </div>

        <div class="bz-bar" data-proto-id="browser-toolbar">
          <button class="btn sm icon-only capsule" data-act="browserGoNewTab" aria-label="Back" data-proto-id="browser-back">${ICONS.back}</button>
          <button class="btn sm icon-only capsule" data-act="browserReload" aria-label="Reload" data-proto-id="browser-reload">${ICONS.reload}</button>
          <div class="bz-addr-wrap">
            ${showPadlock ? `<span style="color:var(--ok);" aria-label="Secure HTTPS" data-proto-id="browser-padlock">${ICONS.lock}</span>` : ""}
            <input class="bz-addr-input" type="text" value="${esc(state.addressDraft)}" placeholder="Search or enter website address"
              data-input="browserAddr" data-proto-id="browser-address-bar">
            <button class="btn sm prominent" data-act="browserGo" data-proto-id="browser-go">Go</button>
          </div>
          ${t.privateTab ? `
            <button class="btn sm tinted" data-act="toggleSignInHelp" data-proto-id="browser-signin-help">Sign-in help</button>
          ` : `
            <button class="btn sm capsule" data-act="openPrivateTab" data-proto-id="browser-private-btn">${ICONS.shield}<span>Private sign-in</span></button>
          `}
        </div>

        ${state.addressNotice ? `<div style="padding:0 20px 8px;color:var(--destructive);font-size:var(--text-caption);font-weight:700;">${esc(state.addressNotice)}</div>` : ""}

        ${t.privateTab && state.signInHelpOpen ? `
          <div style="margin:0 14px 8px;padding:12px 16px;border-radius:18px;background:var(--card);box-shadow:var(--shadow-raised);display:flex;align-items:center;gap:12px;" data-proto-id="signin-help-bar">
            <span style="font-weight:700;font-size:var(--text-caption);">Need a sign-in code?</span>
            <button class="btn sm tinted" data-act="jumpSurface" data-val="Email">Open Grace Email</button>
            <button class="btn sm ${state.watchInboxActive ? "prominent" : "tinted"}" data-act="toggleWatchInbox">${state.watchInboxActive ? "Watching inbox (5 min)" : "Watch inbox"}</button>
          </div>
        ` : ""}

        ${state.downloads.length ? `
          <div style="margin:0 14px 8px;padding:10px 16px;border-radius:16px;background:var(--card);display:flex;align-items:center;gap:10px;" data-proto-id="browser-downloads-bar">
            ${ICONS.download}
            <span style="flex:1;font-weight:700;font-size:var(--text-caption);">${esc(state.downloads[0].name)} — ${esc(state.downloads[0].status)}</span>
            <button class="btn sm plain" data-act="clearDownloads">✕</button>
          </div>
        ` : ""}

        <div class="bz-page">${pageHtml}</div>
      </div>
    `;
  }

  function renderFilesApp() {
    return `
      <div class="app-window" data-proto-id="files-app">
        <header class="app-header">
          <div class="app-capsule">
            <div class="lc-icon files" style="width:42px;height:42px;border-radius:12px;">${ICONS.folder}</div>
            <h1 class="app-title">Files</h1>
          </div>
          <div class="app-capsule right">
            <div class="segmented" style="width:280px;" data-proto-id="files-tabs">
              <button class="seg-opt ${state.filesTab === "photos" ? "active" : ""}" data-act="filesSetTab" data-val="photos" data-proto-id="files-tab-photos">Photos</button>
              <button class="seg-opt ${state.filesTab === "docs" ? "active" : ""}" data-act="filesSetTab" data-val="docs" data-proto-id="files-tab-docs">Documents</button>
            </div>
          </div>
        </header>
        <div class="app-body">
          <div style="margin-bottom:18px;">
            <button class="grace-offer-line" style="width:auto;" data-act="graceChip" data-val="findPhoto" data-proto-id="files-ask-grace">
              <span class="grace-offer-sparkle">${ICONS.sparkle}</span>
              <span>Ask Grace to find anything</span>
            </button>
          </div>
          ${state.filesError ? `
            <div class="caution-box">${ICONS.alert}<span style="flex:1;">Couldn’t load your files right now.</span><button class="btn sm tinted" data-act="scenario" data-val="happy">Retry</button></div>
          ` : state.filesLoading ? `
            <div class="files-grid"><div class="skeleton" style="height:180px;"></div><div class="skeleton" style="height:180px;"></div><div class="skeleton" style="height:180px;"></div></div>
          ` : state.filesTab === "photos" ? (
            state.photos.length ? `
              <div class="files-grid" data-proto-id="files-photos-grid">
                ${state.photos.map((p, idx) => `
                  <button class="photo-tile ${state.filesHighlightId === p.id ? "guide-ring" : ""}" data-act="openFilesPhoto" data-val="${idx}" data-proto-id="files-photo-${p.id}">
                    ${state.filesHighlightId === p.id ? '<span class="guide-tag">Found it</span>' : ""}
                    ${photoArt(p.art)}
                    <span class="photo-tile-label">${esc(p.title)} · ${esc(p.date)}</span>
                  </button>
                `).join("")}
              </div>
            ` : `
              <div class="lc-photo-grid" style="max-width:620px;" data-proto-id="files-photos-empty">
                <div class="lc-photo-frame" style="min-height:180px;"><span class="lc-empty-hint">Photos you save from email will appear here.</span></div>
                <div class="lc-photo-frame" style="min-height:180px;"></div>
              </div>
            `
          ) : (
            state.docs.length ? `
              <div style="display:flex;flex-direction:column;gap:10px;max-width:780px;" data-proto-id="files-docs-list">
                ${state.docs.map((d) => `
                  <button class="list-row clickable" data-act="openPdf" data-val="${esc(d.title)}:${d.pages}:1" data-proto-id="files-doc-${d.id}">
                    <span style="color:var(--primary);">${ICONS.file}</span>
                    <div style="flex:1;">
                      <div style="font-size:var(--text-body);font-weight:700;">${esc(d.title)}</div>
                      <div style="font-size:var(--text-caption);color:var(--muted-foreground);">Saved ${esc(d.date)} · ${d.pages} pages</div>
                    </div>
                    <span style="color:var(--chevron);">${ICONS.forward}</span>
                  </button>
                `).join("")}
              </div>
            ` : `<div class="panel" style="color:var(--muted-foreground);font-size:var(--text-body);">No documents saved yet.</div>`
          )}
        </div>
      </div>
    `;
  }

  function renderPasswordsApp() {
    const filtered = state.passwords.filter((p) => !state.passwordSearch.trim() || (p.site + p.user + p.origin).toLowerCase().includes(state.passwordSearch.toLowerCase()));
    return `
      <div class="app-window" data-proto-id="passwords-app">
        <header class="app-header">
          <div class="app-capsule">
            <div class="lc-icon pass" style="width:42px;height:42px;border-radius:12px;">${ICONS.key}</div>
            <h1 class="app-title">Passwords</h1>
          </div>
          <div class="app-capsule right">
            <button class="btn compact tinted" data-act="cyclePasswordsMode" data-proto-id="passwords-mode-btn">${esc(state.passwordsMode)}</button>
            <button class="btn compact tinted" data-act="openPasswordBackupModal" data-proto-id="passwords-backup-btn">Backup</button>
            <button class="btn compact prominent" data-act="togglePasswordForm" data-proto-id="passwords-add-btn">${ICONS.plus}<span>Add</span></button>
          </div>
        </header>
        <div class="app-body">
          <div class="panel" style="display:flex;align-items:center;gap:12px;margin-bottom:18px;" data-proto-id="passwords-privacy-bar">
            <span style="color:var(--primary);">${ICONS.shield}</span>
            <span style="font-size:var(--text-label);font-weight:600;">Private screen — kept encrypted on this tablet. Grace and the microphone stay off here.</span>
          </div>

          ${state.passwordsMode === "LockedVault" ? `
            <div class="panel" style="max-width:520px;margin:40px auto;text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;" data-proto-id="passwords-locked">
              ${ICONS.lock}
              <h2 style="margin:0;font-size:var(--text-title);">Unlock Passwords</h2>
              <p style="margin:0;color:var(--muted-foreground);">Use your tablet PIN to open your saved passwords.</p>
              <button class="btn prominent" data-act="unlockPasswords" data-proto-id="passwords-unlock-btn">Unlock vault</button>
            </div>
          ` : state.passwordsMode === "UnavailableVault" ? `
            <div class="caution-box" style="max-width:640px;">${ICONS.alert}<span>Set a tablet screen lock PIN before saving encrypted passwords.</span></div>
          ` : `
            ${state.passwordFormOpen ? `
              <div class="panel" style="max-width:680px;margin-bottom:18px;display:flex;flex-direction:column;gap:12px;" data-proto-id="passwords-add-form">
                <div style="font-size:var(--text-body);font-weight:700;">Add a saved password</div>
                <input class="text-field" id="pwSite" type="text" placeholder="Website name (e.g. Water Utility)">
                <input class="text-field" id="pwUser" type="text" placeholder="Email or username">
                <input class="text-field" id="pwSecret" type="password" placeholder="Password" data-sensitive="true">
                <div style="display:flex;gap:10px;">
                  <button class="btn compact prominent" data-act="saveNewPassword" data-proto-id="passwords-save-new">Save on tablet</button>
                  <button class="btn compact tinted" data-act="togglePasswordForm">Cancel</button>
                </div>
              </div>
            ` : ""}

            <input class="text-field" style="max-width:680px;margin-bottom:14px;" type="text" value="${esc(state.passwordSearch)}" placeholder="Search saved passwords" data-input="passwordSearch" data-proto-id="passwords-search">

            <div style="display:flex;flex-direction:column;gap:10px;max-width:820px;">
              ${filtered.length ? filtered.map((p) => {
                const shown = Boolean(state.revealedPasswordIds[p.id]);
                return `
                  <div class="list-row" data-proto-id="password-row-${p.id}">
                    <div style="flex:1;min-width:0;">
                      <div style="font-size:var(--text-body);font-weight:700;">${esc(p.site)}</div>
                      <div style="font-size:var(--text-caption);color:var(--muted-foreground);">${esc(p.user)} · <span style="font-family:var(--font-mono);">${shown ? esc(p.secret) : "••••••••••••"}</span></div>
                    </div>
                    <button class="btn sm tinted" data-act="toggleRevealPw" data-val="${p.id}" data-proto-id="pw-reveal-${p.id}">${shown ? ICONS.eyeOff : ICONS.eye}<span>${shown ? "Hide" : "Show"}</span></button>
                    <button class="btn sm tinted" data-act="copyPw" data-val="${p.id}" data-proto-id="pw-copy-${p.id}">${ICONS.copy}<span>Copy</span></button>
                    <button class="btn sm tinted-warn" data-act="deletePw" data-val="${p.id}" aria-label="Delete">${ICONS.trash}</button>
                  </div>
                `;
              }).join("") : `<div class="panel" style="color:var(--muted-foreground);">No saved passwords yet.</div>`}
            </div>
          `}
        </div>
      </div>
    `;
  }

  function renderSettingsApp() {
    // Spec invariant: Settings header names the open page with its icon, NEVER "Settings"!
    // Account page is named "Set up Grace" until signed in.
    const nav = [
      { id: "text", label: "Text size", icon: ICONS.text },
      { id: "brightness", label: "Brightness", icon: ICONS.sun },
      { id: "voice", label: "Voice", icon: ICONS.volume },
      { id: "wifi", label: "Wi-Fi", icon: state.online ? ICONS.wifi : ICONS.wifiOff },
      { id: "accounts", label: "Email & calendar", icon: ICONS.mail },
      { id: "account", label: state.graceSignedIn ? "Account" : "Set up Grace", icon: ICONS.user },
      { id: "privacy", label: "Saved details", icon: ICONS.info },
    ];
    const currentNav = nav.find((n) => n.id === state.settingsPage) || nav[0];
    let body = "";

    if (state.settingsPage === "text") {
      body = `
        <div style="max-width:720px;display:flex;flex-direction:column;gap:18px;" data-proto-id="settings-text-size">
          ${state.prefSaveFailed ? `<div class="caution-box">${ICONS.alert}<span style="flex:1;">Your setting wasn’t saved yet.</span><button class="btn sm tinted" data-act="retryPrefSave">Retry</button></div>` : ""}
          <div class="segmented" style="width:100%;">
            ${[{ v: 90, l: "Smaller" }, { v: 100, l: "Normal" }, { v: 115, l: "Larger" }, { v: 130, l: "Largest" }].map((o) => `
              <button class="seg-opt ${state.textSize === o.v ? "active" : ""}" data-act="setTextSize" data-val="${o.v}" data-proto-id="text-size-${o.v}">${o.l} (${o.v}%)</button>
            `).join("")}
          </div>
          <div class="panel">
            <div style="font-size:var(--text-lead);font-weight:600;margin-bottom:6px;">Sample preview</div>
            <div style="font-size:var(--text-body);color:var(--muted-foreground);">Good morning. Your next appointment with Dr. Patel is tomorrow at 10:30 AM.</div>
          </div>
          ${state.prevTextSize !== null ? `<div><button class="btn compact tinted" data-act="undoTextSize" data-proto-id="text-size-undo">Undo (${state.prevTextSize}%)</button></div>` : ""}
        </div>
      `;
    } else if (state.settingsPage === "brightness") {
      body = `
        <div style="max-width:720px;display:flex;flex-direction:column;gap:18px;" data-proto-id="settings-brightness">
          <div class="panel" style="display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;justify-content:space-between;font-size:var(--text-body);font-weight:700;"><span>Screen brightness</span><span>${state.brightness}%</span></div>
            <input type="range" min="20" max="100" value="${state.brightness}" data-input="brightness" style="width:100%;accent-color:var(--primary);" data-proto-id="brightness-slider">
          </div>
          <div class="list-row" style="justify-content:space-between;">
            <div>
              <div style="font-size:var(--text-body);font-weight:700;">Night dimming (9 PM – 7 AM)</div>
              <div style="font-size:var(--text-caption);color:var(--muted-foreground);">Halves screen brightness overnight, never below 20%.</div>
            </div>
            <button class="toggle-switch ${state.nightDimming ? "on" : ""}" data-act="toggleNightDimming" data-proto-id="night-dimming-toggle"><span class="toggle-knob"></span></button>
          </div>
        </div>
      `;
    } else if (state.settingsPage === "voice") {
      body = `
        <div style="max-width:720px;display:flex;flex-direction:column;gap:16px;" data-proto-id="settings-voice">
          <div class="list-row" style="justify-content:space-between;">
            <div>
              <div style="font-size:var(--text-body);font-weight:700;">Read replies aloud</div>
              <div style="font-size:var(--text-caption);color:var(--muted-foreground);">Every reply is also written on screen.</div>
            </div>
            <button class="toggle-switch ${state.voiceOutput ? "on" : ""}" data-act="toggleVoiceOutput" data-proto-id="settings-voice-output"><span class="toggle-knob"></span></button>
          </div>
          <div class="panel">
            <div style="font-size:var(--text-label);font-weight:700;margin-bottom:10px;">Speaking speed</div>
            <div class="segmented" style="width:100%;">
              ${["Slower", "Normal", "Faster"].map((sp) => `<button class="seg-opt ${state.pace === sp ? "active" : ""}" data-act="setPace" data-val="${sp}">${sp}</button>`).join("")}
            </div>
            <div style="margin-top:14px;"><button class="btn compact tinted" data-act="playSample" data-proto-id="settings-play-sample">Play a sample</button></div>
          </div>
          <div class="list-row" style="justify-content:space-between;">
            <div>
              <div style="font-size:var(--text-body);font-weight:700;">Say “Hey Grace” to wake</div>
              <div style="font-size:var(--text-caption);color:var(--muted-foreground);">${state.wakeUnavailable ? "Wake detection is unavailable on this device." : "Listens locally on this tablet only for the wake phrase."}</div>
            </div>
            <button class="toggle-switch ${state.wakeEnabled && !state.wakeUnavailable ? "on" : ""}" data-act="toggleWake" ${state.wakeUnavailable ? "disabled" : ""} data-proto-id="settings-wake-toggle"><span class="toggle-knob"></span></button>
          </div>
          <div><button class="btn sm tinted" data-act="toggleWakeUnavailable">Toggle wake unavailable state</button></div>
        </div>
      `;
    } else if (state.settingsPage === "wifi") {
      const shownNets = state.wifiShowAll ? state.wifiNetworks : state.wifiNetworks.slice(0, 4);
      body = `
        <div style="max-width:740px;display:flex;flex-direction:column;gap:14px;" data-proto-id="settings-wifi">
          ${state.wifiJoinTarget ? `
            <div class="panel" style="display:flex;flex-direction:column;gap:12px;" data-proto-id="wifi-join-form">
              <div style="font-size:var(--text-body-lg);font-weight:700;">Join ${esc(state.wifiJoinTarget.ssid)}</div>
              <div style="font-size:var(--text-caption);color:var(--muted-foreground);">Grace won’t see what you type.</div>
              ${state.wifiJoinTarget.err ? `<div class="caution-box">${ICONS.alert}<span>${esc(state.wifiJoinTarget.err)}</span></div>` : ""}
              <div style="display:flex;gap:10px;">
                <input class="text-field" type="${state.wifiJoinTarget.showPw ? "text" : "password"}" value="${esc(state.wifiJoinTarget.pw)}" placeholder="Wi-Fi password (try 'wrong' for error)" data-input="wifiPw" data-sensitive="true" data-proto-id="wifi-pw-input">
                <button class="btn compact tinted" data-act="wifiToggleShowPw">${state.wifiJoinTarget.showPw ? "Hide" : "Show"}</button>
              </div>
              <div style="display:flex;gap:10px;">
                <button class="btn compact prominent" data-act="wifiSubmitJoin" data-proto-id="wifi-join-submit">Connect</button>
                <button class="btn compact tinted" data-act="wifiCancelJoin">Cancel</button>
              </div>
            </div>
          ` : `
            ${shownNets.map((n) => `
              <button class="list-row clickable" data-act="wifiSelectNetwork" data-val="${esc(n.ssid)}" data-proto-id="wifi-net-${esc(n.ssid)}">
                <span style="color:${n.connected ? "var(--ok)" : "var(--primary)"}">${ICONS.wifi}</span>
                <div style="flex:1;">
                  <div style="font-size:var(--text-body);font-weight:700;">${esc(n.ssid)} ${n.connected ? '<span class="status-tag ok" style="margin-left:8px;">Connected</span>' : ""}</div>
                  <div style="font-size:var(--text-caption);color:var(--muted-foreground);">${n.remembered ? "Remembered" : (n.captive ? "Sign-in page required" : "Secured")} · Signal ${n.bars}/3</div>
                </div>
                <span style="color:var(--chevron);">${ICONS.forward}</span>
              </button>
            `).join("")}
            ${state.wifiNetworks.length > 4 ? `
              <div><button class="btn sm tinted" data-act="wifiToggleMore" data-proto-id="wifi-show-more">${state.wifiShowAll ? "Show fewer" : "Show more"}</button></div>
            ` : ""}
          `}
        </div>
      `;
    } else if (state.settingsPage === "accounts") {
      if (state.accountsSubpage === "add") {
        const providers = ["Gmail", "Outlook", "Yahoo", "iCloud", "AOL", "Other email"];
        body = `
          <div style="max-width:720px;display:flex;flex-direction:column;gap:16px;" data-proto-id="settings-add-account">
            <button class="btn sm tinted" style="align-self:flex-start;" data-act="accountsBack">${ICONS.back}<span>Back to accounts</span></button>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;">
              ${providers.map((pr) => `<button class="list-row clickable" style="justify-content:center;font-weight:700;font-size:var(--text-body);" data-act="addEmailProvider" data-val="${esc(pr)}" data-proto-id="provider-${esc(pr.toLowerCase().replace(/\s+/g, "-"))}">${esc(pr)}</button>`).join("")}
            </div>
          </div>
        `;
      } else {
        body = `
          <div style="max-width:740px;display:flex;flex-direction:column;gap:14px;" data-proto-id="settings-email-accounts">
            ${state.emailAccounts.map((a) => `
              <div class="panel" style="display:flex;flex-direction:column;gap:12px;" data-proto-id="settings-acct-${a.id}">
                <div style="display:flex;align-items:center;gap:12px;">
                  <span class="acct-dot" style="background:${a.color};width:14px;height:14px;"></span>
                  <div style="flex:1;">
                    <div style="font-size:var(--text-body);font-weight:700;">${esc(a.name)}</div>
                    <div style="font-size:var(--text-caption);color:var(--muted-foreground);">${esc(a.address)}</div>
                  </div>
                  <button class="btn sm tinted-warn" data-act="askRemoveAccount" data-val="${a.id}" data-proto-id="acct-remove-${a.id}">Remove</button>
                </div>
                <div style="display:flex;gap:18px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--border);">
                  <label style="display:inline-flex;align-items:center;gap:8px;font-weight:700;"><button class="toggle-switch ${a.emailOn ? "on" : ""}" data-act="toggleAcctCap" data-val="${a.id}:emailOn"><span class="toggle-knob"></span></button><span>Email</span></label>
                  <label style="display:inline-flex;align-items:center;gap:8px;font-weight:700;"><button class="toggle-switch ${a.calOn ? "on" : ""}" data-act="toggleAcctCap" data-val="${a.id}:calOn"><span class="toggle-knob"></span></button><span>Calendar</span></label>
                  <label style="display:inline-flex;align-items:center;gap:8px;font-weight:700;"><button class="toggle-switch ${a.contactsOn ? "on" : ""}" data-act="toggleAcctCap" data-val="${a.id}:contactsOn"><span class="toggle-knob"></span></button><span>Contacts</span></label>
                </div>
              </div>
            `).join("")}
            <div><button class="btn compact prominent" data-act="accountsShowAdd" data-proto-id="settings-add-email-btn">${ICONS.plus}<span>Add an email</span></button></div>
          </div>
        `;
      }
    } else if (state.settingsPage === "account") {
      body = `
        <div style="max-width:740px;display:flex;flex-direction:column;gap:16px;" data-proto-id="settings-grace-account">
          <div class="panel" style="display:flex;align-items:center;gap:12px;">
            <span style="color:var(--primary);">${ICONS.shield}</span>
            <span style="font-size:var(--text-caption);font-weight:700;">Capture-protected screen (FLAG_SECURE)</span>
          </div>
          ${state.graceSignedIn ? `
            <div class="panel" style="display:flex;flex-direction:column;gap:10px;">
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <div style="font-size:var(--text-body-lg);font-weight:700;">Grace Account · ${esc(savedName() || "Signed in")}</div>
                <span class="status-tag ${state.gracePlan === "PlanActive" ? "ok" : "warn"}">${state.gracePlan === "PlanActive" ? "Membership active" : "Plan inactive"}</span>
              </div>
              <div style="font-size:var(--text-caption);color:var(--muted-foreground);">Tablet sign-in code: <strong style="font-family:var(--font-mono);">${esc(state.signInCode)}</strong></div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;">
                <button class="btn compact tinted" data-act="startSetup" data-proto-id="settings-run-setup-again">Run set-up again</button>
                <button class="btn compact tinted" data-act="toggleGracePlan">Toggle plan state</button>
                <button class="btn compact tinted-warn" data-act="signOutGrace" data-proto-id="settings-sign-out">Sign out</button>
              </div>
            </div>
          ` : `
            <div class="panel" style="display:flex;flex-direction:column;gap:12px;">
              <div style="font-size:var(--text-body-lg);font-weight:700;">Sign in to Grace</div>
              <div style="font-size:var(--text-body);color:var(--muted-foreground);">Enter your 6-digit email sign-in code or continue with Google.</div>
              <div style="display:flex;gap:10px;">
                <button class="btn compact prominent" data-act="signInGrace" data-proto-id="settings-sign-in-grace">Sign in with code ${esc(state.signInCode)}</button>
                <button class="btn compact tinted" data-act="startSetup">Run set-up</button>
              </div>
            </div>
          `}
        </div>
      `;
    } else {
      body = `
        <div style="max-width:740px;display:flex;flex-direction:column;gap:18px;" data-proto-id="settings-saved-details">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <div style="font-size:var(--text-body);font-weight:700;">Saved details Grace remembers</div>
            ${state.savedDetails.length ? `<button class="btn sm tinted-warn" data-act="askClearSavedDetails" data-proto-id="saved-clear-all">Clear all</button>` : ""}
          </div>
          ${state.savedDetails.length ? `
            <div style="display:flex;flex-direction:column;gap:10px;">
              ${state.savedDetails.map((d) => `
                <div class="list-row" data-proto-id="saved-detail-${d.id}">
                  <div style="flex:1;">
                    <div style="font-size:var(--text-caption);color:var(--muted-foreground);font-weight:700;">${esc(d.label)} · ${esc(d.scope)}</div>
                    <div style="font-size:var(--text-body);font-weight:700;">${esc(d.value)}</div>
                  </div>
                  <button class="btn sm tinted-warn" data-act="deleteSavedDetail" data-val="${d.id}" data-proto-id="saved-del-${d.id}">Delete</button>
                </div>
              `).join("")}
            </div>
          ` : `<div class="panel" style="color:var(--muted-foreground);">No saved details. Removing your name also clears it from the Home greeting.</div>`}

          <div class="panel" style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
            <div>
              <div style="font-size:var(--text-body);font-weight:700;">Browsing data</div>
              <div style="font-size:var(--text-caption);color:var(--muted-foreground);">Clears website sign-ins, cookies, and site permissions.</div>
            </div>
            <button class="btn compact tinted-warn" data-act="askClearBrowsing" data-proto-id="settings-clear-browsing">Clear browsing data</button>
          </div>

          <div class="panel" data-proto-id="settings-about">
            <div style="font-size:var(--text-body);font-weight:700;">Grace tablet · 0.1</div>
            <div style="font-size:var(--text-caption);color:var(--muted-foreground);">Everything is up to date.</div>
          </div>
        </div>
      `;
    }

    return `
      <div class="app-window split" data-proto-id="settings-app">
        <aside class="split-sidebar" data-proto-id="settings-sidebar">
          ${nav.map((item) => `
            <button class="sidenav-item ${state.settingsPage === item.id ? "active" : ""}" data-act="openSettingsPage" data-val="${item.id}" data-proto-id="settings-nav-${item.id}">
              ${item.icon}
              <span>${esc(item.label)}</span>
            </button>
          `).join("")}
        </aside>
        <div class="split-main">
          <header class="app-header no-fade">
            <div class="app-capsule" data-proto-id="settings-page-header">
              <span style="color:var(--primary);display:inline-flex;">${currentNav.icon}</span>
              <h1 class="app-title">${esc(currentNav.label)}</h1>
            </div>
          </header>
          <div class="app-body">${body}</div>
        </div>
      </div>
    `;
  }

  function renderSetupFlow() {
    const step = SETUP_STEPS[state.setupStep - 1] || SETUP_STEPS[0];
    if (state.setupClosedWindow && state.setupStep === 10) {
      return renderHome();
    }
    const pct = Math.round((step.n / 10) * 100);
    return `
      <section class="grace-window" data-proto-id="setup-screen">
        <header class="grace-header">
          <div class="grace-capsule title-cap liquid-glass">
            <span class="grace-orb"><span class="grace-orb-inner">G</span></span>
            <span class="grace-name">Grace</span>
          </div>
          <div class="grace-capsule liquid-glass">
            <button class="btn compact plain ${step.n === 9 ? "guide-ring" : ""}" data-act="closeGrace" data-proto-id="setup-close">
              ${step.n === 9 ? '<span class="guide-tag">Tap here</span>' : ""}
              ${ICONS.close}<span>Close</span>
            </button>
          </div>
        </header>
        <div style="padding:96px 40px 28px;flex:1;display:flex;flex-direction:column;gap:20px;overflow-y:auto;">
          <div style="display:flex;flex-direction:column;gap:8px;" data-proto-id="setup-progress">
            <div style="display:flex;justify-content:space-between;font-size:var(--text-caption);font-weight:700;color:var(--muted-foreground);">
              <span>${esc(step.title)}</span>
              <span>Step ${step.n} of 10</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
          </div>

          <div class="bubble-grace" style="max-width:86%;">
            <span class="voice-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            <span>${esc(step.prompt)}</span>
          </div>

          ${step.n === 3 ? `
            <input class="text-field" style="max-width:480px;" type="text" value="${esc(savedName())}" placeholder="Your name" data-input="setupName" data-proto-id="setup-name-input">
          ` : step.n === 4 ? `
            <div class="segmented" style="max-width:520px;">
              ${["Slower", "Normal", "Faster"].map((sp) => `<button class="seg-opt ${state.pace === sp ? "active" : ""}" data-act="setPace" data-val="${sp}">${sp}</button>`).join("")}
            </div>
          ` : step.n === 5 ? `
            <div class="segmented" style="max-width:640px;">
              ${[{ v: 90, l: "Smaller" }, { v: 100, l: "Normal" }, { v: 115, l: "Larger" }, { v: 130, l: "Largest" }].map((o) => `<button class="seg-opt ${state.textSize === o.v ? "active" : ""}" data-act="setTextSize" data-val="${o.v}">${o.l}</button>`).join("")}
            </div>
          ` : step.n === 7 || step.n === 8 ? `
            <div style="display:flex;gap:12px;align-items:center;max-width:680px;">
              <div class="grace-input-wrap liquid-field ${step.n === 8 ? "guide-ring" : ""}" style="flex:1;">
                ${step.n === 8 ? '<span class="guide-tag">Tap here to type</span>' : ""}
                <input class="grace-input" type="text" placeholder="Type hello to Grace…" data-act="setupNext">
              </div>
              <button class="mic-btn on ${step.n === 7 ? "guide-ring" : ""}" data-act="setupNext" data-proto-id="setup-talk-btn">
                ${step.n === 7 ? '<span class="guide-tag">Tap here to talk</span>' : ""}
                ${ICONS.mic}<span>Talk</span>
              </button>
            </div>
          ` : ""}

          ${state.setupEndFailed ? `
            <div class="caution-box">${ICONS.alert}<span style="flex:1;">Grace needs internet and sign-in to finish set-up.</span><button class="btn sm tinted" data-act="setupFinishRetry">Retry</button></div>
          ` : ""}

          <div style="margin-top:auto;display:flex;align-items:flex-end;justify-content:space-between;gap:16px;">
            <div style="font-size:var(--text-caption);color:var(--muted-foreground);max-width:520px;">${esc(step.cost)}</div>
            <div style="display:flex;gap:12px;">
              ${step.skippable ? `<button class="btn compact tinted" data-act="setupSkip" data-proto-id="setup-not-now">Not now</button>` : ""}
              <button class="btn compact prominent" data-act="setupNext" data-proto-id="setup-next">${step.n === 10 ? "Finish set-up" : "Next"}</button>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function renderSleepScreen() {
    if (state.readiness !== "Sleeping") return "";
    const nextEv = state.events[0];
    const hint = state.wakeEnabled && !state.wakeUnavailable ? "Say “Hey Grace”, or touch the screen" : "Touch the screen to wake it";
    return `
      <div class="sleep-screen" data-act="wakeFromSleep" role="button" tabindex="0" aria-label="Wake tablet" data-proto-id="sleep-screen">
        <div style="text-align:center;">
          <div class="sleep-clock" data-proto-id="sleep-clock">9:42</div>
          <div class="sleep-date">Thursday, November 13</div>
        </div>
        ${nextEv ? `
          <div class="sleep-next-pill" data-proto-id="sleep-next-event">
            ${ICONS.calendar}
            <span>${esc(nextEv.dateLabel)}: ${esc(nextEv.title)}, ${esc(nextEv.time)}</span>
          </div>
        ` : "<div></div>"}
        <div style="display:flex;flex-direction:column;align-items:center;gap:16px;">
          <span class="grace-orb md"><span class="grace-orb-inner">G</span></span>
          <div class="sleep-hint" data-proto-id="sleep-hint">${esc(hint)}</div>
        </div>
      </div>
    `;
  }

  function renderStartupScreen() {
    if (state.readiness !== "Starting" && state.readiness !== "StartupFailed") return "";
    const failed = state.readiness === "StartupFailed";
    return `
      <div class="startup-screen" data-proto-id="startup-screen">
        <span class="grace-orb lg"><span class="grace-orb-inner">G</span></span>
        <h1 style="margin:0;font-size:var(--text-display-sm);">${failed ? "Grace couldn’t start" : "Starting Grace…"}</h1>
        ${failed ? `
          <p style="margin:0;max-width:480px;font-size:var(--text-body);color:var(--muted-foreground);">Something stopped the tablet from finishing startup. Nothing was lost.</p>
          <button class="btn prominent" data-act="retryStartup" data-proto-id="startup-retry">Try again</button>
        ` : `<p style="margin:0;font-size:var(--text-body);color:var(--muted-foreground);">Getting your tablet ready</p>`}
      </div>
    `;
  }

  function renderViewersAndModals() {
    let out = "";

    // Photo Viewer
    if (state.photoViewer) {
      const v = state.photoViewer;
      const item = v.items[v.index];
      out += `
        <div class="viewer-overlay" data-proto-id="photo-viewer">
          <header class="app-header">
            <div class="app-capsule">
              <button class="btn compact plain" data-act="closePhotoViewer" data-proto-id="photo-viewer-back">${ICONS.back}<span>Back</span></button>
              <h1 class="app-title">${esc(item.title)} (${v.index + 1} of ${v.items.length})</h1>
            </div>
            <div class="app-capsule right">
              ${v.source === "files" ? `
                <button class="btn compact tinted" data-act="shareViewedPhoto" data-proto-id="photo-viewer-share">${ICONS.share}<span>Share</span></button>
                <button class="btn compact tinted-warn" data-act="deleteViewedPhoto" data-proto-id="photo-viewer-delete">${ICONS.trash}<span>Delete</span></button>
              ` : `
                <button class="btn compact prominent" data-act="saveViewedMailPhoto" data-proto-id="photo-viewer-save">${item.saved ? "Saved" : "Save to Files"}</button>
              `}
            </div>
          </header>
          <div class="viewer-stage">
            ${v.index > 0 ? `<button class="btn icon-only capsule" style="position:absolute;left:22px;" data-act="photoViewerStep" data-val="-1" aria-label="Previous photo">${ICONS.back}</button>` : ""}
            <div style="width:760px;max-width:100%;aspect-ratio:4/3;border-radius:var(--r-photo);overflow:hidden;box-shadow:var(--shadow-dialog);">${photoArt(item.art)}</div>
            ${v.index < v.items.length - 1 ? `<button class="btn icon-only capsule" style="position:absolute;right:22px;" data-act="photoViewerStep" data-val="1" aria-label="Next photo">${ICONS.forward}</button>` : ""}
          </div>
        </div>
      `;
    }

    // PDF Viewer (exact "Page n of N" pagination)
    if (state.pdfViewer) {
      const d = state.pdfViewer;
      out += `
        <div class="viewer-overlay" data-proto-id="pdf-viewer">
          <header class="app-header">
            <div class="app-capsule">
              <button class="btn compact plain" data-act="closePdfViewer" data-proto-id="pdf-viewer-back">${ICONS.back}<span>Back</span></button>
              <h1 class="app-title">${esc(d.title)}</h1>
            </div>
            <div class="app-capsule right">
              <span style="padding:0 12px;font-weight:700;font-size:var(--text-label);" data-proto-id="pdf-page-num">Page ${d.page} of ${d.pages}</span>
              ${d.canSave ? `<button class="btn compact prominent" data-act="saveViewedPdf">${d.saved ? "Saved" : "Save to Files"}</button>` : ""}
            </div>
          </header>
          <div class="viewer-stage">
            <button class="btn icon-only capsule" style="position:absolute;left:22px;" data-act="pdfStep" data-val="-1" ${d.page <= 1 ? "disabled" : ""} aria-label="Previous page">${ICONS.back}</button>
            <div class="site-card" style="width:620px;min-height:460px;margin:0;">
              <div style="font-size:14px;color:var(--site-muted);margin-bottom:10px;">${esc(d.title)} · Page ${d.page} of ${d.pages}</div>
              <h3 style="margin:0 0 12px;font-size:24px;">Document Preview — Page ${d.page}</h3>
              <p style="font-size:18px;line-height:1.55;color:var(--site-muted);">Oakridge Family Clinic wellness visit summary and preparation instructions. Bring your current medication list; no fasting is needed for this visit.</p>
            </div>
            <button class="btn icon-only capsule" style="position:absolute;right:22px;" data-act="pdfStep" data-val="1" ${d.page >= d.pages ? "disabled" : ""} aria-label="Next page">${ICONS.forward}</button>
          </div>
        </div>
      `;
    }

    // Website Request Dialog (holds Grace tasks & notices until answered)
    if (state.websiteRequest) {
      const r = state.websiteRequest;
      let inner = "";
      if (r.type === "alert" || r.type === "confirm" || r.type === "prompt") {
        inner = `
          <h2 class="modal-title">${esc(r.title)}</h2>
          <div style="font-size:var(--text-caption);font-weight:700;color:var(--muted-foreground);">This message is from ${esc(r.site)}, not from Grace.</div>
          <div class="panel" style="font-size:var(--text-body);">${esc(r.body)}</div>
          ${r.type === "prompt" ? `<input class="text-field" type="text" value="${esc(r.value || "")}" aria-label="Website prompt">` : ""}
          <div class="modal-actions">
            ${r.type !== "alert" ? `<button class="btn compact tinted" data-act="answerSiteDialog" data-val="cancel">Cancel</button>` : ""}
            <button class="btn compact prominent" data-act="answerSiteDialog" data-val="ok">OK</button>
          </div>
        `;
      } else if (r.type === "download") {
        inner = `
          <h2 class="modal-title">Save file from ${esc(r.site)}?</h2>
          <div class="panel"><strong>${esc(r.file)}</strong> · ${esc(r.size)}</div>
          <div class="modal-actions">
            <button class="btn compact tinted" data-act="answerSiteDialog" data-val="decline">Don’t save</button>
            <button class="btn compact prominent" data-act="answerSiteDialog" data-val="saveDownload">Save file</button>
          </div>
        `;
      } else if (r.type === "file") {
        inner = `
          <h2 class="modal-title">${esc(r.site)} wants to choose a file</h2>
          <div class="panel">${esc(r.label)} (${esc(r.accept)})</div>
          <div class="modal-actions">
            <button class="btn compact tinted" data-act="answerSiteDialog" data-val="cancel">Cancel</button>
            <button class="btn compact prominent" data-act="answerSiteDialog" data-val="chooseFile">Choose from Files</button>
          </div>
        `;
      } else if (r.type === "permission") {
        inner = `
          <h2 class="modal-title">Allow ${esc(r.site)} to use ${esc(r.device)}?</h2>
          <p style="margin:0;color:var(--muted-foreground);font-size:var(--text-body);">Remembered for this website until you close the browser or clear browsing data.</p>
          <div class="modal-actions">
            <button class="btn compact tinted" data-act="answerSiteDialog" data-val="deny">Don’t allow</button>
            <button class="btn compact prominent" data-act="answerSiteDialog" data-val="allow">Allow</button>
          </div>
        `;
      } else if (r.type === "otherApp") {
        inner = `
          <h2 class="modal-title">Open in ${esc(r.appName)}?</h2>
          <div class="panel">${esc(r.site)} wants to email <strong>${esc(r.target)}</strong>.</div>
          <div class="modal-actions">
            <button class="btn compact tinted" data-act="answerSiteDialog" data-val="cancel">Cancel</button>
            <button class="btn compact prominent" data-act="answerSiteDialog" data-val="openMailto">Continue</button>
          </div>
        `;
      } else if (r.type === "refusedLink") {
        inner = `
          <h2 class="modal-title">Grace didn’t open this link</h2>
          <div class="caution-box">${ICONS.alert}<span>This link tried to open a protected internal tablet action and was blocked.</span></div>
          <div class="modal-actions"><button class="btn compact prominent" data-act="answerSiteDialog" data-val="close">Close</button></div>
        `;
      } else {
        inner = `
          <h2 class="modal-title">Sign in outside this window</h2>
          <div class="panel">${esc(r.reason)}</div>
          <div class="modal-actions">
            <button class="btn compact tinted" data-act="answerSiteDialog" data-val="cancel">Cancel</button>
            <button class="btn compact prominent" data-act="answerSiteDialog" data-val="externalSignIn">Continue in browser</button>
          </div>
        `;
      }
      out += `<div class="modal-scrim" data-proto-id="website-request-dialog"><div class="modal-card" role="alertdialog">${inner}</div></div>`;
    }

    // Voice Disclosure Modal
    if (state.modal && state.modal.type === "voiceDisclosure") {
      out += `
        <div class="modal-scrim" data-proto-id="voice-disclosure-dialog">
          <div class="modal-card" role="dialog">
            <h2 class="modal-title">Talking to Grace</h2>
            <p style="margin:0;font-size:var(--text-body);color:var(--muted-foreground);">When you talk to Grace, your voice goes to Grace’s cloud service to be understood. You can always type instead.</p>
            <div class="modal-actions">
              <button class="btn compact tinted" data-act="closeModal">Not now</button>
              <button class="btn compact prominent" data-act="acceptVoiceDisclosure" data-proto-id="voice-disclosure-accept">OK, start listening</button>
            </div>
          </div>
        </div>
      `;
    }

    // Scam Link 2nd Confirmation Modal
    if (state.modal && state.modal.type === "scamLink") {
      out += `
        <div class="modal-scrim" data-proto-id="scam-link-dialog">
          <div class="modal-card" role="alertdialog">
            <h2 class="modal-title" style="color:var(--destructive);">Are you sure you want to open this link?</h2>
            <div class="caution-box">${ICONS.alert}<span>Grace flagged this email as a possible scam. Opening <strong>${esc(state.modal.url)}</strong> may try to steal your password or card number.</span></div>
            <div class="modal-actions">
              <button class="btn compact prominent" data-act="closeModal" data-proto-id="scam-stay-safe">Keep me safe</button>
              <button class="btn compact tinted-warn" data-act="openScamAnyway">Open anyway</button>
            </div>
          </div>
        </div>
      `;
    }

    // Clear Recent Websites Confirmation
    if (state.clearRecentConfirm) {
      out += `
        <div class="modal-scrim" data-proto-id="clear-recent-dialog">
          <div class="modal-card" role="alertdialog">
            <h2 class="modal-title">Forget every website on this list?</h2>
            <p style="margin:0;color:var(--muted-foreground);font-size:var(--text-body);">Your sign-ins and bookmarks stay untouched.</p>
            <div class="modal-actions">
              <button class="btn compact tinted" data-act="cancelClearRecent">Keep them</button>
              <button class="btn compact prominent" style="background:var(--destructive);" data-act="confirmClearRecent">Clear list</button>
            </div>
          </div>
        </div>
      `;
    }

    // Clear Browsing Data Confirmation
    if (state.clearBrowsingModal) {
      out += `
        <div class="modal-scrim" data-proto-id="clear-browsing-dialog">
          <div class="modal-card" role="alertdialog">
            <h2 class="modal-title">Clear browsing data?</h2>
            <p style="margin:0;color:var(--muted-foreground);font-size:var(--text-body);">This signs you out of websites and removes saved site permissions.</p>
            <div class="modal-actions">
              <button class="btn compact tinted" data-act="cancelClearBrowsing">Cancel</button>
              <button class="btn compact prominent" style="background:var(--destructive);" data-act="confirmClearBrowsing">Clear browsing data</button>
            </div>
          </div>
        </div>
      `;
    }

    // Clear Saved Details Confirmation
    if (state.modal && state.modal.type === "clearSavedDetails") {
      out += `
        <div class="modal-scrim" data-proto-id="clear-saved-dialog">
          <div class="modal-card" role="alertdialog">
            <h2 class="modal-title">Clear all saved details?</h2>
            <p style="margin:0;color:var(--muted-foreground);font-size:var(--text-body);">Grace will forget your saved name, phone, address, and preferences. Existing payment receipts stay safe.</p>
            <div class="modal-actions">
              <button class="btn compact tinted" data-act="closeModal">Keep them</button>
              <button class="btn compact prominent" style="background:var(--destructive);" data-act="confirmClearSavedDetails">Clear all</button>
            </div>
          </div>
        </div>
      `;
    }

    // Remove Account Modal (with Outbox 2nd confirmation)
    if (state.removeAccountModal) {
      const m = state.removeAccountModal;
      const acct = state.emailAccounts.find((a) => a.id === m.id);
      if (acct) {
        const queued = state.outbox.filter((o) => o.account === acct.id).length;
        out += `
          <div class="modal-scrim" data-proto-id="remove-account-dialog">
            <div class="modal-card" role="alertdialog">
              <h2 class="modal-title">${m.stage === 2 ? `Remove anyway with ${queued} unsent email(s)?` : `Remove ${esc(acct.name)} from this tablet?`}</h2>
              <p style="margin:0;color:var(--muted-foreground);font-size:var(--text-body);">${m.stage === 2 ? `You still have ${queued} email(s) waiting in Outbox that will not be sent if you remove this account.` : "Your emails stay safe with your provider. Removing only disconnects this tablet."}</p>
              <div class="modal-actions">
                <button class="btn compact tinted" data-act="cancelRemoveAccount">Keep it</button>
                <button class="btn compact prominent" style="background:var(--destructive);" data-act="confirmRemoveAccount">${m.stage === 2 ? "Remove anyway" : "Remove"}</button>
              </div>
            </div>
          </div>
        `;
      }
    }

    // Password Backup Consent Modal
    if (state.passwordBackupModal) {
      out += `
        <div class="modal-scrim" data-proto-id="password-backup-dialog">
          <div class="modal-card" role="dialog">
            <h2 class="modal-title">Encrypted password backup</h2>
            <p style="margin:0;color:var(--muted-foreground);font-size:var(--text-body);">Back up your encrypted vault to your Grace account so you can restore it on a replacement tablet. Removing the cloud copy keeps all passwords on this tablet.</p>
            <div class="modal-actions">
              <button class="btn compact tinted" data-act="closePasswordBackupModal">Close</button>
              <button class="btn compact prominent" data-act="togglePasswordBackup">${state.passwordBackupEnabled ? "Remove cloud copy" : "Enable encrypted backup"}</button>
            </div>
          </div>
        </div>
      `;
    }

    // Wi-Fi Trust Dialog (captive portal)
    if (state.wifiTrustTarget) {
      out += `
        <div class="modal-scrim" data-proto-id="wifi-trust-dialog">
          <div class="modal-card" role="dialog">
            <h2 class="modal-title">Sign in to ${esc(state.wifiTrustTarget)}</h2>
            <p style="margin:0;color:var(--muted-foreground);font-size:var(--text-body);">This public Wi-Fi network asks you to sign in on its webpage before websites will load.</p>
            <div class="modal-actions">
              <button class="btn compact tinted" data-act="cancelWifiTrust">Cancel</button>
              <button class="btn compact prominent" data-act="confirmWifiTrust">Open sign-in page</button>
            </div>
          </div>
        </div>
      `;
    }

    return out;
  }

  function renderToast() {
    if (!state.toastQueue.length || state.websiteRequest || state.commitmentStage === "Review") return "";
    const t = state.toastQueue[0];
    const above = state.gracePresentation === "Compact" ? "above-compact" : "";
    return `
      <div class="toast-bar ${above}" role="status" data-proto-id="global-toast">
        <span>${esc(t.text)}</span>
        ${t.actionLabel ? `<button class="toast-action" data-act="toastAction" data-proto-id="toast-action">${esc(t.actionLabel)}</button>` : ""}
        <button style="border:0;background:none;color:inherit;font-size:18px;padding:2px 6px;" data-act="dismissToast" aria-label="Close notice">✕</button>
      </div>
    `;
  }

  function render() {
    document.documentElement.classList.toggle("dark", state.darkTheme);
    document.documentElement.style.setProperty("--scale", String(state.textSize / 100));

    renderProtoBar();

    const screen = document.getElementById("tabletScreen");
    const effectiveBright = state.nightDimming ? Math.max(20, Math.round(state.brightness / 2)) : state.brightness;
    const dimAlpha = ((100 - effectiveBright) / 100) * 0.55;
    screen.classList.toggle("brightness-dim", dimAlpha > 0.01);
    screen.style.setProperty("--dim-alpha", dimAlpha.toFixed(2));

    const slotCls = [
      "screen-slot",
      state.gracePresentation === "Compact" && !state.websiteKeyboard ? "with-compact-grace" : "",
      state.websiteKeyboard && state.gracePresentation !== "Closed" ? "with-caption" : "",
    ].filter(Boolean).join(" ");

    let surfaceHtml = "";
    if (state.surface === "Home") {
      surfaceHtml = renderHome();
    } else if (state.surface === "Setup") {
      surfaceHtml = renderSetupFlow();
    } else {
      let inner = "";
      if (state.surface === "Calendar") inner = renderCalendarApp();
      else if (state.surface === "Email") inner = renderEmailApp();
      else if (state.surface === "Browser") inner = renderBrowserApp();
      else if (state.surface === "Files") inner = renderFilesApp();
      else if (state.surface === "Passwords") inner = renderPasswordsApp();
      else if (state.surface === "DeviceSettings") inner = renderSettingsApp();
      surfaceHtml = `<div class="${slotCls}">${inner}</div>`;
    }

    screen.innerHTML =
      renderRail() +
      surfaceHtml +
      renderGraceWindow() +
      renderCaptionStrip() +
      renderRailPopover() +
      renderViewersAndModals() +
      renderSleepScreen() +
      renderStartupScreen() +
      renderToast();

    fitTablet();
  }

  function fitTablet() {
    const scaler = document.getElementById("tabletScaler");
    const viewport = document.getElementById("tabletViewport");
    if (!scaler || !viewport) return;
    const availW = Math.max(300, window.innerWidth - 28);
    const availH = Math.max(300, window.innerHeight - 70);
    const scale = Math.min(1, availW / 1316, availH / 836);
    scaler.style.transform = `scale(${scale.toFixed(4)})`;
    scaler.style.width = "1316px";
    scaler.style.height = "836px";
    viewport.style.height = Math.ceil(836 * scale) + "px";
  }

  // Event delegation
  const SITE_DIALOG_CYCLE = ["alert", "confirm", "prompt", "download", "file", "permission", "otherApp", "refusedLink", "blockedSignIn"];
  let siteDialogIdx = 0;

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    if (el.dataset.stop) e.stopPropagation();
    const act = el.dataset.act;
    const val = el.dataset.val;

    switch (act) {
      case "toggleProtoBar": state.barCollapsed = !state.barCollapsed; render(); break;
      case "toggleTheme": state.darkTheme = !state.darkTheme; render(); break;
      case "jumpSurface": state.readiness = "Ready"; navigateSurface(val); break;
      case "toggleGraceQuick":
        state.readiness = "Ready";
        if (state.surface === "Passwords") navigateSurface("Home");
        openGrace();
        break;
      case "startBillPay": startBillPayFlow(); break;
      case "startSetup":
        state.readiness = "Ready";
        state.surface = "Setup";
        state.setupStep = 1;
        state.setupClosedWindow = false;
        state.gracePresentation = "Closed";
        setHashSafe("setup");
        render();
        break;
      case "enterSleep":
        state.readiness = "Sleeping";
        state.gracePresentation = "Closed";
        state.micOn = false;
        setHashSafe("sleep");
        render();
        break;
      case "wakeFromSleep":
        state.readiness = "Ready";
        setHashSafe(state.surface.toLowerCase());
        render();
        break;
      case "cycleStartup":
        state.readiness = state.readiness === "Starting" ? "StartupFailed" : state.readiness === "StartupFailed" ? "Ready" : "Starting";
        render();
        break;
      case "retryStartup":
        state.readiness = "Ready";
        pushToast("Grace is ready");
        render();
        break;
      case "scenario": applyScenario(val); break;
      case "cycleSiteDialog":
        triggerWebsiteRequest(SITE_DIALOG_CYCLE[siteDialogIdx % SITE_DIALOG_CYCLE.length]);
        siteDialogIdx++;
        break;
      case "triggerSiteDialogType": triggerWebsiteRequest(val); break;
      case "triggerWakeWord":
        if (state.wakeUnavailable || !state.wakeEnabled) {
          pushToast("“Hey Grace” wake word is off or unavailable.");
          return;
        }
        if (isPrivateSurface()) {
          pushToast("Wake word stays disabled on private screens.");
          return;
        }
        state.readiness = "Ready";
        state.gracePresentation = state.surface === "Home" ? "Expanded" : "Compact";
        state.micOn = state.online && state.surface !== "Browser";
        state.messages.push({
          author: "Grace",
          text: state.micOn
            ? "I’m listening — what can I help with? (After 8s of silence, I’ll let you know and step back.)"
            : "I can’t listen here right now. You can still type.",
        });
        render();
        break;
      case "hwBack": handleHardwareBack(); break;

      // Rail & popovers
      case "railGrace": openGrace(); break;
      case "closeBrowser":
        state.tabs = [{ id: "t1", title: "New Tab", url: "", page: "newtab", secure: false, status: "Blank", privateTab: false, siteStep: "signin" }];
        state.activeTabId = "t1";
        state.addressDraft = "";
        navigateSurface("Home");
        break;
      case "togglePopover":
        state.railPopover = state.railPopover === val ? null : val;
        if (state.railPopover && state.gracePresentation === "Expanded") state.gracePresentation = "Compact";
        render();
        break;
      case "dismissPopover": state.railPopover = null; render(); break;
      case "toggleOnline":
        state.online = !state.online;
        state.connectivity = state.online ? "Online" : "Offline";
        if (state.online) {
          state.wifiNetworks[0].connected = true;
          if (state.outbox.length) {
            const count = state.outbox.length;
            state.outbox.forEach((o) => { o.folder = "sent"; state.emails.unshift(o); });
            state.outbox = [];
            pushToast(`Back online · Sent ${count} queued email(s)`);
          } else {
            pushToast("Back online");
          }
        } else {
          state.wifiNetworks.forEach((n) => { n.connected = false; });
        }
        render();
        break;
      case "toggleMute":
        if (state.muted) {
          state.muted = false;
          if (state.volume === 0) state.volume = 50; // spec/app/preferences.md invariant
        } else {
          state.muted = true;
        }
        render();
        break;
      case "testSound": pushToast("Playing sample chime (mic stays off)"); break;

      // Home
      case "homePrev": state.homePage = Math.max(0, state.homePage - 1); render(); break;
      case "homeNext": state.homePage = Math.min(2, state.homePage + 1); render(); break;
      case "homePage": state.homePage = Number(val); render(); break;
      case "homeOfferCalendar": handleGraceChip("proposeCalendar"); break;
      case "addPasswordFromHome":
        navigateSurface("Passwords");
        state.passwordFormOpen = true;
        render();
        break;
      case "openEventFromReminder":
        // Spec invariant: See details opens appointment WITHOUT dismissing reminder!
        state.surface = "Calendar";
        state.calSelectedEventId = val;
        render();
        break;
      case "dismissHomeReminder":
        state.reminderDismissed = true;
        state.events.forEach((ev) => { ev.dueReminder = false; });
        render();
        break;
      case "fixAccountSignIn": {
        const a = state.emailAccounts.find((x) => x.id === val);
        if (a) a.needsSignIn = false;
        pushToast("Signed in again");
        render();
        break;
      }

      // Grace window
      case "toggleGraceSize":
        state.gracePresentation = state.gracePresentation === "Compact" ? "Expanded" : "Compact";
        state.graceReopenExpanded = state.gracePresentation === "Expanded";
        render();
        break;
      case "closeGrace": closeGrace(); break;
      case "toggleSpeechPause":
        if (state.turn === "Paused") { state.turn = "Speaking"; }
        else { state.turn = "Paused"; state.micOn = false; }
        render();
        break;
      case "toggleGraceVoiceMenu": state.graceVoiceMenuOpen = !state.graceVoiceMenuOpen; render(); break;
      case "toggleVoiceOutput": state.voiceOutput = !state.voiceOutput; render(); break;
      case "setPace": state.pace = val; pushToast(`Speaking speed: ${val}`); render(); break;
      case "repeatGraceReply":
        state.turn = "Speaking";
        state.graceVoiceMenuOpen = false;
        pushToast("Repeating Grace’s last reply (mic stays off)");
        render();
        break;
      case "newConversation":
        if (state.taskActive) return;
        state.messages = [{ author: "Grace", text: "Good morning. What can I help with?" }];
        state.chips = [
          { label: "Pay my electric bill", action: "startBillPay" },
          { label: "Add an appointment", action: "proposeCalendar" },
          { label: "Find a photo", action: "findPhoto" },
        ];
        state.commitmentStage = "None";
        state.guideTarget = null;
        state.graceVoiceMenuOpen = false;
        render();
        break;
      case "toggleGraceMic":
        if (!state.micOn && !state.voiceDisclosureAccepted) {
          state.modal = { type: "voiceDisclosure" };
          render();
          return;
        }
        if (!state.online) {
          state.speechFailure = "NoInternet";
          state.micOn = false;
          render();
          return;
        }
        state.speechFailure = null;
        state.micOn = !state.micOn;
        state.turn = state.micOn ? "Listening" : "Ready";
        render();
        break;
      case "acceptVoiceDisclosure":
        state.voiceDisclosureAccepted = true;
        state.modal = null;
        state.micOn = state.online;
        state.turn = state.micOn ? "Listening" : "Ready";
        render();
        break;
      case "sendGrace": sendGraceDraft(); break;
      case "graceChip": handleGraceChip(val); break;
      case "toggleStaleReview": state.commitmentStale = !state.commitmentStale; render(); break;
      case "cycleCommitmentOutcome": {
        const order = ["Scheduled", "Pending", "Accepted", "Completed", "VerifiedFailure", "Unknown", "Returned"];
        const i = order.indexOf(state.commitmentOutcome);
        state.commitmentOutcome = order[(i + 1) % order.length];
        render();
        break;
      }
      case "toggleWebsiteKeyboard": state.websiteKeyboard = !state.websiteKeyboard; render(); break;
      case "showChatFromCaption": state.websiteKeyboard = false; state.gracePresentation = "Compact"; render(); break;

      // Setup
      case "setupNext":
        if (state.setupStep < 10) {
          state.setupStep++;
          state.setupClosedWindow = false;
          render();
        } else {
          finishSetup();
        }
        break;
      case "setupSkip":
        if (state.setupStep === 2) {
          state.graceSignedIn = false;
          state.surface = "Home";
          render();
        } else if (state.setupStep < 10) {
          state.setupStep++;
          render();
        } else {
          finishSetup();
        }
        break;
      case "setupFinishRetry":
        state.online = true;
        state.graceSignedIn = true;
        finishSetup();
        break;

      // Calendar
      case "calSetView": state.calView = val; render(); break;
      case "calGoToday": state.calSelectedDay = 0; state.calView = "week"; render(); break;
      case "calStepDay": state.calSelectedDay = Math.max(0, Math.min(6, state.calSelectedDay + Number(val))); render(); break;
      case "calSelectDay": state.calSelectedDay = Number(val); render(); break;
      case "calPickMonthDay": state.calSelectedDay = Number(val); state.calView = "week"; render(); break;
      case "calOpenEvent": state.calSelectedEventId = val; render(); break;
      case "calBackToList": state.calSelectedEventId = null; render(); break;
      case "calDismissBanner": state.calBannerDismissed = true; render(); break;
      case "calNewForm":
        state.calForm = { title: "", dayOffset: state.calSelectedDay, time: "10:30 AM", where: "", repeat: "Never", remind: "1 hour before", important: false, picker: null, saving: false, error: false };
        render();
        break;
      case "calEditEvent": {
        const ev = state.events.find((x) => x.id === val);
        if (ev) {
          state.calForm = { id: ev.id, title: ev.title, dayOffset: ev.dayOffset, time: ev.time, where: ev.where || "", repeat: ev.repeat, remind: ev.remind, important: ev.important, picker: null, saving: false, error: false };
          render();
        }
        break;
      }
      case "calCloseForm": state.calForm = null; render(); break;
      case "calTogglePicker": state.calForm.picker = state.calForm.picker === val ? null : val; render(); break;
      case "calFormSetDay": state.calForm.dayOffset = Number(val); state.calForm.picker = null; render(); break;
      case "calFormSetTime": state.calForm.time = val; state.calForm.picker = null; render(); break;
      case "calFormSetRepeat": state.calForm.repeat = val; render(); break;
      case "calFormSetRemind": state.calForm.remind = val; render(); break;
      case "calFormToggleImportant": state.calForm.important = !state.calForm.important; render(); break;
      case "calSaveForm": {
        const f = state.calForm;
        if (!f || !f.title.trim()) return;
        const labels = ["Today", "Tomorrow", "Fri, Nov 15", "Sat, Nov 16", "Mon, Nov 17", "Tue, Nov 18", "Wed, Nov 19"];
        if (f.id) {
          const ev = state.events.find((x) => x.id === f.id);
          if (ev) {
            ev.title = f.title.trim(); ev.dayOffset = f.dayOffset; ev.dateLabel = labels[f.dayOffset] || "Upcoming";
            ev.time = f.time; ev.where = f.where; ev.repeat = f.repeat; ev.remind = f.remind; ev.important = f.important;
          }
          state.calConfirmedId = null;
          pushToast("Changes saved");
        } else {
          const created = {
            id: "ev-" + Date.now(), dayOffset: f.dayOffset, dateLabel: labels[f.dayOffset] || "Upcoming", time: f.time, durationMin: 60,
            title: f.title.trim(), where: f.where, who: "", account: "On this tablet", repeat: f.repeat, remind: f.remind, important: f.important, dueReminder: false, note: "",
          };
          state.events.push(created);
          state.calConfirmedId = created.id;
          state.calSelectedDay = created.dayOffset;
          pushToast("Saved to your calendar");
        }
        state.calForm = null;
        render();
        break;
      }
      case "calAskDelete": state.calDeleteDialogId = val; render(); break;
      case "calCancelDelete": state.calDeleteDialogId = null; render(); break;
      case "calConfirmDelete": {
        const ev = state.events.find((x) => x.id === val);
        state.events = state.events.filter((x) => x.id !== val);
        state.calDeleteDialogId = null;
        state.calSelectedEventId = null;
        if (ev) pushToast(`Deleted ${ev.title}`);
        render();
        break;
      }
      case "snoozeReminder": {
        const ev = state.events.find((x) => x.id === val);
        if (ev) ev.dueReminder = false;
        state.reminderDismissed = true;
        pushToast("Snoozed for 10 minutes");
        render();
        break;
      }
      case "dismissEventReminder": {
        const ev = state.events.find((x) => x.id === val);
        if (ev) ev.dueReminder = false;
        state.reminderDismissed = true;
        pushToast("Reminder dismissed");
        render();
        break;
      }

      // Email
      case "mailFolder": state.mailFolder = val; state.selectedMailId = null; render(); break;
      case "mailOpen": {
        state.selectedMailId = val;
        const m = state.emails.find((x) => x.id === val);
        if (m) m.unread = false;
        render();
        break;
      }
      case "mailCloseRead": state.selectedMailId = null; render(); break;
      case "mailMarkUnread": {
        const m = state.emails.find((x) => x.id === val);
        if (m) m.unread = true;
        state.selectedMailId = null;
        pushToast("Marked unread");
        render();
        break;
      }
      case "mailTrash": {
        const m = state.emails.find((x) => x.id === val);
        if (m) {
          m.prevFolder = m.folder;
          m.folder = "trash";
          state.selectedMailId = null;
          pushToast("Moved to Trash", {
            actionLabel: "Undo",
            onAction: () => { m.folder = m.prevFolder || "inbox"; render(); },
          });
        }
        render();
        break;
      }
      case "mailRestore": {
        const m = state.emails.find((x) => x.id === val);
        if (m) { m.folder = m.prevFolder || "inbox"; state.selectedMailId = null; pushToast("Restored from Trash"); }
        render();
        break;
      }
      case "mailDeleteForever":
        state.emails = state.emails.filter((x) => x.id !== val);
        state.selectedMailId = null;
        pushToast("Deleted forever");
        render();
        break;
      case "mailStartCompose":
        state.mailCompose = { step: "picker", pickQuery: "", to: "", cc: "", showCopies: false, from: state.emailAccounts[0]?.id || "gmail", subject: "", body: "", attachments: [], replyId: null };
        render();
        break;
      case "mailReply": {
        const m = state.emails.find((x) => x.id === val);
        if (m) {
          state.mailCompose = { step: "editor", to: m.email, cc: "", showCopies: false, from: m.account, subject: m.subject.startsWith("Re:") ? m.subject : "Re: " + m.subject, body: "", attachments: [], replyId: m.id };
          render();
        }
        break;
      }
      case "mailForward": {
        const m = state.emails.find((x) => x.id === val);
        if (m) {
          state.mailCompose = { step: "picker", pickQuery: "", to: "", cc: "", showCopies: false, from: m.account, subject: "Fwd: " + m.subject, body: "\n\n--- Forwarded message ---\n" + m.body, attachments: [], replyId: null };
          render();
        }
        break;
      }
      case "mailPickContact":
        if (state.mailCompose) { state.mailCompose.to = val; state.mailCompose.step = "editor"; render(); }
        break;
      case "mailCancelCompose": state.mailCompose = null; render(); break;
      case "mailCloseCompose": saveOrCloseCompose(); break;
      case "mailDiscardCompose": state.mailCompose = null; pushToast("Draft discarded"); render(); break;
      case "composeSetFrom": if (state.mailCompose) { state.mailCompose.from = val; render(); } break;
      case "composeToggleCopies": if (state.mailCompose) { state.mailCompose.showCopies = !state.mailCompose.showCopies; render(); } break;
      case "composeAttachPhoto":
        if (state.mailCompose && state.mailCompose.attachments.length < 10) {
          state.mailCompose.attachments.push("Grandkids_at_the_Lake.jpg");
          render();
        }
        break;
      case "composeRemoveAtt":
        if (state.mailCompose) { state.mailCompose.attachments.splice(Number(val), 1); render(); }
        break;
      case "mailSendCompose": {
        const c = state.mailCompose;
        if (!c || !c.to.trim()) return;
        const msg = {
          id: "sent-" + Date.now(), account: c.from || "gmail", folder: state.online ? "sent" : "outbox",
          unread: false, answered: false, scam: false, bill: false, selfSent: true,
          from: "To: " + c.to, email: c.to, initials: "ME", color: "var(--avatar-6)",
          subject: c.subject || "(No subject)", time: "Just now", preview: c.body.slice(0, 70) || "Message",
          body: c.body, photos: [], pdfs: [],
        };
        if (state.online) {
          state.emails.unshift(msg);
          if (c.replyId) {
            const orig = state.emails.find((x) => x.id === c.replyId);
            if (orig) orig.answered = true;
          }
          pushToast("Email sent");
        } else {
          state.outbox.unshift(msg);
          pushToast("Saved to Outbox — will send when back online");
        }
        state.mailCompose = null;
        render();
        break;
      }
      case "mailSaveAllPhotos": {
        const m = state.emails.find((x) => x.id === val);
        if (m) {
          m.photos.forEach((p) => {
            if (!p.saved) {
              p.saved = true;
              if (!state.photos.some((x) => x.title === p.title)) {
                state.photos.unshift({ id: "saved-" + p.id, title: p.title, date: "Today", art: p.art });
              }
            }
          });
          pushToast("Saved photos to Files");
        }
        render();
        break;
      }
      case "mailTapScamLink":
        state.modal = { type: "scamLink", url: val };
        render();
        break;
      case "openScamAnyway":
        state.modal = null;
        navigateSurface("Browser");
        pushToast("Opened in a new tab (be cautious)");
        break;
      case "askGraceHelpEmail":
        state.gracePresentation = "Compact";
        state.messages.push({ author: "Grace", text: "I can walk you through connecting your email in Settings › Email & calendar." });
        render();
        break;

      // Browser
      case "browserNewTab": {
        const id = "t" + (Date.now() % 10000);
        state.tabs.push({ id, title: "New Tab", url: "", page: "newtab", secure: false, status: "Blank", privateTab: false, siteStep: "signin" });
        state.activeTabId = id;
        state.addressDraft = "";
        render();
        break;
      }
      case "openPrivateTab": {
        const id = "tp" + (Date.now() % 10000);
        state.tabs.push({ id, title: "Chase Sign-In", url: "https://chase.example/signin", page: "chase", secure: true, status: "Loaded", privateTab: true, siteStep: "signin" });
        state.activeTabId = id;
        state.addressDraft = "https://chase.example/signin";
        state.gracePresentation = "Closed";
        state.micOn = false;
        state.signInHelpOpen = true;
        render();
        break;
      }
      case "browserSelectTab": {
        state.activeTabId = val;
        const tab = activeTab();
        state.addressDraft = tab.url;
        if (tab.privateTab) { state.gracePresentation = "Closed"; state.micOn = false; }
        render();
        break;
      }
      case "browserCloseTab": {
        state.tabs = state.tabs.filter((x) => x.id !== val);
        if (!state.tabs.length) {
          state.tabs.push({ id: "t1", title: "New Tab", url: "", page: "newtab", secure: false, status: "Blank", privateTab: false, siteStep: "signin" });
        }
        state.activeTabId = state.tabs[state.tabs.length - 1].id;
        state.addressDraft = activeTab().url;
        render();
        break;
      }
      case "browserOpenSite": {
        const t = activeTab();
        if (val === "chase") { t.page = "chase"; t.title = "Chase Bill Pay"; t.url = "https://chase.example/billpay"; t.siteStep = "account"; }
        else if (val === "clinic") { t.page = "clinic"; t.title = "Oakridge Clinic"; t.url = "https://oakridgefamily.example/portal"; }
        else { t.page = "practice"; t.title = "Grace Practice Page"; t.url = "https://practice.grace.example"; }
        t.secure = true;
        t.status = "Loaded";
        state.addressDraft = t.url;
        state.addressNotice = "";
        render();
        break;
      }
      case "browserGo": {
        const q = state.addressDraft.trim();
        if (!q) { state.addressNotice = "Type a website name or what you’d like to search for."; render(); return; }
        state.addressNotice = "";
        const t = activeTab();
        t.page = q.toLowerCase().includes("clinic") ? "clinic" : q.toLowerCase().includes("practice") ? "practice" : "chase";
        t.title = t.page === "clinic" ? "Oakridge Clinic" : t.page === "practice" ? "Grace Practice Page" : "Chase Bill Pay";
        t.url = q.startsWith("https://") ? q : `https://${t.page}.example`;
        t.secure = true;
        t.status = "Loaded";
        state.editingAddress = false;
        render();
        break;
      }
      case "browserGoNewTab": {
        const t = activeTab();
        t.page = "newtab"; t.title = "New Tab"; t.url = ""; t.secure = false; t.status = "Blank";
        state.addressDraft = "";
        render();
        break;
      }
      case "browserReload": {
        const t = activeTab();
        if (t.page !== "newtab") { t.status = "Loaded"; pushToast("Page reloaded"); }
        render();
        break;
      }
      case "simulateBlockedSite": {
        const t = activeTab();
        t.page = "chase"; t.title = "unsafe.invalid"; t.url = "https://unsafe.invalid"; t.secure = false; t.status = "SecurityBlocked";
        state.addressDraft = t.url;
        render();
        break;
      }
      case "removeRecentSite": state.recentSites.splice(Number(val), 1); render(); break;
      case "askClearRecent": state.clearRecentConfirm = true; render(); break;
      case "cancelClearRecent": state.clearRecentConfirm = false; render(); break;
      case "confirmClearRecent": state.recentSites = []; state.clearRecentConfirm = false; pushToast("Cleared recent websites"); render(); break;
      case "chaseStep": {
        const t = activeTab();
        t.siteStep = val;
        if (val === "pay" && state.commitmentStage === "ConfirmFacts") {
          handleGraceChip("confirmBillFacts");
          return;
        }
        if (val === "review" && (state.commitmentStage === "FillOffer" || state.commitmentStage === "ConfirmFacts")) {
          handleGraceChip("manualBillForm");
          return;
        }
        render();
        break;
      }
      case "practiceDone": pushToast("Practice complete — nothing real was changed."); break;
      case "toggleSignInHelp": state.signInHelpOpen = !state.signInHelpOpen; render(); break;
      case "toggleWatchInbox": state.watchInboxActive = !state.watchInboxActive; pushToast(state.watchInboxActive ? "Watching for a new sign-in email (5 min)" : "Stopped watching inbox"); render(); break;
      case "clearDownloads": state.downloads = []; render(); break;

      case "answerSiteDialog": {
        const r = state.websiteRequest;
        state.websiteRequest = null;
        if (val === "saveDownload" && r) {
          state.downloads.unshift({ name: r.file, status: "Saved" });
          pushToast(`Saved ${r.file}`);
        } else if (val === "openMailto" && r) {
          state.surface = "Email";
          state.mailCompose = { step: "editor", to: r.target, cc: "", showCopies: false, from: state.emailAccounts[0]?.id || "gmail", subject: "", body: "", attachments: [], replyId: null };
        } else if (val === "allow" && r) {
          pushToast(`Allowed ${r.device} for ${r.site}`);
        } else if (val === "chooseFile") {
          pushToast("Attached file from Grace Files");
        } else {
          pushToast("Website request answered");
        }
        scheduleToast();
        render();
        break;
      }

      // Files & Viewers
      case "filesSetTab": state.filesTab = val; render(); break;
      case "openFilesPhoto":
        state.filesHighlightId = null;
        state.photoViewer = { source: "files", items: state.photos, index: Number(val) };
        render();
        break;
      case "openMailPhoto": {
        const [mid, idx] = val.split(":");
        const m = state.emails.find((x) => x.id === mid);
        if (m) state.photoViewer = { source: "email", mailId: mid, items: m.photos, index: Number(idx) };
        render();
        break;
      }
      case "closePhotoViewer": state.photoViewer = null; render(); break;
      case "photoViewerStep":
        if (state.photoViewer) {
          state.photoViewer.index = Math.max(0, Math.min(state.photoViewer.items.length - 1, state.photoViewer.index + Number(val)));
          render();
        }
        break;
      case "saveViewedMailPhoto": {
        const v = state.photoViewer;
        if (v) {
          const item = v.items[v.index];
          item.saved = true;
          if (!state.photos.some((x) => x.title === item.title)) {
            state.photos.unshift({ id: "saved-" + item.id, title: item.title, date: "Today", art: item.art });
          }
          pushToast("Saved photo to Files");
          render();
        }
        break;
      }
      case "shareViewedPhoto": {
        const v = state.photoViewer;
        const title = v ? v.items[v.index].title + ".jpg" : "Photo.jpg";
        state.photoViewer = null;
        state.surface = "Email";
        state.mailCompose = { step: "picker", pickQuery: "", to: "", cc: "", showCopies: false, from: state.emailAccounts[0]?.id || "gmail", subject: "A photo", body: "", attachments: [title], replyId: null };
        render();
        break;
      }
      case "deleteViewedPhoto": {
        const v = state.photoViewer;
        if (v && v.source === "files") {
          const removed = state.photos.splice(v.index, 1)[0];
          state.photoViewer = null;
          pushToast(`Deleted ${removed.title} (kept original email)`);
          render();
        }
        break;
      }
      case "openPdf": {
        const [title, pages, saved] = val.split(":");
        state.pdfViewer = { title, pages: Number(pages) || 2, page: 1, canSave: saved === "0", saved: saved === "1" };
        render();
        break;
      }
      case "closePdfViewer": state.pdfViewer = null; render(); break;
      case "pdfStep":
        if (state.pdfViewer) {
          state.pdfViewer.page = Math.max(1, Math.min(state.pdfViewer.pages, state.pdfViewer.page + Number(val)));
          render();
        }
        break;
      case "saveViewedPdf":
        if (state.pdfViewer) {
          state.pdfViewer.saved = true;
          state.docs.unshift({ id: "doc-" + Date.now(), title: state.pdfViewer.title, date: "Today", pages: state.pdfViewer.pages });
          pushToast("Saved document to Files");
          render();
        }
        break;

      // Passwords
      case "cyclePasswordsMode": {
        const order = ["OpenVault", "LockedVault", "UnavailableVault"];
        state.passwordsMode = order[(order.indexOf(state.passwordsMode) + 1) % order.length];
        render();
        break;
      }
      case "unlockPasswords": state.passwordsMode = "OpenVault"; pushToast("Vault unlocked"); render(); break;
      case "togglePasswordForm": state.passwordFormOpen = !state.passwordFormOpen; render(); break;
      case "saveNewPassword": {
        const site = document.getElementById("pwSite")?.value?.trim();
        const user = document.getElementById("pwUser")?.value?.trim();
        const secret = document.getElementById("pwSecret")?.value?.trim();
        if (!site || !user || !secret) { pushToast("Fill in website, username, and password."); return; }
        state.passwords.unshift({ id: "pw-" + Date.now(), site, origin: site.toLowerCase(), user, secret, updated: "Today" });
        state.passwordFormOpen = false;
        pushToast("Saved password on this tablet");
        render();
        break;
      }
      case "toggleRevealPw":
        state.revealedPasswordIds[val] = !state.revealedPasswordIds[val];
        render();
        break;
      case "copyPw": pushToast("Copied password to private clipboard"); break;
      case "deletePw":
        state.passwords = state.passwords.filter((p) => p.id !== val);
        pushToast("Password removed");
        render();
        break;
      case "openPasswordBackupModal": state.passwordBackupModal = true; render(); break;
      case "closePasswordBackupModal": state.passwordBackupModal = false; render(); break;
      case "togglePasswordBackup":
        state.passwordBackupEnabled = !state.passwordBackupEnabled;
        state.passwordBackupModal = false;
        pushToast(state.passwordBackupEnabled ? "Encrypted backup enabled" : "Cloud copy removed — tablet passwords kept");
        render();
        break;

      // Settings
      case "openSettingsPage":
        state.readiness = "Ready";
        state.railPopover = null;
        state.settingsPage = val;
        state.accountsSubpage = "list";
        navigateSurface("DeviceSettings");
        break;
      case "setTextSize":
        state.prevTextSize = state.textSize;
        state.textSize = Number(val);
        render();
        break;
      case "undoTextSize":
        if (state.prevTextSize !== null) {
          const prev = state.prevTextSize;
          state.prevTextSize = null;
          state.textSize = prev;
          render();
        }
        break;
      case "retryPrefSave": state.prefSaveFailed = false; pushToast("Settings saved"); render(); break;
      case "toggleNightDimming": state.nightDimming = !state.nightDimming; render(); break;
      case "playSample": pushToast(`Playing sample at ${state.pace} speed (mic stays off)`); break;
      case "toggleWake": state.wakeEnabled = !state.wakeEnabled; render(); break;
      case "toggleWakeUnavailable": state.wakeUnavailable = !state.wakeUnavailable; render(); break;
      case "wifiToggleMore": state.wifiShowAll = !state.wifiShowAll; render(); break;
      case "wifiSelectNetwork": {
        const net = state.wifiNetworks.find((n) => n.ssid === val);
        if (!net) return;
        if (net.captive) {
          state.wifiTrustTarget = net.ssid;
          render();
          return;
        }
        if (net.remembered) {
          state.wifiNetworks.forEach((n) => { n.connected = n.ssid === net.ssid; });
          state.online = true; state.connectivity = "Online";
          pushToast(`Connected to ${net.ssid}`);
          render();
          return;
        }
        state.wifiJoinTarget = { ssid: net.ssid, showPw: false, pw: "", attempts: 0, err: "" };
        render();
        break;
      }
      case "wifiToggleShowPw": if (state.wifiJoinTarget) { state.wifiJoinTarget.showPw = !state.wifiJoinTarget.showPw; render(); } break;
      case "wifiCancelJoin": state.wifiJoinTarget = null; render(); break;
      case "wifiSubmitJoin": {
        const j = state.wifiJoinTarget;
        if (!j) return;
        if (j.pw.toLowerCase() === "wrong" || j.pw.length < 4) {
          j.attempts++;
          j.err = j.attempts >= 2
            ? "Wrong password again. Check the label on the back of your Wi-Fi router, or ask Grace for written Fix Wi-Fi steps."
            : "That password didn’t work. Please check it and try again.";
          render();
          return;
        }
        state.wifiNetworks.forEach((n) => {
          n.connected = n.ssid === j.ssid;
          if (n.ssid === j.ssid) n.remembered = true;
        });
        state.online = true; state.connectivity = "Online";
        state.wifiJoinTarget = null;
        pushToast(`Connected to ${j.ssid}`);
        render();
        break;
      }
      case "cancelWifiTrust": state.wifiTrustTarget = null; render(); break;
      case "confirmWifiTrust": {
        const ssid = state.wifiTrustTarget;
        state.wifiTrustTarget = null;
        state.wifiNetworks.forEach((n) => { n.connected = n.ssid === ssid; });
        state.online = true; state.connectivity = "CaptivePortal";
        navigateSurface("Browser");
        pushToast(`Opened ${ssid} sign-in page`);
        break;
      }
      case "accountsShowAdd": state.accountsSubpage = "add"; render(); break;
      case "accountsBack": state.accountsSubpage = "list"; render(); break;
      case "addEmailProvider": {
        const id = val.toLowerCase().replace(/\s+/g, "-") + "-" + (Date.now() % 1000);
        state.emailAccounts.push({ id, name: val, address: `member@${val.toLowerCase().replace(/\s+/g, "")}.example`, color: "var(--avatar-3)", emailOn: true, calOn: true, contactsOn: true, needsSignIn: false, syncing: false });
        state.accountsSubpage = "list";
        pushToast(`Connected ${val}`);
        render();
        break;
      }
      case "toggleAcctCap": {
        const [aid, cap] = val.split(":");
        const a = state.emailAccounts.find((x) => x.id === aid);
        if (a) a[cap] = !a[cap];
        render();
        break;
      }
      case "askRemoveAccount": state.removeAccountModal = { id: val, stage: 1 }; render(); break;
      case "cancelRemoveAccount": state.removeAccountModal = null; render(); break;
      case "confirmRemoveAccount": {
        const m = state.removeAccountModal;
        if (!m) return;
        const queued = state.outbox.filter((o) => o.account === m.id).length;
        if (m.stage === 1 && queued > 0) {
          m.stage = 2;
          render();
          return;
        }
        state.emailAccounts = state.emailAccounts.filter((a) => a.id !== m.id);
        state.outbox = state.outbox.filter((o) => o.account !== m.id);
        state.removeAccountModal = null;
        pushToast("Account removed from this tablet");
        render();
        break;
      }
      case "toggleGracePlan":
        state.gracePlan = state.gracePlan === "PlanActive" ? "PlanInactive" : "PlanActive";
        render();
        break;
      case "signOutGrace": state.graceSignedIn = false; pushToast("Signed out of Grace"); render(); break;
      case "signInGrace": state.graceSignedIn = true; pushToast("Signed in to Grace"); render(); break;
      case "deleteSavedDetail":
        state.savedDetails = state.savedDetails.filter((d) => d.id !== val);
        pushToast("Removed saved detail");
        render();
        break;
      case "askClearSavedDetails": state.modal = { type: "clearSavedDetails" }; render(); break;
      case "confirmClearSavedDetails":
        state.savedDetails = [];
        state.modal = null;
        pushToast("Cleared all saved details");
        render();
        break;
      case "askClearBrowsing": state.clearBrowsingModal = true; render(); break;
      case "cancelClearBrowsing": state.clearBrowsingModal = false; render(); break;
      case "confirmClearBrowsing":
        state.clearBrowsingModal = false;
        pushToast("Cleared browsing data");
        render();
        break;

      // Global modals & toast
      case "closeModal": state.modal = null; render(); break;
      case "dismissToast": dismissToast(); break;
      case "toastAction": {
        const head = state.toastQueue[0];
        if (head && typeof head.onAction === "function") head.onAction();
        dismissToast();
        break;
      }
    }
  });

  document.addEventListener("input", (e) => {
    const key = e.target.dataset?.input;
    if (!key) return;
    const v = e.target.value;
    if (key === "graceDraft") {
      state.draftText = v;
      const btn = document.querySelector('[data-proto-id="grace-send"]');
      if (btn) btn.disabled = !v.trim();
    } else if (key === "volume") {
      state.volume = Number(v);
      state.muted = state.volume === 0;
      render();
    } else if (key === "brightness") {
      state.brightness = Number(v);
      render();
    } else if (key === "mailSearch") {
      state.mailSearch = v;
      render();
      const inp = document.querySelector('[data-proto-id="mail-search"]');
      if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
    } else if (key === "mailPickQuery" && state.mailCompose) {
      state.mailCompose.pickQuery = v;
      render();
      const inp = document.querySelector('[data-proto-id="picker-search"]');
      if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
    } else if (key === "composeTo" && state.mailCompose) {
      state.mailCompose.to = v;
    } else if (key === "composeCc" && state.mailCompose) {
      state.mailCompose.cc = v;
    } else if (key === "composeSubject" && state.mailCompose) {
      state.mailCompose.subject = v;
    } else if (key === "composeBody" && state.mailCompose) {
      state.mailCompose.body = v;
    } else if (key === "calFormTitle" && state.calForm) {
      state.calForm.title = v;
      const saveBtn = document.querySelector('[data-proto-id="cal-form-save"]');
      if (saveBtn) saveBtn.disabled = !v.trim();
    } else if (key === "calFormWhere" && state.calForm) {
      state.calForm.where = v;
    } else if (key === "browserAddr") {
      state.addressDraft = v;
      state.editingAddress = true;
      state.addressNotice = "";
    } else if (key === "passwordSearch") {
      state.passwordSearch = v;
      render();
      const inp = document.querySelector('[data-proto-id="passwords-search"]');
      if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
    } else if (key === "wifiPw" && state.wifiJoinTarget) {
      state.wifiJoinTarget.pw = v;
    } else if (key === "setupName") {
      const f = state.savedDetails.find((d) => d.kind === "Name");
      if (f) f.value = v;
      else if (v.trim()) state.savedDetails.unshift({ id: "sd1", kind: "Name", label: "Name", value: v, scope: "Tablet" });
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      handleHardwareBack();
      return;
    }
    if (e.key === "Enter" && e.target.dataset?.input === "graceDraft" && !e.shiftKey) {
      e.preventDefault();
      sendGraceDraft();
    }
    if (e.key === "Enter" && e.target.dataset?.input === "browserAddr") {
      e.preventDefault();
      const btn = document.querySelector('[data-proto-id="browser-go"]');
      if (btn) btn.click();
    }
  });

  function applyHash() {
    const h = (window.location.hash || "").replace(/^#/, "").toLowerCase();
    const map = {
      home: () => { state.readiness = "Ready"; state.surface = "Home"; },
      calendar: () => { state.readiness = "Ready"; state.surface = "Calendar"; },
      email: () => { state.readiness = "Ready"; state.surface = "Email"; },
      browser: () => { state.readiness = "Ready"; state.surface = "Browser"; },
      files: () => { state.readiness = "Ready"; state.surface = "Files"; },
      passwords: () => { state.readiness = "Ready"; state.surface = "Passwords"; state.gracePresentation = "Closed"; },
      settings: () => { state.readiness = "Ready"; state.surface = "DeviceSettings"; },
      setup: () => { state.readiness = "Ready"; state.surface = "Setup"; },
      sleep: () => { state.readiness = "Sleeping"; },
      startup: () => { state.readiness = "Starting"; },
      grace: () => { state.readiness = "Ready"; state.gracePresentation = "Expanded"; },
      billpay: () => { startBillPayFlow(); },
    };
    if (map[h]) map[h]();
  }

  window.addEventListener("hashchange", () => { applyHash(); render(); });
  window.addEventListener("resize", fitTablet);

  applyHash();
  render();
})();
