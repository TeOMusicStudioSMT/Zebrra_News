/**
 * 📋 Plan odcinka w Studiu Zebrra Football — CZYSTA logika (bez three.js i DOM, testowana w testy/plan.test.ts).
 * Most (`GET /api/gol-dnia/:id/studio`) oddaje kwestie po kolei (kto mówi, tekst, obraz, nagłówek) — tu z nich
 * powstaje oś odcinka: kiedy kto mówi, co pokazują ekrany za sceną i gdzie stoją prowadzący.
 */

/** `mecz` = zapowiedź meczu w kompilacji (kilka meczów w jednym odcinku); `wystep`/`ocena`/`ruchy` = 🩰 taniec (services/ZebrraTaniec.js). */
export type TypKwestii = 'intro' | 'mecz' | 'przed' | 'okrzyk' | 'po' | 'outro' | 'wystep' | 'ocena' | 'ruchy';
/** `mecz` = indeks meczu w kompilacji (brak = jedyny mecz); `wystep` = 🩰 indeks występu (pole jest = odcinek taneczny, null przy intro/outro). */
export interface Kwestia { nr: number; typ: TypKwestii; gol: number | null; kto: string; tekst: string; naglowek: string; obraz: string | null; mecz?: number; wystep?: number | null }
export interface Gol { minuta: string; strzelec: string; druzyna: 'gospodarze' | 'goscie' | null; asysta: string | null; opis: string | null; karny?: boolean; samobojczy?: boolean; mecz?: number }
export interface Mecz { id: string; liga: string | null; data: string | null; gospodarze: string; goscie: string; wynik: [number, number] }
export interface Barwy { gospodarze: [string, string]; goscie: [string, string] }

/** Co pokazują ekrany przy kwestii. Herbów klubów NIE ma — zawsze nasza odznaka-monogram w barwach drużyny. */
// `mecz` = który mecz kompilacji (0 = jedyny/pierwszy) — odznaki, barwy i wynik z TEGO meczu
export type Ekran =
  | { tryb: 'mecz'; mecz: number }                                                                    // obie odznaki + „vs”, liga, data
  | { tryb: 'strzelec'; mecz: number; gol: number; obraz: string | null }                             // karta strzelca, minuta
  | { tryb: 'gol'; mecz: number; gol: number; obraz: string | null; wynikPo: [number, number] }       // GOL! + scena, wynik po bramce
  | { tryb: 'bramka'; mecz: number; gol: number; obraz: string | null; wynikPo: [number, number] }    // scena + strzelec, asysta
  | { tryb: 'wynik'; mecz: number }                                                                   // tablica wyniku końcowego (kompilacja: wszystkie)
  | { tryb: 'taniec'; mecz: number; wystep: number; pole: 'zapowiedz' | 'ocena' | 'ruchy' }            // 🩰 klip występu + fakty (ocena, ruchy)
  | { tryb: 'taniecIntro'; mecz: number } | { tryb: 'taniecKoniec'; mecz: number };                    // 🩰 plansza programu / tablica ocen

/** 🩰 Odcinek taneczny: kwestie z mostu niosą pole `wystep` (null przy intro i outro). */
export const czyTaniec = (kwestie: Kwestia[]): boolean => kwestie.some((k) => k.wystep !== undefined);

/** Wynik po bramce nr `gol` w JEJ meczu (gole po kolei z listy faktów; w kompilacji liczą się tylko gole tego meczu). */
export function wynikPo(gole: Gol[], gol: number): [number, number] {
  const w: [number, number] = [0, 0];
  const m = gole[gol]?.mecz ?? 0;
  for (const g of gole.slice(0, gol + 1)) { if ((g.mecz ?? 0) !== m) continue; if (g.druzyna === 'gospodarze') w[0]++; else if (g.druzyna === 'goscie') w[1]++; }
  return w;
}

