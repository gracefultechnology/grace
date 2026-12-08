// spec/companion/servicesHub.md, "Story: See Margaret's services and my spending limits on My page"
import {
  Alert,
  Button,
  Input,
  Label,
  SegmentedControl,
  SettingsSwitchRow,
  SignalBadge,
  type SegmentedOption,
} from "@repo/ui";
import { Exit } from "effect";
import { useState } from "react";
import {
  connectedWords,
  serviceConnected,
  spendingLimits,
  type HerService,
  type SpendingLimits,
} from "../../gen/companion__servicesHub.ts";
import type { Deliveries, DeliveryKind, SubstitutionPolicy } from "../../gen/concierge__groceryAndErrands.ts";
import type { Services } from "../../gen/concierge__homeServices.ts";
import type { Mobility, RideProvider, RiderPhone, Rides } from "../../gen/concierge__ridePlanning.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import {
  EDITOR_ROLES,
  formatMinuteOfDay,
  formatStoreName,
  formatWholeDollars,
  resolveMemberId,
  roleIn,
  type CompanionUiMetaState,
} from "../companionTypes.ts";
import {
  useActionFeedback,
  useBillCoSignState,
  useCareCircleSelector,
  useDeliveriesSelector,
  useRidesSelector,
  useServicesSelector,
  useSession,
  useUiMetaState,
} from "../useCompanion.ts";

const selectRides = (rides: Rides) => rides;
const selectDeliveries = (deliveries: Deliveries) => deliveries;
const selectServices = (services: Services) => services;
const selectCircle = (circle: CareCircle) => circle;

const RIDE_PROVIDER_OPTIONS: SegmentedOption[] = [
  { value: "UberHealth", label: "Uber Health" },
  { value: "LyftConcierge", label: "Lyft Concierge" },
];

const RIDER_PHONE_OPTIONS: SegmentedOption[] = [
  { value: "MobilePhone", label: "Mobile" },
  { value: "Landline", label: "Landline" },
];

const MOBILITY_OPTIONS: SegmentedOption[] = [
  { value: "Standard", label: "Standard" },
  { value: "WheelchairAccessible", label: "Wheelchair" },
  { value: "DoorThroughDoor", label: "Door-to-door" },
];

const SUBSTITUTION_OPTIONS: SegmentedOption[] = [
  { value: "PickSimilar", label: "Pick similar" },
  { value: "AskMeFirst", label: "Ask her first" },
  { value: "AskCaregiver", label: "Ask me" },
  { value: "SkipAndRefund", label: "Skip & refund" },
];

const DROPOFF_OPTIONS: SegmentedOption[] = [
  { value: "LeaveAtDoor", label: "Leave at door" },
  { value: "HandToMe", label: "Hand to her" },
  { value: "RingBell", label: "Ring bell" },
  { value: "CallOnArrival", label: "Call on arrival" },
  { value: "MeetOutside", label: "Meet outside" },
];

const STANDING_KIND_OPTIONS: SegmentedOption[] = [
  { value: "Groceries", label: "Groceries" },
  { value: "Meals", label: "Meals" },
];

const MEALME_GROCERY_STORE_OPTIONS: SegmentedOption[] = [
  { value: "store-safeway-1", label: "Safeway" },
  { value: "store-wholefoods-1", label: "Whole Foods" },
  { value: "store-hillside-1", label: "Hillside Market" },
];

function parseTimeToMinuteOfDay(raw: string): number {
  const parts = raw.split(":");
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return 840;
  return Math.max(0, Math.min(1439, hours * 60 + minutes));
}

