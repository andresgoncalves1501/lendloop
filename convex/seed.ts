import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { type MutationCtx, internalMutation } from "./_generated/server";
import type { ToolCategory, ToolCondition } from "./helpers/toolFields";

/**
 * Local demo data. Internal functions, so only someone with deployment access
 * can run them:
 *
 *   npx convex run seed:run                                  # demo neighbours, tools, loans
 *   npx convex run seed:run '{"asEmail":"you@example.com"}'  # also give your account tools and loans
 *   npx convex run seed:reset '{"asEmail":"you@example.com"}'
 *
 * Rows are written directly, so no notification emails are sent. Seed users
 * have Clerk ids starting with "seed_" and fictional @example.com addresses.
 */

const DAY = 24 * 60 * 60 * 1000;
const SEED_PREFIX = "seed_";

const USERS = [
  {
    clerkId: "seed_maria",
    name: "Maria Santos",
    email: "maria@example.com",
    isTrustedLender: true,
  },
  {
    clerkId: "seed_jonas",
    name: "Jonas Weber",
    email: "jonas@example.com",
    isTrustedLender: false,
  },
  {
    clerkId: "seed_aiko",
    name: "Aiko Tanaka",
    email: "aiko@example.com",
    isTrustedLender: true,
  },
  {
    clerkId: "seed_kwame",
    name: "Kwame Mensah",
    email: "kwame@example.com",
    isTrustedLender: false,
  },
] as const;

type SeedTool = {
  key: string;
  owner: string; // clerkId, or "you" for the asEmail account
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
};

const TOOLS: SeedTool[] = [
  {
    key: "drill",
    owner: "seed_maria",
    name: "Hammer drill",
    category: "power_tools",
    condition: "like_new",
    description: "18V with two batteries and a case of masonry bits.",
  },
  {
    key: "saw",
    owner: "seed_maria",
    name: "Circular saw",
    category: "power_tools",
    condition: "good",
    description: "185 mm blade. Bring your own safety glasses.",
  },
  {
    key: "washer",
    owner: "seed_maria",
    name: "Pressure washer",
    category: "cleaning",
    condition: "good",
    description: "Great for patios and bikes. Hose included.",
  },
  {
    key: "mower",
    owner: "seed_jonas",
    name: "Lawn mower",
    category: "garden",
    condition: "good",
    description: "Petrol, self-propelled. Please return with a full tank.",
  },
  {
    key: "trimmer",
    owner: "seed_jonas",
    name: "Hedge trimmer",
    category: "garden",
    condition: "fair",
    description: "Corded, 10 m extension lead included.",
  },
  {
    key: "carpet",
    owner: "seed_jonas",
    name: "Carpet cleaner",
    category: "cleaning",
    condition: "worn",
    description: "Works well, looks tired. Shampoo not included.",
  },
  {
    key: "mixer",
    owner: "seed_aiko",
    name: "Stand mixer",
    category: "kitchen",
    condition: "like_new",
    description: "With dough hook, whisk and paddle.",
  },
  {
    key: "pasta",
    owner: "seed_aiko",
    name: "Pasta maker",
    category: "kitchen",
    condition: "new",
    description: "Manual roller with spaghetti and fettuccine cutters.",
  },
  {
    key: "sockets",
    owner: "seed_aiko",
    name: "Socket set",
    category: "hand_tools",
    condition: "good",
    description: "94 pieces, metric and imperial.",
  },
  {
    key: "tent",
    owner: "seed_kwame",
    name: "4-person tent",
    category: "camping",
    condition: "good",
    description: "Sets up in 10 minutes. Footprint included.",
  },
  {
    key: "stove",
    owner: "seed_kwame",
    name: "Camping stove",
    category: "camping",
    condition: "fair",
    description: "Two burners. Gas canister not included.",
  },
  {
    key: "ladder",
    owner: "seed_kwame",
    name: "Extension ladder",
    category: "other",
    condition: "good",
    description: "Extends to 6 m. Needs a car with roof bars.",
  },
];

const YOUR_TOOLS: SeedTool[] = [
  {
    key: "tile",
    owner: "you",
    name: "Tile cutter",
    category: "hand_tools",
    condition: "good",
    description: "Manual, cuts tiles up to 60 cm.",
  },
  {
    key: "chairs",
    owner: "you",
    name: "Folding camping chairs (x4)",
    category: "camping",
    condition: "like_new",
    description: "Light, with cup holders.",
  },
];

