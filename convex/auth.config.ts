import type { AuthConfig } from "convex/server";

// Clerk issues a JWT from the "convex" JWT template; Convex validates it
// against this issuer. Set CLERK_JWT_ISSUER_DOMAIN with `npx convex env set`.
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
