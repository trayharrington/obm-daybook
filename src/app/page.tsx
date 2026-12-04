import { connection } from "next/server";
import { getAccounts } from "@/lib/accounts";
import {
  openTouchpoints,
  healthFor,
  healthLabel,
  Health,
  todayInChicago,
} from "@/lib/schedule";

export default async function DueToday() {
  await connection(); // render per request, so "today" is really today

  const today = todayInChicago(new Date());

  type Row = {
    accountName: string;
    touchpoint: string;
    daysOverdue: number;
    health: Health;
  };
  const rows: Row[] = [];
  for (const account of getAccounts()) {
    const open = openTouchpoints(account, today);
    if (open.length === 0) continue;
    const health = healthFor(Math.max(...open.map((t) => t.daysOverdue)));
    for (const t of open) {
      rows.push({
        accountName: account.accountName,
        touchpoint: t.name,
        daysOverdue: t.daysOverdue,
        health,
      });
    }
    rows.sort(
      (a, b) =>
        b.daysOverdue - a.daysOverdue ||
        a.accountName.localeCompare(b.accountName),
    );
  }
  const healthStyles: Record<Health, string> = {
    red: "bg-red-100 text-red-800",
    yellow: "bg-amber-100 text-amber-800",
    green: "bg-green-100 text-green-800",
  };

  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">Due today</h1>
      <p className="text-sm text-zinc-500">{today}</p>
      <p className="mt-2 text-zinc-600">
        OBM Daybook helps onboarding managers see which customer touchpoints are
        due today and which are overdue. This is a demo with sample accounts.
        This page is view-only for now; it&apos;s being built step by step.
      </p>
      {rows.length === 0 && <p className="mt-6">Nothing due today.</p>}
      <table className="mt-6 w-full text-left">
        <thead>
          <tr>
            <th>Account</th>
            <th>Touchpoint</th>
            <th className="py-2 px-6 font-medium text-center">Days overdue</th>
            <th>Health</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.accountName + row.touchpoint}
              className="border-b border-zinc-200"
            >
              <td className="py-3 pr-4 font-medium">{row.accountName}</td>
              <td className="py-3 pr-4">{row.touchpoint}</td>
              <td className="py-3 px-6 text-center tabular-nums">
                {row.daysOverdue}
              </td>
              <td className="py-3">
                <span
                  className={`rounded-full px-2.5 py-1 text-sm ${healthStyles[row.health]}`}
                >
                  {healthLabel(row.health, row.daysOverdue)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
