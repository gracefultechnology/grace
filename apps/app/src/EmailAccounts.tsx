// spec/app/accounts.md, "Story: Connect the email I already use"; spec/app/accounts.md, "Story: Choose what each email brings and take it off the tablet"; spec/app/accounts.md, "Only a provider this tablet can finish is offered"; spec/app/accounts.md, "Only the current sign-in attempt can add or renew an account"; spec/app/accounts.md, "An address at a listed company goes to that company’s own page"; spec/app/accounts.md, "Other email connects through its own servers, asking for them when the tablet cannot find them"; spec/app/accounts.md, "Mail settings can be looked up from her address, and fill the form for her to check"; spec/app/accounts.md, "Remove anyway discards the waiting email only after she confirms how much"; spec/app/accounts.md, "Nothing she types to sign in enters the tablet’s state"; spec/app/accounts.md, "The settings pages go back one step at a time"; spec/app/accounts.md, "Signing in again renews the same account"; spec/app/accounts.md, "Turning a use off hides it and keeps the account"; spec/app/accounts.md, "Removing asks first and waits for unsent email"; spec/app/setup.md, "An enrolled tablet offers one sign-in to update mail and calendar access"
import {
  type AccountColour, Alert, Button, EmailAccountList, EmailAccountPage, EmailAccountRow, type EmailProvider, emailProviders, MailServersForm,
  type MailServersFormProps, OtherEmailForm, type OtherEmailProblem, PageText, ProviderGrid, RemoveAccountDialog, SettingsApp, type SettingsAppProps, SignInSheet, Spinner,
} from "@repo/ui";
import { TriangleAlert } from "lucide-react";
import { type ReactNode, useState } from "react";
import { type Account, type AccountPage, type Accounts, companyNotReady, type Event, type Lookup, type Problem, type Provider, providerOf } from "../gen/app__accounts.ts";
import { type Setup, showsMailLeaseUpgrade } from "../gen/app__setup.ts";
import { accountStatus, unsent } from "../gen/app__mailboxes.ts";
import { WindowNotice } from "./Notices.tsx";
import { domainOf } from "./accounts.vibe";
import { secretPassword } from "./connector.vibe";
import { type MailInstance, useAccountIds, useAccounts, useSetupSelector, useSignIns, useWorkspace, WithMailboxes } from "./useApp.ts";

type Frame = Omit<SettingsAppProps, "children" | "pageTitle" | "backLabel" | "onBack">;

const providers = { Gmail: "gmail", Outlook: "outlook", Yahoo: "yahoo", ICloud: "icloud", Aol: "aol", OtherEmail: "other" } as const satisfies Record<Provider, EmailProvider>;
const chosen: Record<EmailProvider, Provider> = { gmail: "Gmail", outlook: "Outlook", yahoo: "Yahoo", icloud: "ICloud", aol: "Aol", other: "OtherEmail" };
const chosenProviders = Object.values(chosen);
const tiles = new Map((Object.keys(providers) as Provider[]).map((p) => [`prov-${p}`, providers[p]]));
const colours = [1, 2, 3, 4, 5] as const satisfies readonly AccountColour[];
const home = "Email & calendar";
const add = "Add an email";
const other = "Other email";
const accountPage = { type: "chooseSettingsPage", page: "AccountSettings" } as const;

const lookups = { NotLookedUp: undefined, LookingUp: "looking", LookupFound: "found", LookupMissed: "missing" } as const satisfies Record<Lookup, MailServersFormProps["lookup"]>;

const notices: Partial<Record<Problem, string>> = {
  AlreadyOnTablet: "This email is already on the tablet.",
  SignInUnfinished: "Signing in wasn’t finished. You can try again.",
  WorkplaceMustApprove: "Your workplace must approve Grace first. Ask the person who looks after email there.",
};

function header(page: AccountPage, registry: Accounts, shown: Account | undefined): { pageTitle?: string; backLabel?: string } {
  switch (page) {
    case "AccountList": return {};
    case "AddAccount": return { pageTitle: add, backLabel: home };
    case "OtherEmailPage": return { pageTitle: other, backLabel: registry.accounts.length > 0 ? add : home };
    case "MailServersPage": return { pageTitle: "Mail settings", backLabel: other };
    case "AccountDetail": return { pageTitle: shown?.name, backLabel: home };
    default: {
      const _exhaustive: never = page;
      return _exhaustive;
    }
  }
}

