/**
 * 🦓 Studio Zebrra Football — apka 3D programu ⚽ Gol Dnia (most: services/GolDnia.js).
 *  1. odcinek z mostu (`/api/gol-dnia/:id/studio`: scenariusz → kwestie, gole, barwy, monogramy),
 *  2. prowadzący: bryły z Assetów 3D (wybór Suwerena, zapamiętany) albo postacie proceduralne,
 *  3. 🔊 głosy kwestii z mostu (Głosy Stada pod id mówcy) → oś odcinka z ich długości,
 *  4. 🎵 podkład z biblioteki + oś energii JaJa Kompozytora (sekcje → poświata ekranów i reflektory),
 *  5. 🎥 nagranie kadru (płótno + dźwięk, MediaRecorder) → `POST /api/gol-dnia/:id/studio` → mp4 odcinka.
 * 🩰 Zebrra Sports — taniec (Suweren 2026-10-16): odcinki `z-…` z `/api/zebrra-taniec` (services/ZebrraTaniec.js) idą tą
 * samą drogą: kwestie z faktów choreografii, ekran LED gra klip występu, klik w kadr otwiera link (odcinek TeO Game Show).
 */
import { podepnijAutomat } from './automatWieczoru';
import { utworzScene, type KadrStanu } from './scena';
import { utworzDzwiek, type Utwor } from './dzwiek';
import { prowadzacyProceduralny, prowadzacyZBryly, type Prowadzacy } from './prowadzacy';
import { harmonogram, krokW, miejsca, prowadzacyOdcinka, sekcjaOsi, belkaTanca, type Barwy, type Gol, type Krok, type Kwestia, type Mecz, type Os, type Wystep } from './plan';
import { krokUst, START_UST, type StanUst } from './usta';
import { utworzZakladkeGolDnia, wspolOdcinka, odmiana } from './golDnia';
import { utworzZakladkeTanca } from './taniec';
import { utworzZakladkeEskapad } from './eskapady';
import { STUDIA, type RodzajStudia } from './futurystyczne';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
interface Narrator { imie: string; imieEn?: string; emoji: string; temperament: string; rola?: string; kolor?: string | null }
interface OdcinekL { id: string; stan: string; mecz: Mecz; narrator: string; wspol?: string | null; wspolprowadzacy?: string[]; mecze?: Mecz[]; wideo?: string; jezyk: string; scenariusz: unknown; obrazy: unknown; utworzono: string; studio?: { plik: string } | null }
interface MeczStudia extends Mecz { barwy: Barwy; monogramy: { gospodarze: string; goscie: string } }
interface Studio { odcinek: OdcinekL & { gole: Gol[] }; kwestie: Kwestia[]; barwy: Barwy; monogramy: { gospodarze: string; goscie: string }; mecze?: MeczStudia[]; wystepy?: Wystep[] }
/** 🩰 Odcinek taneczny z `/api/zebrra-taniec` (id `z-…`). */
interface OdcinekTanca { id: string; stan: string; wieczor?: string; narrator: string; wspolprowadzacy: string[]; jezyk: string; wystepy: Wystep[]; scenariusz: unknown; utworzono: string; plik?: string | null }
/** Most programu po id odcinka: `g-…` ⚽ Gol Dnia, `z-…` 🩰 taniec. */
const most = (id: string) => (id.startsWith('z-') ? '/api/zebrra-taniec' : '/api/gol-dnia');
const BEZ_MECZU: Mecz = { id: '', liga: null, data: null, gospodarze: '', goscie: '', wynik: [0, 0] };
const BARWY_TANCA: Barwy = { gospodarze: ['#e879f9', '#111827'], goscie: ['#38bdf8', '#111827'] };
interface AssetL { id: string; nazwa: string; stan?: string; utworzono?: string; tekstury?: boolean; ruchy?: { ruch: string; glb?: string | null }[] }

const KOLORY: Record<string, string> = { zebra: '#f5f5f5', lew: '#f59e0b', pilkarka: '#22c55e', krolik: '#f9a8d4', byk: '#ef4444', sowa: '#60a5fa' };
const dzwiek = utworzDzwiek();
const scena = utworzScene($<HTMLCanvasElement>('kadr'));
const S = {
  narratorzy: {} as Record<string, Narrator>, odcinki: [] as OdcinekL[], tance: [] as OdcinekTanca[], studio: null as Studio | null, prowadzacy: [] as Prowadzacy[],
  bufory: new Map<number, AudioBuffer | null>(), bledyGlosu: [] as string[], utwory: [] as Utwor[], podklad: null as AudioBuffer | null, os: null as Os | null,
  gra: null as null | { t0: number; kroki: Krok[]; dlugosc: number; nagrywa: boolean }, usta: new Map<string, StanUst>(), assety: [] as AssetL[],
};

