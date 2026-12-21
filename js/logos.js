// Official event, circuit, and championship logos for Kévin Estre's 2027 calendar

const RACE_LOGO_MAP = {
  "daytona-2027": { src: "./assets/race-logos/daytona-2027.png", tone: "light" },
  "bathurst-2027": { src: "./assets/race-logos/bathurst-2027.png", tone: "dark" },
  "sebring-2027": { src: "./assets/race-logos/sebring-2027.svg", tone: "light" },
  "qatar-2027": { src: "./assets/race-logos/qatar-2027.svg", tone: "dark" },
  "imola-wec-2027": { src: "./assets/race-logos/imola-wec-2027.png", tone: "light" },
  "longbeach-2027": { src: "./assets/race-logos/longbeach-2027.svg", tone: "light" },
  "silverstone-2027": { src: "./assets/race-logos/silverstone-2027.png", tone: "light" },
  "lagunaseca-2027": { src: "./assets/race-logos/lagunaseca-2027.svg", tone: "light" },
  "cota-igtc-2027": { src: "./assets/race-logos/series-igtc.png", tone: "light" },
  "spa-wec-2027": { src: "./assets/race-logos/spa-wec-2027.svg", tone: "light" },
  "imola-gtwc-2027": { src: "./assets/race-logos/series-gtwc.svg", tone: "light" },
  "nurburgring-24h-2027": { src: "./assets/race-logos/nurburgring-24h-2027.svg", tone: "grello" },
  "detroit-2027": { src: "./assets/race-logos/detroit-2027.png", tone: "light" },
  "lemans-2027": { src: "./assets/race-logos/lemans-2027.svg", tone: "light" },
  "watkinsglen-2027": { src: "./assets/race-logos/watkinsglen-2027.png", tone: "dark" },
  "spa24-2027": { src: "./assets/race-logos/spa24-2027.svg", tone: "light" },
  "nls3-2027": { src: "./assets/race-logos/nurburgring-gtwc-2027.svg", tone: "grello" },
  "saopaulo-2027": { src: "./assets/race-logos/saopaulo-2027.png", tone: "light" },
  "roadamerica-2027": { src: "./assets/race-logos/roadamerica-2027.svg", tone: "light" },
  "nurburgring-gtwc-2027": { src: "./assets/race-logos/nurburgring-gtwc-2027.svg", tone: "dark" },
  "suzuka-2027": { src: "./assets/race-logos/suzuka-icon.png", tone: "light" },
  "cota-wec-2027": { src: "./assets/race-logos/cota-wec-2027.svg", tone: "light" },
  "indy-2027": { src: "./assets/race-logos/indy-2027.svg", tone: "light" },
  "fuji-2027": { src: "./assets/race-logos/fuji-2027.svg", tone: "light" },
  "petitlemans-2027": { src: "./assets/race-logos/petitlemans-2027.svg", tone: "light" },
  "barcelona-gtwc-2027": { src: "./assets/race-logos/barcelona-gtwc-2027.png", tone: "dark" },
  "bahrain-2027": { src: "./assets/race-logos/bahrain-2027.svg", tone: "light" },
  "macao-2027": { src: "./assets/race-logos/macao-2027.png", tone: "light" }
};

const SERIES_FALLBACK = {
  WEC: "./assets/race-logos/series-wec.png",
  IMSA: "./assets/race-logos/series-imsa.svg",
  IGTC: "./assets/race-logos/series-igtc.png",
  GTWC: "./assets/race-logos/series-gtwc.svg"
};

export function renderRaceEmblem(race) {
  const entry = RACE_LOGO_MAP[race.id] || {
    src: SERIES_FALLBACK[race.series] || "./assets/race-logos/series-igtc.png",
    tone: "light"
  };

  return `
    <div class="race-logo-badge tone-${entry.tone}" data-series="${race.series}">
      <img src="${entry.src}" alt="Logo ${race.name}" loading="lazy" decoding="async" />
    </div>
  `;
}
