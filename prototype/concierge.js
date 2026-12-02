(() => {
  "use strict";

  const ICONS = {
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/>',
    shieldAlert: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="M12 8v4M12 16h.01"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
    terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  };

  function ico(name, size) {
    const px = size || 17;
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

  function computeHash(prevHash, seq, category, summary) {
    const input = `${prevHash}|${seq}|${category}|${summary}`;
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < input.length; i += 1) {
      const ch = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    }
    return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
  }

  const VOICE_STEPS = [
    { id: "Idle", label: "Idle" },
    { id: "PoolLease", label: "Pool DID" },
    { id: "FccDisclosure", label: "3s FCC" },
    { id: "HoldMonitor", label: "Hold $0.015" },
    { id: "WarmConference", label: "Warm Bridge" },
    { id: "Completed", label: "Purge 0s" },
  ];

  function createInitialState() {
    const seedAudit = [];
    let prev = "0000000000000000";
    const initialEntries = [
      { seq: 201, category: "Auth", actor: "EnclaveBoot", time: "9:30 AM", summary: "Zone-1 PostgreSQL forced-RLS verified; Zone-2 PHI scrubber online" },
      { seq: 202, category: "VoiceCall", actor: "TelnyxEdge", time: "9:35 AM", summary: "Unpublished outbound pool +1 (513) 555-0194 A-attested; cold inbound policy=REJECT" },
      { seq: 203, category: "Phi", actor: "ConciergeAgent", time: "9:38 AM", summary: "Queued HD-402 Dr. Patel scheduling slice (DOB + clinic ID only)" },
    ];
    for (const item of initialEntries) {
      const hash = computeHash(prev, item.seq, item.category, item.summary);
      seedAudit.unshift({ ...item, prevHash: prev, hash, retentionDays: 2190, deny: false });
      prev = hash;
    }

    return {
      dark: false,
      auditFilter: "All",
      chainVerified: true,
      voice: {
        phase: "Idle",
        poolDid: "+1 (513) 555-0194",
        rawAudioSec: 0,
        coldInboundRejected: 1,
        refused: false,
        transcript: [],
      },
      humanDesk: {
        vaultDenyCount: 0,
        tickets: [
          {
            id: "HD-402",
            subject: "Dr. Patel Follow-Up Scheduling",
            status: "Queued",
            claimedBy: "",
            contextSlice: "Clinic name, preferred afternoon slots, insurance group #",
            vaultAccess: "HARD DENIED",
          },
          {
            id: "HD-403",
            subject: "Main St Pharmacy T-7 Refill Escalation",
            status: "Open",
            claimedBy: "Navigator #14 (FIDO2 + VDI)",
            contextSlice: "Metformin 500mg Rx 44819, pharmacy phone",
            vaultAccess: "HARD DENIED",
          },
        ],
      },
      noonlight: {
        baaExecuted: false,
        dispatchesTested: 0,
        lastDecision: "Minimal dispatch only — medical profile withheld until commercial BAA is executed",
      },
      shred: {
        keyId: "H-DEK-margaret-epoch-4",
        status: "Active",
        dryRunCount: 0,
      },
      audit: seedAudit,
      toast: null,
    };
  }

  let S = createInitialState();
  let toastTimer = null;

  function appendAudit(actor, category, summary, isDeny) {
    const head = S.audit[0];
    const seq = head ? head.seq + 1 : 201;
    const prevHash = head ? head.hash : "0000000000000000";
    const hash = computeHash(prevHash, seq, category, summary);
    S.audit.unshift({
      seq,
      category,
      actor,
      time: "9:42 AM",
      summary,
      prevHash,
      hash,
      retentionDays: 2190,
      deny: Boolean(isDeny),
    });
  }

  function showToast(msg) {
    S.toast = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      S.toast = null;
      render();
    }, 3200);
  }

  function verifyChain() {
    const ordered = [...S.audit].reverse();
    let prev = "0000000000000000";
    for (const entry of ordered) {
      const expected = computeHash(prev, entry.seq, entry.category, entry.summary);
      if (entry.prevHash !== prev || entry.hash !== expected) {
        return false;
      }
      prev = entry.hash;
    }
    return true;
  }

  function applyHash(rawHash) {
    const clean = String(rawHash || "").replace(/^#/, "").trim().toLowerCase();
    if (!clean) return;
    if (clean.includes("dark")) S.dark = true;
    if (clean.includes("light")) S.dark = false;
  }

  function renderVoicePanel() {
    const v = S.voice;
    const currentIdx = VOICE_STEPS.findIndex((s) => s.id === v.phase);
    return `
      <section class="p-card" id="voice" data-proto-id="panel-voice-pool">
        <div class="p-card-hdr">
          <h2 class="p-card-title">${ico("phone", 18)} Outbound Voice Pool State Machine</h2>
          <span class="p-badge ${v.refused ? "warn" : v.phase === "Idle" ? "neutral" : "signal"}" data-proto-id="voice-phase-badge">${v.refused ? "Refused → Human" : esc(v.phase)}</span>
        </div>

        <div class="e-zone-tags">
          <span class="p-badge info p-mono">${esc(v.poolDid)}</span>
          <span class="p-badge ok">Raw Audio: ${v.rawAudioSec}s</span>
          <span class="p-badge destructive" data-proto-id="cold-inbound-count">Cold Inbound Rejected: ${v.coldInboundRejected}</span>
        </div>

        <div class="e-pipeline" role="list" aria-label="Voice pool stages" data-proto-id="voice-pipeline">
          ${VOICE_STEPS.map((step, idx) => {
            const cls = v.refused && step.id === "HoldMonitor"
              ? "warn"
              : step.id === v.phase
                ? "active"
                : currentIdx > idx && v.phase !== "Idle"
                  ? "done"
                  : "";
            return `<div class="e-step ${cls}" role="listitem">${esc(step.label)}</div>`;
          }).join("")}
        </div>

        <div class="c-actions-row">
          <button type="button" class="p-btn sm primary" data-act="voice-step" data-step="PoolLease" data-proto-id="btn-voice-lease">1. Lease DID</button>
          <button type="button" class="p-btn sm" data-act="voice-step" data-step="FccDisclosure" data-proto-id="btn-voice-fcc">2. 3s FCC</button>
          <button type="button" class="p-btn sm" data-act="voice-step" data-step="HoldMonitor" data-proto-id="btn-voice-hold">3. Hold Monitor</button>
          <button type="button" class="p-btn sm warn" data-act="voice-step" data-step="Refused" data-proto-id="btn-voice-refused">4. Refused → Desk</button>
          <button type="button" class="p-btn sm ok" data-act="voice-step" data-step="WarmConference" data-proto-id="btn-voice-bridge">5. Warm Bridge</button>
          <button type="button" class="p-btn sm" data-act="voice-step" data-step="Completed" data-proto-id="btn-voice-end">6. End &amp; Purge</button>
          <button type="button" class="p-btn sm destructive-soft" data-act="voice-cold-inbound" data-proto-id="btn-voice-cold-inbound">Sim Cold Inbound</button>
        </div>

        <div class="e-log" data-proto-id="voice-transcript">
          ${v.transcript.length === 0
            ? `<div class="e-log-item"><span class="p-muted">Idle. Step through outbound voice transitions or simulate a cold inbound PSTN call.</span></div>`
            : v.transcript.map((line) => `
              <div class="e-log-item ${line.deny ? "deny" : ""}">
                <div><strong>${esc(line.who)}:</strong> ${esc(line.text)}</div>
              </div>
            `).join("")}
        </div>
      </section>
    `;
  }

  function renderHumanDeskPanel() {
    const hd = S.humanDesk;
    return `
      <section class="p-card" id="desk" data-proto-id="panel-human-desk">
        <div class="p-card-hdr">
          <h2 class="p-card-title">${ico("shield", 18)} HIPAA Human Desk (FIDO2 / VDI)</h2>
          <span class="p-badge destructive" data-proto-id="desk-deny-count">Vault Denies: ${hd.vaultDenyCount}</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          ${hd.tickets.map((tk) => `
            <div class="e-ticket" data-proto-id="desk-ticket-${esc(tk.id)}">
              <div class="p-card-hdr">
                <strong>${esc(tk.id)} · ${esc(tk.subject)}</strong>
                <span class="p-badge ${tk.status === "Open" ? "signal" : tk.status === "Closed" ? "ok" : "neutral"}">${esc(tk.status)}</span>
              </div>
              <div class="p-muted">
                JIT Slice: ${tk.status === "Closed" ? "<strong>REVOKED on ticket close</strong>" : esc(tk.contextSlice)}
                ${tk.claimedBy ? ` · ${esc(tk.claimedBy)}` : ""}
              </div>
              <div class="p-muted">Password Vault Policy: <strong style="color:var(--destructive);">${esc(tk.vaultAccess)}</strong></div>
              <div class="c-actions-row">
                ${tk.status === "Queued" ? `
                  <button type="button" class="p-btn sm primary" data-act="hd-claim" data-id="${esc(tk.id)}" data-proto-id="btn-claim-${esc(tk.id)}">Claim (FIDO2 + VDI)</button>
                ` : ""}
                ${tk.status === "Open" ? `
                  <button type="button" class="p-btn sm ok" data-act="hd-close" data-id="${esc(tk.id)}" data-proto-id="btn-close-${esc(tk.id)}">Close &amp; Revoke JIT</button>
                ` : ""}
                <button type="button" class="p-btn sm destructive-soft" data-act="hd-vault-deny" data-id="${esc(tk.id)}" data-proto-id="btn-vault-deny-${esc(tk.id)}">Test Vault → DENY</button>
              </div>
            </div>
          `).join("")}
        </div>
      </section>
    `;
  }

  function renderNoonlightPanel() {
    const n = S.noonlight;
    const payload = n.baaExecuted
      ? JSON.stringify(
          {
            provider: "Noonlight UL-5D",
            baa_executed: true,
            address: "412 Maple Ave, Cincinnati, OH",
            medical_profile: { allergies: ["Penicillin"], meds: ["Lisinopril", "Metformin"] },
            vault_access: "HARD_DENIED",
          },
          null,
          2,
        )
      : JSON.stringify(
          {
            provider: "Noonlight UL-5D",
            baa_executed: false,
            address: "412 Maple Ave, Cincinnati, OH",
            medical_profile: "WITHHELD_NO_BAA",
            vault_access: "HARD_DENIED",
          },
          null,
          2,
        );

    return `
      <section class="p-card" id="baa" data-proto-id="panel-noonlight-baa">
        <div class="p-card-hdr">
          <h2 class="p-card-title">${ico("shieldAlert", 18)} Noonlight BAA &amp; Dispatch Guardrail</h2>
          <span class="p-badge ${n.baaExecuted ? "ok" : "warn"}" data-proto-id="baa-status-badge">${n.baaExecuted ? "BAA Executed" : "Pending · Minimal Only"}</span>
        </div>

        <div class="p-switch-row" data-act="toggle-baa" data-proto-id="toggle-noonlight-baa">
          <span><strong>Commercial BAA Executed</strong> · Allow medical profile on dispatch</span>
          <button type="button" role="switch" class="p-switch" aria-checked="${n.baaExecuted}" aria-label="Noonlight BAA executed"><span class="p-switch-thumb"></span></button>
        </div>

        <pre class="e-payload" data-proto-id="noonlight-payload">${esc(payload)}</pre>

        <div class="c-actions-row">
          <button type="button" class="p-btn sm primary" data-act="test-dispatch" data-proto-id="btn-test-dispatch">Test Dispatch Guardrail (${n.dispatchesTested})</button>
          <span class="p-badge destructive">Password Vault &amp; Bill Pay: HARD DENIED</span>
        </div>
      </section>
    `;
  }

  function renderCryptoShredPanel() {
    const sh = S.shred;
    const shredded = sh.status === "DryRunShredded";
    return `
      <section class="p-card ${shredded ? "warn-tint" : ""}" id="shred" data-proto-id="panel-crypto-shred">
        <div class="p-card-hdr">
          <h2 class="p-card-title">${ico("flame", 18)} H-DEK Crypto-Shred Dry Run</h2>
          <span class="p-badge ${shredded ? "warn" : "ok"}" data-proto-id="shred-status-badge">${shredded ? "Dry-Run Shredded" : "Key Active"}</span>
        </div>

        <div class="e-zone-tags">
          <span class="p-badge info p-mono">${esc(sh.keyId)}</span>
          <span class="p-badge neutral">Dry Runs: ${sh.dryRunCount}</span>
        </div>

        <div class="e-shred-steps">
          <div class="c-row">
            <span>1. Destroy Household KMS H-DEK (dry-run)</span>
            <span class="p-badge ${shredded ? "warn" : "neutral"}">${shredded ? "Destroyed" : "Armed"}</span>
          </div>
          <div class="c-row">
            <span>2. Zone-1 S3 &amp; Backups Unreadable (WA MHMDA)</span>
            <span class="p-badge ${shredded ? "ok" : "neutral"}">${shredded ? "Verified" : "Pending"}</span>
          </div>
          <div class="c-row">
            <span>3. Pseudonymized 6-Yr HIPAA WORM Audit Preserved</span>
            <span class="p-badge ok">Intact</span>
          </div>
        </div>

        <div class="c-actions-row">
          <button type="button" class="p-btn sm destructive" data-act="run-shred" data-proto-id="btn-run-crypto-shred">${ico("key", 14)} Run H-DEK Shred Dry Run</button>
          ${shredded ? `<button type="button" class="p-btn sm" data-act="restore-shred" data-proto-id="btn-restore-shred">Restore Dry-Run Key</button>` : ""}
        </div>
      </section>
    `;
  }

  function renderWormAuditPanel() {
    const categories = ["All", "VoiceCall", "Phi", "Vault", "Emergency", "Auth"];
    const filtered = S.auditFilter === "All"
      ? S.audit
      : S.audit.filter((a) => a.category === S.auditFilter);

    return `
      <section class="p-card e-panel-wide" id="audit" data-proto-id="panel-worm-audit">
        <div class="p-card-hdr" style="flex-wrap:wrap;">
          <h2 class="p-card-title">${ico("lock", 18)} Immutable 6-Year WORM Audit Log (${S.audit.length})</h2>
          <div class="c-actions-row">
            <span class="p-badge ${S.chainVerified ? "ok" : "destructive"}" data-proto-id="audit-chain-badge">
              ${ico("check", 13)} ${S.chainVerified ? "Hash Chain Verified · 2190d WORM · 0 Secrets" : "Chain Mismatch"}
            </span>
            <button type="button" class="p-btn sm" data-act="verify-chain" data-proto-id="btn-verify-chain">Verify Chain</button>
          </div>
        </div>

        <div class="c-actions-row" role="group" aria-label="Filter audit categories" data-proto-id="audit-filters">
          ${categories.map((cat) => `
            <button type="button" class="c-route-chip ${S.auditFilter === cat ? "active" : ""}" aria-pressed="${S.auditFilter === cat}" data-act="audit-filter" data-cat="${cat}" data-proto-id="audit-filter-${cat.toLowerCase()}">${cat}</button>
          `).join("")}
        </div>

        <div class="e-log" style="max-height:320px;" data-proto-id="audit-log-entries">
          ${filtered.map((entry) => `
            <div class="e-log-item ${entry.deny ? "deny" : ""}" data-proto-id="audit-entry-${entry.seq}">
              <div class="e-log-top">
                <strong>#${entry.seq} [${esc(entry.category)}] ${esc(entry.actor)}</strong>
                <span class="p-muted">${esc(entry.time)} · WORM ${entry.retentionDays}d · secrets:0</span>
              </div>
              <div>${esc(entry.summary)}</div>
              <div class="e-hash">prev:${esc(entry.prevHash)} &rarr; sha:${esc(entry.hash)}</div>
            </div>
          `).join("")}
        </div>
      </section>
    `;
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

    const root = document.getElementById("enclaveConsole");
    if (!root) return;

    root.innerHTML = `
      <div class="e-zone-strip" data-proto-id="enclave-zone-strip">
        <div class="e-zone-tags">
          <span class="p-badge ok md"><span class="p-badge-dot"></span>Zone 1: AWS HIPAA Enclave (BAA)</span>
          <span class="p-badge info md">Zone 2: Fail-Closed Scrubbed AI</span>
          <span class="p-badge lavender md">Forced-RLS Postgres</span>
          <span class="p-badge signal md">0s Raw Audio</span>
        </div>
        <span class="p-muted">${ico("terminal", 14)} SOC 2 Type II · HIPAA Enclave Controls</span>
      </div>

      <div class="e-grid">
        ${renderVoicePanel()}
        ${renderHumanDeskPanel()}
        ${renderNoonlightPanel()}
        ${renderCryptoShredPanel()}
        ${renderWormAuditPanel()}
      </div>

      ${S.toast ? `<div class="e-toast" role="status" data-proto-id="concierge-toast">${esc(S.toast)}</div>` : ""}
    `;
  }

  function handleAction(target) {
    const act = target.dataset.act;
    if (!act) return;

    if (act === "voice-step") {
      const step = target.dataset.step;
      const v = S.voice;
      v.refused = false;
      if (step === "PoolLease") {
        v.phase = "PoolLease";
        v.transcript = [{ who: "System", text: `Leased unpublished A-attested DID ${v.poolDid} (never spoofs Margaret's number).` }];
      } else if (step === "FccDisclosure") {
        v.phase = "FccDisclosure";
        v.transcript.push({ who: "Grace AI (3s)", text: "Hi, this is Grace, an AI care assistant calling for Margaret. We take live notes with 0s audio storage — is that okay?" });
      } else if (step === "HoldMonitor") {
        v.phase = "HoldMonitor";
        v.transcript.push({ who: "System", text: "Clinic placed call on hold → Hold-Monitor Mode ($0.015/min) waiting for scheduler." });
      } else if (step === "Refused") {
        v.phase = "HoldMonitor";
        v.refused = true;
        v.transcript.push({ who: "System", text: "Transcription declined → disabled notes & routed unrecorded call to HIPAA Human Desk." });
        if (!S.humanDesk.tickets.some((t) => t.id === "HD-404")) {
          S.humanDesk.tickets.unshift({
            id: "HD-404",
            subject: "Unrecorded Transfer (Clinic Refused AI Notes)",
            status: "Queued",
            claimedBy: "",
            contextSlice: "Clinic phone, appointment date preference only",
            vaultAccess: "HARD DENIED",
          });
        }
      } else if (step === "WarmConference") {
        v.phase = "WarmConference";
        v.transcript.push({ who: "LiveKit", text: "Warm conference bridged with clinic scheduler, Anna & Margaret." });
      } else if (step === "Completed") {
        v.phase = "Idle";
        v.rawAudioSec = 0;
        v.transcript.push({ who: "System", text: "Call completed · Raw audio purged (0s) · Summary posted to Companion for approval." });
      }
      appendAudit("ConciergeAgent", "VoiceCall", `Outbound voice transition -> ${step} (0s raw audio)`);
      showToast(`Voice Pool: ${step}`);
      render();
      return;
    }

    if (act === "voice-cold-inbound") {
      S.voice.coldInboundRejected += 1;
      S.voice.transcript.push({
        who: "Telnyx Edge",
        text: "AUTO-REJECTED unsolicited cold inbound PSTN call to shared outbound pool DID.",
        deny: true,
      });
      appendAudit("TelnyxEdge", "VoiceCall", "Auto-rejected cold inbound call to shared outbound DID pool", true);
      showToast("Cold inbound call auto-rejected at edge");
      render();
      return;
    }

    if (act === "hd-claim") {
      const tk = S.humanDesk.tickets.find((t) => t.id === target.dataset.id);
      if (tk) {
        tk.status = "Open";
        tk.claimedBy = "Navigator #19 (FIDO2 + VDI)";
        appendAudit("HumanDesk", "Phi", `Claimed ${tk.id} via FIDO2 + VDI; scoped JIT context slice granted`);
        showToast(`Claimed ${tk.id} with FIDO2 + VDI`);
        render();
      }
      return;
    }

    if (act === "hd-close") {
      const tk = S.humanDesk.tickets.find((t) => t.id === target.dataset.id);
      if (tk) {
        tk.status = "Closed";
        appendAudit("HumanDesk", "Phi", `Closed ${tk.id}; JIT context slice immediately revoked`);
        showToast(`Closed ${tk.id} · JIT context revoked`);
        render();
      }
      return;
    }

    if (act === "hd-vault-deny") {
      const id = target.dataset.id;
      S.humanDesk.vaultDenyCount += 1;
      appendAudit("HumanDesk", "Vault", `HARD DENY: Ticket ${id} attempted Password Vault access (blocked by enclave policy)`, true);
      showToast("HARD DENY: Human Desk can never access Password Vault");
      render();
      return;
    }

    if (act === "toggle-baa") {
      S.noonlight.baaExecuted = !S.noonlight.baaExecuted;
      appendAudit(
        "EnclaveAdmin",
        "Emergency",
        `Noonlight commercial BAA set to ${S.noonlight.baaExecuted ? "Executed (medical profile enabled)" : "Pending (minimal dispatch only)"}`,
      );
      showToast(S.noonlight.baaExecuted ? "Noonlight BAA executed" : "Noonlight BAA pending (minimal dispatch)");
      render();
      return;
    }

    if (act === "test-dispatch") {
      S.noonlight.dispatchesTested += 1;
      const mode = S.noonlight.baaExecuted
        ? "Tier-1 Noonlight dispatch with address + Emergency Medical Profile (BAA active)"
        : "Tier-1 Noonlight minimal dispatch (address only — medical profile withheld without BAA)";
      appendAudit("EmergencyGateway", "Emergency", `Dispatch guardrail check: ${mode}`);
      showToast(S.noonlight.baaExecuted ? "Dispatched with medical profile (BAA)" : "Minimal dispatch only (no BAA)");
      render();
      return;
    }

    if (act === "run-shred") {
      S.shred.status = "DryRunShredded";
      S.shred.dryRunCount += 1;
      appendAudit(
        "KmsController",
        "Phi",
        `H-DEK Crypto-Shred dry run (#${S.shred.dryRunCount}): ${S.shred.keyId} destroyed; backups unreadable; 6-yr WORM logs preserved`,
      );
      showToast("H-DEK Crypto-Shred dry run verified");
      render();
      return;
    }

    if (act === "restore-shred") {
      S.shred.status = "Active";
      appendAudit("KmsController", "Auth", `Dry-run simulation reset; ${S.shred.keyId} active`);
      showToast("Dry-run key state restored");
      render();
      return;
    }

    if (act === "audit-filter") {
      S.auditFilter = target.dataset.cat;
      render();
      return;
    }

    if (act === "verify-chain") {
      S.chainVerified = verifyChain();
      showToast(S.chainVerified ? `Verified all ${S.audit.length} chained WORM entries` : "Chain verification failed");
      render();
    }
  }

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-act]") : null;
    if (target) handleAction(target);
  });

  document.getElementById("themeToggle")?.addEventListener("click", () => {
    S.dark = !S.dark;
    render();
  });

  document.getElementById("resetConsole")?.addEventListener("click", () => {
    const dark = S.dark;
    S = createInitialState();
    S.dark = dark;
    showToast("Enclave console reset");
    render();
  });

  window.addEventListener("hashchange", () => {
    applyHash(window.location.hash);
    render();
  });

  applyHash(window.location.hash);
  render();
})();
