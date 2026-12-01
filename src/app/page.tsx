import { connection } from "next/server";
import { getAccounts } from "@/lib/accounts";
import { openTouchpoints, healthFor, Health, todayInChicago } from "@/lib/schedule";

export default async function DueToday() {
  await connection(); // render per request, so "today" is really today

  const today = todayInChicago(new Date());

  type Row = { accountName: string; touchpoint: string; daysOverdue: number; health: Health };
  const rows: Row[] = [];
  for (const account of getAccounts()) {
    const open = openTouchpoints(account, today);
    if (open.length === 0) continue;
    const health = healthFor(Math.max(...open.map(t => t.daysOverdue)));
    for (const t of open) {
      rows.push({
        accountName: account.accountName,
        touchpoint: t.name,
        daysOverdue: t.daysOverdue,
        health
      });
    }
  }
  
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">Due today</h1>
      <p className="text-sm text-zinc-500">{today}</p>
      {rows.length === 0 && <p className="mt-6">Nothing due today.</p>}
      <table className="mt-6 w-full text-left">
        <thead>
        <tr>
          <th>Account</th><th>Touchpoint</th><th>Days overdue</th><th>Health</th>
        </tr>
        </thead>
        <tbody>
        {rows.map((row) => (
          <tr key={row.accountName + row.touchpoint}>
            <td>{row.accountName}</td>
            <td>{row.touchpoint}</td>
            <td>{row.daysOverdue}</td>
            <td>{row.health}</td>
          </tr>
        ))}
        </tbody>
      </table>
    </main>
  );
}
