import { asBoolean, asNumber, asRecord, asString, type ParsedRequest } from "vibestack/emulate";
import {
  appendAudit,
  auditActorForRole,
  detectPhiLeak,
  type EnclaveHouseholdState,
  type EnclaveSessionInfo,
  type GraceEnclaveEmulatorOptions,
} from "./grace-enclave-state.ts";

type ReplyFn = (status: number, body: unknown) => void;

function computeRideGlance(state: Record<string, unknown>): Record<string, unknown> {
  const rides = asRecord(state.rides) ?? {};
  const entries = Object.values(rides).map((item) => asRecord(item)).filter((item): item is Record<string, unknown> => item !== null);
  const active = entries.filter((item) => item.phase !== "Cancelled" && item.phase !== "Completed");
  return {
    provider: state.provider ?? null,
    activeCount: active.length,
    totalCount: entries.length,
    nextDestination: active[0]?.destination ?? null,
  };
}

function computeDeliveryGlance(state: Record<string, unknown>): Record<string, unknown> {
  const carts = asRecord(state.carts) ?? {};
  const entries = Object.values(carts).map((item) => asRecord(item)).filter((item): item is Record<string, unknown> => item !== null);
  const pending = entries.filter((item) => item.phase === "AwaitingApproval" || item.phase === "AwaitingCoSign");
  return {
    activeCount: entries.filter((item) => item.phase !== "Cancelled" && item.phase !== "Delivered").length,
    awaitingApprovalCount: pending.length,
    totalCount: entries.length,
  };
}

function computeServicesGlance(state: Record<string, unknown>): Record<string, unknown> {
  const jobs = asRecord(state.jobs) ?? {};
  const entries = Object.values(jobs).map((item) => asRecord(item)).filter((item): item is Record<string, unknown> => item !== null);
  return {
    openJobCount: entries.filter((item) => item.phase !== "Completed" && item.phase !== "Cancelled").length,
    totalJobCount: entries.length,
    trustedProCount: Array.isArray(state.trustedPros) ? state.trustedPros.length : 0,
  };
}

