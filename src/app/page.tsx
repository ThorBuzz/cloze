import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/session";
import ClozeForge from "@/components/cloze-forge";

export default async function Home() {
  const session = await getServerSession();
  if (!session) redirect("/sign-in");
  return <ClozeForge />;
}
