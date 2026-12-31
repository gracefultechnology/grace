// spec/app/handoffs.md, "Story: Return to the task and see its actual result"
import type { PaymentStatus } from "@repo/ui";
import { billView, sourceMatchesCommitment, type BillPayment, type TaskSource } from "../gen/app__handoffs.ts";
import { commitmentRecords, storedCommitment, type Workspace } from "../gen/app__workspace.ts";
import type { Outcome as CommitmentOutcome } from "../gen/app__commitment.ts";

export const commitmentStatuses: Record<CommitmentOutcome, PaymentStatus> = {
  NotSubmitted: "unknown",
  Unknown: "unknown",
  Pending: "pending",
  Scheduled: "scheduled",
  Accepted: "accepted",
  Completed: "completed",
  VerifiedFailure: "failed",
  Returned: "returned",
};

// spec/app/handoffs.md, "A bill shows the result of the payment begun from it, and no other bill does"
/** @throws {never} */
export function commitmentForSource(source: TaskSource, workspace: Workspace, payments: readonly BillPayment[]) {
  const records = commitmentRecords(workspace);
  const begun = payments
    .map((payment) => billView(source, payment, storedCommitment(payment.payment, records)))
    .findLast((commitment) => sourceMatchesCommitment(source, commitment));
  if (begun !== undefined) return begun;
  return sourceMatchesCommitment(source, workspace.commitment)
    ? workspace.commitment
    : storedCommitment(source.key, workspace.otherCommitments);
}
