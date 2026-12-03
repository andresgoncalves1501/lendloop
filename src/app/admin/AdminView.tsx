"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import StatusBadge from "@/components/StatusBadge";
import TrustedBadge from "@/components/TrustedBadge";
import { errorMessage } from "@/helpers/errors";
import { api } from "@convex/_generated/api";
import { TOOL_CATEGORIES } from "@convex/helpers/toolFields";
import LoansTable from "./LoansTable";

const AdminView = () => {
  const router = useRouter();
  const me = useQuery(api.users.me);
  const isAdmin = me?.role === "admin";
  // Only subscribe once we know the caller is an admin. The queries enforce
  // this server-side anyway; this just avoids rendering an error for others.
  const tools = useQuery(api.tools.listAll, isAdmin ? {} : "skip");
  const users = useQuery(api.users.listAll, isAdmin ? {} : "skip");
  const removeTool = useMutation(api.tools.remove);
  const setRole = useMutation(api.users.setRole);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // `me` is undefined while loading and null before the user record syncs.
    if (me && me.role !== "admin") router.replace("/dashboard");
  }, [me, router]);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (!isAdmin) return <p className="text-slate-500">Checking access…</p>;

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Admin</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Users</h2>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="p-3 font-medium">Name</th>
                <th className="p-3 font-medium">Email</th>
                <th className="p-3 font-medium">Role</th>
                <th className="p-3 font-medium">Trusted lender</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {users?.map((user) => (
                <tr key={user._id}>
                  <td className="p-3">
                    <span className="mr-2">{user.name}</span>
                    {user.isTrustedLender && <TrustedBadge />}
                  </td>
                  <td className="p-3 text-slate-500">{user.email}</td>
                  <td className="p-3">
                    <select
                      className="input w-auto py-1"
                      value={user.role}
                      disabled={user.clerkId === me.clerkId}
                      onChange={(e) =>
                        run(() =>
                          setRole({
                            targetClerkId: user.clerkId,
                            role: e.target.value === "admin" ? "admin" : "user",
                          }),
                        )
                      }
                    >
                      <option value="user">user</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="p-3">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-emerald-600"
                      checked={user.isTrustedLender}
                      onChange={(e) =>
                        run(() =>
                          setTrusted({
                            targetClerkId: user.clerkId,
                            value: e.target.checked,
                          }),
                        )
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">All loans</h2>
        <LoansTable />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">All tools</h2>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="p-3 font-medium">Tool</th>
                <th className="p-3 font-medium">Category</th>
                <th className="p-3 font-medium">Owner</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {tools?.length === 0 && (
                <tr>
                  <td className="p-3 text-slate-500" colSpan={5}>
                    No tools listed yet.
                  </td>
                </tr>
              )}
              {tools?.map((tool) => (
                <tr key={tool._id}>
                  <td className="p-3 font-medium">{tool.name}</td>
                  <td className="p-3">{TOOL_CATEGORIES[tool.category]}</td>
                  <td className="p-3">{tool.owner.name}</td>
                  <td className="p-3">
                    <StatusBadge status={tool.status} />
                  </td>
                  <td className="p-3 text-right">
                    <button
                      className="btn-danger"
                      onClick={() => {
                        if (window.confirm(`Delete "${tool.name}"?`)) {
                          void run(() => removeTool({ id: tool._id }));
                        }
                      }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default AdminView;
