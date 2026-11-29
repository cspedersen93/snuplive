// Alle cookies og alt, Relived gemmer i browseren. Siden /cookies viser listen, og "Glem mine valg" sletter browserlagringen.
// Lægger I en ny cookie eller en ny nøgle i browseren ind i koden, så skriv den på listen her.
//
// COOKIES og LOCAL er nødvendige for, at siden virker, eller husker et valg, du selv har truffet. Derfor skal der ikke
// spørges om lov til dem (cookiebekendtgørelsen § 4, stk. 2), men vi fortæller om dem.
// AD_COOKIES er Googles cookies til måling af annoncer. De sættes kun, når den besøgende har sagt ja i beskeden
// (components/CookieNotice.tsx). Kommer der flere slags (fx en Meta-pixel eller Google Analytics), skal de på listen,
// og beskeden og siderne /cookies og /privatliv skal rettes først.

export interface StoredThing {
  name: string;
  what: string;
  how_long: string;
  who: string;
}

/** Cookies (sendes med til serveren). */
export const COOKIES: StoredThing[] = [
  {
    name: "sb-…-auth-token",
    what: "Holder dig logget ind. Den kan være delt i flere dele (…-auth-token.0, .1).",
    how_long: "Til du logger ud, højst 400 dage",
    who: "Relived (login via Supabase)",
  },
  {
    name: "snup_mitid",
    what: "Bruges, mens du bekræfter dig med MitID, så vi ved, at svaret kommer fra dig.",
    how_long: "10 minutter",
    who: "Relived",
  },
  {
    name: "snup_support",
    what: "Så du kan fortsætte din samtale med os i supportchatten. Sættes kun, hvis du skriver til os.",
    how_long: "180 dage",
    who: "Relived",
  },
];

/** Gemt i din browser (localStorage). Det bliver på din enhed og sendes ikke til os. */
export const LOCAL: StoredThing[] = [
  { name: "relived-cookie-info", what: "At du har set beskeden om cookies, så den ikke kommer igen.", how_long: "Til du sletter den", who: "Relived" },
  { name: "relived-annoncer", what: "Dit svar på, om Google må måle vores annoncer (ja eller nej), så vi ikke spørger igen.", how_long: "Til du sletter den eller ændrer dit svar", who: "Relived" },
  { name: "snuplive:pakkeshop", what: "Den pakkeshop, du valgte sidst, så du ikke skal vælge den igen.", how_long: "Til du sletter den", who: "Relived" },
  { name: "snup-support", what: "At du har en åben samtale med support, så du kan se, når vi har svaret.", how_long: "Til samtalen er slut", who: "Relived" },
  { name: "relived-push-nej", what: "At du har sagt nej tak til besked på telefonen, så vi ikke spørger igen.", how_long: "Til du sletter den", who: "Relived" },
  { name: "relived-kamerafiltre", what: "Sælgere: om Lys op og Slør baggrund er slået til i studiet.", how_long: "Til du sletter den", who: "Relived" },
  { name: "relived-swipe-ok", what: "Sælgere: at du har set tippet om at swipe i studiet.", how_long: "Til du sletter den", who: "Relived" },
  { name: "relived-rundvisning", what: "Sælgere: at du har set (eller sagt nej tak til) rundvisningen i studiet.", how_long: "Til du sletter den", who: "Relived" },
  { name: "relived-rundvisning-gaest", what: "Gæster i et show: det samme for rundvisningen som gæst.", how_long: "Til du sletter den", who: "Relived" },
  { name: "relived-studiechat", what: "Sælgere: hvor stor chatten skal være i videoen i studiet.", how_long: "Til du sletter den", who: "Relived" },
  { name: "relived-chatskaerm", what: "Sælgere: skriftstørrelsen på chatten, når den vises på en anden skærm.", how_long: "Til du sletter den", who: "Relived" },
  { name: "relived-ventemusik", what: "Sælgere: den ventemusik, du valgte til nedtællingen sidst.", how_long: "Til du sletter den", who: "Relived" },
  { name: "relived-ventemusik-lyt", what: "Om du vil høre ventemusikken, når et show tæller ned til live.", how_long: "Til du sletter den", who: "Relived" },
  { name: "relived-app-banner", what: "At du har lukket tilbuddet om at hente appen, så det ikke kommer igen foreløbig.", how_long: "30 dage", who: "Relived" },
  {
    name: "relived-offline-v1",
    what: "Siden, der vises, hvis du åbner Relived uden net (gemt af appen, ikke en cookie).",
    how_long: "Til du sletter den",
    who: "Relived",
  },
];

/** Tilbuddet om at hente appen (components/app/InstallBanner.tsx). */
export const APP_BANNER_KEY = "relived-app-banner";

/** Rundvisningen i studiet (vært og gæst). */
export const TOUR_KEYS = { host: "relived-rundvisning", guest: "relived-rundvisning-gaest" } as const;

export const COOKIE_NOTICE_KEY = "relived-cookie-info";

/** Den besøgendes svar på, om Google må måle annoncer: "ja" eller "nej". Intet svar = der er ikke spurgt endnu. */
export const AD_CONSENT_KEY = "relived-annoncer";
/** Sendes i browseren, når svaret ændres, så tagget kan indlæses uden at hente siden igen. */
export const AD_CONSENT_EVENT = "relived:annoncer";
/** Reliveds container hos Google Tag Manager. Den er ikke hemmelig (den står i sidens kode hos alle, der siger ja). */
export const GOOGLE_TAG_ID = "GTM-KD7Q23D9";

export function adConsent(): "ja" | "nej" | null {
  try {
    const v = localStorage.getItem(AD_CONSENT_KEY);
    return v === "ja" || v === "nej" ? v : null;
  } catch {
    return null;
  }
}

/** Cookies, Google sætter, når du har sagt ja til måling af annoncer. */
export const AD_COOKIES: StoredThing[] = [
  {
    name: "_gcl_au",
    what: "Bruges af Google Ads til at se, om et besøg på Relived fører til, at nogen opretter sig eller handler.",
    how_long: "90 dage",
    who: "Google",
  },
  {
    name: "_gcl_aw",
    what: "Sættes, når du kommer fra en af vores annoncer på Google, så vi kan se, hvilken annonce der virkede.",
    how_long: "90 dage",
    who: "Google",
  },
];

/** Nøglerne, "Glem mine valg" sletter (ikke login og ikke en åben supportsamtale). */
export const FORGETTABLE = [
  "snuplive:pakkeshop",
  "relived-push-nej",
  "relived-kamerafiltre",
  "relived-swipe-ok",
  "relived-rundvisning",
  "relived-rundvisning-gaest",
  "relived-app-banner",
  "relived-studiechat",
  "relived-chatskaerm",
  "relived-ventemusik",
  "relived-ventemusik-lyt",
];
