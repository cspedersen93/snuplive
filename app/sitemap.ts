import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/env";
import { CATEGORIES } from "@/lib/format";
import { GUIDES, guideHref } from "@/lib/guides";
import { itemHref } from "@/lib/items";
import { fetchFeed } from "@/lib/queries";
import { siteOpen } from "@/lib/siteAccess";
import { createPublicClient } from "@/lib/supabase/public";

// Skal følge kontakten "siden er åben" med det samme. Med en fast udløbstid blev filen hængende i dagevis,
// efter at siden var åbnet, og Google måtte kun se forsiden og guiderne.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  // Guides er åbne for alle, også før lanceringen.
  const guides: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/guides`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
    ...GUIDES.map((g) => ({
      url: `${SITE_URL}${guideHref(g)}`,
      lastModified: new Date(`${g.updated}T12:00:00Z`),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
  // Før lanceringen kan Google kun se "Kommer snart" og de faste sider om Relived.
  if (!(await siteOpen())) {
    return [
      { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
      ...["/om-relived", "/privatliv", "/cookies", "/handelsbetingelser", "/vilkaar"].map((p) => ({
        url: `${SITE_URL}${p}`,
        lastModified: now,
        changeFrequency: "yearly" as const,
        priority: 0.2,
      })),
      ...guides,
    ];
  }
  // Kun sider, der faktisk skifter indhold løbende, får "ændret nu". En dato, der altid er i dag, lærer Google at se bort fra datoen.
  const pages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/live`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE_URL}/til-salg`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE_URL}/klip`, lastModified: now, changeFrequency: "hourly", priority: 0.7 },
    { url: `${SITE_URL}/kategori`, changeFrequency: "daily", priority: 0.8 },
    ...CATEGORIES.map((c) => ({
      url: `${SITE_URL}/kategori/${c.slug}`,
      lastModified: now,
      changeFrequency: "hourly" as const,
      priority: c.key === "andet" ? 0.5 : 0.8,
    })),
    { url: `${SITE_URL}/saelg`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/butikker`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/saadan-virker-det`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/faq`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/niveauer`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/budsalg`, lastModified: now, changeFrequency: "hourly", priority: 0.7 },
    { url: `${SITE_URL}/nyhedsbrev`, changeFrequency: "weekly", priority: 0.6 },
    ...guides,
    { url: `${SITE_URL}/en`, lastModified: now, changeFrequency: "daily", priority: 0.5 },
    { url: `${SITE_URL}/app`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/opret`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${SITE_URL}/privatliv`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/cookies`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/handelsbetingelser`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/vilkaar`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/om-relived`, changeFrequency: "yearly", priority: 0.3 },
  ];
  const sb = createPublicClient();
  if (!sb) return pages;
  try {
    // Sælgersider med shows, så Google kan finde dem.
    const { data } = await sb
      .from("shows")
      .select("created_at,seller:profiles!shows_seller_id_fkey(handle)")
      .is("removed_at", null)
      .order("created_at", { ascending: false })
      .limit(2000);
    const seen = new Set<string>();
    for (const row of (data ?? []) as unknown as { created_at: string; seller: { handle: string } | null }[]) {
      const h = row.seller?.handle;
      if (!h || seen.has(h)) continue;
      seen.add(h);
      pages.push({ url: `${SITE_URL}/live/${h}`, lastModified: new Date(row.created_at), changeFrequency: "daily", priority: 0.6 });
      // Sælgerens profil med opslag og varer til salg.
      pages.push({ url: `${SITE_URL}/profil/${h}`, lastModified: new Date(row.created_at), changeFrequency: "daily", priority: 0.5 });
    }
    // Ting, der kan købes nu eller bliver vist snart. Solgte ting er ikke med.
    for (const kind of ["for_sale", "upcoming"] as const) {
      for (let page = 0; page < 20; page++) {
        const rows = await fetchFeed(kind, { limit: 100, offset: page * 100 });
        for (const it of rows) {
          pages.push({
            url: `${SITE_URL}${itemHref(it)}`,
            lastModified: it.listed_at ? new Date(it.listed_at) : now,
            changeFrequency: "daily",
            priority: 0.5,
          });
        }
        if (rows.length < 100) break;
      }
    }
  } catch {
    // Databasen svarer ikke: send de faste sider.
  }
  return pages;
}