async function handleRidesVertical(
  method: string,
  body: Record<string, unknown>,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  options: GraceEnclaveEmulatorOptions,
  reply: ReplyFn,
): Promise<void> {
  const vState = hh.conciergeVerticals.rides ?? {};
  if (method === "GET") {
    reply(200, { householdId: hh.householdId, vertical: "rides", glance: computeRideGlance(vState), state: vState });
    return;
  }
  const action = asString(body.action) ?? "";
  const rides = (asRecord(vState.rides) ?? {}) as Record<string, Record<string, unknown>>;
  vState.rides = rides;
  let providerResult: Record<string, unknown> | undefined;

  if (action === "setUpRideVendor" && asString(body.provider)) {
    vState.provider = asString(body.provider);
  } else if (action === "configureRides") {
    if (asNumber(body.fareCapCents) !== undefined) vState.fareCapCents = asNumber(body.fareCapCents);
    if (asBoolean(body.askEveryTime) !== undefined) vState.askEveryTime = asBoolean(body.askEveryTime);
    if (asString(body.mobility)) vState.mobility = asString(body.mobility);
    if (asString(body.riderPhone)) vState.riderPhone = asString(body.riderPhone);
  } else if (action === "prepareRide" && asString(body.id)) {
    const id = asString(body.id) ?? "";
    rides[id] = {
      id,
      purpose: asString(body.purpose) ?? "Errand",
      destination: asString(body.destination) ?? "",
      calendarRef: asString(body.calendarRef) ?? "",
      whenMode: asString(body.whenMode) ?? "Now",
      whenMin: asNumber(body.whenMin) ?? 15,
      travelMin: asNumber(body.travelMin) ?? 15,
      returnMode: asString(body.returnMode) ?? "NoReturn",
      returnAtMin: asNumber(body.returnAtMin) ?? 0,
      driverNote: asString(body.driverNote) ?? "",
      phase: "Prepared",
    };
  } else if (action === "quoteRide" && asString(body.id)) {
    const id = asString(body.id) ?? "";
    rides[id] = { ...(rides[id] ?? { id }), ...body, phase: "Quoted" };
  } else if ((action === "bookRide" || action === "book") && (asString(body.id) || asString(body.provider))) {
    const id = asString(body.id) ?? `ride-${String(Object.keys(rides).length + 1)}`;
    const existing = rides[id] ?? { id };
    const provider = asString(body.provider) ?? asString(existing.provider) ?? asString(vState.provider) ?? "UberHealth";
    const upstreamOrigin = provider === "LyftConcierge" ? options.lyftHealthcareOrigin : options.uberHealthOrigin;
    let tripRef = `emu-trip-${id}`;
    if (upstreamOrigin) {
      const upstreamRes = await fetch(`${upstreamOrigin}/v1/trips`, {
        method: "POST",
        headers: { authorization: "Bearer emu-ride-key", "content-type": "application/json" },
        body: JSON.stringify({
          provider,
          pickupTimeMin: Math.max(1, asNumber(existing.whenMin) ?? 15),
          mobilityClass: asString(vState.mobility) ?? "Standard",
          driverNote: asString(existing.driverNote) ?? "",
        }),
      });
      if (upstreamRes.ok) {
        const parsed = asRecord((await upstreamRes.json()) as unknown);
        tripRef = asString(parsed?.tripRef) ?? asString(parsed?.trip_id) ?? tripRef;
        providerResult = parsed ?? undefined;
      }
    }
    rides[id] = { ...existing, id, provider, tripRef, phase: "Booked" };
  } else if (action === "cancelRide" && asString(body.id)) {
    const id = asString(body.id) ?? "";
    const existing = rides[id];
    if (existing) {
      const tripRef = asString(existing.tripRef);
      const provider = asString(existing.provider) ?? asString(vState.provider) ?? "UberHealth";
      const upstreamOrigin = provider === "LyftConcierge" ? options.lyftHealthcareOrigin : options.uberHealthOrigin;
      if (tripRef && upstreamOrigin) {
        await fetch(`${upstreamOrigin}/v1/trips/${encodeURIComponent(tripRef)}/cancel`, {
          method: "POST",
          headers: { authorization: "Bearer emu-ride-key", "content-type": "application/json" },
          body: "{}",
        }).catch(() => undefined);
      }
      existing.phase = "Cancelled";
    }
  } else if (action === "askCaregiverToBook" && asString(body.id)) {
    const existing = rides[asString(body.id) ?? ""];
    if (existing) existing.phase = "AwaitingCaregiver";
  } else if (action === "declineRide" && asString(body.id)) {
    const existing = rides[asString(body.id) ?? ""];
    if (existing) existing.phase = "Declined";
  } else if (action === "assignDriver" && asString(body.id)) {
    const existing = rides[asString(body.id) ?? ""];
    if (existing) Object.assign(existing, { driver: body, phase: "DriverAssigned" });
  } else if (action === "reportRideEvent" && asString(body.id)) {
    const existing = rides[asString(body.id) ?? ""];
    if (existing) existing.phase = asString(body.vendorEvent) ?? "Updated";
  } else if (action === "triggerReadyToGoHome" && asString(body.homeId)) {
    const homeId = asString(body.homeId) ?? "";
    rides[homeId] = { id: homeId, parentId: asString(body.id) ?? "", phase: "ReturnRequested" };
  }
  const audit = appendAudit(hh, {
    category: "Phi",
    resultKind: "AllowAudit",
    actor: auditActorForRole(session.role),
    actionCode: `concierge.rides.${action || "update"}`,
  });
  reply(200, {
    householdId: hh.householdId,
    vertical: "rides",
    action,
    glance: computeRideGlance(vState),
    state: vState,
    result: providerResult ?? { ok: true },
    auditSeq: audit.record.seq,
  });
}

