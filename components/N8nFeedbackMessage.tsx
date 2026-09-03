import React from "react";

export type N8nFeedbackKind = "success" | "warning" | "error";

interface N8nFeedbackMessageProps {
  kind: N8nFeedbackKind;
  message: string;
}

const feedbackClass = (kind: N8nFeedbackKind) => {
  if (kind === "success") return "text-emerald-700 bg-emerald-50 border-emerald-200";
  if (kind === "error") return "text-red-700 bg-red-50 border-red-200";
  return "text-amber-700 bg-amber-50 border-amber-200";
};

export const N8nFeedbackMessage: React.FC<N8nFeedbackMessageProps> = ({ kind, message }) => (
  <p className={`mt-2 text-xs border rounded-lg px-2.5 py-2 ${feedbackClass(kind)}`}>{message}</p>
);
