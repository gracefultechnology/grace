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
import type { Deliveries, SubstitutionPolicy } from "../../gen/concierge__groceryAndErrands.ts";
import type { Services } from "../../gen/concierge__homeServices.ts";
import type { Mobility, RideProvider, RiderPhone, Rides } from "../../gen/concierge__ridePlanning.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import { EDITOR_ROLES, PRIMARY_ROLES, formatWholeDollars, resolveMemberId, roleIn } from "../companionTypes.ts";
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
  { value: "AskCaregiver", label: "Ask me" },
  { value: "SkipAndRefund", label: "Skip & refund" },
];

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
  busy,
  run,
}: {
  readonly rides: Rides;
  readonly deliveries: Deliveries;
  readonly services: Services;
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
  const [trustedProPhone, setTrustedProPhone] = useState("");

  const rideProvider: RideProvider =
    rideProviderDraft ?? (rides.vendors.includes("LyftConcierge") ? "LyftConcierge" : "UberHealth");
  const riderPhone: RiderPhone =
    riderPhoneDraft ?? (rides.riderPhone === "Landline" ? "Landline" : "MobilePhone");
  const mobility: Mobility = mobilityDraft ?? rides.mobility;
  const parsedDays = Number(stapleDays.trim());
  const validDays = Number.isInteger(parsedDays) && parsedDays > 0;
  const groceriesConnected = deliveries.storeChannels.includes("InstacartList") || deliveries.storeChannels.includes("KrogerCart");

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
          disabled={busy || groceriesConnected}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.setupDeliveryStore("Groceries", "InstacartList"))}
        >
          Connect Instacart
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy || groceriesConnected}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.setupDeliveryStore("Groceries", "KrogerCart"))}
        >
          Connect Kroger
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy || deliveries.storeChannels.includes("MealSite")}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.setupDeliveryStore("Meals", "MealSite"))}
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
            if (next === "PickSimilar" || next === "AskCaregiver" || next === "SkipAndRefund") {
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
          <div className="flex flex-1 flex-col gap-1">
            <Label htmlFor="trusted-pro-phone">Their phone number</Label>
            <Input
              id="trusted-pro-phone"
              inputMode="tel"
              placeholder="(513) 555-0111"
              value={trustedProPhone}
              onChange={(event) => setTrustedProPhone(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <Button
            variant="outline"
            size="md"
            disabled={busy || trustedPro.trim() === "" || trustedProPhone.trim() === ""}
            className="min-h-12 rounded-full"
            onClick={() => {
              void run((shell) => shell.addTrustedPro(trustedPro, trustedProPhone)).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setTrustedPro("");
                  setTrustedProPhone("");
                }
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
}

function SpendingLimitsCard({
  limits,
  billLimitCents,
  nameForHer,
  canEdit,
  canEditBills,
  busy,
  run,
}: {
  readonly limits: SpendingLimits;
  readonly billLimitCents: number;
  readonly nameForHer: string;
  readonly canEdit: boolean;
  readonly canEditBills: boolean;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [draft, setDraft] = useState<LimitsDraft>({});
  const [ridesNotSaved, setRidesNotSaved] = useState(false);
  const [billsNotSaved, setBillsNotSaved] = useState(false);

  const ridesDollars = draft.rides ?? String(Math.round(limits.ridesCents / 100));
  const deliveryDollars = draft.delivery ?? String(Math.round(limits.deliveryCents / 100));
  const servicesDollars = draft.services ?? String(Math.round(limits.servicesCents / 100));
  const billsDollars = draft.bills ?? String(Math.round(billLimitCents / 100));
  const askEveryTimeDraft = draft.askEveryTime ?? limits.askEveryTime;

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
    parsedBillsCents !== undefined &&
    (draft.bills === undefined || parsedBillsCents > 0);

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
                onChange={(event) => {
                  const rides = event.currentTarget.value;
                  setDraft((prev) => ({ ...prev, rides }));
                }}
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
                onChange={(event) => {
                  const delivery = event.currentTarget.value;
                  setDraft((prev) => ({ ...prev, delivery }));
                }}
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
                onChange={(event) => {
                  const services = event.currentTarget.value;
                  setDraft((prev) => ({ ...prev, services }));
                }}
                className="h-12 px-4 text-detail"
              />
            </div>
            {canEditBills ? (
              <div className="flex flex-col gap-1">
                <Label htmlFor="limit-bills">Bills ($)</Label>
                <Input
                  id="limit-bills"
                  type="number"
                  min={1}
                  value={billsDollars}
                  onChange={(event) => {
                    const bills = event.currentTarget.value;
                    setDraft((prev) => ({ ...prev, bills }));
                  }}
                  className="h-12 px-4 text-detail"
                />
              </div>
            ) : null}
          </div>

          <SettingsSwitchRow
            title="Ask me every time"
            subtitle="Require your OK for every ride, order, and hire"
            checked={askEveryTimeDraft}
            onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, askEveryTime: checked }))}
          />

          <p className="m-0 text-detail text-muted-foreground">Grace always asks you before paying someone new.</p>

          {ridesNotSaved ? (
            <Alert variant="info">Rides aren&rsquo;t set up yet, so your choices for rides weren&rsquo;t saved.</Alert>
          ) : null}
          {billsNotSaved ? (
            <Alert variant="info">A bill is still being handled, so your choices for bills weren&rsquo;t saved.</Alert>
          ) : null}

          <Button
            variant="prominent"
            size="md"
            loading={busy}
            disabled={busy || !limitsValid}
            data-story={'spec/companion/servicesHub.md, "Story: See Margaret\'s services and my spending limits on My page"'}
            data-quint="spendingLimits"
            className="min-h-12 self-start rounded-full text-control font-bold"
            onClick={() => {
              if (!limitsValid) return;
              void run((shell) =>
                shell.updateSpendingLimits({
                  ridesCents: draft.rides === undefined ? undefined : parsedRidesCents,
                  deliveryCents: draft.delivery === undefined ? undefined : parsedDeliveryCents,
                  servicesCents: draft.services === undefined ? undefined : parsedServicesCents,
                  askEveryTime: draft.askEveryTime,
                  billLimitCents: draft.bills === undefined ? undefined : parsedBillsCents,
                }),
              ).then((exit) => {
                setRidesNotSaved(Exit.isSuccess(exit) && !exit.value.ridesSaved);
                setBillsNotSaved(Exit.isSuccess(exit) && !exit.value.billsSaved);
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
  const billState = useBillCoSignState();
  const { servicesRead } = useUiMetaState();
  const { error, busy, run } = useActionFeedback();

  const limits = spendingLimits(rides, deliveries, services);
  const editor = roleIn(session, "services", EDITOR_ROLES);
  const me = session.kind === "Connected" ? personOf(circle, resolveMemberId(session, circle)) : undefined;
  const caregiverName = me?.name || "you";
  const nameForHer = seniorLabel || "Her";

  const serviceRows: readonly { readonly key: HerService; readonly label: string }[] = [
    { key: "RideService", label: "Ride service" },
    { key: "StoresAndPharmacy", label: "Stores and pharmacy" },
    { key: "UsualGroceries", label: "Usual groceries" },
    { key: "HomeServicesRow", label: `Services (People ${caregiverName} trusts)` },
  ];

  if (!servicesRead) {
    return editor === undefined ? null : (
      <section
        aria-label="Spending limits"
        className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
      >
        <h2 className="m-0 text-body font-bold text-foreground">Spending limits</h2>
        <p className="m-0 text-detail text-muted-foreground">The current services and limits aren&rsquo;t loaded yet.</p>
        <Button
          variant="outline"
          size="md"
          loading={busy}
          disabled={busy}
          className="min-h-12 self-start rounded-full text-control font-bold"
          onClick={() => void run((shell) => shell.hydrateFromEnclave())}
        >
          Try again
        </Button>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <section
        aria-label={`${nameForHer}'s services`}
        data-story={'spec/companion/servicesHub.md, "Story: See Margaret\'s services and my spending limits on My page"'}
        className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
      >
        <h2 className="m-0 text-body font-bold text-foreground">{nameForHer}&rsquo;s services</h2>

        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {serviceRows.map((row) => {
            const connected = serviceConnected(row.key, rides, deliveries, services);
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
          <ServiceSetupControls rides={rides} deliveries={deliveries} services={services} busy={busy} run={run} />
        ) : null}
      </section>

      <SpendingLimitsCard
        limits={limits}
        billLimitCents={billState.billLimitCents}
        nameForHer={nameForHer}
        canEdit={editor !== undefined}
        canEditBills={roleIn(session, "services", PRIMARY_ROLES) !== undefined}
        busy={busy}
        run={run}
      />
    </div>
  );
}
