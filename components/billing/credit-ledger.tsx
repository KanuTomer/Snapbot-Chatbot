import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CreditLedgerEntry } from "@/lib/billing/usage-breakdown";

type CreditLedgerProps = {
  entries: CreditLedgerEntry[];
};

export function CreditLedger({ entries }: CreditLedgerProps) {
  if (entries.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No credit activity this billing period.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Feature</TableHead>
            <TableHead>Chatbot</TableHead>
            <TableHead className="text-right">Credits</TableHead>
            <TableHead className="text-right">Balance</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell className="text-muted-foreground">
                {new Date(entry.createdAt).toLocaleString()}
              </TableCell>
              <TableCell>{entry.label}</TableCell>
              <TableCell className="text-muted-foreground">
                {entry.organizationName ?? "—"}
              </TableCell>
              <TableCell
                className={`text-right font-mono text-xs ${
                  entry.amount < 0 ? "text-destructive" : "text-emerald-500"
                }`}
              >
                {entry.amount > 0 ? "+" : ""}
                {entry.amount.toFixed(2)}
              </TableCell>
              <TableCell className="text-right font-mono text-xs">
                {entry.balanceAfter.toFixed(2)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

type CreditBreakdownTableProps = {
  items: {
    label: string;
    creditsUsed: number;
    count: number;
    unitCost: number;
  }[];
};

export function CreditBreakdownTable({ items }: CreditBreakdownTableProps) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No credits used this billing period.
      </p>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border p-3">
          <p className="text-sm font-medium">{item.label}</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {item.creditsUsed.toFixed(2)}
            <span className="ml-1 text-sm font-normal text-muted-foreground">
              credits
            </span>
          </p>
          {item.count > 0 && item.unitCost > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              ~{item.count.toLocaleString()} uses @ {item.unitCost} credits each
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
