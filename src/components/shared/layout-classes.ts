// Shared page layouts. Classes live here (not built at runtime) so Tailwind sees them.

/**
 * Main list + side panel: the main column fills the remaining space, the side column is 320px (360px from
 * 2xl), with a 24–32px gap. No max-width on the main column and no justify-between, so there is never an empty
 * gap in the middle. Below 1024px the side panel stacks under the main column (use `order-first` on the aside to
 * put it above).
 */
export const mainSideGrid = "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8 2xl:grid-cols-[minmax(0,1fr)_360px]";
