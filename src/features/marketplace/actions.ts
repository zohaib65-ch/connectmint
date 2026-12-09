"use server";

import { z } from "zod";
import { api } from "@/lib/api";
import { runAction, zCamp, zDate, zId, zKey, zVer } from "../common/server";

export async function sendContactAction(input: unknown) {
  return runAction(
    zCamp.extend({
      listingId: zId,
      key: zKey,
      service: z.string().min(1, "Pick the service you need."),
      weekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
      startDate: zDate.optional().or(z.literal("")),
      message: z.string().trim().min(1).max(1000),
    }),
    input,
    (d, s) => api.sendContactRequest(s, d.campId, d.listingId, { service: d.service, weekdays: d.weekdays, startDate: d.startDate || undefined, message: d.message }, d.key),
  );
}

export async function withdrawContactAction(input: unknown) {
  return runAction(zCamp.extend({ requestId: zId, version: zVer, key: zKey }), input, (d, s) => api.withdrawContactRequest(s, d.campId, d.requestId, d.version, d.key));
}
