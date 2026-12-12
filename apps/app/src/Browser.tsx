// spec/app/browser.md, "The padlock shows only on a page that loaded over a secure connection"
// spec/app/browser.md, "Story: Browse and return to the page I left"; spec/app/browser.md, "Opened offline, the browser shows the offline page, never a blank page"; spec/app/browserControls.md, "Story: Use every browser control without bypassing Grace's interruption boundary"; spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"; spec/app/shortcuts.md, "Story: Add, remove and reflow Home shortcuts without blank gaps"; spec/app/browser.md, "Typed text that is not a web address searches with the default provider"; spec/app/browser.md, "Overflow retains the selected tab and the most recently used other tabs in opening order"; spec/app/browser.md, "A page that moves by itself keeps the address the person is typing"; spec/app/browser.md, "Load results must match the tab and request that produced them"; spec/app/browser.md, "Address entry preserves a draft and empty Go gives a visible explanation"; spec/app/browser.md, "Recent websites can be removed individually or cleared after one confirmation"
import { AddressBar, BrowserPageState, BrowserTabStrip, BrowserToolbar, BrowserWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, Input, NewTabPage, PageText } from "@repo/ui";
import { Check, KeyRound, LayoutGrid, Plus } from "lucide-react";
import { type ComponentProps, useMemo, useRef, useState } from "react";
import type { BrowserInput } from "../gen/app__browserControls.ts";
import { type Load, type Tab, type TypedAddress, activeTab, addressDestination, overflowTabs, pageView, showsSecureIndicator, tabUrl, visibleTabs } from "../gen/app__browser.ts";
import { parseBrowserAddressInput } from "@elizaos/os-bridges";
import { WindowNotice } from "./Notices.tsx";
import { networkStepEvent } from "./noInternet.ts";
import { OverPage, PageArea } from "./PageLayer.tsx";
import { useWatch } from "./pageWatch.ts";
import { Part } from "./page.vibe";
import { computeBrowserToolbarState, hasObservedLoginForm, maxShortcuts } from "./shortcuts.vibe";
import { useDraft, useGraceHand, useHomeShortcuts, usePageObservation, usePasswordGuide, useSavedLoginSummaries, useWorkspace } from "./useApp.ts";
import { site } from "./origin.ts";
import { WebsiteRequests } from "./WebsiteRequests.tsx";

const tabStrip = Part.Strip();

const failures: Partial<Record<Load, string>> = { LoadFailed: "This page didn't open.", SecurityBlocked: "This page isn't safe to open." };

const emptyAddress = "Type a website or what you’re looking for.";

const goWord = "Go";

function tabItem(tab: Tab) {
  const url = tabUrl(tab);
  const host = url === "" ? "" : site(url);
  return {
    id: tab.id,
    title: url === "" ? "New tab" : host,
    initial: host.slice(0, 1).toUpperCase() || undefined,
    pageLoading: tab.load === "Loading",
  };
}

function typed(text: string): TypedAddress {
  const parsed = parseBrowserAddressInput(text, { defaultProtocol: "https:" });
  switch (parsed.kind) {
    case "url": return { tag: "WebAddress", url: parsed.href };
    case "search": return { tag: "SearchWords", query: parsed.query };
    case "rejected": return { tag: "NoAddress" };
  }
}

function destination(text: string): string | undefined {
  const to = addressDestination(typed(text));
  switch (to.tag) {
    case "Visit": return to.url;
    case "Search": return `${to.provider}${encodeURIComponent(to.query)}`;
    case "Nowhere": return undefined;
    default: {
      const unreached: never = to;
      return unreached;
    }
  }
}

