/**
 * 🪑 Ruchy na kanapie i w fotelu (Mame Leon Show; Suweren 2026-10-16: „postacie na kanapie mają siedzieć… siedzenie +
 * parę gestykulacji… do każdego modelu dozwolone ruchy… prościej”). CZYSTA logika (testy w testy/mameLeon.test.ts):
 *  · rola klipu NA SIEDZĄCO z nazwy (biblioteka Meshy: Chair_Sit_Idle_F, Sitting_Answering_Questions, Sitting_Clap…),
 *    przejścia („wstań”, „usiądź”) i leżenie odrzucone,
 *  · przydział automatyczny: siedzenie = pierwszy klip spoczynku na siedząco; mowa/okrzyk = najpierw gesty na siedząco,
 *    a gdy ich brak — zwykłe gesty mowy i radości (studio weźmie z nich tylko górę ciała),
 *  · podział kości riga: dół (biodra, nogi) zawsze z klipu siedzenia, góra (kręgosłup, ramiona, głowa) z gestu.
 */
export interface Przydzial { siedzi: string | null; mowi: string[]; okrzyk: string[] }
export type RolaSiedzaca = 'siedzi' | 'mowi' | 'okrzyk';

const bez = (n: string) => n.split('|').pop()!.toLowerCase();
/** Przejścia, leżenie, ćwiczenia — nie nadają się do siedzenia w studiu. */
export const czyPrzejscie = (nazwa: string): boolean => /transition|to_?sit|sit_?down|and_sit|sit_to|stand|situp|doze|drink|lie|dodge|tantrum|on_floor|look_back|walk_to|run_to/.test(bez(nazwa));
/** Rola klipu wykonywanego NA SIEDZĄCO (null = klip stojący albo nieprzydatny). */
export function rolaSiedzaca(nazwa: string): RolaSiedzaca | null {
  const n = bez(nazwa);
  if (!/sit|seat|chair/.test(n) || czyPrzejscie(nazwa)) return null;
  if (/clap|cheer|fist|shout|pump/.test(n)) return 'okrzyk';
  if (/answer|talk|finger|thumb|wag|hands_on_head|gesture|explain/.test(n)) return 'mowi';
  if (/idle|chair_sit|arms_crossed|cross_legged|sit_on|^sit$|sitting$/.test(n)) return 'siedzi';
  return null;
}
/** Gest stojący (gdy bryła nie ma gestów na siedząco): mowa i radość — weźmiemy tylko górę ciała. */
export function rolaGestu(nazwa: string): 'mowi' | 'okrzyk' | null {
  const n = bez(nazwa);
  if (czyPrzejscie(nazwa) || /walk|run|jump|dance|kick|punch|attack|roll|flip|spin|squat|groove|pop|hip_hop|stomp|death|hit/.test(n)) return null;
  if (/cheer|victory|clap|hooray|fist|happy|celebrat/.test(n)) return 'okrzyk';
  if (/talk|speak|explain|gesture|agree|wave|point|present|answer|heart|call/.test(n)) return 'mowi';
  return null;
}
/** Przydział z nazw klipów bryły; `zapisany` (przydział Suwerena w programie) wygrywa — tylko klipy, które bryła ma. */
export function przydzialRuchow(nazwy: string[], zapisany: Partial<Przydzial> | null = null): Przydzial & { auto: boolean } {
  const jest = (n: string | null | undefined) => !!n && nazwy.includes(n);
  if (zapisany && (jest(zapisany.siedzi) || zapisany.mowi?.some(jest) || zapisany.okrzyk?.some(jest))) {
    return { siedzi: jest(zapisany.siedzi) ? zapisany.siedzi! : null, mowi: (zapisany.mowi ?? []).filter(jest), okrzyk: (zapisany.okrzyk ?? []).filter(jest), auto: false };
  }
  const siedz = (r: RolaSiedzaca) => nazwy.filter((n) => rolaSiedzaca(n) === r);
  const stoj = (r: 'mowi' | 'okrzyk') => nazwy.filter((n) => rolaGestu(n) === r);
  const mowi = siedz('mowi'), okrzyk = siedz('okrzyk');
  return { siedzi: siedz('siedzi')[0] ?? null, mowi: (mowi.length ? mowi : stoj('mowi')).slice(0, 6), okrzyk: (okrzyk.length ? okrzyk : stoj('okrzyk')).slice(0, 4), auto: true };
}
/** Ścieżka animacji three.js („Spine01.quaternion”) → czy to GÓRA ciała (bierze gest), czy dół (zostaje siedzenie). */
export function czyGorna(sciezka: string): boolean {
  const kosc = sciezka.split('.')[0].split(/[/|:]/).pop()!.toLowerCase();
  if (/hips|upleg|leg|foot|toe|armature|char\d|root/.test(kosc)) return false;
  return /spine|neck|head|shoulder|arm|hand|finger|thumb|index|middle|ring|pinky|clav/.test(kosc);
}
