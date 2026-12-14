// spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/medicationsAndRefills.md, "The household takes a medicine off the list"; spec/concierge/medicationsAndRefills.md, "Every scheduled day that passes lowers the supply, the household can correct it, and the refill offer shows at 7 days or less"
import type { DrugMatch, Medicine } from "@repo/concierge";
import { Alert, AppWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, Input, PageText, Panel, SettingsSwitchRow } from "@repo/ui";
import { Check, Search, Trash2 } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { useCarePlatformActions } from "./useApp.ts";

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

function wholeNumber(text: string): number | undefined {
  const clean = text.trim();
  return /^\d{1,4}$/.test(clean) ? Number(clean) : undefined;
}

function NumberField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (next: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-body-lg font-bold text-foreground">{label}</label>
      <Input
        id={id}
        inputMode="numeric"
        className="max-w-[220px]"
        value={value}
        invalid={wholeNumber(value) === undefined}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </div>
  );
}

export function AddMedicineView({ cover, onBack, onClose }: { cover: Covered; onBack: () => void; onClose: () => void }) {
  const { run } = useCarePlatformActions();
  const [term, setTerm] = useState("");
  const [matches, setMatches] = useState<readonly DrugMatch[] | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [picked, setPicked] = useState<DrugMatch | null>(null);
  const [days, setDays] = useState("30");
  const [refills, setRefills] = useState("0");
  const [idAtPickup, setIdAtPickup] = useState(false);
  const daysSupply = wholeNumber(days);
  const refillsLeft = wholeNumber(refills);

  const find = async () => {
    const found = await run((care) => care.findMedicines(term));
    setSearchFailed(found === undefined);
    setMatches(found ?? []);
    setPicked(null);
  };

  return (
    <AppWindow {...cover} title="Add a medicine" backLabel="Delivery" closeLabel="Close Delivery" onBack={onBack} onClose={onClose}>
      <Panel className="flex max-w-[760px] flex-col gap-5">
        <div className="flex flex-col gap-2">
          <label htmlFor="medicine-name" className="text-body-lg font-bold text-foreground">Name on the bottle</label>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              id="medicine-name"
              className="max-w-[420px]"
              placeholder="For example: lisinopril 10"
              value={term}
              onChange={(event) => setTerm(event.currentTarget.value)}
            />
            <Button
              variant="tinted"
              size="pill"
              disabled={term.trim() === ""}
              data-story='spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"'
              data-quint="lookupDrugInfo"
              onClick={() => void find()}
            >
              <Search size={22} aria-hidden />
              Find it
            </Button>
          </div>
        </div>

        {searchFailed ? <Alert variant="caution">Grace couldn’t look that up right now. Try again in a moment.</Alert> : null}
        {matches !== null && !searchFailed && matches.length === 0 ? (
          <EmptyState title="Nothing matched. Try the first word on the label." />
        ) : null}
        {matches !== null && matches.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="text-body-lg font-bold text-foreground">Which one is yours</span>
            <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Which medicine">
              {matches.map((match) => {
                const selected = picked?.rxcui === match.rxcui;
                return (
                  <Button
                    key={match.rxcui}
                    role="radio"
                    aria-checked={selected}
                    variant="tinted"
                    size="pill"
                    className={selected ? "justify-start ring-2 ring-primary" : "justify-start"}
                    onClick={() => setPicked(match)}
                  >
                    {match.name}
                  </Button>
                );
              })}
            </div>
          </div>
        ) : null}

        {picked ? (
          <>
            <NumberField id="medicine-days" label="How many days of pills do you have?" value={days} onChange={setDays} />
            <NumberField id="medicine-refills" label="Refills left on the label" value={refills} onChange={setRefills} />
            <SettingsSwitchRow
              title="The pharmacy asks for my ID"
              subtitle="Some medicines need you there with your ID, so Grace won’t offer delivery."
              checked={idAtPickup}
              onCheckedChange={setIdAtPickup}
            />
            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                variant="prominent"
                size="pill"
                disabled={daysSupply === undefined || daysSupply < 1 || refillsLeft === undefined}
                data-story='spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"'
                data-quint="addMedicine"
                onClick={() => {
                  if (daysSupply === undefined || refillsLeft === undefined) return;
                  void run((care) => care.addMedicine({
                    rxCui: picked.rxcui,
                    name: picked.name,
                    daysSupply,
                    refillsLeft,
                    controlled: idAtPickup,
                  }));
                  onBack();
                }}
              >
                <Check size={22} aria-hidden />
                Add {picked.name}
              </Button>
            </div>
          </>
        ) : null}
      </Panel>
    </AppWindow>
  );
}

export function MedicineDetailView({ cover, med, onBack, onClose }: { cover: Covered; med: Medicine; onBack: () => void; onClose: () => void }) {
  const { run } = useCarePlatformActions();
  const [days, setDays] = useState(String(med.daysSupplyRemaining));
  const [confirmRemove, setConfirmRemove] = useState(false);
  const daysSupply = wholeNumber(days);

  return (
    <AppWindow {...cover} title={med.name} backLabel="Delivery" closeLabel="Close Delivery" onBack={onBack} onClose={onClose}>
      <div className="flex max-w-[780px] flex-col gap-5 pb-6">
        <Panel className="flex flex-col gap-4">
          <PageText>{med.daysSupplyRemaining} days left · {med.refillsRemaining} refills left</PageText>
          <NumberField id="medicine-days-left" label="Days of pills left" value={days} onChange={setDays} />
          <div className="flex flex-wrap gap-3">
            <Button
              variant="prominent"
              size="pill"
              disabled={daysSupply === undefined || daysSupply === med.daysSupplyRemaining}
              data-story='spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"'
              data-quint="correctSupply"
              onClick={() => {
                if (daysSupply !== undefined) void run((care) => care.correctMedicineSupply(med.medId, daysSupply));
              }}
            >
              <Check size={22} aria-hidden />
              Save days left
            </Button>
          </div>
        </Panel>
        <div className="flex flex-wrap gap-3">
          <Button variant="tinted-warn" size="pill" className="ml-auto" onClick={() => setConfirmRemove(true)}>
            <Trash2 size={22} aria-hidden />
            Take off my list
          </Button>
        </div>
        <Dialog open={confirmRemove} onOpenChange={setConfirmRemove}>
          <DialogContent className="gap-4">
            <DialogTitle>Take {med.name} off your list?</DialogTitle>
            <PageText tone="secondary">Grace will stop keeping track of it.</PageText>
            <DialogActions>
              <Button
                variant="tinted-warn"
                size="pill"
                data-story='spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"'
                data-quint="removeMedicine"
                onClick={() => {
                  setConfirmRemove(false);
                  void run((care) => care.removeMedicine(med.medId));
                  onBack();
                }}
              >
                Take it off
              </Button>
              <Button variant="tinted" size="pill" onClick={() => setConfirmRemove(false)}>
                Keep it
              </Button>
            </DialogActions>
          </DialogContent>
        </Dialog>
      </div>
    </AppWindow>
  );
}
