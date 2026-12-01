import { expect, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { Button } from "./Button.tsx";
import { FieldRow, type FieldGroupProps, rowAction } from "./FieldGroup.tsx";
import { SegmentedControl } from "./SegmentedControl.tsx";
import { TextField } from "./TextField.tsx";

const rows = (
  <>
    <TextField variant="row" label="Account name" placeholder="For example: margaret" autoComplete="off" enterKeyHint="next" />
    <TextField
      variant="row"
      label="Password"
      type="password"
      placeholder="Type the password"
      autoComplete="off"
      enterKeyHint="go"
      data-sensitive="true"
      action={<Button variant="tinted" size="compact" className={rowAction}>Show</Button>}
    />
  </>
);

export const meta: ComponentMeta<FieldGroupProps> = {
  args: { children: rows },
  examples: {
    Choices: {
      children: (
        <>
          <FieldRow label="Day" action={<Button variant="tinted" size="compact" className={rowAction}>Change</Button>}>
            Friday, November 13
          </FieldRow>
          <FieldRow label="Repeats">
            <SegmentedControl aria-label="Repeats" size="sm" className="my-1.5 flex-1" defaultValue="Never" options={["Never", "Every week", "Every month"].map((o) => ({ value: o, label: o }))} />
          </FieldRow>
        </>
      ),
    },
  },
  decorator: (story) => (
    <form className="w-[852px] bg-background p-6 font-sans" onSubmit={(event) => event.preventDefault()}>
      {story()}
    </form>
  ),
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await userEvent.click(canvas.getByText("Account name"));
      await userEvent.keyboard("margaret{Enter}");
      await expect(canvas.getByRole<HTMLInputElement>("textbox", { name: "Account name" }).value).toBe("margaret");
      await expect(canvas.getByLabelText("Password")).toHaveFocus();
    },
  },
};