function komunikat(t: string, blad = false): void { const k = $('komunikat'); k.textContent = t; k.classList.toggle('blad', blad); }
const kolor = (kto: string) => S.narratorzy[kto]?.kolor ?? KOLORY[kto] ?? '#22c55e';
const imie = (kto: string) => { const n = S.narratorzy[kto]; return n ? `${n.emoji} ${S.studio?.odcinek.jezyk === 'en' ? (n.imieEn ?? n.imie) : n.imie}` : kto; };
async function api<T>(u: string, init?: RequestInit): Promise<T> {
  const r = await fetch(u, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) throw new Error(j.message || (r.status === 404 ? 'Most nie zna tej trasy — zrestartuj most po aktualizacji Gola Dnia.' : `HTTP ${r.status}`));
  return j as T;
}

// ── odcinki ──
let odswiezanie = 0;
async function wczytajOdcinki(wybierz: string | null = null): Promise<void> {
  const d = await api<{ odcinki: OdcinekL[]; narratorzy: Record<string, Narrator> }>('/api/gol-dnia');
  S.narratorzy = d.narratorzy;
  S.odcinki = d.odcinki.filter((o) => o.scenariusz && o.obrazy);
  // 🩰 taniec — gdy most go jeszcze nie zna (przed restartem), lista zostaje piłkarska
  const t = await api<{ odcinki: OdcinekTanca[] }>('/api/zebrra-taniec').catch(() => ({ odcinki: [] as OdcinekTanca[] }));
  S.tance = t.odcinki.filter((o) => o.scenariusz);
  const tancWToku = t.odcinki.filter((o) => o.stan === 'robi');
  // w toku (scenariusz pisze się albo FLUX rysuje) — widać je, ale nagrać jeszcze nie można; lista sama się odświeży
  const wToku = d.odcinki.filter((o) => !(o.scenariusz && o.obrazy) && ['robi', 'w_kolejce'].includes(o.stan));
  window.clearTimeout(odswiezanie);
  if (wToku.length || tancWToku.length) odswiezanie = window.setTimeout(() => { if (!S.gra) void wczytajOdcinki($<HTMLSelectElement>('odcinek').value || null).catch(() => {}); }, 15000);
  const sel = $<HTMLSelectElement>('odcinek');
  const chce = wybierz ?? new URLSearchParams(location.search).get('odcinek');
  sel.innerHTML = S.odcinki.length || S.tance.length ? '' : '<option value="">— brak odcinków ze scenariuszem —</option>';
  for (const o of S.tance) sel.appendChild(new Option(`🩰 ${o.wystepy.map((w) => `${w.tancerz} ${w.ocena.wynik}`).join(' · ')} · ${[o.narrator, ...o.wspolprowadzacy].map((k) => S.narratorzy[k]?.emoji ?? '').join('')} · ${o.jezyk}${o.stan === 'studio' ? ' (czeka na nagranie)' : o.plik ? ' · ✓' : ''}`, o.id));
  for (const o of S.odcinki) {
    const op = document.createElement('option');
    op.value = o.id;
    op.textContent = `${(o.mecze?.length ?? 0) > 1 ? `⚽⚽ ${o.mecze!.length} ${odmiana(o.mecze!.length, 'mecz', 'mecze', 'meczów')} (${o.mecze!.map((m) => `${m.wynik[0]}:${m.wynik[1]}`).join(', ')})` : `${o.mecz.gospodarze} ${o.mecz.wynik[0]}:${o.mecz.wynik[1]} ${o.mecz.goscie}`} · ${[o.narrator, ...wspolOdcinka(o)].map((k) => S.narratorzy[k]?.emoji ?? '').join('')} · ${o.jezyk}${o.wideo === 'studio' ? ' · 🎥' : ''}${o.stan === 'studio' ? ' (czeka na nagranie)' : ''}`;
    sel.appendChild(op);
  }
  for (const o of tancWToku) { const op = new Option(`⟳ 🩰 ${o.wystepy.map((w) => w.tancerz).join(' · ')} — scenariusz się pisze, odświeżę sam`, ''); op.disabled = true; sel.appendChild(op); }
  for (const o of wToku) {
    const op = new Option(`⟳ ${o.mecz.gospodarze} ${o.mecz.wynik[0]}:${o.mecz.wynik[1]} ${o.mecz.goscie} — w toku (${o.scenariusz ? 'FLUX rysuje obrazy' : 'scenariusz się pisze'}), odświeżę sam`, '');
    op.disabled = true; sel.appendChild(op);
  }
  if (chce && [...S.odcinki, ...S.tance].some((o) => o.id === chce)) sel.value = chce;
  const jest = S.odcinki.length + S.tance.length > 0;
  if (jest && S.studio?.odcinek.id === sel.value) return;   // odświeżenie listy nie przerywa wybranego odcinka
  if (!jest) { $('opis').textContent = wToku.length || tancWToku.length ? 'Odcinek jeszcze się robi (scenariusz albo obrazy FLUX) — lista odświeży się sama co 15 s.' : 'Najpierw zrób odcinek w zakładce ⚽ Gol Dnia (scenariusz i obrazy muszą być gotowe) albo 🩰 Taniec (scenariusz z faktów występu). Tryb „🎥 Studio” czeka tu na nagranie.'; return; }
  await wybierzOdcinek(sel.value);
}

