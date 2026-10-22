/**
 * 🦎 Mame Leon Show — strona `mame-leon.html` apki Studia (most: services/MameLeonShow.js, `/api/mame-leon*`).
 *  1. nowy odcinek: temat + do 3 gości na kanapie (TeOgochi ze stada albo bryła z Assetów 3D) → most pisze rozmowę z faktów,
 *  2. ✎ poprawka rozmowy (linie „Imię [nastrój]: tekst”), ↻ nowa wersja, 🗑,
 *  3. studio: postacie (kameleon proceduralny albo bryła; goście — bryła albo stworek w barwie), głosy = Głosy Stada,
 *     podkład z biblioteki, 🔊 głosy → ▶ podgląd → 🎥 nagranie kadru → `POST /api/mame-leon/:id/studio` → mp4 → Kronikarz → ✓.
 * Skóra Mame Leona przelewa się w barwę nastroju jego kwestii. DOM budowany elementami (el), bez wstrzykiwania HTML.
 */
import { podepnijAutomat } from './automatWieczoru';
import { el } from './golDnia';
import { utworzDzwiek, type Utwor } from './dzwiek';
import { prowadzacyProceduralny, type Prowadzacy } from './prowadzacy';
import { krokUst, START_UST, type StanUst } from './usta';
import { kameleonProceduralny, type Kameleon } from './kameleon';
import { harmonogramRozmowy, krokRozmowyW, nastrojW, planKamery, type KrokRozmowy, type KwestiaRozmowy, type Nastroj } from './mameLeonPlan';
import { utworzScene } from './scenaMameLeon';
import { postacSiedzaca, type Siedzacy } from './siedzacy';
import type { Przydzial } from './ruchyKanapy';
import { STUDIA_ML, type StudioML } from './studioMameLeon';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
interface Gosc { rodzaj: 'teogochi' | 'bryla'; id: string; imie: string; dziedzina: string | null; xp: number | null; opis: string | null; glos: string; bryla: string | null }
interface Odcinek { id: string; stan: string; wieczor?: string; powod: string | null; temat: string; uwagi: string; jezyk: string; goscie: Gosc[]; rozmowa: { kto: string; tekst: string; nastroj?: string }[] | null; plik: string | null; utworzono: string; oprawa?: { start: string[]; end: string[] } | null; uwagaOprawy?: string | null }
interface Kandydat { id: string; imie: string; dziedzina: string | null; xp: number | null }
interface Stan { odcinki: Odcinek[]; kandydaci: Kandydat[]; gospodarz: { id: string; imie: string; emoji: string }; nastroje: Record<string, Nastroj>; jezyki: Record<string, string>; maxGosci: number }
interface AssetL { id: string; nazwa: string; stan?: string; tekstury?: boolean; ruchy?: { ruch: string; glb?: string | null }[] }
interface Glosy { katedra: { id: string; nazwa: string; przewod: string }[]; voicestudio: { zywe: boolean; profile: { id: string; nazwa: string }[] } }
interface WyborGoscia { rodzaj: 'teogochi' | 'bryla'; id: string; imie: string; glos: string }

const BARWY_GOSCI = ['#f472b6', '#38bdf8', '#facc15'];
const STANY: Record<string, string> = { robi: '⟳ rozmowa się pisze', studio: '🎥 czeka na nagranie', nagrany: '✓ nagrany', do_akceptacji: '✓ nagrany · opis Kronikarza → ✓ w Izbie', blad: '✕ błąd' };

async function api<T>(u: string, init?: RequestInit): Promise<T> {
  const r = await fetch(u, { headers: { 'Content-Type': 'application/json' }, ...init });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) throw new Error(d.message || (r.status === 404 ? 'Most nie zna Mame Leon Show — zrestartuj most po aktualizacji.' : `HTTP ${r.status}`));
  return d as T;
}
function komunikat(t: string, blad = false): void { const k = $('komunikat'); k.textContent = t; k.classList.toggle('blad', blad); }
const pamiec = { czytaj: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, pisz: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* bez pamięci */ } } };

const dzwiek = utworzDzwiek();
const scena = utworzScene($<HTMLCanvasElement>('kadr'));
const S = {
  stan: null as Stan | null, assety: [] as AssetL[], glosy: null as Glosy | null, glosyStada: {} as Record<string, { profil?: string; voicestudio?: string }>,
  ruchy: {} as Record<string, Partial<Przydzial>>, wybor: [] as WyborGoscia[], temat: '', uwagi: '', odcinek: null as Odcinek | null, kwestie: [] as KwestiaRozmowy[], edycja: null as string | null,
  gospodarz: null as Prowadzacy | null, kameleon: null as Kameleon | null, goscie: [] as Prowadzacy[], usta: new Map<string, StanUst>(),
  bufory: new Map<number, AudioBuffer | null>(), utwory: [] as Utwor[], podklad: null as AudioBuffer | null,
  gra: null as null | { t0: number; kroki: KrokRozmowy[]; dlugosc: number; nagrywa: boolean },
};
S.temat = pamiec.czytaj('mameleon_temat');
const nastroje = () => S.stan?.nastroje ?? {};
const kolorMowcy = (kto: string, nastroj: string | null) => (kto === 'kameleon' ? nastroje()[nastroj ?? 'cieply']?.kolor ?? '#22c55e' : BARWY_GOSCI[Number(kto.slice(1)) - 1] ?? '#f472b6');

