// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: Place trusted-circle 1:1 and group calls without a dedicated agent phone number"; spec/shared/emergencyResponse.md, "Story: Trigger unstoppable SOS with direct 911 fallback and BAA-gated dispatch"; spec/shared/emergencyResponse.md, "Story: Issue 15-minute Emergency Medical Break-Glass strictly barred from vault and billing"; spec/shared/remoteSession.md, "Story: Guarantee unstoppable sub-150ms local senior kill switches"; spec/concierge/medicationsAndRefills.md, "Story: Track verified medication schedules, adherence and non-SaMD drug lookups"; spec/concierge/ridePlanning.md, "Story: Plan an appointment-linked ride with mobility buffers and zero driver PHI"; spec/concierge/groceryAndErrands.md, "Story: Build a shared grocery list and reviewable cart with clinical note isolation"; spec/concierge/homeServices.md, "Story: Vet home-service quotes without exposing address or personal phone"; spec/platform/wellnessAndEnrichment.md, "Story: Toggle enrichment modules and enforce ManagedMemorySupport Layout Stability Lock"
import { isModuleEnabled } from "@repo/platform";
import { AppWindow, Button, ListRow, Panel, SignalBadge, StopSafeZonePill } from "@repo/ui";
import { Car, Check, Flame, Headphones, Music, Phone, PhoneCall, PhoneOff, Pill, Radio, ShieldAlert, ShieldCheck, ShoppingBasket, Sparkles, Video, Wrench } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { CarePlatform, CarePlatformSnapshot, CareServiceSurface } from "./carePlatform.vibe";
import { dialEmergency911 } from "./emergencyDial.ts";
import { shallowEqual, useCarePlatformActions, useCarePlatformSelector } from "./useApp.ts";

type RunCareAction = ReturnType<typeof useCarePlatformActions>["run"];

const CIRCLE_CONTACTS = [
  { id: "primary", name: "Primary Caregiver" },
  { id: "family1", name: "Family Member 1" },
  { id: "family2", name: "Family Member 2" },
] as const;

const MUSIC_PROGRAMS = [
  { id: "radio-classical", label: "Classical Morning Radio", detail: "Ad-free live station", modKind: "RadioAndMusicModule" as const },
  { id: "playlist-jazz", label: "Golden Jazz Playlist", detail: "Ad-free curated tracks", modKind: "RadioAndMusicModule" as const },
  { id: "audiobook-stories", label: "Classic Short Stories", detail: "Audiobook with voice bookmarking", modKind: "AudiobooksAndPodcastsModule" as const },
  { id: "gentle-stretch", label: "Gentle Seated Stretch", detail: "10-minute guided movement", modKind: "RadioAndMusicModule" as const },
] as const;

const MORNING_MOODS = ["Feeling Well", "A Little Tired", "Need Check-In"] as const;
const CAPTION_MODES = [["AsrAuto", "Auto"], ["CaregiverRtt", "Typed"], ["CaptionsOff", "Off"]] as const;

const SURFACE_META: Record<CareServiceSurface, { readonly title: string; readonly icon: ReactNode }> = {
  CallFamily: { title: "Call Family", icon: <Phone size={26} aria-hidden /> },
  Medications: { title: "Medications", icon: <Pill size={26} aria-hidden /> },
  RidesAndGroceries: { title: "Rides & Groceries", icon: <Car size={26} aria-hidden /> },
  EmergencyHelp: { title: "Emergency Help", icon: <ShieldAlert size={26} aria-hidden /> },
  Music: { title: "Music", icon: <Music size={26} aria-hidden /> },
  HomeAndConcierge: { title: "Home & Concierge", icon: <Wrench size={26} aria-hidden /> },
};

const formatDollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const selectCall = (snapshot: CarePlatformSnapshot) => snapshot.call;
const selectMedicationCare = ({ medications, wellness, lastDrugLabel, morningMood }: CarePlatformSnapshot) => ({ medications, wellness, lastDrugLabel, morningMood });
const selectRideCare = ({ ride, grocery }: CarePlatformSnapshot) => ({ ride, grocery });
const selectEmergencyCare = ({ emergency, sosCountdownSec }: CarePlatformSnapshot) => ({ emergency, sosCountdownSec });
const selectMusicCare = ({ wellness, activeMusicStation }: CarePlatformSnapshot) => ({ wellness, activeMusicStation });
const selectHomeService = (snapshot: CarePlatformSnapshot) => snapshot.homeService;
const selectOverlay = ({ lastNotice }: CarePlatformSnapshot) => ({ lastNotice });

function CallFamilyView({ run }: { run: RunCareAction }) {
  const call = useCarePlatformSelector(selectCall);
  const activeCall = call.phase === "CallConnected" || call.phase === "Ringing" || call.phase === "DropInCountdown";
  return (
    <div className="flex flex-col gap-5">
      <Panel variant="white" className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="text-lead font-bold text-foreground">
          {call.phase === "CallConnected" ? `Connected (${call.media === "VideoCall" ? "Video" : "Voice"})`
            : call.phase === "DropInCountdown" ? `Drop-In starting in ${call.countdownSec}s`
            : call.phase === "Ringing" ? "Incoming call"
            : "Who would you like to call?"}
        </div>
        {activeCall && (
          <Button variant="destructive" size="compact" onClick={() => void run((care) => care.endFamilyCall())}>
            <PhoneOff size={20} aria-hidden />End Call
          </Button>
        )}
      </Panel>

      {call.phase === "CallConnected" && (
        <Panel variant="white" className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="text-body font-bold text-foreground">Captions</div>
          <div className="flex flex-wrap gap-2">
            {CAPTION_MODES.map(([mode, label]) => (
              <Button key={mode} variant={call.captionMode === mode ? "prominent" : "capsule"} size="compact"
                onClick={() => void run((care) => care.setFamilyCaptionMode(mode))}>
                {label}
              </Button>
            ))}
          </div>
        </Panel>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {CIRCLE_CONTACTS.map((member) => {
          const inCall = call.activeParticipants.includes(member.id);
          return (
            <Panel key={member.id} variant="white" className="flex flex-col gap-3 p-5">
              <span className="text-body font-bold text-foreground">{member.name}</span>
              <div className="flex flex-wrap gap-2">
                {!activeCall ? (
                  <>
                    <Button variant="prominent" size="compact" onClick={() => void run((care) => care.ringFamilyMember(member.id, "VideoCall"))}>
                      <Video size={20} aria-hidden />Video
                    </Button>
                    <Button variant="capsule" size="compact" onClick={() => void run((care) => care.ringFamilyMember(member.id, "VoiceOnly"))}>
                      <PhoneCall size={20} aria-hidden />Voice
                    </Button>
                  </>
                ) : !inCall && call.phase === "CallConnected" ? (
                  <Button variant="capsule" size="compact" onClick={() => void run((care) => care.joinFamilyGroup(member.id))}>
                    Add to Group
                  </Button>
                ) : (
                  <SignalBadge tone="ok" size="sm">In Call</SignalBadge>
                )}
              </div>
            </Panel>
          );
        })}
      </div>

      <details className="rounded-window bg-card p-5">
        <summary className="min-h-11 cursor-pointer text-body font-bold text-foreground">Drop-In Permissions</summary>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          {CIRCLE_CONTACTS.map((member) => {
            const consented = call.dropInConsentedIds.includes(member.id);
            return (
              <div key={member.id} className="flex flex-col gap-2">
                <span className="text-control text-muted-foreground">{member.name}</span>
                <Button variant={consented ? "capsule" : "outline"} size="compact" aria-label={`${consented ? "Turn off" : "Allow"} Drop-In for ${member.name}`}
                  onClick={() => void run((care) => care.setDropInConsent(member.id, !consented))}>
                  {consented ? "Turn Off Drop-In" : "Allow Drop-In"}
                </Button>
              </div>
            );
          })}
        </div>
      </details>
    </div>
  );
}

const doseWords = { DoseTaken: "Taken", DoseSnoozed: "Snoozed", DoseReminded: "Due now" } as const;

function MedicationsView({ run }: { run: RunCareAction }) {
  const { medications, wellness, lastDrugLabel, morningMood } = useCarePlatformSelector(selectMedicationCare, shallowEqual);
  const verified = medications.scheduleStatus === "ScheduleVerified";
  const taken = medications.doseStatus === "DoseTaken";
  const showRefill = !verified || medications.daysSupplyRemaining <= 7 || medications.refillStatus === "RefillRequested";
  const canRefill = verified && medications.refillStatus === "RefillIdle" && medications.daysSupplyRemaining <= 7;
  const checkInAnswered = wellness.checkInStatus === "CheckInCompleted" && morningMood !== null;
  const canOfferCheckIn =
    !wellness.quietHoursActive &&
    !wellness.proactiveOptOut &&
    wellness.checkInStatus !== "CheckInPrompted" &&
    wellness.checkInStatus !== "CheckInSnoozed" &&
    wellness.checkInsToday < wellness.dailyCheckInCap;
  const canCompleteMorningCheckIn =
    wellness.checkInStatus === "CheckInPrompted" ||
    ((wellness.checkInStatus === "CheckInIdle" || wellness.checkInStatus === "CheckInCompleted") && canOfferCheckIn);
  const canSnoozeMorningCheckIn =
    wellness.checkInStatus === "CheckInPrompted" ||
    (wellness.checkInStatus === "CheckInIdle" && canOfferCheckIn);

  return (
    <div className="flex flex-col gap-5">
      <Panel variant="white" className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-lead font-bold text-foreground">Today’s medication</div>
            {verified && <div className="text-control text-muted-foreground">{`${medications.daysSupplyRemaining} days left · ${medications.refillsRemaining} refills`}</div>}
          </div>
          <SignalBadge tone={taken ? "ok" : "lavender"}>{doseWords[medications.doseStatus as keyof typeof doseWords] ?? "Not taken yet"}</SignalBadge>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="prominent" size="pill" disabled={taken} onClick={() => void run((care) => care.takeMedicationNow())}>
            <Check size={22} aria-hidden />Mark Taken
          </Button>
          {!taken && (
            <Button variant="capsule" size="compact" disabled={medications.snoozeCount >= 2} onClick={() => void run((care) => care.snoozeMedication())}>
              Snooze
            </Button>
          )}
          {showRefill && (
            <Button variant="capsule" size="compact" disabled={!canRefill} onClick={() => void run((care) => care.requestMedicationRefill())}>
              {medications.refillStatus === "RefillRequested" ? "Refill Requested" : "Request Refill"}
            </Button>
          )}
          <Button variant="outline" size="compact" onClick={() => void run((care) => care.lookupMedicationLabel())}>
            Read Pharmacy Label
          </Button>
        </div>
        {lastDrugLabel && (
          <ListRow title={lastDrugLabel.genericName} subtitle={`${lastDrugLabel.labelSummary} ${lastDrugLabel.storageGuidance}`} />
        )}
        <div className="text-control text-muted-foreground">For dose or medical questions, call your doctor or pharmacist.</div>
      </Panel>

      <Panel variant="white" className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-lead font-bold text-foreground">Morning Check-In</div>
          {(morningMood || wellness.checkInStatus === "CheckInSnoozed") && (
            <SignalBadge tone={wellness.checkInStatus === "CheckInCompleted" ? "ok" : "info"}>{morningMood ?? "Snoozed"}</SignalBadge>
          )}
        </div>
        {!checkInAnswered && (
          <div className="flex flex-wrap gap-3">
            {MORNING_MOODS.map((mood) => (
              <Button key={mood} variant={morningMood === mood ? "prominent" : "capsule"} size="compact"
                disabled={!canCompleteMorningCheckIn}
                onClick={() => void run((care) => care.completeMorningCheckIn(mood))}>
                <Sparkles size={20} aria-hidden />{mood}
              </Button>
            ))}
            <Button variant="outline" size="compact" disabled={!canSnoozeMorningCheckIn} onClick={() => void run((care) => care.snoozeMorningCheckIn())}>
              Snooze Check-In
            </Button>
          </div>
        )}
      </Panel>
    </div>
  );
}

function RidesGroceriesView({ run }: { run: RunCareAction }) {
  const { ride, grocery } = useCarePlatformSelector(selectRideCare, shallowEqual);
  const hasRide = ride.provider !== "NoProvider";
  const rideOnTheWay = ride.outboundPhase === "OutboundDispatched" || ride.outboundPhase === "DriverAssigned";
  const canHeadHome = rideOnTheWay || (ride.outboundPhase === "OutboundCompleted" && ride.returnPhase === "ReturnFlexibleStaged");
  const needsCoSign = grocery.caregiverRequired && !grocery.caregiverCoSigned;
  const ordered = grocery.phase === "SubmittedToMerchant" || grocery.phase === "OrderConfirmed";

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Panel variant="white" className="flex flex-col gap-4 p-5">
        <div className="text-lead font-bold text-foreground">Ride to your appointment</div>
        <div className="text-control text-muted-foreground">
          {!hasRide ? "Wheelchair accessible, with time to board"
            : ride.returnPhase === "ReturnDispatched" ? "Your ride home is on the way"
            : ride.outboundPhase === "OutboundCompleted" ? "You’ve arrived"
            : rideOnTheWay ? (ride.travelEtaMin > 0 ? `Your driver is about ${ride.travelEtaMin} min away` : "Your driver is on the way")
            : "Ride booked"}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!hasRide && (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.bookAccessibleRide())}>
              <Car size={20} aria-hidden />Book Accessible Ride
            </Button>
          )}
          {canHeadHome && (
            <Button variant="prominent" size="pill" onClick={() => void run((care) => care.headHomeFromAppointment())}>
              I’m Ready to Go Home
            </Button>
          )}
          {rideOnTheWay && ride.provider !== "HumanWav" && (
            <Button variant="outline" size="compact" onClick={() => void run((care) => care.failoverRideProvider())}>
              Try Another Driver
            </Button>
          )}
        </div>
      </Panel>

      <Panel variant="white" className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-lead font-bold text-foreground">Groceries</div>
          {grocery.itemCount > 0 && <SignalBadge tone={ordered ? "ok" : "info"}>{`${grocery.itemCount} items`}</SignalBadge>}
        </div>
        <div className="text-control text-muted-foreground">{`Up to ${formatDollars(grocery.spendCapCents)} without caregiver approval`}</div>
        <div className="flex flex-wrap gap-3">
          {grocery.phase === "ListBuilding" ? (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.reviewGroceryCart(6400))}>
              <ShoppingBasket size={20} aria-hidden />Review Cart ($64.00)
            </Button>
          ) : grocery.phase === "AwaitingCoSign" ? (
            <SignalBadge tone="warn">Waiting for caregiver approval</SignalBadge>
          ) : ordered ? (
            <SignalBadge tone="ok">Order placed</SignalBadge>
          ) : grocery.phase === "CartBuilt" && needsCoSign ? (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.requestSharedGroceryCoSign())}>
              <ShoppingBasket size={20} aria-hidden />Ask Caregiver to Approve
            </Button>
          ) : grocery.phase === "OrderCancelled" ? (
            <SignalBadge tone="neutral">Order cancelled</SignalBadge>
          ) : (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.placeGroceryOrder())}>
              <ShoppingBasket size={20} aria-hidden />Place Order
            </Button>
          )}
        </div>
      </Panel>
    </div>
  );
}

