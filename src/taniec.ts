/**
 * 🩰 Zakładka „Taniec” w Studiu Zebrra Sports (Suweren 2026-10-16: kanał Zebrra Football → Zebrra Sports, „jedną z
 * dyscyplin jest taniec”). Droga: choreografie Tanecznego Starcia z nagraniem (1–3) → prowadzący + 0–3 współprowadzących
 * → most (`/api/zebrra-taniec`, services/ZebrraTaniec.js) pisze scenariusz TYLKO z faktów (ocena mostu, ranga, ruchy,
 * turnieje, odcinek TeO Game Show) → 🎥 nagranie w Studiu (klip występu na ekranie LED) → Kronikarz → ✓ w Izbie.
 * Głosy prowadzących = te same Głosy Stada co w Golu Dnia (🗣️ w zakładce ⚽). DOM elementami, bez wstrzykiwania HTML.
 */
import { el, przelaczWspol, wspolOdcinka } from './golDnia';
import { nazwaOkresu, przelaczWystep } from './plan';

interface Wystep { tancerz: string; utwor: { tytul: string; bpm: number }; ocena: { wynik: number; takt: number; energia: number; roznorodnosc: number }; ranga: string; ruchow: number; frazy: number; turnieje: string[]; gameShow: { tytul: string | null; url: string | null } | null }
interface ScenaWystepu { zapowiedz: string; ocena: string; ruchy: string }
interface Scenariusz { intro: string; wystepy: ScenaWystepu[]; outro: string }
interface Odcinek { id: string; stan: string; powod: string | null; narrator: string; wspolprowadzacy: string[]; jezyk: string; wystepy: Wystep[]; scenariusz: Scenariusz | null; plik: string | null; publikacja: { id: string | null } | null; utworzono: string }
interface Choreo { id: string; nazwa: string; mini: { nazwa: string }; utwor: { tytul: string; bpm?: number }; ocena: { wynik: number } | null; zNagraniem: boolean; zmieniono: string }
interface Narrator { imie: string; emoji: string; temperament: string; rola?: string }
interface Stan { odcinki: Odcinek[]; choreografie: Choreo[]; narratorzy: Record<string, Narrator>; jezyki: Record<string, string>; maxWystepow: number; maxWspol: number }

const STANY: Record<string, string> = { robi: '⟳ scenariusz się pisze', studio: '🎥 czeka na nagranie w Studiu', nagrany: '✓ nagrany', do_akceptacji: '✓ nagrany · opis Kronikarza → ✓ w Izbie', blad: '✕ błąd' };


async function api<T>(u: string, init?: RequestInit): Promise<T> {
  const r = await fetch(u, { headers: { 'Content-Type': 'application/json' }, ...init });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) throw new Error(d.message || (r.status === 404 ? 'Most nie zna tej trasy — zrestartuj most po aktualizacji (🩰 Zebrra Taniec).' : `HTTP ${r.status}`));
  return d as T;
}

