/**
 * 📰 Studio Zebrra News — strona `news.html` apki Studia (most: services/ZebrraNews.js, `/api/zebrra-news*`).
 *  · serwis dnia: „📰 Zbierz nagłówki i zrób serwis” (publiczne RSS → tematy dnia → scenariusz z faktów → ilustracje),
 *  · ustawienia: język, liczba newsów, skład (prowadzący + współprowadzący), ilustracje FLUX, 🤖 automat dnia (most),
 *  · studio: postacie (bryły z Assetów 3D — ten sam wybór co w Studiu Zebrra, `zebrra_bryla_<kto>` — albo proceduralne),
 *    głosy = Głosy Stada, podkład, ▶ podgląd, 🎥 nagranie → mp4 → oprawa „Klocki News” → Kronikarz → ✓ w Izbie,
 *  · 🤖 automat NAGRYWANIA w tej karcie: gdy włączony (jedno kliknięcie odblokowuje dźwięk), co minutę szuka gotowego
 *    serwisu z automatu i nagrywa go sam. Karta musi zostać otwarta (Pierścień trzyma ją w tle).
 */
import { el } from './golDnia';
import { utworzDzwiek, type Utwor } from './dzwiek';
import { prowadzacyProceduralny, prowadzacyZBryly, type Prowadzacy } from './prowadzacy';
import { krokUst, START_UST, type StanUst } from './usta';
import { harmonogramNews, krokNewsW, planNews, type KrokNews, type KwestiaNews, type NewsDnia } from './newsPlan';
import { utworzScene } from './scenaNews';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
interface Narrator { imie: string; imieEn?: string; emoji: string; rola?: string; kolor?: string | null }
interface Odcinek { id: string; stan: string; powod: string | null; dzien: string; auto: boolean; jezyk: string; narrator: string; wspolprowadzacy: string[]; newsy: NewsDnia[]; raport?: { nazwa: string; ok: boolean; blad?: string }[];
  scenariusz: { intro: string; newsy: string[]; outro: string } | null; plik: string | null; utworzono: string; oprawa?: { start: string[]; end: string[] } | null; uwagaOprawy?: string | null; uwagaObrazow?: string | null }
interface Ustawienia { auto: boolean; godzina: number; jezyk: string; narrator: string; wspolprowadzacy: string[]; ile: number; obrazy: boolean; wybor?: string; zrodla: { nazwa: string; url: string; region: string }[]; ostatniAuto: string | null }
interface Stan { odcinki: Odcinek[]; ustawienia: Ustawienia; jezyki: Record<string, string>; narratorzy: Record<string, Narrator>; minNewsow: number; maxNewsow: number; maxWspol: number }
interface AssetL { id: string; nazwa: string; stan?: string; ruchy?: { ruch: string; glb?: string | null }[] }

const KOLORY: Record<string, string> = { zebra: '#f5f5f5', lew: '#f59e0b', lampart: '#eab308', pilkarka: '#22c55e', krolik: '#f9a8d4', byk: '#ef4444', sowa: '#60a5fa' };
const STANY: Record<string, string> = { robi: '⟳ zbiera i pisze', studio: '🎥 czeka na nagranie', nagrany: '✓ nagrany', do_akceptacji: '✓ nagrany · opis Kronikarza → ✓ w Izbie', blad: '✕ błąd' };
const pamiec = { czytaj: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, pisz: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* bez pamięci */ } } };
async function api<T>(u: string, init?: RequestInit): Promise<T> {
  const r = await fetch(u, { headers: { 'Content-Type': 'application/json' }, ...init });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) throw new Error(d.message || (r.status === 404 ? 'Most nie zna Zebrra News — zrestartuj most po aktualizacji.' : `HTTP ${r.status}`));
  return d as T;
}
function komunikat(t: string, blad = false): void { const k = $('komunikat'); k.textContent = t; k.classList.toggle('blad', blad); }

