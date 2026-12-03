import { createContext, use } from "react";

export const PortalContainerContext = createContext<HTMLElement | null | undefined>(undefined);

export function usePortalContainer() {
  return use(PortalContainerContext);
}
