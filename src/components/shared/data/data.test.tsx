import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CalendarGrid } from "./CalendarGrid";
import { DataTableView, type DataColumn } from "./DataTableView";

vi.mock("next/navigation", () => ({
  usePathname: () => "/residents",
  useSearchParams: () => new URLSearchParams("status=active&page=2&sort=name"),
}));

type Resident = { id: string; name: string; house: number };
const rows: Resident[] = [
  { id: "r1", name: "Amara Okafor", house: 214 },
  { id: "r2", name: "Tomasz Nowak", house: 37 },
];
const columns: DataColumn<Resident>[] = [
  { id: "name", header: "Name", cell: (r) => r.name, sortable: true },
  { id: "house", header: "House", cell: (r) => r.house, sortable: true, align: "end" },
];
const table = (sort: string) => (
  <DataTableView
    columns={columns}
    rows={rows}
    getRowId={(r) => r.id}
    mobileRow={(r) => r.name}
    page={2}
    pageSize={2}
    total={9}
    sort={sort}
  />
);

describe("DataTableView", () => {
  it("toggles sort direction and keeps other params", () => {
    const { unmount } = render(table("name"));
    const nameLink = screen.getByRole("link", { name: /^Name/ });
    expect(nameLink.getAttribute("href")).toBe("/residents?status=active&sort=-name");
    expect(nameLink.closest("th")?.getAttribute("aria-sort")).toBe("ascending");
    expect(screen.getByRole("link", { name: /^House/ }).getAttribute("href")).toBe("/residents?status=active&sort=house");
    unmount();
    render(table("-name"));
    const desc = screen.getByRole("link", { name: /^Name/ });
    expect(desc.getAttribute("href")).toBe("/residents?status=active&sort=name");
    expect(desc.closest("th")?.getAttribute("aria-sort")).toBe("descending");
  });

  it("renders pagination links that keep filters", () => {
    render(table("name"));
    const nav = screen.getByRole("navigation", { name: "Pages" });
    expect(within(nav).getByRole("link", { name: "Previous" }).getAttribute("href")).toBe("/residents?status=active&page=1&sort=name");
    expect(within(nav).getByRole("link", { name: "Next" }).getAttribute("href")).toBe("/residents?status=active&page=3&sort=name");
    expect(within(nav).getByRole("link", { name: "Page 2" }).getAttribute("aria-current")).toBe("page");
    expect(within(nav).getByRole("link", { name: "Page 5" })).toBeTruthy();
  });

  it("shows the empty state when there are no rows", () => {
    render(
      <DataTableView
        columns={columns}
        rows={[]}
        getRowId={(r) => r.id}
        mobileRow={() => null}
        page={1}
        pageSize={20}
        total={0}
        empty={<p>No residents yet</p>}
      />,
    );
    expect(screen.getByText("No residents yet")).toBeTruthy();
  });
});

describe("CalendarGrid agenda", () => {
  it("groups items by local day in the camp's time zone", () => {
    render(
      <CalendarGrid
        view="agenda"
        anchorDate="2026-03-03"
        timeZone="Asia/Riyadh"
        items={[
          // 22:30 UTC on 2 Mar is 01:30 on 3 Mar in Riyadh (UTC+3)
          { id: "a", title: "Night shuttle", start: "2026-03-02T22:30:00Z", end: "2026-03-02T23:00:00Z", kind: "bus", href: "/bus/a" },
          {
            id: "b",
            title: "Residents meeting",
            start: "2026-03-03T15:00:00Z",
            end: "2026-03-03T16:00:00Z",
            kind: "meeting",
            href: "/m/b",
          },
          { id: "c", title: "Pool booking", start: "2026-03-02T10:00:00Z", end: "2026-03-02T11:00:00Z", kind: "booking", href: "/b/c" },
        ]}
      />,
    );
    const headings = screen.getAllByRole("heading");
    expect(headings.map((h) => h.textContent)).toEqual(["Monday 2 March 2026", "Tuesday 3 March 2026"]);
    const tuesday = headings[1]?.closest("section") as HTMLElement;
    expect(within(tuesday).getByText("Night shuttle")).toBeTruthy();
    expect(within(tuesday).getByText("01:30 to 02:00")).toBeTruthy();
    expect(within(tuesday).getByText("Residents meeting")).toBeTruthy();
  });
});
