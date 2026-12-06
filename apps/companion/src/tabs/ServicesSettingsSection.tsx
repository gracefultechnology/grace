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
import type { Deliveries } from "../../gen/concierge__groceryAndErrands.ts";
import type { Services } from "../../gen/concierge__homeServices.ts";
import type { Mobility, RideProvider, RiderPhone, Rides } from "../../gen/concierge__ridePlanning.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import { EDITOR_ROLES, formatWholeDollars, memberIdForRole, roleIn } from "../companionTypes.ts";
import {
  useActionFeedback,
  useCareCircleSelector,
  useDeliveriesSelector,
  useRidesSelector,
  useServicesSelector,
  useSession,
} from "../useCompanion.ts";

const selectRides = (rides: Rides) => rides;
const selectDeliveries = (deliveries: Deliveries) => deliveries;
const selectServices = (services: Services) => services;
const selectCircle = (circle: CareCircle) => circle;

const SERVICE_ROWS: readonly { readonly key: HerService; readonly label: string }[] = [
  { key: "RideService", label: "Ride service" },
  { key: "StoresAndPharmacy", label: "Stores and pharmacy" },
  { key: "UsualGroceries", label: "Usual groceries" },
  { key: "HomeServicesRow", label: "Services (People you trust)" },
  { key: "BenefitsAccess", label: "Benefits access" },
];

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

function ServiceSetupControls({
  deliveries,
  services,
  run,
}: {
  readonly deliveries: Deliveries;
  readonly services: Services;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [rideProvider, setRideProvider] = useState<RideProvider>("UberHealth");
  const [riderPhone, setRiderPhone] = useState<RiderPhone>("MobilePhone");
  const [mobility, setMobility] = useState<Mobility>("Standard");
  const [stapleName, setStapleName] = useState("");
  const [homeAddress, setHomeAddress] = useState("");
  const [trustedPro, setTrustedPro] = useState("");

  return (
    <div className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4">
      <span className="text-control font-bold text-foreground">Set up Rides</span>
      <SegmentedControl
        aria-label="Ride service"
        size="sm"
        value={rideProvider}
        onValueChange={(next) => {
          if (next === "UberHealth" || next === "LyftConcierge") setRideProvider(next);
        }}
        options={RIDE_PROVIDER_OPTIONS}
      />
      <SegmentedControl
        aria-label="Phone for driver"
        size="sm"
        value={riderPhone}
        onValueChange={(next) => {
          if (next === "MobilePhone" || next === "Landline") setRiderPhone(next);
        }}
        options={RIDER_PHONE_OPTIONS}
      />
      <SegmentedControl
        aria-label="Ride mobility"
        size="sm"
        value={mobility}
        onValueChange={(next) => {
          if (next === "Standard" || next === "WheelchairAccessible" || next === "DoorThroughDoor") setMobility(next);
        }}
        options={MOBILITY_OPTIONS}
      />
      <Button
        variant="outline"
        size="md"
        className="min-h-12 self-start rounded-full text-control font-bold"
        onClick={() => void run((shell) => shell.setupRideService({ provider: rideProvider, riderPhone, mobility }))}
      >
        Connect ride service
      </Button>

      <div className="flex flex-wrap gap-2 pt-2">
        <Button
          variant="outline"
          size="sm"
          disabled={deliveries.storesSetUp.includes("Groceries")}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.setupDeliveryStore("Groceries"))}
        >
          Connect grocery store
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={deliveries.storesSetUp.includes("Meals")}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.setupDeliveryStore("Meals"))}
        >
          Connect meals
        </Button>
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
        <Button
          variant="outline"
          size="md"
          disabled={stapleName.trim() === ""}
          className="min-h-12 rounded-full"
          onClick={() => {
            void run((shell) => shell.addGroceryStaple(stapleName, 7)).then((exit) => {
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
            disabled={homeAddress.trim() === ""}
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
            disabled={trustedPro.trim() === ""}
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

function SpendingLimitsCard({
  limits,
  nameForHer,
  canEdit,
  run,
}: {
  readonly limits: SpendingLimits;
  readonly nameForHer: string;
  readonly canEdit: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [ridesDollars, setRidesDollars] = useState(String(Math.round(limits.ridesCents / 100)));
  const [deliveryDollars, setDeliveryDollars] = useState(String(Math.round(limits.deliveryCents / 100)));
  const [servicesDollars, setServicesDollars] = useState(String(Math.round(limits.servicesCents / 100)));
  const [askEveryTimeDraft, setAskEveryTimeDraft] = useState(limits.askEveryTime);

  const parsedRidesCents = Math.max(0, Math.round(Number(ridesDollars) * 100));
  const parsedDeliveryCents = Math.max(100, Math.round(Number(deliveryDollars) * 100));
  const parsedServicesCents = Math.max(100, Math.round(Number(servicesDollars) * 100));

  return (
    <section
      aria-label="Spending limits"
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
    >
      <h2 className="m-0 text-body font-bold text-foreground">Spending limits</h2>
      <p className="m-0 text-detail text-muted-foreground">
        Ask me before {nameForHer} spends more than {formatWholeDollars(limits.ridesCents)} on rides,{" "}
        {formatWholeDollars(limits.deliveryCents)} on delivery, or {formatWholeDollars(limits.servicesCents)} on services.
      </p>

      {canEdit ? (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="limit-rides">Rides ($)</Label>
              <Input
                id="limit-rides"
                type="number"
                value={ridesDollars}
                onChange={(event) => setRidesDollars(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="limit-delivery">Delivery ($)</Label>
              <Input
                id="limit-delivery"
                type="number"
                value={deliveryDollars}
                onChange={(event) => setDeliveryDollars(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="limit-services">Services ($)</Label>
              <Input
                id="limit-services"
                type="number"
                value={servicesDollars}
                onChange={(event) => setServicesDollars(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
          </div>

          <SettingsSwitchRow
            title="Ask me every time"
            subtitle="Require your OK for every ride, order, and hire"
            checked={askEveryTimeDraft}
            onCheckedChange={(checked) => setAskEveryTimeDraft(checked)}
          />

          <Button
            variant="prominent"
            size="md"
            className="min-h-12 self-start rounded-full text-control font-bold"
            onClick={() =>
              void run((shell) =>
                shell.updateSpendingLimits({
                  ridesCents: parsedRidesCents,
                  deliveryCents: parsedDeliveryCents,
                  servicesCents: parsedServicesCents,
                  askEveryTime: askEveryTimeDraft,
                }),
              )
            }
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
  const { error, run } = useActionFeedback();

  const limits = spendingLimits(rides, deliveries, services);
  const editor = roleIn(session, "services", EDITOR_ROLES);
  const benefitsAccess =
    session.kind === "Connected" ? personOf(circle, memberIdForRole(session.role)).benefitsAccess : false;
  const nameForHer = seniorLabel || "Her";

  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <section
        aria-label={`${nameForHer}'s services`}
        className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
      >
        <h2 className="m-0 text-body font-bold text-foreground">{nameForHer}&rsquo;s services</h2>

        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {SERVICE_ROWS.map((row) => {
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

        {editor !== undefined ? <ServiceSetupControls deliveries={deliveries} services={services} run={run} /> : null}
      </section>

      <SpendingLimitsCard limits={limits} nameForHer={nameForHer} canEdit={editor !== undefined} run={run} />
    </div>
  );
}
