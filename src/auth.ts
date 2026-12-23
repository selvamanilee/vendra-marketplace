import "server-only";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { env } from "@/config/env";
import { AppError } from "@/lib/errors";
import { consume } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request-context";
import { credentialsSchema } from "@/modules/identity/schemas";
import { signInWithOAuth, verifyCredentials } from "@/modules/identity/service";

class SignInProblem extends CredentialsSignin {
  constructor(code: "invalid" | "suspended" | "limited") {
    super();
    this.code = code;
  }
}

export const googleEnabled = () => Boolean(env().AUTH_GOOGLE_ID && env().AUTH_GOOGLE_SECRET);

export const { handlers, auth } = NextAuth(() => ({
  secret: env().AUTH_SECRET,
  trustHost: true,
  session: { strategy: "jwt", maxAge: 14 * 86_400, updateAge: 86_400 },
  pages: { signIn: "/login", error: "/login" },
  logger: { error: (e) => { if (!(e instanceof CredentialsSignin)) console.error(JSON.stringify({ level: "error", message: "auth error", name: e.name })); } },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) throw new SignInProblem("invalid");
        const { email, password } = parsed.data;
        try {
          // Per address and network, then per address alone to blunt distributed guessing.
          await consume({ name: "login", limit: 8, windowSec: 900 }, `${email}|${clientIp(request.headers)}`);
          await consume({ name: "login-ip", limit: 40, windowSec: 900 }, clientIp(request.headers));
          await consume({ name: "login-email", limit: 50, windowSec: 3600 }, email);
        } catch (e) {
          if (e instanceof AppError) throw new SignInProblem("limited");
          throw e;
        }
        const user = await verifyCredentials(email, password);
        if (user === "suspended") throw new SignInProblem("suspended");
        if (!user) throw new SignInProblem("invalid");
        return { id: user.id, sv: user.sessionVersion };
      },
    }),
    ...(googleEnabled() ? [Google({ clientId: env().AUTH_GOOGLE_ID, clientSecret: env().AUTH_GOOGLE_SECRET })] : []),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.type === "credentials") return true;
      if (!account || !profile?.email || !profile.email_verified) return false;
      const local = await signInWithOAuth(account.provider, {
        id: account.providerAccountId, email: profile.email, name: profile.name ?? profile.email.split("@")[0]!, image: null,
      });
      if (!local) return false;
      user.id = local.id;
      (user as { sv?: number }).sv = local.sessionVersion;
      return true;
    },
    jwt({ token, user }) {
      // Only an opaque id and version go in the cookie; roles are always read from the database.
      return user ? { sub: user.id, sv: (user as { sv?: number }).sv ?? 0 } : token;
    },
    session({ session, token }) {
      return { ...session, user: { id: token.sub!, sv: Number(token.sv ?? 0) } as never };
    },
  },
}));
