import type { ComponentProps, ReactNode } from "react";
import { BrowserDialog } from "../components/BrowserNoticeDialog.tsx";
import { Button } from "../components/Button.tsx";
import { PageText } from "../components/PageHeading.tsx";

type BrowserActionDialogProps = Omit<ComponentProps<"div">, "title" | "children" | "ref"> & {
  title: string;
  icon: ReactNode;
  body: ReactNode;
  primaryIcon: ReactNode;
  primaryLabel: string;
  cancelLabel: string;
  onPrimary: () => void;
  onCancel: () => void;
  open?: boolean;
  modal?: boolean;
};

export function BrowserActionDialog({
  title,
  icon,
  body,
  primaryIcon,
  primaryLabel,
  cancelLabel,
  onPrimary,
  onCancel,
  open = true,
  modal = true,
  className,
  ...props
}: BrowserActionDialogProps) {
  return (
    <BrowserDialog
      open={open}
      modal={modal}
      title={title}
      icon={icon}
      onEscape={onCancel}
      className={className}
      actions={
        <>
          <Button variant="prominent" size="pill" onClick={onPrimary}>
            {primaryIcon}
            {primaryLabel}
          </Button>
          <Button variant="tinted" size="pill" onClick={onCancel}>{cancelLabel}</Button>
        </>
      }
      {...props}
    >
      <PageText className="mt-3.5">{body}</PageText>
    </BrowserDialog>
  );
}
