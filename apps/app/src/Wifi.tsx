// spec/app/network.md, "Story: Join the network I choose"; spec/app/network.md, "Story: See why no networks are listed"; spec/app/network.md, "The password goes from Grace's field to Android only, and Show never shares it with Grace"; spec/app/network.md, "Wi-Fi sign-in opens in Grace's browser"; spec/app/network.md, "Forgetting the network takes the person's confirmation"
import { Button, GraceOffer, PageText, SettingsApp, type SettingsAppProps, WifiHelpPage, WifiJoinForm, WifiNetworkList, WifiNetworkPage, type WifiCurrent, type WifiNetwork, type WifiStatus } from "@repo/ui";
import { Effect, Exit, Schema } from "effect";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { Machine, Schemas, type SecretWifiPassword } from "../gen/app__network.effect.vibe";
import { type Discovery, type Event as NetworkEvent, type ListAction, type NetworkJoin, helpOffered, listAction, wifiSignInOffered } from "../gen/app__network.ts";
import { useMachine } from "../gen/app__network.react.ts";
import { enabled, type Workspace } from "../gen/app__workspace.ts";
import { sentBy } from "./actors.auth.vibe";
import { networkName, networkStepEvent } from "./noInternet.ts";
import { wifiPlugin } from "./surfacePlugin.ts";
import { graceWifi } from "./preferencesPlugin.ts";
import { shallowEqual, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";
import { type Offer, WifiPage, ssidOf } from "./wifi.vibe";
import { deviceWifiStore, type WifiRuntime } from "./wifiStore.ts";

type WifiOfferSnapshot = ReturnType<WifiPage["Service"]["offers"]["current"]>;
const emptyOffers: WifiOfferSnapshot = { nearby: [], connected: undefined, signInRequired: false, wifiValidated: false };

type WifiPageStore = {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getPage: () => WifiPage["Service"] | undefined;
  readonly getOffers: () => WifiOfferSnapshot;
};

const wifiPageStores = new WeakMap<WifiRuntime, WifiPageStore>();

function wifiPageStoreFor(runtime: WifiRuntime): WifiPageStore {
  const known = wifiPageStores.get(runtime);
  if (known) return known;
  let page: WifiPage["Service"] | undefined;
  let offers: WifiOfferSnapshot = emptyOffers;
  let loading = false;
  let unsubscribeOffers: (() => void) | undefined;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  const subscribeOffers = (resolved: WifiPage["Service"]) => {
    offers = resolved.offers.current();
    if (listeners.size > 0 && !unsubscribeOffers) {
      unsubscribeOffers = resolved.offers.subscribe(() => {
        const next = resolved.offers.current();
        if (Object.is(offers, next)) return;
        offers = next;
        emit();
      });
    }
  };
  const store: WifiPageStore = {
    getPage: () => page,
    getOffers: () => offers,
    subscribe: (listener) => {
      listeners.add(listener);
      if (page) {
        subscribeOffers(page);
      } else if (!loading) {
        loading = true;
        void runtime.runPromise(Effect.service(WifiPage)).then(
          (resolved) => {
            loading = false;
            page = resolved;
            subscribeOffers(resolved);
            emit();
          },
          () => { loading = false; },
        );
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          unsubscribeOffers?.();
          unsubscribeOffers = undefined;
        }
      };
    },
  };
  wifiPageStores.set(runtime, store);
  return store;
}

const statuses: Readonly<Record<Discovery["tag"], WifiStatus>> = {
  Scanning: "scanning", WifiOff: "off", NetworksFound: "ready", Unmanaged: "none", NoNetworks: "none",
};
const reasons: Readonly<Partial<Record<Discovery["tag"], string>>> = {
  Unmanaged: "Grace doesn’t manage this tablet, so Android shows the networks nearby.",
  NoNetworks: "No networks nearby.",
};
const actionLabels: Readonly<Record<ListAction, string>> = { NoAction: "", TurnOn: "Turn on", OpenPanel: "Open Android’s Wi-Fi", Rescan: "Look again" };
const fixSteps = "Check the password on the internet box; capitals count. If it still won’t join, ask whoever looks after this network.";
function connectivityProbeUrl(): string {
  const key = "CONNECTIVITY_CHECK_BASE_URL";
  const viteEnv: Readonly<Record<string, unknown>> = import.meta.env;
  const fromVite = viteEnv[`VITE_${key}`];
  if (typeof fromVite === "string" && fromVite.trim() !== "") return `${fromVite.trim().replace(/\/+$/, "")}/generate_204`;
  const fromProcess = typeof process !== "undefined" ? process.env[key] : undefined;
  if (typeof fromProcess === "string" && fromProcess.trim() !== "") return `${fromProcess.trim().replace(/\/+$/, "")}/generate_204`;
  return "http://connectivitycheck.gstatic.com/generate_204";
}

