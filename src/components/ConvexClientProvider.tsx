"use client";

import { type ReactNode, useEffect } from "react";
import { useAuth } from "@clerk/nextjs";
import { ConvexReactClient, useConvexAuth, useMutation } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { api } from "@convex/_generated/api";

interface ConvexClientProviderProps {
  children: ReactNode;
}

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!convexUrl) {
  throw new Error("NEXT_PUBLIC_CONVEX_URL is not set. See .env.example.");
}
const convex = new ConvexReactClient(convexUrl);

const UserSync = () => {
  const { isAuthenticated } = useConvexAuth();
  const upsert = useMutation(api.users.upsertFromClerk);
  useEffect(() => {
    if (isAuthenticated) {
      upsert().catch((error: unknown) =>
        console.error("User sync failed", error),
      );
    }
  }, [isAuthenticated, upsert]);
  return null;
};

const ConvexClientProvider = ({ children }: ConvexClientProviderProps) => {
  return (
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      <UserSync />
      {children}
    </ConvexProviderWithClerk>
  );
};

export default ConvexClientProvider;
