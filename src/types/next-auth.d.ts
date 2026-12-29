import type { Role } from "@/lib/types";
import type { DefaultSession } from "next-auth";

export type AccountType = "STAFF" | "BUYER";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
      sessionVersion: number;
      accountType: AccountType;
      buyerEmailVerified: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    role?: Role;
    sessionVersion?: number;
    accountType?: AccountType;
    buyerEmailVerified?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: Role;
    sessionVersion?: number;
    accountType?: AccountType;
    buyerEmailVerified?: boolean;
  }
}
