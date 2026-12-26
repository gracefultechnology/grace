import { BrowserDialog, BrowserDialogText, Button } from "@repo/ui";
import { useState } from "react";
import { findShortcut, ownAppName } from "../gen/app__shortcuts.ts";
import { useHomeShortcuts } from "./useApp.ts";

// spec/app/shortcuts.md, "Story: Choose the Spotify app where my tablet has it"
export function useShortcutTile() {
  const { shortcuts, openShortcut, asksForApp, answerForApp } = useHomeShortcuts();
  const [asked, setAsked] = useState<{ id: string; domain: string; failed: boolean }>();
  const open = async ({ id }: { id: string }) => {
    const { domain } = findShortcut(shortcuts.items, id);
    if (await asksForApp(domain)) setAsked({ id, domain, failed: false });
    else await openShortcut(id);
  };
  const close = () => setAsked(undefined);
  const app = asked && ownAppName(asked.domain);
  const question = asked && <BrowserDialog title={`Open the ${app} app or the website?`} onEscape={close}
    actions={<>
      <Button variant="prominent" size="pill" data-story='spec/app/shortcuts.md, "Story: Choose the Spotify app where my tablet has it"' data-quint="opensTheApp" data-tablet-only="true"
        onClick={() => void answerForApp(asked.domain, "UseTheApp").then((opened) => setAsked(opened ? undefined : { ...asked, failed: true }))}>Open the {app} app</Button>
      <Button variant="tinted" size="pill" data-story='spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"' data-quint="openShortcut"
        onClick={() => { close(); void openShortcut(asked.id); }}>Use the website</Button>
      <Button variant="tinted" size="pill" onClick={close}>Not now</Button>
    </>}>
    {asked.failed
      ? <p role="alert" className="m-0 mt-2 text-body-lg leading-[30px] text-muted-foreground">The {app} app did not open. You can use the website instead.</p>
      : <BrowserDialogText>Grace can’t see or help inside the {app} app. When you finish there, open Grace again to come back.</BrowserDialogText>}
  </BrowserDialog>;
  return { open, question };
}
