import Link from "next/link";
import {
  TOOL_CATEGORIES,
  TOOL_CONDITIONS,
  type ToolCategory,
  type ToolCondition,
} from "@convex/helpers/toolFields";
import StatusBadge from "./StatusBadge";
import TrustedBadge from "./TrustedBadge";

interface ToolCardProps {
  tool: ToolCardData;
}

/**
 * The public listing provides only id, name and category. Signed-in views can
 * pass the optional fields to show more.
 */
export type ToolCardData = {
  _id: string;
  name: string;
  category: ToolCategory;
  condition?: ToolCondition;
  status?: string;
  owner?: { name: string; isTrustedLender: boolean };
};

const ToolCard = ({ tool }: ToolCardProps) => {
  return (
    <Link
      href={`/tools/${tool._id}`}
      className="card flex flex-col gap-2 transition-shadow hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">{tool.name}</h3>
        {tool.status && <StatusBadge status={tool.status} />}
      </div>
      <p className="text-xs text-slate-500">
        {TOOL_CATEGORIES[tool.category]}
        {tool.condition && ` · ${TOOL_CONDITIONS[tool.condition]}`}
      </p>
      {tool.owner && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Lent by {tool.owner.name}</span>
          {tool.owner.isTrustedLender && <TrustedBadge />}
        </div>
      )}
    </Link>
  );
};

export default ToolCard;