function EmergencyHelpView({ run }: { run: RunCareAction }) {
  const { emergency, sosCountdownSec } = useCarePlatformSelector(selectEmergencyCare, shallowEqual);
  const [keypadNote, setKeypadNote] = useState(false);
  const active = emergency.phase === "EmergencyActive";

  return (
    <div className="flex flex-col gap-5">
      <Panel variant="white" className="flex flex-col gap-4 bg-destructive-soft/60 p-5">
        <div className="flex flex-col gap-1">
          <div className="text-lead font-bold text-destructive">
            {active ? "Help is on the way" : sosCountdownSec !== null ? `Sending SOS in ${sosCountdownSec}s` : "Do you need help?"}
          </div>
          <div className="text-control text-foreground">
            {keypadNote
              ? "Dial 911 on the phone keypad."
              : "For life-threatening emergencies, call 911 directly."}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!active && sosCountdownSec === null && (
            <Button variant="destructive" size="pill" onClick={() => void run((care) => care.startSosCountdown())}>
              <ShieldAlert size={22} aria-hidden />Call for Help (10s)
            </Button>
          )}
          {sosCountdownSec !== null && (
            <>
              <StopSafeZonePill kind="emergency-cancel" countdown={`${sosCountdownSec}s`}
                onClick={() => void run((care) => care.cancelSosCountdown())} />
              <Button variant="destructive" size="compact" onClick={() => void run((care) => care.triggerEmergencySos())}>
                Send Now
              </Button>
            </>
          )}
          {!emergency.direct911Dialed && (
            <Button variant="warn" size="pill" onClick={() => {
              void (async () => {
                await run((care) => care.dialDirect911());
                const status = await dialEmergency911();
                if (status === "unavailable") setKeypadNote(true);
              })();
            }}>
              Call 911 Now
            </Button>
          )}
          {active && (
            <>
              <Button variant="prominent" size="compact" disabled={emergency.breakGlassActive}
                onClick={() => void run((care) => care.invokeMedicalBreakGlass())}>
                <ShieldCheck size={20} aria-hidden />
                {emergency.breakGlassActive ? `Medical Info Shared (${emergency.breakGlassRemainingMin} min)` : "Share Medical Info (15 min)"}
              </Button>
              <Button variant="capsule" size="compact" onClick={() => void run((care) => care.resolveEmergency())}>
                End Emergency
              </Button>
            </>
          )}
        </div>
        <div className="text-control text-muted-foreground">Medical info only — passwords and billing stay locked.</div>
      </Panel>
    </div>
  );
}

