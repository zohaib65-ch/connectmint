"use client";

// The generic dialog, retry and clock helpers live in features/common (shared with Facilities, Documents, Rewards,
// Marketplace and Feedback); meetings keeps only its own formatting helper.
export { DialogShell, OnlineOnlyPage, RetryError, Unmapped, newKey, plural, useCampClock, useDialogForm } from "@/features/common/client";

/** Quarter hours to "2.5". */
export const hoursText = (quarters: number) => String(Math.round((quarters / 4) * 100) / 100);
