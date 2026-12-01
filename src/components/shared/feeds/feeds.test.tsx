import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ChatThread } from "./ChatThread";
import { Composer } from "./Composer";
import { FeedNewItemsPill } from "./FeedNewItemsPill";
import { PollCard, pollBlockedReason } from "./PollCard";
import { ReportDialog } from "./ReportDialog";
import type { ChatMessage, Poll } from "./types";

const wrap = (ui: ReactNode) => render(<TooltipProvider>{ui}</TooltipProvider>);
const tz = "Europe/London";

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  globalThis.IntersectionObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
});
afterEach(cleanup);

const poll = (over: Partial<Poll> = {}): Poll => ({
  id: "p1",
  question: "Which day suits the beach clean-up?",
  options: [
    { id: "sat", label: "Saturday", votes: 6 },
    { id: "sun", label: "Sunday", votes: 2 },
  ],
  multiple: false,
  anonymous: true,
  allowChange: true,
  closed: false,
  myVotes: [],
  totalVoters: 8,
  ...over,
});

describe("PollCard", () => {
  it("single choice uses radios and sends one option", async () => {
    const onVote = vi.fn().mockResolvedValue(undefined);
    wrap(<PollCard poll={poll()} timeZone={tz} onVote={onVote} />);
    expect(screen.getAllByRole("radio").length).toBe(2);
    expect(screen.queryAllByRole("checkbox").length).toBe(0);
    fireEvent.click(screen.getByRole("radio", { name: "Sunday" }));
    fireEvent.click(screen.getByRole("button", { name: "Vote" }));
    await waitFor(() => expect(onVote).toHaveBeenCalledWith(["sun"]));
  });

  it("multiple choice uses checkboxes and sends every pick", async () => {
    const onVote = vi.fn().mockResolvedValue(undefined);
    wrap(<PollCard poll={poll({ multiple: true })} timeZone={tz} onVote={onVote} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Saturday" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Sunday" }));
    fireEvent.click(screen.getByRole("button", { name: "Vote" }));
    await waitFor(() => expect(onVote).toHaveBeenCalledWith(["sat", "sun"]));
  });

  it("closed poll rejects votes and shows results", () => {
    const onVote = vi.fn();
    wrap(<PollCard poll={poll({ closed: true })} timeZone={tz} onVote={onVote} />);
    expect(screen.queryByRole("button", { name: "Vote" })).toBeNull();
    expect(screen.getByText("This poll is closed.")).toBeTruthy();
    expect(screen.getByText("6 votes (75%)")).toBeTruthy();
    expect(onVote).not.toHaveBeenCalled();
  });

  it("vote change is disabled with a reason when not allowed", () => {
    const p = poll({ allowChange: false, myVotes: ["sat"] });
    expect(pollBlockedReason(p)).toMatch(/can't be changed/);
    wrap(<PollCard poll={p} timeZone={tz} onVote={vi.fn()} />);
    expect(screen.getByText(/Votes can't be changed/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Change vote" })).toBeNull();
  });

  it("shows Close poll only when onClose is provided", () => {
    wrap(<PollCard poll={poll()} timeZone={tz} onVote={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Close poll" })).toBeNull();
  });
});

const msg = (over: Partial<ChatMessage>): ChatMessage => ({
  id: "m1",
  author: { id: "u2", name: "Amara Okafor" },
  body: "Bus leaves at nine",
  sentAt: "2026-07-14T08:05:00Z",
  reactions: [],
  attachments: [],
  ...over,
});
const noop = () => {};
const actions = { onReact: noop, onReply: noop, onEdit: noop, onDelete: noop, onRetry: noop };

describe("ChatThread", () => {
  it("shows a pending badge on queued messages and aligns own messages to the end", () => {
    wrap(
      <ChatThread
        {...actions}
        currentUserId="u1"
        timeZone={tz}
        lastReadId="m1"
        messages={[msg({}), msg({ id: "m2", author: { id: "u1", name: "Tomasz Nowak" }, body: "Thanks", pending: "queued" })]}
      />,
    );
    expect(screen.getByText("Waiting to sync")).toBeTruthy();
    const own = screen.getByText("Thanks").closest("[data-slot=message]");
    expect(own?.getAttribute("data-align")).toBe("end");
    expect(screen.getByTestId("unread-marker")).toBeTruthy();
  });
});

describe("FeedNewItemsPill", () => {
  it("announces the count politely and reveals on click", () => {
    const onReveal = vi.fn();
    const { container } = render(<FeedNewItemsPill count={3} label="posts" onReveal={onReveal} />);
    expect(container.querySelector("[aria-live=polite]")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "3 new posts" }));
    expect(onReveal).toHaveBeenCalled();
  });
});

describe("Composer", () => {
  it("Enter sends and Shift+Enter does not", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    wrap(<Composer onSend={onSend} />);
    const box = screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "See you at the pool" } });
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.keyDown(box, { key: "Enter" });
    });
    expect(onSend).toHaveBeenCalledWith("See you at the pool", []);
    await waitFor(() => expect(box.value).toBe(""));
  });

  it("shows the disabled reason and blocks sending", () => {
    wrap(<Composer onSend={vi.fn()} disabledReason="You're offline. Messages will send when you reconnect." />);
    expect(screen.getByText(/You're offline/)).toBeTruthy();
    expect((screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement).disabled).toBe(true);
  });
});

describe("ReportDialog", () => {
  it("shows the safeguarding note for the child-safety category", async () => {
    wrap(<ReportDialog open onOpenChange={noop} onSubmit={vi.fn().mockResolvedValue(undefined)} />);
    expect(screen.queryByText(/safeguarding lead/)).toBeNull();
    fireEvent.click(await screen.findByRole("radio", { name: "Safety concern involving a child" }));
    await waitFor(() => expect(screen.getByText(/safeguarding lead/)).toBeTruthy());
    expect(screen.queryByText(/999/)).toBeNull();
    expect(screen.getByText("Contact your local emergency services and the camp's security office.")).toBeTruthy();
  });
  it("shows the camp's emergency contacts as tel: links when it has them", async () => {
    wrap(
      <ReportDialog
        open
        onOpenChange={noop}
        onSubmit={vi.fn().mockResolvedValue(undefined)}
        emergencyContacts={[{ label: "Alder Grove security office", phone: "+971 4 555 0142" }]}
      />,
    );
    fireEvent.click(await screen.findByRole("radio", { name: "Safety concern involving a child" }));
    const link = await screen.findByRole("link", { name: "Call +971 4 555 0142" });
    expect(link.getAttribute("href")).toBe("tel:+97145550142");
    expect(screen.queryByText(/local emergency services/)).toBeNull();
  });
});