function StandingOrderRemindersSubpanel({
  deliveries,
  preferredGroceryStoreId,
  preferredMealStoreId,
  busy,
  run,
}: {
  readonly deliveries: Deliveries;
  readonly preferredGroceryStoreId: string;
  readonly preferredMealStoreId: string;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [standingKind, setStandingKind] = useState<DeliveryKind>("Groceries");
  const [standingCadence, setStandingCadence] = useState("7");
  const [standingTime, setStandingTime] = useState("14:00");
  const [standingEnabled, setStandingEnabled] = useState(true);

  const parsedCadence = Number(standingCadence.trim());
  const validCadence = Number.isInteger(parsedCadence) && parsedCadence > 0;
  const standingStoreId = standingKind === "Meals" ? preferredMealStoreId : preferredGroceryStoreId;
  const canSaveStanding = deliveries.storesSetUp.includes(standingKind) && validCadence;

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <span className="text-control font-bold text-foreground">Recurring grocery reminders</span>
      <p className="m-0 text-detail text-muted-foreground">
        Reminds her to review &amp; tap — never auto-charges
      </p>
      <SegmentedControl
        aria-label="Standing order category"
        size="sm"
        value={standingKind}
        onValueChange={(next) => {
          if (next === "Groceries" || next === "Meals") setStandingKind(next);
        }}
        options={STANDING_KIND_OPTIONS}
      />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="standing-cadence">Repeat every (days)</Label>
          <Input
            id="standing-cadence"
            type="number"
            min={1}
            value={standingCadence}
            onChange={(event) => setStandingCadence(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="standing-window">Preferred delivery time</Label>
          <Input
            id="standing-window"
            type="time"
            value={standingTime}
            onChange={(event) => setStandingTime(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
      </div>
      <SettingsSwitchRow
        title="Reminder active"
        subtitle="Creates a draft cart for her to review and tap"
        checked={standingEnabled}
        onCheckedChange={setStandingEnabled}
      />
      <Button
        variant="outline"
        size="md"
        disabled={busy || !canSaveStanding}
        className="min-h-12 self-start rounded-full text-control font-bold"
        onClick={() => {
          void run((shell) =>
            shell.configureStandingOrder({
              kind: standingKind,
              storeId: standingStoreId,
              cadenceDays: parsedCadence,
              preferredWindowStartMin: parseTimeToMinuteOfDay(standingTime),
              enabled: standingEnabled,
            }),
          );
        }}
      >
        Add recurring reminder
      </Button>
      {deliveries.standingOrders.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {deliveries.standingOrders.map((plan) => (
            <li
              key={plan.planId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3 py-2 text-detail"
            >
              <span className="font-semibold text-foreground">
                {formatStoreName(plan.storeId)} ({plan.kind}) · every {plan.cadenceDays} days ·{" "}
                {formatMinuteOfDay(plan.preferredWindowStartMin)}
              </span>
              <SignalBadge tone={plan.enabled ? "ok" : "neutral"} size="sm">
                {plan.enabled ? "Reminder on" : "Paused"}
              </SignalBadge>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SavedPaymentMethodsSubpanel({
  paymentMethods,
  busy,
  run,
}: {
  readonly paymentMethods: CompanionUiMetaState["paymentMethods"];
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [pmTokenRef, setPmTokenRef] = useState("");
  const [pmBrand, setPmBrand] = useState("Visa");
  const [pmLast4, setPmLast4] = useState("");
  const validCardMeta = pmTokenRef.trim() !== "" && pmBrand.trim() !== "" && /^\d{4}$/.test(pmLast4.trim());

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-control font-bold text-foreground">Saved payment methods</span>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.loadGroceryPaymentMethods())}
        >
          Refresh cards
        </Button>
      </div>
      <p className="m-0 text-detail text-muted-foreground">
        Shows card brand and last 4 digits only. Raw card numbers are never stored on Grace.
      </p>
      {paymentMethods.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {paymentMethods.map((pm) => (
            <li
              key={pm.id}
              className="flex items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3 py-2 text-detail"
            >
              <span className="font-semibold text-foreground tabular-nums">
                {pm.brand} •••• {pm.last4}
                {pm.expMonth && pm.expYear ? ` · ${String(pm.expMonth).padStart(2, "0")}/${pm.expYear}` : ""}
              </span>
              {pm.isDefault ? <SignalBadge tone="ok" size="sm">Default</SignalBadge> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-detail text-muted-foreground">No saved cards loaded yet.</p>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="pm-token">Payment token</Label>
          <Input
            id="pm-token"
            placeholder="pm_tok_visa"
            value={pmTokenRef}
            onChange={(event) => setPmTokenRef(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="pm-brand">Card brand</Label>
          <Input
            id="pm-brand"
            placeholder="Visa"
            value={pmBrand}
            onChange={(event) => setPmBrand(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="pm-last4">Last 4 digits</Label>
          <Input
            id="pm-last4"
            inputMode="numeric"
            maxLength={4}
            placeholder="4242"
            value={pmLast4}
            onChange={(event) => setPmLast4(event.currentTarget.value.replace(/\D/g, "").slice(0, 4))}
            className="h-12 text-detail"
          />
        </div>
      </div>
      <Button
        variant="outline"
        size="md"
        disabled={busy || !validCardMeta}
        className="min-h-12 self-start rounded-full text-control font-bold"
        onClick={() => {
          void run((shell) =>
            shell.saveGroceryPaymentMethod({
              paymentMethodId: pmTokenRef,
              brand: pmBrand,
              last4: pmLast4,
              setDefault: true,
            }),
          ).then((exit) => {
            if (Exit.isSuccess(exit)) {
              setPmTokenRef("");
              setPmLast4("");
            }
          });
        }}
      >
        Link tokenized card
      </Button>
    </div>
  );
}

function GroceryDeliverySettingsPanel({
  deliveries,
  uiMeta,
  busy,
  run,
}: {
  readonly deliveries: Deliveries;
  readonly uiMeta: CompanionUiMetaState;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [addressDraft, setAddressDraft] = useState<string | null>(null);
  const [dropoffDraft, setDropoffDraft] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [accessCodeDraft, setAccessCodeDraft] = useState("");
  const [preferredStoreDraft, setPreferredStoreDraft] = useState<string | null>(null);

  const deliveryAddress = addressDraft ?? uiMeta.deliveryAddress;
  const dropoffPreference = dropoffDraft ?? uiMeta.dropoffPreference;
  const deliveryNote = noteDraft ?? uiMeta.deliveryNote;
  const preferredGroceryStoreId = preferredStoreDraft ?? uiMeta.preferredGroceryStoreId;

  return (
    <div className="flex flex-col gap-3 rounded-tile border border-border bg-card p-4">
      <span className="text-control font-bold text-foreground">MealMe delivery preferences</span>

      <div className="flex flex-col gap-1.5">
        <span className="text-detail font-bold text-foreground">Preferred grocery store (MealMe)</span>
        <SegmentedControl
          aria-label="Preferred MealMe grocery store"
          size="sm"
          value={preferredGroceryStoreId}
          onValueChange={(next) => setPreferredStoreDraft(next)}
          options={MEALME_GROCERY_STORE_OPTIONS}
        />
      </div>

      <div className="flex flex-col gap-1">
        <Label htmlFor="delivery-address">Delivery address</Label>
        <Input
          id="delivery-address"
          placeholder="120 Oak St, Apt 4B"
          value={deliveryAddress}
          onChange={(event) => setAddressDraft(event.currentTarget.value)}
          className="h-12 text-detail"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-detail font-bold text-foreground">Drop-off preference</span>
        <SegmentedControl
          aria-label="Drop-off preference"
          size="sm"
          value={dropoffPreference}
          onValueChange={(next) => setDropoffDraft(next)}
          options={DROPOFF_OPTIONS}
        />
      </div>

      <div className="flex flex-col gap-1">
        <Label htmlFor="delivery-dropoff-note">Drop-off instructions</Label>
        <Input
          id="delivery-dropoff-note"
          placeholder="Leave bags inside screened porch"
          value={deliveryNote}
          onChange={(event) => setNoteDraft(event.currentTarget.value)}
          className="h-12 text-detail"
        />
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="delivery-access-code">Gate or door access code (enclave-only)</Label>
          {uiMeta.accessCodeSaved ? (
            <SignalBadge tone="ok" size="sm">
              Encrypted in enclave
            </SignalBadge>
          ) : null}
        </div>
        <Input
          id="delivery-access-code"
          type="password"
          autoComplete="off"
          placeholder={uiMeta.accessCodeSaved ? "Saved in enclave · enter new code to replace" : "Optional gate or building code"}
          value={accessCodeDraft}
          onChange={(event) => setAccessCodeDraft(event.currentTarget.value)}
          className="h-12 text-detail"
        />
        <span className="text-detail text-muted-foreground">
          Stored encrypted in the household enclave and never shown again once saved.
        </span>
      </div>

      <Button
        variant="outline"
        size="md"
        disabled={busy || deliveryAddress.trim() === ""}
        className="min-h-12 self-start rounded-full text-control font-bold"
        onClick={() => {
          void run((shell) =>
            shell.saveDeliveryPreferences({
              deliveryAddress,
              dropoffPreference,
              deliveryNote,
              accessCode: accessCodeDraft,
              preferredGroceryStoreId,
            }),
          ).then((exit) => {
            if (Exit.isSuccess(exit)) {
              setAccessCodeDraft("");
              setAddressDraft(null);
              setDropoffDraft(null);
              setNoteDraft(null);
            }
          });
        }}
      >
        Save delivery preferences
      </Button>

      <StandingOrderRemindersSubpanel
        deliveries={deliveries}
        preferredGroceryStoreId={preferredGroceryStoreId}
        preferredMealStoreId={uiMeta.preferredMealStoreId}
        busy={busy}
        run={run}
      />

      <SavedPaymentMethodsSubpanel paymentMethods={uiMeta.paymentMethods} busy={busy} run={run} />
    </div>
  );
}

function parseNonNegativeCents(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return Math.round(parsed * 100);
}

function ServiceSetupControls({
  rides,
  deliveries,
  services,
  uiMeta,
  busy,
  run,
}: {
  readonly rides: Rides;
  readonly deliveries: Deliveries;
  readonly services: Services;
  readonly uiMeta: CompanionUiMetaState;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [rideProviderDraft, setRideProviderDraft] = useState<RideProvider | null>(null);
  const [riderPhoneDraft, setRiderPhoneDraft] = useState<RiderPhone | null>(null);
  const [mobilityDraft, setMobilityDraft] = useState<Mobility | null>(null);
  const [stapleName, setStapleName] = useState("");
  const [stapleDays, setStapleDays] = useState("7");
  const [homeAddress, setHomeAddress] = useState("");
  const [trustedPro, setTrustedPro] = useState("");

  const rideProvider: RideProvider =
    rideProviderDraft ?? (rides.vendors.includes("LyftConcierge") ? "LyftConcierge" : "UberHealth");
  const riderPhone: RiderPhone =
    riderPhoneDraft ?? (rides.riderPhone === "Landline" ? "Landline" : "MobilePhone");
  const mobility: Mobility = mobilityDraft ?? rides.mobility;
  const parsedDays = Number(stapleDays.trim());
  const validDays = Number.isInteger(parsedDays) && parsedDays > 0;

  return (
    <div className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4">
      <span className="text-control font-bold text-foreground">Set up Rides</span>
      <SegmentedControl
        aria-label="Ride service"
        size="sm"
        value={rideProvider}
        onValueChange={(next) => {
          if (next === "UberHealth" || next === "LyftConcierge") setRideProviderDraft(next);
        }}
        options={RIDE_PROVIDER_OPTIONS}
      />
      <SegmentedControl
        aria-label="Phone for driver"
        size="sm"
        value={riderPhone}
        onValueChange={(next) => {
          if (next === "MobilePhone" || next === "Landline") setRiderPhoneDraft(next);
        }}
        options={RIDER_PHONE_OPTIONS}
      />
      <SegmentedControl
        aria-label="Ride mobility"
        size="sm"
        value={mobility}
        onValueChange={(next) => {
          if (next === "Standard" || next === "WheelchairAccessible" || next === "DoorThroughDoor") {
            setMobilityDraft(next);
          }
        }}
        options={MOBILITY_OPTIONS}
      />
      <Button
        variant="outline"
        size="md"
        disabled={busy}
        className="min-h-12 self-start rounded-full text-control font-bold"
        onClick={() => void run((shell) => shell.setupRideService({ provider: rideProvider, riderPhone, mobility }))}
      >
        Connect ride service
      </Button>

      <div className="flex flex-wrap gap-2 pt-2">
        <Button
          variant="outline"
          size="sm"
          disabled={busy || deliveries.storesSetUp.includes("Groceries")}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.setupDeliveryStore("Groceries"))}
        >
          Connect grocery store
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy || deliveries.storesSetUp.includes("Meals")}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.setupDeliveryStore("Meals"))}
        >
          Connect meals
        </Button>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-detail font-bold text-foreground">If an item is out of stock</span>
        <SegmentedControl
          aria-label="Grocery substitution preference"
          size="sm"
          value={deliveries.substitution}
          onValueChange={(next) => {
            if (
              next === "PickSimilar" ||
              next === "AskMeFirst" ||
              next === "AskCaregiver" ||
              next === "SkipAndRefund"
            ) {
              const policy: SubstitutionPolicy = next;
              void run((shell) => shell.setDeliverySubstitution(policy));
            }
          }}
          options={SUBSTITUTION_OPTIONS}
        />
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-1 flex-col gap-1">
          <Label htmlFor="staple-name">Usual grocery item</Label>
          <Input
            id="staple-name"
            placeholder="Milk"
            value={stapleName}
            onChange={(event) => setStapleName(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
        <div className="flex w-24 flex-col gap-1">
          <Label htmlFor="staple-days">Every days</Label>
          <Input
            id="staple-days"
            type="number"
            min={1}
            value={stapleDays}
            onChange={(event) => setStapleDays(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
        <Button
          variant="outline"
          size="md"
          disabled={busy || stapleName.trim() === "" || !validDays}
          className="min-h-12 rounded-full"
          onClick={() => {
            void run((shell) => shell.addGroceryStaple(stapleName, parsedDays)).then((exit) => {
              if (Exit.isSuccess(exit)) setStapleName("");
            });
          }}
        >
          Add staple
        </Button>
      </div>

      {deliveries.staples.length > 0 ? (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {deliveries.staples.map((staple) => (
            <li key={staple.name} className="rounded-full bg-card px-3 py-1 text-detail text-foreground">
              {staple.name} · every {staple.everyDays}d
            </li>
          ))}
        </ul>
      ) : null}

      <GroceryDeliverySettingsPanel deliveries={deliveries} uiMeta={uiMeta} busy={busy} run={run} />

      {!services.setUp ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-1 flex-col gap-1">
            <Label htmlFor="services-home-address">Home address for services</Label>
            <Input
              id="services-home-address"
              placeholder="120 Oak St"
              value={homeAddress}
              onChange={(event) => setHomeAddress(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <Button
            variant="outline"
            size="md"
            disabled={busy || homeAddress.trim() === ""}
            className="min-h-12 rounded-full"
            onClick={() => {
              void run((shell) => shell.setupHomeServices(homeAddress)).then((exit) => {
                if (Exit.isSuccess(exit)) setHomeAddress("");
              });
            }}
          >
            Turn on Services
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-1 flex-col gap-1">
            <Label htmlFor="trusted-pro-name">Trusted pro</Label>
            <Input
              id="trusted-pro-name"
              placeholder="Mike's Plumbing"
              value={trustedPro}
              onChange={(event) => setTrustedPro(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <Button
            variant="outline"
            size="md"
            disabled={busy || trustedPro.trim() === ""}
            className="min-h-12 rounded-full"
            onClick={() => {
              void run((shell) => shell.addTrustedPro(trustedPro)).then((exit) => {
                if (Exit.isSuccess(exit)) setTrustedPro("");
              });
            }}
          >
            Add trusted pro
          </Button>
        </div>
      )}
    </div>
  );
}

interface LimitsDraft {
  readonly rides?: string;
  readonly delivery?: string;
  readonly services?: string;
  readonly bills?: string;
  readonly askEveryTime?: boolean;
  readonly askNewPayee?: boolean;
}

function SpendingLimitsCard({
  limits,
  billLimitCents,
  askNewPayee,
  nameForHer,
  canEdit,
  busy,
  run,
}: {
  readonly limits: SpendingLimits;
  readonly billLimitCents: number;
  readonly askNewPayee: boolean;
  readonly nameForHer: string;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [draft, setDraft] = useState<LimitsDraft>({});

  const ridesDollars = draft.rides ?? String(Math.round(limits.ridesCents / 100));
  const deliveryDollars = draft.delivery ?? String(Math.round(limits.deliveryCents / 100));
  const servicesDollars = draft.services ?? String(Math.round(limits.servicesCents / 100));
  const billsDollars = draft.bills ?? String(Math.round(billLimitCents / 100));
  const askEveryTimeDraft = draft.askEveryTime ?? limits.askEveryTime;
  const askNewPayeeDraft = draft.askNewPayee ?? askNewPayee;

  const parsedRidesCents = parseNonNegativeCents(ridesDollars);
  const parsedDeliveryCents = parseNonNegativeCents(deliveryDollars);
  const parsedServicesCents = parseNonNegativeCents(servicesDollars);
  const parsedBillsCents = parseNonNegativeCents(billsDollars);
  const limitsValid =
    parsedRidesCents !== undefined &&
    parsedDeliveryCents !== undefined &&
    parsedDeliveryCents > 0 &&
    parsedServicesCents !== undefined &&
    parsedServicesCents > 0 &&
    parsedBillsCents !== undefined;

  return (
    <section
      aria-label="Spending limits"
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
    >
      <h2 className="m-0 text-body font-bold text-foreground">Spending limits</h2>
      <p className="m-0 text-detail text-muted-foreground">
        Ask me before {nameForHer} spends more than {formatWholeDollars(limits.ridesCents)} on rides,{" "}
        {formatWholeDollars(limits.deliveryCents)} on delivery, {formatWholeDollars(limits.servicesCents)} on services,
        or {formatWholeDollars(billLimitCents)} on bills.
      </p>

      {canEdit ? (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="limit-rides">Rides ($)</Label>
              <Input
                id="limit-rides"
                type="number"
                min={0}
                value={ridesDollars}
                onChange={(event) => setDraft((prev) => ({ ...prev, rides: event.currentTarget.value }))}
                className="h-12 px-4 text-detail"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="limit-delivery">Delivery ($)</Label>
              <Input
                id="limit-delivery"
                type="number"
                min={1}
                value={deliveryDollars}
                onChange={(event) => setDraft((prev) => ({ ...prev, delivery: event.currentTarget.value }))}
                className="h-12 px-4 text-detail"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="limit-services">Services ($)</Label>
              <Input
                id="limit-services"
                type="number"
                min={1}
                value={servicesDollars}
                onChange={(event) => setDraft((prev) => ({ ...prev, services: event.currentTarget.value }))}
                className="h-12 px-4 text-detail"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="limit-bills">Bills ($)</Label>
              <Input
                id="limit-bills"
                type="number"
                min={0}
                value={billsDollars}
                onChange={(event) => setDraft((prev) => ({ ...prev, bills: event.currentTarget.value }))}
                className="h-12 px-4 text-detail"
              />
            </div>
          </div>

          <SettingsSwitchRow
            title="Ask me every time"
            subtitle="Require your OK for every ride, order, and hire"
            checked={askEveryTimeDraft}
            onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, askEveryTime: checked }))}
          />

          <SettingsSwitchRow
            title="Ask before paying a new payee"
            subtitle="Require your OK before paying any biller for the first time"
            checked={askNewPayeeDraft}
            onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, askNewPayee: checked }))}
          />

          <Button
            variant="prominent"
            size="md"
            loading={busy}
            disabled={busy || !limitsValid}
            className="min-h-12 self-start rounded-full text-control font-bold"
            onClick={() => {
              if (!limitsValid) return;
              void run((shell) =>
                shell.updateSpendingLimits({
                  ridesCents: parsedRidesCents,
                  deliveryCents: parsedDeliveryCents,
                  servicesCents: parsedServicesCents,
                  askEveryTime: askEveryTimeDraft,
                  billLimitCents: parsedBillsCents,
                  askNewPayee: askNewPayeeDraft,
                }),
              ).then((exit) => {
                if (Exit.isSuccess(exit)) setDraft({});
              });
            }}
          >
            Save spending limits
          </Button>
        </div>
      ) : null}
    </section>
  );
}

export function ServicesSettingsSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const session = useSession();
  const rides = useRidesSelector(selectRides);
  const deliveries = useDeliveriesSelector(selectDeliveries);
  const services = useServicesSelector(selectServices);
  const circle = useCareCircleSelector(selectCircle);
  const uiMeta = useUiMetaState();
  const billState = useBillCoSignState();
  const { error, busy, run } = useActionFeedback();

  const limits = spendingLimits(rides, deliveries, services);
  const editor = roleIn(session, "services", EDITOR_ROLES);
  const me = session.kind === "Connected" ? personOf(circle, resolveMemberId(session, circle)) : undefined;
  const caregiverName = me?.name || "you";
  const benefitsAccess = (me?.benefitsAccess ?? false) || uiMeta.benefitsConnected;
  const nameForHer = seniorLabel || "Her";

  const serviceRows: readonly { readonly key: HerService; readonly label: string }[] = [
    { key: "RideService", label: "Ride service" },
    { key: "StoresAndPharmacy", label: "Stores and pharmacy" },
    { key: "UsualGroceries", label: "Usual groceries" },
    { key: "HomeServicesRow", label: `Services (People ${caregiverName} trusts)` },
    { key: "BenefitsAccess", label: "Benefits access" },
  ];

  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <section
        aria-label={`${nameForHer}'s services`}
        className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
      >
        <h2 className="m-0 text-body font-bold text-foreground">{nameForHer}&rsquo;s services</h2>

        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {serviceRows.map((row) => {
            const connected = serviceConnected(row.key, rides, deliveries, services, benefitsAccess);
            return (
              <li
                key={row.key}
                className="flex items-center justify-between gap-2 rounded-row border border-border bg-panel px-4 py-3"
              >
                <span className="text-control font-bold text-foreground">{row.label}</span>
                <SignalBadge tone={connected ? "ok" : "neutral"} size="sm">
                  {connectedWords(connected)}
                </SignalBadge>
              </li>
            );
          })}
        </ul>

        {editor !== undefined ? (
          <ServiceSetupControls
            rides={rides}
            deliveries={deliveries}
            services={services}
            uiMeta={uiMeta}
            busy={busy}
            run={run}
          />
        ) : null}
      </section>

      <SpendingLimitsCard
        limits={limits}
        billLimitCents={billState.billLimitCents}
        askNewPayee={billState.askNewPayee}
        nameForHer={nameForHer}
        canEdit={editor !== undefined}
        busy={busy}
        run={run}
      />
    </div>
  );
}
