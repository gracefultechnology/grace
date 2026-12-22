// spec/app/setup.md, "Story: Read the Google mail and calendar I connected"
export const signedInTablet = (accountId: string, leaseVersion: string) => ({
  status: () => Promise.resolve({ kind: "signedIn" as const, voiceDisclosureScope: "verified-owner", mailLease: { accountId, leaseVersion } }),
  beginSignIn: () => Promise.reject(new Error("Already signed in on this device")),
  cleanupLegacySignIn: () => Promise.reject(new Error("Already signed in on this device")),
  signOut: () => Promise.resolve(),
  addListener: () => Promise.resolve({ remove: () => Promise.resolve() }),
});

export const signedOutTablet = {
  status: () => Promise.resolve({ kind: "signedOut" as const }),
  beginSignIn: () => Promise.resolve(),
  cleanupLegacySignIn: () => Promise.resolve(),
  signOut: () => Promise.resolve(),
  addListener: () => Promise.resolve({ remove: () => Promise.resolve() }),
};

export function googleTabletAccount(options: {
  accountId: string;
  leaseVersion: string;
  email: string;
  connectionId: string;
  connected: () => boolean;
  events?: readonly Record<string, unknown>[];
}) {
  const result = (body: unknown) => Promise.resolve({ status: 200, body: JSON.stringify(body) });
  return {
    ...signedInTablet(options.accountId, options.leaseVersion),
    readGoogle: (input: { route: string }) => {
      if (input.route === "status") {
        const active = options.connected();
        return result({
          accountId: options.accountId, provider: "google", side: "owner", mode: "cloud_managed", configured: true, connected: active,
          identity: active ? { email: options.email } : null, connectionId: active ? options.connectionId : null,
          grantedCapabilities: active ? ["google.gmail.triage", "google.calendar.read"] : [],
        });
      }
      if (input.route === "gmail/triage") return result({ accountId: options.accountId, messages: [], nextPageToken: null });
      return result({ accountId: options.accountId, events: options.events ?? [], nextPageToken: null });
    },
  };
}
