import ClozeForge from "@/components/cloze-forge";
import { AuthGate } from "@/components/auth-gate";

export default function Home() {
  return <AuthGate><ClozeForge /></AuthGate>;
}