export function ekranKwestii(k: Kwestia, gole: Gol[]): Ekran {
  if (k.wystep !== undefined) {
    if (k.wystep === null) return { tryb: k.typ === 'outro' ? 'taniecKoniec' : 'taniecIntro', mecz: 0 };
    return { tryb: 'taniec', mecz: 0, wystep: k.wystep, pole: k.typ === 'ocena' ? 'ocena' : k.typ === 'ruchy' ? 'ruchy' : 'zapowiedz' };
  }
  const mecz = k.mecz ?? (k.gol !== null ? gole[k.gol]?.mecz ?? 0 : 0);
  if (k.typ === 'intro' || k.typ === 'mecz') return { tryb: 'mecz', mecz };
  if (k.typ === 'outro' || k.gol === null) return { tryb: 'wynik', mecz };
  if (k.typ === 'przed') return { tryb: 'strzelec', mecz, gol: k.gol, obraz: k.obraz };
  if (k.typ === 'okrzyk') return { tryb: 'gol', mecz, gol: k.gol, obraz: k.obraz, wynikPo: wynikPo(gole, k.gol) };
  return { tryb: 'bramka', mecz, gol: k.gol, obraz: k.obraz, wynikPo: wynikPo(gole, k.gol) };
}

/** Skład na scenie w kolejności pierwszego wejścia (prowadzący pierwszy) — 1 do 4 osób (prowadzący + do trzech współprowadzących). */
export function prowadzacyOdcinka(kwestie: Kwestia[]): string[] {
  const out: string[] = [];
  for (const k of kwestie) if (!out.includes(k.kto)) out.push(k.kto);
  return out.slice(0, 4);
}

/** Miejsca na scenie (x): jeden na środku, dwóch po bokach, trzech i czterech równo za stołem (prowadzący pierwszy od lewej). */
export function miejsca(ilu: number): number[] {
  if (ilu <= 1) return [0];
  if (ilu === 2) return [-1.55, 1.55];
  if (ilu === 3) return [-2.1, 0, 2.1];
  return [-2.55, -0.85, 0.85, 2.55];
}

/** Długość kwestii bez głosu (napis na ekranie): ~14 znaków/s, 2,5–9 s. */
export function czasBezGlosu(tekst: string): number {
  return Math.min(9, Math.max(2.5, Math.round((String(tekst).length / 14) * 100) / 100));
}

export interface Krok { k: Kwestia; od: number; do: number; mowa: number; ekran: Ekran }
/**
 * Oś odcinka: `mowa[nr]` = sekundy głosu (null = bez głosu → napis), przerwa między kwestiami, dłuższa po okrzyku
 * (radość wybrzmiewa) i przed nowym golem. Start po `wstep` s (scena wjeżdża, muzyka gra).
 */
export function harmonogram(kwestie: Kwestia[], gole: Gol[], mowa: Record<number, number | null>, { wstep = 2, przerwa = 0.45, koniec = 2.5 } = {}): { kroki: Krok[]; dlugosc: number } {
  let t = wstep;
  const kroki: Krok[] = [];
  for (const k of kwestie) {
    const m = mowa[k.nr];
    const d = m && m > 0 ? m : czasBezGlosu(k.tekst);
    kroki.push({ k, od: t, do: t + d, mowa: m && m > 0 ? m : 0, ekran: ekranKwestii(k, gole) });
    t += d + (k.typ === 'okrzyk' ? przerwa * 2 : k.typ === 'po' ? przerwa * 1.6 : przerwa);
  }
  return { kroki, dlugosc: Math.round((t + koniec) * 100) / 100 };
}

/** Krok, który trwa w chwili `t` (albo ostatni, który się skończył — ekrany trzymają jego obraz). */
export function krokW(kroki: Krok[], t: number): { krok: Krok | null; mowi: boolean } {
  let ost: Krok | null = null;
  for (const k of kroki) { if (k.od <= t) ost = k; else break; }
  return { krok: ost, mowi: !!ost && t < ost.do };
}

