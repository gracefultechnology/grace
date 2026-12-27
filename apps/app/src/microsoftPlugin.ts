// spec/app/accounts.md, "Outlook’s access is asked for, used and erased by the tablet’s own code outside the page"; spec/app/accounts.md, "Only a provider this tablet can finish is offered"
import { accountPlugin } from "./accountPlugin.ts";

export type GraphRequest = {
  readonly method: "GET" | "POST" | "PATCH" | "DELETE";
  readonly path: string;
  readonly query?: Readonly<Record<string, string>>;
  readonly body?: object;
  readonly version?: string;
  readonly text?: boolean;
};

export interface MicrosoftPlugin {
  readonly beginMailSignIn: (input: { address: string }) => Promise<unknown>;
  readonly cancelMailSignIn: () => Promise<void>;
  readonly mailRequest: (input: GraphRequest & { address: string }) => Promise<unknown>;
  readonly forgetMail: (input: { address: string }) => Promise<void>;
  readonly keepOnlyMail: (input: { addresses: readonly string[] }) => Promise<void>;
}

const { beginMailSignIn, cancelMailSignIn, mailRequest, forgetMail, keepOnlyMail } = accountPlugin ?? {};

export const microsoftPlugin: MicrosoftPlugin | undefined =
  import.meta.env.VITE_GRACE_OUTLOOK_READY === "1" && beginMailSignIn && cancelMailSignIn && mailRequest && forgetMail && keepOnlyMail
    ? { beginMailSignIn, cancelMailSignIn, mailRequest, forgetMail, keepOnlyMail }
    : undefined;
