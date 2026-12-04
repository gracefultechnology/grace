import { Check } from "lucide-react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { PlayIcon, SpeakerIcon, SpeakerOffIcon } from "../icons.tsx";
import { Button } from "./Button.tsx";
import { ListRow } from "./ListRow.tsx";
import { Rail } from "./Rail.tsx";
import { homeRail } from "./Rail.meta.tsx";
import type { RailPopoverProps } from "./RailPopover.tsx";
import { Slider } from "./Slider.tsx";
import { TabletScreen } from "./TabletScreen.tsx";

const volume: RailPopoverProps = {
  title: "Volume",
  value: "60%",
  top: 335,
  onClose: fn(),
  children: <Slider value={60} label="Volume" decreaseLabel="Quieter" increaseLabel="Louder" className="mt-5" />,
  note: "Grace’s voice, videos and sounds all use this volume.",
  actions: (
    <>
      <Button variant="tinted" size="pill"><PlayIcon className="size-5.5" />Test sound</Button>
      <Button variant="tinted" size="pill"><SpeakerOffIcon className="size-5.5" />Mute</Button>
    </>
  ),
};
const wifi: RailPopoverProps = {
  title: "Wi-Fi",
  top: 138,
  onClose: fn(),
  children: <ListRow className="mt-[18px] bg-muted" leading={<Check size={30} strokeWidth={2.6} aria-hidden className="shrink-0 text-ok" />} title="Home Network" subtitle="Connected · Strong signal" chevron />,
  actions: <Button variant="tinted" size="pill">Choose another network</Button>,
};

export const meta: ComponentMeta<RailPopoverProps> = {
  args: volume,
  states: {
    Muted: {
      ...volume,
      value: "Muted",
      note: "Grace will show her words on screen while you’re muted.",
      actions: <Button variant="prominent" size="pill"><SpeakerIcon className="size-5.5" />Unmute</Button>,
    },
    "Wi-Fi": wifi,
    "Wi-Fi offline": {
      ...wifi,
      className: "offline",
      children: undefined,
      note: "Not connected",
      actions: <Button variant="prominent" size="pill">Connect</Button>,
    },
  },
  decorator: (story) => (
    <TabletScreen className="group/tablet">
      <Rail
        {...homeRail(null, {
          raise: {
            wifi: "group-has-[[role=dialog][aria-label=Wi-Fi]]/tablet:bg-card group-has-[[role=dialog][aria-label=Wi-Fi]]/tablet:text-primary group-has-[[role=dialog][aria-label=Wi-Fi]]/tablet:shadow-raised",
            volume: "group-has-[[role=dialog][aria-label=Volume]]/tablet:bg-card group-has-[[role=dialog][aria-label=Volume]]/tablet:text-primary group-has-[[role=dialog][aria-label=Volume]]/tablet:shadow-raised",
          },
          offline: { wifi: "group-has-[.offline]/tablet:hidden", slash: "hidden group-has-[.offline]/tablet:block" },
        })}
      />
      {story()}
    </TabletScreen>
  ),
  play: {
    Default: async ({ args, canvasElement }: { args: RailPopoverProps; canvasElement: HTMLElement }) => {
      const close = within(canvasElement).getByRole("button", { name: "Close" });
      await userEvent.click(close);
      await expect(args.onClose).toHaveBeenCalled();
      close.blur();
    },
  },
};