async function wybierzOdcinek(id: string): Promise<void> {
  zatrzymaj();
  S.bufory.clear(); S.bledyGlosu = [];
  if (id.startsWith('z-')) { await wybierzTaniec(id); return; }
  S.studio = await api<Studio>(`/api/gol-dnia/${id}/studio`);
  const o = S.studio.odcinek;
  const kompilacja = (S.studio.mecze?.length ?? 0) > 1;
  scena.dane({ id: o.id, mecz: o.mecz, gole: o.gole, barwy: S.studio.barwy, monogramy: S.studio.monogramy, jezyk: o.jezyk,
    mecze: kompilacja ? S.studio.mecze!.map((m) => ({ mecz: m, barwy: m.barwy, monogramy: m.monogramy })) : undefined });
  const kto = prowadzacyOdcinka(S.studio.kwestie);
  const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  $('opis').innerHTML = (kompilacja ? `<b>⚽⚽ Kompilacja — ${S.studio.mecze!.length} ${odmiana(S.studio.mecze!.length, 'mecz', 'mecze', 'meczów')}</b><br>${S.studio.mecze!.map((m) => `${esc(m.gospodarze)} ${m.wynik[0]}:${m.wynik[1]} ${esc(m.goscie)}`).join('<br>')}<br>`
    : `<b>${esc(o.mecz.gospodarze)} ${o.mecz.wynik[0]}:${o.mecz.wynik[1]} ${esc(o.mecz.goscie)}</b>${o.mecz.liga ? ` · ${esc(o.mecz.liga)}` : ''}${o.mecz.data ? ` · ${o.mecz.data}` : ''}<br>`)
    + `${kto.length > 2 ? `👥 skład ${kto.length}` : kto.length > 1 ? '👥 duet' : '🎙️ solo'}: ${kto.map(imie).join(' & ')} · ${S.studio.kwestie.length} kwestii · ${o.jezyk}<br>`
    + `wideo odcinka: ${o.wideo === 'studio' ? '🎥 to nagranie BĘDZIE filmem odcinka' : '🎞️ kadry z napisami — nagranie pójdzie OBOK jako wersja studyjna'}${o.studio?.plik ? '<br>✓ już nagrany w studiu (nowe nagranie go zastąpi)' : ''}`;
  await ustawHosty(kto);
  for (const b of ['glosy', 'podglad', 'nagraj']) $<HTMLButtonElement>(b).disabled = false;
  history.replaceState(null, '', `?odcinek=${id}${zakladka !== 'studio' ? `&zakladka=${zakladka}` : ''}`);
}

