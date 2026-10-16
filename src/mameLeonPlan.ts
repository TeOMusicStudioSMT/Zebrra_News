/**
 * 🦎 Plan odcinka Mame Leon Show — CZYSTA logika (bez three.js i DOM, testy w testy/mameLeon.test.ts).
 * Most (`GET /api/mame-leon/:id/studio`, services/MameLeonShow.js) oddaje kwestie rozmowy: kto mówi (gospodarz
 * `kameleon` albo gość `g1`…`g3`), tekst, barwę głosu i nastrój gospodarza. Tu powstaje oś: kiedy kto mówi, gdzie siedzi,
 * na kogo patrzy kamera i jaki kolor ma skóra kameleona.
 */
import { czasBezGlosu } from './plan.ts';

export interface KwestiaRozmowy { nr: number; typ: 'host' | 'gosc'; kto: string; imie: string; glos: string; nastroj: string | null; tekst: string }
export interface Nastroj { pl: string; en: string; kolor: string }
export interface KrokRozmowy { k: KwestiaRozmowy; od: number; do: number; mowa: number }

/** Miejsca gości na kanapie (x w metrach, kanapa po prawej od biurka): jeden w środku, dwóch i trzech równo. */
export function miejscaKanapy(ilu: number, srodek = 1.55, szer = 2.1): number[] {
  if (ilu <= 1) return [srodek];
  const krok = szer / ilu;
  return Array.from({ length: Math.min(ilu, 3) }, (_, i) => Math.round((srodek - szer / 2 + krok * (i + 0.5)) * 1000) / 1000);
}

/** Oś rozmowy: `mowa[nr]` = sekundy głosu (null = napis), krótka przerwa przy zmianie mówcy, dłuższa przed zamknięciem. */
export function harmonogramRozmowy(kwestie: KwestiaRozmowy[], mowa: Record<number, number | null>, { wstep = 2.5, przerwa = 0.35, zmiana = 0.6, koniec = 3 } = {}): { kroki: KrokRozmowy[]; dlugosc: number } {
  let t = wstep;
  const kroki: KrokRozmowy[] = [];
  kwestie.forEach((k, i) => {
    const m = mowa[k.nr];
    const d = m && m > 0 ? m : czasBezGlosu(k.tekst);
    kroki.push({ k, od: t, do: t + d, mowa: m && m > 0 ? m : 0 });
    const nast = kwestie[i + 1];
    t += d + (!nast ? 0 : nast.kto !== k.kto ? zmiana : przerwa);
  });
  return { kroki, dlugosc: Math.round((t + koniec) * 100) / 100 };
}

/** Krok trwający w chwili `t` (albo ostatni zakończony). */
export function krokRozmowyW(kroki: KrokRozmowy[], t: number): { krok: KrokRozmowy | null; mowi: boolean } {
  let ost: KrokRozmowy | null = null;
  for (const k of kroki) { if (k.od <= t) ost = k; else break; }
  return { krok: ost, mowi: !!ost && t < ost.do };
}

/**
 * Barwa skóry Mame Leona w chwili `t`: nastrój jego ostatniej (albo bieżącej) kwestii; przed pierwszą — `cieply`.
 * Goście nie zmieniają mu barwy — kameleon reaguje SWOIM nastrojem.
 */
export function nastrojW(kroki: KrokRozmowy[], t: number): string {
  let n = 'cieply';
  for (const k of kroki) { if (k.od > t) break; if (k.k.kto === 'kameleon' && k.k.nastroj) n = k.k.nastroj; }
  return n;
}

/** Plan kamery: otwarcie i zamknięcie — ogólny; mówi gospodarz — na niego; mówi gość — na gościa; cisza — dwa ujęcia. */
export function planKamery(kroki: KrokRozmowy[], t: number): { plan: 'ogolny' | 'gospodarz' | 'gosc'; kto: string | null } {
  const { krok, mowi } = krokRozmowyW(kroki, t);
  if (!krok || krok === kroki[0] && t < krok.od + 1.2 || krok === kroki[kroki.length - 1] && !mowi) return { plan: 'ogolny', kto: null };
  if (krok.k.kto === 'kameleon') return { plan: 'gospodarz', kto: 'kameleon' };
  return { plan: 'gosc', kto: krok.k.kto };
}

/** Płynne przejście koloru #rrggbb → #rrggbb (t 0–1) — skóra kameleona nie przeskakuje, tylko przelewa się. */
export function mieszajKolor(a: string, b: string, t: number): string {
  const p = (h: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(h); const n = m ? parseInt(m[1], 16) : 0x22c55e; return [n >> 16, (n >> 8) & 255, n & 255]; };
  const x = p(a), y = p(b), k = Math.max(0, Math.min(1, t));
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}
