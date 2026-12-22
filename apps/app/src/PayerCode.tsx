// spec/app/setup.md, "Paying happens on Stripe's own page, which only her tap opens"
import { Button, Dialog, DialogContent, DialogTitle, PageText } from "@repo/ui";
import { encode } from "uqr";
import type { PayerPage } from "./graceAccount.vibe";

const time = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function PayerCode({ page, onClose }: { page: PayerPage; onClose: () => void }) {
  const { data, size } = encode(page.url, { border: 4 });
  const dark = data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="gap-0">
        <DialogTitle>Someone else can pay</DialogTitle>
        <PageText className="mt-2">They point their phone’s camera at this code and pay on Stripe’s own page.</PageText>
        <svg role="img" aria-label="Code for the payment page" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="mx-auto mt-5 size-80 max-w-full rounded-tile">
          <rect width={size} height={size} fill="white" />
          <path d={dark} fill="black" />
        </svg>
        <PageText tone="secondary" className="mt-4">This code works until {time.format(page.expiresAt)}. Your plan changes here once the payment arrives.</PageText>
        <Button variant="tinted" size="pill" className="mt-6 w-full" onClick={onClose}>Done</Button>
      </DialogContent>
    </Dialog>
  );
}
