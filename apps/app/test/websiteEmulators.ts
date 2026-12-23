// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Schema } from "effect";

export const readVideoLists = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Struct({
  videoIds: Schema.Array(Schema.String),
})));

type TwinCredentials = {
  readonly email: string;
  readonly username: string;
  readonly password: string;
  readonly displayName: string;
};

type TwinSiteMeta = {
  readonly SITE_ID: string;
  readonly DISPLAY_NAME: string;
  readonly CANONICAL_URL: string;
  readonly HOSTNAMES: readonly string[];
  readonly DEFAULT_CREDENTIALS: TwinCredentials;
};

export type TwinHandle = {
  readonly siteId: string;
  readonly url: string;
  readonly origin: string;
  readonly port: number;
  readonly site: TwinSiteMeta;
  readonly reset: (seed?: number) => unknown;
  readonly close: () => Promise<void>;
};

export type AllTwinsHandle = {
  readonly sites: Readonly<Record<string, TwinHandle>>;
  readonly closeAll: () => Promise<void>;
};

const Callable = Schema.declare<(...args: unknown[]) => unknown>((value): value is (...args: unknown[]) => unknown => typeof value === "function");
const TwinModule = Schema.Struct({ startAllTwinServers: Callable });

// spec/app/websiteRequests.md, "Story: Sign in with Google or Facebook on a website"
export type SignInTwin = {
  readonly shop: string;
  readonly provider: string;
  readonly credentials: { readonly email: string; readonly password: string };
  readonly close: () => Promise<void>;
};

const SignInModule = Schema.Struct({ startSignInTwin: Callable });

export async function openSignInTwin(): Promise<SignInTwin> {
  const file = pathToFileURL(resolve(import.meta.dirname, "fixtures/twins/sites/signin/signin.mjs"));
  const mod = Schema.decodeUnknownSync(SignInModule)(await import(file.href));
  return (await mod.startSignInTwin()) as SignInTwin;
}

export async function openWebsiteEmulators(): Promise<AllTwinsHandle> {
  const file = pathToFileURL(resolve(import.meta.dirname, "fixtures/twins/src/index.mjs"));
  const mod = Schema.decodeUnknownSync(TwinModule)(await import(file.href));
  return (await mod.startAllTwinServers({ seed: 42 })) as AllTwinsHandle;
}
