// spec/companion/index.md, "Story: Join Margaret's circle"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"

export interface EnclaveAck {
  readonly endpoint: string;
  readonly verifiedAtMs: number;
}

const MINTED_ENCLAVE_ACKS = new WeakSet<EnclaveAck>();

/** @throws {never} */
export function mintEnclaveAck(endpoint: string): EnclaveAck {
  const ack: EnclaveAck = Object.freeze({
    endpoint,
    verifiedAtMs: Date.now(),
  });
  MINTED_ENCLAVE_ACKS.add(ack);
  return ack;
}

/** @throws {never} */
export function isVerifiedEnclaveAck(value: unknown): value is EnclaveAck {
  return typeof value === "object" && value !== null && MINTED_ENCLAVE_ACKS.has(value as EnclaveAck);
}
