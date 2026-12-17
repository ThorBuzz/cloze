"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const session = authClient.useSession();

  useEffect(() => {
    if (!session.isPending && !session.data) router.replace("/sign-in");
  }, [router, session.isPending, session.data]);

  if (session.isPending) return null;
  if (!session.data) return null;
  return children;
}
