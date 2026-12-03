import { SignInButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { preloadQuery } from "convex/nextjs";
import Link from "next/link";
import Catalogue from "@/components/Catalogue";
import ToolGrid from "@/components/ToolGrid";
import { api } from "@convex/_generated/api";

export const dynamic = "force-dynamic";

const HomePage = async () => {
  const { userId } = await auth();
  // Signed-out visitors only ever receive the minimal public listing.
  const preloaded = userId
    ? null
    : await preloadQuery(api.tools.listPublic, {});

  return (
    <div className="space-y-8">
      <section className="card flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">LendLoop</h1>
          <p className="mt-1 text-slate-600">
            Borrow what you need. Lend what you don&apos;t.
          </p>
        </div>
        {userId ? (
          <Link
            href="/tools/new"
            className="btn-primary whitespace-nowrap px-4 py-2"
          >
            Lend a tool
          </Link>
        ) : (
          <SignInButton mode="modal">
            <button className="btn-primary whitespace-nowrap px-4 py-2">
              Sign in to lend or borrow
            </button>
          </SignInButton>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          {userId ? "All tools" : "Available tools"}
        </h2>
        {preloaded ? <ToolGrid preloaded={preloaded} /> : <Catalogue />}
      </section>
    </div>
  );
};

export default HomePage;
