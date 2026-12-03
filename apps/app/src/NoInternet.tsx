// spec/app/shell.md, "Wi-Fi with no internet offers Get help, every other lost connection offers Connect"
import { WifiSignal, WifiSlash } from "@repo/ui";
import { Wifi } from "lucide-react";
import type { Connectivity } from "../gen/app__shell.ts";

export function NetworkMark({ connectivity, size = 30 }: { connectivity: Connectivity; size?: number }) {
  return connectivity === "WifiOnly" ? <WifiSignal size={size} strength={3} noInternet /> : <WifiSlash size={size} />;
}

export function NetworkStepWords({ connectivity }: { connectivity: Connectivity }) {
  return connectivity === "WifiOnly" ? <>Get help</> : <><Wifi aria-hidden size={22} strokeWidth={2.2} />Connect</>;
}
