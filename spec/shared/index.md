# Shared Care Circle, Vaults, Remote Help, Calling and Compliance Foundations

Grace expands from a single-user senior tablet into a unified senior-care platform spanning the Senior Tablet (`apps/app`), the iOS and Android Caregiver Companion App (`apps/companion`), and the HIPAA-compliant Cloud Concierge. Every surface shares the canonical domain models, authorization boundaries, cryptographic isolation rules, and compliance invariants specified here.

Two hard platform boundaries hold across every shared module: Grace never requires an external hardware recorder or wearable pendant, and Grace never assigns a dedicated user-facing phone number to the AI agent. Two break-glass capabilities remain strictly separate by construction: 15-minute read-only Emergency Medical Break-Glass during active SOS (hard-denied on the Password Vault and financial actions) and 72-hour 2-of-2 Shamir Executor Vault Recovery for primary-caregiver incapacitation (cancelable immediately by any active admin or the senior).

- [Care Circle, roles, care modes and senior autonomy](./careCircle.md)
- [Immutable HIPAA and SOC 2 audit log](./auditLog.md)
- [Zero-knowledge E2EE shared password vault and executor recovery](./vaultCrypto.md)
- [Shared document and agent context vault](./documentVault.md)
- [Live remote screen sharing and device control](./remoteSession.md)
- [Trusted-circle video and voice calling](./calling.md)
- [Emergency SOS and 15-minute medical break-glass](./emergencyResponse.md)
