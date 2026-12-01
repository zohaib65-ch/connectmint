import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { QrScanner } from "./QrScanner";

describe("QrScanner", () => {
  it("falls back to manual entry when BarcodeDetector is missing", async () => {
    expect("BarcodeDetector" in window).toBe(false);
    const onResult = vi.fn().mockResolvedValue(undefined);
    render(<QrScanner onResult={onResult} manualLabel="Guest pass code" />);
    expect(screen.getByText("Scanning isn't available on this device")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Guest pass code"), { target: { value: "GP-48213" } });
    fireEvent.click(screen.getByRole("button", { name: "Check in" }));
    await waitFor(() => expect(onResult).toHaveBeenCalledWith("GP-48213"));
  });
});
