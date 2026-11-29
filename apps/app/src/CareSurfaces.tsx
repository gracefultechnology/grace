// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: Place trusted-circle 1:1 and group calls without a dedicated agent phone number"; spec/shared/emergencyResponse.md, "Story: Trigger unstoppable SOS with direct 911 fallback and BAA-gated dispatch"; spec/shared/emergencyResponse.md, "Story: Issue 15-minute Emergency Medical Break-Glass strictly barred from vault and billing"; spec/shared/remoteSession.md, "Story: Guarantee unstoppable sub-150ms local senior kill switches"; spec/concierge/medicationsAndRefills.md, "Story: Track verified medication schedules, adherence and non-SaMD drug lookups"; spec/concierge/ridePlanning.md, "Story: Plan an appointment-linked ride with mobility buffers and zero driver PHI"; spec/concierge/groceryAndErrands.md, "Story: Build a shared grocery list and reviewable cart with clinical note isolation"; spec/concierge/homeServices.md, "Story: Vet home-service quotes without exposing address or personal phone"; spec/platform/wellnessAndEnrichment.md, "Story: Toggle enrichment modules and enforce ManagedMemorySupport Layout Stability Lock"
import { isModuleEnabled } from "@repo/platform";
import { AppWindow, Button, type HomeServiceCardProps, ListRow, Panel, SignalBadge, StopSafeZonePill } from "@repo/ui";
import { Car, Check, Flame, Headphones, Music, Phone, PhoneCall, PhoneOff, Pill, Radio, ShieldAlert, ShieldCheck, ShoppingBasket, Sparkles, Video, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import type { CarePlatform, CarePlatformSnapshot, CareServiceSurface } from "./carePlatform.vibe";
import { useCarePlatformActions, useCarePlatformSnapshot } from "./useApp.ts";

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

const SURFACE_META: Record<CareServiceSurface, { readonly title: string; readonly icon: ReactNode }> = {
  CallFamily: { title: "Call Family", icon: <Phone size={26} aria-hidden /> },
  Medications: { title: "Medications", icon: <Pill size={26} aria-hidden /> },
  RidesAndGroceries: { title: "Rides & Groceries", icon: <Car size={26} aria-hidden /> },
  EmergencyHelp: { title: "Emergency Help", icon: <ShieldAlert size={26} aria-hidden /> },
  Music: { title: "Music", icon: <Music size={26} aria-hidden /> },
  HomeAndConcierge: { title: "Home & Concierge", icon: <Wrench size={26} aria-hidden /> },
};

const formatDollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export function buildHomeServiceCards(
  snapshot: CarePlatformSnapshot,
  openSurface: (surface: CareServiceSurface) => void,
): readonly HomeServiceCardProps[] {
  const { call, medications, ride, grocery, emergency, wellness, homeService, sosCountdownSec, activeMusicStation } = snapshot;
  const callStatus = call.phase === "CallConnected" ? "On a call" : call.phase === "Ringing" ? "Incoming call" : call.phase === "DropInCountdown" ? "Drop-In starting" : "Trusted circle only";
  const medStatus = medications.doseStatus === "DoseTaken" ? "Today’s dose taken" : medications.doseStatus === "DoseSnoozed" ? "Reminder snoozed" : medications.doseStatus === "DoseReminded" ? "Dose reminder ready" : "Daily reminders & check-in";
  const rideStatus = ride.returnPhase === "ReturnFlexibleStaged" ? "Return ride ready" : ride.outboundPhase !== "OutboundPlanned" ? `Ride via ${ride.provider}` : grocery.itemCount > 0 ? `${grocery.itemCount} grocery items` : "Rides & shared list";
  const emergencyStatus = emergency.phase === "EmergencyActive" ? "SOS active" : sosCountdownSec !== null ? `Sending in ${sosCountdownSec}s` : "10s SOS & Direct 911";
  const homeStatus = homeService.phase === "SafetyOverrideActive" ? "Hazard SOS active" : homeService.phase === "QuotePendingApproval" ? "Quote awaiting approval" : "Vetted local pros";

  return [
    {
      title: "Call Family",
      status: callStatus,
      badge: call.phase === "CallConnected" ? "Live" : "Trusted",
      badgeTone: call.phase === "CallConnected" ? "signal" : "lavender",
      rows: [{ id: "call-circle", label: "Video & Voice", detail: "Live captions · Consented Drop-In" }],
      actionLabel: call.phase === "CallConnected" ? "Open Call" : "Call",
      onClick: () => openSurface("CallFamily"),
    },
    {
      title: "Medications",
      status: medStatus,
      badge: medications.refillStatus === "RefillRequested" ? "Refill sent" : "Non-SaMD",
      badgeTone: medications.doseStatus === "DoseTaken" ? "ok" : "lavender",
      rows: [{ id: "med-summary", label: "Daily Schedule", detail: "Take, snooze, T-7 refills & check-in" }],
      actionLabel: "Open",
      onClick: () => openSurface("Medications"),
    },
    {
      title: "Rides & Groceries",
      status: rideStatus,
      badge: ride.returnPhase === "ReturnFlexibleStaged" ? "Ready home" : "Concierge",
      badgeTone: ride.returnPhase === "ReturnFlexibleStaged" ? "signal" : "info",
      rows: [{ id: "rides-summary", label: "WAV Rides & Groceries", detail: "Provider failover · Shared list" }],
      actionLabel: "Open",
      onClick: () => openSurface("RidesAndGroceries"),
    },
    {
      title: "Emergency Help",
      status: emergencyStatus,
      badge: emergency.phase === "EmergencyActive" ? "Active" : "SOS",
      badgeTone: "destructive",
      tone: "emergency",
      rows: [{ id: "sos-summary", label: "Direct 911 & Break-Glass", detail: "Vault & billing hard-denied" }],
      actionLabel: "Emergency",
      onClick: () => openSurface("EmergencyHelp"),
    },
    {
      title: "Music",
      status: wellness.activeModuleOpen ? "Now playing" : "Ad-free listening",
      badge: wellness.activeModuleOpen ? "Playing" : "Ad-free",
      badgeTone: wellness.activeModuleOpen ? "ok" : "lavender",
      rows: [{ id: "music-summary", label: activeMusicStation, detail: "Radio, playlists, audiobooks & stretch" }],
      actionLabel: "Listen",
      onClick: () => openSurface("Music"),
    },
    {
      title: "Home & Concierge",
      status: homeStatus,
      badge: homeService.phase === "SafetyOverrideActive" ? "Hazard" : "Private",
      badgeTone: homeService.phase === "SafetyOverrideActive" ? "destructive" : "info",
      rows: [{ id: "home-summary", label: "Vetted Quotes", detail: "Address withheld until approval" }],
      actionLabel: "Open",
      onClick: () => openSurface("HomeAndConcierge"),
    },
  ];
}

function CallFamilyView({ snapshot, run }: { snapshot: CarePlatformSnapshot; run: RunCareAction }) {
  const { call } = snapshot;
  const activeCall = call.phase === "CallConnected" || call.phase === "Ringing" || call.phase === "DropInCountdown";
  return (
    <div className="flex flex-col gap-5">
      <Panel variant="white" className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex flex-col gap-1">
          <div className="text-lead font-bold text-foreground">
            {call.phase === "CallConnected" ? `Connected (${call.media === "VideoCall" ? "Video" : "Voice"})`
              : call.phase === "DropInCountdown" ? `Drop-In starting in ${call.countdownSec}s`
              : call.phase === "Ringing" ? "Incoming Trusted Call"
              : "Trusted Family Circle"}
          </div>
          <div className="text-control text-muted-foreground">
            {call.dedicatedAgentPhoneNumberAssigned ? "External number" : "No public phone number · Trusted circle only"}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SignalBadge tone={call.phase === "CallConnected" ? "signal" : "lavender"} dot={call.phase === "CallConnected"}>
            {call.phase === "CallConnected" ? `${call.activeParticipants.length} on call` : "Ready"}
          </SignalBadge>
          {activeCall && (
            <Button variant="destructive" size="compact" onClick={() => void run((care) => care.endFamilyCall())}>
              <PhoneOff size={20} aria-hidden />End Call
            </Button>
          )}
        </div>
      </Panel>

      {call.phase === "CallConnected" && (
        <Panel variant="white" className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="text-body font-bold text-foreground">Live Captions</div>
          <div className="flex flex-wrap gap-2">
            {(["AsrAuto", "CaregiverRtt", "CaptionsOff"] as const).map((mode) => (
              <Button key={mode} variant={call.captionMode === mode ? "prominent" : "capsule"} size="compact"
                onClick={() => void run((care) => care.setFamilyCaptionMode(mode))}>
                {mode === "AsrAuto" ? "ASR Captions" : mode === "CaregiverRtt" ? "Caregiver RTT" : "Captions Off"}
              </Button>
            ))}
          </div>
        </Panel>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {CIRCLE_CONTACTS.map((member) => {
          const consented = call.dropInConsentedIds.includes(member.id);
          const inCall = call.activeParticipants.includes(member.id);
          return (
            <Panel key={member.id} variant="white" className="flex flex-col gap-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-body font-bold text-foreground">{member.name}</span>
                {consented && <SignalBadge tone="info" size="sm">Drop-In On</SignalBadge>}
              </div>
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
              <Button variant="outline" size="compact" onClick={() => void run((care) => care.toggleDropInConsent(member.id))}>
                {consented ? "Revoke Drop-In" : "Allow Drop-In"}
              </Button>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

function MedicationsView({ snapshot, run }: { snapshot: CarePlatformSnapshot; run: RunCareAction }) {
  const { medications, wellness, lastDrugLabel, morningMood } = snapshot;
  const verified = medications.scheduleStatus === "ScheduleVerified";
  const canTakeOrSnooze = medications.doseStatus === "DoseReminded" || medications.doseStatus === "DoseSnoozed";
  const canRefill = verified && medications.refillStatus === "RefillIdle" && medications.daysSupplyRemaining <= 7;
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
            <div className="text-lead font-bold text-foreground">Daily Medication Schedule</div>
            <div className="text-control text-muted-foreground">
              {verified ? `RxCUI ${medications.rxCui} · ${medications.daysSupplyRemaining} days left · ${medications.refillsRemaining} refills` : "Verify your pharmacy schedule to start reminders"}
            </div>
          </div>
          <SignalBadge tone={medications.doseStatus === "DoseTaken" ? "ok" : "lavender"}>
            {medications.doseStatus === "DoseTaken" ? "Taken" : medications.doseStatus === "DoseSnoozed" ? "Snoozed" : medications.doseStatus === "DoseReminded" ? "Due Now" : "Pending"}
          </SignalBadge>
        </div>
        <div className="flex flex-wrap gap-3">
          {!verified ? (
            <Button variant="prominent" size="pill" onClick={() => void run((care) => care.verifyDefaultMedicationSchedule())}>
              <Check size={22} aria-hidden />Verify Schedule
            </Button>
          ) : (
            <>
              {(medications.doseStatus === "DosePending" || medications.doseStatus === "DoseSnoozed") && (
                <Button variant="prominent" size="compact" onClick={() => void run((care) => care.sendMedicationReminder())}>
                  Show Reminder
                </Button>
              )}
              <Button variant="prominent" size="compact" disabled={!canTakeOrSnooze} onClick={() => void run((care) => care.recordMedicationTaken())}>
                <Check size={20} aria-hidden />Mark Taken
              </Button>
              <Button variant="capsule" size="compact" disabled={medications.doseStatus !== "DoseReminded" || medications.snoozeCount >= 2} onClick={() => void run((care) => care.snoozeMedication())}>
                Snooze
              </Button>
              <Button variant="capsule" size="compact" disabled={!canRefill} onClick={() => void run((care) => care.requestMedicationRefill())}>
                {medications.refillStatus === "RefillRequested" ? "Refill Requested" : "Request T-7 Refill"}
              </Button>
              <Button variant="outline" size="compact" onClick={() => void run((care) => care.lookupMedicationLabel())}>
                Read Verbatim Label
              </Button>
            </>
          )}
        </div>
        {lastDrugLabel && (
          <ListRow title={lastDrugLabel.genericName} subtitle={`${lastDrugLabel.labelSummary} ${lastDrugLabel.storageGuidance}`} />
        )}
      </Panel>

      <Panel variant="white" className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-lead font-bold text-foreground">Morning Check-In</div>
            <div className="text-control text-muted-foreground">Non-SaMD wellness prompt · No dosing or clinical diagnosis</div>
          </div>
          <SignalBadge tone={wellness.checkInStatus === "CheckInCompleted" ? "ok" : "info"}>
            {morningMood ?? (wellness.checkInStatus === "CheckInSnoozed" ? "Snoozed" : "Open")}
          </SignalBadge>
        </div>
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
      </Panel>
    </div>
  );
}

function RidesGroceriesView({ snapshot, run }: { snapshot: CarePlatformSnapshot; run: RunCareAction }) {
  const { ride, grocery } = snapshot;
  const hasRide = ride.provider !== "NoProvider";
  const canSubmitGrocery = grocery.phase === "CartBuilt" && (grocery.caregiverRequired ? grocery.caregiverCoSigned : grocery.seniorApproved || grocery.caregiverCoSigned);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Panel variant="white" className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-lead font-bold text-foreground">Appointment WAV Ride</div>
          <SignalBadge tone={ride.returnPhase === "ReturnDispatched" ? "ok" : hasRide ? "signal" : "neutral"}>
            {hasRide ? ride.provider : "Not planned"}
          </SignalBadge>
        </div>
        <div className="text-control text-muted-foreground">
          {hasRide
            ? `Outbound: ${ride.outboundPhase} · Return: ${ride.returnPhase} · Zero driver PHI`
            : "Schedules pickup with 15-minute wheelchair boarding buffer"}
        </div>
        <div className="flex flex-wrap gap-3">
          {!hasRide && (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.planAppointmentWavRide())}>
              <Car size={20} aria-hidden />Plan WAV Ride
            </Button>
          )}
          {hasRide && ride.outboundPhase === "OutboundPlanned" && (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.dispatchAppointmentRide())}>
              Dispatch Ride
            </Button>
          )}
          {(ride.outboundPhase === "OutboundDispatched" || ride.outboundPhase === "DriverAssigned") && (
            <>
              {ride.provider !== "HumanWav" && (
                <Button variant="capsule" size="compact" onClick={() => void run((care) => care.failoverRideProvider())}>
                  Failover Provider
                </Button>
              )}
              <Button variant="prominent" size="compact" onClick={() => void run((care) => care.completeOutboundRide())}>
                Mark Arrived
              </Button>
            </>
          )}
          {ride.outboundPhase === "OutboundCompleted" && ride.returnPhase === "ReturnFlexibleStaged" && (
            <Button variant="prominent" size="pill" onClick={() => void run((care) => care.triggerReadyToGoHome())}>
              I’m Ready to Go Home
            </Button>
          )}
        </div>
      </Panel>

      <Panel variant="white" className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-lead font-bold text-foreground">Shared Grocery List</div>
          <SignalBadge tone={grocery.phase === "SubmittedToMerchant" ? "ok" : "info"}>
            {grocery.itemCount} items
          </SignalBadge>
        </div>
        <div className="text-control text-muted-foreground">
          {`Spend cap ${formatDollars(grocery.spendCapCents)} · Phase: ${grocery.phase} · Clinical notes isolated`}
        </div>
        <div className="flex flex-wrap gap-3">
          {grocery.phase === "ListBuilding" && (
            <>
              <Button variant="capsule" size="compact" onClick={() => void run((care) => care.addSharedGroceryItems(3, false))}>
                <ShoppingBasket size={20} aria-hidden />Add Groceries
              </Button>
              <Button variant="prominent" size="compact" disabled={grocery.itemCount === 0}
                onClick={() => void run((care) => care.buildSharedGroceryCart(6400))}>
                Build Cart ($64.00)
              </Button>
            </>
          )}
          {(grocery.phase === "CartBuilt" || grocery.phase === "AwaitingCoSign") && (
            <>
              {grocery.caregiverRequired && !grocery.caregiverCoSigned ? (
                grocery.phase === "CartBuilt" ? (
                  <Button variant="capsule" size="compact" onClick={() => void run((care) => care.requestSharedGroceryCoSign())}>
                    Request Caregiver Co-Sign
                  </Button>
                ) : (
                  <SignalBadge tone="warn">Waiting for Caregiver Co-Sign</SignalBadge>
                )
              ) : (
                <Button variant="capsule" size="compact" disabled={grocery.seniorApproved || grocery.caregiverCoSigned}
                  onClick={() => void run((care) => care.approveSharedGroceryCart())}>
                  {grocery.seniorApproved || grocery.caregiverCoSigned ? "Approved" : "Approve Cart"}
                </Button>
              )}
              <Button variant="prominent" size="compact" disabled={!canSubmitGrocery}
                onClick={() => void run((care) => care.submitSharedGroceryCart())}>
                Submit Order
              </Button>
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}

function EmergencyHelpView({ snapshot, run }: { snapshot: CarePlatformSnapshot; run: RunCareAction }) {
  const { emergency, breakGlass, sosCountdownSec } = snapshot;
  const active = emergency.phase === "EmergencyActive";

  return (
    <div className="flex flex-col gap-5">
      <Panel variant="white" className="flex flex-col gap-4 bg-destructive-soft/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-lead font-bold text-destructive">
              {active ? "Emergency SOS Active" : sosCountdownSec !== null ? `Sending SOS in ${sosCountdownSec}s` : "Emergency Help & Direct 911"}
            </div>
            <div className="text-control text-foreground">
              {active ? `Caregiver Critical Alert sent · Direct 911: ${emergency.direct911Dialed ? "Dialed" : "Available"}`
                : "10-second cancelable SOS countdown with direct 911 fallback"}
            </div>
          </div>
          <SignalBadge tone="destructive">{active ? "Active" : sosCountdownSec !== null ? `${sosCountdownSec}s` : "Standby"}</SignalBadge>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!active && sosCountdownSec === null && (
            <Button variant="destructive" size="pill" onClick={() => void run((care) => care.startSosCountdown())}>
              <ShieldAlert size={22} aria-hidden />Start 10s SOS Countdown
            </Button>
          )}
          {sosCountdownSec !== null && (
            <>
              <StopSafeZonePill kind="emergency-cancel" countdown={`${sosCountdownSec}s`}
                onClick={() => void run((care) => care.cancelSosCountdown())} />
              <Button variant="destructive" size="compact" onClick={() => void run((care) => care.triggerEmergencySos())}>
                Send SOS Now
              </Button>
            </>
          )}
          {!emergency.direct911Dialed && (
            <Button variant="warn" size="pill" onClick={() => void run((care) => care.dialDirect911())}>
              Direct 911 Fallback
            </Button>
          )}
          {active && (
            <Button variant="capsule" size="compact" onClick={() => void run((care) => care.resolveEmergency())}>
              End Emergency
            </Button>
          )}
        </div>
      </Panel>

      <Panel variant="white" className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-lead font-bold text-foreground">15-Minute Medical Break-Glass</div>
          <Button variant="prominent" size="compact" disabled={!active || emergency.breakGlassActive}
            onClick={() => void run((care) => care.invokeMedicalBreakGlass())}>
            <ShieldCheck size={20} aria-hidden />{emergency.breakGlassActive ? `Active (${emergency.breakGlassRemainingMin}m)` : "Activate 15m Break-Glass"}
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          <ListRow title="Emergency Medical Profile" subtitle={breakGlass.medicalProfile ? "Read-only 15m lease active" : "Inactive until Break-Glass"}
            trailing={<SignalBadge tone={breakGlass.medicalProfile ? "ok" : "neutral"} size="sm">{breakGlass.medicalProfile ? "Allowed" : "Standby"}</SignalBadge>} />
          <ListRow title="DNR / POLST & Insurance" subtitle={breakGlass.dnrPolst ? "Read-only 15m lease active" : "Inactive until Break-Glass"}
            trailing={<SignalBadge tone={breakGlass.dnrPolst ? "ok" : "neutral"} size="sm">{breakGlass.dnrPolst ? "Allowed" : "Standby"}</SignalBadge>} />
          <ListRow title="Password Vault" subtitle="Permanently excluded from Break-Glass"
            trailing={<SignalBadge tone="destructive" size="sm">{breakGlass.passwordVault ? "Allowed" : "HARD DENY"}</SignalBadge>} />
          <ListRow title="Billing & Financial" subtitle="Permanently excluded from Break-Glass"
            trailing={<SignalBadge tone="destructive" size="sm">{breakGlass.billPayFinancial ? "Allowed" : "HARD DENY"}</SignalBadge>} />
        </div>
      </Panel>
    </div>
  );
}

function MusicView({ snapshot, run }: { snapshot: CarePlatformSnapshot; run: RunCareAction }) {
  const { wellness, activeMusicStation } = snapshot;

  return (
    <div className="flex flex-col gap-5">
      <Panel variant="white" className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex flex-col gap-1">
          <div className="text-lead font-bold text-foreground">{activeMusicStation}</div>
          <div className="text-control text-muted-foreground">Ad-free radio, playlists, audiobooks & gentle stretch</div>
        </div>
        <div className="flex items-center gap-3">
          {wellness.layoutLocked && <SignalBadge tone="info">Layout Locked</SignalBadge>}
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
                onClick={() => void run((care) => care.openMusicProgram(item.label, item.modKind))}>
                {!moduleEnabled ? "Disabled" : selected ? "Playing" : "Play"}
              </Button>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

function HomeConciergeView({ snapshot, run }: { snapshot: CarePlatformSnapshot; run: RunCareAction }) {
  const { homeService } = snapshot;
  const canTriggerHazard =
    homeService.phase !== "SafetyOverrideActive" &&
    homeService.phase !== "ServiceCompleted" &&
    homeService.phase !== "ServiceCancelled";

  return (
    <div className="flex flex-col gap-5">
      <Panel variant="white" className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-lead font-bold text-foreground">Vetted Home Service Quotes</div>
            <div className="text-control text-muted-foreground">
              {homeService.addressReleased
                ? "Street address released after caregiver approval"
                : "Street address and personal phone withheld until caregiver approval"}
            </div>
          </div>
          <SignalBadge tone={homeService.addressReleased ? "ok" : "info"}>
            {homeService.phase}
          </SignalBadge>
        </div>
        <div className="flex flex-wrap gap-3">
          {homeService.phase === "ServiceIdle" && (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.openHomeServiceRequest())}>
              <Wrench size={20} aria-hidden />Request Vetted Quote
            </Button>
          )}
          {(homeService.phase === "CheckingTrustedPros" || homeService.phase === "SearchingGooglePlaces") && (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.vetHomeServiceVendor())}>
              Find Vetted Pro
            </Button>
          )}
          {homeService.phase === "CollectingQuotes" && (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.collectHomeServiceQuote())}>
              Collect Quote via Pool
            </Button>
          )}
          {homeService.phase === "QuotePendingApproval" && (
            <SignalBadge tone="warn">
              {`Waiting for Caregiver Approval (${formatDollars(homeService.quotedCents)})`}
            </SignalBadge>
          )}
          {homeService.phase === "QuoteApproved" && (
            <Button variant="prominent" size="compact" onClick={() => void run((care) => care.dispatchApprovedHomePro())}>
              Release Address & Dispatch
            </Button>
          )}
        </div>
      </Panel>

      <Panel variant="white" className="flex flex-col gap-3 bg-destructive-soft/50 p-5">
        <div className="text-body font-bold text-destructive">Urgent Home Hazard SOS Override</div>
        <div className="flex flex-wrap gap-3">
          {(["GasLeak", "ActiveFlood", "ElectricalFire"] as const).map((hazard) => (
            <Button key={hazard} variant="destructive" size="compact"
              disabled={!canTriggerHazard}
              onClick={() => void run((care) => care.triggerHomeHazardOverride(hazard))}>
              <Flame size={20} aria-hidden />
              {hazard === "GasLeak" ? "Gas Leak" : hazard === "ActiveFlood" ? "Active Flood" : "Electrical Fire"}
            </Button>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function renderSurfaceBody(surface: CareServiceSurface, snapshot: CarePlatformSnapshot, run: RunCareAction) {
  switch (surface) {
    case "CallFamily": return <CallFamilyView snapshot={snapshot} run={run} />;
    case "Medications": return <MedicationsView snapshot={snapshot} run={run} />;
    case "RidesAndGroceries": return <RidesGroceriesView snapshot={snapshot} run={run} />;
    case "EmergencyHelp": return <EmergencyHelpView snapshot={snapshot} run={run} />;
    case "Music": return <MusicView snapshot={snapshot} run={run} />;
    case "HomeAndConcierge": return <HomeConciergeView snapshot={snapshot} run={run} />;
    default: {
      const _exhaustive: never = surface;
      return _exhaustive;
    }
  }
}

export function CareSurfaceOverlay({ surface, covered }: { surface: CareServiceSurface; covered: boolean }) {
  const snapshot = useCarePlatformSnapshot();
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
        {snapshot.lastNotice && (
          <ListRow role="status" title={snapshot.lastNotice} />
        )}
        {renderSurfaceBody(surface, snapshot, run)}
      </div>
    </AppWindow>
  );
}
