/**
 * 🌃 Scenografia Suwerena dla Mame Leon Show (2026-10-16: „przygotowałem nową scenografię dla studia — zaadaptuj”;
 * oryginał `_OtakOs_Wymiar/MameLeon/scenografia-suwerena.jpg`, kopia `public/studia/mame-leon.jpg`, 2000×1116).
 * Jak studio futurystyczne Zebrry: 2.5D z jednego obrazu. Kadr = obraz („cover”) → postacie (WebGL, przezroczyste tło,
 * kamera ortograficzna) → OSŁONY: biurko, przód kanapy i stolik wycięte z TEGO SAMEGO obrazu rysowane NAD postaciami
 * (gospodarz siedzi za biurkiem w fotelu, goście na kanapie — nogi znikają za meblami) → zbliżenie kamery = kadrowanie
 * płótna na mówiącego → belki. Liczby zmierzone na obrazie jako ułamki — CZYSTA logika, testy w testy/mameLeon.test.ts.
 */
export const OBRAZ = './studia/mame-leon.jpg';
export const STUDIA_ML = { obraz: '🌃 scenografia Suwerena', '3d': '🧊 studio 3D' } as const;
export type StudioML = keyof typeof STUDIA_ML;

export interface Prost { x0: number; x1: number; y0: number; y1: number }
/** Meble przed postaciami (ułamki obrazu): biurko z blatem, przód kanapy z siedziskiem, stolik kawowy. */
export const OSLONY: Prost[] = [
  { x0: 0.1525, x1: 0.421, y0: 0.593, y1: 0.849 },   // biurko (od tylnej krawędzi blatu)
  { x0: 0.5, x1: 0.84, y0: 0.69, y1: 0.847 },        // kanapa: siedzisko i front
  { x0: 0.4625, x1: 0.58, y0: 0.712, y1: 0.842 },    // stolik kawowy
];
/** Miejsce: środek postaci (x), czubek głowy i linia bioder (y) — ułamki obrazu. */
export interface Miejsce { x: number; gora: number; biodra: number }
/** Gospodarz w fioletowym fotelu za biurkiem. */
export const FOTEL: Miejsce = { x: 0.3125, gora: 0.421, biodra: 0.618 };
/** Goście na poduchach kanapy: 1 w środku, 2 i 3 na poduchach. */
export function miejscaGosci(n: number): Miejsce[] {
  const xs = n <= 1 ? [0.6725] : n === 2 ? [0.63, 0.72] : [0.58, 0.6725, 0.765];
  return xs.map((x) => ({ x, gora: 0.484, biodra: 0.699 }));
}

/** Obraz „cover” w kadrze W×H. */
export function okladka(wi: number, hi: number, W: number, H: number): { x: number; y: number; w: number; h: number } {
  const sk = Math.max(W / wi, H / hi);
  return { x: (W - wi * sk) / 2, y: (H - hi * sk) / 2, w: wi * sk, h: hi * sk };
}

/**
 * Miejsce → ustawienie postaci w scenie z kamerą ortograficzną (środek kadru = 0,0; `k` pikseli kadru na jednostkę).
 * Postać stoi na wysokości 1,75 przy skali 1, biodra na 40% (0,7) — skala tak, by od bioder do czubka głowy wyszła
 * zmierzona wysokość; pozycja tak, by biodra trafiły w linię bioder.
 */
export function ustawienie(m: Miejsce, o: { x: number; y: number; w: number; h: number }, W: number, H: number, k: number, { wzrost = 1.75, biodra = 0.4 } = {}): { x: number; y: number; skala: number } {
  const px = o.x + m.x * o.w, pyB = o.y + m.biodra * o.h, pyG = o.y + m.gora * o.h;
  const skala = (pyB - pyG) / (wzrost * (1 - biodra) * k);
  return { x: (px - W / 2) / k, y: (H / 2 - pyB) / k - wzrost * biodra * skala, skala };
}

/** Zbliżenie: wycinek kadru W×H wokół punktu (px) w powiększeniu `zoom` ≥ 1, nigdy poza kadrem. */
export function wycinek(cx: number, cy: number, zoom: number, W: number, H: number): { x: number; y: number; w: number; h: number } {
  const z = Math.max(1, zoom), w = W / z, h = H / z;
  return { x: Math.min(W - w, Math.max(0, cx - w / 2)), y: Math.min(H - h, Math.max(0, cy - h / 2)), w, h };
}