export function utworzZakladkeTanca(pole: HTMLElement, { doStudia, komunikat }: { doStudia: (id: string) => void; komunikat: (t: string, blad?: boolean) => void }) {
  const S = { stan: null as Stan | null, wybrane: [] as string[], narrator: 'zebra', wspol: [] as string[], jezyk: 'en', edycja: null as { id: string; sc: Scenariusz } | null, odswiez: 0 };
  let widoczna = false;
  try { const z = JSON.parse(localStorage.getItem('zebrra_taniec') ?? '{}'); if (z.narrator) S.narrator = z.narrator; if (Array.isArray(z.wspol)) S.wspol = z.wspol; if (z.jezyk) S.jezyk = z.jezyk; } catch { /* bez pamięci */ }
  const zapamietaj = () => { try { localStorage.setItem('zebrra_taniec', JSON.stringify({ narrator: S.narrator, wspol: S.wspol, jezyk: S.jezyk })); } catch { /* bez pamięci */ } };
  const imie = (k: string) => { const n = S.stan?.narratorzy[k]; return n ? `${n.emoji} ${n.imie}` : k; };

  async function wczytaj(): Promise<void> {
    S.stan = await api<Stan>('/api/zebrra-taniec');
    S.wybrane = S.wybrane.filter((id) => S.stan!.choreografie.some((c) => c.id === id && c.zNagraniem));
    rysuj();
    window.clearTimeout(S.odswiez);
    if (widoczna && S.stan.odcinki.some((o) => o.stan === 'robi')) S.odswiez = window.setTimeout(() => void wczytaj().catch(() => {}), 8000);
  }

  async function utworz(): Promise<void> {
    try {
      const d = await api<{ odcinek: Odcinek }>('/api/zebrra-taniec', { method: 'POST', body: JSON.stringify({ wystepy: S.wybrane, narrator: S.narrator, wspolprowadzacy: S.wspol, jezyk: S.jezyk }) });
      komunikat(`🩰 Odcinek ${d.odcinek.id} ruszył — ${imie(d.odcinek.narrator)} pisze scenariusz z faktów (model Katedry, chwila).`);
      S.wybrane = [];
      await wczytaj();
    } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
  }

  async function akcja(o: Odcinek, co: 'ponow' | 'usun' | 'zapisz'): Promise<void> {
    try {
      if (co === 'ponow') await api(`/api/zebrra-taniec/${o.id}/ponow`, { method: 'POST' });
      if (co === 'usun') { if (!confirm('Usunąć ten odcinek tańca? (nagranie w Montażowni zostaje)')) return; await api(`/api/zebrra-taniec/${o.id}`, { method: 'DELETE' }); }
      if (co === 'zapisz' && S.edycja) { await api(`/api/zebrra-taniec/${o.id}/scenariusz`, { method: 'PUT', body: JSON.stringify({ scenariusz: S.edycja.sc }) }); S.edycja = null; komunikat('✎ Scenariusz poprawiony — nagraj odcinek jeszcze raz.'); }
      await wczytaj();
    } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
  }

  function edytor(o: Odcinek): HTMLElement {
    const sc = S.edycja!.sc;
    const pole_ = (et: string, get: () => string, set: (v: string) => void) => el('label', {}, et, el('textarea', { rows: 2, value: get(), oninput: (e: Event) => set((e.target as HTMLTextAreaElement).value) }));
    return el('div', { class: 'edycja' },
      pole_('INTRO', () => sc.intro, (v) => { sc.intro = v; }),
      sc.wystepy.flatMap((w, i) => [pole_(`WYSTĘP ${i + 1}`, () => w.zapowiedz, (v) => { w.zapowiedz = v; }), pole_(`OCENA ${i + 1}`, () => w.ocena, (v) => { w.ocena = v; }), pole_(`RUCHY ${i + 1}`, () => w.ruchy, (v) => { w.ruchy = v; })]),
      pole_('OUTRO', () => sc.outro, (v) => { sc.outro = v; }),
      el('div', { class: 'rzad' }, el('button', { class: 'przycisk glowny maly', onclick: () => void akcja(o, 'zapisz') }, '💾 Zapisz poprawkę'), el('button', { class: 'przycisk maly', onclick: () => { S.edycja = null; rysuj(); } }, 'Anuluj')),
      el('small', {}, 'Twoje słowo jest faktem — most nie sprawdza liczb w Twojej poprawce. Stare nagranie odpada.'));
  }

  function karta(o: Odcinek): HTMLElement {
    const en = o.jezyk === 'en';
    return el('div', { class: 'odcinek' },
      el('div', { class: 'odcinekGlowa' }, el('b', {}, `🩰 ${o.wystepy.map((w) => `${w.tancerz} ${w.ocena.wynik}/100`).join(' · ')}`), el('code', {}, `${o.id} · ${o.jezyk}`)),
      el('div', {}, `${[o.narrator, ...wspolOdcinka(o)].map(imie).join(' & ')} · ${STANY[o.stan] ?? o.stan}`),
      o.powod ? el('div', { class: 'blad' }, o.powod) : null,
      el('div', { class: 'scenariusz' }, o.wystepy.map((w) => el('div', {}, `♪ „${w.utwor.tytul}” ${w.utwor.bpm} BPM · ranga ${w.ranga}${w.turnieje.length ? ` · 🏆 ${w.turnieje.map((t) => nazwaOkresu(t, en)).join(', ')}` : ''}`,
        w.gameShow?.url ? el('span', {}, ' · ', el('a', { href: w.gameShow.url, target: '_blank', rel: 'noopener' }, '🎪 Game Show')) : ''))),
      o.scenariusz && S.edycja?.id !== o.id ? el('details', {}, el('summary', {}, '📜 scenariusz'), el('div', { class: 'scenariusz' },
        el('div', {}, `INTRO: ${o.scenariusz.intro}`), o.scenariusz.wystepy.flatMap((w, i) => [el('div', {}, `WYSTĘP ${i + 1}: ${w.zapowiedz}`), el('div', {}, `OCENA ${i + 1}: ${w.ocena}`), el('div', {}, `RUCHY ${i + 1}: ${w.ruchy}`)]), el('div', {}, `OUTRO: ${o.scenariusz.outro}`))) : null,
      S.edycja?.id === o.id ? edytor(o) : null,
      o.plik ? el('video', { class: 'wideo', controls: true, preload: 'none', src: `/api/zebrra-taniec/${o.id}/wideo` }) : null,
      el('div', { class: 'rzad' },
        o.scenariusz ? el('button', { class: 'przycisk glowny maly', onclick: () => doStudia(o.id) }, '🎥 Nagraj w Studiu') : null,
        o.scenariusz && S.edycja?.id !== o.id ? el('button', { class: 'przycisk maly', onclick: () => { S.edycja = { id: o.id, sc: JSON.parse(JSON.stringify(o.scenariusz)) }; rysuj(); } }, '✎ popraw') : null,
        o.stan !== 'robi' ? el('button', { class: 'przycisk maly', onclick: () => void akcja(o, 'ponow') }, '↻ nowy scenariusz') : null,
        el('button', { class: 'przycisk maly usun', onclick: () => void akcja(o, 'usun') }, '🗑')));
  }

  function rysuj(): void {
    const st = S.stan;
    if (!st) { pole.replaceChildren(el('div', { class: 'info' }, '⟳ wczytuję…')); return; }
    const prowadzacy = Object.entries(st.narratorzy);
    const zNagraniem = st.choreografie.filter((c) => c.zNagraniem);
    pole.replaceChildren(
      el('p', { class: 'pod' }, 'Prowadzący komentują występy z 💃 Tanecznego Starcia: ocena mostu (takt, energia, różnorodność), ranga, ruchy z riga, turnieje (Taniec Dnia… Mistrzostwa Świata). Ekran LED gra nagranie występu; link prowadzi do odcinka 🎪 TeO Game Show, gdy jest na YouTube. Scenariusz tylko z faktów — liczba spoza nich = odrzucony.'),
      el('h3', {}, `1. Występy (1–${st.maxWystepow}, z nagraniem 🎥)`),
      zNagraniem.length ? el('div', { class: 'mecze' }, zNagraniem.map((c) => el('button', { class: `mecz${S.wybrane.includes(c.id) ? ' wybrany' : ''}`, onclick: () => { S.wybrane = przelaczWystep(S.wybrane, c.id, st.maxWystepow); rysuj(); } },
        `${S.wybrane.includes(c.id) ? `${S.wybrane.indexOf(c.id) + 1}. ` : ''}${c.mini.nazwa} · ${c.ocena?.wynik ?? '?'}/100`, el('br'), el('small', {}, `„${c.utwor.tytul}” · ${new Date(c.zmieniono).toLocaleDateString()}`))))
        : el('div', { class: 'ostrzezenie' }, `Żadna choreografia nie ma nagrania (${st.choreografie.length} bez) — nagraj występ w 💃 Tanecznym Starciu (🎥), wtedy pojawi się tutaj.`),
      el('h3', {}, '2. Skład'),
      el('div', { class: 'rzad' }, el('label', { class: 'inline' }, 'Prowadzi: '),
        el('select', { onchange: (e: Event) => { S.narrator = (e.target as HTMLSelectElement).value; S.wspol = S.wspol.filter((k) => k !== S.narrator); zapamietaj(); rysuj(); } },
          prowadzacy.map(([k]) => el('option', { value: k, selected: k === S.narrator }, `${imie(k)}${st.narratorzy[k].rola === 'prowadzacy' ? ' ★' : ''}`))),
        el('label', { class: 'inline' }, ' Język: '),
        el('select', { onchange: (e: Event) => { S.jezyk = (e.target as HTMLSelectElement).value; zapamietaj(); } }, Object.entries(st.jezyki).map(([k, v]) => el('option', { value: k, selected: k === S.jezyk }, v)))),
      el('div', { class: 'rzad' }, el('small', {}, `Współprowadzący (0–${st.maxWspol}, oceniają i opisują ruchy po kolei): `),
        prowadzacy.filter(([k]) => k !== S.narrator).map(([k]) => el('button', { class: `chip${S.wspol.includes(k) ? ' wybrany' : ''}`, onclick: () => { S.wspol = przelaczWspol(S.wspol, k, S.narrator, st.maxWspol); zapamietaj(); rysuj(); } }, imie(k)))),
      el('button', { class: 'przycisk glowny', disabled: !S.wybrane.length, onclick: () => void utworz() }, `🩰 Zrób odcinek (${S.wybrane.length})`),
      el('h3', {}, `Odcinki tańca (${st.odcinki.length})`),
      ...(st.odcinki.length ? st.odcinki.map(karta) : [el('small', {}, 'Jeszcze żadnego.')]),
    );
  }

  return {
    async pokaz() { widoczna = true; rysuj(); await wczytaj().catch((e) => { pole.replaceChildren(el('div', { class: 'blad' }, `⚠ ${(e as Error).message}`)); }); },
    ukryj() { widoczna = false; window.clearTimeout(S.odswiez); },
  };
}
