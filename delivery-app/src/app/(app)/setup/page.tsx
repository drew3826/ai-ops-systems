import { Card } from "@/components/ui";
import { schemaCheck } from "@/lib/data";
import { NEW_PACKAGE_TYPES } from "@/lib/airtable/schema";
import { cutoff } from "@/lib/server";

// Setup check: what the live base still needs from §4b.
export default async function SetupPage() {
  const s = await schemaCheck();
  const missingPkg = NEW_PACKAGE_TYPES.filter((p) => !s.packageTypeOptions.includes(p));
  const ok = !s.missingExisting.length && !s.missingNew.length && !missingPkg.length;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Airtable setup check</h1>
      <p className="text-sm text-muted">Forcing-rule cutoff: batches created before {cutoff()} are treated as legacy.</p>
      {ok && <Card>Everything in §4 is present.</Card>}
      {s.missingExisting.length > 0 && (
        <Card>
          <h2 className="font-semibold text-bad">Existing fields not found ({s.missingExisting.length})</h2>
          <ul className="mt-2 list-disc pl-5 text-sm">{s.missingExisting.map((m) => <li key={m}>{m}</li>)}</ul>
        </Card>
      )}
      {s.missingNew.length > 0 && (
        <Card>
          <h2 className="font-semibold">§4b fields still to add ({s.missingNew.length})</h2>
          <ul className="mt-2 grid list-disc gap-x-6 pl-5 text-sm sm:grid-cols-2">{s.missingNew.map((m) => <li key={m}>{m}</li>)}</ul>
        </Card>
      )}
      {missingPkg.length > 0 && (
        <Card>
          <h2 className="font-semibold">Package Type options still to add</h2>
          <p className="mt-1 text-sm">{missingPkg.join(", ")}</p>
        </Card>
      )}
    </div>
  );
}
