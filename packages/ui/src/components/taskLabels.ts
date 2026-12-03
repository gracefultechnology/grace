export type PaymentStatus = "unknown" | "pending" | "scheduled" | "accepted" | "completed" | "failed" | "returned";

export type PaymentStatusLabels = Record<PaymentStatus, string> & {
  reference: string;
  name: string;
};

export const paymentStatusLabels: PaymentStatusLabels = {
  unknown: "Not checked yet",
  pending: "Waiting for the company",
  scheduled: "Scheduled for {date}",
  accepted: "Accepted by {company}",
  completed: "Paid {date}",
  failed: "Didn’t go through",
  returned: "Returned",
  reference: "Confirmation {reference}",
  name: "Payment",
};

export const bookingStatusLabels: PaymentStatusLabels = {
  ...paymentStatusLabels,
  pending: "Waiting for {company} to confirm",
  scheduled: "Booked for {date}",
  accepted: "Request received by {company}",
  completed: "Visit kept {date}",
  returned: "Cancelled",
  name: "Booking",
};

export type OutcomeCheckLabels = {
  title: string;
  message: string;
  check: string;
  open: string;
  retrySave: string;
  status: PaymentStatusLabels;
};

export const billCheckLabels: OutcomeCheckLabels = {
  title: "Let’s check whether it went through",
  message: "Please don’t pay again until you’ve checked {site}.",
  check: "Check again",
  open: "Open {site}",
  retrySave: "Try saving again",
  status: paymentStatusLabels,
};

export const bookingCheckLabels: OutcomeCheckLabels = {
  ...billCheckLabels,
  message: "Please don’t book again until you’ve checked {site}.",
  status: bookingStatusLabels,
};

export type PaymentAmountChoiceLabels = {
  question: string;
  use: string;
  keep: string;
  failed: string;
  tryAgain: string;
};

export const paymentAmountChoiceLabels: Omit<PaymentAmountChoiceLabels, "question"> = {
  use: "Use this amount",
  keep: "Keep the bill amount",
  failed: "I couldn't change the amount.",
  tryAgain: "Shall we try again?",
};

export type SecretFieldLabels = {
  placeholder: string;
  show: string;
  hide: string;
  showName: string;
  hideName: string;
  send: string;
};

export const secretFieldLabels: SecretFieldLabels = {
  placeholder: "Password",
  show: "Show",
  hide: "Hide",
  showName: "Show password",
  hideName: "Hide password",
  send: "Send",
};

export type TaskStatus = "paused" | "waiting" | "done";

export type TaskCardLabels = Record<TaskStatus, string> & {
  resume: string;
  ask: string;
  stop: string;
  remove: string;
  stopQuestion: string;
  confirmStop: string;
  keep: string;
  removeQuestion: string;
  confirmRemove: string;
};

export const taskCardLabels: TaskCardLabels = {
  paused: "Paused",
  waiting: "Waiting",
  done: "Done",
  resume: "Resume",
  ask: "Ask Grace",
  stop: "Stop this task",
  remove: "Remove from list",
  stopQuestion: "Stop this task? Grace won’t carry on with it. Anything already done on the website stays done.",
  confirmStop: "Yes, stop it",
  keep: "Keep it",
  removeQuestion: "Remove this task from the list?",
  confirmRemove: "Yes, remove it",
};

export type TaskFactsLabels = {
  outcome: string;
  noOutcome: string;
  unknown: string;
  open: string;
  recheck: string;
  status: PaymentStatusLabels;
};

export const billFactsLabels: TaskFactsLabels = {
  outcome: "Payment",
  noOutcome: "No payment scheduled",
  unknown: "Not shown on the website",
  open: "Open bill",
  recheck: "Check website again",
  status: paymentStatusLabels,
};

export const bookingFactsLabels: TaskFactsLabels = {
  ...billFactsLabels,
  outcome: "Booking",
  noOutcome: "Nothing booked yet",
  open: "Open website",
  status: bookingStatusLabels,
};

export type TaskReviewLabels = {
  heading: string;
  note: string;
  stale: string;
};

export const billReviewLabels: TaskReviewLabels = {
  heading: "Pay {who}",
  note: "Nothing is paid until you say yes.",
  stale: "These details changed",
};

export const bookingReviewLabels: TaskReviewLabels = {
  ...billReviewLabels,
  heading: "Book with {who}",
  note: "Nothing is booked until you say yes.",
};