// ── lista odcinków i formularz ──
async function wczytaj(wybierz: string | null = null): Promise<void> {
  S.stan = await api<Stan>('/api/mame-leon');
  rysujPanel();
  const chce = wybierz ?? S.odcinek?.id ?? new URLSearchParams(location.search).get('odcinek');
  const gotowe = S.stan.odcinki.filter((o) => o.rozmowa?.length);
  const cel = gotowe.find((o) => o.id === chce) ?? gotowe[0] ?? null;
  if (!gotowe.length) $('opis').textContent = S.stan.odcinki.some((o) => o.stan === 'robi') ? 'Rozmowa się pisze — lista odświeży się sama.' : 'Zrób pierwszy odcinek niżej: temat i goście na kanapie.';
  if (cel && (cel.id !== S.odcinek?.id || JSON.stringify(cel.rozmowa) !== JSON.stringify(S.odcinek?.rozmowa))) await wybierz_(cel.id);
  if (S.stan.odcinki.some((o) => o.stan === 'robi')) window.setTimeout(() => { if (!S.gra) void wczytaj().catch(() => {}); }, 8000);
}

function rysujPanel(): void {
  const st = S.stan!;
  const kandydatOpcje = (w: WyborGoscia) => [
    el('optgroup', { label: 'TeOgochi ze stada' }, st.kandydaci.map((k) => el('option', { value: `teogochi:${k.id}`, selected: w.rodzaj === 'teogochi' && w.id === k.id }, `${k.imie}${k.dziedzina ? ` · ${k.dziedzina}` : ''}`))),
    el('optgroup', { label: 'Bryły z Assetów 3D' }, S.assety.map((a) => el('option', { value: `bryla:${a.id}`, selected: w.rodzaj === 'bryla' && w.id === a.id }, `🗿 ${a.nazwa.slice(0, 50)}${a.tekstury ? ' ☁️' : ''}${a.ruchy?.length ? ' 🦴' : ''}`))),
  ];
  const glosyId = [...new Set(['aktor', ...st.kandydaci.map((k) => k.id)])];
  const formularz = el('div', { class: 'info' },
    el('label', {}, 'Temat rozmowy'), el('input', { id: 'temat', class: 'dlugie', placeholder: 'np. Jak stado uczy się tańczyć', value: S.temat, oninput: (e: Event) => { S.temat = (e.target as HTMLInputElement).value; } }),
    el('label', {}, 'Uwagi (opcjonalnie — fakty, które mogą paść)'), el('textarea', { id: 'uwagi', rows: 2, value: S.uwagi, oninput: (e: Event) => { S.uwagi = (e.target as HTMLTextAreaElement).value; } }),
    el('div', { class: 'rzad' }, el('label', { class: 'inline' }, 'Język: '), el('select', { id: 'jezyk' }, Object.entries(st.jezyki).map(([k, v]) => el('option', { value: k, selected: k === (pamiec.czytaj('mameleon_jezyk') || 'pl') }, v)))),
    el('label', {}, `🛋️ Goście na kanapie (1–${st.maxGosci})`),
    S.wybor.map((w, i) => el('div', { class: 'host' },
      el('select', { onchange: (e: Event) => { const [r, id] = (e.target as HTMLSelectElement).value.split(':'); const k = st.kandydaci.find((x) => x.id === id); S.wybor[i] = { rodzaj: r as WyborGoscia['rodzaj'], id, imie: k ? '' : S.wybor[i].imie, glos: r === 'teogochi' ? id : 'aktor' }; rysujPanel(); } }, kandydatOpcje(w)),
      el('div', { class: 'rzad' },
        el('input', { class: 'krotkie', placeholder: 'imię (puste = z karty)', value: w.imie, oninput: (e: Event) => { S.wybor[i].imie = (e.target as HTMLInputElement).value; } }),
        w.rodzaj === 'bryla' ? el('select', { title: 'Barwa głosu z Głosów Stada', onchange: (e: Event) => { S.wybor[i].glos = (e.target as HTMLSelectElement).value; } }, glosyId.map((g) => el('option', { value: g, selected: g === w.glos }, `🗣️ ${g}`))) : el('small', {}, `🗣️ głos: ${w.id}`),
        el('button', { class: 'przycisk maly usun', onclick: () => { S.wybor.splice(i, 1); rysujPanel(); } }, '✕')))),
    S.wybor.length < st.maxGosci ? el('button', { class: 'przycisk maly', onclick: () => { const k = st.kandydaci[0]; S.wybor.push(k ? { rodzaj: 'teogochi', id: k.id, imie: '', glos: k.id } : { rodzaj: 'bryla', id: S.assety[0]?.id ?? '', imie: '', glos: 'aktor' }); rysujPanel(); } }, '＋ gość') : null,
    el('div', {}, el('button', { class: 'przycisk glowny', disabled: !S.wybor.length, onclick: () => void utworz() }, '🦎 Zrób rozmowę')),
    el('small', {}, 'Rozmowa tylko z faktów: imię i dziedzina z karty TeOgochi, XP ze stada, opis bryły, Twój temat i uwagi. Liczba spoza nich = most odrzuca wersję.'));
  const lista = st.odcinki.map((o) => el('div', { class: `odcinek${o.id === S.odcinek?.id ? ' wybrany' : ''}` },
    el('div', { class: 'odcinekGlowa' }, el('b', {}, `🦎 ${o.temat}`), el('code', {}, `${o.id} · ${o.jezyk}`)),
    el('div', {}, `🛋️ ${o.goscie.map((g) => g.imie).join(', ')} · ${STANY[o.stan] ?? o.stan}`),
    o.powod ? el('div', { class: 'blad' }, o.powod) : null,
    o.plik ? el('small', {}, `🎬 oprawa: ${o.oprawa ? [...o.oprawa.start, '▶ odcinek', ...o.oprawa.end].join(' → ') : 'bez klocków'}${o.uwagaOprawy ? ` · ⚠ ${o.uwagaOprawy}` : ''}`) : null,
    S.edycja === o.id ? edytor(o) : null,
    o.plik ? el('video', { class: 'wideo', controls: true, preload: 'none', src: `/api/mame-leon/${o.id}/wideo` }) : null,
    el('div', { class: 'rzad' },
      o.rozmowa?.length ? el('button', { class: 'przycisk glowny maly', onclick: () => void wybierz_(o.id) }, '🎥 do studia') : null,
      o.rozmowa?.length && S.edycja !== o.id ? el('button', { class: 'przycisk maly', onclick: () => { S.edycja = o.id; rysujPanel(); } }, '✎ popraw') : null,
      o.plik ? el('button', { class: 'przycisk maly', title: 'Klocki z _OtakOs_Klocki/Klocki Mame Show (start/end) jeszcze raz — np. po dołożeniu nowych', onclick: () => void akcja(o, 'oprawa') }, '↻ oprawa') : null,
      o.stan !== 'robi' ? el('button', { class: 'przycisk maly', onclick: () => void akcja(o, 'ponow') }, '↻ nowa rozmowa') : null,
      el('button', { class: 'przycisk maly usun', onclick: () => void akcja(o, 'usun') }, '🗑'))));
  $('panelOdcinkow').replaceChildren(formularz, el('h3', {}, `Odcinki (${st.odcinki.length})`), ...lista);
}

