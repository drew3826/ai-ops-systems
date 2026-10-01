import { redirect } from "next/navigation";

// Dashboard arrives in build step 4.
export default function Home() {
  redirect("/clients");
}
