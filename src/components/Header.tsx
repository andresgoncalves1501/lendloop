"use client";

import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import Link from "next/link";
import { api } from "@convex/_generated/api";

const Header = () => {
  const me = useQuery(api.users.me);
  return (
    <header className="border-b border-slate-200 bg-white">
      <nav className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="text-lg font-bold text-emerald-700">
          LendLoop
        </Link>
        <div className="flex items-center gap-4 text-sm">
          <Show when="signed-in">
            <Link href="/dashboard" className="hover:text-emerald-700">
              Dashboard
            </Link>
            <Link href="/tools/new" className="hover:text-emerald-700">
              Lend a tool
            </Link>
            {me?.role === "admin" && (
              <Link href="/admin" className="hover:text-emerald-700">
                Admin
              </Link>
            )}
            <UserButton />
          </Show>
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="btn-primary">Sign in</button>
            </SignInButton>
          </Show>
        </div>
      </nav>
    </header>
  );
};

export default Header;
