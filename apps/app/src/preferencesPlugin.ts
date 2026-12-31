// spec/app/calendar.md, "A tablet that starts without internet keeps the last list the household confirmed"; spec/app/preferences.md, "Restart restores confirmed preferences and invalidates pending acknowledgements"; spec/app/calendar.md, "An answer or change made while the household can't be reached waits on the tablet and counts once"; spec/app/workspace.md, "An authenticated restart restores the reviewed plan paused at its next outcome"; spec/app/network.md, "A network that needs web sign-in says the tablet cannot open its page"; spec/app/network.md, "Only the current OS result can complete or challenge the join"
import { Capacitor, registerPlugin } from "@capacitor/core";
import type { JoinableWiFiSecurity } from "@elizaos/os-bridges";

export interface PreferenceRecords {
  read(input: { name: "preferences" }): Promise<unknown>;
  write(input: { name: "preferences"; revision: number; value: string }): Promise<unknown>;
}

const records = Capacitor.isPluginAvailable("GraceRecords")
  ? registerPlugin<PreferenceRecords & ReminderRecords & KeptReminderRecords & KeptAppointmentRecords & GuidedTaskRecords>("GraceRecords") : undefined;

export const preferenceRecords: PreferenceRecords | undefined = records;

export interface ReminderRecords {
  read(input: { name: "reminders" }): Promise<unknown>;
  write(input: { name: "reminders"; revision: number; value: string }): Promise<unknown>;
}

export const reminderRecords: ReminderRecords | undefined = records;

export interface KeptReminderRecords {
  read(input: { name: "reminder-plans" }): Promise<unknown>;
  write(input: { name: "reminder-plans"; revision: number; value: string }): Promise<unknown>;
}

export const keptReminderRecords: KeptReminderRecords | undefined = records;

export interface KeptAppointmentRecords {
  read(input: { name: "google-appointments" }): Promise<unknown>;
  write(input: { name: "google-appointments"; revision: number; value: string }): Promise<unknown>;
}

export const keptAppointmentRecords: KeptAppointmentRecords | undefined = records;

export type GuidedRecordName = `guided-task-${string}`;

export interface GuidedTaskRecords {
  read(input: { name: GuidedRecordName }): Promise<unknown>;
  write(input: { name: GuidedRecordName; revision: number; value: string }): Promise<unknown>;
}

export const guidedTaskRecords: GuidedTaskRecords | undefined = records;

export interface PreferenceDevice {
  getDevice(): Promise<unknown>;
  setPowerDemand?(input: { agent: boolean; idle: boolean }): Promise<void>;
  setBrightness(input: { percent: number; night: number }): Promise<unknown>;
  setVolume(input: { step: number; muted: boolean }): Promise<unknown>;
  officialApp?(input: { app: string }): Promise<unknown>;
  openOfficialApp?(input: { app: string }): Promise<void>;
  addListener?(event: "volume", listener: () => void): Promise<{ remove(): Promise<void> }>;
}

export interface GraceWifi {
  getWifiSignIn(): Promise<unknown>;
  joinWifi(input: { ssid: string; security: JoinableWiFiSecurity; password?: string; spoken?: boolean }): Promise<unknown>;
  turnOnWifi(): Promise<void>;
  forgetWifi(input: { ssid: string }): Promise<void>;
}

export interface DeviceVoicePort {
  voiceStatus(): Promise<unknown>;
  speak(input: { sentences: readonly string[]; rate: number; volume: number }): Promise<unknown>;
  stopSpeaking(): Promise<void>;
  listen(input: { spell: boolean }): Promise<void>;
  stopListening(): Promise<void>;
  clearSpelled(): Promise<void>;
  noteTap(input: { label: string }): Promise<void>;
  addListener(event: "heard" | "sentence" | "capturing" | "spelled" | "level" | "partial", listener: (event: unknown) => void): Promise<{ remove(): Promise<void> }>;
}

const device = Capacitor.isPluginAvailable("GraceDevice")
  ? registerPlugin<PreferenceDevice & GraceWifi & DeviceVoicePort>("GraceDevice") : undefined;

export const preferenceDevice: PreferenceDevice | undefined = device;
export const graceWifi: GraceWifi | undefined = device;
export const deviceVoicePort: DeviceVoicePort | undefined = device;
