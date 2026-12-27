import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import { mailScreen, retriesUnshown } from "./MailApp.meta.tsx";
import type { PdfViewerProps } from "./PdfViewer.tsx";

const save = fn();
const retry = fn();
const bigger = fn();
const line = (width: string, gap = "mt-3.5") => <i className={`block h-3 rounded-line bg-pdf ${gap}`} style={{ width }} />;
const page = (heading: string, subheading?: string) => (
  <div className="px-12 py-11">
    <div className="text-body-lg leading-7 font-bold text-avatar-1">{heading}</div>
    {subheading && <div className="mt-4 text-body leading-[26px] font-bold text-foreground">{subheading}</div>}
    {line("80%")}
    {line("100%")}
    {line("60%")}
    {line("90%", "mt-[26px]")}
    {line("70%")}
    {line("100%")}
    {line("50%")}
  </div>
);

export const makesBigger = (onBigger: ReturnType<typeof fn>) => async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("button", { name: "Smaller" })).toBeDisabled();
  await userEvent.click(canvas.getByRole("button", { name: "Bigger" }));
  await expect(onBigger).toHaveBeenCalled();
};

export const meta: ComponentMeta<PdfViewerProps> = {
  args: {
    title: "Visit form.pdf",
    backLabel: "Clinic email",
    pageLabel: "Page 1 of 2",
    onBack: fn(),
    savable: true,
    onSave: save,
    onClose: fn(),
    children: page("Main St Clinic", "Patient visit form"),
  },
  examples: {
    Loading: { status: "loading" },
    "Can’t show": { status: "failed", errorLabel: "This PDF can’t be shown on this tablet.", onRetry: retry },
    Saved: { saveStatus: "saved" },
    "Save failed": { saveStatus: "failed", onRetryAction: fn() },
    "From Files": { title: "Medicare summary.pdf", backLabel: "Files", pageLabel: "Page 1 of 4", savable: false, children: page("Medicare summary"), sized: { size: 100, smallest: 100, largest: 300, onBigger: bigger } },
    Larger: { title: "Medicare summary.pdf", savable: false, children: page("Medicare summary"), sized: { size: 200, smallest: 100, largest: 300, onBigger: bigger, onSmaller: fn() } },
  },
  decorator: mailScreen,
  play: {
    Default: tapCalls("Save to Documents", save, { rest: true }),
    "Can’t show": retriesUnshown("Save to Documents", retry),
    "From Files": makesBigger(bigger),
  },
};
