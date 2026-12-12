// spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"
import {
  Alert,
  Button,
  Input,
  Label,
  SegmentedControl,
  Switch,
  type SegmentedOption,
} from "@repo/ui";
import { Exit } from "effect";
import { BookMarked, Image, Plus, SlidersHorizontal, Trash2, X } from "lucide-react";
import { useState } from "react";
import {
  EDITOR_ROLES,
  roleIn,
  type CompanionMediaState,
  type SavedDetailItem,
  type TabletAccessibilityPrefs,
  type TabletSpeechPace,
  type TabletTextSize,
} from "../companionTypes.ts";
import {
  useActionFeedback,
  useHouseholdParityState,
  useMediaState,
  useSession,
} from "../useCompanion.ts";

const TEXT_SIZE_OPTIONS: SegmentedOption[] = [
  { value: "Standard", label: "Standard" },
  { value: "Large", label: "Large" },
  { value: "ExtraLarge", label: "Extra large" },
];

const SPEECH_PACE_OPTIONS: SegmentedOption[] = [
  { value: "Slower", label: "Slower" },
  { value: "Normal", label: "Normal" },
  { value: "Faster", label: "Faster" },
];

function PhotosParityCard({
  photos,
  canEdit,
  busy,
  run,
}: {
  readonly photos: CompanionMediaState["items"];
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [photoTitle, setPhotoTitle] = useState("");
  const [addingPhoto, setAddingPhoto] = useState(false);

  return (
    <section aria-label="Photos" className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 flex items-center gap-2 text-control font-bold text-foreground">
          <Image aria-hidden size={17} />
          Photos
        </h3>
        {canEdit ? (
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 rounded-full"
            onClick={() => setAddingPhoto((open) => !open)}
          >
            {addingPhoto ? <X aria-hidden size={15} /> : <Plus aria-hidden size={15} />}
            {addingPhoto ? "Close" : "Add photo"}
          </Button>
        ) : null}
      </div>
      {addingPhoto && canEdit ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-1 flex-col gap-1">
            <Label htmlFor="parity-photo-title">Photo caption</Label>
            <Input
              id="parity-photo-title"
              placeholder="Sunday garden visit"
              value={photoTitle}
              onChange={(event) => setPhotoTitle(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <Button
            variant="prominent"
            size="md"
            loading={busy}
            disabled={busy || photoTitle.trim() === ""}
            className="min-h-12 rounded-full font-bold"
            onClick={() => {
              void run((shell) => shell.sendPhotoOrClip({ title: photoTitle.trim(), durationSec: 1 })).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  setPhotoTitle("");
                  setAddingPhoto(false);
                }
              });
            }}
          >
            Send photo
          </Button>
        </div>
      ) : null}
      {photos.length === 0 ? (
        <p className="m-0 text-detail text-muted-foreground">No shared photos yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {photos.map((photo) => (
            <li
              key={photo.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-row border border-border bg-card px-3.5 py-2.5"
            >
              <div className="flex flex-col gap-0.5">
                <span className="text-detail font-bold text-foreground">{photo.title}</span>
                <span className="text-detail text-muted-foreground">{photo.detail}</span>
              </div>
              {canEdit ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  aria-label={`Remove photo ${photo.title}`}
                  className="min-h-10 rounded-full border-destructive/35 text-destructive"
                  onClick={() => void run((shell) => shell.removeMediaItem(photo.id))}
                >
                  <Trash2 aria-hidden size={14} />
                  Remove
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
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
      aria-label="What Grace remembers"
      className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 flex items-center gap-2 text-control font-bold text-foreground">
          <BookMarked aria-hidden size={17} />
          What Grace remembers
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
            <li
              key={detail.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-row border border-border bg-card px-3.5 py-2.5"
            >
              <div className="flex flex-col gap-0.5">
                <span className="text-detail font-bold text-foreground">{detail.label}</span>
                <span className="text-detail text-muted-foreground">{detail.value}</span>
              </div>
              {canEdit ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  aria-label={`Remove ${detail.label}`}
                  className="min-h-10 rounded-full border-destructive/35 text-destructive"
                  onClick={() => void run((shell) => shell.deleteSavedDetail(detail.id))}
                >
                  <Trash2 aria-hidden size={14} />
                  Remove
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TabletSettingsParityCard({
  accessibility,
  canEdit,
  busy,
  run,
}: {
  readonly accessibility: TabletAccessibilityPrefs;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  return (
    <section
      aria-label="Tablet settings"
      className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4"
    >
      <h3 className="m-0 flex items-center gap-2 text-control font-bold text-foreground">
        <SlidersHorizontal aria-hidden size={17} />
        Tablet settings
      </h3>
      {canEdit ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-detail font-semibold text-foreground">Text size</span>
            <SegmentedControl
              aria-label="Tablet text size"
              size="sm"
              value={accessibility.textSize}
              onValueChange={(next) => {
                if (next === "Standard" || next === "Large" || next === "ExtraLarge") {
                  const textSize: TabletTextSize = next;
                  void run((shell) => shell.updateTabletAccessibility({ textSize }));
                }
              }}
              options={TEXT_SIZE_OPTIONS}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-detail font-semibold text-foreground">Speech pace</span>
            <SegmentedControl
              aria-label="Tablet speech pace"
              size="sm"
              value={accessibility.speechPace}
              onValueChange={(next) => {
                if (next === "Slower" || next === "Normal" || next === "Faster") {
                  const speechPace: TabletSpeechPace = next;
                  void run((shell) => shell.updateTabletAccessibility({ speechPace }));
                }
              }}
              options={SPEECH_PACE_OPTIONS}
            />
          </div>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <Label htmlFor="tablet-quiet-hours" className="text-detail font-semibold text-foreground">
              Quiet hours
            </Label>
            <Switch
              id="tablet-quiet-hours"
              size="md"
              checked={accessibility.quietHoursEnabled}
              disabled={busy}
              onCheckedChange={(checked) =>
                void run((shell) => shell.updateTabletAccessibility({ quietHoursEnabled: checked }))
              }
            />
          </div>
          {accessibility.quietHoursEnabled ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="tablet-quiet-start">Starts</Label>
                <Input
                  id="tablet-quiet-start"
                  type="time"
                  value={accessibility.quietHoursStart}
                  onChange={(event) =>
                    void run((shell) =>
                      shell.updateTabletAccessibility({ quietHoursStart: event.currentTarget.value }),
                    )
                  }
                  className="h-11 text-detail"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="tablet-quiet-end">Ends</Label>
                <Input
                  id="tablet-quiet-end"
                  type="time"
                  value={accessibility.quietHoursEnd}
                  onChange={(event) =>
                    void run((shell) =>
                      shell.updateTabletAccessibility({ quietHoursEnd: event.currentTarget.value }),
                    )
                  }
                  className="h-11 text-detail"
                />
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <dl className="m-0 grid grid-cols-1 gap-2 text-detail sm:grid-cols-3">
          <div className="rounded-tile bg-card px-3 py-2">
            <dt className="font-bold text-foreground">Text size</dt>
            <dd className="m-0 text-muted-foreground">{accessibility.textSize}</dd>
          </div>
          <div className="rounded-tile bg-card px-3 py-2">
            <dt className="font-bold text-foreground">Speech pace</dt>
            <dd className="m-0 text-muted-foreground">{accessibility.speechPace}</dd>
          </div>
          <div className="rounded-tile bg-card px-3 py-2">
            <dt className="font-bold text-foreground">Quiet hours</dt>
            <dd className="m-0 text-muted-foreground">
              {accessibility.quietHoursEnabled
                ? `${accessibility.quietHoursStart}–${accessibility.quietHoursEnd}`
                : "Off"}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}

export function HouseholdParitySection({ seniorLabel }: { readonly seniorLabel: string }) {
  const session = useSession();
  const media = useMediaState();
  const parity = useHouseholdParityState();
  const { error, busy, run } = useActionFeedback();

  const canEdit = roleIn(session, "vault", EDITOR_ROLES) !== undefined;
  const photos = media.items.filter((item) => item.kind === "PhotoClip");
  const nameForHer = seniorLabel || "her";

  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}
      <PhotosParityCard photos={photos} canEdit={canEdit} busy={busy} run={run} />
      <SavedDetailsParityCard
        savedDetails={parity.savedDetails}
        nameForHer={nameForHer}
        canEdit={canEdit}
        busy={busy}
        run={run}
      />
      <TabletSettingsParityCard
        accessibility={parity.accessibility}
        canEdit={canEdit}
        busy={busy}
        run={run}
      />
    </div>
  );
}
