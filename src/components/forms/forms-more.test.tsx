import { act, fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RecurrenceField } from "./fields-recurrence";
import { FileDropzone } from "./FileDropzone";
import { recurrenceSummary, type Recurrence } from "./recurrence";

describe("FileDropzone", () => {
  it("rejects the wrong type and oversize files with clear messages", () => {
    const onChange = vi.fn();
    const uploader = vi.fn();
    render(
      <TooltipProvider>
        <FileDropzone
          accept={["application/pdf", "image/jpeg"]}
          maxSizeBytes={5 * 1024 * 1024}
          maxFiles={3}
          value={[]}
          onChange={onChange}
          uploader={uploader}
          label="Add documents"
        />
      </TooltipProvider>,
    );
    const zone = screen.getByRole("button", { name: /Add documents/ });
    const exe = new File(["x"], "setup.exe", { type: "application/x-msdownload" });
    const big = new File([new Uint8Array(6 * 1024 * 1024)], "lease-scan.pdf", { type: "application/pdf" });
    act(() => {
      fireEvent.drop(zone, { dataTransfer: { files: [exe, big] } });
    });
    expect(screen.getByText("setup.exe isn't a supported file type. Use PDF or JPG.")).toBeTruthy();
    expect(screen.getByText("lease-scan.pdf is larger than 5 MB. Choose a smaller file.")).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    expect(uploader).not.toHaveBeenCalled();
  });
});

describe("Recurrence summary", () => {
  it("writes plain English", () => {
    expect(recurrenceSummary({ freq: "weekdays", byWeekday: [4, 1], until: "2026-06-30" })).toBe("Every Monday and Thursday until 30 Jun");
    expect(recurrenceSummary({ freq: "custom", interval: 3, count: 5 })).toBe("Every 3 days, 5 times");
    expect(recurrenceSummary({ freq: "once" })).toBe("Happens once");
  });

  it("RecurrenceField shows the summary for its value", () => {
    function Harness() {
      const { control } = useForm<{ repeat: Recurrence }>({
        defaultValues: { repeat: { freq: "weekdays", byWeekday: [1, 4], until: "2026-06-30" } },
      });
      return <RecurrenceField name="repeat" control={control} label="Repeat" />;
    }
    render(
      <TooltipProvider>
        <Harness />
      </TooltipProvider>,
    );
    expect(screen.getByText("Every Monday and Thursday until 30 Jun")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Monday" }).getAttribute("aria-pressed")).toBe("true");
  });
});