/** ✎ Rozmowa jako tekst: „Imię [nastrój]: kwestia” — nastrój tylko u Mame Leona. */
function edytor(o: Odcinek): HTMLElement {
  const imie = (kto: string) => (kto === 'kameleon' ? 'Mame Leon' : o.goscie[Number(kto.slice(1)) - 1]?.imie ?? kto);
  const n = nastroje();
  const tekst = (o.rozmowa ?? []).map((k) => `${imie(k.kto)}${k.kto === 'kameleon' ? ` [${n[k.nastroj ?? 'cieply']?.pl ?? 'ciepły'}]` : ''}: ${k.tekst}`).join('\n');
  const pole = el('textarea', { rows: 12, value: tekst });
  const zapisz = async () => {
    const mapa = new Map<string, string>([['mame leon', 'kameleon'], ...o.goscie.map((g, i) => [g.imie.toLowerCase(), `g${i + 1}`] as [string, string])]);
    const nastr = (x: string) => Object.entries(n).find(([k, v]) => [k, v.pl, v.en].includes(x.toLowerCase().trim()))?.[0] ?? 'cieply';
    try {
      const kwestie = pole.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
        const m = /^([^:[\]]+?)\s*(?:\[([^\]]+)\])?\s*:\s*(.+)$/.exec(l);
        const kto = m ? mapa.get(m[1].toLowerCase().trim()) : null;
        if (!m || !kto) throw new Error(`Nie wiem, kto mówi: „${l.slice(0, 40)}”`);
        return kto === 'kameleon' ? { kto, tekst: m[3], nastroj: nastr(m[2] ?? '') } : { kto, tekst: m[3] };
      });
      await api(`/api/mame-leon/${o.id}/rozmowa`, { method: 'PUT', body: JSON.stringify({ kwestie }) });
      S.edycja = null; komunikat('✎ Rozmowa poprawiona — nagraj odcinek jeszcze raz.');
      await wczytaj(o.id);
    } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
  };
  return el('div', { class: 'edycja' }, pole, el('div', { class: 'rzad' }, el('button', { class: 'przycisk glowny maly', onclick: () => void zapisz() }, '💾 Zapisz'), el('button', { class: 'przycisk maly', onclick: () => { S.edycja = null; rysujPanel(); } }, 'Anuluj')),
    el('small', {}, `Nastroje Mame Leona: ${Object.values(n).map((v) => v.pl).join(', ')}. Twoje słowo jest faktem — liczb w poprawce most nie sprawdza.`));
}

