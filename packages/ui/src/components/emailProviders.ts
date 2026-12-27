export type EmailProvider = "gmail" | "outlook" | "yahoo" | "icloud" | "aol" | "other";

export const emailProviders: Record<EmailProvider, { name: string; article: "a" | "an"; mark?: string; subtitle?: string }> = {
  gmail: { name: "Gmail", article: "a", mark: "G" },
  outlook: { name: "Outlook", article: "an", mark: "O", subtitle: "Also Hotmail, Live, MSN and Microsoft 365" },
  yahoo: { name: "Yahoo", article: "a", mark: "Y" },
  icloud: { name: "iCloud", article: "an", mark: "i", subtitle: "Apple’s email" },
  aol: { name: "AOL", article: "an", mark: "A" },
  other: { name: "Other email", article: "an" },
};

export type AccountUses = { mail: boolean; calendar: boolean; contacts: boolean };

const useWords: Record<keyof AccountUses, string> = { mail: "email", calendar: "calendar", contacts: "contacts" };

export function usesLine(uses: AccountUses) {
  const on = (Object.keys(useWords) as (keyof AccountUses)[]).filter((use) => uses[use]).map((use) => useWords[use]).join(", ");
  return on ? on.charAt(0).toUpperCase() + on.slice(1) : "Nothing turned on";
}
