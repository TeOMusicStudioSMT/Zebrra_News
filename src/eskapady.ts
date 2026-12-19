/**
 * 🎬 Zakładka „Eskapady” w Studiu Zebrra — Studio Eskapad AI, etap R2 (Suweren 2026-12-16).
 * Paczki z gry RooM Companion (R1: 🔴 Nagraj eskapadę → nagranie.webm + events.json w moście) → prowadzący + 0–2
 * współprowadzących → most (`/api/eskapady-zebra`, services/EskapadyZebra.js): komentarz TYLKO z faktów biegu, głosy
 * stada, montaż z bloków → filmy 16:9 (YouTube / X) i 9:16 (TikTok / Shorts / Reels). Pełne nagranie (K2b) → publikacja stada → ✓ w Izbie → YouTube niepubliczny.
 * DOM elementami, bez wstrzykiwania HTML.
 */
import { el, przelaczWspol } from './golDnia';

interface Moment { t: number; krok: number | null; ruch: string; mysl: string; wynik: string; ok: boolean | null; postep: boolean; rodzaj: string }
interface Komentarz { intro: string; momenty: string[]; outro: string }
interface Film { nazwa: string; szer: number; wys: number; sekundy: number; opis: string }
interface Zebra { stan: string; etap: string | null; narrator: string; wspolprowadzacy: string[]; jezyk: string; momenty: Moment[]; komentarz: Komentarz | null; filmy: Record<string, Film> | null; powod: string | null; uwaga: string | null; glosow?: number; plan?: { bloki: number; sekundy: number; nagranieS: number } }
interface Publikacja { id: string; etap: string; tytul: string | null; url?: string | null; blad: string | null }
interface Pelne { stan: string; nazwa?: string; sekundy?: number; dzwiekGry?: boolean; oprawa?: Record<string, unknown>; powod: string | null; publikacja: Publikacja | null }
/** 🌍 Seria PL i seria EN: osobne playlisty i osobna numeracja odcinków (most). */
interface Ustawienia { playlista: string | null; playlistaEn?: string | null; playlistaOgolna?: string | null }
interface Teostory { id: string; cenaEur: number; kadrow: number; wystawiono: string }
interface Paczka { id: string; stan: string; utworzono: string; pokoj: string; nazwaPokoju: string; model: string; silnik: string; cialo: string; jezyk: string; wynik?: { powod: string; kroki: number; odkrycia: number; dlugoscMs: number }; powod?: string; zebra?: Zebra; pelne?: Pelne; teostory?: Teostory; odcinek?: number; podejscie?: number; etap?: string; folder?: string | null }
interface Prowadzacy { id: string; imie: string; emoji: string }
/** 📁 Etap = podkatalog `_OtakOs_Wymiar/eskapady/<etap>/` (most przenosi odcinek sam, z faktów i stanu publikacji). */
interface Etap { katalog: string; nazwa: string }
interface Stan { prowadzacy: Prowadzacy[]; eskapady: Paczka[]; etapy?: Etap[] }

const MAX_WSPOL = 2;
const ETAPY: Record<string, string> = { czeka: '⏳ w kolejce', komentarz: '✍️ komentarz się pisze', glosy: '🗣️ głosy stada', montaz: '🎞️ montaż z bloków' };
const PUBLIKACJA: Record<string, string> = { przygotowuje: '✍️ Kronikarz pisze tytuł i opis', do_akceptacji: '📥 czeka na Twoje ✓ w Izbie', wysylanie: '⬆️ wysyła się (niepubliczny)', limit: '⏳ limit YouTube na dziś — ponowi sama', prywatna: '🔒 YouTube trzyma prywatnie — zmień widoczność w Studio', opublikowana: '✓ na YouTube (niepubliczny)', odrzucona: '✕ odrzucona', blad: '✕ błąd' };
const KONIEC: Record<string, string> = { koniec: 'bieg skończony', wyjscie: '🚪 wyszedł drzwiami', stop: '⏹ zatrzymany', limit: 'limit kroków' };

