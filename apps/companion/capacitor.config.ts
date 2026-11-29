// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/remoteHelp.md, "Launching or upgrading remote screen help requires a fresh biometric step-up and authorized role"; spec/companion/notifications.md, "Push payloads carry only opaque categories and hold PHI inside the enclave until device unlock"
import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "technology.graceful.companion",
  appName: "Grace Companion",
  webDir: "dist",
  loggingBehavior: "none",
  plugins: {
    GraceVoip: {
      callKitEnabled: true,
      pushKitIncomingCallsOnly: true,
    },
    GraceRtc: {
      viewerOnly: true,
      accessibilityService: false,
      mediaProjection: false,
    },
    GraceVault: {
      requireBiometric: true,
      requireDeviceAttestation: true,
    },
    GraceScanner: {
      quarantineSecrets: true,
    },
    GraceAlerts: {
      zeroPhiLockScreen: true,
      criticalAlertsSosOnly: true,
    },
  },
};

export default config;
