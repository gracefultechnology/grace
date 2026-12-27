// spec/app/setup.md, "Paying happens on Stripe's own page, which only her tap opens"; spec/app/setup.md, "Each state has one sentence and one action"; spec/app/accounts.md, "Only a provider this tablet can finish is offered"; spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/setup.md, "An enrolled tablet offers one sign-in to update mail and calendar access"; spec/app/setup.md, "Google sign-in stays with the surface that started it"; spec/app/setup.md, "Google mail and calendar access requires separate consent for the Grace account"; spec/app/setup.md, "When connecting Google on the tablet adds it as a way to sign in, she is told"; spec/app/setup.md, "A Google connection Grace could not read back is not called a failure"
import { AccountFacts, Button, Dialog, DialogContent, DialogTitle, GraceOffer, Input, PageText, RetryNotice } from "@repo/ui";
import { Effect, Exit, Schema } from "effect";
import { useId, useState, useTransition } from "react";
import { Schemas as SetupSchemas } from "../gen/app__setup.effect.vibe";
import { useMachine } from "../gen/app__setup.react.ts";
import { accountDetails, accountNeed, accountNeedWords, type GracePlan, googleConnectFailedWords, googleNotConnectedWords, googleSettings, googleSignInTold, googleSignInWords, googleUncheckedWords, hasActiveSubscription, mayBeginDeviceSignIn, mayBeginMailLeaseUpgrade, mayCancelMailLeaseUpgrade, mayCheckAccountAgain, mayCleanupLegacySignIn, mayOpenBillingPortal, mayOpenPaymentPage, mayRedeemMembershipCode, mayStartCheckout, mayUseTabletEmailCode, paymentAwaited, paymentAwaitedWords, paymentFailedBesideThePlan, paymentNeeded, planDateWords, planWords, showsMailLeaseUpgrade, showsTabletSignIn, tabletSignInRejected } from "../gen/app__setup.ts";
import { AccountActions, noGoogleAnswer, type Operation, type PayerPage } from "./graceAccount.vibe";
import { PayerCode } from "./PayerCode.tsx";
import { useRuntime } from "./useApp.ts";
import { companyInWords, graceAccountOffers, namesTogether, notReadyCompanies } from "./emailCompanies.ts";
import { GraceSignInCode } from "./GraceSignInCode.tsx";

const offeredHere = `Only ${namesTogether(graceAccountOffers.map(companyInWords))} can connect for now. `;
const notReadyHere = `${namesTogether(notReadyCompanies(graceAccountOffers))} aren’t ready yet, but you can still read them on their own websites.`;

const planDay = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });

function planFacts(plan: GracePlan) {
  const { standing, until, allowanceBackAt } = plan;
  const dated = planDateWords(standing);
  return [
    { label: "Subscription", value: planWords(standing) },
    ...(dated !== "" && until > 0 ? [{ label: dated, value: planDay.format(until) }] : []),
    ...(paymentFailedBesideThePlan(plan) ? [{ label: "Your own payment", value: "Didn’t go through" }] : []),
    ...(allowanceBackAt > 0 ? [{ label: "Used up until", value: planDay.format(allowanceBackAt) }] : []),
  ];
}

const paymentBinding = { "data-story": 'spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"', "data-quint": "mayOpenPaymentPage", "data-tablet-only": "true" };

function useAccountOperations() {
  const runtime = useRuntime();
  const setup = useMachine(runtime).state;
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState<Operation["kind"]>();
  const [google, setGoogle] = useState(noGoogleAnswer);
  const run = (operation: Operation, onSuccess?: () => void) => startTransition(async () => {
    setFailed(undefined);
    setGoogle(noGoogleAnswer);
    const result = await runtime.runPromiseExit(Effect.flatMap(AccountActions, (actions) => actions.answer(operation)));
    if (Exit.isSuccess(result)) setGoogle(result.value.google);
    if (Exit.isSuccess(result) && result.value.done) onSuccess?.();
    else setFailed(operation.kind);
  });
  const showPayer = (onShown: (page: PayerPage) => void) => startTransition(async () => {
    setFailed(undefined);
    const result = await runtime.runPromiseExit(Effect.flatMap(AccountActions, (actions) => actions.payerPage()));
    if (Exit.isSuccess(result) && result.value !== undefined) onShown(result.value);
    else setFailed("checkout");
  });
  return { setup, pending, failed, google, run, showPayer };
}

