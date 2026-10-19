/**
 * 📰 Plan Studia Zebrra News — CZYSTA logika (bez three.js i DOM; testy w testy/news.test.ts).
 * Wzór studia Suwerena (`_OtakOs_Wymiar/ZebrraNews/studio-wzor.jpg`, kopia `public/studia/news.jpg`, 2000×848) ma
 * namalowanych prowadzących przed głównym ekranem — dlatego CAŁY główny ekran (globus + pasek z bełkotem generatora)
 * zakrywa nasz żywy ekran newsa, a nasze postacie stoją za stołem z obrazu (stół rysowany NAD nimi). Liczby = ułamki
 * obrazu zmierzone na siatce co 50 px.
 */
import { czasBezGlosu } from './plan.ts';
import type { Prost } from './studioMameLeon.ts';

export const OBRAZ = './studia/news.jpg';
/** Główny ekran do zakrycia: od górnej ramy po linię stołu (namalowani prowadzący i pasek z bełkotem są w środku). */
export const EKRAN: Prost = { x0: 0.325, x1: 0.6775, y0: 0.2064, y1: 0.6462 };
/** Pasek nagłówków na dole ekranu — w miejscu bełkotliwego paska z wzoru. */
export const PASEK: Prost = { x0: 0.325, x1: 0.6775, y0: 0.5837, y1: 0.6462 };
/** Stół prezenterski (blat + front) i podest pod nim do dołu kadru — z obrazu NAD postaciami (nogi nie wystają spod stołu). */
export const STOL: Prost = { x0: 0.255, x1: 0.7475, y0: 0.6439, y1: 1 };
/** Ekrany boczne: lewa kolumna (obraz, dziedzina, region), prawa (źródło, zegar); prawy dolny LIVE zostaje z wzoru. */
export const BOCZNE = {
  lewyGora: { x0: 0.2585, x1: 0.316, y0: 0.2524, y1: 0.3325 }, lewySrodek: { x0: 0.2585, x1: 0.316, y0: 0.3502, y1: 0.4363 }, lewyDol: { x0: 0.2585, x1: 0.316, y0: 0.4481, y1: 0.5366 },
  prawyGora: { x0: 0.688, x1: 0.7455, y0: 0.2524, y1: 0.3396 }, prawySrodek: { x0: 0.688, x1: 0.7455, y0: 0.3514, y1: 0.4387 },
} satisfies Record<string, Prost>;
/** Miejsca za stołem: czubek głowy i biodra (ukryte za blatem) — trochę niżej niż namalowani, żeby środek ekranu był widać; 1–4 osoby. */
/** Środkowa kolumna ekranu (między prowadzącymi w duecie) — tam nagłówek, ilustracja i źródło. */
export const SRODEK_EKRANU = { x0: 0.3, x1: 0.7 };
export function miejscaNews(n: number): { x: number; gora: number; biodra: number }[] {
  const xs = n <= 1 ? [0.5] : n === 2 ? [0.3975, 0.61] : n === 3 ? [0.38, 0.5025, 0.625] : [0.36, 0.45, 0.55, 0.645];
  return xs.map((x) => ({ x, gora: 0.37, biodra: 0.7075 }));
}

export interface KwestiaNews { nr: number; typ: 'intro' | 'news' | 'outro'; news: number | null; kto: string; tekst: string }
export interface NewsDnia { tytul: string; opis: string; link: string; zrodlo: string; region: string; dziedzina: string; powaga: boolean; obrazUrl: string | null; czas: string | null }
export interface KrokNews { k: KwestiaNews; od: number; do: number; mowa: number }

/** Oś serwisu: głos albo czas napisu, przerwa przy zmianie mówcy, dłuższa przed nowym newsem (ekran się zmienia). */
export function harmonogramNews(kwestie: KwestiaNews[], mowa: Record<number, number | null>, { wstep = 2.5, przerwa = 0.5, nowyNews = 1.2, koniec = 3 } = {}): { kroki: KrokNews[]; dlugosc: number } {
  let t = wstep;
  const kroki: KrokNews[] = [];
  kwestie.forEach((k, i) => {
    const m = mowa[k.nr];
    const d = m && m > 0 ? m : czasBezGlosu(k.tekst);
    kroki.push({ k, od: t, do: t + d, mowa: m && m > 0 ? m : 0 });
    t += d + (kwestie[i + 1]?.typ === 'news' ? nowyNews : przerwa);
  });
  return { kroki, dlugosc: Math.round((t + koniec) * 100) / 100 };
}
export function krokNewsW(kroki: KrokNews[], t: number): { krok: KrokNews | null; mowi: boolean } {
  let ost: KrokNews | null = null;
  for (const k of kroki) { if (k.od <= t) ost = k; else break; }
  return { krok: ost, mowi: !!ost && t < ost.do };
}
/** Kamera: otwarcie i koniec ogólny; początek newsa (1,6 s) na ekran z nagłówkiem, potem na mówiącego. */
export function planNews(kroki: KrokNews[], t: number): { plan: 'ogolny' | 'ekran' | 'mowca'; kto: string | null } {
  const { krok, mowi } = krokNewsW(kroki, t);
  if (!krok || krok.k.typ !== 'news' || (krok === kroki[kroki.length - 1] && !mowi)) return { plan: 'ogolny', kto: null };
  if (t < krok.od + 1.6) return { plan: 'ekran', kto: null };
  return { plan: 'mowca', kto: krok.k.kto };
}
/** Pasek nagłówków: „ŹRÓDŁO: tytuł” po kolei, rozdzielone kropką. */
export const tekstPaska = (newsy: NewsDnia[]): string => newsy.map((n) => `${n.zrodlo.toUpperCase()}: ${n.tytul}`).join('   •   ');
/** Przesunięcie paska w px: płynnie w lewo, w kółko (pętla po szerokości tekstu + przerwa). */
export const przesunieciePaska = (t: number, szerTekstu: number, predkosc = 90, przerwa = 120): number => ((t * predkosc) % (szerTekstu + przerwa));
/** Godzina i data na belce (czas lokalny maszyny Suwerena). */
export function zegar(d: Date): { godzina: string; data: string } {
  const p = (x: number) => String(x).padStart(2, '0');
  return { godzina: `${p(d.getHours())}:${p(d.getMinutes())}`, data: `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}` };
}
