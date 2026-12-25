import { BrowserDialog, BrowserDialogText, Button } from "@repo/ui";
import { useState } from "react";
import { useHomeShortcuts } from "./useApp.ts";

// spec/app/shortcuts.md, "Story: Choose the Spotify app where my tablet has it"
export function useShortcutTile() {
  const { openShortcut, asksForApp, answerForApp } = useHomeShortcuts();
  const [asked, setAsked] = useState<{ id: string; title: string; failed: boolean }>();
  const open = async ({ id, title }: { id: string; title: string }) => {
    if (await asksForApp(id)) setAsked({ id, title, failed: false });
    else await openShortcut(id);
  };
  const close = () => setAsked(undefined);
  const question = asked && <BrowserDialog title={`Open the ${asked.title} app or the website?`} onEscape={close}
    actions={<>
      <Button variant="prominent" size="pill" data-story='spec/app/shortcuts.md, "Story: Choose the Spotify app where my tablet has it"' data-quint="opensTheApp"
        onClick={() => void answerForApp(asked.id, "UseTheApp").then((opened) => setAsked(opened ? undefined : { ...asked, failed: true }))}>Open the {asked.title} app</Button>
      <Button variant="tinted" size="pill" data-story='spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"' data-quint="openShortcut"
        onClick={() => { close(); void openShortcut(asked.id); }}>Use the website</Button>
      <Button variant="tinted" size="pill" onClick={close}>Not now</Button>
    </>}>
    {asked.failed
      ? <p role="alert" className="m-0 mt-2 text-body-lg leading-[30px] text-muted-foreground">The {asked.title} app did not open. You can use the website instead.</p>
      : <BrowserDialogText>Grace can’t see or help inside the {asked.title} app. When you finish there, open Grace again to come back.</BrowserDialogText>}
  </BrowserDialog>;
  return { open, question };
}
