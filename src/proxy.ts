import { clerkMiddleware } from "@clerk/nextjs/server";

// Clerk needs its middleware (the Next.js 16 "proxy") to run on every request,
// but it does no auth gating here. Each protected page calls auth.protect()
// itself, and Convex checks the caller on every query and mutation.
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and static files.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
