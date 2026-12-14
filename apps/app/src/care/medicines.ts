// spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"
import { type Fulfilment, type Medicine, type Medicines, fulfilmentFits, mayRequestRefill } from "@repo/concierge";
import type { SavedDetails } from "../../gen/app__savedDetails.effect.vibe";

export type NewMedicineInput = {
  readonly rxCui: string;
  readonly name: string;
  readonly daysSupply: number;
  readonly refillsLeft: number;
  readonly controlled: boolean;
};

/** @throws {never} */
export function medicineIdFor(rxCui: string): string {
  return `med-${rxCui.trim()}`;
}

/** @throws {never} */
export function usualFulfilment(medicines: Medicines, med: Medicine): Fulfilment {
  return medicines.pharmacyDelivers && !med.isControlledSubstance ? "Delivery" : "Pickup";
}

export type RefillOffer =
  | { readonly kind: "ItCame"; readonly label: "It came" | "I picked it up" }
  | { readonly kind: "Asked"; readonly label: string }
  | { readonly kind: "Refill"; readonly fulfilment: Fulfilment }
  | { readonly kind: "CallPharmacy" }
  | { readonly kind: "None" };

/** @throws {never} */
export function refillOfferFor(
  medicines: Medicines,
  med: Medicine,
  refillChannel: boolean,
  fulfilment: Fulfilment = usualFulfilment(medicines, med),
): RefillOffer {
  switch (med.refillStatus) {
    case "RefillReady":
      return { kind: "ItCame", label: med.fulfilment === "Delivery" ? "It came" : "I picked it up" };
    case "RefillRequested":
      return { kind: "Asked", label: "Refill asked" };
    case "RefillHumanEscalated":
      return {
        kind: "Asked",
        label: med.escalationReason === "ControlledSubstance" ? "Needs you at the pharmacy with your ID" : "A person is looking at it",
      };
    case "RefillIdle":
    case "RefillCompleted":
      if (!mayRequestRefill(med)) return { kind: "None" };
      if (!refillChannel) return { kind: "CallPharmacy" };
      return fulfilmentFits(medicines, med, fulfilment) ? { kind: "Refill", fulfilment } : { kind: "None" };
  }
}

/** @throws {never} */
function savedPharmacy(details: SavedDetails): { readonly name: string; readonly phone: string } {
  const stored = (key: string) =>
    details.facts.find((f) => f.factKey.trim().toLowerCase() === key && f.status === "Stored")?.value.trim() ?? "";
  return { name: stored("pharmacy"), phone: stored("pharmacyphone") };
}

/** @throws {never} */
export function callPharmacyLine(details: SavedDetails): string {
  const { name, phone } = savedPharmacy(details);
  if (name !== "" && phone !== "") return `Call ${name} at ${phone} to refill`;
  if (name !== "") return `Call ${name} to refill`;
  return "Call your pharmacy to refill";
}