async function utworz(): Promise<void> {
  const temat = S.temat.trim(), jezyk = $<HTMLSelectElement>('jezyk').value;
  pamiec.pisz('mameleon_temat', temat); pamiec.pisz('mameleon_jezyk', jezyk);
  try {
    const d = await api<{ odcinek: Odcinek }>('/api/mame-leon', { method: 'POST', body: JSON.stringify({ temat, jezyk, uwagi: S.uwagi, goscie: S.wybor }) });
    komunikat(`🦎 Odcinek ${d.odcinek.id} ruszył — Mame Leon pisze rozmowę na modelu Katedry (chwila).`);
    await wczytaj(d.odcinek.id);
  } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
}
async function akcja(o: Odcinek, co: 'ponow' | 'usun' | 'oprawa'): Promise<void> {
  try {
    if (co === 'oprawa') { komunikat('🎬 Nakładam klocki start/end…'); const d = await api<{ odcinek: Odcinek }>(`/api/mame-leon/${o.id}/oprawa`, { method: 'POST' }); komunikat(`🎬 Oprawa: ${d.odcinek.oprawa ? [...d.odcinek.oprawa.start, '▶', ...d.odcinek.oprawa.end].join(' → ') : 'bez klocków'}${d.odcinek.uwagaOprawy ? ` · ⚠ ${d.odcinek.uwagaOprawy}` : ''}`, !!d.odcinek.uwagaOprawy); }
    if (co === 'ponow') await api(`/api/mame-leon/${o.id}/ponow`, { method: 'POST' });
    if (co === 'usun') { if (!confirm('Usunąć odcinek? (nagranie w Montażowni zostaje)')) return; await api(`/api/mame-leon/${o.id}`, { method: 'DELETE' }); if (S.odcinek?.id === o.id) S.odcinek = null; }
    await wczytaj();
  } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
}

// ── studio: odcinek, postacie, głosy ──
async function wybierz_(id: string): Promise<void> {
  zatrzymaj();
  const d = await api<{ odcinek: Odcinek; kwestie: KwestiaRozmowy[] }>(`/api/mame-leon/${id}/studio`);
  S.odcinek = d.odcinek; S.kwestie = d.kwestie; S.bufory.clear();
  $('opis').textContent = `🦎 ${d.odcinek.temat} · 🛋️ ${d.odcinek.goscie.map((g) => g.imie).join(', ')} · ${d.kwestie.length} kwestii · ${d.odcinek.jezyk}`;
  await ustawPostacie();
  for (const b of ['glosy', 'podglad', 'nagraj']) $<HTMLButtonElement>(b).disabled = false;
  history.replaceState(null, '', `?odcinek=${id}`);
  rysujPanel();
}

/** Postać na siedząco: bryła (klip siedzenia z riga + gesty górą ciała, przydział z programu) albo postać zastępcza. */
async function postac(kto: string, asset: string | null, zapas: () => Prowadzacy): Promise<Prowadzacy> {
  const a = asset ? S.assety.find((x) => x.id === asset) : null;
  if (a) {
    try { return await postacSiedzaca(kto, `/api/assety3d/${a.id}/plik/model.glb`, (a.ruchy ?? []).filter((r) => r.glb).map((r) => `/api/assety3d/${a.id}/plik/${r.glb}`), S.ruchy[a.id] ?? null); }
    catch (e) { komunikat(`⚠ Bryła „${a.nazwa}” się nie wczytała (${(e as Error).message}) — postać zastępcza.`, true); }
  }
  return zapas();
}

const ROLE: Record<string, string> = { '': '—', siedzi: '🪑 siedzi', mowi: '🗣️ mówi', okrzyk: '🎉 radość' };
/** ✎ Ruchy bryły w programie: rola każdego klipu → na stałe w moście (`/api/mame-leon/ruchy/:bryla`). */
function edytorRuchow(asset: string, s: Siedzacy): HTMLElement {
  const rola = new Map<string, string>();
  if (s.przydzial.siedzi) rola.set(s.przydzial.siedzi, 'siedzi');
  for (const n of s.przydzial.mowi) rola.set(n, 'mowi');
  for (const n of s.przydzial.okrzyk) rola.set(n, 'okrzyk');
  const klipy = s.klipy.filter((n) => !/baselayer/i.test(n));
  const zapisz = async (przydzial: Przydzial | null) => {
    try {
      await api(`/api/mame-leon/ruchy/${asset}`, { method: 'PUT', body: JSON.stringify({ przydzial }) });
      if (przydzial) S.ruchy[asset] = przydzial; else delete S.ruchy[asset];
      komunikat(przydzial ? '🪑 Ruchy zapisane w programie na stałe.' : '🪑 Przydział zdjęty — studio dobiera ruchy samo.');
      await ustawPostacie();
    } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
  };
  return el('details', {}, el('summary', {}, '✎ ruchy w programie'),
    el('div', { class: 'ruchy' }, klipy.map((n) => el('div', { class: 'wiersz' }, el('span', { class: 'imieGlosu', title: n }, n.slice(0, 34)),
      el('select', { onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v === 'siedzi') for (const [k, r] of rola) if (r === 'siedzi') rola.delete(k); if (v) rola.set(n, v); else rola.delete(n); } },
        Object.entries(ROLE).map(([k, v]) => el('option', { value: k, selected: (rola.get(n) ?? '') === k }, v)))))),
    el('div', { class: 'rzad' },
      el('button', { class: 'przycisk glowny maly', onclick: () => void zapisz({ siedzi: [...rola].find(([, r]) => r === 'siedzi')?.[0] ?? null, mowi: [...rola].filter(([, r]) => r === 'mowi').map(([k]) => k), okrzyk: [...rola].filter(([, r]) => r === 'okrzyk').map(([k]) => k) }) }, '💾 Zapisz na stałe'),
      el('button', { class: 'przycisk maly', onclick: () => void zapisz(null) }, '↺ dobieraj same')),
    el('small', {}, 'Gesty mowy i radości grają tylko górą ciała — nogi zostają w siedzeniu, więc pasują też gesty stojące.'));
}

