import "server-only";
import { currentUser } from "@/auth";
import { AirtableError } from "./airtable/client";

export const fail = (status: number, error: string, blockers: string[] = []) => Response.json({ ok: false, error, blockers }, { status });

/** Wraps a write route: requires a team member, turns Airtable errors into readable JSON. */
export function writeRoute<C>(handler: (req: Request, ctx: C, actor: string) => Promise<Response>) {
  return async (req: Request, ctx: C) => {
    const user = await currentUser();
    if (!user) return fail(401, "Not signed in");
    try {
      return await handler(req, ctx, user.name);
    } catch (e) {
      if (e instanceof AirtableError) return fail(502, `Airtable rejected the write: ${e.body.slice(0, 200)}`);
      throw e;
    }
  };
}
