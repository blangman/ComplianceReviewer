import { Suspense } from "react";
import { formatDate } from "@/components/badges";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { isDemoAccount, listUsers } from "@/lib/db/auth";
import { ROLE_LABEL } from "@/lib/roles";
import { currentUser } from "@/lib/session";
import { RoleForm } from "./role-form";

export const metadata = { title: "People · ClearPath Review" };

export default function PeoplePage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">People</h1>
        <p className="text-muted-foreground text-sm">
          New accounts start as marketers. Give reviewer or senior reviewer access here; every
          change is recorded in the activity log.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <People />
      </Suspense>
    </div>
  );
}

async function People() {
  const me = await currentUser();
  if (me.role !== "admin") {
    return (
      <div className="bg-background rounded-xl border p-6 text-sm">
        Only admins manage people. You&apos;re signed in as <strong>{me.name}</strong> (
        {ROLE_LABEL[me.role]}).
      </div>
    );
  }
  const users = await listUsers();
  return (
    <div className="bg-background rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Joined</TableHead>
            <TableHead className="w-[300px]">Role</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((u) => {
            const locked = u.id === me.id ? "You" : isDemoAccount(u.id) ? "Demo account" : null;
            return (
              <TableRow key={u.id}>
                <TableCell className="font-medium">{u.name}</TableCell>
                <TableCell className="text-muted-foreground">{u.email}</TableCell>
                <TableCell className="text-muted-foreground">{formatDate(u.created_at)}</TableCell>
                <TableCell>
                  {locked ? (
                    <span>
                      {ROLE_LABEL[u.role]}{" "}
                      <span className="text-muted-foreground text-xs">· {locked}</span>
                    </span>
                  ) : (
                    <RoleForm userId={u.id} role={u.role} />
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
