import { AlertTriangle, CheckCircle2, Info, ShieldAlert, Sparkles } from "lucide-react";
import type { ComponentMeta } from "vibestack/stories";
import type { SignalBadgeProps } from "./SignalBadge.tsx";

export const meta: ComponentMeta<SignalBadgeProps> = {
  args: { tone: "signal", dot: true, children: "Live Now" },
  examples: {
    Ok: { tone: "ok", dot: false, icon: <CheckCircle2 size={15} strokeWidth={2.2} />, children: "Verified" },
    Warn: { tone: "warn", dot: false, icon: <AlertTriangle size={15} strokeWidth={2.2} />, children: "Needs rotation" },
    Info: { tone: "info", dot: false, icon: <Info size={15} strokeWidth={2.2} />, children: "Receipt saved" },
    Destructive: { tone: "destructive", dot: false, icon: <ShieldAlert size={15} strokeWidth={2.2} />, children: "Quarantined" },
    Lavender: { tone: "lavender", dot: false, icon: <Sparkles size={15} strokeWidth={2.2} />, children: "Co-Pilot" },
    Neutral: { tone: "neutral", dot: false, children: "Caregiver Only" },
    Small: { tone: "signal", size: "sm", dot: false, children: "3" },
  },
  decorator: (story) => <div className="bg-background p-6">{story()}</div>,
};
