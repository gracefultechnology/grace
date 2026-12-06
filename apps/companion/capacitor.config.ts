// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"; spec/companion/index.md, "The Companion never captures the phone's screen and never binds an accessibility service"; spec/companion/notifications.md, "Each source has one push kind, and only a problem at home, her ask and her missed call come through in quiet hours"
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
