// spec/app/files.md, "Story: Show Grace a photo or a paper"; spec/app/files.md, "Only what she attached and can still see in Grace's window is sent, and removing it takes it out"
import { type AttachOption, GraceAttached, GraceAttachMenu } from "@repo/ui";
import { Camera, FileText, Image as ImageIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { type Attachment, isPaged, pictureGoesLine, type SavedFile } from "../gen/app__files.ts";
import { SavedChoice } from "./SavedChoice.tsx";
import { useAttached, useAttachmentActions } from "./useApp.ts";

type Source = "photos" | "file";

const story = 'spec/app/files.md, "Story: Show Grace a photo or a paper"';
const keeps: Record<Source, (file: SavedFile) => boolean> = { photos: ({ kind }) => kind === "Photo", file: ({ kind }) => isPaged(kind) };
const nothingSaved: Record<Source, string> = { photos: "No photos are saved on this tablet yet.", file: "No papers are saved on this tablet yet." };
const takePhoto: AttachOption = { id: "camera", label: "Take a photo", action: "leavingAs", icon: <Camera size={24} aria-hidden /> };
const saved: AttachOption[] = [
  { id: "photos", label: "Choose a photo", action: "leavingAs", icon: <ImageIcon size={24} aria-hidden /> },
  { id: "file", label: "Choose a paper", action: "attach", icon: <FileText size={24} aria-hidden /> },
];
const itemId = ({ file, page }: Attachment) => `${file}:${page}`;

export function GraceAttach() {
  const actions = useAttachmentActions();
  const [source, setSource] = useState<Source>();
  if (!actions.offered) return null;
  const choose = async (id: string) => {
    if (id === "camera") { await actions.takePhoto(); return; }
    if (id === "file" || await actions.mayShowPictures()) setSource(id === "file" ? "file" : "photos");
  };
  return (
    <>
      <GraceAttachMenu story={story} options={actions.camera ? [takePhoto, ...saved] : saved} onChoose={(id) => void choose(id)} />
      {source && <SavedChoice source={source} keep={keeps[source]} none={nothingSaved[source]}
        onCancel={() => setSource(undefined)} onOpenChange={(open) => { if (!open) setSource(undefined); }}
        onChoose={({ file }) => { setSource(undefined); void actions.give(file, isPaged(file.kind) ? 1 : 0); }} />}
    </>
  );
}

export function GraceAttachedTray() {
  const { items, busy, line } = useAttached();
  const { takeBack } = useAttachmentActions();
  const shown = useMemo(() => items.map((item) => ({
    id: itemId(item), name: item.name, picture: !isPaged(item.kind),
    ...(item.pages > 1 ? { detail: `Page ${item.page} of ${item.pages}` } : {}),
  })), [items]);
  const pictures = items.some(({ kind }) => !isPaged(kind));
  return <GraceAttached items={shown} busy={busy} line={line || (pictures ? pictureGoesLine : undefined)} story={story}
    onRemove={(id) => { const item = items.find((one) => itemId(one) === id); if (item) takeBack(item); }} />;
}