const dzwiek = utworzDzwiek();
const scena = utworzScene($<HTMLCanvasElement>('kadr'));
const S = {
  stan: null as Stan | null, assety: [] as AssetL[], odcinek: null as Odcinek | null, kwestie: [] as KwestiaNews[], newsy: [] as NewsDnia[], prowadzacy: [] as Prowadzacy[],
  usta: new Map<string, StanUst>(), bufory: new Map<number, AudioBuffer | null>(), utwory: [] as Utwor[], podklad: null as AudioBuffer | null, edycja: null as string | null,
  gra: null as null | { t0: number; kroki: KrokNews[]; dlugosc: number; nagrywa: boolean }, automat: pamiec.czytaj('news_automat') === '1', nagrywaAutomat: false,
};
const imie = (k: string) => { const n = S.stan?.narratorzy[k]; return n ? `${n.emoji} ${S.odcinek?.jezyk === 'en' ? (n.imieEn ?? n.imie) : n.imie}` : k; };
const kolor = (k: string) => S.stan?.narratorzy[k]?.kolor ?? KOLORY[k] ?? '#a78bfa';

// ── lista, ustawienia, nowy serwis ──
async function wczytaj(wybierz: string | null = null): Promise<void> {
  S.stan = await api<Stan>('/api/zebrra-news');
  rysujPanel();
  const chce = wybierz ?? S.odcinek?.id ?? new URLSearchParams(location.search).get('odcinek');
  const gotowe = S.stan.odcinki.filter((o) => o.scenariusz);
  const cel = gotowe.find((o) => o.id === chce) ?? gotowe[0] ?? null;
  if (!gotowe.length) $('opis').textContent = S.stan.odcinki.some((o) => o.stan === 'robi') ? 'Serwis się przygotowuje — lista odświeży się sama.' : 'Zrób pierwszy serwis niżej (📰 Zbierz nagłówki).';
  if (cel && !S.gra && (cel.id !== S.odcinek?.id || JSON.stringify(cel.scenariusz) !== JSON.stringify(S.odcinek?.scenariusz))) await wybierz_(cel.id);
}

async function ustaw(z: Partial<Ustawienia>): Promise<void> {
  try { await api('/api/zebrra-news/ustawienia', { method: 'PUT', body: JSON.stringify(z) }); await wczytaj(); }
  catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
}

