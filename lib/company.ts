// Firmaoplysninger til vilkår, kontakt og bunden af siden. Relived ApS blev stiftet i november 2026 (CVR 46902297).
// Kan overskrives i Vercel (Settings → Environment Variables):
//   NEXT_PUBLIC_COMPANY_NAME, NEXT_PUBLIC_COMPANY_CVR, NEXT_PUBLIC_COMPANY_ADDRESS

const clean = (v?: string) => (v ?? "").trim().replace(/^["']|["']$/g, "") || null;

export const COMPANY = {
  name: clean(process.env.NEXT_PUBLIC_COMPANY_NAME) ?? "Relived ApS",
  cvr: clean(process.env.NEXT_PUBLIC_COMPANY_CVR) ?? "46902297",
  address: clean(process.env.NEXT_PUBLIC_COMPANY_ADDRESS) ?? "Bymuren 107, 3. th., 2650 Hvidovre",
  email: "kontakt@relived.dk",
  // Firmaets telefon. Står kun på Om Relived og i handelsbetingelserne, ikke i bunden af siden.
  phone: "30 20 14 72",
  phoneHref: "tel:+4530201472",
  // Reliveds profiler andre steder. Google bruger dem til at koble navnet Relived til profilerne.
  // Kommer der flere (LinkedIn, Trustpilot), så tilføj dem her, eller sæt hele listen i Vercel som
  // NEXT_PUBLIC_COMPANY_SOCIAL, adskilt med komma.
  social: (
    clean(process.env.NEXT_PUBLIC_COMPANY_SOCIAL) ??
    "https://www.tiktok.com/@relivedaps,https://www.instagram.com/relivedaps/,https://www.facebook.com/profile.php?id=61595936266123,https://dk.trustpilot.com/review/relived.dk"
  )
    .split(",")
    .map((u) => u.trim())
    .filter((u) => /^https:\/\//.test(u)),
};

/** "Relived ApS · CVR 12345678 · Vej 1, 2650 Hvidovre", uden de dele, der ikke er udfyldt endnu. */
export function companyLine() {
  return [COMPANY.name, COMPANY.cvr ? `CVR ${COMPANY.cvr}` : null, COMPANY.address].filter(Boolean).join(" · ");
}
