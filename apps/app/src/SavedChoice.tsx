// spec/app/files.md, "Story: Save, share and remove the chosen file"; spec/app/files.md, "Story: Show Grace a photo or a paper"
import { MailAttachChooser, type MailAttachChooserProps } from "@repo/ui";
import { Effect } from "effect";
import { Suspense, use, useMemo } from "react";
import type { SavedFile } from "../gen/app__files.ts";
import { Library, type SavedPreview } from "./files.vibe";
import { useRuntime } from "./useApp.ts";

type Found = Promise<readonly SavedPreview[] | undefined>;
type ChoiceProps = Omit<MailAttachChooserProps, "onChoose"> & { onChoose: (file: SavedPreview) => void };

function Choice({ found, onChoose, ...props }: ChoiceProps & { found: Found }) {
  const saved = use(found);
  const items = useMemo(() => saved?.map((item) => ({ id: item.file.id, src: item.src, label: item.file.name })), [saved]);
  return <MailAttachChooser open {...props} failed={saved === undefined}
    items={items}
    onChoose={(id) => { const item = saved?.find((s) => s.file.id === id); if (item) onChoose(item); }} />;
}

export function SavedChoice({ keep, ...props }: ChoiceProps & { keep: (file: SavedFile) => boolean }) {
  const runtime = useRuntime();
  const found = useMemo(() => runtime.runPromise(Effect.flatMap(Library, (files) => files.saved(keep))), [runtime, keep]);
  return (
    <Suspense fallback={<MailAttachChooser open {...props} onChoose={undefined} />}>
      <Choice found={found} {...props} />
    </Suspense>
  );
}