function rysujPanel(): void {
  const st = S.stan!, u = st.ustawienia;
  const prow = Object.entries(st.narratorzy);
  const ustawienia = el('div', { class: 'info' },
    el('div', { class: 'rzad' },
      el('label', { class: 'inline' }, 'Język: '), el('select', { onchange: (e: Event) => void ustaw({ jezyk: (e.target as HTMLSelectElement).value }) }, Object.entries(st.jezyki).map(([k, v]) => el('option', { value: k, selected: k === u.jezyk }, v))),
      el('label', { class: 'inline' }, ' Newsów: '), el('input', { type: 'number', min: st.minNewsow, max: st.maxNewsow, value: u.ile, class: 'liczba', onchange: (e: Event) => void ustaw({ ile: Number((e.target as HTMLInputElement).value) }) }),
      el('label', { class: 'inline' }, el('input', { type: 'checkbox', checked: u.obrazy, onchange: (e: Event) => void ustaw({ obrazy: (e.target as HTMLInputElement).checked }) }), ' 🎨 ilustracje FLUX'),
      el('label', { class: 'inline' }, ' Tematy: '), el('select', { title: 'różnorodne = świeże z różnych dziedzin; zaskakujące = model wybiera z ~24 kandydatów najbardziej zaskakujące, a ważne', onchange: (e: Event) => void ustaw({ wybor: (e.target as HTMLSelectElement).value }) },
        el('option', { value: 'roznorodne', selected: (u.wybor ?? 'roznorodne') === 'roznorodne' }, '🧭 różnorodne'), el('option', { value: 'zaskakujace', selected: u.wybor === 'zaskakujace' }, '🤯 zaskakujące'))),
    el('div', { class: 'rzad' }, el('label', { class: 'inline' }, 'Prowadzi: '),
      el('select', { onchange: (e: Event) => void ustaw({ narrator: (e.target as HTMLSelectElement).value }) }, prow.map(([k, n]) => el('option', { value: k, selected: k === u.narrator }, `${n.emoji} ${n.imie}${n.rola === 'prowadzacy' ? ' ★' : ''}`)))),
    el('div', { class: 'rzad' }, el('small', {}, `Współprowadzą (0–${st.maxWspol}): `),
      prow.filter(([k]) => k !== u.narrator).map(([k, n]) => el('button', { class: `chip${u.wspolprowadzacy.includes(k) ? ' wybrany' : ''}`, onclick: () => { const w = u.wspolprowadzacy.includes(k) ? u.wspolprowadzacy.filter((x) => x !== k) : [...u.wspolprowadzacy, k].slice(0, st.maxWspol); void ustaw({ wspolprowadzacy: w }); } }, `${n.emoji} ${n.imie}`))),
    el('div', { class: 'rzad' },
      el('label', { class: 'inline' }, el('input', { type: 'checkbox', checked: u.auto, onchange: (e: Event) => { const v = (e.target as HTMLInputElement).checked; if (!v || confirm(`🤖 Automat dnia: codziennie od ${u.godzina}:00 most sam zbierze nagłówki i przygotuje serwis do nagrania (model, ewentualnie FLUX). Publikacja dalej czeka na ✓. Włączyć?`)) void ustaw({ auto: v }); else (e.target as HTMLInputElement).checked = false; } }), ' 🤖 automat dnia o '),
      el('input', { type: 'number', min: 0, max: 23, value: u.godzina, class: 'liczba', onchange: (e: Event) => void ustaw({ godzina: Number((e.target as HTMLInputElement).value) }) }), el('small', {}, ':00'),
      u.ostatniAuto ? el('small', {}, ` · ostatnio ${u.ostatniAuto}`) : null),
    el('small', {}, `Źródła (${u.zrodla.length}): ${u.zrodla.map((z) => z.nazwa).filter((x, i, a) => a.indexOf(x) === i).join(', ')}. Tylko tytuł, opis i link z RSS; scenariusz to własne streszczenie, każda liczba ze źródła.`),
    el('div', {}, el('button', { class: 'przycisk glowny', onclick: () => void zrobSerwis() }, '📰 Zbierz nagłówki i zrób serwis')));
  const lista = st.odcinki.map((o) => el('div', { class: `odcinek${o.id === S.odcinek?.id ? ' wybrany' : ''}` },
    el('div', { class: 'odcinekGlowa' }, el('b', {}, `📰 ${o.dzien}${o.auto ? ' · 🤖' : ''}`), el('code', {}, `${o.id} · ${o.jezyk}`)),
    el('div', {}, `${[o.narrator, ...o.wspolprowadzacy].map(imie).join(' & ')} · ${STANY[o.stan] ?? o.stan}`),
    o.powod ? el('div', { class: 'blad' }, o.powod) : null,
    el('details', {}, el('summary', {}, `${o.newsy.length} newsów`), el('ol', { class: 'newsy' }, o.newsy.map((n) => el('li', {}, `${n.powaga ? '⚫ ' : ''}${n.tytul} — `, n.link ? el('a', { href: n.link, target: '_blank', rel: 'noopener' }, n.zrodlo) : n.zrodlo))),
      o.raport?.some((r) => !r.ok) ? el('small', {}, `⚠ kanały bez odpowiedzi: ${o.raport.filter((r) => !r.ok).map((r) => `${r.nazwa} (${r.blad})`).join('; ')}`) : null),
    o.uwagaObrazow ? el('small', {}, `🎨 ${o.uwagaObrazow}`) : null,
    o.plik ? el('small', {}, `🎬 oprawa: ${o.oprawa ? [...o.oprawa.start, '▶ serwis', ...o.oprawa.end].join(' → ') : 'bez klocków'}${o.uwagaOprawy ? ` · ⚠ ${o.uwagaOprawy}` : ''}`) : null,
    S.edycja === o.id && o.scenariusz ? edytor(o) : null,
    o.plik ? el('video', { class: 'wideo', controls: true, preload: 'none', src: `/api/zebrra-news/${o.id}/wideo` }) : null,
    el('div', { class: 'rzad' },
      o.scenariusz ? el('button', { class: 'przycisk glowny maly', onclick: () => void wybierz_(o.id) }, '🎥 do studia') : null,
      o.scenariusz && S.edycja !== o.id ? el('button', { class: 'przycisk maly', onclick: () => { S.edycja = o.id; rysujPanel(); } }, '✎ popraw') : null,
      o.plik ? el('button', { class: 'przycisk maly', onclick: () => void akcja(o, 'oprawa') }, '↻ oprawa') : null,
      o.stan !== 'robi' ? el('button', { class: 'przycisk maly', onclick: () => void akcja(o, 'ponow') }, '↻ nowy scenariusz') : null,
      el('button', { class: 'przycisk maly usun', onclick: () => void akcja(o, 'usun') }, '🗑'))));
  $('panelSerwisow').replaceChildren(ustawienia, el('h3', {}, `Serwisy (${st.odcinki.length})`), ...lista);
}

