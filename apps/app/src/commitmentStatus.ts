// spec/app/handoffs.md, "Story: Return to the task and see its actual result"
import type { PaymentStatus } from "@repo/ui";
import { sourceMatchesCommitment, type TaskSource } from "../gen/app__handoffs.ts";
import { storedCommitment, type Workspace } from "../gen/app__workspace.ts";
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


/** @throws {never} */
export function commitmentForSource(source: TaskSource, workspace: Workspace) {
  return sourceMatchesCommitment(source, workspace.commitment)
    ? workspace.commitment
    : storedCommitment(source.key, workspace.otherCommitments);
}
