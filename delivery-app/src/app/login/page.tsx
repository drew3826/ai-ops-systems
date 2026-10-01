import { redirect } from "next/navigation";
import { currentUser, signIn } from "@/auth";

export default async function Login({ searchParams }: PageProps<"/login">) {
  if (await currentUser()) redirect("/clients");
  const { error } = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-card p-8 text-center">
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-brick font-bold text-cream">MG</div>
        <h1 className="text-xl font-bold">Meridian Delivery</h1>
        <p className="mt-1 text-sm text-muted">Team sign-in</p>
        {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-bad">That Google account isn&apos;t on the team list.</p>}
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/clients" });
          }}
        >
          <button className="mt-6 w-full rounded-xl bg-brick px-4 py-3 font-semibold text-cream hover:bg-brick-dk">Sign in with Google</button>
        </form>
      </div>
    </main>
  );
}
