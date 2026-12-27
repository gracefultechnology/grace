// spec/app/savedDetails.md, "A detail saved while nobody was signed in joins her account only on her yes"; spec/app/shell.md, "Settings and rail popovers preserve the surface underneath"; spec/app/notices.md, "One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer"
import { Exit } from "effect";
import { accountNeedsYou, emailNeedsYou, type Notices as NoticesState, settingsNeedsYou } from "../gen/app__notices.ts";
import { useMachine } from "../gen/app__notices.react.ts";
import { detailsNeedHerAnswer } from "../gen/app__savedDetails.ts";
import { enabled, type Workspace } from "../gen/app__workspace.ts";
import { type AccountNeed, accountNeedShown, type Setup } from "../gen/app__setup.ts";
import { useAccounts, useRuntime, useSavedDetails, useSetupSelector, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

export const emailSettings = { type: "chooseSettingsPage", page: "EmailCalendarSettings" } as const;
export const selectCanOpenEmailSettings = (workspace: Workspace | undefined) => workspace !== undefined && enabled(workspace, emailSettings, "Person");

// spec/app/mailboxes.md, "The Home Email card says No email added yet, who needs to sign in, Last updated only while it can’t update, or how many are new"
export function useAddEmail() {
  const canOpen = useWorkspaceSelector(selectCanOpenEmailSettings);
  const { send } = useWorkspaceActions();
  const accounts = useAccounts();
  const open = () => void send(emailSettings).then((exit) => {
    if (Exit.isSuccess(exit) && accounts.can({ type: "addAccount" })) void accounts.send({ type: "addAccount" });
  });
  return { canOpen, open };
}

const accountSettings = { type: "chooseSettingsPage", page: "AccountSettings" } as const;
const selectOnline = (workspace: Workspace | undefined) => workspace?.device.connectivity === "Online";
const selectNeedOnline = (setup: Setup | undefined): AccountNeed => setup === undefined ? "NoAccountNeed" : accountNeedShown(setup, true);
const selectNeedOffline = (setup: Setup | undefined): AccountNeed => setup === undefined ? "NoAccountNeed" : accountNeedShown(setup, false);

// spec/app/setup.md, "Story: Know when my Grace account needs me"
export function useAccountNeed() {
  const online = useWorkspaceSelector(selectOnline);
  const need = useSetupSelector(online ? selectNeedOnline : selectNeedOffline);
  const { current, send } = useWorkspaceActions();
  const open = () => {
    if (enabled(current(), { type: "closeGrace" }, "Person")) void send({ type: "closeGrace" });
    if (enabled(current(), accountSettings, "Person")) void send(accountSettings);
  };
  return { need, open };
}

const selectNeedsYou = (state: NoticesState | undefined) => state !== undefined && settingsNeedsYou(state);
export function useSettingsNeedsYou() {
  const asks = detailsNeedHerAnswer(useSavedDetails());
  return selectNeedsYou(useMachine(useRuntime()).state) || asks;
}
export function useSettingsRowsNeedingYou() {
  const { state } = useMachine(useRuntime());
  const remembered = detailsNeedHerAnswer(useSavedDetails());
  return { remembered, account: state !== undefined && accountNeedsYou(state), email: state !== undefined && emailNeedsYou(state) };
}
