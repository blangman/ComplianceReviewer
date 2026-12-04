import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { homeFor } from "@/lib/roles";
import { currentUser } from "@/lib/session";

// Signed-in users land on the page their role works from; everyone else signs in.
export default function Home() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <ToRoleHome />
    </Suspense>
  );
}

async function ToRoleHome() {
  const me = await currentUser();
  redirect(homeFor(me.role));
  return null;
}
