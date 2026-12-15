// Builds a CSV in the browser and downloads it (frontend only; the real API can offer a server export later).
// Shared by the attendance, payroll and spending exports.

export function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Minor units as a plain decimal for spreadsheets (no currency symbol). */
export const csvMoney = (m: { amountMinor: number }) => (m.amountMinor / 100).toFixed(2);