async function handleGroceryVertical(
  method: string,
  body: Record<string, unknown>,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  options: GraceEnclaveEmulatorOptions,
  reply: ReplyFn,
): Promise<void> {
  const vState = hh.conciergeVerticals.grocery ?? {};
  if (method === "GET") {
    reply(200, { householdId: hh.householdId, vertical: "grocery", glance: computeDeliveryGlance(vState), state: vState });
    return;
  }
  const action = asString(body.action) ?? "";
  const carts = (asRecord(vState.carts) ?? {}) as Record<string, Record<string, unknown>>;
  vState.carts = carts;
  let receipt: Record<string, unknown> | undefined;

  if (action === "setUpStore" && asString(body.kind)) {
    const stores = Array.isArray(vState.stores) ? [...(vState.stores as string[])] : [];
    const kind = asString(body.kind) ?? "";
    if (!stores.includes(kind)) stores.push(kind);
    vState.stores = stores;
  } else if (action === "configureGroceryPolicy") {
    if (asNumber(body.spendCapCents) !== undefined) vState.spendCapCents = asNumber(body.spendCapCents);
    if (asBoolean(body.askEveryTime) !== undefined) vState.askEveryTime = asBoolean(body.askEveryTime);
    if (asString(body.policy)) vState.policy = asString(body.policy);
  } else if (action === "setStaple" && asString(body.stapleName)) {
    const staples = asRecord(vState.staples) ?? {};
    staples[asString(body.stapleName) ?? ""] = asNumber(body.everyDays) ?? 7;
    vState.staples = staples;
  } else if (action === "buildReviewableCart" && asString(body.id)) {
    const id = asString(body.id) ?? "";
    carts[id] = { ...body, rev: 1, phase: "AwaitingApproval" };
  } else if (action === "approveGroceryCart" && asString(body.id)) {
    const cart = carts[asString(body.id) ?? ""];
    if (cart) cart.phase = "Approved";
  } else if (action === "declineGroceryCart" && asString(body.id)) {
    const cart = carts[asString(body.id) ?? ""];
    if (cart) cart.phase = "Declined";
  } else if (action === "requestCoSign" && asString(body.id)) {
    const cart = carts[asString(body.id) ?? ""];
    if (cart) cart.phase = "AwaitingCoSign";
  } else if (action === "cancelGroceryOrder" && asString(body.id)) {
    const cart = carts[asString(body.id) ?? ""];
    if (cart) cart.phase = "Cancelled";
  } else if (action === "settleProblem" && asString(body.id)) {
    const cart = carts[asString(body.id) ?? ""];
    if (cart) cart.phase = "Settled";
  } else if (action === "submitGroceryCart" && asString(body.id)) {
    const id = asString(body.id) ?? "";
    const cart = carts[id] ?? { id, channel: "InstacartList", totalCents: 4500, deliveryNote: "Front porch" };
    if (options.groceryOrigin) {
      const upstreamRes = await fetch(`${options.groceryOrigin}/v1/orders`, {
        method: "POST",
        headers: {
          authorization: "Bearer emu-grocery-key",
          "content-type": "application/json",
          "idempotency-key": `enclave-groc-${hh.householdId}-${id}`,
        },
        body: JSON.stringify({
          channel: asString(cart.channel) ?? "InstacartList",
          totalCents: Math.max(1, asNumber(cart.totalCents) ?? 4500),
          deliveryNote: asString(cart.deliveryNote) ?? "Front porch",
          substitution: asString(vState.policy) ?? "AskCaregiver",
          householdId: hh.householdId,
          ...(asString(body.deliveryAddress) ? { deliveryAddress: asString(body.deliveryAddress) } : {}),
          ...(Array.isArray(body.itemSkus) ? { itemSkus: body.itemSkus } : {}),
        }),
      });
      if (upstreamRes.ok) {
        receipt = asRecord((await upstreamRes.json()) as unknown) ?? undefined;
        cart.orderRef = asString(receipt?.orderRef) ?? asString(receipt?.order_id);
      }
    }
    cart.phase = "Submitted";
    carts[id] = cart;
  }
  const audit = appendAudit(hh, {
    category: "Phi",
    resultKind: "AllowAudit",
    actor: auditActorForRole(session.role),
    actionCode: `concierge.grocery.${action || "update"}`,
  });
  reply(200, {
    householdId: hh.householdId,
    vertical: "grocery",
    action,
    glance: computeDeliveryGlance(vState),
    state: vState,
    ...(receipt ? { receipt } : {}),
    auditSeq: audit.record.seq,
  });
}