async function api<T>(u: string, init?: RequestInit): Promise<T> {
  const r = await fetch(u, { headers: { 'Content-Type': 'application/json' }, ...init });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) throw new Error(d.message || (r.status === 404 ? 'Most nie zna eskapad — zrestartuj most po aktualizacji (🎬 Studio Eskapad AI).' : `HTTP ${r.status}`));
  return d as T;
}

export function utworzZakladkeEskapad(pole: HTMLElement, { komunikat }: { komunikat: (t: string, blad?: boolean) => void }) {
  const S = { stan: null as Stan | null, narrator: 'zebra', wspol: [] as string[], jezyk: 'auto', edycja: null as { id: string; k: Komentarz } | null, odswiez: 0, etap: null as string | null };
  let widoczna = false;
  try { const z = JSON.parse(localStorage.getItem('zebrra_eskapady') ?? '{}'); if (z.narrator) S.narrator = z.narrator; if (Array.isArray(z.wspol)) S.wspol = z.wspol; if (z.jezyk) S.jezyk = z.jezyk; if (typeof z.etap === 'string') S.etap = z.etap; } catch { /* bez pamięci */ }
  const zapamietaj = () => { try { localStorage.setItem('zebrra_eskapady', JSON.stringify({ narrator: S.narrator, wspol: S.wspol, jezyk: S.jezyk, etap: S.etap })); } catch { /* bez pamięci */ } };
  const imie = (k: string) => { const p = S.stan?.prowadzacy.find((x) => x.id === k); return p ? `${p.emoji} ${p.imie}` : k; };

  let seria: Ustawienia = { playlista: null, playlistaEn: null };
  async function wczytaj(): Promise<void> {
    S.stan = await api<Stan>('/api/eskapady-zebra');
    seria = await api<Ustawienia>('/api/eskapady-zebra/ustawienia').catch(() => seria);   // starszy most bez trasy = bez playlisty
    if (!S.stan.prowadzacy.some((p) => p.id === S.narrator)) S.narrator = S.stan.prowadzacy[0]?.id ?? 'zebra';
    rysuj();
    window.clearTimeout(S.odswiez);
    if (widoczna && S.stan.eskapady.some((p) => p.zebra?.stan === 'robi' || p.pelne?.stan === 'robi' || ['przygotowuje', 'wysylanie'].includes(p.pelne?.publikacja?.etap ?? ''))) S.odswiez = window.setTimeout(() => void wczytaj().catch(() => {}), 5000);
  }

  async function zlec(p: Paczka): Promise<void> {
    try {
      await api(`/api/eskapady-zebra/${p.id}`, { method: 'POST', body: JSON.stringify({ narrator: S.narrator, wspolprowadzacy: S.wspol, ...(S.jezyk !== 'auto' ? { jezyk: S.jezyk } : {}) }) });
      komunikat(`🦓 ${imie(S.narrator)} komentuje „${p.nazwaPokoju || p.pokoj}” — komentarz z faktów, głosy stada i montaż 16:9 + 9:16 (chwila, model i ffmpeg na tej maszynie).`);
      await wczytaj();
    } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
  }

  async function pelne(p: Paczka): Promise<void> {
    try {
      await api(`/api/eskapady-zebra/${p.id}/pelne`, { method: 'POST', body: '{}' });
      komunikat(`🎞️ Pełne nagranie „${p.nazwaPokoju || p.pokoj}” się składa — cały bieg 16:9 z oprawą RooM (ffmpeg na tej maszynie).`);
      await wczytaj();
    } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
  }

  async function doYouTube(p: Paczka): Promise<void> {
    try {
      await api(`/api/eskapady-zebra/${p.id}/pelne/youtube`, { method: 'POST', body: '{}' });
      komunikat('📺 Kronikarz przygotował publikację — zatwierdź ją w Izbie (Hub → Impresariat albo StoL). Pójdzie jako NIEPUBLICZNA.');
      await wczytaj();
    } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
  }

  /** 🎟️ K2c: pozycja Wypożyczalni teostory.studio — Short za darmo, pełny bieg w Sali Kinowej za 0,99 € / 48 h. */
  async function naTeostory(p: Paczka): Promise<void> {
    if (!confirm(`Wystawić „${p.nazwaPokoju || p.pokoj}” PUBLICZNIE na teostory.studio?\n\nShort = darmowy zwiastun dla każdego, pełne nagranie w Sali Kinowej za 0,99 € / 48 h.`)) return;
    try {
      await api(`/api/eskapady-zebra/${p.id}/teostory`, { method: 'POST', body: '{}' });
      komunikat('🎟️ Eskapada wystawiona w Wypożyczalni teostory.studio — zwiastun za darmo, pełny bieg w Sali Kinowej.');
      await wczytaj();
    } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
  }

  function sekcjaPelnego(p: Paczka): HTMLElement | null {
    if (p.stan !== 'gotowa') return null;
    const n = p.pelne;
    const pub = n?.publikacja;
    return el('div', { class: 'scenariusz' },
      el('b', {}, `🎞️ Pełne nagranie (do wypożyczenia)${p.odcinek ? ` · odcinek #${p.odcinek}, podejście ${p.podejscie ?? 1}` : ''}`),
      !n ? el('div', {}, el('small', {}, 'Cały bieg bez cięć, 16:9, z oprawą RooM. Idzie na YouTube jako film NIEPUBLICZNY — po Twoim ✓ w Izbie.')) : null,
      n?.stan === 'robi' ? el('div', {}, '⟳ składa się…') : null,
      n?.stan === 'blad' ? el('div', { class: 'blad' }, n.powod ?? 'błąd') : null,
      n?.stan === 'gotowe' ? el('div', {},
        el('small', {}, `${Math.round(n.sekundy ?? 0)} s${n.dzwiekGry ? '' : ' · nagranie gry było bez dźwięku (cisza)'}`), el('br'),
        el('video', { class: 'wideo', controls: true, preload: 'none', src: `/api/eskapady-zebra/${p.id}/pelne/film`, style: 'max-width:420px' })) : null,
      pub ? el('div', {}, `📺 ${pub.tytul ? `„${pub.tytul}” · ` : ''}${PUBLIKACJA[pub.etap] ?? pub.etap}`, pub.url ? el('span', {}, ' · ', el('a', { href: pub.url, target: '_blank', rel: 'noopener' }, pub.url)) : null) : null,
      pub?.blad ? el('div', { class: 'blad' }, pub.blad) : null,
      p.teostory ? el('div', {}, `🎟️ Na teostory.studio: ${p.teostory.id} · ${p.teostory.cenaEur} € / 48 h · zwiastun za darmo`) : null,
      el('div', { class: 'rzad' },
        n?.stan !== 'robi' && p.zebra?.stan !== 'robi' ? el('button', { class: 'przycisk maly', onclick: () => void pelne(p) }, n?.stan === 'gotowe' ? '↻ Złóż pełne od nowa' : '🎞️ Zrób pełne nagranie') : null,
        n?.stan === 'gotowe' && (!pub || ['odrzucona', 'blad'].includes(pub.etap)) ? el('button', { class: 'przycisk glowny maly', onclick: () => void doYouTube(p) }, '📺 Do YouTube (niepubliczny)') : null,
        pub?.url && p.zebra?.stan === 'gotowe' ? el('button', { class: 'przycisk glowny maly', onclick: () => void naTeostory(p) }, p.teostory ? '↻ Odśwież na teostory.studio' : '🎟️ Wystaw na teostory.studio') : null));
  }

  async function zapisz(p: Paczka): Promise<void> {
    if (!S.edycja) return;
    try {
      await api(`/api/eskapady-zebra/${p.id}/komentarz`, { method: 'PUT', body: JSON.stringify(S.edycja.k) });
      S.edycja = null;
      komunikat('✎ Komentarz poprawiony — głosy i montaż robią się od nowa.');
      await wczytaj();
    } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
  }

  function edytor(p: Paczka): HTMLElement {
    const k = S.edycja!.k;
    const pole_ = (et: string, get: () => string, set: (v: string) => void) => el('label', {}, et, el('textarea', { rows: 2, value: get(), oninput: (e: Event) => set((e.target as HTMLTextAreaElement).value) }));
    return el('div', { class: 'edycja' },
      pole_('INTRO', () => k.intro, (v) => { k.intro = v; }),
      k.momenty.map((_, i) => pole_(`MOMENT ${i + 1}`, () => k.momenty[i], (v) => { k.momenty[i] = v; })),
      pole_('OUTRO', () => k.outro, (v) => { k.outro = v; }),
      el('div', { class: 'rzad' }, el('button', { class: 'przycisk glowny maly', onclick: () => void zapisz(p) }, '💾 Zapisz i zmontuj od nowa'), el('button', { class: 'przycisk maly', onclick: () => { S.edycja = null; rysuj(); } }, 'Anuluj')),
      el('small', {}, 'Twoje słowo jest faktem — most nie sprawdza liczb w Twojej poprawce.'));
  }

  function karta(p: Paczka): HTMLElement {
    const z = p.zebra;
    const s = (ms?: number) => `${Math.round((ms ?? 0) / 1000)} s`;
    const opisStanu = p.stan !== 'gotowa' ? (p.stan === 'porzucona' ? '✕ porzucona — nagranie nie dotarło' : '⏺ jeszcze się nagrywa')
      : !z ? '✓ gotowa — czeka na komentarz' : z.stan === 'robi' ? `⟳ ${ETAPY[z.etap ?? ''] ?? 'robi się'}` : z.stan === 'gotowe' ? '✓ skomentowana i zmontowana' : '✕ błąd';
    return el('div', { class: 'odcinek' },
      el('div', { class: 'odcinekGlowa' }, el('b', {}, `🎬 ${p.nazwaPokoju || p.pokoj}`), el('code', {}, `${p.id.slice(4)} · ${p.jezyk}`)),
      p.etap && p.folder !== p.etap ? el('small', { class: 'ostrzezenie' }, `📁 jeszcze w ${p.folder || 'eskapady/'} — przeniosę do ${p.etap}, gdy plik odcinka nie będzie otwarty`) : null,
      el('div', {}, `${p.cialo || 'Towarzysz'} · ${p.model || p.silnik} · ${opisStanu}`),
      p.wynik ? el('small', {}, `${KONIEC[p.wynik.powod] ?? p.wynik.powod} · kroków ${p.wynik.kroki} · odkryć ${p.wynik.odkrycia} · nagranie ${s(p.wynik.dlugoscMs)}`) : null,
      p.powod ? el('div', { class: 'blad' }, p.powod) : null,
      z?.powod ? el('div', { class: 'blad' }, z.powod) : null,
      z?.uwaga ? el('div', { class: 'ostrzezenie' }, z.uwaga) : null,
      z ? el('div', {}, `${[z.narrator, ...z.wspolprowadzacy].map(imie).join(' & ')}${z.plan ? ` · bloki montażu: ${z.plan.bloki} · ${z.plan.nagranieS} s nagrania → ${z.plan.sekundy} s filmu · głosów ${z.glosow ?? 0}` : ''}`) : null,
      z?.komentarz && S.edycja?.id !== p.id ? el('details', {}, el('summary', {}, '📜 komentarz'), el('div', { class: 'scenariusz' },
        el('div', {}, `INTRO: ${z.komentarz.intro}`), z.komentarz.momenty.map((m, i) => el('div', {}, `MOMENT ${i + 1} (${Math.round((z.momenty[i]?.t ?? 0) / 1000)} s): ${m}`)), el('div', {}, `OUTRO: ${z.komentarz.outro}`))) : null,
      S.edycja?.id === p.id ? edytor(p) : null,
      z?.stan === 'gotowe' && z.filmy ? el('div', { class: 'rzad' }, Object.entries(z.filmy).map(([f, film]) => el('div', {},
        el('small', {}, `${f === 'pionowy' ? '📱 9:16' : '🖥️ 16:9'} · ${film.opis} · ${Math.round(film.sekundy)} s`), el('br'),
        el('video', { class: 'wideo', controls: true, preload: 'none', src: `/api/eskapady-zebra/${p.id}/film/${f}`, style: f === 'pionowy' ? 'max-height:360px' : 'max-width:420px' })))) : null,
      sekcjaPelnego(p),
      el('div', { class: 'rzad' },
        p.stan === 'gotowa' && z?.stan !== 'robi' && p.pelne?.stan !== 'robi' ? el('button', { class: 'przycisk glowny maly', onclick: () => void zlec(p) }, z ? '↻ Skomentuj od nowa' : `🦓 Skomentuj i zmontuj`) : null,
        z?.komentarz && z.stan !== 'robi' && S.edycja?.id !== p.id ? el('button', { class: 'przycisk maly', onclick: () => { S.edycja = { id: p.id, k: JSON.parse(JSON.stringify(z.komentarz)) }; rysuj(); } }, '✎ popraw komentarz') : null));
  }

  /** 📋 Playlista serii: numerowane odcinki (pełne nagrania) same trafiają tam po wysyłce na YouTube. */
  async function zapiszPlayliste(wartosc: string, pole: 'playlista' | 'playlistaEn' | 'playlistaOgolna' = 'playlista'): Promise<void> {
    try {
      seria = await api<Ustawienia>('/api/eskapady-zebra/ustawienia', { method: 'PUT', body: JSON.stringify({ [pole]: wartosc }) });
      const s = pole === 'playlistaEn' ? 'EN' : pole === 'playlistaOgolna' ? 'ogólna' : 'PL';
      komunikat(seria[pole] ? `📋 Playlista ${s} zapisana — kolejne odcinki trafią na nią same po wysyłce.` : `📋 Playlista ${s} zdjęta.`);
      rysuj();
    } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
  }

  /** 📁 Karty pogrupowane w kolejności produkcji (od najdalej zaawansowanych); chip etapu zawęża do jednej sekcji. */
  function sekcjeEtapow(st: Stan): HTMLElement[] {
    if (!st.etapy?.length) return st.eskapady.map(karta);
    const etapy = [...st.etapy].reverse().filter((e) => !S.etap || e.katalog === S.etap);
    return etapy.flatMap((e) => {
      const tu = st.eskapady.filter((p) => p.etap === e.katalog);
      return tu.length ? [el('h4', { class: 'etap' }, `${e.nazwa} (${tu.length}) · 📁 ${e.katalog}`), ...tu.map(karta)] : [];
    });
  }

  function rysuj(): void {
    const st = S.stan;
    if (!st) { pole.replaceChildren(el('div', { class: 'info' }, '⟳ wczytuję…')); return; }
    pole.replaceChildren(
      el('p', { class: 'pod' }, 'Eskapady to biegi Towarzysza AI nagrane w grze RooM Companion (🔴 w Trybie Obserwatora, gra sparowana z tą Katedrą). Jeden pokój = jeden odcinek. Prowadzący komentują TYLKO fakty z events.json (każda liczba spoza nich = odrzucony komentarz), głosy daje stado, a montaż wycina martwy czas (Towarzysz czeka na model) i składa 16:9 oraz 9:16. Pełne nagranie idzie przez Izbę na YouTube, a potem na teostory.studio.'),
      el('h3', {}, 'Skład'),
      el('div', { class: 'rzad' }, el('label', { class: 'inline' }, 'Prowadzi: '),
        el('select', { onchange: (e: Event) => { S.narrator = (e.target as HTMLSelectElement).value; S.wspol = S.wspol.filter((k) => k !== S.narrator); zapamietaj(); rysuj(); } },
          st.prowadzacy.map((p) => el('option', { value: p.id, selected: p.id === S.narrator }, `${p.emoji} ${p.imie}`))),
        el('label', { class: 'inline' }, ' Język: '),
        el('select', { onchange: (e: Event) => { S.jezyk = (e.target as HTMLSelectElement).value; zapamietaj(); } },
          [['auto', 'jak w grze'], ['pl', 'polski'], ['en', 'English']].map(([k, v]) => el('option', { value: k, selected: k === S.jezyk }, v)))),
      el('div', { class: 'rzad' }, el('small', {}, `Współprowadzący (0–${MAX_WSPOL}, momenty na zmianę): `),
        st.prowadzacy.filter((p) => p.id !== S.narrator).map((p) => el('button', { class: `chip${S.wspol.includes(p.id) ? ' wybrany' : ''}`, onclick: () => { S.wspol = przelaczWspol(S.wspol, p.id, S.narrator, MAX_WSPOL); zapamietaj(); rysuj(); } }, imie(p.id)))),
      el('h3', {}, '📋 Seria na YouTube'),
      ...(['playlista', 'playlistaEn', 'playlistaOgolna'] as const).flatMap((pole) => {
        const en = pole === 'playlistaEn', id = seria[pole] ?? null, pid = `playlista-serii-${pole}`;
        if (pole === 'playlistaOgolna') return [
          el('div', { class: 'rzad' },
            el('b', { style: 'min-width:34px' }, '🌐 Ogólna'),
            el('input', { id: pid, placeholder: 'https://www.youtube.com/playlist?list=PL…', value: id ? `https://www.youtube.com/playlist?list=${id}` : '', style: 'flex:1;min-width:280px' }),
            el('button', { class: 'przycisk maly', onclick: () => void zapiszPlayliste((document.getElementById(pid) as HTMLInputElement).value, pole) }, '💾 Zapisz')),
          el('small', {}, id ? '✓ Każdy odcinek, PL i EN, trafia też na tę playlistę (obok playlisty swojego języka).' : 'Bez playlisty ogólnej odcinki idą tylko na playlistę swojego języka.'),
        ];
        return [
          el('div', { class: 'rzad' },
            el('b', { style: 'min-width:34px' }, en ? '🇬🇧 EN' : '🇵🇱 PL'),
            el('input', { id: pid, placeholder: 'https://www.youtube.com/playlist?list=PL…', value: id ? `https://www.youtube.com/playlist?list=${id}` : '', style: 'flex:1;min-width:280px' }),
            el('button', { class: 'przycisk maly', onclick: () => void zapiszPlayliste((document.getElementById(pid) as HTMLInputElement).value, pole) }, '💾 Zapisz')),
          el('small', {}, id
            ? (en ? '✓ Odcinki EN: „AI Escapade #N · room · model · attempt K” — własna numeracja od 1, po ✓ w Izbie same trafiają na tę playlistę.'
              : '✓ Odcinki PL: „Eskapada AI #N · pokój · model · podejście K” — po ✓ w Izbie i wysyłce same trafiają na tę playlistę.')
            : (en ? 'Bez playlisty EN odcinki angielskie idą na kanał, ale na żadną listę (nie na polską). Utwórz playlistę na YouTube i wklej link.' : 'Bez playlisty odcinki idą na kanał, ale na żadną listę.')),
        ];
      }),
      el('h3', {}, `Eskapady (${st.eskapady.length})`),
      st.etapy?.length ? el('small', {}, '📁 Każdy odcinek leży w podkatalogu swojego etapu: _OtakOs_Wymiar/eskapady/<etap>/ — most przenosi go sam, gdy zmieni się etap (montaż, pełne nagranie, Izba, YouTube, teostory.studio).') : '',
      st.etapy?.length ? el('div', { class: 'rzad' }, st.etapy.map((e) => {
        const ile = st.eskapady.filter((p) => p.etap === e.katalog).length;
        return ile ? el('button', { class: `chip${S.etap === e.katalog ? ' wybrany' : ''}`, onclick: () => { S.etap = S.etap === e.katalog ? null : e.katalog; zapamietaj(); rysuj(); } }, `${e.nazwa} · ${ile}`) : null;
      })) : '',
      ...(st.eskapady.length ? sekcjeEtapow(st) : [el('div', { class: 'ostrzezenie' }, 'Jeszcze żadnej — w grze RooM Companion włącz Tryb Obserwatora (?towarzysz=1) i kliknij 🔴 Nagraj eskapadę.')]),
    );
  }

  return {
    async pokaz() { widoczna = true; rysuj(); await wczytaj().catch((e) => { pole.replaceChildren(el('div', { class: 'blad' }, `⚠ ${(e as Error).message}`)); }); },
    ukryj() { widoczna = false; window.clearTimeout(S.odswiez); },
  };
}
