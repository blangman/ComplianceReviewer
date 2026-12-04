import Link from "next/link";
import { signOut } from "@/app/actions";
import { canReview, canSubmit, ROLE_LABEL } from "@/lib/roles";
import { optionalUser } from "@/lib/session";

/** Header nav for the signed-in user: only the pages their role uses, their name, sign out. */
export async function UserNav() {
  const me = await optionalUser();
  if (!me) return null;
  const links = [
    canReview(me.role) && { href: "/queue", label: "Review queue" },
    canSubmit(me.role) && { href: "/submissions", label: "My submissions" },
    canSubmit(me.role) && { href: "/submit", label: "Submit an ad" },
    (me.role === "senior_reviewer" || me.role === "admin") && { href: "/qa", label: "QA sample" },
    me.role === "admin" && { href: "/queue?status=all", label: "All ads" },
    me.role === "admin" && { href: "/admin/people", label: "People" },
    { href: "/rules", label: "Rules" },
    { href: "/metrics", label: "Metrics" },
  ].filter((l): l is { href: string; label: string } => Boolean(l));

  return (
    <div className="flex flex-1 items-center gap-6">
      <nav className="flex items-center gap-1 text-sm">
        {links.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-md px-2.5 py-1.5"
          >
            {n.label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-3 text-sm">
        <div className="hidden flex-col items-end leading-tight sm:flex">
          <span className="font-medium">{me.name}</span>
          <span className="text-muted-foreground text-xs">{ROLE_LABEL[me.role]}</span>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="border-input hover:bg-muted h-8 rounded-lg border px-3 text-sm"
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