const showBrowser = { type: "visit", destination: "Browser" } as const;
const signInPage = () => ({ type: "changePage", browserInput: { tag: "Navigate", url: connectivityProbeUrl() } }) as const;
const unnamed: WifiNetwork = { name: "Internet connection" };
const portal: WifiNetwork = { name: "Wi-Fi network" };

export type WifiFrame = Omit<SettingsAppProps, "children" | "pageTitle" | "onBack" | "backLabel">;

const selectWifiWorkspace = (workspace: Workspace | undefined) => ({
  online: workspace?.device.connectivity === "Online",
  noInternet: workspace?.device.connectivity === "WifiOnly",
});

export function Wifi({ frame }: { frame: WifiFrame }) {
  const { online, noInternet } = useWorkspaceSelector(selectWifiWorkspace, shallowEqual);
  const { current, send, help } = useWorkspaceActions();
  const device = useSyncExternalStore(deviceWifiStore.subscribe, deviceWifiStore.get, deviceWifiStore.get);
  const name = useSyncExternalStore(networkName.subscribe, networkName.get, networkName.get);
  const onGetHelp = useCallback(() => {
    const helpEvent = networkStepEvent(current().device.connectivity);
    if (enabled(current(), helpEvent, "Person")) void send(helpEvent);
  }, [current, send]);
  const onAskGrace = useCallback(() => {
    void help("connectWifi");
  }, [help]);
  const onSignIn = useCallback(() => {
    if (!enabled(current(), showBrowser, "Person")) return;
    void send(showBrowser).then((exit) => {
      const nextPage = signInPage();
      if (Exit.isSuccess(exit) && enabled(current(), nextPage, "Person")) void send(nextPage);
    });
  }, [current, send]);
  if (!wifiPlugin || !graceWifi) return <SettingsApp {...frame}><PageText role="status">{online ? "Connected" : noInternet ? "Connected, but no internet" : "No internet connection"}</PageText></SettingsApp>;
  if (!device) return <SettingsApp {...frame}>{null}</SettingsApp>;
  return <WifiNetworks runtime={device} online={online} onSignIn={onSignIn} noInternet={noInternet ? { name: name ?? "Your Wi-Fi" } : undefined} onGetHelp={onGetHelp} onAskGrace={onAskGrace} frame={frame} />;
}

/** @model spec/app/shell.md */
export function WifiHelp({ frame, onBack }: { frame: WifiFrame; onBack: () => void }) {
  const name = useSyncExternalStore(networkName.subscribe, networkName.get, networkName.get);
  const [check, setCheck] = useState<"checking" | "still">();
  const recheck = () => {
    if (!wifiPlugin) return;
    setCheck("checking");
    void wifiPlugin.getConnectivity().then((status) => {
      window.dispatchEvent(new Event("android-network-changed"));
      setCheck(status.validated ? undefined : "still");
    }, () => { setCheck("still"); });
  };
  return (
    <SettingsApp {...frame} pageTitle="No internet" backLabel="Wi-Fi" onBack={onBack}>
      <WifiHelpPage name={name ?? "Your Wi-Fi"} check={check} onCheck={recheck} onChooseAnother={onBack} />
    </SettingsApp>
  );
}

const row = (offer: Offer): WifiNetwork => ({ id: offer.network.id, name: offer.name, signal: offer.signal, locked: offer.network.authentication !== "OpenNetwork" });

function failure(n: NetworkJoin) {
  if (n.phase !== "JoinFailed") return undefined;
  return n.selected.authentication === "SharedPassword" ? `${n.explanation} ${fixSteps}` : `${n.explanation} Move closer to the internet box and try again.`;
}

function PrivateEntry({ n, person, join, onAskGrace }: { n: NetworkJoin; person: (event: NetworkEvent) => void; join: (password: SecretWifiPassword) => void; onAskGrace?: () => void }) {
  const [password, setPassword] = useState("");
  return (
    <>
      <WifiJoinForm
        data-story='spec/app/network.md, "Story: Join the network I choose"'
        data-quint="join"
        network={ssidOf(n)} password={password} showPassword={n.privateVisible}
        onPasswordChange={(typed) => {
          setPassword(typed);
          if ((typed !== "") !== n.entryReady) person({ type: "reportEntry", version: n.version, ready: typed !== "" });
        }}
        onShowPasswordChange={(visible) => person({ type: "showPrivate", visible })}
        error={n.explanation && (helpOffered(n) ? `${n.explanation} ${fixSteps}` : n.explanation)}
        onJoin={() => { setPassword(""); join(Schema.decodeUnknownSync(Schemas.SecretWifiPassword)(password)); }} />
      {helpOffered(n) && onAskGrace && (
        <GraceOffer layout="row" className="mt-4 w-full" message="Still won’t join? Ask Grace to help." onAction={onAskGrace} />
      )}
    </>
  );
}

