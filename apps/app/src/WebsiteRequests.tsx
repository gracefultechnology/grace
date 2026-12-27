// spec/app/websiteRequests.md, "Story: Answer what a website asks of me"; spec/app/websiteRequests.md, "Story: Save a file a website offers"; spec/app/websiteRequests.md, "Story: Decide what a website may use"; spec/app/websiteRequests.md, "A website gets only the file she chose, once"; spec/app/websiteRequests.md, "A website message is answered once with OK, Cancel or typed text"; spec/app/websiteRequests.md, "Allow asks Android, and a website gets a device only when Android allows it too"; spec/app/websiteRequests.md, "When the app or browser I confirmed does not open, I am told"
import {
  Button, Card, ExternalAppDialog, type ExternalAppKind, RefusedSignInDialog, type SiteDevice, SitePermissionDialog, Spinner, WebsiteDownloadDialog, type WebsiteFileAccept, WebsiteFileRequestDialog, WebsiteMessageDialog, type WebsiteMessageKind,
} from "@repo/ui";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { type Ask, type DownloadRecord, type Kinds, type Opening, type WebsiteRequest, presented } from "../gen/app__websiteRequests.ts";
import { OverPage } from "./PageLayer.tsx";
import { site } from "./origin.ts";
import { useWebsiteRequests, useWorkspaceActions } from "./useApp.ts";

function deviceList(kinds: Kinds): SiteDevice[] {
  const list: SiteDevice[] = [];
  if (kinds.camera) list.push("camera");
  if (kinds.microphone) list.push("microphone");
  if (kinds.location) list.push("location");
  return list;
}

function devices(kinds: Kinds): string {
  const named = deviceList(kinds);
  return named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named.at(-1)}` : String(named[0]);
}

function fileAccept(wanted: Extract<Ask, { tag: "FileChoice" }>["wanted"]): WebsiteFileAccept {
  switch (wanted) {
    case "OnlyPhotos": return "photos";
    case "OnlyPapers": return "documents";
    case "AnyFile": return "any";
  }
}

function messageKind(dialog: Extract<Ask, { tag: "WebsiteMessage" }>["dialog"]): WebsiteMessageKind {
  switch (dialog) {
    case "AlertMessage": return "alert";
    case "ConfirmMessage": return "confirm";
    case "PromptMessage": return "prompt";
    case "LeavePageMessage": return "beforeunload";
  }
}

function externalKind(handoff: Extract<Ask, { tag: "OtherApp" }>["handoff"]): ExternalAppKind {
  switch (handoff) {
    case "DialApp": return "call";
    case "ComposeEmail": return "email";
    case "SendToApp": return "message";
    case "ViewInApp":
    case "RefusedLink":
      return "other";
  }
}

function externalTitle(handoff: Extract<Ask, { tag: "OtherApp" }>["handoff"]): string {
  switch (handoff) {
    case "DialApp": return "Open the phone to call?";
    case "ComposeEmail": return "Open Email to write to this address?";
    case "SendToApp": return "Open an app to send a message?";
    case "ViewInApp": return "Open another app?";
    case "RefusedLink": return "This link can't open here.";
  }
}

function failure(ask: Ask): string {
  switch (ask.tag) {
    case "BlockedSignIn": return "Your browser didn't open.";
    case "FileChoice": return "Your files didn't open.";
    case "SitePermission": return `Android didn't allow your ${devices(ask.kinds)}.`;
    case "DownloadOffer":
    case "OtherApp":
    case "WebsiteMessage":
      return "That app didn't open.";
  }
}

const downloadMark = {
  Saving: <Spinner size="sm" label="Saving" />,
  SavedInDocuments: <CircleCheck aria-hidden className="text-primary" />,
  SavedInPhotos: <CircleCheck aria-hidden className="text-primary" />,
  SavedInDownloads: <CircleCheck aria-hidden className="text-primary" />,
  SaveFailed: <CircleAlert aria-label="Not saved" className="text-destructive" />,
  NotSaved: <CircleAlert aria-label="Not saved" className="text-muted-foreground" />,
};

const savedPlaces = {
  Saving: undefined,
  SavedInDocuments: { line: "Saved in Documents.", open: "Documents" },
  SavedInPhotos: { line: "Saved in Photos.", open: "Photos" },
  SavedInDownloads: { line: "Saved in this tablet’s Downloads, not in Documents.", open: undefined },
  SaveFailed: undefined,
  NotSaved: undefined,
} as const;
const openBinding = { "data-story": 'spec/app/workspace.md, "Story: Leave and return without hidden work"', "data-quint": "visit" };

