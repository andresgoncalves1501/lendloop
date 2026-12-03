import { auth } from "@clerk/nextjs/server";
import ToolDetailView from "./ToolDetailView";

interface ToolDetailPageProps {
  params: Promise<{ id: string }>;
}

const ToolDetailPage = async ({ params }: ToolDetailPageProps) => {
  await auth.protect();
  const { id } = await params;
  return <ToolDetailView id={id} />;
};

export default ToolDetailPage;
