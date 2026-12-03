"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { formatDateRange } from "@/helpers/dates";
import { errorMessage } from "@/helpers/errors";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import AutomationActivity from "./AutomationActivity";
import StatusBadge from "./StatusBadge";

interface BorrowRequestListProps {
  requests: Request[] | undefined;
  variant: "owner" | "requester";
  emptyText: string;
}

type Request = FunctionReturnType<
  typeof api.borrowRequests.listForRequester
>[number];

const BorrowRequestList = ({
  requests,
  variant,
  emptyText,
}: BorrowRequestListProps) => {
  const approve = useMutation(api.borrowRequests.approve);
  const decline = useMutation(api.borrowRequests.decline);
  const markReturned = useMutation(api.borrowRequests.markReturned);
  const [busyId, setBusyId] = useState<Id<"borrow_requests"> | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(
    requestId: Id<"borrow_requests">,
    action: (args: { requestId: Id<"borrow_requests"> }) => Promise<null>,
  ) {
    setBusyId(requestId);
    setError(null);
    try {
      await action({ requestId });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  if (requests === undefined) {
    return <p className="text-sm text-slate-500">Loading…</p>;
  }
  if (requests.length === 0) {
    return <p className="text-sm text-slate-500">{emptyText}</p>;
  }

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {requests.map((request) => {
          const busy = busyId === request._id;
          return (
            <li
              key={request._id}
              className="flex flex-wrap items-center justify-between gap-3 p-3"
            >
              <div className="min-w-0">
                <p className="font-medium">{request.toolName}</p>
                <p className="text-sm text-slate-500">
                  {variant === "owner"
                    ? `Requested by ${request.requesterName}`
                    : `Owned by ${request.ownerName}`}
                  {" · "}
                  {formatDateRange(request.startDate, request.dueDate)}
                </p>
                <AutomationActivity
                  activity={request}
                  showErrors={variant === "owner"}
                />
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge
                  className="mr-2"
                  status={request.isOverdue ? "overdue" : request.status}
                />
                {variant === "owner" && request.status === "pending" && (
                  <>
                    <button
                      className="btn-primary"
                      disabled={busy}
                      onClick={() => run(request._id, approve)}
                    >
                      Approve
                    </button>
                    <button
                      className="btn-secondary"
                      disabled={busy}
                      onClick={() => run(request._id, decline)}
                    >
                      Decline
                    </button>
                  </>
                )}
                {variant === "owner" && request.status === "approved" && (
                  <button
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => run(request._id, markReturned)}
                  >
                    Mark returned
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default BorrowRequestList;