/** @model spec/app/setup.md */
export function GoogleConnection({ onSetUp, onAskGrace }: { onSetUp: () => void; onAskGrace?: () => void }) {
  const { setup, pending, failed, google, run } = useAccountOperations();
  const addressId = useId();
  const account = setup?.graceAccount;
  const link = setup?.googleLink;
  if (account === undefined || link === undefined || account.tag === "CheckingAccount") {
    return <PageText role="status">Checking your account…</PageText>;
  }
  const shown = googleSettings(account, link, "EmailCalendarSettings");
  const failedWords = failed === undefined ? "" : failed === "disconnectGoogle" ? "Grace couldn’t disconnect Google. Try again." : googleConnectFailedWords(google, account, link);
  const unchecked = failedWords === googleUncheckedWords;
  return (
    <section data-sensitive="true" aria-busy={pending || undefined} className="flex flex-col items-start gap-5">
      {failedWords !== "" && !unchecked && <RetryNotice role="alert">{failedWords}</RetryNotice>}
      {unchecked && <PageText role="status" data-story='spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"' data-quint="googleConnectFailedWords">{failedWords}</PageText>}
      {googleSignInTold(google, account) && <PageText role="status" data-story='spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"' data-quint="googleSignInTold">{googleSignInWords}</PageText>}
      {shown.tag === "SetUpGraceFirst" ? (
        <>
          <PageText>First, set up Grace. Then your email and calendar can come here.</PageText>
          <Button variant="prominent" size="pill" onClick={onSetUp}>Set up Grace</Button>
        </>
      ) : shown.tag === "GoogleAccount" ? (
        <>
          <AccountFacts facts={[{ label: "Google connected", value: shown.email }]} />
          {shown.offered && (
            <div className="flex max-w-full flex-wrap gap-3">
              <Button variant="tinted" size="pill" disabled={pending} onClick={() => run({ kind: "connectGoogle", expectedEmail: shown.email })}>Reconnect Google</Button>
              <Button variant="tinted-warn" size="pill" disabled={pending} onClick={() => run({ kind: "disconnectGoogle" })}>Disconnect Google</Button>
            </div>
          )}
        </>
      ) : shown.tag === "ConnectGoogle" ? (
        <>
          <PageText>Get your email and calendar here.</PageText>
          <form className="flex max-w-full flex-col items-start gap-3" onSubmit={(event) => {
            event.preventDefault();
            const address = new FormData(event.currentTarget).get("google-email");
            run({ kind: "connectGoogle", expectedEmail: typeof address === "string" ? address.trim() : "" });
          }}>
            {shown.asksAddress && (
              <>
                <label htmlFor={addressId}>Google email address</label>
                <Input id={addressId} name="google-email" type="email" autoComplete="email" disabled={pending} required />
              </>
            )}
            <Button
              type="submit"
              variant="prominent"
              size="pill"
              disabled={pending}
              data-story='spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"'
              data-quint="mayStartGoogleConsent"
              data-tablet-only="true"
              className="max-sm:h-auto max-sm:min-h-16 max-sm:max-w-full max-sm:px-4 max-sm:whitespace-normal"
            >
              Connect Gmail and Calendar
            </Button>
          </form>
          {onAskGrace && <GraceOffer layout="row" className="w-full" message="Not sure how? Ask Grace to help." onAction={onAskGrace} />}
        </>
      ) : !unchecked && <PageText role="status">Email and calendar can’t connect right now.</PageText>}
      <PageText tone="secondary">{shown.tag === "GoogleCannotConnect" ? notReadyHere : offeredHere + notReadyHere}</PageText>
    </section>
  );
}

function forgetReturnFailure() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("authError") && !url.searchParams.has("googleConnectionError")) return;
  url.searchParams.delete("authError");
  url.searchParams.delete("googleConnectionError");
  window.history.replaceState(undefined, "", url);
}

