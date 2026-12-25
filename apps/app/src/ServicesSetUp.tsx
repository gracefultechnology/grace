// spec/concierge/homeServices.md, "Story: Margaret sets up Services"
import type { Services } from "@repo/concierge";
import { usPhoneNumberFrom } from "@repo/shared";
import { Button, Input, PageHeading, PageText, Panel } from "@repo/ui";
import { useState } from "react";
import { useCareSurface } from "./useApp.ts";

function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(0)}`;
}

export function ServicesSetUp({ services }: { readonly services: Services }) {
  const { run, online, helperName } = useCareSurface();
  const [address, setAddress] = useState("");
  const [limit, setLimit] = useState("");
  const [proName, setProName] = useState("");
  const [proPhone, setProPhone] = useState("");
  const limitCents = Math.round(Number(limit) * 100);
  const phone = usPhoneNumberFrom(proPhone);

  return (
    <section aria-label="Set up Services" className="flex flex-col gap-3">
      <PageHeading level="section">{services.setUp ? "Your Services settings" : "Set up Services"}</PageHeading>
      {services.setUp ? (
        <PageText tone="secondary">Your home address is saved. Grace gives it only to a business you hire.</PageText>
      ) : (
        <Panel className="flex flex-col gap-3">
          <label htmlFor="service-address" className="text-body-lg font-bold text-foreground">
            Your home address
          </label>
          <PageText tone="secondary">
            You can ask for help now. Before you hire anyone, confirm your address. It stays private until you hire. {helperName} can also set this up from her phone.
          </PageText>
          <Input id="service-address" value={address} onChange={(event) => setAddress(event.currentTarget.value)} />
          <div>
            <Button
              variant="prominent"
              size="pill"
              disabled={!online || address.trim() === ""}
              data-story='spec/concierge/homeServices.md, "Story: Margaret sets up Services"'
              data-quint="setUpServices"
              onClick={() => {
                void run((care) => care.setUpHomeServices(address.trim()));
                setAddress("");
              }}
            >
              Save my address
            </Button>
          </div>
        </Panel>
      )}

      <Panel className="flex flex-col gap-3">
        <label htmlFor="service-limit" className="text-body-lg font-bold text-foreground">
          Ask {helperName} before a job costs more than
        </label>
        <PageText tone="secondary">Now {dollars(services.serviceCapCents)}.</PageText>
        <Input id="service-limit" inputMode="numeric" value={limit} onChange={(event) => setLimit(event.currentTarget.value)} />
        <div>
          <Button
            variant="tinted"
            size="pill"
            disabled={!online || !(limitCents > 0)}
            data-story='spec/concierge/homeServices.md, "Story: Margaret sets up Services"'
            data-quint="setServiceCap"
            onClick={() => {
              void run((care) => care.setHomeServiceLimit(limitCents));
              setLimit("");
            }}
          >
            Save my limit
          </Button>
        </div>
      </Panel>

      <Panel className="flex flex-col gap-3">
        <PageHeading level="section">Pros I trust</PageHeading>
        {services.trustedPros.length > 0 ? (
          <ul className="flex flex-col gap-1 text-body text-foreground">
            {services.trustedPros.map((pro) => (
              <li key={pro}>{pro}</li>
            ))}
          </ul>
        ) : (
          <PageText tone="secondary">Grace calls these first.</PageText>
        )}
        <label htmlFor="trusted-pro-name" className="text-body font-bold text-foreground">
          Business name
        </label>
        <Input id="trusted-pro-name" value={proName} onChange={(event) => setProName(event.currentTarget.value)} />
        <label htmlFor="trusted-pro-phone" className="text-body font-bold text-foreground">
          Their phone number
        </label>
        <Input
          id="trusted-pro-phone"
          inputMode="tel"
          invalid={proPhone.trim() !== "" && phone === undefined}
          value={proPhone}
          onChange={(event) => setProPhone(event.currentTarget.value)}
        />
        <div>
          <Button
            variant="tinted"
            size="pill"
            disabled={!online || proName.trim() === "" || phone === undefined}
            data-story='spec/concierge/homeServices.md, "Story: Margaret sets up Services"'
            data-quint="addTrustedPro"
            onClick={() => {
              if (phone === undefined) return;
              void run((care) => care.addHomeTrustedPro(proName.trim(), phone));
              setProName("");
              setProPhone("");
            }}
          >
            Add this business
          </Button>
        </div>
      </Panel>
    </section>
  );
}