function edytor(o: Odcinek): HTMLElement {
  const sc = JSON.parse(JSON.stringify(o.scenariusz)) as NonNullable<Odcinek['scenariusz']>;
  const pole = (et: string, get: () => string, set: (v: string) => void) => el('label', {}, et, el('textarea', { rows: 2, value: get(), oninput: (e: Event) => set((e.target as HTMLTextAreaElement).value) }));
  const zapisz = async () => { try { await api(`/api/zebrra-news/${o.id}/scenariusz`, { method: 'PUT', body: JSON.stringify({ scenariusz: sc }) }); S.edycja = null; komunikat('✎ Scenariusz poprawiony — nagraj serwis jeszcze raz.'); await wczytaj(o.id); } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); } };
  return el('div', { class: 'edycja' }, pole('INTRO', () => sc.intro, (v) => { sc.intro = v; }), sc.newsy.map((_, i) => pole(`NEWS ${i + 1}`, () => sc.newsy[i], (v) => { sc.newsy[i] = v; })), pole('OUTRO', () => sc.outro, (v) => { sc.outro = v; }),
    el('div', { class: 'rzad' }, el('button', { class: 'przycisk glowny maly', onclick: () => void zapisz() }, '💾 Zapisz'), el('button', { class: 'przycisk maly', onclick: () => { S.edycja = null; rysujPanel(); } }, 'Anuluj')),
    el('small', {}, 'Twoje słowo jest faktem — liczb w poprawce most nie sprawdza.'));
}

async function zrobSerwis(): Promise<void> {
  komunikat('📰 Zbieram nagłówki z kanałów RSS i wybieram tematy dnia…');
  try { const d = await api<{ odcinek: Odcinek }>('/api/zebrra-news', { method: 'POST', body: '{}' }); komunikat(`📰 Serwis ${d.odcinek.id}: ${d.odcinek.newsy.length} tematów — prowadzący piszą scenariusz (model Katedry, chwila).`); await wczytaj(d.odcinek.id); }
  catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
}
async function akcja(o: Odcinek, co: 'ponow' | 'usun' | 'oprawa'): Promise<void> {
  try {
    if (co === 'oprawa') { const d = await api<{ odcinek: Odcinek }>(`/api/zebrra-news/${o.id}/oprawa`, { method: 'POST' }); komunikat(`🎬 Oprawa: ${d.odcinek.oprawa ? [...d.odcinek.oprawa.start, '▶', ...d.odcinek.oprawa.end].join(' → ') : 'bez klocków'}${d.odcinek.uwagaOprawy ? ` · ⚠ ${d.odcinek.uwagaOprawy}` : ''}`, !!d.odcinek.uwagaOprawy); }
    if (co === 'ponow') await api(`/api/zebrra-news/${o.id}/ponow`, { method: 'POST' });
    if (co === 'usun') { if (!confirm('Usunąć serwis? (nagranie w Montażowni zostaje)')) return; await api(`/api/zebrra-news/${o.id}`, { method: 'DELETE' }); if (S.odcinek?.id === o.id) S.odcinek = null; }
    await wczytaj();
  } catch (e) { komunikat(`⚠ ${(e as Error).message}`, true); }
}

