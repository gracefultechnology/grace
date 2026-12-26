// spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"
import { Alert, Button, Input, Label } from "@repo/ui";
import { Exit } from "effect";
import { BookMarked, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { EDITOR_ROLES, roleIn, type SavedDetailItem } from "../companionTypes.ts";
import { useActionFeedback, useHouseholdParityState, useSession } from "../useCompanion.ts";

function RemovableParityRow({
  title,
  subtitle,
  removeLabel,
  canEdit,
  busy,
  onRemove,
}: {
  readonly title: string;
  readonly subtitle: string;
  readonly removeLabel: string;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly onRemove: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-row border border-border bg-card px-3.5 py-2.5">
      <div className="flex flex-col gap-0.5">
        <span className="text-detail font-bold text-foreground">{title}</span>
        <span className="text-detail text-muted-foreground">{subtitle}</span>
      </div>
      {canEdit ? (
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          aria-label={removeLabel}
          className="min-h-10 rounded-full border-destructive/35 text-destructive"
          onClick={onRemove}
        >
          <Trash2 aria-hidden size={14} />
          Remove
        </Button>
      ) : null}
    </li>
  );
}

function SavedDetailsParityCard({
  savedDetails,
  nameForHer,
  canEdit,
  busy,
  run,
}: {
  readonly savedDetails: readonly SavedDetailItem[];
  readonly nameForHer: string;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [addingDetail, setAddingDetail] = useState(false);
  const [detailLabel, setDetailLabel] = useState("");
  const [detailValue, setDetailValue] = useState("");

  return (
    <section
      aria-label="Saved details"
      data-story='spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"'
      className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 flex items-center gap-2 text-control font-bold text-foreground">
          <BookMarked aria-hidden size={17} />
          Saved details
        </h3>
        {canEdit ? (
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 rounded-full"
            onClick={() => setAddingDetail((open) => !open)}
          >
            {addingDetail ? <X aria-hidden size={15} /> : <Plus aria-hidden size={15} />}
            {addingDetail ? "Close" : "Add saved detail"}
          </Button>
        ) : null}
      </div>
      <p className="m-0 text-detail text-muted-foreground">
        Kept for the family. Grace on her tablet does not use them yet.
      </p>
      {addingDetail && canEdit ? (
        <div className="flex flex-col gap-2.5 rounded-tile border border-border bg-card p-3.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="saved-detail-label">Topic</Label>
              <Input
                id="saved-detail-label"
                placeholder="Favorite tea"
                value={detailLabel}
                onChange={(event) => setDetailLabel(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="saved-detail-value">Detail</Label>
              <Input
                id="saved-detail-value"
                placeholder="Chamomile with honey"
                value={detailValue}
                onChange={(event) => setDetailValue(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
          </div>
          <Button
            variant="prominent"
            size="sm"
            loading={busy}
            disabled={busy || detailLabel.trim() === "" || detailValue.trim() === ""}
            className="min-h-11 self-start rounded-full font-bold"
            onClick={() => {
              void run((shell) =>
                shell.saveSavedDetail({ label: detailLabel.trim(), value: detailValue.trim() }),
              ).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setDetailLabel("");
                  setDetailValue("");
                  setAddingDetail(false);
                }
              });
            }}
          >
            Save detail
          </Button>
        </div>
      ) : null}
      {savedDetails.length === 0 ? (
        <p className="m-0 text-detail text-muted-foreground">
          No saved details about {nameForHer} yet.
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {savedDetails.map((detail) => (
            <RemovableParityRow
              key={detail.id}
              title={detail.label}
              subtitle={detail.value}
              removeLabel={`Remove ${detail.label}`}
              canEdit={canEdit}
              busy={busy}
              onRemove={() => void run((shell) => shell.deleteSavedDetail(detail.id))}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

export function HouseholdParitySection({ seniorLabel }: { readonly seniorLabel: string }) {
  const session = useSession();
  const parity = useHouseholdParityState();
  const { error, busy, run } = useActionFeedback();

  const canEdit = roleIn(session, "vault", EDITOR_ROLES) !== undefined;
  const nameForHer = seniorLabel || "her";

  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}
      <SavedDetailsParityCard
        savedDetails={parity.savedDetails}
        nameForHer={nameForHer}
        canEdit={canEdit}
        busy={busy}
        run={run}
      />
    </div>
  );
}