/** 🪑 Bryła bez klipu siedzenia: zestaw „kanapa” z Meshy (płatny — wycena i zgoda przed wysyłką). */
async function dograjKanape(a: AssetL): Promise<void> {
  try {
    const z = await api<{ akcje: { id: number; nazwa: string }[] }>(`/api/assety3d/chmura/${a.id}/zestaw/kanapa`);
    if (!z.akcje.length) { komunikat('Ta bryła ma już wszystkie ruchy kanapy.'); return; }
    const w = await api<{ zlecenie: unknown; kredyty: number; usdOkolo: number; saldo: number | null; wystarczy: boolean }>(`/api/assety3d/chmura/${a.id}/wycena`, { method: 'POST', body: JSON.stringify({ zlecenie: { rodzaj: 'akcje', akcje: z.akcje.map((x) => x.id) } }) });
    if (!confirm(`🪑 Ruchy kanapy z Meshy dla „${a.nazwa}”:\n${z.akcje.map((x) => `· ${x.nazwa}`).join('\n')}\n\nKoszt: ${w.kredyty} kredytów (≈ $${w.usdOkolo}), saldo: ${w.saldo ?? '?'}${w.wystarczy ? '' : ' — NIE WYSTARCZY'}.\nRig bryły idzie do Meshy. Zlecić?`)) return;
    const d = await api<{ zadanie: { id: string } }>(`/api/assety3d/chmura/${a.id}/zlec`, { method: 'POST', body: JSON.stringify({ zlecenie: w.zlecenie, zgodaKredyty: w.kredyty }) });
    komunikat(`🪑 Zlecone w Meshy (${w.kredyty} kr.) — czekam na ruchy (zwykle kilka minut)…`);
    for (let i = 0; i < 120; i++) {
      await new Promise((r) => setTimeout(r, 10_000));
      const s = await api<{ zadanie: { stan: string; blad: string | null; postep?: number } }>(`/api/assety3d/chmura/zadanie/${d.zadanie.id}`).catch(() => null);
      if (!s) continue;
      if (s.zadanie.stan === 'blad') { komunikat(`⚠ Meshy: ${s.zadanie.blad}`, true); return; }
      if (s.zadanie.stan === 'gotowe') {
        S.assety = await fetch('/api/assety3d').then((r) => r.json()).then((j) => (j.assety ?? []).filter((x: AssetL) => x.stan !== 'blad')).catch(() => S.assety);
        komunikat('🪑 Ruchy kanapy gotowe — postać siada.'); await ustawPostacie(); return;
      }
      komunikat(`🪑 Meshy liczy ruchy kanapy… ${s.zadanie.postep ?? 0}%`);
    }
  } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
}

/** Wybór bryły dla gospodarza i każdego gościa (zapamiętany); goście-bryły domyślnie swoją bryłą. Wszyscy SIEDZĄ. */
async function ustawPostacie(): Promise<void> {
  const o = S.odcinek!;
  const pole = $('postacie'); pole.replaceChildren();
  const wybor = (klucz: string, domyslna: string | null, etykieta: string, zapas: string) => {
    const sel = el('select', { onchange: () => { pamiec.pisz(klucz, sel.value || '-'); void ustawPostacie(); } },
      el('option', { value: '' }, zapas), S.assety.map((a) => el('option', { value: a.id }, `🗿 ${a.nazwa.slice(0, 50)}${a.ruchy?.length ? ` · ${a.ruchy.length} ruchów` : ''}`)));
    const zap = pamiec.czytaj(klucz);
    sel.value = zap === '-' ? '' : S.assety.some((a) => a.id === zap) ? zap : domyslna && S.assety.some((a) => a.id === domyslna) ? domyslna : '';
    const div = el('div', { class: 'host' }, el('b', {}, etykieta), sel);
    pole.append(div);
    return { sel, div };
  };
  /** Pod wyborem: jak postać się rusza, ✎ przydział ruchów albo 🪑 dograj kanapę. */
  const opis = (w: { sel: HTMLSelectElement; div: HTMLElement }, p: Prowadzacy) => {
    w.div.append(el('small', {}, p.opisRuchu));
    const a = S.assety.find((x) => x.id === w.sel.value);
    const s = p as Partial<Siedzacy>;
    if (!a || !s.klipy) return;
    if (s.siedzi === false) w.div.append(el('button', { class: 'przycisk maly', onclick: () => void dograjKanape(a) }, '🪑 dograj ruchy kanapy (Meshy, płatne)'));
    w.div.append(edytorRuchow(a.id, s as Siedzacy));
  };
  const wG = wybor('mameleon_bryla_kameleon', null, '🦎 Mame Leon', 'kameleon proceduralny (skóra w barwie nastroju)');
  const wGosci = o.goscie.map((g, i) => wybor(`mameleon_bryla_${g.rodzaj}_${g.id}`, g.bryla, `🛋️ ${g.imie}`, `stworek w barwie ${BARWY_GOSCI[i]}`));
  S.kameleon = null;
  S.gospodarz = await postac('kameleon', wG.sel.value || null, () => { const k = kameleonProceduralny('kameleon', { siedzi: true }); S.kameleon = k; return k; });
  opis(wG, S.gospodarz);
  scena.ustawGospodarza(S.gospodarz);
  S.goscie = [];
  for (const [i, g] of o.goscie.entries()) {
    const p = await postac(`g${i + 1}`, wGosci[i].sel.value || null, () => prowadzacyProceduralny(`g${i + 1}`, BARWY_GOSCI[i], { siedzi: true }));
    opis(wGosci[i], p); S.goscie.push(p);
  }
  scena.ustawGosci(S.goscie);
  S.usta = new Map(['kameleon', ...o.goscie.map((_, i) => `g${i + 1}`)].map((k) => [k, START_UST]));
  await rysujGlosy();
}

