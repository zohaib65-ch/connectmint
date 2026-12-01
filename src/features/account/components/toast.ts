"use client";

import { toast } from "@/components/ui/toast";

export const success = (title: string, description?: string) => toast.add({ title, description, type: "success" });
export const failure = (title: string, description?: string) => toast.add({ title, description, type: "error" });

/** A random key per submit attempt; retries of the same attempt reuse it. */
export const idempotencyKey = () => crypto.randomUUID();
