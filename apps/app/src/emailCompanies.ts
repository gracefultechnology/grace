// spec/app/accounts.md, "Only a provider this tablet can finish is offered"
import type { Provider } from "../gen/app__accounts.ts";

export const companies: Record<Provider, string> = { Gmail: "Gmail", Outlook: "Outlook", Yahoo: "Yahoo", ICloud: "iCloud", Aol: "AOL", OtherEmail: "Other email" };
export const everyProvider = Object.keys(companies) as Provider[];
export const graceAccountOffers: readonly Provider[] = ["Gmail"];

export const companyInWords = (provider: Provider) => provider === "Outlook" ? "Outlook or Hotmail" : provider === "OtherEmail" ? "other email" : companies[provider];
export const notReadyCompanies = (offered: readonly Provider[]) => everyProvider.filter((provider) => provider !== "Gmail" && !offered.includes(provider)).map(companyInWords);
export const namesTogether = (names: readonly string[]) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