/** 🗣️ Barwy głosów (Głosy Stada): gospodarz `kameleon`, goście — ich id głosu. */
async function rysujGlosy(): Promise<void> {
  const o = S.odcinek!;
  S.glosy ??= await api<Glosy>('/api/glos/glosy').catch(() => null);
  S.glosyStada = await api<{ glosy: Record<string, { profil?: string; voicestudio?: string }> }>('/api/glos/stado').then((d) => d.glosy ?? {}).catch(() => ({}));
  const ids = [...new Map([['kameleon', 'Mame Leon'], ...o.goscie.map((g) => [g.glos, g.imie] as [string, string])]).entries()];
  const naW = (g?: { profil?: string; voicestudio?: string }) => (g?.voicestudio ? `voicestudio:${g.voicestudio}` : g?.profil ? `profil:${g.profil}` : '');
  $('glosyPole').replaceChildren(...ids.map(([id, kto]) => {
    const sel = el('select', {}, el('option', { value: '' }, 'domyślny tor Katedry'),
      S.glosy?.katedra.length ? el('optgroup', { label: 'Profile Katedry' }, S.glosy.katedra.map((p) => el('option', { value: `profil:${p.id}` }, `${p.nazwa} · ${p.przewod}`))) : null,
      S.glosy?.voicestudio.profile.length ? el('optgroup', { label: `VoiceStudio${S.glosy.voicestudio.zywe ? '' : ' (śpi)'}` }, S.glosy.voicestudio.profile.map((p) => el('option', { value: `voicestudio:${p.id}` }, p.nazwa))) : null);
    sel.value = naW(S.glosyStada[id]);
    sel.addEventListener('change', async () => {
      const v = sel.value;
      const glos = v.startsWith('voicestudio:') ? { voicestudio: v.slice(12) } : v.startsWith('profil:') ? { profil: v.slice(7) } : null;
      try { await api('/api/glos/stado', { method: 'PUT', body: JSON.stringify({ id, glos }) }); S.bufory.clear(); komunikat(`🗣️ ${kto}: barwa zapisana (Głosy Stada „${id}”).`); }
      catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
    });
    return el('div', { class: 'wiersz' }, el('span', { class: 'imieGlosu' }, `${kto} (${id})`), sel);
  }));
}

// ── podkład ──
async function wczytajUtwory(): Promise<void> {
  S.utwory = await dzwiek.utwory();
  const sel = $<HTMLSelectElement>('podklad');
  sel.replaceChildren(el('option', { value: '' }, '— bez podkładu —'), ...S.utwory.map((u) => el('option', { value: encodeURIComponent(u.plik) }, u.tytul)));
  const ost = pamiec.czytaj('mameleon_podklad');
  if (S.utwory.some((u) => encodeURIComponent(u.plik) === ost)) { sel.value = ost; await wybierzPodklad(ost); }
}
async function wybierzPodklad(v: string): Promise<void> {
  pamiec.pisz('mameleon_podklad', v); S.podklad = null;
  const u = S.utwory.find((x) => encodeURIComponent(x.plik) === v);
  if (!u) return;
  try { S.podklad = await dzwiek.dekoduj(u.url); } catch (e) { komunikat(`⚠ utwór nie zagrał: ${(e as Error).message}`, true); }
}

// ── głosy, odtwarzanie, nagranie ──
async function przygotujGlosy(): Promise<void> {
  const o = S.odcinek; if (!o) return;
  const bledy: string[] = [];
  for (const [i, k] of S.kwestie.entries()) {
    if (S.bufory.get(k.nr)) continue;   // padnięty głos (null) próbujemy jeszcze raz
    komunikat(`🔊 Głos ${i + 1}/${S.kwestie.length}: ${k.imie}… (pierwszy raz liczy silnik głosu Katedry)`);
    try { S.bufory.set(k.nr, await dzwiek.dekoduj(`/api/mame-leon/${o.id}/glos/${k.nr}`)); }
    catch (e) { S.bufory.set(k.nr, null); bledy.push(`${k.nr}: ${(e as Error).message}`); }
  }
  const brak = S.kwestie.filter((k) => !S.bufory.get(k.nr)).length;
  komunikat(brak ? `⚠ ${brak} z ${S.kwestie.length} kwestii bez głosu — pójdą napisem.\n${[...new Set(bledy)].slice(0, 3).join('\n')}` : `✓ Wszystkie głosy gotowe (${S.kwestie.length}).`, brak > 0);
}

