// The five users (§2). TEAM env: "Alex:alex@example.test,Jordan:jordan@example.test,..."
export type Member = { name: string; email: string };

export function team(): Member[] {
  return (process.env.TEAM ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const [name, email] = s.split(":").map((x) => x.trim());
      return { name, email: email.toLowerCase() };
    });
}

export function memberByEmail(email: string | null | undefined): Member | null {
  if (!email) return null;
  return team().find((m) => m.email === email.toLowerCase()) ?? null;
}
