// spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Input,
  Label,
  SegmentedControl,
  SignalBadge,
  type SegmentedOption,
} from "@repo/ui";
import { Exit } from "effect";
import { Film, Image, Radio, Trash2 } from "lucide-react";
import { useState } from "react";
import { clipFits, maxStations, roomForStation, sendWords } from "../../gen/companion.ts";
import { isYoutubeUrl, type MediaKind } from "../companionTypes.ts";
import { useActionFeedback, useMediaState, useSeniorLabel } from "../useCompanion.ts";

const MEDIA_OPTIONS: SegmentedOption[] = [
  { value: "PhotoClip", label: "Photos & clips" },
  { value: "RadioStation", label: "Radio" },
  { value: "VideoShow", label: "Shows" },
];

function RecentMediaList({
  items,
}: {
  readonly items: readonly { readonly id: string; readonly title: string; readonly tabletReported: boolean }[];
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 pt-2">
      <span className="text-detail font-bold text-foreground">Recent items</span>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3.5 py-2 text-detail"
          >
            <span className="font-semibold text-foreground">{item.title}</span>
            <SignalBadge tone={item.tabletReported ? "ok" : "info"} size="sm">
              {sendWords(item.tabletReported)}
            </SignalBadge>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SendMediaSheet({
  open,
  onOpenChange,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const media = useMediaState();
  const seniorLabel = useSeniorLabel();
  const { error, busy, run } = useActionFeedback();
  const [kind, setKind] = useState<MediaKind>("PhotoClip");
  const [photoTitle, setPhotoTitle] = useState("");
  const [selectedFileName, setSelectedFileName] = useState("");
  const [durationSec, setDurationSec] = useState("15");
  const [stationName, setStationName] = useState("");
  const [streamUrl, setStreamUrl] = useState("");
  const [showTitle, setShowTitle] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");

  if (!open) return null;

  const nameForHer = seniorLabel || "her";
  const addedStations = media.stations.filter((station) => station.addedBy !== "").length;
  const parsedDuration = Number(durationSec);
  const clipValid = photoTitle.trim() !== "" && Number.isFinite(parsedDuration) && clipFits(Math.trunc(parsedDuration));
  const stationValid =
    stationName.trim() !== "" &&
    streamUrl.trim() !== "" &&
    streamUrl.trim().startsWith("https://") &&
    roomForStation(addedStations);
  const showValid = showTitle.trim() !== "" && isYoutubeUrl(youtubeUrl);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel="Close send sheet">
        <DialogTitle>Send to {nameForHer}</DialogTitle>

        {error ? <Alert variant="caution">{error}</Alert> : null}

        <SegmentedControl
          aria-label="What to send"
          size="sm"
          value={kind}
          onValueChange={(next) => {
            if (next === "PhotoClip" || next === "RadioStation" || next === "VideoShow") setKind(next);
          }}
          options={MEDIA_OPTIONS}
        />

        {kind === "PhotoClip" ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="media-photo-file">Choose photo or video</Label>
              <Input
                id="media-photo-file"
                type="file"
                accept="image/*,video/*"
                className="block min-h-12 w-full rounded-tile border border-border bg-panel px-3 py-2.5 text-detail text-foreground"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (!file) return;
                  setSelectedFileName(file.name);
                  if (photoTitle.trim() === "") {
                    setPhotoTitle(file.name.replace(/\.[^.]+$/, ""));
                  }
                }}
              />
              {selectedFileName ? (
                <span className="text-detail text-muted-foreground">Selected: {selectedFileName}</span>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="media-photo-title">Photo or clip caption</Label>
              <Input
                id="media-photo-title"
                placeholder="Garden roses"
                value={photoTitle}
                onChange={(event) => setPhotoTitle(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="media-clip-seconds">Clip length (seconds, up to 180)</Label>
              <Input
                id="media-clip-seconds"
                type="number"
                value={durationSec}
                onChange={(event) => setDurationSec(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <Button
              variant="prominent"
              size="md"
              loading={busy}
              disabled={busy || !clipValid}
              data-story='spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"'
              data-quint="sendWords"
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void run((shell) =>
                  shell.sendPhotoOrClip({ title: photoTitle, durationSec: Math.trunc(parsedDuration) }),
                ).then((exit) => {
                  if (Exit.isSuccess(exit)) {
                    setPhotoTitle("");
                    setSelectedFileName("");
                  }
                });
              }}
            >
              <Image aria-hidden size={18} />
              Send to {nameForHer}
            </Button>
          </div>
        ) : null}

        {kind === "RadioStation" ? (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-detail text-muted-foreground">
              {addedStations} of {maxStations} stations added from here
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="media-station-name">Station name</Label>
              <Input
                id="media-station-name"
                placeholder="Classical 99.5"
                value={stationName}
                onChange={(event) => setStationName(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="media-station-url">Stream link</Label>
              <Input
                id="media-station-url"
                placeholder="https://stream.radio.example/classical"
                value={streamUrl}
                onChange={(event) => setStreamUrl(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <Button
              variant="prominent"
              size="md"
              loading={busy}
              disabled={busy || !stationValid}
              data-story='spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"'
              data-quint="sendWords"
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void run((shell) => shell.addRadioStation({ name: stationName, streamUrl })).then((exit) => {
                  if (Exit.isSuccess(exit)) {
                    setStationName("");
                    setStreamUrl("");
                  }
                });
              }}
            >
              <Radio aria-hidden size={18} />
              Add station
            </Button>
            {media.stations.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {media.stations.map((station) => (
                  <li
                    key={station.id}
                    className="flex items-center justify-between gap-2 rounded-row border border-border bg-panel px-3.5 py-2.5"
                  >
                    <span className="flex flex-col">
                      <span className="text-detail font-bold text-foreground">{station.name}</span>
                      <span className="text-detail text-muted-foreground">
                        {station.addedBy ? `Added by ${station.addedBy}` : `${nameForHer}’s station`}
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <SignalBadge tone={station.tabletReported ? "ok" : "info"} size="sm">
                        {sendWords(station.tabletReported)}
                      </SignalBadge>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Remove ${station.name}`}
                        disabled={busy || media.stations.length < 2}
                        className="min-h-11 min-w-11 rounded-full"
                        onClick={() => void run((shell) => shell.removeRadioStation(station.id))}
                      >
                        <Trash2 aria-hidden size={16} />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {kind === "VideoShow" ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="media-show-title">Show title</Label>
              <Input
                id="media-show-title"
                placeholder="Gardening Hour"
                value={showTitle}
                onChange={(event) => setShowTitle(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="media-show-url">YouTube link</Label>
              <Input
                id="media-show-url"
                placeholder="https://youtu.be/abc123"
                value={youtubeUrl}
                onChange={(event) => setYoutubeUrl(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <Button
              variant="prominent"
              size="md"
              loading={busy}
              disabled={busy || !showValid}
              data-story='spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"'
              data-quint="sendWords"
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void run((shell) => shell.sendVideoShow({ title: showTitle, youtubeUrl })).then((exit) => {
                  if (Exit.isSuccess(exit)) {
                    setShowTitle("");
                    setYoutubeUrl("");
                  }
                });
              }}
            >
              <Film aria-hidden size={18} />
              Send to {nameForHer}
            </Button>
          </div>
        ) : null}

        <RecentMediaList items={media.items} />
      </DialogContent>
    </Dialog>
  );
}
