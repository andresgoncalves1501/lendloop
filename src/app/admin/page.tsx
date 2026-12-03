import { auth } from "@clerk/nextjs/server";
import AdminView from "./AdminView";

// Only checks that the caller is signed in. The admin role is enforced by the
// Convex queries and mutations this page calls.
const AdminPage = async () => {
  await auth.protect();
  return <AdminView />;
};

export default AdminPage;
