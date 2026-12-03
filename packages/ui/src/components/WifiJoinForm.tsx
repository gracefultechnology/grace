import { useId, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { cn } from "../lib/cn.ts";
import { Alert } from "./Alert.tsx";
import { Button } from "./Button.tsx";
import { FieldGroup, FieldRow, FormActions, rowAction } from "./FieldGroup.tsx";
import { bareInput } from "./inputStyles.ts";
import { PageText } from "./PageHeading.tsx";
import { TextField } from "./TextField.tsx";

export type WifiJoinFormProps = Omit<ComponentProps<"form">, "onSubmit"> & {
  /** The network being joined. */
  network: string;
  /** The network asks for a person's own account name as well as a password. */
  account?: boolean;
  /** The account name typed so far. */
  user?: string;
  onUserChange?: (user: string) => void;
  /** The password typed so far; it stays in the tablet and is never shown to Grace. */
  password?: string;
  onPasswordChange?: (password: string) => void;
  /** The password shows as text. */
  showPassword?: boolean;
  onShowPasswordChange?: (show: boolean) => void;
  /** Why the last try failed, announced as an alert above the card, which gets the error ring. */
  error?: ReactNode;
  /** Called by Join, once what the network asks for is typed. */
  onJoin?: () => void;
  /** Shows "Ask Grace to help", after a second failed try (prototype `W.err>=2`). */
  askGrace?: boolean;
  /** Called by "Ask Grace to help". */
  onAskGrace?: () => void;
  /** The form's accessible name; the Settings header names the page. */
  title?: string;
  /** The one line above the card saying what to type. */
  description?: ReactNode;
  userLabel?: string;
  /** An example account name, such as the person's own: "For example: margaret". */
  userPlaceholder?: string;
  passwordLabel?: string;
  passwordPlaceholder?: string;
  showLabel?: string;
  hideLabel?: string;
  joinLabel?: string;
  askGraceLabel?: string;
};

/**
 * Settings' page for joining a locked network: its password (and account name, where the network asks for one) in one
 * grouped card, with Show in the password row and a full-width Join; the header's Back leaves (prototype `wifiPage()`
 * with `X.wifi.join`).
 * @model spec/app/network.md
 * @design packages/design-system/design.md#forms
 */
export function WifiJoinForm({
  network,
  account = false,
  user = "",
  onUserChange,
  password = "",
  onPasswordChange,
  showPassword = false,
  onShowPasswordChange,
  error,
  onJoin,
  askGrace = false,
  onAskGrace,
  title = `Join ${network}`,
  description = account ? "Use the account name and password the center gave you." : "The password is usually on a sticker on the internet box.",
  userLabel = "Account name",
  userPlaceholder,
  passwordLabel = "Password",
  passwordPlaceholder = "Type the password",
  showLabel = "Show",
  hideLabel = "Hide",
  joinLabel = "Join",
  askGraceLabel = "Ask Grace to help",
  className,
  ...props
}: WifiJoinFormProps) {
  const passwordId = useId();
  const ready = password !== "" && (!account || user !== "");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) onJoin?.();
  };
  return (
    <form aria-label={title} onSubmit={submit} className={cn("font-sans", className)} {...props}>
      <PageText tone="secondary">{description}</PageText>
      {error ? (
        <Alert variant="caution" icon={<TriangleAlert size={26} strokeWidth={2.2} />} className="mt-[18px] max-w-[620px]">
          {error}
        </Alert>
      ) : null}
      <FieldGroup invalid={!!error} className="mt-[18px]">
        {account && (
          <TextField
            variant="row"
            label={userLabel}
            value={user}
            onChange={(event) => onUserChange?.(event.target.value)}
            placeholder={userPlaceholder}
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="next"
            autoFocus
          />
        )}
        <FieldRow
          label={passwordLabel}
          htmlFor={passwordId}
          action={
            <Button variant="tinted" size="compact" className={rowAction} onPointerDown={(event) => event.preventDefault()} onClick={() => onShowPasswordChange?.(!showPassword)}>
              {showPassword ? hideLabel : showLabel}
            </Button>
          }
        >
          <input
            id={passwordId}
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(event) => onPasswordChange?.(event.target.value)}
            placeholder={passwordPlaceholder}
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="go"
            autoFocus={!account}
            data-sensitive="true"
            aria-invalid={!!error || undefined}
            className={cn(bareInput, "h-11 w-full")}
          />
        </FieldRow>
      </FieldGroup>
      <FormActions>
        <Button type="submit" variant="main" size="pill" disabled={!ready}>
          {joinLabel}
        </Button>
        {askGrace && (
          <Button variant="tinted" size="pill" onClick={onAskGrace}>
            {askGraceLabel}
          </Button>
        )}
      </FormActions>
    </form>
  );
}
