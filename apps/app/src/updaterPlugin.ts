// spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"
import { Capacitor, registerPlugin } from "@capacitor/core";
import type { DeviceFacts } from "../gen/app__deviceEdition.ts";

export type UpdaterState =
  | "not-set-up"
  | "not-checked"
  | "up-to-date"
  | "checking"
  | "available"
  | "downloading"
  | "ready-to-install"
  | "installing"
  | "permission-needed"
  | "failed";

export type OsUpdaterState =
  | "unavailable"
  | "not-set-up"
  | "not-checked"
  | "up-to-date"
  | "checking"
  | "available"
  | "downloading"
  | "ready-to-reboot"
  | "failed";

export interface GraceUpdaterSnapshot extends Readonly<DeviceFacts> {
  readonly installPermissionGranted: boolean;
  readonly installedVersionCode: number;
  readonly installedVersionName: string;
  readonly expectedSignerSha256: string;
  readonly status: UpdaterState;
  readonly candidateVersionCode?: number;
  readonly candidateVersionName?: string;
  readonly candidateSignerSha256?: string;
  readonly downloadProgressPercent?: number;
  readonly errorMessage?: string;
  readonly lastCheckedAt?: number;
  readonly osStatus: OsUpdaterState;
  readonly osCurrentVersion?: string;
  readonly osTargetVersion?: string;
  readonly osErrorMessage?: string;
}

export interface GraceUpdaterPlugin {
  getStatus(): Promise<unknown>;
  checkNow(): Promise<unknown>;
  installNow(): Promise<unknown>;
  openInstallPermissionSettings(): Promise<void>;
  checkOsUpdate(): Promise<unknown>;
  setBusy?(input: { busy: boolean; inCall: boolean }): Promise<void>;
  addListener(
    event: "statusChanged",
    listener: (snapshot: unknown) => void,
  ): Promise<{ remove(): Promise<void> }>;
}

export const updaterPlugin: GraceUpdaterPlugin | undefined = Capacitor.isPluginAvailable("GraceUpdater")
  ? registerPlugin<GraceUpdaterPlugin>("GraceUpdater")
  : undefined;
