// spec/app/shell.md, "Settings and rail popovers preserve the surface underneath"; spec/app/notices.md, "One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer"
import { Exit } from "effect";
import { type Notices as NoticesState, settingsNeedsYou } from "../gen/app__notices.ts";
import { useMachine } from "../gen/app__notices.react.ts";
import { enabled, type Workspace } from "../gen/app__workspace.ts";
import { useAccounts, useRuntime, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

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

const selectNeedsYou = (state: NoticesState | undefined) => state !== undefined && settingsNeedsYou(state);
export function useSettingsNeedsYou() {
  return selectNeedsYou(useMachine(useRuntime()).state);
}
