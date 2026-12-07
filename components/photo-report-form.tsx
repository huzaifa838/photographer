"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { reportSchema } from "@/lib/validation";
import { useAuth } from "@/components/auth-provider";
import { readApiJson } from "@/lib/api-client";

const reasons = ["copyright", "nudity", "harassment", "spam", "other"] as const;
type ReportFields = z.infer<typeof reportSchema>;

export function PhotoReportForm({ photoId }: { photoId: string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const form = useForm<ReportFields>({
    resolver: zodResolver(reportSchema),
    defaultValues: { photoId, reason: "other", details: "" },
  });

  async function submit(values: ReportFields) {
    setMessage("");
    setIsError(false);
    if (!user) {
      setMessage("Sign in to send a report.");
      setIsError(true);
      return;
    }
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      await readApiJson(response);
      setMessage("Thank you. Your report has been received.");
      form.reset({ photoId, reason: "other", details: "" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The report could not be submitted.");
      setIsError(true);
    }
  }

  return (
    <div>
      <button className="report-toggle" onClick={() => setOpen((value) => !value)} type="button">
        {open ? "Cancel report" : "Report"}
      </button>
      {open && (
        <div className="report-panel">
          <h3>Report this photograph</h3>
          {!user ? (
            <p className="form-error">Sign in to send a report.</p>
          ) : (
            <form onSubmit={form.handleSubmit(submit)}>
              <div className="field">
                <label htmlFor={`report-reason-${photoId}`}>Reason</label>
                <select id={`report-reason-${photoId}`} {...form.register("reason")}>
                  {reasons.map((reason) => <option key={reason} value={reason}>{reason[0].toUpperCase() + reason.slice(1)}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor={`report-details-${photoId}`}>Details (optional)</label>
                <textarea id={`report-details-${photoId}`} maxLength={1000} {...form.register("details")} />
              </div>
              <button className="button button-small" disabled={form.formState.isSubmitting} type="submit">
                {form.formState.isSubmitting ? "Sending…" : "Send report"}
              </button>
            </form>
          )}
          {message && <p className={isError ? "form-error" : "form-success"} role={isError ? "alert" : "status"}>{message}</p>}
        </div>
      )}
    </div>
  );
}
