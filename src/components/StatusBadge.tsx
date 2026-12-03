import { cn } from "@/helpers/cn";

interface StatusBadgeProps {
  status: string;
  className?: string;
}

const STYLES: Record<string, string> = {
  available: "bg-emerald-100 text-emerald-800",
  borrowed: "bg-slate-200 text-slate-700",
  pending: "bg-sky-100 text-sky-800",
  approved: "bg-emerald-100 text-emerald-800",
  declined: "bg-red-100 text-red-700",
  returned: "bg-slate-200 text-slate-700",
  overdue: "bg-red-600 text-white",
};

const StatusBadge = ({ status, className }: StatusBadgeProps) => {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize",
        STYLES[status] ?? "bg-slate-100 text-slate-700",
        className,
      )}
    >
      {status}
    </span>
  );
};

export default StatusBadge;