type SeedLoan = {
  tool: string; // SeedTool key
  requester: string; // clerkId, or "you"
  status: Doc<"borrow_requests">["status"];
  /** Days relative to now. */
  start: number;
  due: number;
  activity?: {
    ownerNotified?: number;
    requesterNotified?: number;
    reminded?: number;
    returned?: number;
  };
};

const LOANS: SeedLoan[] = [
  {
    tool: "drill",
    requester: "seed_jonas",
    status: "approved",
    start: -2,
    due: 5,
    activity: { ownerNotified: -3, requesterNotified: -2.9 },
  },
  // Overdue loan, reminded yesterday: the daily n8n job will remind again.
  {
    tool: "mower",
    requester: "seed_aiko",
    status: "approved",
    start: -10,
    due: -3,
    activity: { ownerNotified: -11, requesterNotified: -10.5, reminded: -1 },
  },
  {
    tool: "mixer",
    requester: "seed_kwame",
    status: "pending",
    start: 2,
    due: 6,
    activity: { ownerNotified: -0.05 },
  },
  {
    tool: "tent",
    requester: "seed_maria",
    status: "returned",
    start: -20,
    due: -13,
    activity: { ownerNotified: -21, requesterNotified: -12, returned: -12 },
  },
  {
    tool: "pasta",
    requester: "seed_jonas",
    status: "declined",
    start: -4,
    due: 3,
    activity: { ownerNotified: -6, requesterNotified: -5 },
  },
];

const YOUR_LOANS: SeedLoan[] = [
  // Someone wants to borrow your tool: approve or decline it from your dashboard.
  {
    tool: "tile",
    requester: "seed_maria",
    status: "pending",
    start: 1,
    due: 4,
    activity: { ownerNotified: -0.1 },
  },
  {
    tool: "stove",
    requester: "you",
    status: "approved",
    start: -1,
    due: 6,
    activity: { ownerNotified: -2, requesterNotified: -1.5 },
  },
];

async function findUser(ctx: MutationCtx, clerkId: string) {
  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
    .unique();
}

async function userByEmail(ctx: MutationCtx, email: string) {
  const user = await ctx.db
    .query("users")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();
  if (!user) {
    throw new ConvexError(
      `No user with email ${email}. Sign in to the app once first.`,
    );
  }
  return user;
}

async function insertTools(
  ctx: MutationCtx,
  tools: SeedTool[],
  youId: string | null,
  now: number,
  ids: Map<string, Id<"tools">>,
) {
  for (const [i, t] of tools.entries()) {
    const ownerId = t.owner === "you" ? youId : t.owner;
    if (!ownerId) continue;
    ids.set(
      t.key,
      await ctx.db.insert("tools", {
        name: t.name,
        description: t.description,
        category: t.category,
        condition: t.condition,
        ownerId,
        status: "available",
        // Spread creation times so "newest first" has a stable order.
        createdAt: now - (30 - i) * DAY,
      }),
    );
  }
}

async function insertLoans(
  ctx: MutationCtx,
  loans: SeedLoan[],
  youId: string | null,
  now: number,
  ids: Map<string, Id<"tools">>,
) {
  const at = (days: number | undefined) =>
    days === undefined ? undefined : now + days * DAY;
  for (const loan of loans) {
    const toolId = ids.get(loan.tool);
    const tool = toolId ? await ctx.db.get(toolId) : null;
    const requesterId = loan.requester === "you" ? youId : loan.requester;
    if (!tool || !requesterId) continue;
    const a = loan.activity ?? {};
    await ctx.db.insert("borrow_requests", {
      toolId: tool._id,
      requesterId,
      ownerId: tool.ownerId,
      status: loan.status,
      startDate: now + loan.start * DAY,
      dueDate: now + loan.due * DAY,
      createdAt: now + Math.min(loan.start, a.ownerNotified ?? 0) * DAY,
      decidedAt:
        loan.status === "pending" ? undefined : at(a.requesterNotified),
      returnedAt: at(a.returned),
      ownerNotifiedAt: at(a.ownerNotified),
      requesterNotifiedAt: at(a.requesterNotified),
      lastReminderAt: at(a.reminded),
      processedWebhookIds: [],
    });
    if (loan.status === "approved")
      await ctx.db.patch(tool._id, { status: "borrowed" });
  }
}