function defaultShortcutTitle(hostname: string): string {
  const clean = hostname.replace(/^www\./u, "").split(".")[0] ?? "";
  if (clean === "") return "Website";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

type ShortcutDialogMode = "none" | "add" | "remove" | "full";

function BrowserShortcutDialogs({
  mode,
  hostname,
  matchingTitle,
  name,
  label,
  error,
  onNameChange,
  onLabelChange,
  onClose,
  onSave,
  onConfirmRemove,
  onOpenSettings,
}: {
  mode: ShortcutDialogMode;
  hostname: string;
  matchingTitle: string;
  name: string;
  label: string;
  error: string;
  onNameChange: (value: string) => void;
  onLabelChange: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
  onConfirmRemove: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <>
      <Dialog open={mode === "add"} onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="gap-4">
          <DialogTitle>Add to Home</DialogTitle>
          <PageText tone="secondary">
            Save a quarter-tile shortcut for {hostname || "this website"} on your Home screen.
          </PageText>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="shortcut-name-input" className="text-body font-bold text-foreground">Name</label>
              <Input
                id="shortcut-name-input"
                value={name}
                aria-invalid={error !== "" || undefined}
                placeholder="For example: Wikipedia"
                onChange={(event) => onNameChange(event.currentTarget.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="shortcut-label-input" className="text-body font-bold text-foreground">Label</label>
              <Input
                id="shortcut-label-input"
                value={label}
                placeholder="Website"
                onChange={(event) => onLabelChange(event.currentTarget.value)}
              />
            </div>
            {error !== "" ? (
              <p role="alert" className="m-0 text-body font-semibold text-destructive">{error}</p>
            ) : null}
          </div>
          <DialogActions>
            <Button variant="prominent" size="pill" onClick={onSave}>Save shortcut</Button>
            <Button variant="tinted" size="pill" onClick={onClose}>Cancel</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
      <Dialog open={mode === "remove"} onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="gap-4">
          <DialogTitle>Remove {matchingTitle} from Home?</DialogTitle>
          <PageText tone="secondary">
            Your Home pages will reflow cleanly with no blank gap. You can add it back any time.
          </PageText>
          <DialogActions>
            <Button variant="tinted-warn" size="pill" onClick={onConfirmRemove}>Remove from Home</Button>
            <Button variant="tinted" size="pill" onClick={onClose}>Keep on Home</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
      <Dialog open={mode === "full"} onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="gap-4">
          <DialogTitle>Home shortcuts is full</DialogTitle>
          <PageText tone="secondary">
            Home holds up to {maxShortcuts} web app shortcuts. Remove one in Settings → Home shortcuts to add another.
          </PageText>
          <DialogActions>
            <Button variant="prominent" size="pill" onClick={onOpenSettings}>Open Home shortcuts</Button>
            <Button variant="tinted" size="pill" onClick={onClose}>Close</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** @model spec/app/browserControls.md
 * @model spec/app/shortcuts.md */
export function Browser(props: Pick<ComponentProps<"section">, "style" | "inert" | "aria-hidden">) {
  const strip = useWatch(tabStrip);
  const { guide, guideLoginFill } = usePasswordGuide();
  const { workspace, can, send, closeBrowser, opensWebsites } = useWorkspace();
  const { shortcuts, addShortcut, removeShortcut } = useHomeShortcuts();
  const savedLogins = useSavedLoginSummaries();
  const observation = usePageObservation();
  const browser = workspace?.browser;
  const active = browser && activeTab(browser);
  const hand = useGraceHand();
  const [address, setAddress] = useDraft(browser?.editingAddress ? browser.addressDraft : active ? tabUrl(active) : "", browser?.editingAddress ?? false);
  const fieldRef = useRef<HTMLInputElement>(null);
  const [listingTabs, setListingTabs] = useState(false);
  const [shortcutDialog, setShortcutDialog] = useState<ShortcutDialogMode>("none");
  const [shortcutName, setShortcutName] = useState("");
  const [shortcutLabel, setShortcutLabel] = useState("");
  const [shortcutError, setShortcutError] = useState("");
  const [shortcutNotice, setShortcutNotice] = useState<string | null>(null);

  const visible = useMemo(() => (browser ? visibleTabs(browser).map(tabItem) : []), [browser]);
  const overflow = useMemo(() => (browser ? overflowTabs(browser).map(tabItem) : []), [browser]);
  const recent = browser?.recent;
  const recentTiles = useMemo(() => (recent ? recent.map((itemUrl) => ({ url: itemUrl, title: site(itemUrl) })) : []), [recent]);
  const url = useMemo(() => destination(address), [address]);

  if (!workspace || !browser || !active) return null;
  const showOverflow = listingTabs && overflow.length > 0;
  const offered = (browserInput: BrowserInput) => can({ type: "changePage", browserInput });
  const edit = (browserInput: BrowserInput) => { if (offered(browserInput)) void send({ type: "changePage", browserInput }); };
  const activeUrl = tabUrl(active);
  const going: BrowserInput = url === undefined ? { tag: "ExplainEmptyAddress" } : url === activeUrl ? { tag: "Reload" } : { tag: "Navigate", url };
  const go = () => {
    edit(going);
    if (url === undefined) return fieldRef.current?.focus();
    edit({ tag: "DismissAddress" });
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };
  const networkEvent = networkStepEvent(workspace.device.connectivity);
  const secureAddress = showsSecureIndicator(browser) ? activeUrl : undefined;
  const failure = failures[active.load];
  const view = pageView(active, workspace.device.connectivity === "Online" || workspace.device.connectivity === "CaptivePortal");
  const activeOrigin = URL.parse(activeUrl)?.origin ?? "";
  const observedOrigin = observation ? (URL.parse(observation.result.url)?.origin ?? "") : "";
  const observedLogin = observation !== undefined && (observedOrigin === "" || observedOrigin === activeOrigin) && hasObservedLoginForm(observation);
  const loginVisible = active.privateField || guide === "FillPasswordGuide" || observedLogin;
  const toolbarState = computeBrowserToolbarState({
    tab: active,
    shortcuts,
    loginVisible,
    savedLogins,
  });
  const activeParsed = URL.parse(activeUrl);
  const isSecurePage =
    (activeParsed?.protocol === "https:" && !activeParsed.username && !activeParsed.password) ||
    toolbarState.action !== "NoToolbarAction";
  const fillNotice = guide === "FillPasswordGuide"
    ? !isSecurePage ? "Open a secure website first." : "Ask Grace to use a saved password."
    : undefined;

  const startInPlaceLoginFill = () => {
    const label = toolbarState.savedLoginLabel ?? toolbarState.hostname;
    void guideLoginFill().then(() => {
      setShortcutNotice(`Ready to fill ${label} login — tap Sign in yourself.`);
    });
  };

  const openPasswordsOrGrace = () => {
    if (can({ type: "visit", destination: "Passwords" })) {
      void send({ type: "visit", destination: "Passwords" });
    } else if (can({ type: "openGrace" })) {
      void send({ type: "openGrace" });
    }
  };

  const openShortcutsSettings = () => {
    setShortcutDialog("none");
    if (can({ type: "visit", destination: "DeviceSettings" })) {
      void send({ type: "visit", destination: "DeviceSettings" }).then(() =>
        send({ type: "chooseSettingsPage", page: "ShortcutsSettings" }),
      );
    }
  };

  const trailingControl = (() => {
    switch (toolbarState.action) {
      case "FillSavedLoginPill": {
        const label = `Fill ${toolbarState.savedLoginLabel ?? toolbarState.hostname} login`;
        return (
          <Button variant="prominent" size="compact" aria-label={label} className="shrink-0 px-3 lg:px-4" onClick={startInPlaceLoginFill}>
            <KeyRound size={20} aria-hidden />
            <span className="hidden lg:inline">{label}</span>
          </Button>
        );
      }
      case "OpenPasswordsPill":
        return (
          <Button variant="tinted" size="compact" aria-label="Passwords" className="shrink-0 px-3 lg:px-4" onClick={openPasswordsOrGrace}>
            <KeyRound size={20} aria-hidden />
            <span className="hidden lg:inline">Passwords</span>
          </Button>
        );
      case "AddToHomePill":
        return (
          <Button
            variant="tinted"
            size="compact"
            aria-label="Add to Home"
            className="shrink-0 px-3 lg:px-4"
            onClick={() => {
              setShortcutName(defaultShortcutTitle(toolbarState.hostname));
              setShortcutLabel("Website");
              setShortcutError("");
              setShortcutDialog("add");
            }}
          >
            <Plus size={20} aria-hidden />
            <span className="hidden lg:inline">Add to Home</span>
          </Button>
        );
      case "OnHomePill":
        return (
          <Button variant="tinted" size="compact" aria-label="On Home" className="shrink-0 bg-ok-soft px-3 text-ok lg:px-4" onClick={() => setShortcutDialog("remove")}>
            <Check size={20} aria-hidden />
            <span className="hidden lg:inline">On Home</span>
          </Button>
        );
      case "ShortcutsFullPill":
        return (
          <Button variant="tinted" size="compact" aria-label="Home full" className="shrink-0 px-3 lg:px-4" onClick={() => setShortcutDialog("full")}>
            <LayoutGrid size={20} aria-hidden />
            <span className="hidden lg:inline">Home full</span>
          </Button>
        );
      case "NoToolbarAction":
        return undefined;
    }
  })();

  const saveShortcut = () => {
    const cleanName = shortcutName.trim();
    if (cleanName === "") {
      setShortcutError("Enter a name for this shortcut.");
      return;
    }
    const cleanLabel = shortcutLabel.trim() || "Website";
    void addShortcut({ title: cleanName, subtitle: cleanLabel, url: toolbarState.url }).then((added) => {
      if (added) {
        setShortcutDialog("none");
        setShortcutError("");
        setShortcutNotice(`Added ${cleanName} to Home.`);
      } else {
        setShortcutError("This website couldn’t be added to Home.");
      }
    });
  };

  const confirmRemoveShortcut = () => {
    const match = toolbarState.matchingShortcut;
    if (!match) {
      setShortcutDialog("none");
      return;
    }
    void removeShortcut(match.id).then((removed) => {
      setShortcutDialog("none");
      if (removed) setShortcutNotice(`Removed ${match.title} from Home.`);
    });
  };

  return (
    <BrowserWindow aria-label="Internet" className="bg-transparent" {...props}
      tabStrip={
        <BrowserTabStrip ref={strip} className="pointer-events-auto" selectedId={browser.selected}
          tabs={visible} overflow={overflow} overflowOpen={showOverflow} onOverflowOpenChange={setListingTabs}
          onSelectTab={(id) => edit({ tag: "SelectTab", id })} onCloseTab={(id) => edit({ tag: "CloseTab", id })}
          onNewTab={() => edit({ tag: "NewTab" })} onCloseBrowser={() => { if (can({ type: "closeBrowser" })) void closeBrowser(); }} />
      }
      toolbar={(
        <BrowserToolbar className="pointer-events-auto" canGoBack={offered({ tag: "Back" })} canGoForward={offered({ tag: "Forward" })} canGo={offered(going)}
          reloadable={activeUrl !== ""} onReload={() => edit({ tag: "Reload" })}
          onBack={() => edit({ tag: "Back" })} onForward={() => edit({ tag: "Forward" })} goLabel={goWord} onGo={go}
          trailing={trailingControl}>
          <AddressBar ref={fieldRef} value={hand?.typed ?? address} guided={hand?.typed !== undefined} secureAddress={secureAddress} enterKeyHint="go" aria-invalid={browser.emptyAddressNotice || undefined} notice={browser.emptyAddressNotice ? emptyAddress : fillNotice}
            onValueChange={(text) => {
              const input: BrowserInput = { tag: "EditAddress", text };
              if (offered(input)) { setAddress(text); void send({ type: "changePage", browserInput: input }); }
            }}
            onSubmit={go} onBlur={(event) => { if (event.relatedTarget?.textContent !== goWord) edit({ tag: "DismissAddress" }); }} />
        </BrowserToolbar>
      )}>
      <PageArea className="absolute inset-0 rounded-b-window" />
      {(showOverflow || shortcutDialog !== "none") && <OverPage className="absolute inset-0 rounded-b-window" />}
      {browser.emptyAddressNotice && <OverPage className="absolute inset-x-0 top-0 h-20" />}
      {view === "OfflinePage" && (
        <OverPage className="absolute inset-0 overflow-hidden rounded-b-window">
          <BrowserPageState kind={workspace.device.connectivity === "WifiOnly" ? "noInternet" : "offline"} labels={{ offline: "You’re offline" }} message="Websites need the internet."
            onConnect={can(networkEvent) ? () => void send(networkEvent) : undefined} onGetHelp={can(networkEvent) ? () => void send(networkEvent) : undefined} />
        </OverPage>
      )}
      {view === "NewTabView" && (
        <OverPage className="absolute inset-0 overflow-hidden rounded-b-window">
          <NewTabPage shortcuts={recentTiles} onOpenShortcut={(shortcutUrl) => edit({ tag: "Navigate", url: shortcutUrl })}
            removable onRemoveShortcut={(shortcutUrl) => edit({ tag: "RemoveRecent", url: shortcutUrl })}
            clearable onClear={() => edit({ tag: "RequestClearHistory" })} confirmingClear={browser.clearRequested}
            onConfirmClear={() => edit({ tag: "AnswerClearHistory", confirmed: true })} onCancelClear={() => edit({ tag: "AnswerClearHistory", confirmed: false })} />
        </OverPage>
      )}
      {view === "FailureView" && failure !== undefined && (
        <OverPage className="absolute inset-0 overflow-hidden rounded-b-window">
          {active.load === "SecurityBlocked" ? (
            <BrowserPageState kind="blocked"
              labels={{ blocked: failure }}
              onBack={offered({ tag: "Back" }) ? () => edit({ tag: "Back" }) : undefined} />
          ) : (
            <BrowserPageState kind="failed"
              labels={{ failed: () => failure }}
              message={!opensWebsites && active.load === "LoadFailed" ? "Websites open in Grace on the tablet. Here Grace opens only pages served from this computer." : undefined}
              onRetry={() => edit({ tag: "Reload" })} />
          )}
        </OverPage>
      )}
      <WebsiteRequests />
      <BrowserShortcutDialogs
        mode={shortcutDialog}
        hostname={toolbarState.hostname}
        matchingTitle={toolbarState.matchingShortcut?.title ?? "shortcut"}
        name={shortcutName}
        label={shortcutLabel}
        error={shortcutError}
        onNameChange={(value) => {
          setShortcutName(value);
          if (shortcutError !== "") setShortcutError("");
        }}
        onLabelChange={setShortcutLabel}
        onClose={() => setShortcutDialog("none")}
        onSave={saveShortcut}
        onConfirmRemove={confirmRemoveShortcut}
        onOpenSettings={openShortcutsSettings}
      />
      {shortcutNotice !== null ? <WindowNotice onClose={() => setShortcutNotice(null)}>{shortcutNotice}</WindowNotice> : null}
    </BrowserWindow>
  );
}
