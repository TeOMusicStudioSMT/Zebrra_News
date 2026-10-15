/**
 * 🌌 Studio futurystyczne (Suweren 2026-10-15) — drugi model studia: tło = kadr Suwerena
 * (`_OtakOs_Wymiar/ZebrraFootball/Gemini_Generated_Image_….jpeg`, puste studio ze stołem; kopia w `public/studia/`),
 * wzór ustawienia = „studio whit.jpeg” (zebra, lew, lampart, królik za stołem).
 *
 * Kadr składa się warstwami na płótnie 2D: tło (obraz „cover” 16:9) → dwa hologramy na miejscu paneli z obrazu
 * (mecz z FAKTÓW: odznaki-monogramy, wynik, strzelec; obok scena gola z FLUX) → prowadzący (WebGL z przezroczystym tłem,
 * kamera ortograficzna dopasowana do linii stołu) → STÓŁ: dolny pas tego samego obrazu od linii blatu w dół, przykrywa
 * prowadzącym nogi — „siedzą” za stołem → belki. To 2.5D z jednego zdjęcia, nie bryła studia.
 * Liczby (linia stołu, prostokąty paneli, miejsca) zmierzone na obrazie 3168×1344 jako ułamki — testy w testy/futurystyczne.test.ts.
 */

export const STUDIA = { klasyczne: '🏟️ klasyczne 3D', futurystyczne: '🌌 futurystyczne (kadr Suwerena)' } as const;
export type RodzajStudia = keyof typeof STUDIA;

export const OBRAZ_STUDIA = './studia/futurystyczne.jpg';
/** Linia przedniej krawędzi blatu (ułamek wysokości obrazu) — od niej w dół obraz idzie NAD prowadzących. */
export const LINIA_STOLU = 0.607;
/** Hologramy na szybie za stołem (ułamki obrazu). */
export const PANELE = { lewy: { x0: 0.196, x1: 0.3575, y0: 0.259, y1: 0.545 }, prawy: { x0: 0.65, x1: 0.81, y0: 0.257, y1: 0.545 } };
/** Miejsca przy stole (środek postaci, ułamek szerokości obrazu) jak na „studio whit”: zebra, lew, lampart, królik. */
export const MIEJSCA_OBRAZU: Record<number, number[]> = { 1: [0.5], 2: [0.42, 0.585], 3: [0.36, 0.5, 0.64], 4: [0.30, 0.42, 0.585, 0.71] };

/** Obraz „cover” w kadrze W×H: prostokąt, w którym go rysować (wycięte boki albo góra/dół, środek zostaje). */
export function okladka(wi: number, hi: number, W: number, H: number): { x: number; y: number; w: number; h: number } {
  const sk = Math.max(W / wi, H / hi);
  const w = wi * sk, h = hi * sk;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}
/** Punkt obrazu (ułamki) → piksel kadru. */
export function naKadr(fx: number, fy: number, o: { x: number; y: number; w: number; h: number }): [number, number] {
  return [o.x + fx * o.w, o.y + fy * o.h];
}

/**
 * Kamera ortograficzna: czubek głowy prowadzącego (`WZROST`) na `gora` kadru, a wysokość `ukryta` (biodra) dokładnie
 * na linii stołu — reszta ciała chowa się za blatem. Zwraca granice kamery (jednostki sceny) dla kadru o proporcji `aspekt`.
 */
export function kameraStolu({ wzrost = 1.75, ukryta = 0.85, gora = 0.32, liniaKadru = LINIA_STOLU, aspekt = 16 / 9 } = {}): { top: number; bottom: number; left: number; right: number } {
  const H = (wzrost - ukryta) / (liniaKadru - gora);
  const top = wzrost + gora * H;
  return { top, bottom: top - H, left: (-H * aspekt) / 2, right: (H * aspekt) / 2 };
}
/** Miejsca prowadzących w jednostkach sceny (x) dla n osób — z ułamków obrazu przez okładkę i kamerę. */
export function miejscaFuturystyczne(n: number, o: { x: number; w: number }, W: number, kam: { left: number; right: number }): number[] {
  const f = MIEJSCA_OBRAZU[Math.min(4, Math.max(1, n))];
  return f.map((fx) => kam.left + ((o.x + fx * o.w) / W) * (kam.right - kam.left));
}
