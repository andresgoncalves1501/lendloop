import { auth } from "@clerk/nextjs/server";
import NewToolView from "./NewToolView";

const NewToolPage = async () => {
  await auth.protect();
  return <NewToolView />;
};

export default NewToolPage;
