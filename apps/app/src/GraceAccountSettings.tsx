// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/setup.md, "An enrolled tablet offers one sign-in to update mail and calendar access"; spec/app/setup.md, "Google sign-in stays with the surface that started it"; spec/app/setup.md, "Google mail and calendar access requires separate consent for the Grace account"
import { AccountFacts, Button, Input, PageHeading, PageText, RetryNotice } from "@repo/ui";
import { Effect, Exit } from "effect";
import { useId, useState, useTransition } from "react";
import { useMachine } from "../gen/app__setup.react.ts";
import { accountDetails, hasActiveSubscription, mayBeginDeviceSignIn, mayBeginMailLeaseUpgrade, mayCancelMailLeaseUpgrade, mayCheckAccountAgain, mayCleanupLegacySignIn, mayOfferGoogleLink, mayOpenBillingPortal, mayRedeemMembershipCode, mayStartCheckout, mayUseTabletEmailCode, showsMailLeaseUpgrade, showsTabletSignIn } from "../gen/app__setup.ts";
import { AccountActions, type Operation } from "./graceAccount.vibe";
import { useRuntime } from "./useApp.ts";
import { GraceSignInCode } from "./GraceSignInCode.tsx";

/** @model spec/app/setup.md */
export function GraceAccountSettings() {
  const runtime = useRuntime();
  const setup = useMachine(runtime).state;
  const snapshot = setup?.graceAccount;
  const link = setup?.googleLink;
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState<Operation["kind"]>();
  const [returnFailed, setReturnFailed] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("authError") === "google_failed") return "Google sign-in didn’t finish.";
    if (params.get("googleConnectionError") === "authorization_failed") return "Google didn’t connect. Check which account you chose and try again.";
    return "";
  });
  const [confirmation, setConfirmation] = useState<"signOut" | "cleanupLegacySignIn">();
  const [provider, setProvider] = useState<"email" | "sms">();
  const googleAddressId = useId();
  const membershipCodeId = useId();
  const run = (operation: Operation, onSuccess?: () => void) => startTransition(async () => {
    setFailed(undefined);
    setReturnFailed("");
    const result = await runtime.runPromiseExit(Effect.flatMap(AccountActions, (actions) => actions.run(operation)));
    if (Exit.isSuccess(result) && result.value) {
      setConfirmation(undefined);
      onSuccess?.();
    }
    else setFailed(operation.kind);
  });
  const tabletRequested = setup !== undefined && showsTabletSignIn(setup.tabletSignIn);
  const signedIn = snapshot?.tag === "GraceSignedIn";
  const member = snapshot === undefined ? undefined : accountDetails(snapshot);
  const needsCleanup = snapshot !== undefined && mayCleanupLegacySignIn(snapshot);
  const accountAction = needsCleanup ? "cleanupLegacySignIn" : signedIn || snapshot?.tag === "GraceDeviceSignedIn" ? "signOut" : undefined;
  const confirmingSignOut = accountAction !== undefined && confirmation === accountAction;
  const canRetry = snapshot !== undefined && mayCheckAccountAgain(snapshot);
  const active = snapshot !== undefined && hasActiveSubscription(snapshot);
  const failureMessage = failed === "signIn" || failed === "beginLeaseUpgrade" ? "Google sign-in didn’t finish. Try again." :
    failed === "connectGoogle" ? "Google didn’t connect. Check which account you chose and try again." :
    failed === "sendCode" ? "Grace couldn’t send a sign-in code. Try again." :
    failed === "verifyCode" ? "Grace couldn’t verify your sign-in. Check the latest code or go back to sign in with Google." :
    failed === "redeemMembershipCode" ? "Grace couldn’t redeem that code. Check it and try again." : "Grace couldn’t finish that request. Try again.";
  return (
    <section data-sensitive="true" aria-busy={pending || undefined} className="flex flex-col items-start gap-5">
      <PageHeading>Grace account</PageHeading>
      {returnFailed && <RetryNotice role="alert">{returnFailed}</RetryNotice>}
      {failed && (failed !== "authorizeDevice" || tabletRequested) && <RetryNotice role="alert">{failureMessage}</RetryNotice>}
      {snapshot === undefined || snapshot.tag === "CheckingAccount" ? <PageText role="status">Checking your account…</PageText> : null}
      {snapshot?.tag === "GraceSignedOut" && (provider === undefined ? (
        <div className="flex flex-wrap gap-3">
          {snapshot.google && <Button variant="prominent" size="pill" disabled={pending} onClick={() => run({ kind: "signIn" })}>Continue with Google</Button>}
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
          <Button variant="prominent" size="pill" disabled={pending} onClick={() => run({ kind: "signIn" })}>Sign in with Google</Button>
          {mayUseTabletEmailCode(snapshot) && <Button variant="tinted" size="pill" disabled={pending} onClick={() => setProvider("email")}>Use email</Button>}
        </div>
      ))}
      {tabletRequested && (
        <>
          <PageText>Sign in on your tablet{signedIn && snapshot.email ? ` as ${snapshot.email}` : ""}?</PageText>
          <div className="flex flex-wrap gap-3">
            {signedIn && <Button variant="prominent" size="pill" disabled={pending} onClick={() => run({ kind: "authorizeDevice", expectedAccountId: snapshot.accountId })}>Sign in on tablet</Button>}
            <Button variant="tinted" size="pill" onClick={() => run({ kind: "cancelDevice" })}>Cancel tablet sign-in</Button>
          </div>
        </>
      )}
      {snapshot?.tag === "GraceDeviceSignedIn" && (
        <>
          {showsMailLeaseUpgrade(snapshot) ? (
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
            { label: "Subscription", value: active ? "Active" : member.plan === "PlanUnknown" ? "Unavailable" : "Inactive" },
          ]} />
          {mayStartCheckout(snapshot) && (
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
              if (typeof code === "string") run({ kind: "redeemMembershipCode", code, expectedAccountId: member.accountId }, () => form.reset());
            }}>
              <label htmlFor={membershipCodeId}>Membership code</label>
              <Input id={membershipCodeId} name="membership-code" autoComplete="off" autoCapitalize="characters" spellCheck={false}
                disabled={pending || confirmingSignOut} required />
              <Button type="submit" variant="tinted" size="pill" disabled={pending || confirmingSignOut}>Redeem code</Button>
            </form>
          )}
          {link?.tag === "GoogleLinkConnected" && <AccountFacts facts={[{ label: "Google connected", value: link.email }]} />}
          {link !== undefined && mayOfferGoogleLink(snapshot, link) && (
            <form key={`google-${member.accountId}`} className="flex max-w-full flex-col items-start gap-3" onSubmit={(event) => {
              event.preventDefault();
              const address = new FormData(event.currentTarget).get("google-email");
              run({ kind: "connectGoogle", expectedEmail: typeof address === "string" ? address.trim() : "" });
            }}>
              {signedIn && member.email === "" && link.tag === "GoogleLinkReady" && (
                <>
                  <label htmlFor={googleAddressId}>Google email address</label>
                  <Input id={googleAddressId} name="google-email" type="email" autoComplete="email" disabled={pending || confirmingSignOut} required />
                </>
              )}
              <div className="flex max-w-full flex-wrap gap-3">
                <Button type="submit" variant="tinted" size="pill" disabled={pending || confirmingSignOut}
                  className="max-sm:h-auto max-sm:min-h-16 max-sm:max-w-full max-sm:px-4 max-sm:whitespace-normal">
                  {link.tag === "GoogleLinkConnected" ? "Reconnect Google" : "Connect Gmail and Calendar"}
                </Button>
                {link.tag === "GoogleLinkConnected" && (
                  <Button type="button" variant="tinted" size="pill" disabled={pending || confirmingSignOut} onClick={() => run({ kind: "disconnectGoogle" })}>Disconnect Google</Button>
                )}
              </div>
            </form>
          )}
        </>
      )}
      {accountAction && (confirmingSignOut ? (
        <div className="flex flex-wrap gap-3">
          <Button variant="tinted" size="pill" disabled={pending} onClick={() => setConfirmation(undefined)}>{needsCleanup ? "Cancel" : "Stay signed in"}</Button>
          <Button variant="tinted-warn" size="pill" disabled={pending} onClick={() => run({ kind: accountAction })}>{needsCleanup ? "Confirm clearing old sign-in" : "Confirm sign out"}</Button>
        </div>
      ) : (
        <Button variant="tinted-warn" size="pill" disabled={pending} onClick={() => setConfirmation(accountAction)}>{needsCleanup ? "Clear old sign-in" : "Sign out"}</Button>
      ))}
    </section>
  );
}
