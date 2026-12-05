// spec/app/shell.md, "Wi-Fi with no internet offers Get help, every other lost connection offers Connect"
import { WifiSignal, WifiSlash } from "@repo/ui";
import type { Connectivity } from "../gen/app__shell.ts";

export function NetworkMark({ connectivity, size = 30 }: { connectivity: Connectivity; size?: number }) {
  return connectivity === "WifiOnly" ? <WifiSignal size={size} strength={3} noInternet /> : <WifiSlash size={size} />;
}