/** 🩰 Odcinek taneczny: ekrany dostają występy (klipy), podkład = utwór pierwszego występu, gdy jest w bibliotece. */
async function wybierzTaniec(id: string): Promise<void> {
  const d = await api<{ odcinek: OdcinekTanca; kwestie: Kwestia[]; wystepy: Wystep[] }>(`/api/zebrra-taniec/${id}/studio`);
  const o = d.odcinek;
  const pseudo = { ...o, mecz: BEZ_MECZU, gole: [] as Gol[], wspol: null } as unknown as OdcinekL & { gole: Gol[] };
  S.studio = { odcinek: pseudo, kwestie: d.kwestie, barwy: BARWY_TANCA, monogramy: { gospodarze: '', goscie: '' }, wystepy: d.wystepy };
  scena.dane({ id: o.id, mecz: BEZ_MECZU, gole: [], barwy: BARWY_TANCA, monogramy: { gospodarze: '', goscie: '' }, jezyk: o.jezyk, taniec: d.wystepy });
  const kto = prowadzacyOdcinka(d.kwestie);
  const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  $('opis').innerHTML = `<b>🩰 Zebrra Sports · Taniec</b><br>${d.wystepy.map((w) => `${esc(w.tancerz)} · „${esc(w.utwor.tytul)}” · <b>${w.ocena.wynik}/100</b> ${w.ranga}${w.link ? ` · <a href="${esc(w.link)}" target="_blank" rel="noopener">🎪 Game Show</a>` : ''}`).join('<br>')}<br>`
    + `${kto.length > 1 ? `👥 skład ${kto.length}` : '🎙️ solo'}: ${kto.map(imie).join(' & ')} · ${d.kwestie.length} kwestii · ${o.jezyk}<br>`
    + `ekran LED gra nagranie występu; klik w kadr przy występie otwiera link${o.plik ? '<br>✓ już nagrany (nowe nagranie go zastąpi)' : ''}`;
  await ustawHosty(kto);
  // podkład = utwór występu (taniec w swojej muzyce), gdy jest w bibliotece Katedry
  const plik = d.wystepy[0]?.utwor.plik;
  const v = plik ? encodeURIComponent(plik) : '';
  if (v && S.utwory.some((u) => encodeURIComponent(u.plik) === v) && $<HTMLSelectElement>('podklad').value !== v) { $<HTMLSelectElement>('podklad').value = v; await wybierzPodklad(v); }
  for (const b of ['glosy', 'podglad', 'nagraj']) $<HTMLButtonElement>(b).disabled = false;
  history.replaceState(null, '', `?odcinek=${id}`);
}

// ── prowadzący ──
async function ustawHosty(kto: string[]): Promise<void> {
  const pole = $('hosty'); pole.innerHTML = '';
  const lista: Prowadzacy[] = [];
  for (const k of kto) {
    const div = document.createElement('div'); div.className = 'host';
    const sel = document.createElement('select');
    sel.innerHTML = `<option value="">postać proceduralna (${imie(k)})</option>` + S.assety.map((a) => `<option value="${a.id}">🗿 ${a.nazwa.replace(/</g, '')}${a.ruchy?.length ? ` · ${a.ruchy.length} ruchów` : ''}${a.tekstury ? ' · ☁️' : ''}</option>`).join('');
    let wybrana = ''; try { wybrana = localStorage.getItem(`zebrra_bryla_${k}`) ?? ''; } catch { /* bez pamięci */ }
    if (S.assety.some((a) => a.id === wybrana)) sel.value = wybrana;
    const opis = document.createElement('small');
    div.innerHTML = `<b>${imie(k)}</b>`; div.append(sel, opis); pole.appendChild(div);
    sel.addEventListener('change', async () => { try { localStorage.setItem(`zebrra_bryla_${k}`, sel.value); } catch { /* bez pamięci */ } await ustawHosty(kto); });
    lista.push(await prowadzacy(k, sel.value || null).then((p) => { opis.textContent = p.opisRuchu; return p; }));
  }
  S.prowadzacy = lista;
  S.usta = new Map(kto.map((k) => [k, START_UST]));
  scena.ustawProwadzacych(lista, miejsca(lista.length));
}
async function prowadzacy(kto: string, asset: string | null): Promise<Prowadzacy> {
  const a = asset ? S.assety.find((x) => x.id === asset) : null;
  if (a) {
    try { return await prowadzacyZBryly(kto, `/api/assety3d/${a.id}/plik/model.glb`, (a.ruchy ?? []).filter((r) => r.glb).map((r) => `/api/assety3d/${a.id}/plik/${r.glb}`)); }
    catch (e) { komunikat(`⚠ Bryła „${a.nazwa}” się nie wczytała (${(e as Error).message}) — postać proceduralna.`, true); }
  }
  return prowadzacyProceduralny(kto, kolor(kto));
}

