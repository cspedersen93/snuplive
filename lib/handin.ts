import type { SupabaseClient } from "@supabase/supabase-js";
import { missingColumn } from "@/lib/pickup";

/** Sælgerens billeder af pakken, når den afleveres (0044_afleveret_billede.sql). */
export const HANDIN_PHOTOS_MAX = 2;

/** Er databasefilen kørt? Uden den findes knappen ikke. */
export async function handinReady(sb: SupabaseClient): Promise<boolean> {
  const { error } = await sb.from("orders").select("handin_at").limit(1);
  if (!error) return true;
  if (missingColumn(error)) return false;
  console.error("[relived] kunne ikke se, om billede ved aflevering er slået til", error);
  return false;
}

/** Links til billederne pr. ordre. De virker i en time. Kun til sælgeren selv, køberen i en sag og Relived. */
export async function handinPhotos(admin: SupabaseClient, orderIds: string[]): Promise<Record<string, { at: string | null; urls: string[] }>> {
  const out: Record<string, { at: string | null; urls: string[] }> = {};
  if (!orderIds.length) return out;
  const { data, error } = await admin.from("orders").select("id,handin_at,handin_photos").in("id", orderIds);
  if (error) return out;
  const rows = (data ?? []) as unknown as { id: string; handin_at: string | null; handin_photos: string[] | null }[];
  const paths = rows.flatMap((r) => r.handin_photos ?? []);
  if (!paths.length) return out;
  const signed = await admin.storage.from("issues").createSignedUrls(paths, 3600);
  const url: Record<string, string> = {};
  for (const d of signed.data ?? []) if (d.path && d.signedUrl) url[d.path] = d.signedUrl;
  for (const r of rows) {
    const urls = (r.handin_photos ?? []).map((p) => url[p]).filter(Boolean);
    if (urls.length) out[r.id] = { at: r.handin_at, urls };
  }
  return out;
}
