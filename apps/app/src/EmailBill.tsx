// spec/app/bills.md, "Story: See a bill that came by email, and say if it is mine"; spec/app/bills.md, "Story: Remind me before my bill is due"
import { Alert, BillOffer, Button, PageText } from "@repo/ui";
import { ExternalLink } from "lucide-react";
import { useState, useTransition } from "react";
import { alikeBills, billReminderDay, type KeptBill, mayBePaid, offersBillReminder, offersHelpWithBill, type PayAnswer, payAnswer, sameBillAs, shownAmount } from "../gen/app__bills.ts";
import { dollars, dayWords } from "./billFacts.ts";
import type { EmailShown } from "./billMail.ts";
import { type useBills, useCarePlatform, useEmailBill, useGraceHand } from "./useApp.ts";

const confirmed = ({ reference }: KeptBill) => reference === "" ? "" : ` Confirmation ${reference}.`;
const paidWords: Record<PayAnswer, (kept: KeptBill) => string> = {
  PaidOnRecord: (kept) => `${kept.payee} said this was paid.${confirmed(kept)}`,
  PaymentOnItsWay: (kept) => `A payment for this is on its way.${confirmed(kept)}`,
  PaidInHerWords: () => "You told me you paid this one.",
  PaymentNotSure: (kept) => `I’m not sure a payment for this went through. Look at ${kept.payee}’s website before paying again.`,
  PaymentFailed: (kept) => `${kept.payee} said the last payment didn’t go through.`,
  NoPaymentKnown: () => "",
};

export function KeptBillActions({ kept, bills, today }: { kept: KeptBill; bills: ReturnType<typeof useBills>; today: number }) {
  const { reminders } = useCarePlatform();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const reminder = reminders.find(({ id }) => id === kept.reminder);
  const act = (done: Promise<boolean>) => startTransition(async () => {
    setFailed(false);
    const worked = await done;
    startTransition(() => setFailed(!worked));
  });
  return <>
    {offersBillReminder({ ...kept, reminder: reminder?.id ?? "" }, today) && <Button variant="tinted" size="pill" disabled={pending} data-story='spec/app/bills.md, "Story: Remind me before my bill is due"' data-quint="keepReminder"
      onClick={() => act(bills.remind(kept.key))}>{billReminderDay(kept.dueDay, today) === kept.dueDay ? "Remind me on the day" : "Remind me 3 days before"}</Button>}
    {!mayBePaid(kept) && !kept.paysItself && <Button variant="tinted" size="pill" disabled={pending} data-story='spec/app/bills.md, "Story: Grace keeps one record of each of my bills"' data-quint="sayPaid"
      onClick={() => act(bills.sayPaid(kept.key))}>I paid it</Button>}
    {reminder && <PageText role="status">I’ll remind you {reminder.startDate ? `on ${dayWords(Math.floor(Date.parse(`${reminder.startDate}T00:00:00Z`) / 86_400_000))}` : ""} at {reminder.timeLabel}.</PageText>}
    {failed && <PageText role="alert">Grace couldn’t save that. Try again.</PageText>}
  </>;
}

export function EmailBill({ shown, onYes }: { shown: EmailShown; onYes?: () => void }) {
  const seen = useEmailBill(shown);
  const opening = useGraceHand() !== undefined;
  const [failed, setFailed] = useState<"save" | "open">();
  if (!seen || seen.offered === "NothingOffered") return null;
  const { mail, bills, today, offered, herAddress } = seen;
  const { mention } = mail;
  if (offered === "CautionOnly") {
    return <Alert variant="caution" data-story='spec/app/bills.md, "Story: See a bill that came by email, and say if it is mine"' data-quint="billOffered">This may not be a real bill. Don’t pay it from this email. It was sent by {shown.fromAddress}.</Alert>;
  }
  const kept = sameBillAs(bills.list, mention);
  const alike = alikeBills(bills.list, mention);
  const maybe = alike.find(mayBePaid);
  const amount = shownAmount(bills.list, mention);
  const helps = offersHelpWithBill(bills.list, mail, herAddress !== undefined);
  const answer = (hers: boolean) => {
    setFailed(undefined);
    void bills.answer(mention, hers).then((saved) => {
      if (!saved) setFailed("save");
      else if (hers) onYes?.();
    });
  };
  const help = () => {
    setFailed(undefined);
    void bills.help(kept.key).then((opening) => { if (!opening) setFailed("open"); });
  };
  const note = offered === "PaysItself" ? "This one is paid automatically."
    : offered === "LookFirst" ? mayBePaid(kept) ? paidWords[payAnswer(kept)](kept)
      : `This may be a bill you already paid. Look at ${maybe?.payee ?? mention.payee}’s website before paying again.`
    : offered === "HerBill" && !helps ? `To pay, ask me to open ${mention.payee} by its name.`
    : offered === "HerBill" ? paidWords[payAnswer(kept)](kept) || undefined
    : [mail.sender === "SenderNotChecked" ? "Grace couldn’t check who sent this." : "", alike.length > 0 ? "This may be the same as another bill of yours." : ""].filter(Boolean).join(" ") || undefined;
  return <div className="flex w-full flex-col gap-3">
    <BillOffer company={mention.payee} site={mention.site} labels={{ payLink: (site) => `This email came from ${site}` }}
      amount={amount.known ? dollars(amount.amount) : undefined} due={mention.dueDay > 0 ? dayWords(mention.dueDay) : undefined}
      confirmed={offered !== "AskIfHers"} note={note} data-story='spec/app/bills.md, "Story: See a bill that came by email, and say if it is mine"' data-quint="billOffered"
      answerBinding={{ "data-story": 'spec/app/bills.md, "Story: Grace keeps one record of each of my bills"', "data-quint": "answerBill" }}
      onConfirm={offered === "AskIfHers" ? () => answer(true) : undefined} onDismiss={offered === "AskIfHers" ? () => answer(false) : undefined}
      openAction={helps ? <Button variant="prominent" size="pill" data-story='spec/app/bills.md, "Story: See a bill that came by email, and say if it is mine"' data-quint="offersHelpWithBill" disabled={opening} onClick={help}>
        <ExternalLink size={22} strokeWidth={2.2} aria-hidden />
        Help me pay this bill
      </Button> : undefined}
      status={kept.hers ? <KeptBillActions kept={kept} bills={bills} today={today} /> : undefined} />
    {failed && <PageText role="alert">{failed === "save" ? "Grace couldn’t save that. Try again." : "Grace couldn’t open the website. Try again."}</PageText>}
  </div>;
}
