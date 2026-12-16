import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import * as schema from "@/lib/db/schema";
import { db, seedDatabase } from "@/lib/db";

export const signupEnabled = (process.env.ALLOW_SIGNUP ?? "true").toLowerCase() !== "false";

export function createAuth(database: typeof db = db, seed = seedDatabase) {
  return betterAuth({
    database: drizzleAdapter(database, {
    provider: "sqlite",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    emailAndPassword: {
      enabled: true,
    },
    databaseHooks: {
      user: {
        create: {
          before: async (newUser) => {
            if ((process.env.ALLOW_SIGNUP ?? "true").toLowerCase() === "false") {
              throw new APIError("FORBIDDEN", { message: "New account sign-up is currently disabled." });
            }
            return { data: newUser };
          },
          after: async (createdUser) => {
            seed(createdUser.id);
          },
        },
      },
    },
  });
}

export const auth = createAuth();