export const run = internalMutation({
  args: { asEmail: v.optional(v.string()) },
  handler: async (ctx, { asEmail }) => {
    const now = Date.now();
    const result = { demo: "skipped (already seeded)", you: "not requested" };
    const ids = new Map<string, Id<"tools">>();

    if (!(await findUser(ctx, USERS[0].clerkId))) {
      for (const u of USERS)
        await ctx.db.insert("users", { ...u, role: "user" });
      await insertTools(ctx, TOOLS, null, now, ids);
      await insertLoans(ctx, LOANS, null, now, ids);
      result.demo = `created ${USERS.length} users, ${TOOLS.length} tools, ${LOANS.length} loans`;
    }

    if (asEmail) {
      const you = await userByEmail(ctx, asEmail);
      const yours = await ctx.db
        .query("tools")
        .withIndex("by_owner", (q) => q.eq("ownerId", you.clerkId))
        .collect();
      if (yours.some((t) => t.name === YOUR_TOOLS[0].name)) {
        result.you = "skipped (already seeded)";
      } else {
        // Your loans also involve demo tools (e.g. Kwame's camping stove).
        for (const t of TOOLS) {
          if (ids.has(t.key)) continue;
          const existing = await ctx.db
            .query("tools")
            .withIndex("by_owner", (q) => q.eq("ownerId", t.owner))
            .collect();
          const match = existing.find((e) => e.name === t.name);
          if (match) ids.set(t.key, match._id);
        }
        const stove = ids.get("stove");
        const stoveDoc = stove ? await ctx.db.get(stove) : null;
        await insertTools(ctx, YOUR_TOOLS, you.clerkId, now, ids);
        // Skip borrowing the stove if it is already out on loan.
        const loans =
          stoveDoc?.status === "available"
            ? YOUR_LOANS
            : YOUR_LOANS.filter((l) => l.tool !== "stove");
        await insertLoans(ctx, loans, you.clerkId, now, ids);
        result.you = `created ${YOUR_TOOLS.length} tools and ${loans.length} loans for ${you.name}`;
      }
    }
    return result;
  },
});

/** Removes everything `run` created. Your own (non-seed) data is untouched. */
export const reset = internalMutation({
  args: { asEmail: v.optional(v.string()) },
  handler: async (ctx, { asEmail }) => {
    const seedUsers = (await ctx.db.query("users").collect()).filter((u) =>
      u.clerkId.startsWith(SEED_PREFIX),
    );
    const seedIds = new Set(seedUsers.map((u) => u.clerkId));

    const toolsToDelete = new Set<Id<"tools">>();
    for (const tool of await ctx.db.query("tools").collect()) {
      if (seedIds.has(tool.ownerId)) toolsToDelete.add(tool._id);
    }
    if (asEmail) {
      const you = await userByEmail(ctx, asEmail);
      const yourSeedNames = new Set(YOUR_TOOLS.map((t) => t.name));
      const yours = await ctx.db
        .query("tools")
        .withIndex("by_owner", (q) => q.eq("ownerId", you.clerkId))
        .collect();
      for (const t of yours)
        if (yourSeedNames.has(t.name)) toolsToDelete.add(t._id);
    }

    let requests = 0;
    for (const r of await ctx.db.query("borrow_requests").collect()) {
      if (toolsToDelete.has(r.toolId) || seedIds.has(r.requesterId)) {
        // A seed user's loan of someone else's tool: make that tool available again.
        if (r.status === "approved" && !toolsToDelete.has(r.toolId)) {
          const tool = await ctx.db.get(r.toolId);
          if (tool) await ctx.db.patch(tool._id, { status: "available" });
        }
        await ctx.db.delete(r._id);
        requests++;
      }
    }
    for (const id of toolsToDelete) await ctx.db.delete(id);
    for (const u of seedUsers) await ctx.db.delete(u._id);
    return { users: seedUsers.length, tools: toolsToDelete.size, requests };
  },
});
