import "server-only";
import { clearCache } from "./airtable/client";
import { loadSnapshot } from "./data";
import { makeCtx } from "./rules/batch";

export const cutoff = () => process.env.FORCING_CUTOFF || "2026-10-01";

export async function getCtx() {
  return makeCtx(await loadSnapshot(), cutoff());
}

/** Fresh read (no cache) for checking a write against the latest Airtable state. */
export async function getFreshCtx() {
  clearCache();
  return getCtx();
}
