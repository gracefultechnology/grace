// spec/app/browser.md, "The padlock shows only on a page that loaded over a secure connection"
// spec/app/browser.md, "Story: Browse and return to the page I left"; spec/app/browser.md, "Opened offline, the browser shows the offline page, never a blank page"; spec/app/browserControls.md, "Story: Use every browser control without bypassing Grace's interruption boundary"; spec/app/browser.md, "Typed text that is not a web address searches with the default provider"; spec/app/browser.md, "Overflow retains the selected tab and the most recently used other tabs in opening order"; spec/app/browser.md, "A page that moves by itself keeps the address the person is typing"; spec/app/browser.md, "Load results must match the tab and request that produced them"; spec/app/browser.md, "Address entry preserves a draft and empty Go gives a visible explanation"; spec/app/browser.md, "Recent websites can be removed individually or cleared after one confirmation"
import { AddressBar, BrowserPageState, BrowserTabStrip, BrowserToolbar, BrowserWindow, Button, NewTabPage } from "@repo/ui";
import { Calendar, KeyRound } from "lucide-react";
import { type ComponentProps, useMemo, useRef, useState } from "react";
import type { BrowserInput } from "../gen/app__browserControls.ts";
import { type Load, type Tab, type TypedAddress, activeTab, addressDestination, overflowTabs, pageView, showsSecureIndicator, tabUrl, visibleTabs } from "../gen/app__browser.ts";
import { parseBrowserAddressInput } from "@elizaos/os-bridges";
import { WindowNotice } from "./Notices.tsx";
import { networkStepEvent } from "./noInternet.ts";
import { OverPage, PageArea } from "./PageLayer.tsx";
import { useWatch } from "./pageWatch.ts";
import { Part } from "./page.vibe";
import { useDraft, useGraceHand, usePasswordGuide, useWorkspace } from "./useApp.ts";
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

function secureOrigin(address: string): string {
  const parsed = URL.parse(address);
  return parsed?.protocol === "https:" && !parsed.username && !parsed.password ? parsed.origin : "";
}


/** @model spec/app/browserControls.md */
export function Browser(props: Pick<ComponentProps<"section">, "style" | "inert" | "aria-hidden">) {
  const strip = useWatch(tabStrip);
  const { guide } = usePasswordGuide();
  const { workspace, can, send, closeBrowser, opensWebsites } = useWorkspace();
  const browser = workspace?.browser;
  const active = browser && activeTab(browser);
  const hand = useGraceHand();
  const [address, setAddress] = useDraft(browser?.editingAddress ? browser.addressDraft : active ? tabUrl(active) : "", browser?.editingAddress ?? false);
  const fieldRef = useRef<HTMLInputElement>(null);
  const [listingTabs, setListingTabs] = useState(false);
  const [dateCopied, setDateCopied] = useState(false);

  const visible = useMemo(() => (browser ? visibleTabs(browser).map(tabItem) : []), [browser]);
  const overflow = useMemo(() => (browser ? overflowTabs(browser).map(tabItem) : []), [browser]);
  const recent = browser?.recent;
  const shortcuts = useMemo(() => (recent ? recent.map((itemUrl) => ({ url: itemUrl, title: site(itemUrl) })) : []), [recent]);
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
  const isSecurePage = secureOrigin(activeUrl) !== "";
  const showFillHelpers = guide === "FillPasswordGuide" && isSecurePage;
  const fillNotice = guide === "FillPasswordGuide"
    ? !isSecurePage ? "Open a secure website first." : "Ask Grace to use a saved password."
    : undefined;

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
          trailing={showFillHelpers ? (
            <div className="flex items-center gap-2">
              <Button
                variant="prominent"
                size="compact"
                onClick={() => {
                  if (can({ type: "visit", destination: "Passwords" })) {
                    void send({ type: "visit", destination: "Passwords" });
                  } else if (can({ type: "openGrace" })) {
                    void send({ type: "openGrace" });
                  }
                }}
              >
                <KeyRound size={20} aria-hidden />
                Fill my saved password
              </Button>
              <Button
                variant="capsule"
                size="compact"
                onClick={() => {
                  const todayLabel = new Intl.DateTimeFormat("en-US", { month: "2-digit", day: "2-digit", year: "numeric" }).format(new Date());
                  void navigator.clipboard?.writeText(todayLabel).catch(() => undefined);
                  setDateCopied(true);
                }}
              >
                <Calendar size={20} aria-hidden />
                Fill today’s date
              </Button>
            </div>
          ) : undefined}>
          <AddressBar ref={fieldRef} value={hand?.typed ?? address} guided={hand?.typed !== undefined} secureAddress={secureAddress} enterKeyHint="go" aria-invalid={browser.emptyAddressNotice || undefined} notice={browser.emptyAddressNotice ? emptyAddress : fillNotice}
            onValueChange={(text) => {
              const input: BrowserInput = { tag: "EditAddress", text };
              if (offered(input)) { setAddress(text); void send({ type: "changePage", browserInput: input }); }
            }}
            onSubmit={go} onBlur={(event) => { if (event.relatedTarget?.textContent !== goWord) edit({ tag: "DismissAddress" }); }} />
        </BrowserToolbar>
      )}>
      <PageArea className="absolute inset-0 rounded-b-window" />
      {showOverflow && <OverPage className="absolute inset-0 rounded-b-window" />}
      {browser.emptyAddressNotice && <OverPage className="absolute inset-x-0 top-0 h-20" />}
      {view === "OfflinePage" && (
        <OverPage className="absolute inset-0 overflow-hidden rounded-b-window">
          <BrowserPageState kind={workspace.device.connectivity === "WifiOnly" ? "noInternet" : "offline"} labels={{ offline: "You’re offline" }} message="Websites need the internet."
            onConnect={can(networkEvent) ? () => void send(networkEvent) : undefined} onGetHelp={can(networkEvent) ? () => void send(networkEvent) : undefined} />
        </OverPage>
      )}
      {view === "NewTabView" && (
        <OverPage className="absolute inset-0 overflow-hidden rounded-b-window">
          <NewTabPage shortcuts={shortcuts} onOpenShortcut={(shortcutUrl) => edit({ tag: "Navigate", url: shortcutUrl })}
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
      {dateCopied ? <WindowNotice onClose={() => setDateCopied(false)}>Today’s date is ready to paste.</WindowNotice> : null}
    </BrowserWindow>
  );
}