/** 🏛️⚡ Oś JaJa Kompozytora (`/api/kompozytor/dla`): sekcja, która gra w sekundzie utworu `t`. */
export interface SekcjaOsi { typ: string; od: number; do: number; energia: number; swiatla?: { scena?: string; kolor?: string } }
export interface Os { bpm: number; takty: number; sekcje: SekcjaOsi[]; utwor?: { przesuniecieSek?: number } | null }
export function sekcjaOsi(os: Os | null, t: number): { typ: string; energia: number; kolor: string | null } | null {
  if (!os?.sekcje?.length || !(os.bpm > 0)) return null;
  const takt = Math.floor((t - (os.utwor?.przesuniecieSek ?? 0)) / ((60 / os.bpm) * 4));
  const s = os.sekcje.find((x) => takt >= x.od && takt < x.do) ?? (takt < os.sekcje[0].od ? os.sekcje[0] : os.sekcje[os.sekcje.length - 1]);
  return { typ: s.typ, energia: Math.max(0, Math.min(1, Number(s.energia) || 0)), kolor: s.swiatla?.kolor ?? null };
}

/** Kolor tekstu na tle barwy (czarny na jasnym, biały na ciemnym) — monogram musi być czytelny. */
export function kontrast(hex: string): '#000000' | '#ffffff' {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const lin = (c: number) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.4 ? '#000000' : '#ffffff';
}

/** Zawijanie napisu w kadrze: słowa w linie ≤ `max` znaków, najwyżej `linii`. */
export function zawin(tekst: string, max = 52, linii = 3): string[] {
  const out: string[] = [];
  let l = '';
  for (const w of String(tekst).split(/\s+/).filter(Boolean)) {
    if ((l ? `${l} ${w}` : w).length > max && l) { out.push(l); l = w; } else l = l ? `${l} ${w}` : w;
  }
  if (l) out.push(l);
  if (out.length > linii) { const reszta = out.slice(linii - 1).join(' '); out.length = linii - 1; out.push(reszta.length > max ? `${reszta.slice(0, max - 1)}…` : reszta); }
  return out;
}

/** 🩰 Występ z mostu (`/api/zebrra-taniec/:id/studio` → `wystepy`): fakty choreografii, klip i link. */
export interface Wystep {
  tancerz: string; utwor: { tytul: string; bpm: number; plik?: string | null };
  ocena: { wynik: number; takt: number; energia: number; roznorodnosc: number }; ranga: string;
  frazy: number; fraza: number | null; ruchow: number; ruchy: string[]; najmocniejszy: string | null; turnieje: string[];
  gameShow: { tytul: string | null; url: string | null } | null; klipUrl: string; link: string | null;
}
/** Turnieje Tanecznego Starcia (te same okresy co services/Choreografie.js). */
export const OKRESY_TANCA: Record<string, [string, string]> = {
  dzien: ['Taniec Dnia', 'Dance of the Day'], tydzien: ['Taniec Tygodnia', 'Dance of the Week'], miesiac: ['Taniec Miesiąca', 'Dance of the Month'],
  rok: ['Taniec Roku', 'Dance of the Year'], mistrzostwa: ['Mistrzostwa Świata', 'World Championship'],
};
export const nazwaOkresu = (o: string, en: boolean): string => OKRESY_TANCA[o]?.[en ? 1 : 0] ?? o;
/** Krótki zapis linku na ekranie (bez https://, www). Brak linku = nazwa gry, z której jest klip. */
export const linkNaEkranie = (link: string | null): string => (link ? `▶ ${link.replace(/^https?:\/\/(www\.)?/, '')}` : '🩰 Taneczne Starcie · Katedra OtakOS');
/** Belka „na żywo” w odcinku tanecznym: występ omawiany teraz. */
export const belkaTanca = (w: Wystep | undefined): string | null => (w ? `${w.tancerz} · ${w.ocena.wynik}/100 · ${w.ranga}` : null);
/** 🩰 Zaznaczanie występów do odcinka: kolejność wyboru = kolejność w odcinku, najwyżej `max`. */
export function przelaczWystep(lista: string[], id: string, max = 3): string[] {
  if (lista.includes(id)) return lista.filter((x) => x !== id);
  return lista.length >= max ? lista : [...lista, id];
}