// ── studio ──
async function wybierz_(id: string): Promise<void> {
  zatrzymaj();
  const d = await api<{ odcinek: Odcinek; kwestie: KwestiaNews[]; newsy: NewsDnia[] }>(`/api/zebrra-news/${id}/studio`);
  S.odcinek = d.odcinek; S.kwestie = d.kwestie; S.newsy = d.newsy; S.bufory.clear();
  scena.dane(d.newsy, d.odcinek.jezyk);
  $('opis').textContent = `📰 ${d.odcinek.dzien} · ${d.newsy.length} newsów · ${d.kwestie.length} kwestii · ${d.odcinek.jezyk}${d.odcinek.auto ? ' · 🤖 z automatu' : ''}`;
  await ustawPostacie();
  for (const b of ['glosy', 'podglad', 'nagraj']) $<HTMLButtonElement>(b).disabled = false;
  history.replaceState(null, '', `?odcinek=${id}`);
  rysujPanel();
}
async function ustawPostacie(): Promise<void> {
  const o = S.odcinek!;
  const kto = [o.narrator, ...o.wspolprowadzacy];
  const pole = $('postacie'); pole.replaceChildren();
  const lista: Prowadzacy[] = [];
  for (const k of kto) {
    const sel = el('select', { onchange: () => { pamiec.pisz(`zebrra_bryla_${k}`, sel.value); void ustawPostacie(); } },
      el('option', { value: '' }, `postać proceduralna (${imie(k)})`), S.assety.map((a) => el('option', { value: a.id }, `🗿 ${a.nazwa.slice(0, 50)}${a.ruchy?.length ? ` · ${a.ruchy.length} ruchów` : ''}`)));
    const zap = pamiec.czytaj(`zebrra_bryla_${k}`);
    if (S.assety.some((a) => a.id === zap)) sel.value = zap;
    const opis = el('small', {});
    pole.append(el('div', { class: 'host' }, el('b', {}, imie(k)), sel, opis));
    const a = S.assety.find((x) => x.id === sel.value);
    let p: Prowadzacy | null = null;
    if (a) { try { p = await prowadzacyZBryly(k, `/api/assety3d/${a.id}/plik/model.glb`, (a.ruchy ?? []).filter((r) => r.glb).map((r) => `/api/assety3d/${a.id}/plik/${r.glb}`)); } catch (e) { komunikat(`⚠ Bryła „${a.nazwa}” się nie wczytała (${(e as Error).message}).`, true); } }
    p ??= prowadzacyProceduralny(k, kolor(k));
    opis.textContent = p.opisRuchu;
    lista.push(p);
  }
  S.prowadzacy = lista;
  scena.ustawProwadzacych(lista);
  S.usta = new Map(kto.map((k) => [k, START_UST]));
}

async function wczytajUtwory(): Promise<void> {
  S.utwory = await dzwiek.utwory();
  const sel = $<HTMLSelectElement>('podklad');
  sel.replaceChildren(el('option', { value: '' }, '— bez podkładu —'), ...S.utwory.map((u) => el('option', { value: encodeURIComponent(u.plik) }, u.tytul)));
  const ost = pamiec.czytaj('news_podklad');
  if (S.utwory.some((u) => encodeURIComponent(u.plik) === ost)) { sel.value = ost; await wybierzPodklad(ost); }
}
async function wybierzPodklad(v: string): Promise<void> {
  pamiec.pisz('news_podklad', v); S.podklad = null;
  const u = S.utwory.find((x) => encodeURIComponent(x.plik) === v);
  if (u) { try { S.podklad = await dzwiek.dekoduj(u.url); } catch (e) { komunikat(`⚠ utwór nie zagrał: ${(e as Error).message}`, true); } }
}

async function przygotujGlosy(): Promise<void> {
  const o = S.odcinek; if (!o) return;
  const bledy: string[] = [];
  for (const [i, k] of S.kwestie.entries()) {
    if (S.bufory.has(k.nr)) continue;
    komunikat(`🔊 Głos ${i + 1}/${S.kwestie.length}: ${imie(k.kto)}…`);
    try { S.bufory.set(k.nr, await dzwiek.dekoduj(`/api/zebrra-news/${o.id}/glos/${k.nr}`)); } catch (e) { S.bufory.set(k.nr, null); bledy.push(`${k.nr}: ${(e as Error).message}`); }
  }
  const brak = S.kwestie.filter((k) => !S.bufory.get(k.nr)).length;
  komunikat(brak ? `⚠ ${brak} z ${S.kwestie.length} kwestii bez głosu — pójdą napisem.\n${[...new Set(bledy)].slice(0, 3).join('\n')}` : `✓ Wszystkie głosy gotowe (${S.kwestie.length}).`, brak > 0);
}