/** @model spec/app/setup.md */
export function GraceAccountSettings() {
  const { setup, pending, failed, run: operate, showPayer } = useAccountOperations();
  const snapshot = setup?.graceAccount;
  const [returnFailed, setReturnFailed] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("authError") === "google_failed") return "Google sign-in didn’t finish.";
    if (params.get("googleConnectionError") === "authorization_failed") return googleNotConnectedWords;
    return "";
  });
  const [confirmation, setConfirmation] = useState<"signOut" | "cleanupLegacySignIn">();
  const [provider, setProvider] = useState<"email" | "sms">();
  const [payer, setPayer] = useState<PayerPage & { accountId: string }>();
  const [paymentShownTo, setPaymentShownTo] = useState("");
  const membershipCodeId = useId();
  const run = (operation: Operation, onSuccess?: () => void) => {
    setReturnFailed("");
    forgetReturnFailure();
    operate(operation, () => {
      setConfirmation(undefined);
      onSuccess?.();
    });
  };
  const tabletRequested = setup !== undefined && showsTabletSignIn(setup.tabletSignIn);
  const signedIn = snapshot?.tag === "GraceSignedIn";
  const member = snapshot === undefined ? undefined : accountDetails(snapshot);
  const needsCleanup = snapshot !== undefined && mayCleanupLegacySignIn(snapshot);
  const accountAction = needsCleanup ? "cleanupLegacySignIn" : signedIn || snapshot?.tag === "GraceDeviceSignedIn" ? "signOut" : undefined;
  const confirmingSignOut = accountAction !== undefined && confirmation === accountAction;
  const canRetry = snapshot !== undefined && mayCheckAccountAgain(snapshot);
  const rejected = snapshot !== undefined && tabletSignInRejected(snapshot);
  const need = snapshot === undefined ? "NoAccountNeed" : accountNeed(snapshot);
  const memberId = member?.tag === "TabletAccountKnown" ? member.accountId : "";
  const pay = (kind: "checkout" | "portal") => run({ kind }, () => setPaymentShownTo(memberId));
  const paid = snapshot !== undefined && hasActiveSubscription(snapshot) && !paymentAwaited(snapshot);
  if (paid && payer !== undefined) setPayer(undefined);
  if (paid && !pending && paymentShownTo !== "") setPaymentShownTo("");
  const onTablet = snapshot?.tag === "GraceDeviceSignedIn";
  const failureMessage = failed === "checkout" || failed === "portal" ? "Grace couldn’t open the payment page. Try again." : failed === "signIn" || failed === "beginLeaseUpgrade" ? "Google sign-in didn’t finish. Try again." :
    failed === "sendCode" ? "Grace couldn’t send a sign-in code. Try again." :
    failed === "verifyCode" ? "Grace couldn’t verify your sign-in. Check the latest code or go back to sign in with Google." :
    failed === "redeemMembershipCode" ? "Grace couldn’t redeem that code. Check it and try again." : "Grace couldn’t finish that request. Try again.";
  return (
    <section data-sensitive="true" aria-busy={pending || undefined} className="flex flex-col items-start gap-5">
      {returnFailed && <RetryNotice role="alert">{returnFailed}</RetryNotice>}
      {failed && (failed !== "authorizeDevice" || tabletRequested) && <RetryNotice role="alert">{failureMessage}</RetryNotice>}
      {snapshot === undefined || snapshot.tag === "CheckingAccount" ? <PageText role="status">Checking your account…</PageText> : null}
      {need !== "NoAccountNeed" && <PageText role="status" data-story='spec/app/setup.md, "Story: Know when my Grace account needs me"' data-quint="accountNeedWords">{accountNeedWords(need)}</PageText>}
      {snapshot?.tag === "GraceSignedOut" && (provider === undefined ? (
        <div className="flex flex-wrap gap-3">
          {snapshot.google && (
            <Button
              variant="prominent"
              size="pill"
              disabled={pending}
              data-story='spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"'
              data-quint="mayStartGoogleSignIn"
              onClick={() => run({ kind: "signIn" })}
            >
              Continue with Google
            </Button>
          )}
          {snapshot.emailCode && <Button variant="tinted" size="pill" disabled={pending} onClick={() => setProvider("email")}>Use email</Button>}
          {snapshot.smsCode && <Button variant="tinted" size="pill" disabled={pending} onClick={() => setProvider("sms")}>Use a text message</Button>}
          {!snapshot.google && !snapshot.emailCode && !snapshot.smsCode && <RetryNotice role="status" retrying={pending} onRetry={() => run({ kind: "refresh" })}>Sign-in is unavailable.</RetryNotice>}
        </div>
      ) : (
        <GraceSignInCode provider={provider} pending={pending} run={run} onClose={() => setProvider(undefined)} />
      ))}
      {canRetry && <RetryNotice role="status" retrying={pending} onRetry={() => run({ kind: "refresh" })}>Grace couldn’t check your account.</RetryNotice>}
      {snapshot !== undefined && mayBeginDeviceSignIn(snapshot) && (provider === "email" && mayUseTabletEmailCode(snapshot) ? (
        <GraceSignInCode provider="email" pending={pending} run={run} onClose={() => setProvider(undefined)}
          onBack={() => run({ kind: "cancelSignInCode" }, () => setProvider(undefined))} />
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button
            variant="prominent"
            size="pill"
            disabled={pending}
            data-story='spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"'
            data-quint="mayBeginDeviceSignIn"
            onClick={() => run({ kind: "signIn" })}
          >
            Sign in with Google
          </Button>
          {mayUseTabletEmailCode(snapshot) && <Button variant="tinted" size="pill" disabled={pending} onClick={() => setProvider("email")}>Use email</Button>}
        </div>
      ))}
      {tabletRequested && (
        <>
          <PageText>Sign in on your tablet{signedIn && snapshot.email ? ` as ${snapshot.email}` : ""}?</PageText>
          <div className="flex flex-wrap gap-3">
            {signedIn && (
              <Button
                variant="prominent"
                size="pill"
                disabled={pending}
                data-story='spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"'
                data-quint="confirmTabletSignIn"
                data-tablet-only="true"
                onClick={() => run({ kind: "authorizeDevice", expectedAccountId: snapshot.accountId })}
              >
                Sign in on tablet
              </Button>
            )}
            <Button variant="tinted" size="pill" onClick={() => run({ kind: "cancelDevice" })}>Cancel tablet sign-in</Button>
          </div>
        </>
      )}
      {snapshot?.tag === "GraceDeviceSignedIn" && (
        <>
          {rejected ? (
            <Button variant="prominent" size="pill" disabled={pending || confirmingSignOut} onClick={() => run({ kind: "signOut" })}>Sign in again</Button>
          ) : showsMailLeaseUpgrade(snapshot) ? (
            <>
              <PageText role="status">{snapshot.mailLeaseUpgrade.tag === "LeaseUpgradeAcknowledgmentPending" ? "Finishing sign-in…" : "Sign in again to use email and calendar."}</PageText>
              {mayBeginMailLeaseUpgrade(snapshot) && <Button variant="prominent" size="pill" disabled={pending || confirmingSignOut}
                onClick={() => run({ kind: "beginLeaseUpgrade" })}>Sign in again</Button>}
              {mayCancelMailLeaseUpgrade(snapshot) && <Button variant="tinted" size="pill"
                onClick={() => run({ kind: "cancelLeaseUpgrade" })}>Cancel</Button>}
            </>
          ) : member?.tag === "TabletAccountUnavailable" && <PageText role="status">This tablet is signed in.</PageText>}
        </>
      )}
      {snapshot !== undefined && member?.tag === "TabletAccountKnown" && (
        <>
          <AccountFacts facts={[
            { label: "Signed in", value: member.email || "Grace member" },
            ...planFacts(member.plan),
          ]} />
          {paymentShownTo === member.accountId && paymentAwaited(snapshot) && <PageText role="status">{paymentAwaitedWords}</PageText>}
          {onTablet && mayStartCheckout(snapshot) && (
            <>
              <PageText>You pay on Stripe’s own page, in your tablet’s browser. Grace never sees the card.</PageText>
              <div className="flex max-w-full flex-wrap gap-3">
                <Button variant="prominent" size="pill" {...paymentBinding} disabled={pending || confirmingSignOut || !mayOpenPaymentPage(snapshot, "PayHere", "HerTap")} onClick={() => pay("checkout")}>Pay here</Button>
                <Button variant="tinted" size="pill" {...paymentBinding} disabled={pending || confirmingSignOut || !mayOpenPaymentPage(snapshot, "SomeoneElsePays", "HerTap")}
                  onClick={() => showPayer((page) => { setPayer({ ...page, accountId: member.accountId }); setPaymentShownTo(member.accountId); })}>Someone else will pay</Button>
              </div>
            </>
          )}
          {mayOpenPaymentPage(snapshot, "ChangeCard", "HerTap") && (
            <>
              <PageText>This opens Grace’s website. Sign in there with the same account to change your card or cancel.</PageText>
              <Button variant={paymentNeeded(member.plan) ? "prominent" : "tinted"} size="pill" {...paymentBinding} disabled={pending || confirmingSignOut} onClick={() => pay("portal")}>{paymentNeeded(member.plan) ? "Fix the payment" : "Manage subscription"}</Button>
            </>
          )}
          {!onTablet && mayStartCheckout(snapshot) && (
            <Button variant="prominent" size="pill" disabled={pending || confirmingSignOut} onClick={() => run({ kind: "checkout" })}>Subscribe</Button>
          )}
          {mayOpenBillingPortal(snapshot) && (
            <Button variant="prominent" size="pill" disabled={pending || confirmingSignOut} onClick={() => run({ kind: "portal" })}>Manage subscription</Button>
          )}
          {mayRedeemMembershipCode(snapshot) && (
            <form key={member.accountId} className="flex flex-col items-start gap-3" onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const code = new FormData(form).get("membership-code");
              if (typeof code === "string") {
                const secretCode = Schema.decodeUnknownSync(SetupSchemas.SecretRedemptionCode)(code);
                run({ kind: "redeemMembershipCode", code: secretCode, expectedAccountId: member.accountId }, () => form.reset());
              }
            }}>
              <label htmlFor={membershipCodeId}>Membership code</label>
              <Input id={membershipCodeId} name="membership-code" autoComplete="off" autoCapitalize="characters" spellCheck={false}
                disabled={pending || confirmingSignOut} required />
              <Button type="submit" variant="tinted" size="pill" disabled={pending || confirmingSignOut}>Redeem code</Button>
            </form>
          )}
        </>
      )}
      {payer !== undefined && payer.accountId === memberId && snapshot !== undefined && mayOpenPaymentPage(snapshot, "SomeoneElsePays", "HerTap") && <PayerCode page={payer} onClose={() => setPayer(undefined)} />}
      {accountAction && (
        <>
          <Button variant="tinted-warn" size="pill" disabled={pending} onClick={() => setConfirmation(accountAction)}>{needsCleanup ? "Clear old sign-in" : "Sign out"}</Button>
          <Dialog open={confirmingSignOut} onOpenChange={(open) => { if (!open && !pending) setConfirmation(undefined); }}>
            <DialogContent className="gap-0">
              <DialogTitle>{needsCleanup ? "Clear the old sign-in?" : "Sign out of Grace?"}</DialogTitle>
              <p className="m-0 mt-2 text-body-lg leading-[30px] text-muted-foreground">
                {needsCleanup ? "Then you can set up Grace again." : "Grace can’t talk with you or read your email and calendar until you set her up again."}
              </p>
              {failed === accountAction && <RetryNotice role="alert" className="mt-4">{failureMessage}</RetryNotice>}
              <div className="mt-6 flex flex-col gap-3">
                <Button variant="tinted-warn" size="pill" className="w-full" loading={pending} onClick={() => run({ kind: accountAction })}>{needsCleanup ? "Confirm clearing old sign-in" : "Confirm sign out"}</Button>
                <Button variant="tinted" size="pill" className="w-full" disabled={pending} onClick={() => setConfirmation(undefined)}>{needsCleanup ? "Cancel" : "Stay signed in"}</Button>
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}
    </section>
  );
}
