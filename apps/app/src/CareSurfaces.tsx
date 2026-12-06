// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/shared/calling.md, "Story: Call someone from the tablet"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/app/music.md, "Story: Listen to the radio"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/homeServices.md, "Story: Find and hire help"
import { type ComponentProps, useCallback } from "react";
import type { CareServiceSurface } from "./carePlatform.vibe";
import { Music } from "./Music.tsx";
import { Reminders } from "./Reminders.tsx";
import { Rides } from "./Rides.tsx";
import { Services } from "./Services.tsx";
import { VideoCalling } from "./VideoCalling.tsx";
import { useCarePlatformActions } from "./useApp.ts";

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
      return <Rides {...cover} onClose={onClose} />;
    case "Music":
      return <Music {...cover} onClose={onClose} />;
    case "HomeAndConcierge":
      return <Services {...cover} onClose={onClose} />;
  }
}
