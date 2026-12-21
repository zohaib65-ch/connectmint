/** A date and time in the reader's own time zone. The server renders it in its zone and the browser re-renders it,
 *  so the text may differ between the two: hydration is told to expect that. */
export function LocalTime({ value, withYear = false }: { value: string; withYear?: boolean }) {
  const text = new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), hour: "2-digit", minute: "2-digit" });
  return (
    <time dateTime={value} suppressHydrationWarning>
      {text}
    </time>
  );
}