function MusicView({ run }: { run: RunCareAction }) {
  const { wellness, activeMusicStation } = useCarePlatformSelector(selectMusicCare, shallowEqual);

  return (
    <div className="flex flex-col gap-5">
      <Panel variant="white" className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="text-lead font-bold text-foreground">{activeMusicStation}</div>
        <div className="flex items-center gap-3">
          <SignalBadge tone={wellness.activeModuleOpen ? "ok" : "neutral"}>
            {wellness.activeModuleOpen ? "Playing" : "Paused"}
          </SignalBadge>
          {wellness.activeModuleOpen && (
            <Button variant="capsule" size="compact" onClick={() => void run((care) => care.stopMusicProgram())}>
              Stop Playing
            </Button>
          )}
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {MUSIC_PROGRAMS.map((item) => {
          const moduleEnabled = isModuleEnabled(wellness, item.modKind);
          const selected = wellness.activeModuleOpen && activeMusicStation === item.label;
          return (
            <Panel key={item.id} variant="white" className="flex items-center justify-between gap-3 p-5">
              <div className="flex items-center gap-3">
                {item.modKind === "AudiobooksAndPodcastsModule" ? <Headphones size={24} aria-hidden className="text-primary" /> : <Radio size={24} aria-hidden className="text-primary" />}
                <div>
                  <div className="text-body font-bold text-foreground">{item.label}</div>
                  <div className="text-detail text-muted-foreground">{item.detail}</div>
                </div>
              </div>
              <Button variant={selected ? "prominent" : "capsule"} size="compact"
                disabled={!moduleEnabled}
                onClick={() => void run((care) => selected ? care.stopMusicProgram() : care.openMusicProgram(item.label, item.modKind))}>
                {!moduleEnabled ? "Turned off" : selected ? "Stop" : "Play"}
              </Button>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

const quoteRequestPhases: readonly string[] = ["ServiceIdle", "CheckingTrustedPros", "SearchingGooglePlaces", "CollectingQuotes"];

function HomeConciergeView({ run }: { run: RunCareAction }) {
  const homeService = useCarePlatformSelector(selectHomeService);
  const canTriggerHazard =
    homeService.phase !== "SafetyOverrideActive" &&
    homeService.phase !== "ServiceCompleted" &&
    homeService.phase !== "ServiceCancelled";

  return (
    <div className="flex flex-col gap-5">
      <Panel variant="white" className="flex flex-col gap-4 p-5">
        <div>
          <div className="text-lead font-bold text-foreground">Help at home</div>
          <div className="text-control text-muted-foreground">
            {homeService.addressReleased
              ? "Address shared after caregiver approval."
              : "Address stays hidden until approved."}
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          {quoteRequestPhases.includes(homeService.phase) && (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.requestHomeHelpQuote())}>
              <Wrench size={20} aria-hidden />Request Home Help Quote
            </Button>
          )}
          {homeService.phase === "QuotePendingApproval" && (
            <SignalBadge tone="warn">
              {`Quote ready (${formatDollars(homeService.quotedCents)}) — Waiting for caregiver approval`}
            </SignalBadge>
          )}
          {homeService.phase === "QuoteApproved" && (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.dispatchApprovedHomePro())}>
              Send the Pro to My Home
            </Button>
          )}
        </div>
      </Panel>

      <Panel variant="white" className="flex flex-col gap-3 bg-destructive-soft/50 p-5">
        <div className="text-body font-bold text-destructive">Home Emergency?</div>
        <div className="flex flex-wrap gap-3">
          {(["GasLeak", "ActiveFlood", "ElectricalFire"] as const).map((hazard) => (
            <Button key={hazard} variant="destructive" size="compact"
              disabled={!canTriggerHazard}
              onClick={() => void run((care) => care.triggerHomeHazardOverride(hazard))}>
              <Flame size={20} aria-hidden />
              {hazard === "GasLeak" ? "Gas Leak" : hazard === "ActiveFlood" ? "Water Flood" : "Electrical Fire"}
            </Button>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function renderSurfaceBody(surface: CareServiceSurface, run: RunCareAction) {
  switch (surface) {
    case "CallFamily": return <CallFamilyView run={run} />;
    case "Medications": return <MedicationsView run={run} />;
    case "RidesAndGroceries": return <RidesGroceriesView run={run} />;
    case "EmergencyHelp": return <EmergencyHelpView run={run} />;
    case "Music": return <MusicView run={run} />;
    case "HomeAndConcierge": return <HomeConciergeView run={run} />;
    default: {
      const _exhaustive: never = surface;
      return _exhaustive;
    }
  }
}

export function CareSurfaceOverlay({ surface, covered }: { surface: CareServiceSurface; covered: boolean }) {
  const { lastNotice } = useCarePlatformSelector(selectOverlay, shallowEqual);
  const { run } = useCarePlatformActions();
  const meta = SURFACE_META[surface];

  return (
    <AppWindow
      inert={covered || undefined}
      aria-hidden={covered || undefined}
      title={meta.title}
      icon={meta.icon}
      closeLabel={`Close ${meta.title}`}
      onClose={() => void run((care: CarePlatform["Service"]) => care.closeServiceSurface())}
    >
      <div className="flex flex-col gap-4">
        {lastNotice && <ListRow role="status" title={lastNotice} />}
        {renderSurfaceBody(surface, run)}
      </div>
    </AppWindow>
  );
}