let rec: MediaRecorder | null = null, kawalki: Blob[] = [], zerwane = false;
async function graj(nagrywaj: boolean, tylkoZGlosami = false): Promise<void> {
  if (!S.odcinek) return;
  zatrzymaj();
  await dzwiek.ctx.resume();
  await przygotujGlosy();
  if (tylkoZGlosami) {   // 🤖 automat: bez kompletu głosów nie nagrywa napisami — spróbuje znów (gotowe głosy most trzyma)
    const kw = S.kwestie;
    const brak = kw.filter((k) => !S.bufory.get(k.nr)).length;
    if (brak) throw new Error(`${brak} z ${kw.length} głosów nie gotowe (silnik głosu nie zdążył — karta zajęta?) — nagram, gdy będą wszystkie`);
  }
  const { kroki, dlugosc } = harmonogramRozmowy(S.kwestie, Object.fromEntries(S.kwestie.map((k) => [k.nr, S.bufory.get(k.nr)?.duration ?? null])));
  if (nagrywaj) {
    if (typeof MediaRecorder === 'undefined' || !scena.kadr.captureStream) { komunikat('⚠ Ta przeglądarka nie nagrywa płótna (MediaRecorder/captureStream).', true); return; }
    const typ = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
    rec = new MediaRecorder(new MediaStream([...scena.kadr.captureStream(30).getVideoTracks(), ...dzwiek.strumien().getAudioTracks()]), { mimeType: typ, videoBitsPerSecond: 7_000_000, audioBitsPerSecond: 192_000 });
    kawalki = []; zerwane = false;
    rec.ondataavailable = (e) => { if (e.data.size) kawalki.push(e.data); };
    rec.start(1000);
    $('rec').classList.remove('ukryty');
  }
  const t0 = dzwiek.ctx.currentTime + 0.4;
  for (const k of kroki) { const b = S.bufory.get(k.k.nr); if (b) dzwiek.glos(k.k.kto, b, t0 + k.od); }
  if (S.podklad) dzwiek.podklad(S.podklad, t0, t0 + dlugosc, kroki.filter((k) => k.mowa > 0).map((k) => [t0 + k.od, t0 + k.do]), { glosno: 0.3, cicho: 0.06 });
  S.gra = { t0, kroki, dlugosc, nagrywa: nagrywaj };
  $<HTMLButtonElement>('stop').disabled = false;
  komunikat(nagrywaj ? `🎥 Nagrywam odcinek (${Math.round(dlugosc)} s) — nie zamykaj karty.` : `▶ Podgląd (${Math.round(dlugosc)} s).`);
}
function zatrzymaj(): void {
  dzwiek.zatrzymaj();
  if (rec && rec.state !== 'inactive') { zerwane = true; rec.stop(); }
  rec = null; S.gra = null;
  $('rec').classList.add('ukryty');
  $<HTMLButtonElement>('stop').disabled = true;
}
async function koniec(): Promise<void> {
  const g = S.gra; if (!g) return;
  S.gra = null;
  $<HTMLButtonElement>('stop').disabled = true;
  if (!g.nagrywa || !rec) { komunikat('✓ Podgląd skończony.'); return; }
  const r = rec; rec = null;
  await new Promise<void>((ok) => { r.onstop = () => ok(); r.stop(); });
  $('rec').classList.add('ukryty');
  dzwiek.zatrzymaj();
  if (zerwane) { komunikat('⏹ Nagranie przerwane — nie poszło do mostu.', true); return; }
  const blob = new Blob(kawalki, { type: r.mimeType || 'video/webm' });
  window.__mameLeon = { ...(window.__mameLeon ?? {}), nagranieBajtow: blob.size };
  komunikat(`📤 Wysyłam nagranie (${(blob.size / 1e6).toFixed(1)} MB) do mostu…`);
  try {
    const d = await api<{ odcinek: Odcinek }>(`/api/mame-leon/${S.odcinek!.id}/studio`, { method: 'POST', headers: { 'Content-Type': (r.mimeType || 'video/webm').split(';')[0] }, body: blob });
    window.__mameLeon = { ...(window.__mameLeon ?? {}), wyslane: d.odcinek.plik };
    komunikat(`✓ Film w Montażowni: ${d.odcinek.plik?.split(/[\\/]/).pop() ?? '?'}\nKronikarz pisze opis — potem ✓ w Izbie.`);
    await wczytaj(d.odcinek.id);
  } catch (e) { komunikat(`⚠ Most nie przyjął nagrania: ${(e as Error).message}`, true); }
}

