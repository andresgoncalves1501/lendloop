import { auth } from "@clerk/nextjs/server";
import DashboardView from "./DashboardView";

const DashboardPage = async () => {
  await auth.protect();
  return <DashboardView />;
};

export default DashboardPage;