async function handleMedicationsVertical(
  method: string,
  body: Record<string, unknown>,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  options: GraceEnclaveEmulatorOptions,
  reply: ReplyFn,
): Promise<void> {
  const vState = hh.conciergeVerticals.medications ?? {};
  if (method === "GET") {
    reply(200, { householdId: hh.householdId, vertical: "medications", state: vState });
    return;
  }
  const action = asString(body.action) ?? "";
  const medicines = (asRecord(vState.medicines) ?? {}) as Record<string, Record<string, unknown>>;
  vState.medicines = medicines;
  let drugInfo: Record<string, unknown> | undefined;

  if (action === "addMedicine" && asString(body.medId)) {
    const medId = asString(body.medId) ?? "";
    medicines[medId] = { ...body, refillStatus: "None" };
  } else if (action === "requestPharmacyRefill" && asString(body.medId)) {
    const med = medicines[asString(body.medId) ?? ""];
    if (med) med.refillStatus = "Requested";
  } else if (action === "completeRefill" && asString(body.medId)) {
    const med = medicines[asString(body.medId) ?? ""];
    if (med) med.refillStatus = "Completed";
  } else if (action === "lookupDrugInfo" && asString(body.queryRxCui)) {
    const rxcui = asString(body.queryRxCui) ?? "";
    if (!/^\d{1,12}$/.test(rxcui)) {
      reply(422, { error: "invalid_rxcui" });
      return;
    }
    if (options.rxnormOpenfdaOrigin) {
      const rxRes = await fetch(`${options.rxnormOpenfdaOrigin}/REST/rxcui/${encodeURIComponent(rxcui)}/properties.json`);
      const fdaRes = await fetch(`${options.rxnormOpenfdaOrigin}/drug/label.json?search=openfda.rxcui:%22${encodeURIComponent(rxcui)}%22&limit=1`);
      const rxJson = rxRes.ok ? asRecord((await rxRes.json()) as unknown) : undefined;
      const fdaJson = fdaRes.ok ? asRecord((await fdaRes.json()) as unknown) : undefined;
      const props = asRecord(rxJson?.properties);
      const firstResult = Array.isArray(fdaJson?.results) ? asRecord(fdaJson.results[0]) : undefined;
      const genericName = asString(props?.name);
      if (!genericName) {
        reply(404, { error: "drug_not_found", rxcui });
        return;
      }
      drugInfo = {
        rxcui,
        genericName,
        labelSummary: Array.isArray(firstResult?.indications_and_usage) ? String(firstResult.indications_and_usage[0]) : "",
        storageGuidance: Array.isArray(firstResult?.storage_and_handling) ? String(firstResult.storage_and_handling[0]) : "",
        source: "RxNormOpenFda",
      };
      const labels = asRecord(vState.labels) ?? {};
      labels[rxcui] = drugInfo;
      vState.labels = labels;
    }
  } else if (action === "evaluateMedicationGuidance") {
    const clinicalAction = asString(body.clinicalAction) ?? "";
    if (clinicalAction === "ModifyDosage" || clinicalAction === "ClinicalDiagnosis") {
      const audit = appendAudit(hh, {
        category: "Phi",
        resultKind: "DenyAudit",
        actor: "AuditEnclaveService",
        actionCode: `concierge.medications.clinical_blocked.${clinicalAction}`,
      });
      reply(422, { error: "clinical_guidance_blocked", clinicalAction, auditSeq: audit.record.seq });
      return;
    }
  }
  const audit = appendAudit(hh, {
    category: "Phi",
    resultKind: "AllowAudit",
    actor: auditActorForRole(session.role),
    actionCode: `concierge.medications.${action || "update"}`,
  });
  reply(200, {
    householdId: hh.householdId,
    vertical: "medications",
    action,
    state: vState,
    ...(drugInfo ? { drugInfo } : {}),
    auditSeq: audit.record.seq,
  });
}

