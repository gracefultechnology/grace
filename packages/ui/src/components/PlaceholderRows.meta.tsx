import type { ComponentMeta } from "vibestack/stories";
import type { PlaceholderRowsProps } from "./PlaceholderRows.tsx";

export const meta: ComponentMeta<PlaceholderRowsProps> = {
  decorator: (story) => <div className="w-[420px] rounded-card bg-card p-6">{story()}</div>,
};
