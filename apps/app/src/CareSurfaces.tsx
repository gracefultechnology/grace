// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: Call someone from the tablet"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/app/music.md, "Story: Listen to the radio"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/homeServices.md, "Story: Find and hire help"
import { SegmentedControl } from "@repo/ui";
import { type ComponentProps, useCallback, useState } from "react";
import type { CareServiceSurface } from "./carePlatform.vibe";
import { Delivery } from "./Delivery.tsx";
import { Music } from "./Music.tsx";
import { Reminders } from "./Reminders.tsx";
import { Rides } from "./Rides.tsx";
import { Services } from "./Services.tsx";
import { VideoCalling } from "./VideoCalling.tsx";
import { useCarePlatformActions } from "./useApp.ts";

function RidesAndDeliveryOverlay({ cover, onClose }: { cover: Pick<ComponentProps<"div">, "inert" | "aria-hidden">; onClose: () => void }) {
  const [section, setSection] = useState<"rides" | "delivery">("rides");
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="px-6 pt-3">
        <SegmentedControl
          aria-label="Rides or delivery"
          className="w-full max-w-[420px]"
          options={[
            { value: "rides", label: "Rides" },
            { value: "delivery", label: "Delivery" },
          ]}
          value={section}
          onValueChange={(next) => { if (next === "rides" || next === "delivery") setSection(next); }}
        />
      </div>
      <div className="min-h-0 flex-1">
        {section === "rides" ? <Rides {...cover} onClose={onClose} /> : <Delivery {...cover} onClose={onClose} />}
      </div>
    </div>
  );
}

export function CareSurfaceOverlay({ surface, covered }: { surface: CareServiceSurface; covered: boolean }) {
  const { run } = useCarePlatformActions();
  const onClose = useCallback(() => {
    void run((care) => care.closeServiceSurface());
  }, [run]);
  const cover: Pick<ComponentProps<"div">, "inert" | "aria-hidden"> = covered ? { inert: true, "aria-hidden": true } : {};

  switch (surface) {
    case "CallFamily":
      return <VideoCalling {...cover} onClose={onClose} />;
    case "Medications":
      return <Reminders {...cover} onClose={onClose} />;
    case "RidesAndGroceries":
      return <RidesAndDeliveryOverlay cover={cover} onClose={onClose} />;
    case "Music":
      return <Music {...cover} onClose={onClose} />;
    case "HomeAndConcierge":
      return <Services {...cover} onClose={onClose} />;
  }
}
