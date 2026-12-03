import { memo, type ReactNode } from "react";
import { Avatar, type AvatarProps } from "./Avatar.tsx";
import { ListRow, type ListRowProps } from "./ListRow.tsx";
import { mailIcons } from "./mailIcons.ts";

export type MailContact = {
  name: string;
  photo?: string;
  tone?: AvatarProps["tone"];
  mark?: ReactNode;
};

export type MailContactAvatarProps = Omit<AvatarProps, "name" | "src" | "tone" | "children"> & {
  /** Who it shows. */
  contact: MailContact;
};

/** A contact's round avatar: their photo, or their initial or mark on their tone (prototype `av()`). */
export function MailContactAvatar({ contact, ...props }: MailContactAvatarProps) {
  return (
    <Avatar name={contact.name} src={contact.photo} tone={contact.tone} {...props}>
      {contact.mark}
    </Avatar>
  );
}

export type MailMessageRowProps = Omit<ListRowProps, "title" | "subtitle" | "leading" | "time" | "onClick"> & {
  /** Who sent it, or for a draft who it is to. */
  from: MailContact;
  /** The subject, or what stands in for it, such as "You replied: …". */
  subject: string;
  /** When it arrived, as the app formats it: "2:15 PM", "Yesterday". */
  time: string;
  /** The email account it came to, under the time, when there are several (prototype `.actag`). */
  account?: string;
  /** It carries photos or files: a paperclip follows the subject. */
  attachment?: boolean;
  /** The accessible name of the paperclip. */
  attachmentLabel?: string;
  /** Opens the email. */
  onOpen?: () => void;
};

/**
 * One email in a folder: the sender's avatar, name and unread dot, the subject, when it came and, with several
 * accounts, which one it came to (prototype `mrow()`).
 * @model spec/app/emailItem.md
 * @design packages/design-system/design.md#windows
 */
export const MailMessageRow = memo(function MailMessageRow({ from, subject, time, account, attachment = false, attachmentLabel = "Has attachments", onOpen, ...props }: MailMessageRowProps) {
  return (
    <ListRow
      title={from.name}
      truncate
      subtitle={
        <>
          {subject}
          {attachment && (
            <>
              {" · "}
              <mailIcons.clip role="img" aria-label={attachmentLabel} size={18} strokeWidth={2.2} className="inline-block align-[-3px]" />
            </>
          )}
        </>
      }
      time={account ? undefined : time}
      trailing={
        account ? (
          <span className="flex flex-col items-end gap-1 self-start pt-1.5 whitespace-nowrap text-muted-foreground">
            <span className="text-control leading-6 font-medium">{time}</span>
            <span className="text-caption leading-5 font-semibold">{account}</span>
          </span>
        ) : undefined
      }
      leading={<MailContactAvatar contact={from} aria-hidden />}
      onClick={onOpen}
      {...props}
    />
  );
});