async function handleBillPayVertical(
  method: string,
  body: Record<string, unknown>,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  options: GraceEnclaveEmulatorOptions,
  reply: ReplyFn,
): Promise<void> {
  const vState = hh.conciergeVerticals["bill-pay"] ?? {};
  if (method === "GET") {
    reply(200, { householdId: hh.householdId, vertical: "bill-pay", state: vState });
    return;
  }
  const action = asString(body.action) ?? "";
  let receipt: Record<string, unknown> | undefined;

  if (action === "configureBillPolicy") {
    if (asNumber(body.autoLimitCents) !== undefined) vState.autoLimitCents = asNumber(body.autoLimitCents);
    if (asBoolean(body.askEveryTime) !== undefined) vState.askEveryTime = asBoolean(body.askEveryTime);
    if (asString(body.carePlan)) vState.carePlan = asString(body.carePlan);
  } else if (action === "evaluateBill") {
    let rollingAvg = asNumber(body.rollingAvgCents) ?? asNumber(vState.rollingAverageCents) ?? 14250;
    if (body.usePlaidRollingAvg === true && options.checkbookPlaidOrigin) {
      const plaidRes = await fetch(`${options.checkbookPlaidOrigin}/v1/rolling-average`, {
        method: "POST",
        headers: { authorization: "Bearer emu-plaid-key", "content-type": "application/json" },
        body: JSON.stringify({ householdId: hh.householdId }),
      });
      if (plaidRes.ok) {
        const parsed = asRecord((await plaidRes.json()) as unknown);
        rollingAvg = asNumber(parsed?.rollingAverageCents) ?? rollingAvg;
        vState.rollingAverageCents = rollingAvg;
      }
    }
    const amountCents = asNumber(body.amountCents) ?? 0;
    const autoLimit = asNumber(vState.autoLimitCents) ?? 15000;
    const needsCoSign = amountCents > autoLimit || amountCents > Math.round(rollingAvg * 1.25);
    vState.pendingBill = {
      ...body,
      rollingAvgCents: rollingAvg,
      phase: needsCoSign ? "AwaitingCaregiverCoSign" : "AwaitingSeniorApproval",
    };
  } else if (action === "seniorApproveBill") {
    const pending = asRecord(vState.pendingBill);
    if (pending) pending.phase = pending.phase === "AwaitingCaregiverCoSign" ? "AwaitingCaregiverCoSign" : "ApprovedForDispatch";
  } else if (action === "caregiverCoSignBill") {
    const pending = asRecord(vState.pendingBill);
    if (pending) pending.phase = "ApprovedForDispatch";
  } else if (action === "haltBillPayment") {
    const pending = asRecord(vState.pendingBill);
    if (pending) pending.phase = "Halted";
  } else if (action === "dispatchPayment") {
    const pending = asRecord(vState.pendingBill);
    if (pending && options.checkbookPlaidOrigin) {
      const portalSupported = pending.portalSupported !== false;
      const preferDigital = pending.preferDigitalCheck === true;
      const endpoint = portalSupported
        ? "/v3/payment/portal"
        : preferDigital
          ? "/v3/check/digital"
          : "/v3/check/physical";
      const payload = portalSupported
        ? { payeeRef: pending.payeeRef, amountCents: pending.amountCents, fundingTokenRef: pending.fundingTokenRef }
        : { recipient: pending.payeeRef, amountCents: pending.amountCents, deliveryMode: preferDigital ? "DigitalCheck" : "PhysicalMailedCheck" };
      const payRes = await fetch(`${options.checkbookPlaidOrigin}${endpoint}`, {
        method: "POST",
        headers: {
          authorization: "Bearer emu-checkbook-key",
          "content-type": "application/json",
          "idempotency-key": `enclave-bill-${hh.householdId}-${asString(pending.payeeRef) ?? "p"}-${String(asNumber(pending.amountCents) ?? 0)}`,
        },
        body: JSON.stringify(payload),
      });
      if (payRes.ok) {
        receipt = asRecord((await payRes.json()) as unknown) ?? undefined;
        const payments = Array.isArray(vState.payments) ? [...(vState.payments as unknown[])] : [];
        payments.push(receipt);
        vState.payments = payments;
      }
      pending.phase = "Dispatched";
    }
  }
  const audit = appendAudit(hh, {
    category: "Phi",
    resultKind: "AllowAudit",
    actor: auditActorForRole(session.role),
    actionCode: `concierge.bill_pay.${action || "update"}`,
  });
  reply(200, {
    householdId: hh.householdId,
    vertical: "bill-pay",
    action,
    state: vState,
    ...(receipt ? { receipt } : {}),
    auditSeq: audit.record.seq,
  });
}