/** @model spec/app/network.md */
export function WifiNetworks({ runtime, online, onSignIn, noInternet, onGetHelp, onAskGrace, frame }: { runtime: WifiRuntime; online: boolean; onSignIn: () => void; noInternet?: WifiNetwork; onGetHelp?: () => void; onAskGrace?: () => void; frame: WifiFrame }) {
  const { state: n, can, send } = useMachine(runtime);
  const pageStore = wifiPageStoreFor(runtime);
  const page = useSyncExternalStore(pageStore.subscribe, pageStore.getPage, pageStore.getPage);
  const { nearby: offers, connected: identified, signInRequired, wifiValidated } = useSyncExternalStore(pageStore.subscribe, pageStore.getOffers, pageStore.getOffers);
  const offersById = useMemo(() => new Map(offers.map((offer) => [offer.network.id, offer])), [offers]);
  if (!n || !page) return <SettingsApp {...frame}>{null}</SettingsApp>;
  const person = (event: NetworkEvent) => { if (can(event, "Person")) void send(event, sentBy("Person")); };
  const run = (effect: Effect.Effect<void>) => void runtime.runPromise(effect);
  const attempt = (effect: Effect.Effect<void>) => void runtime.runPromise(Effect.andThen(effect, Effect.flatMap(Effect.service(Machine), (machine) => machine.get())))
    .then((next) => { if (next.phase === "PortalEntry") onSignIn(); }, () => undefined);
  const name = ssidOf(n);
  if (n.phase === "PrivateEntry") {
    return (
      <SettingsApp {...frame} pageTitle={`Join ${name}`} backLabel="Wi-Fi" onBack={() => person({ type: "cancel" })}>
        <PrivateEntry key={n.version} n={n} person={person} join={(password) => attempt(page.join(password))} onAskGrace={onAskGrace} />
      </SettingsApp>
    );
  }
  const connected = identified ?? (online ? unnamed : undefined);
  if (n.detail && connected) {
    const shown = connected.id === undefined ? undefined : offersById.get(connected.id);
    return (
      <SettingsApp {...frame} pageTitle={connected.name} backLabel="Wi-Fi" onBack={() => person({ type: "closeDetail" })}>
        <WifiNetworkPage
          data-story='spec/app/network.md, "Story: Join the network I choose"'
          data-quint="forget"
          name={connected.name} signal={connected.signal} locked={shown?.network.authentication === "SharedPassword"} forgetAsked={n.forgetAsked}
          onAskForget={() => person({ type: "askForget" })} onKeep={() => person({ type: "keepNetwork" })}
          onForget={() => { if (can({ type: "forget" }, "Person")) run(page.forget()); }} />
      </SettingsApp>
    );
  }
  const action = listAction(n.discovery);
  const act = () => {
    switch (action) {
      case "TurnOn": return run(page.turnOn());
      case "OpenPanel": return run(page.openPanel());
      case "Rescan": return person({ type: "rescan" });
      case "NoAction": return;
    }
  };
  const selected = offersById.get(n.selected.id);
  const chosen: WifiNetwork = selected ? row(selected) : { id: n.selected.id, name };
  const top: WifiCurrent | undefined =
    n.phase === "Joining" ? { ...chosen, state: "connecting" }
    : n.phase === "JoinFailed" ? { ...chosen, state: "failed", line: failure(n) }
    : wifiSignInOffered(n, signInRequired, wifiValidated) ? { ...(n.phase === "PortalEntry" ? chosen : identified ?? portal), state: "signIn" }
    : n.phase === "JoinUnconfirmed" ? { ...(connected ?? chosen), state: connected ? "connected" : "failed", line: `Android hasn’t confirmed the connection to ${name}.` }
    : connected ? { ...connected, state: "connected" }
    : noInternet ? { ...noInternet, signal: 3, state: "noInternet" } : undefined;
  const still = connected && top && top.id !== connected.id ? [{ ...connected, connected: true }] : [];
  const others = n.discovery.tag === "NetworksFound"
    ? n.discovery.networks.flatMap((network) => {
        const offer = offersById.get(network.id);
        return offer && network.id !== top?.id && network.id !== identified?.id && !(top?.state === "noInternet" && offer.name === top.name) ? [row(offer)] : [];
      })
    : [];
  return (
    <SettingsApp {...frame}>
      <WifiNetworkList status={statuses[n.discovery.tag]} current={top} networks={[...still, ...others]}
        expanded={n.expanded} onExpandedChange={(expanded) => person({ type: "expand", expanded })}
        onRetry={() => attempt(page.retry())} onSignIn={onSignIn} onGetHelp={onGetHelp}
        onOpenCurrent={identified ? () => person({ type: "openDetail" }) : undefined}
        onTurnOn={() => run(page.turnOn())}
        onSelect={(picked) => {
          const offer = offersById.get(picked);
          if (offer && can({ type: "choose", network: offer.network }, "Person")) attempt(page.choose(offer));
        }}
        noneLabel={reasons[n.discovery.tag]}
        action={action !== "NoAction" && (
          <Button
            variant="prominent"
            size="pill"
            data-story='spec/app/network.md, "Story: See why no networks are listed"'
            data-quint="listAction"
            onClick={act}
          >
            {actionLabels[action]}
          </Button>
        )} />
    </SettingsApp>
  );
}
