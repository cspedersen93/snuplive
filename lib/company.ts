// Firmaoplysninger til vilkår, kontakt og bunden af siden. Relived ApS blev stiftet i november 2026 (CVR 46902297).
// Kan overskrives i Vercel (Settings → Environment Variables):
//   NEXT_PUBLIC_COMPANY_NAME, NEXT_PUBLIC_COMPANY_CVR, NEXT_PUBLIC_COMPANY_ADDRESS

const clean = (v?: string) => (v ?? "").trim().replace(/^["']|["']$/g, "") || null;

/** Reliveds profiler andre steder. Står som links i bunden af siden og i firmaets data til Google. */
export const PROFILES = [
  { name: "TikTok", url: "https://www.tiktok.com/@relivedaps" },
  { name: "Instagram", url: "https://www.instagram.com/relivedaps/" },
  { name: "Facebook", url: "https://www.facebook.com/profile.php?id=61595936266123" },
  { name: "Trustpilot", url: "https://dk.trustpilot.com/review/relived.dk" },
] as const;

export const COMPANY = {
  name: clean(process.env.NEXT_PUBLIC_COMPANY_NAME) ?? "Relived ApS",
  cvr: clean(process.env.NEXT_PUBLIC_COMPANY_CVR) ?? "46902297",
  address: clean(process.env.NEXT_PUBLIC_COMPANY_ADDRESS) ?? "Bymuren 107, 3. th., 2650 Hvidovre",
  email: "kontakt@relived.dk",
  // Firmaets telefon. Står kun på Om Relived og i handelsbetingelserne, ikke i bunden af siden.
  phone: "30 20 14 72",
  phoneHref: "tel:+4530201472",
  // Adresserne på profilerne (PROFILES ovenfor). Google bruger dem til at koble navnet Relived til profilerne.
  social: PROFILES.map((p) => p.url as string),
};

/** "Relived ApS · CVR 12345678 · Vej 1, 2650 Hvidovre", uden de dele, der ikke er udfyldt endnu. */
export function companyLine() {
  return [COMPANY.name, COMPANY.cvr ? `CVR ${COMPANY.cvr}` : null, COMPANY.address].filter(Boolean).join(" · ");
}
