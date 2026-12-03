"use client";

import { useQuery } from "convex/react";
import BorrowRequestList from "@/components/BorrowRequestList";
import MyToolsList from "@/components/MyToolsList";
import { api } from "@convex/_generated/api";

const DashboardView = () => {
  const myTools = useQuery(api.tools.listMine);
  const incoming = useQuery(api.borrowRequests.listForOwner);
  const outgoing = useQuery(api.borrowRequests.listForRequester);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          Requests &amp; loans on my tools
        </h2>
        <BorrowRequestList
          requests={incoming}
          variant="owner"
          emptyText="No pending requests or active loans."
        />
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">My borrow requests</h2>
        <BorrowRequestList
          requests={outgoing}
          variant="requester"
          emptyText="You haven't requested anything yet."
        />
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">My tools</h2>
        <MyToolsList tools={myTools} />
      </section>
    </div>
  );
};

export default DashboardView;
