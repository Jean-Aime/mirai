import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authenticateUnified } from "@/lib/services/unified-auth";

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/account/login" },
  trustHost: true,
  providers: [
    Credentials({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        return authenticateUnified({
          email: credentials?.email,
          password: credentials?.password,
        });
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.sessionVersion = user.sessionVersion;
        token.accountType = user.accountType;
        token.buyerEmailVerified = user.buyerEmailVerified ?? user.accountType !== "BUYER";
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.role = token.role ?? "VIEWER";
        session.user.sessionVersion = token.sessionVersion ?? 0;
        session.user.accountType = token.accountType ?? "STAFF";
        session.user.buyerEmailVerified =
          token.buyerEmailVerified ?? (token.accountType ?? "STAFF") !== "BUYER";
      }
      return session;
    },
  },
});