async function handleHomeServicesVertical(
  method: string,
  body: Record<string, unknown>,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  options: GraceEnclaveEmulatorOptions,
  reply: ReplyFn,
): Promise<void> {
  const vState = hh.conciergeVerticals["home-services"] ?? {};
  if (method === "GET") {
    reply(200, { householdId: hh.householdId, vertical: "home-services", glance: computeServicesGlance(vState), state: vState });
    return;
  }
  const action = asString(body.action) ?? "";
  const jobs = (asRecord(vState.jobs) ?? {}) as Record<string, Record<string, unknown>>;
  vState.jobs = jobs;
  let candidates: unknown[] | undefined;

  if (action === "setUpServices" && asString(body.homeAddress)) {
    vState.homeAddress = asString(body.homeAddress);
  } else if (action === "setServiceCap") {
    if (asNumber(body.serviceCapCents) !== undefined) vState.serviceCapCents = asNumber(body.serviceCapCents);
    if (asBoolean(body.askEveryTime) !== undefined) vState.askEveryTime = asBoolean(body.askEveryTime);
  } else if (action === "addTrustedPro" && asString(body.proId)) {
    const trusted = Array.isArray(vState.trustedPros) ? [...(vState.trustedPros as string[])] : [];
    const proId = asString(body.proId) ?? "";
    if (!trusted.includes(proId)) trusted.push(proId);
    vState.trustedPros = trusted;
  } else if (action === "askForHelp" && asString(body.jobId)) {
    const jobId = asString(body.jobId) ?? "";
    jobs[jobId] = { jobId, category: asString(body.category) ?? "Handyman", summary: asString(body.summary) ?? "", phase: "Requested", quotes: [] };
  } else if (action === "searchGooglePlaces" && asString(body.categoryQuery)) {
    const categoryQuery = asString(body.categoryQuery) ?? "";
    if (detectPhiLeak(categoryQuery)) {
      reply(422, { error: "concierge_home_services_boundary_blocked", reason: "BlockedPhiDetected" });
      return;
    }
    if (options.googlePlacesOrigin) {
      const placesRes = await fetch(`${options.googlePlacesOrigin}/v1/places:searchText`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": "emu-google-places-key",
          "x-goog-fieldmask": "places.id,places.displayName,places.primaryType,places.rating",
        },
        body: JSON.stringify({ textQuery: categoryQuery }),
      });
      if (placesRes.ok) {
        const parsed = asRecord((await placesRes.json()) as unknown);
        candidates = Array.isArray(parsed?.places) ? parsed.places : [];
        vState.candidates = candidates;
      }
    }
  } else if (action === "approveVendorQuote" && asString(body.jobId)) {
    const job = jobs[asString(body.jobId) ?? ""];
    if (job) Object.assign(job, { approvedProId: asString(body.proId), phase: "QuoteApproved" });
  } else if (action === "releaseAddressAndDispatch" && asString(body.jobId)) {
    const job = jobs[asString(body.jobId) ?? ""];
    if (job) Object.assign(job, { dispatchedProId: asString(body.proId), phase: "Dispatched" });
  } else if (action === "requestHireCoSign" && asString(body.jobId)) {
    const job = jobs[asString(body.jobId) ?? ""];
    if (job) Object.assign(job, { pendingCoSignProId: asString(body.proId), phase: "AwaitingCoSign" });
  } else if (action === "declineVendorQuote" && asString(body.jobId)) {
    const job = jobs[asString(body.jobId) ?? ""];
    if (job) job.phase = "Declined";
  } else if (action === "markArrived" && asString(body.jobId)) {
    const job = jobs[asString(body.jobId) ?? ""];
    if (job) job.phase = "Arrived";
  } else if (action === "completeService" && asString(body.jobId)) {
    const job = jobs[asString(body.jobId) ?? ""];
    if (job) Object.assign(job, { invoiceRef: asString(body.invoiceRef) ?? "", phase: "Completed" });
  } else if (action === "cancelService" && asString(body.jobId)) {
    const job = jobs[asString(body.jobId) ?? ""];
    if (job) job.phase = "Cancelled";
  } else if (action === "reportNoShow" && asString(body.jobId)) {
    const job = jobs[asString(body.jobId) ?? ""];
    if (job) job.phase = "NoShow";
  }
  const audit = appendAudit(hh, {
    category: "Phi",
    resultKind: "AllowAudit",
    actor: auditActorForRole(session.role),
    actionCode: `concierge.home_services.${action || "update"}`,
  });
  reply(200, {
    householdId: hh.householdId,
    vertical: "home-services",
    action,
    glance: computeServicesGlance(vState),
    state: vState,
    ...(candidates !== undefined ? { candidates } : {}),
    auditSeq: audit.record.seq,
  });
}

