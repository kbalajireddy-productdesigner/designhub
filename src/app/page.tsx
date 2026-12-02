import { redirect } from "next/navigation";
import { listMyWorkspaces } from "@/lib/workspace";

/** Send people to their first workspace, or to set one up. */
export default async function Root() {
  const workspaces = await listMyWorkspaces();
  if (workspaces.length === 0) redirect("/onboarding");
  redirect(`/${workspaces[0].org.slug}`);
}