// ── podkład i oś Kompozytora ──
async function wczytajUtwory(): Promise<void> {
  S.utwory = await dzwiek.utwory();
  const sel = $<HTMLSelectElement>('podklad');
  sel.innerHTML = '<option value="">— bez podkładu —</option>' + S.utwory.map((u) => `<option value="${encodeURIComponent(u.plik)}">${u.tytul.replace(/</g, '')}</option>`).join('');
  let ost = ''; try { ost = localStorage.getItem('zebrra_podklad') ?? ''; } catch { /* bez pamięci */ }
  if (S.utwory.some((u) => encodeURIComponent(u.plik) === ost)) { sel.value = ost; await wybierzPodklad(ost); }
}
async function wybierzPodklad(v: string): Promise<void> {
  try { localStorage.setItem('zebrra_podklad', v); } catch { /* bez pamięci */ }
  S.podklad = null; S.os = null;
  $<HTMLButtonElement>('komponuj').disabled = !v;
  if (!v) { $('osOpis').textContent = 'Bez podkładu: reflektory i ekrany oddychają spokojnie, mocniej na golu.'; return; }
  const u = S.utwory.find((x) => encodeURIComponent(x.plik) === v)!;
  $('osOpis').textContent = '⟳ wczytuję utwór…';
  try { S.podklad = await dzwiek.dekoduj(u.url); } catch (e) { $('osOpis').textContent = `⚠ utwór nie zagrał: ${(e as Error).message}`; return; }
  try { S.os = (await api<{ os: Os | null }>(`/api/kompozytor/dla?plik=${encodeURIComponent(u.plik)}`)).os; } catch { S.os = null; }
  $('osOpis').textContent = S.os ? `🏛️⚡ Oś Kompozytora: ${S.os.sekcje.map((s) => s.typ).join(' → ')} (${S.os.bpm} BPM) — sekcje prowadzą poświatę ekranów i reflektory.` : `${Math.round(S.podklad.duration)} s · bez osi Kompozytora (energia stała, mocniej na golu).`;
}
async function komponuj(): Promise<void> {
  const v = $<HTMLSelectElement>('podklad').value; const u = S.utwory.find((x) => encodeURIComponent(x.plik) === v);
  if (!u) return;
  $<HTMLButtonElement>('komponuj').disabled = true;
  komunikat('🏛️⚡ JaJo Kompozytor układa oś oprawy na modelu Katedry (to trwa 1–4 min)…');
  try {
    S.os = (await api<{ os: Os }>('/api/kompozytor/komponuj', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ utwor: u.plik, styl: 'sports TV studio', opis: 'Football TV studio bed under talk: calm under speech, a build-up into each goal, short drop on goal celebrations, warm outro.' }) })).os;
    $('osOpis').textContent = `🏛️⚡ Nowa oś: ${S.os.sekcje.map((s) => s.typ).join(' → ')} — przyjmij ją w Inkubatorze (panel Kompozytora), by była „ta” dla utworu.`;
    komunikat('✓ Oś gotowa.');
  } catch (e) { komunikat(`⚠ Kompozytor: ${(e as Error).message}`, true); }
  $<HTMLButtonElement>('komponuj').disabled = false;
}

// ── głosy ──
async function przygotujGlosy(): Promise<boolean> {
  if (!S.studio) return false;
  const kw = S.studio.kwestie;
  for (const [i, k] of kw.entries()) {
    if (S.bufory.get(k.nr)) continue;   // padnięty głos (null) próbujemy jeszcze raz
    komunikat(`🔊 Głos ${i + 1}/${kw.length}: ${imie(k.kto)}… (pierwszy raz liczy silnik głosu Katedry)`);
    try { S.bufory.set(k.nr, await dzwiek.dekoduj(`${most(S.studio.odcinek.id)}/${S.studio.odcinek.id}/glos/${k.nr}`)); }
    catch (e) { S.bufory.set(k.nr, null); S.bledyGlosu.push(`${k.nr}: ${(e as Error).message}`); }
  }
  const brak = kw.filter((k) => !S.bufory.get(k.nr)).length;
  komunikat(brak ? `⚠ ${brak} z ${kw.length} kwestii bez głosu — pójdą napisem.\n${[...new Set(S.bledyGlosu)].slice(0, 3).join('\n')}` : `✓ Wszystkie głosy gotowe (${kw.length}).`, brak > 0);
  return true;
}