let rec: MediaRecorder | null = null, kawalki: Blob[] = [], zerwane = false;
async function graj(nagrywaj: boolean): Promise<void> {
  if (!S.odcinek) return;
  zatrzymaj();
  await dzwiek.ctx.resume();
  await przygotujGlosy();
  const { kroki, dlugosc } = harmonogramNews(S.kwestie, Object.fromEntries(S.kwestie.map((k) => [k.nr, S.bufory.get(k.nr)?.duration ?? null])));
  if (nagrywaj) {
    if (typeof MediaRecorder === 'undefined' || !scena.kadr.captureStream) { komunikat('⚠ Ta przeglądarka nie nagrywa płótna.', true); return; }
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
  komunikat(nagrywaj ? `🎥 Nagrywam serwis (${Math.round(dlugosc)} s) — nie zamykaj karty.` : `▶ Podgląd (${Math.round(dlugosc)} s).`);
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
  S.nagrywaAutomat = false;
  if (zerwane) { komunikat('⏹ Nagranie przerwane — nie poszło do mostu.', true); return; }
  const blob = new Blob(kawalki, { type: r.mimeType || 'video/webm' });
  window.__news = { ...(window.__news ?? {}), nagranieBajtow: blob.size };
  komunikat(`📤 Wysyłam nagranie (${(blob.size / 1e6).toFixed(1)} MB) do mostu…`);
  try {
    const d = await api<{ odcinek: Odcinek }>(`/api/zebrra-news/${S.odcinek!.id}/studio?prowadzacy=${encodeURIComponent(S.prowadzacy.map((p) => p.kto).join(','))}`, { method: 'POST', headers: { 'Content-Type': (r.mimeType || 'video/webm').split(';')[0] }, body: blob });
    window.__news = { ...(window.__news ?? {}), wyslane: d.odcinek.plik };
    komunikat(`✓ Serwis w Montażowni: ${d.odcinek.plik?.split(/[\\/]/).pop() ?? '?'}\n🎬 ${d.odcinek.oprawa ? [...d.odcinek.oprawa.start, '▶', ...d.odcinek.oprawa.end].join(' → ') : 'bez klocków'}${d.odcinek.uwagaOprawy ? ` · ⚠ ${d.odcinek.uwagaOprawy}` : ''}\nKronikarz pisze opis — potem ✓ w Izbie.`);
    await wczytaj(d.odcinek.id);
  } catch (e) { komunikat(`⚠ Most nie przyjął nagrania: ${(e as Error).message}`, true); }
}

// 🤖 automat nagrywania: gotowy serwis z automatu dnia (stan studio, bez pliku) → nagranie bez klikania
async function krokAutomatu(): Promise<void> {
  if (!S.automat || S.gra) return;
  try {
    const st = await api<Stan>('/api/zebrra-news');
    const o = st.odcinki.find((x) => x.auto && x.stan === 'studio' && !x.plik);
    $('automatStan').textContent = o ? `🤖 nagrywam serwis ${o.dzien}…` : `🤖 czekam na serwis z automatu dnia${st.ustawienia.auto ? ` (od ${st.ustawienia.godzina}:00)` : ' — automat dnia w moście jest WYŁĄCZONY'}`;
    if (!o) return;
    S.nagrywaAutomat = true;
    await wybierz_(o.id);
    await graj(true);
  } catch (e) { $('automatStan').textContent = `🤖 ⚠ ${(e as Error).message}`; }
}
window.setInterval(() => void krokAutomatu(), 60_000);

// ── pętla klatek ──
let ostatnia = performance.now(), ostatniRaf = performance.now();
function klatka(zRaf: boolean): void {
  const teraz = performance.now();
  if (zRaf) ostatniRaf = teraz;
  const dt = Math.min(0.1, (teraz - ostatnia) / 1000);
  if (dt < 0.012 && !zRaf) return;
  if (S.gra?.nagrywa && dt >= 0.1 && teraz - ostatnia > 1200) { zatrzymaj(); komunikat('⚠ Klatki stanęły na dłużej niż 1,2 s — nagranie przerwane.', true); }
  ostatnia = teraz;
  const g = S.gra;
  let tt = teraz / 1000, mowca: string | null = null, napis = null as { imie: string; kolor: string; tekst: string } | null, plan: ReturnType<typeof planNews> = { plan: 'ogolny', kto: null }, news: number | null = null, tryb: 'intro' | 'news' | 'outro' | null = null;
  if (g) {
    tt = dzwiek.ctx.currentTime - g.t0;
    const { krok, mowi } = krokNewsW(g.kroki, tt);
    if (krok) { news = krok.k.news; tryb = krok.k.typ; }
    if (krok && mowi) mowca = krok.k.kto;
    if (krok && tt < krok.do + 0.3) napis = { imie: imie(krok.k.kto), kolor: kolor(krok.k.kto), tekst: krok.k.tekst };
    plan = planNews(g.kroki, tt);
    $('czas').textContent = `${tt.toFixed(1)} / ${g.dlugosc.toFixed(0)} s`;
    if (tt > g.dlugosc) void koniec();
  }
  for (const [k, u] of S.usta) S.usta.set(k, krokUst(u, g ? dzwiek.amp(k) : 0, dt));
  scena.klatka(dt, { news, tryb, mowca, chwila: mowca ? 'mowi' : 'stoi', plan: plan.plan, kto: plan.kto, napis, t: Math.max(0, tt) }, (k) => S.usta.get(k) ?? null);
  window.__news = { ...(window.__news ?? {}), t: tt, mowca, plan: plan.plan, news, gra: !!g, nagrywa: !!g?.nagrywa, odcinek: S.odcinek?.id ?? null, automat: S.automat };
}
function petla(): void { klatka(true); requestAnimationFrame(petla); }
requestAnimationFrame(petla);
window.setInterval(() => { if (performance.now() - ostatniRaf > 100) klatka(false); }, 33);
declare global { interface Window { __news?: Record<string, unknown> } }

$('podklad').addEventListener('change', (e) => void wybierzPodklad((e.target as HTMLSelectElement).value));
$('glosy').addEventListener('click', () => void dzwiek.ctx.resume().then(przygotujGlosy));
$('podglad').addEventListener('click', () => void graj(false));
$('nagraj').addEventListener('click', () => void graj(true));
$('stop').addEventListener('click', () => { zatrzymaj(); komunikat('⏹ Zatrzymane.'); });
{
  const cb = $<HTMLInputElement>('automat');
  cb.checked = S.automat;
  cb.addEventListener('change', () => {
    S.automat = cb.checked; pamiec.pisz('news_automat', cb.checked ? '1' : '0');
    if (cb.checked) { void dzwiek.ctx.resume(); void krokAutomatu(); }   // kliknięcie = gest, który odblokowuje dźwięk w tej karcie
    else $('automatStan').textContent = '🤖 automat nagrywania wyłączony';
  });
  $('automatStan').textContent = S.automat ? '🤖 włączony — kliknij raz w stronę, żeby przeglądarka pozwoliła na dźwięk' : '🤖 automat nagrywania wyłączony';
}
(async () => {
  S.assety = await fetch('/api/assety3d').then((r) => (r.ok ? r.json() : { assety: [] })).then((j) => (j.assety ?? []).filter((a: AssetL) => a.stan !== 'blad')).catch(() => []);
  await wczytajUtwory().catch(() => {});
  await wczytaj();
  window.setInterval(() => { if (!S.gra && S.stan?.odcinki.some((o) => o.stan === 'robi')) void wczytaj().catch(() => {}); }, 10_000);
})().catch((e) => { $('opis').textContent = `⚠ ${(e as Error).message}`; komunikat('Most Katedry nie odpowiada albo nie zna Zebrra News (restart mostu po aktualizacji).', true); });
