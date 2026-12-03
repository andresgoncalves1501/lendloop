"use client";

import { useEffect, useState } from "react";
import { cn } from "@/helpers/cn";
import { formatDateTime, formatRelative } from "@/helpers/dates";

interface AutomationActivityProps {
  activity: Activity;
  showErrors?: boolean;
  stacked?: boolean;
}

type Activity = {
  ownerNotifiedAt?: number;
  requesterNotifiedAt?: number;
  lastReminderAt?: number;
  notificationError?: string;
};

/** Re-renders every minute so "5 minutes ago" stays accurate. */
function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * What the n8n workflows have done for a loan, from their write-backs:
 * e.g. "Owner notified 2 days ago · Overdue reminder sent today".
 * `showErrors` is for the owner and admins, who can act on a failure.
 */
const AutomationActivity = ({
  activity,
  showErrors = false,
  stacked = false,
}: AutomationActivityProps) => {
  const now = useNow();
  const entries: [string, number][] = [];
  if (activity.ownerNotifiedAt)
    entries.push(["Owner notified", activity.ownerNotifiedAt]);
  if (activity.requesterNotifiedAt) {
    entries.push(["Borrower notified", activity.requesterNotifiedAt]);
  }
  if (activity.lastReminderAt) {
    entries.push(["Overdue reminder sent", activity.lastReminderAt]);
  }
  const error = showErrors ? activity.notificationError : undefined;
  if (entries.length === 0 && !error) return null;

  return (
    <div className={cn("text-xs text-slate-500", stacked && "space-y-0.5")}>
      {entries.length > 0 && (
        <p className={cn(stacked && "space-y-0.5")}>
          {entries.map(([label, at], i) => (
            <span key={label} className={cn(stacked && "block")}>
              {!stacked && i > 0 && " · "}
              {label}{" "}
              <time
                dateTime={new Date(at).toISOString()}
                title={formatDateTime(at)}
              >
                {formatRelative(at, now)}
              </time>
            </span>
          ))}
        </p>
      )}
      {error && <p className="text-amber-700">Notification failed: {error}</p>}
    </div>
  );
};

export default AutomationActivity;
