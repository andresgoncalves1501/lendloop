"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import AutomationActivity from "@/components/AutomationActivity";
import StatusBadge from "@/components/StatusBadge";
import { formatDateRange } from "@/helpers/dates";
import { api } from "@convex/_generated/api";

const FILTERS = [
  ["all", "All"],
  ["pending", "Pending"],
  ["approved", "Active"],
  ["overdue", "Overdue"],
  ["returned", "Returned"],
  ["declined", "Declined"],
] as const;

type Filter = (typeof FILTERS)[number][0];

const LoansTable = () => {
  const [filter, setFilter] = useState<Filter>("all");
  const loans = useQuery(api.borrowRequests.listAll, {
    filter: filter === "all" ? undefined : filter,
  });

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-sm transition-colors ${
      active
        ? "border-emerald-600 bg-emerald-600 text-white"
        : "border-slate-300 bg-white text-slate-700 hover:border-emerald-600"
    }`;

  return (
    <div className="space-y-3">
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Filter loans by status"
      >
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={chip(filter === value)}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="p-3 font-medium">Tool</th>
              <th className="p-3 font-medium">Borrower</th>
              <th className="p-3 font-medium">Owner</th>
              <th className="p-3 font-medium">Dates</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Notifications</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loans === undefined && (
              <tr>
                <td className="p-3 text-slate-500" colSpan={6}>
                  Loading…
                </td>
              </tr>
            )}
            {loans?.length === 0 && (
              <tr>
                <td className="p-3 text-slate-500" colSpan={6}>
                  No loans match this filter.
                </td>
              </tr>
            )}
            {loans?.map((loan) => (
              <tr key={loan._id} className="align-top">
                <td className="p-3 font-medium">{loan.toolName}</td>
                <td className="p-3">{loan.requesterName}</td>
                <td className="p-3">{loan.ownerName}</td>
                <td className="whitespace-nowrap p-3">
                  {formatDateRange(loan.startDate, loan.dueDate)}
                </td>
                <td className="p-3">
                  <StatusBadge
                    status={loan.isOverdue ? "overdue" : loan.status}
                  />
                </td>
                <td className="p-3">
                  <AutomationActivity activity={loan} showErrors stacked />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default LoansTable;
