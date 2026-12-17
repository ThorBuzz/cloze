import { redirect } from "next/navigation";
import { oldRouteRedirect } from "@/lib/routes";

export default async function LegacyRoute({ params }: { params: Promise<{ legacy: string[] }> }) {
  const resolved = await params;
  const target = oldRouteRedirect(`/${resolved.legacy.join("/")}`);
  redirect(target ?? "/home");
}