function handleHumanDeskVertical(
  method: string,
  body: Record<string, unknown>,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  reply: ReplyFn,
): void {
  const vState = hh.conciergeVerticals["human-desk"] ?? {};
  if (method === "GET") {
    reply(200, { householdId: hh.householdId, vertical: "human-desk", state: vState });
    return;
  }
  const action = asString(body.action) ?? "";
  if (action === "verifyAgentPosture") {
    vState.agentId = asString(body.agentId) ?? null;
    vState.postureVerified = body.fido2Ok === true && body.vdiOk === true;
  } else if (action === "claimEscalatedTicket" && asString(body.ticketId)) {
    vState.activeTicketId = asString(body.ticketId);
    vState.closed = false;
  } else if (action === "grantJitTaskContext") {
    vState.jitTaskContextGranted = vState.postureVerified === true && vState.activeTicketId !== null;
  } else if (action === "requestPasswordVaultAccess") {
    vState.passwordVaultRequested = true;
    const audit = appendAudit(hh, {
      category: "Vault",
      resultKind: "DenyAudit",
      actor: "AuditEnclaveService",
      actionCode: "concierge.human_desk.password_vault_denied",
    });
    reply(403, { error: "human_desk_vault_forbidden", auditSeq: audit.record.seq });
    return;
  } else if (action === "closeTicket") {
    vState.closed = true;
    vState.jitTaskContextGranted = false;
  } else if (action === "revokePosture") {
    vState.postureVerified = false;
    vState.jitTaskContextGranted = false;
  }
  const audit = appendAudit(hh, {
    category: "Auth",
    resultKind: "AllowAudit",
    actor: auditActorForRole(session.role),
    actionCode: `concierge.human_desk.${action || "update"}`,
  });
  reply(200, { householdId: hh.householdId, vertical: "human-desk", action, state: vState, auditSeq: audit.record.seq });
}

export async function handleConciergeVerticalRoute(
  req: ParsedRequest,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  options: GraceEnclaveEmulatorOptions,
  reply: ReplyFn,
): Promise<boolean> {
  const prefix = "/api/product/enclave/concierge/";
  if (!req.pathname.startsWith(prefix)) return false;
  const vertical = req.pathname.slice(prefix.length);
  const body = asRecord(req.body) ?? {};
  if (vertical === "rides") {
    await handleRidesVertical(req.method, body, hh, session, options, reply);
    return true;
  }
  if (vertical === "grocery") {
    await handleGroceryVertical(req.method, body, hh, session, options, reply);
    return true;
  }
  if (vertical === "medications") {
    await handleMedicationsVertical(req.method, body, hh, session, options, reply);
    return true;
  }
  if (vertical === "bill-pay") {
    await handleBillPayVertical(req.method, body, hh, session, options, reply);
    return true;
  }
  if (vertical === "home-services") {
    await handleHomeServicesVertical(req.method, body, hh, session, options, reply);
    return true;
  }
  if (vertical === "human-desk") {
    handleHumanDeskVertical(req.method, body, hh, session, reply);
    return true;
  }
  return false;
}
