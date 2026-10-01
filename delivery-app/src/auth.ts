import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { redirect } from "next/navigation";
import { memberByEmail, type Member } from "@/lib/team";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt" },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    // Allowlist: only the five team emails get in.
    signIn: ({ profile }) => !!profile?.email_verified && !!memberByEmail(profile.email),
  },
});

/** Local-only shortcut so the app can be run without Google set up. Ignored in production. */
function devUser(): Member | null {
  if (process.env.NODE_ENV === "production") return null;
  return memberByEmail(process.env.DEV_AUTH_EMAIL);
}

export async function currentUser(): Promise<Member | null> {
  const dev = devUser();
  if (dev) return dev;
  const session = await auth();
  return memberByEmail(session?.user?.email);
}

export async function requireUser(): Promise<Member> {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}
