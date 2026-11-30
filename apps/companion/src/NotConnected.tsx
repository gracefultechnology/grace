// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
import { Alert } from "@repo/ui";
import { NOT_CONNECTED } from "./companionTypes.ts";

export function NotConnected() {
  return <Alert variant="info">{NOT_CONNECTED}</Alert>;
}
