/**
 * Farbschema wie im Rundgang: Orange als Akzent, dazu Pfirsich, Weiß und Grau.
 * Grün nur für „besser/geschafft“, Gelb nur für Bestwerte, Pink für Cardio. Alle Diagramme nutzen diese Werte.
 */
export const BRAND = '#ff6a2c';
export const BRAND_SOFT = '#ff8a50';
export const PEACH = '#ffbf9b';
export const WHITE = '#f2f2f7';
export const GREY = '#8e8e93';
export const DIM = '#636366';
export const GOOD = '#30d158';
export const BEST = '#ffd60a';
/** Cardio: Puls-Pink – aktiv, aber klar anders als Kraft (Orange-Töne) */
export const CARDIO = '#ff375f';

/** Reihenfolge für mehrere Linien (Gyms, Geräte) – gut unterscheidbar auf Schwarz */
export const SERIES = [BRAND, WHITE, PEACH, GREY, BRAND_SOFT, '#c7c7cc'];

export const TOOLTIP_STYLE = { borderRadius: 12, fontSize: 13, color: WHITE, background: '#1c1c1e', border: 'none' } as const;
