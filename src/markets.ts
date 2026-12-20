// ISO 3166-1 alpha-2 markets from Apple's App Store localizations table.
// https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations/
export const markets = new Set(`
AE AF AG AI AL AM AO AR AT AU AZ BA BB BE BF BG BH BJ BM BN BO BR BS BT BW BY
BZ CA CD CG CH CI CL CM CN CO CR CV CY CZ DE DK DM DO DZ EC EE EG ES FI FJ FM
FR GA GB GD GE GH GM GR GT GW GY HK HN HR HU ID IE IL IN IQ IS IT JM JO JP KE
KG KH KN KR KW KY KZ LA LB LC LK LR LT LU LV LY MA MD ME MG MK ML MM MN MO MR
MS MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PT PW
PY QA RO RS RU RW SA SB SC SE SG SI SK SL SN SR ST SV SZ TC TD TH TJ TM TN TO
TR TT TW TZ UA UG US UY UZ VC VE VG VN VU YE ZA ZM ZW
`.trim().split(/\s+/));

export const versionPattern = /^\d+(?:\.\d+){0,3}$/;
export const idPattern = /^[1-9]\d{0,11}$/;
export const maxMarkets = 5;

export function appIdFrom(input: string): string | undefined {
  const value = input.trim();
  if (idPattern.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.origin !== "https://apps.apple.com" || url.username || url.password) return;
    return /^\/(?:[a-z]{2}\/)?app\/(?:[^/]+\/)?id([1-9]\d{0,11})\/?$/i.exec(url.pathname)?.[1];
  } catch {
    return;
  }
}
