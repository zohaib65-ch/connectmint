import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EMERGENCY_FALLBACK, EmergencyContactsNote, telHref } from "./EmergencyContactsNote";

afterEach(cleanup);

describe("EmergencyContactsNote", () => {
  it("shows neutral wording when the camp has no contacts", () => {
    render(<EmergencyContactsNote />);
    expect(screen.getByText("Contact your local emergency services and the camp's security office.")).toBeTruthy();
    expect(EMERGENCY_FALLBACK).toBe("Contact your local emergency services and the camp's security office.");
    expect(screen.queryByRole("link")).toBeNull();
  });
  it("lists camp contacts as tel: links", () => {
    render(
      <EmergencyContactsNote
        contacts={[
          { label: "Security office", phone: "+971 4 555 0142", note: "Main gate, 24 hours" },
          { label: "Clinic", phone: "+971 4 555 0168" },
        ]}
      />,
    );
    const link = screen.getByRole("link", { name: "Call +971 4 555 0142" });
    expect(link.getAttribute("href")).toBe("tel:+97145550142");
    expect(link.className).toContain("h-11");
    expect(screen.getByText("Main gate, 24 hours")).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByText(/local emergency services/)).toBeNull();
  });
  it("builds tel: hrefs from display numbers", () => {
    expect(telHref("+44 20 7946 0321")).toBe("tel:+442079460321");
  });
});
