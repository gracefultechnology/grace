// spec/app/intents.md, "Story: Come back to something I asked for"
import { Alert, Button, PageHeading, PageText } from "@repo/ui";
import { reminderPlanWords } from "./care/reminders.ts";
import { useCarePlatform } from "./useApp.ts";
import { useLaterThings } from "./useLaterThings.ts";

export function LaterThingsList() {
  const { state, failed, open, remove } = useLaterThings();
  const { reminders } = useCarePlatform();
  const things = state?.things ?? [];
  if (things.length === 0) return null;
  return (
    <section aria-label="Things for later" className="flex flex-col gap-3">
      <PageHeading level="title">Things for later</PageHeading>
      {failed ? <Alert variant="caution">{failed}</Alert> : null}
      <div className="flex flex-col gap-2.5">
        {things.map((thing) => {
          const reminder = reminders.find((r) => r.id === thing.reminder);
          return (
            <div key={thing.id} role="group" aria-label={thing.title} className="box-border flex min-h-24 flex-wrap items-center gap-4 rounded-row bg-panel px-[22px] py-4 text-foreground">
              <div className="min-w-0 flex-1">
                <span className="block text-lead leading-[30px] font-bold text-chrome">{thing.title}</span>
                <PageText tone="secondary">{URL.parse(thing.site)?.host || thing.site} · {reminder ? reminderPlanWords(reminder) : "No reminder"}</PageText>
              </div>
              <Button variant="prominent" size="pill" data-story='spec/app/intents.md, "Story: Come back to something I asked for"' data-quint="openThing" onClick={() => open(thing.id)}>Open</Button>
              <Button variant="tinted" size="pill" data-story='spec/app/intents.md, "Story: Come back to something I asked for"' data-quint="removeThing" onClick={() => remove(thing.id)}>Remove</Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