function otherProblem(registry: Accounts): OtherEmailProblem | undefined {
  const listed = providerOf(registry.signIn.domain);
  if (registry.problem === "ListedProvider" && listed !== "OtherEmail") return { kind: "listedProvider", provider: providers[listed] };
  return registry.problem === "PasswordRefused" || registry.problem === "AppPasswordNeeded" || registry.problem === "TwoStepNeeded" ? { kind: "passwordRefused" } : undefined;
}

const selectGraceAccount = (setup: Setup | undefined) => setup?.graceAccount;

/** @model spec/app/accounts.md */
// spec/app/email.md, "Story: Connect the mailbox I choose"
export function EmailAccounts(frame: Frame) {
  const { accounts, can, send } = useAccounts();
  const ids = useAccountIds();
  if (!accounts) return null;
  return <WithMailboxes ids={ids}>{(boxes) => <Settings registry={accounts} can={can} send={send} boxes={boxes} frame={frame} />}</WithMailboxes>;
}

function Settings({ registry, can, send, boxes, frame }: {
  registry: Accounts;
  can: (event: Event) => boolean;
  send: (event: Event) => Promise<unknown>;
  boxes: readonly MailInstance[];
  frame: Frame;
}) {
  const { guide, askGrace, can: canOnDesk, send: sendOnDesk } = useWorkspace();
  const account = useSetupSelector(selectGraceAccount);
  const flows = useSignIns();
  const [otherDraft, setOtherDraft] = useState({ name: "", address: "" });
  const offer = (event: Event) => can(event) ? () => void send(event) : undefined;
  const sources = boxes.map((b) => ({ account: b.id, mailbox: b.state }));
  const status = (id: number) => {
    const state = boxes.find((b) => b.id === id)?.state;
    if (companyNotReady(registry, id) && state?.connection !== "Connected") return "notReady";
    return state && accountStatus(state) === "MailNeedsSignIn" ? "needsSignIn" : "connected";
  };
  const colour = (a: Account) => colours[a.colour] ?? colours[0];
  const shown = registry.accounts.find((a) => a.id === registry.shown);
  const { signIn, page, problem } = registry;
  const sheet = signIn.stage === "ProviderPage";
  const pointAt = <Target extends string>(idOf: (target: string) => Target | undefined) => sheet ? undefined : guide(idOf);

  const choosing = (page === "AccountList" || page === "AddAccount") && chosenProviders.some((provider) => can({ type: "chooseProvider", provider }));
  const choose = choosing ? (provider: EmailProvider) => {
    if (provider === "other") setOtherDraft({ name: "", address: "" });
    offer({ type: "chooseProvider", provider: chosen[provider] })?.();
  } : undefined;
  const grid = {
    "data-story": 'spec/app/accounts.md, "Story: Connect the email I already use"', "data-quint": "chooseProvider",
    offered: registry.offered.map((provider) => providers[provider]), onChoose: choose,
    onGraceAccount: canOnDesk(accountPage) ? () => void sendOnDesk(accountPage) : undefined,
  };
  const tileGuide = pointAt((target) => tiles.get(target));
  const rowGuide = pointAt((target) => registry.accounts.some((a) => target === `acc-${a.id}`) ? target : undefined);
  const notice = notices[problem];
  const alert = notice && <Alert variant="caution" icon={<TriangleAlert size={26} strokeWidth={2.2} />} className="mb-4 max-w-[620px]">{notice}</Alert>;

  const content = (): ReactNode => {
    switch (page) {
      case "AccountList":
        return registry.accounts.length === 0 ? (
          <EmailAccountList empty>
            {alert}
            <ProviderGrid {...grid} onAskGrace={askGrace("connectEmail")} guide={tileGuide} />
          </EmailAccountList>
        ) : (
          <EmailAccountList onAdd={offer({ type: "addAccount" })} guide={pointAt((target) => target === "acadd" ? "add" : undefined)}>
            {registry.accounts.map((a) => (
              <EmailAccountRow key={a.id} address={a.address} provider={providers[a.provider]} uses={a.use} status={status(a.id)} colour={colour(a)}
                onOpen={offer({ type: "openAccount", id: a.id })} guide={rowGuide?.targetId === `acc-${a.id}` ? { kind: rowGuide.kind, title: rowGuide.title, onClose: rowGuide.onClose } : undefined} />
            ))}
          </EmailAccountList>
        );
      case "AddAccount":
        return <>{alert}<ProviderGrid {...grid} bare guide={tileGuide} /></>;
      case "OtherEmailPage": {
        const renewing = registry.accounts.find((a) => a.id === signIn.renewing);
        const defaultAddress = renewing?.address || otherDraft.address || undefined;
        const defaultName = renewing?.fromName || otherDraft.name || flows.owner;
        return (
          <>
            {problem === "SignInUnfinished" && alert}
            <OtherEmailForm key={renewing?.id ?? 0} defaultAddress={defaultAddress} defaultName={defaultName} problem={otherProblem(registry)}
              checking={signIn.stage === "CheckingOther"} accepts={(address) => can({ type: "submitOther", domain: domainOf(address) })}
              onNext={({ name, address, password }) => {
                setOtherDraft({ name, address });
                void flows.other({ name, address, password: secretPassword(password) });
              }} />
          </>
        );
      }
      case "MailServersPage":
        return (
          <MailServersForm key={`${signIn.domain}|${signIn.incoming}|${signIn.outgoing}`} domain={signIn.domain} connecting={signIn.stage === "CheckingServers"}
            refused={problem === "ServersRefused"} lookup={lookups[signIn.lookup]}
            defaultServers={signIn.lookup === "LookupFound" ? { incoming: signIn.incoming, outgoing: signIn.outgoing } : undefined}
            onConnect={can({ type: "submitServers" }) ? (servers) => void flows.servers(servers) : undefined}
            onLookUp={can({ type: "lookUpServers" }) || signIn.lookup === "LookingUp" ? () => void flows.lookUp() : undefined}
            onAskGrace={askGrace("mailServers")} />
        );
      case "AccountDetail": {
        if (!shown) return null;
        const waiting = unsent(sources, shown.id);
        return (
          <>
            {alert}
            <EmailAccountPage address={shown.address} provider={providers[shown.provider]} status={status(shown.id)} uses={shown.use} colour={colour(shown)}
              onUseChange={can({ type: "setUse", id: shown.id, use: shown.use }) ? (use, on) => offer({ type: "setUse", id: shown.id, use: { ...shown.use, [use]: on } })?.() : undefined}
              onSignInAgain={offer({ type: "signInAgain", id: shown.id })} onRemove={offer({ type: "requestRemoval", id: shown.id })} />
            <RemoveAccountDialog open={registry.removing === shown.id} name={shown.name} keeper={shown.provider === "OtherEmail" ? shown.name : emailProviders[providers[shown.provider]].name}
              waiting={waiting} discarding={registry.discarding} onRemove={offer({ type: "removeAccount", id: shown.id, waiting })}
              onRemoveAnyway={offer({ type: "removeAnyway", id: shown.id, waiting })} onDiscard={offer({ type: "discardAndRemove", id: shown.id, waiting })}
              onKeep={offer({ type: "keepAccount" })}
              onOpenChange={(open) => { if (!open) offer({ type: "keepAccount" })?.(); }} />
          </>
        );
      }
      default: {
        const _exhaustive: never = page;
        return _exhaustive;
      }
    }
  };

  const goBack = offer({ type: "goBack" });
  const back = goBack && page === "OtherEmailPage" ? () => { setOtherDraft({ name: "", address: "" }); goBack(); } : goBack;
  const company = emailProviders[providers[signIn.provider]].name;
  const provider = sheet ? flows.page : undefined;
  return (
    <SettingsApp {...frame} {...header(page, registry, shown)} guide={sheet ? undefined : frame.guide} onBack={back}>
      {page === "AccountList" && !sheet && account !== undefined && showsMailLeaseUpgrade(account) && canOnDesk(accountPage) && (
        <div
          className="flex flex-col items-start gap-3"
          data-story='spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"'
          data-quint="showsMailLeaseUpgrade"
        >
          <PageText>Sign in again to use email and calendar.</PageText>
          <Button variant="prominent" size="pill" onClick={() => void sendOnDesk(accountPage)}>Go to Account</Button>
        </div>
      )}
      {content()}
      <SignInSheet open={sheet} owner={company} host={provider?.host || undefined} onCancel={offer({ type: "cancelSignIn" })}>
        {provider?.inSheet ? (
          <iframe src={provider.url} title={`${company}’s own sign-in page`} sandbox="allow-forms allow-scripts" referrerPolicy="no-referrer" className="block size-full border-0" />
        ) : (
          <div className="m-auto flex max-w-[460px] flex-col items-center gap-6 p-8 text-center text-body">
            <Spinner />
            <p>Sign in on {company}’s own page. The tablet waits here until you finish.</p>
          </div>
        )}
      </SignInSheet>
      {flows.note && <WindowNotice key={flows.note.id}>{flows.note.text}</WindowNotice>}
    </SettingsApp>
  );
}