function Question({ request, said, suggested, waiting, answer }: { request: WebsiteRequest; said: string; suggested: string | undefined; waiting: boolean; answer: (accept: boolean, text: string) => void }) {
  const { ask } = request;
  switch (ask.tag) {
    case "WebsiteMessage":
      return (
        <WebsiteMessageDialog
          modal={false}
          kind={messageKind(ask.dialog)}
          site="This website"
          message={said}
          defaultText={suggested}
          onAnswer={(accept, text) => answer(accept, text ?? "")}
          labels={{ says: () => "This website says", leaveTitle: "Leave this page?", stay: "Stay", leave: "Leave", ok: "OK", cancel: "Cancel" }}
        />
      );
    case "DownloadOffer":
      return (
        <WebsiteDownloadDialog
          modal={false}
          offer={{ site: "", name: ask.fileName }}
          onSave={() => answer(true, "")}
          onDecline={() => answer(false, "")}
          labels={{ title: () => `Save ${ask.fileName}?`, save: "Save", decline: "Don't save" }}
        />
      );
    // spec/app/websiteRequests.md, "Story: Choose a file to send to a website"
    case "FileChoice":
      return (
        <WebsiteFileRequestDialog
          modal={false}
          site={ask.website === "" ? "This website" : site(ask.website)}
          accept={fileAccept(ask.wanted)}
          onChoose={() => answer(true, "")}
          onCancel={() => answer(false, "")}
          labels={{
            note: ask.several ? "You choose from your photos and papers, or other files. Only what you choose goes to the website." : "You choose from your photos and papers, or other files. Only the one you choose goes to the website.",
            choose: { photos: "Choose a photo", documents: "Choose a document", any: "Choose a file" }[fileAccept(ask.wanted)], cancel: "Cancel",
          }}
        />
      );
    case "SitePermission":
      return (
        <SitePermissionDialog
          modal={false}
          site={site(ask.origin)}
          devices={deviceList(ask.kinds)}
          waiting={waiting}
          onAllow={() => answer(true, "")}
          onDeny={() => answer(false, "")}
          labels={{ title: () => `Let ${site(ask.origin)} use your ${devices(ask.kinds)}?`, allow: "Allow", deny: "Don't allow", waiting: "Waiting for Android…" }}
        />
      );
    case "OtherApp": {
      const target = ask.fallback === "" ? said.replace(/^[a-z]+:/i, "") : `If no app opens it, ${site(ask.fallback)} opens here instead.`;
      return (
        <ExternalAppDialog
          modal={false}
          kind={externalKind(ask.handoff)}
          target={target}
          canOpen={ask.handoff !== "RefusedLink"}
          onContinue={() => answer(true, "")}
          onCancel={() => answer(false, "")}
          labels={{ title: () => externalTitle(ask.handoff), cannotTitle: "This link can't open here.", continue: "Continue", cancel: "Cancel", close: "Close" }}
        />
      );
    }
    // spec/app/websiteRequests.md, "Story: Sign in with Google or Facebook on a website"
    case "BlockedSignIn":
      return (
        <RefusedSignInDialog
          modal={false}
          provider={ask.provider}
          site="this website"
          onContinue={() => answer(true, "")}
          onCancel={() => answer(false, "")}
          labels={{ title: (provider) => `${provider} sign-in opens in your browser.`, continue: "Continue", cancel: "Cancel" }}
        />
      );
  }
}

/** @model spec/app/websiteRequests.md */
export function WebsiteRequests({ manualSignIn = false }: { manualSignIn?: boolean }) {
  const { requests, can, send, said, suggested } = useWebsiteRequests();
  const { send: sendWorkspace } = useWorkspaceActions();
  if (!requests) return null;
  const active = manualSignIn ? undefined : presented(requests);
  const asking = manualSignIn ? undefined : requests.asking[0];
  const request = active && active.id > 0 ? active : asking;
  const waiting = Boolean(asking && (!active || active.id === 0));
  const notices = [
    ...(manualSignIn ? [] : requests.downloads.map((d: DownloadRecord) => ({
      key: `d${d.id}`,
      mark: downloadMark[d.status],
      title: d.fileName,
      place: savedPlaces[d.status],
      close: d.status === "Saving" ? undefined : { type: "dismissDownload", id: d.id } as const,
    }))),
    ...requests.openings.filter((o: Opening) => o.failed).map((o: Opening) => ({
      key: `o${o.id}`,
      mark: downloadMark.SaveFailed,
      title: failure(o.ask),
      place: undefined,
      close: { type: "dismissOpening", id: o.id } as const,
    })),
  ];
  if (!request && notices.length === 0) return null;
  const answer = (accept: boolean, text: string) => {
    if (!request || waiting) return;
    const event = { type: "answer", id: request.id, choice: { accept, text } } as const;
    if (can(event)) void send(event);
  };

  return (
    <OverPage
      className="absolute top-6 left-1/2 z-[2] flex w-[560px] max-w-[calc(100%-2rem)] -translate-x-1/2 flex-col gap-3"
      data-story='spec/app/websiteRequests.md, "Story: Answer what a website asks of me"'
      data-quint="answer"
      data-tablet-only="true"
    >
      {request && <Question key={request.id} request={request} said={said(request.id)} suggested={suggested(request.id)} waiting={waiting} answer={answer} />}
      {notices.map(({ key, mark, title, place, close }) => (
        <Card key={key} className="flex-row items-center gap-4 py-4">
          {mark}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-body font-bold">{title}</span>
            {place && <span role="status" className="block text-body font-medium text-muted-foreground">{place.line}</span>}
          </span>
          {place?.open && <Button {...openBinding} variant="tinted" size="compact" onClick={() => { void sendWorkspace({ type: "visit", destination: place.open }, "Person"); }}>Open</Button>}
          {close && <Button variant="plain" size="compact-icon" aria-label="Close" onClick={() => { if (can(close)) void send(close); }}><X aria-hidden /></Button>}
        </Card>
      ))}
    </OverPage>
  );
}
