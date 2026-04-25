import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppData } from "../types";
import { coerceAppData } from "../app-data";

export async function loadSnapshot(client: SupabaseClient, userId: string) {
  const { data, error } = await client
    .from("study_snapshots")
    .select("data")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  return data?.data ? coerceAppData(data.data) : undefined;
}

export async function saveSnapshot(client: SupabaseClient, userId: string, data: AppData) {
  const { error } = await client.from("study_snapshots").upsert({
    user_id: userId,
    data,
    updated_at: new Date().toISOString()
  });

  if (error) throw error;
}
