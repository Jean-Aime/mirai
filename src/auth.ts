import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { decryptTwoFactorSecret, hashRecoveryCode, validateTotp } from "@/lib/buyer-security";

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/admin/login" },
  trustHost: true,
  providers: [
    Credentials({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;

        // Login rate limit per account: 5 attempts per 10 minutes.
        const limited = await rateLimit(`login:${email}`, 5, 10 * 60 * 1000);
        if (!limited.success) return null;

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user || !user.isActive) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          sessionVersion: user.sessionVersion,
          accountType: "STAFF" as const,
          twoFactorVerified: true,
        };
      },
    }),
    Credentials({
      id: "buyer-credentials",
      name: "Buyer email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        twoFactorCode: { label: "Authenticator or recovery code", type: "text" },
      },
      async authorize(credentials) {
        if (process.env.NODE_ENV !== "development") return null;
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        const twoFactorCode = String(credentials?.twoFactorCode ?? "").trim();
        if (!email || !password || twoFactorCode.length > 32) return null;

        const limited = await rateLimit(`buyer-login:${email}`, 5, 10 * 60 * 1000);
        if (!limited.success) return null;

        const buyer = await prisma.buyerAccount.findUnique({ where: { email } });
        if (!buyer || !buyer.isActive || !(await bcrypt.compare(password, buyer.passwordHash))) return null;

        if (buyer.twoFactorEnabled) {
          if (!twoFactorCode) return null;

          if (/^\d{6}$/.test(twoFactorCode) && buyer.twoFactorSecretEncrypted) {
            const secret = decryptTwoFactorSecret(buyer.twoFactorSecretEncrypted);
            const acceptedStep = validateTotp(secret, twoFactorCode, buyer.lastTwoFactorStep);
            if (acceptedStep !== null) {
              const consumed = await prisma.buyerAccount.updateMany({
                where: {
                  id: buyer.id,
                  sessionVersion: buyer.sessionVersion,
                  lastTwoFactorStep: buyer.lastTwoFactorStep,
                },
                data: { lastTwoFactorStep: acceptedStep },
              });
              if (consumed.count === 1) {
                return {
                  id: buyer.id,
                  email: buyer.email,
                  name: buyer.name,
                  role: "VIEWER" as const,
                  sessionVersion: buyer.sessionVersion,
                  accountType: "BUYER" as const,
                  twoFactorVerified: true,
                };
              }
            }
          } else {
            const codeHash = hashRecoveryCode(twoFactorCode);
            const consumed = await prisma.buyerRecoveryCode.updateMany({
              where: { buyerId: buyer.id, codeHash, usedAt: null },
              data: { usedAt: new Date() },
            });
            if (consumed.count === 1) {
              return {
                id: buyer.id,
                email: buyer.email,
                name: buyer.name,
                role: "VIEWER" as const,
                sessionVersion: buyer.sessionVersion,
                accountType: "BUYER" as const,
                twoFactorVerified: true,
              };
            }
          }
          return null;
        }

        return {
          id: buyer.id,
          email: buyer.email,
          name: buyer.name,
          role: "VIEWER" as const,
          sessionVersion: buyer.sessionVersion,
          accountType: "BUYER" as const,
          twoFactorVerified: false,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.sessionVersion = user.sessionVersion;
        token.accountType = user.accountType;
        token.twoFactorVerified = user.twoFactorVerified;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.role = token.role ?? "VIEWER";
        session.user.sessionVersion = token.sessionVersion ?? 0;
        session.user.accountType = token.accountType ?? "STAFF";
        session.user.twoFactorVerified = token.twoFactorVerified ?? false;
      }
      return session;
    },
  },
});
