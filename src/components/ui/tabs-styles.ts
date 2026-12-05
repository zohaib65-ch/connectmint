// Tab classes shared by shadcn Tabs and NavTabs (route tabs), so every tab bar is styled once, here.
// Brand style: a thin lavender bottom border, purple text and a 2px purple underline on the active tab, muted
// inactive tabs with a purple hover, 40px tall, labels never wrap, the list scrolls sideways with no scrollbar.
import { cva } from "class-variance-authority"

export const tabsListVariants = cva(
  "group/tabs-list no-scrollbar flex max-w-full items-stretch text-muted-foreground group-data-horizontal/tabs:h-10 group-data-horizontal/tabs:w-full group-data-horizontal/tabs:gap-1 group-data-horizontal/tabs:overflow-x-auto group-data-horizontal/tabs:border-b group-data-horizontal/tabs:border-border group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col group-data-vertical/tabs:gap-1",
  {
    // "line" is kept as an alias so existing call sites keep working; both render the brand underline.
    variants: { variant: { default: "", line: "" } },
    defaultVariants: { variant: "default" },
  }
)

export const tabsTriggerClassName = [
  "relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-t-control px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none",
  "group-data-horizontal/tabs:h-10 group-data-vertical/tabs:min-h-10 group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start group-data-vertical/tabs:rounded-full",
  "hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset",
  "disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
  "data-active:font-semibold data-active:text-primary group-data-vertical/tabs:data-active:bg-secondary",
  "after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary after:opacity-0 group-data-horizontal/tabs:data-active:after:opacity-100",
  "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
]

/** Count next to a tab label ("Policies [3]"): lavender badge, purple text. */
export const tabsCountClassName =
  "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-secondary px-1.5 text-xs font-semibold text-primary tabular"
