import type { ReactNode } from "react";
import { PortalContainerContext } from "./portalContext.ts";

export type PortalContainerProviderProps = {
  container?: HTMLElement | null;
  children: ReactNode;
};

export function PortalContainerProvider({ container, children }: PortalContainerProviderProps) {
  return <PortalContainerContext value={container}>{children}</PortalContainerContext>;
}