// ── odtwarzanie i nagranie ──
let rec: MediaRecorder | null = null, kawalki: Blob[] = [], zerwane = false;
async function graj(nagrywaj: boolean, tylkoZGlosami = false): Promise<void> {
  if (!S.studio) return;
  zatrzymaj();
  await dzwiek.ctx.resume();
  await przygotujGlosy();
  if (tylkoZGlosami) {   // 🤖 automat: bez kompletu głosów nie nagrywa napisami — spróbuje znów (gotowe głosy most trzyma)
    const kw = S.studio?.kwestie ?? [];
    const brak = kw.filter((k) => !S.bufory.get(k.nr)).length;
    if (brak) throw new Error(`${brak} z ${kw.length} głosów nie gotowe (silnik głosu nie zdążył — karta zajęta?) — nagram, gdy będą wszystkie`);
  }
  const mowa = Object.fromEntries(S.studio.kwestie.map((k) => [k.nr, S.bufory.get(k.nr)?.duration ?? null]));
  const { kroki, dlugosc } = harmonogram(S.studio.kwestie, S.studio.odcinek.gole, mowa);
  if (nagrywaj) {
    if (typeof MediaRecorder === 'undefined' || !scena.kadr.captureStream) { komunikat('⚠ Ta przeglądarka nie nagrywa płótna (MediaRecorder/captureStream).', true); return; }
    const typ = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
    const strumien = new MediaStream([...scena.kadr.captureStream(30).getVideoTracks(), ...dzwiek.strumien().getAudioTracks()]);
    rec = new MediaRecorder(strumien, { mimeType: typ, videoBitsPerSecond: 7_000_000, audioBitsPerSecond: 192_000 });
    kawalki = []; zerwane = false;
    rec.ondataavailable = (e) => { if (e.data.size) kawalki.push(e.data); };
    rec.start(1000);
    $('rec').classList.remove('ukryty');
  }
  const t0 = dzwiek.ctx.currentTime + 0.4;
  for (const k of kroki) {
    const b = S.bufory.get(k.k.nr);
    if (b) dzwiek.glos(k.k.kto, b, t0 + k.od);
    if (k.k.typ === 'okrzyk') dzwiek.rog(t0 + k.od);
  }
  if (S.podklad) dzwiek.podklad(S.podklad, t0, t0 + dlugosc, kroki.filter((k) => k.mowa > 0).map((k) => [t0 + k.od, t0 + k.do]));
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
async function koniecGry(): Promise<void> {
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
  window.__studio = { ...(window.__studio ?? {}), nagranieBajtow: blob.size };
  const id = S.studio!.odcinek.id;
  komunikat(`📤 Wysyłam nagranie (${(blob.size / 1e6).toFixed(1)} MB) do mostu…`);
  try {
    const kto = S.prowadzacy.map((p) => p.kto).join(',');
    const d = await api<{ odcinek: OdcinekL & { plik: string | null } }>(`${most(id)}/${id}/studio?prowadzacy=${encodeURIComponent(kto)}`, { method: 'POST', headers: { 'Content-Type': (r.mimeType || 'video/webm').split(';')[0] }, body: blob });
    if (id.startsWith('z-')) {
      window.__studio = { ...(window.__studio ?? {}), wyslane: d.odcinek.plik ?? null };
      komunikat(`✓ Film w Montażowni: ${d.odcinek.plik?.split(/[\\/]/).pop() ?? '?'}\n🩰 Kronikarz pisze opis (z linkami do TeO Game Show), potem ✓ w Izbie.`);
      return;
    }
    window.__studio = { ...(window.__studio ?? {}), wyslane: d.odcinek.studio?.plik ?? null };
    komunikat(`✓ Film w Montażowni: ${d.odcinek.studio?.plik?.split(/[\\/]/).pop() ?? '?'}\n${d.odcinek.wideo === 'studio' ? 'To film odcinka — Kronikarz pisze opis, potem ✓ w Izbie.' : 'Wersja studyjna obok kadrów z napisami — osobny opis od Kronikarza czeka na ✓ w Izbie.'}`);
  } catch (e) { komunikat(`⚠ Most nie przyjął nagrania: ${(e as Error).message}`, true); }
}

// ── pętla klatek: rAF, a gdy przeglądarka go wstrzyma (karta w tle) — zapasowy zegar 30 kl./s ──
let ostatnia = performance.now(), ostatniRaf = performance.now();
const kompilacjaTeraz = () => (S.studio?.mecze?.length ?? 0) > 1;
function klatka(zRaf: boolean): void {
  const teraz = performance.now();
  if (zRaf) ostatniRaf = teraz;
  const dt = Math.min(0.1, (teraz - ostatnia) / 1000);
  if (dt < 0.012 && !zRaf) return;
  if (S.gra?.nagrywa && dt >= 0.1 && teraz - ostatnia > 1200) { zatrzymaj(); komunikat('⚠ Klatki stanęły na dłużej niż 1,2 s — film byłby porwany, nagranie przerwane. Nagraj jeszcze raz przy otwartej karcie.', true); }
  ostatnia = teraz;
  const g = S.gra;
  const st: KadrStanu = { ekran: null, mowca: null, chwila: 'stoi', napis: null, energia: 0.3, akcent: null, wynik: S.studio ? [0, 0] : null };
  let tt = 0;
  if (g && S.studio) {
    tt = dzwiek.ctx.currentTime - g.t0;
    const { krok, mowi } = krokW(g.kroki, tt);
    st.ekran = krok?.ekran ?? (S.studio.wystepy ? { tryb: 'taniecIntro', mecz: 0 } : { tryb: 'mecz', mecz: 0 });
    st.mecz = st.ekran.mecz;
    if (krok && mowi) { st.mowca = krok.k.kto; st.chwila = krok.k.typ === 'okrzyk' ? 'okrzyk' : 'mowi'; }
    if (krok && tt < krok.do + 0.3) st.napis = { imie: imie(krok.k.kto), kolor: kolor(krok.k.kto), tekst: krok.k.tekst };
    // wynik na belce: bieżący mecz (w kompilacji tylko jego gole)
    const wbite = g.kroki.filter((k) => k.k.typ === 'okrzyk' && k.od <= tt && k.k.gol !== null).map((k) => S.studio!.odcinek.gole[k.k.gol!]).filter((x) => (x?.mecz ?? 0) === st.mecz);
    st.wynik = [wbite.filter((x) => x?.druzyna === 'gospodarze').length, wbite.filter((x) => x?.druzyna === 'goscie').length];
    if (krok?.k.typ === 'outro') st.wynik = kompilacjaTeraz() ? null : S.studio.odcinek.mecz.wynik;
    if (S.studio.wystepy) { st.wynik = null; st.belkaTanca = st.ekran.tryb === 'taniec' ? belkaTanca(S.studio.wystepy[st.ekran.wystep]) : null; }
    const sek = S.podklad ? sekcjaOsi(S.os, tt) : null;
    st.energia = sek ? sek.energia : st.ekran.tryb === 'gol' ? 0.9 : 0.35;
    st.akcent = sek?.kolor ?? null;
    $('czas').textContent = `${tt.toFixed(1)} / ${g.dlugosc.toFixed(0)} s`;
    if (tt > g.dlugosc) void koniecGry();
  } else if (S.studio) st.ekran = S.studio.wystepy ? { tryb: 'taniecIntro', mecz: 0 } : { tryb: 'mecz', mecz: 0 };
  if (!g && S.studio?.wystepy) st.wynik = null;
  ekranTeraz = st.ekran;
  for (const [k, u] of S.usta) S.usta.set(k, krokUst(u, g ? dzwiek.amp(k) : 0, dt));
  scena.klatka(dt, st, (k) => S.usta.get(k) ?? null);
  window.__studio = { ...(window.__studio ?? {}), t: tt, mowca: st.mowca, ekran: st.ekran?.tryb ?? null, gra: !!g, nagrywa: !!g?.nagrywa, prowadzacy: S.prowadzacy.map((p) => `${p.kto}:${p.zrodlo}`), odcinek: S.studio?.odcinek.id ?? null };
}
// 🩰 klik w kadr przy występie = link (odcinek TeO Game Show) w nowej karcie; w nagraniu link jest napisem na ekranie LED,
// a klikalny trafia do opisu filmu (Kronikarz dostaje go w kontekście)
let ekranTeraz: KadrStanu['ekran'] = null;
scena.kadr.addEventListener('click', () => {
  const e = ekranTeraz;
  const link = e?.tryb === 'taniec' ? S.studio?.wystepy?.[e.wystep]?.link : null;
  if (link) window.open(link, '_blank', 'noopener');
});
function petla(): void { klatka(true); requestAnimationFrame(petla); }
requestAnimationFrame(petla);
window.setInterval(() => { if (performance.now() - ostatniRaf > 100) klatka(false); }, 33);

declare global { interface Window { __studio?: Record<string, unknown> } }

// ── zakładki: 🎥 Studio · ⚽ Gol Dnia (dawny panel z Impresariatu) · 🩰 Taniec ──
type Zakladka = 'studio' | 'gol-dnia' | 'taniec' | 'eskapady';
let zakladka: Zakladka = 'studio';
const doStudia = (id: string) => { pokazZakladke('studio'); void wczytajOdcinki(id).catch((e) => komunikat(`⚠ ${(e as Error).message}`, true)); };
const golDnia = utworzZakladkeGolDnia($('golDnia'), { komunikat: (t, blad = false) => { komunikat(t, blad); }, doStudia });
const taniec = utworzZakladkeTanca($('taniec'), { komunikat: (t, blad = false) => { komunikat(t, blad); }, doStudia });
// 🎬 Studio Eskapad AI (R2): komentarz i montaż robi most — zakładka tylko zleca i pokazuje filmy
const eskapady = utworzZakladkeEskapad($('eskapady'), { komunikat: (t, blad = false) => { komunikat(t, blad); } });
function pokazZakladke(z: Zakladka): void {
  zakladka = z;
  const panel = z === 'gol-dnia' ? 'golDnia' : z === 'taniec' ? 'taniec' : z === 'eskapady' ? 'eskapady' : null;
  $('golDnia').classList.toggle('ukryty', z !== 'gol-dnia');
  $('taniec').classList.toggle('ukryty', z !== 'taniec');
  $('eskapady').classList.toggle('ukryty', z !== 'eskapady');
  $('studio').classList.toggle('ukryty', z !== 'studio');
  $('uklad').classList.toggle('szeroki', z !== 'studio');
  $('zakStudio').classList.toggle('wybrana', z === 'studio');
  $('zakGol').classList.toggle('wybrana', z === 'gol-dnia');
  $('zakTaniec').classList.toggle('wybrana', z === 'taniec');
  $('zakEskapady').classList.toggle('wybrana', z === 'eskapady');
  // komunikat jest wspólny: w zakładkach wędruje nad panel
  if (panel) $(panel).before($('komunikat')); else $('studio').insertBefore($('komunikat'), $('studio').querySelector('p.uwaga:last-of-type'));
  if (z === 'gol-dnia') void golDnia.pokaz(); else golDnia.ukryj();
  if (z === 'taniec') void taniec.pokaz(); else taniec.ukryj();
  if (z === 'eskapady') void eskapady.pokaz(); else eskapady.ukryj();
  const u = new URL(location.href);
  if (z !== 'studio') u.searchParams.set('zakladka', z); else u.searchParams.delete('zakladka');
  history.replaceState(null, '', u);
  if (z === 'studio') void wczytajOdcinki(S.studio?.odcinek.id ?? null).catch(() => {});
}
$('zakStudio').addEventListener('click', () => pokazZakladke('studio'));
$('zakGol').addEventListener('click', () => pokazZakladke('gol-dnia'));
$('zakTaniec').addEventListener('click', () => pokazZakladke('taniec'));
$('zakEskapady').addEventListener('click', () => pokazZakladke('eskapady'));

// ── 🏟️ wybór studia: klasyczne 3D albo futurystyczne z kadru Suwerena (zapamiętany) ──
{
  const sel = $<HTMLSelectElement>('studioRodzaj');
  for (const [k, v] of Object.entries(STUDIA)) sel.append(new Option(v, k));
  let r: RodzajStudia = 'klasyczne';
  try { const z = localStorage.getItem('zebrra_studio'); if (z && z in STUDIA) r = z as RodzajStudia; } catch { /* bez pamięci */ }
  sel.value = r; scena.ustawStudio(r);
  sel.addEventListener('change', () => { const v = sel.value as RodzajStudia; scena.ustawStudio(v); try { localStorage.setItem('zebrra_studio', v); } catch { /* bez pamięci */ } });
}

// ── start ──
$('odcinek').addEventListener('change', (e) => void wybierzOdcinek((e.target as HTMLSelectElement).value).catch((x) => komunikat(`⚠ ${(x as Error).message}`, true)));
$('podklad').addEventListener('change', (e) => void wybierzPodklad((e.target as HTMLSelectElement).value));
$('komponuj').addEventListener('click', () => void komponuj());
$('glosy').addEventListener('click', () => void dzwiek.ctx.resume().then(przygotujGlosy));
$('podglad').addEventListener('click', () => void graj(false));
$('nagraj').addEventListener('click', () => void graj(true));
$('stop').addEventListener('click', () => { zatrzymaj(); komunikat('⏹ Zatrzymane.'); });
// 🌙 Wieczór Tańca: odcinek tańca z polem `wieczor` w stanie „studio” — nagranie bez klikania
podepnijAutomat({
  klucz: 'zebrra_automat_wieczoru', zajety: () => !!S.gra, przebudz: () => dzwiek.ctx.resume(),
  znajdz: async (pomin) => {
    const t = await api<{ odcinki: OdcinekTanca[] }>('/api/zebrra-taniec');
    const o = t.odcinki.find((x) => x.wieczor && x.stan === 'studio' && !x.plik && !pomin.has(x.id));
    return o ? { id: o.id, opis: `🩰 ${o.wystepy.map((w) => w.tancerz).join(' · ')} (Zebrra Sports)` } : null;
  },
  nagraj: async (id) => { pokazZakladke('studio'); await wczytajOdcinki(id); if (S.studio?.odcinek.id !== id) throw new Error('odcinek nie wczytał się do studia'); await graj(true, true); },
});
(async () => {
  S.assety = await fetch('/api/assety3d').then((r) => (r.ok ? r.json() : { assety: [] })).then((j) => (j.assety ?? []).filter((a: AssetL) => a.stan !== 'blad')).catch(() => []);
  await wczytajUtwory().catch(() => {});
  const naStart = new URLSearchParams(location.search).get('zakladka');   // przed wyborem odcinka (ten przepisuje adres)
  await wczytajOdcinki();
  if (naStart === 'gol-dnia' || naStart === 'taniec' || naStart === 'eskapady') pokazZakladke(naStart);
})().catch((e) => { $('opis').textContent = `⚠ ${(e as Error).message}`; komunikat('Most Katedry nie odpowiada albo nie zna Gola Dnia.', true); });
