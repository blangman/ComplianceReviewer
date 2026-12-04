import Link from "next/link";
import { LaunchBadge, RouteBadge, StatusBadge } from "@/components/badges";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { SubmissionRow } from "@/lib/db/submissions";
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/labels";

export function SubmissionTable({
  rows,
  now,
  empty,
}: {
  rows: SubmissionRow[];
  now: Date;
  empty: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="bg-background text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
        {empty}
      </div>
    );
  }
  return (
    <div className="bg-background rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[34%]">Ad</TableHead>
            <TableHead>Product · channel</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Route</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Review due</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((s) => (
            <TableRow key={s.id} className="relative">
              <TableCell className="whitespace-normal">
                <Link
                  href={`/submissions/${s.id}`}
                  className="font-medium after:absolute after:inset-0 hover:underline"
                >
                  {s.title}
                </Link>
                <div className="text-muted-foreground text-xs">
                  {s.submitter.name}
                  {s.batch && ` · ${s.batch.name}`}
                  {s.current_version > 1 && ` · v${s.current_version}`}
                  {s.assignee && ` · with ${s.assignee.name}`}
                </div>
              </TableCell>
              <TableCell>
                {PRODUCT_LABEL[s.product]}
                <div className="text-muted-foreground text-xs">{CHANNEL_LABEL[s.channel]}</div>
              </TableCell>
              <TableCell>
                {s.source === "affiliate" ? (s.partner?.name ?? "Affiliate") : "In-house"}
              </TableCell>
              <TableCell>
                <RouteBadge route={s.route} />
              </TableCell>
              <TableCell>
                <StatusBadge status={s.status} />
              </TableCell>
              <TableCell>
                <LaunchBadge dueAt={s.due_at} status={s.status} route={s.route} now={now} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
