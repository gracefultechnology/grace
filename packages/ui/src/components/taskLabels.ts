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
