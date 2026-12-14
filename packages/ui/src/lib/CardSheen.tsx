import { turnsNear } from "../components/launcherTurn.ts";
import { cn } from "./cn.ts";

const still = "group-data-dragging/home:[animation-play-state:paused] group-data-turning/home:[animation-play-state:paused] group-data-offpage/card:[animation-play-state:paused]";

export function CardSheen() {
  return (
    <span aria-hidden {...turnsNear} className={cn("pointer-events-none absolute inset-0 overflow-hidden rounded-card", turnsNear.className)}>
      <span className={cn("absolute inset-0 animate-sheen-pan bg-gradient-sheen bg-size-[400%_100%] bg-position-[50%_0] bg-no-repeat motion-reduce:animate-none", still)} />
    </span>
  );
}
