import "server-only";
import { get } from "../../http/core";
import type { CalendarApi } from "./contract";

export const calendarHttp: CalendarApi = {
  calendar: (s, campId, q) => {
    const params = new URLSearchParams({ from: q.from, to: q.to });
    if (q.kinds?.length) params.set("kinds", q.kinds.join(","));
    if (q.committeeId) params.set("committeeId", q.committeeId);
    if (q.mine) params.set("mine", "true");
    return get(s, `/camps/${campId}/calendar?${params.toString()}`);
  },
  explore: (s, campId) => get(s, `/camps/${campId}/explore`),
};