// ── pętla klatek (rAF, a gdy przeglądarka go wstrzyma — zapasowy zegar 30 kl./s) ──
let ostatnia = performance.now(), ostatniRaf = performance.now();
function klatka(zRaf: boolean): void {
  const teraz = performance.now();
  if (zRaf) ostatniRaf = teraz;
  const dt = Math.min(0.1, (teraz - ostatnia) / 1000);
  if (dt < 0.012 && !zRaf) return;
  if (S.gra?.nagrywa && dt >= 0.1 && teraz - ostatnia > 1200) { zatrzymaj(); komunikat('⚠ Klatki stanęły na dłużej niż 1,2 s — nagranie przerwane. Nagraj jeszcze raz przy otwartej karcie.', true); }
  ostatnia = teraz;
  const g = S.gra;
  let tt = 0, mowca: string | null = null, napis = null as { imie: string; kolor: string; tekst: string } | null, plan: ReturnType<typeof planKamery> = { plan: 'ogolny', kto: null };
  if (g) {
    tt = dzwiek.ctx.currentTime - g.t0;
    const { krok, mowi } = krokRozmowyW(g.kroki, tt);
    if (krok && mowi) mowca = krok.k.kto;
    if (krok && tt < krok.do + 0.3) napis = { imie: krok.k.imie, kolor: kolorMowcy(krok.k.kto, krok.k.nastroj), tekst: krok.k.tekst };
    plan = planKamery(g.kroki, tt);
    S.kameleon?.ustawBarwe(nastroje()[nastrojW(g.kroki, tt)]?.kolor ?? '#22c55e');
    $('czas').textContent = `${tt.toFixed(1)} / ${g.dlugosc.toFixed(0)} s`;
    if (tt > g.dlugosc) void koniec();
  } else S.kameleon?.ustawBarwe(nastroje().cieply?.kolor ?? '#22c55e');
  for (const [k, u] of S.usta) S.usta.set(k, krokUst(u, g ? dzwiek.amp(k) : 0, dt));
  scena.klatka(dt, { mowca, chwila: mowca ? 'mowi' : 'stoi', plan: plan.plan, kto: plan.kto, napis, temat: S.odcinek?.temat ?? '', energia: g ? 0.4 : 0.2 }, (k) => S.usta.get(k) ?? null);
  window.__mameLeon = { ...(window.__mameLeon ?? {}), t: tt, mowca, plan: plan.plan, gra: !!g, nagrywa: !!g?.nagrywa, odcinek: S.odcinek?.id ?? null, barwa: S.kameleon?.barwa() ?? null };
}
function petla(): void { klatka(true); requestAnimationFrame(petla); }
requestAnimationFrame(petla);
window.setInterval(() => { if (performance.now() - ostatniRaf > 100) klatka(false); }, 33);
declare global { interface Window { __mameLeon?: Record<string, unknown> } }

// 🌃 studio: scenografia Suwerena (domyślnie) albo 3D — wybór zapamiętany
{
  const sel = $<HTMLSelectElement>('studioRodzaj');
  for (const [k, v] of Object.entries(STUDIA_ML)) sel.append(new Option(v, k));
  const z = pamiec.czytaj('mameleon_studio');
  const r: StudioML = z in STUDIA_ML ? (z as StudioML) : 'obraz';
  sel.value = r; scena.ustawStudio(r);
  sel.addEventListener('change', () => { scena.ustawStudio(sel.value as StudioML); pamiec.pisz('mameleon_studio', sel.value); });
}
$('podklad').addEventListener('change', (e) => void wybierzPodklad((e.target as HTMLSelectElement).value));
$('glosy').addEventListener('click', () => void dzwiek.ctx.resume().then(przygotujGlosy));
$('podglad').addEventListener('click', () => void graj(false));
$('nagraj').addEventListener('click', () => void graj(true));
$('stop').addEventListener('click', () => { zatrzymaj(); komunikat('⏹ Zatrzymane.'); });
// 🌙 Wieczór Tańca: tancerz i choreograf na kanapie — odcinek z polem `wieczor` w stanie „studio” nagrywa się sam
podepnijAutomat({
  klucz: 'mameleon_automat_wieczoru', zajety: () => !!S.gra, przebudz: () => dzwiek.ctx.resume(),
  znajdz: async (pomin) => {
    const st = await api<Stan>('/api/mame-leon');
    const o = st.odcinki.find((x) => x.wieczor && x.stan === 'studio' && !x.plik && !pomin.has(x.id));
    return o ? { id: o.id, opis: `🦎 ${o.goscie.map((g) => g.imie).join(' + ')} na kanapie` } : null;
  },
  nagraj: async (id) => { await wybierz_(id); await graj(true, true); },
});
(async () => {
  S.assety = await fetch('/api/assety3d').then((r) => (r.ok ? r.json() : { assety: [] })).then((j) => (j.assety ?? []).filter((a: AssetL) => a.stan !== 'blad')).catch(() => []);
  S.ruchy = await api<{ ruchy: Record<string, Partial<Przydzial>> }>('/api/mame-leon/ruchy').then((d) => d.ruchy).catch(() => ({}));
  await wczytajUtwory().catch(() => {});
  await wczytaj();
})().catch((e) => { $('opis').textContent = `⚠ ${(e as Error).message}`; komunikat('Most Katedry nie odpowiada albo nie zna Mame Leon Show (restart mostu po aktualizacji).', true); });
