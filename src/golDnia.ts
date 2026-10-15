/**
 * ⚽ Zakładka „Gol Dnia” w Studiu Zebrra Football (Suweren 2026-10-15: „wytnij Gol Dnia i przenieś do Zebra Studio jako
 * zakładkę… i dodaj możliwość prowadząca/cy + do trzech współprowadzących”). Ta sama droga co dawny panel w Hubie:
 * liga → mecz → fakty bramek (Zwiadowca z sieci, sprawdzone wynikiem; albo ręcznie) → prowadzący + 0–3 współprowadzących
 * (głos każdego = Głosy Stada pod jego id) → wideo (kadry z napisami albo nagranie w Studiu) → odcinek.
 * Lista odcinków: etapy, powód błędu, obrazy, ✎ poprawka scenariusza (narrator uczy się z niej), ↻ ponów, wersja innym
 * składem, 🎥 do Studia, 🗑. Wszystko przez most (`/api/gol-dnia*`) — DOM budowany elementami, bez wstrzykiwania HTML.
 */
type Atrybuty = Record<string, string | number | boolean | ((e: Event) => void) | null | undefined>;
type Dziecko = Node | string | null | undefined | false;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, a: Atrybuty = {}, ...dzieci: (Dziecko | Dziecko[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) {
    if (v === null || v === undefined || v === false) continue;
    if (typeof v === 'function') e.addEventListener(k.replace(/^on/, ''), v as EventListener);
    else if (k === 'class') e.className = String(v);
    else if (k in e && k !== 'list') (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, String(v));
  }
  for (const d of dzieci.flat()) if (d !== null && d !== undefined && d !== false) e.append(d instanceof Node ? d : String(d));
  return e;
}

interface Mecz { id: string; liga: string | null; data: string | null; gospodarze: string; goscie: string; wynik: [number, number]; idGospodarzy?: string | null; idGosci?: string | null }
interface Gol { minuta: string; strzelec: string; druzyna: 'gospodarze' | 'goscie' | null; asysta: string | null; opis: string | null; karny?: boolean; samobojczy?: boolean; mecz?: number }
interface ScenaGola { przed: string; okrzyk: string; po: string; scena: string }
interface Scenariusz { intro: string; mecze?: string[]; gole: ScenaGola[]; outro: string }
/** Mecz z faktami do odcinka — pojedynczy wybór albo pozycja kompilacji. `gole: null` = zwiad zrobi most przy tworzeniu. */
interface Pozycja { mecz: Mecz; gole: Gol[] | null; zrodla: string[] }
interface Odcinek {
  id: string; stan: string; powod: string | null; mecz: Mecz; mecze?: Mecz[]; gole: Gol[]; narrator: string; wspolprowadzacy?: string[]; wspol?: string | null; wideo?: string; jezyk: string;
  etapy: Record<string, { stan: string; powod?: string }>; scenariusz: Scenariusz | null; obrazy: { intro: string; gole: { karta: string; scena: string }[]; wynik: string } | null;
  uwagi: string[]; plik: string | null; publikacja: { id: string | null } | null; studio?: { plik: string; publikacja: { id: string | null } | null } | null; utworzono: string;
}
interface Narrator { imie: string; emoji: string; temperament: string; rola?: string }
interface Stan { maxMeczow?: number; odcinki: Odcinek[]; ustawienia: { jezyk: string; narrator: string; liga: number }; ligi: Record<string, string>; jezyki: Record<string, string>; narratorzy: Record<string, Narrator>; wideo?: Record<string, string>; maxWspol?: number; kanal: { kanalId?: string | null } | null }
interface Glosy { katedra: { id: string; nazwa: string; przewod: string }[]; voicestudio: { zywe: boolean; profile: { id: string; nazwa: string }[] } }

const ETAPY = ['scenariusz', 'obrazy', 'segmenty', 'sklejenie', 'publikacja'];
const ZNAK: Record<string, string> = { gotowy: '✓', robi: '⟳', blad: '✕', czeka: '·', pominiety: '–' };
/** Współprowadzący odcinka — nowe pole albo starszy pojedynczy `wspol`. */
export const wspolOdcinka = (o: { wspolprowadzacy?: string[]; wspol?: string | null }): string[] => (o.wspolprowadzacy?.length ? o.wspolprowadzacy : o.wspol ? [o.wspol] : []);
/** Odmiana po polsku: 1 mecz, 2–4 mecze, 5 meczów (12–14 też „meczów”). */
export function odmiana(n: number, jeden: string, kilka: string, wiele: string): string {
  if (n === 1) return jeden;
  const d = n % 10, s = n % 100;
  return d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele;
}
/** Przełącz współprowadzącego: dodaj na koniec (gdy jest miejsce i nie jest prowadzącym) albo zdejmij. */
export function przelaczWspol(lista: string[], id: string, prowadzacy: string, max = 3): string[] {
  if (id === prowadzacy) return lista;
  if (lista.includes(id)) return lista.filter((x) => x !== id);
  return lista.length >= max ? lista : [...lista, id];
}

async function api<T>(u: string, init?: RequestInit): Promise<T> {
  const r = await fetch(u, { headers: { 'Content-Type': 'application/json' }, ...init });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) throw new Error(d.message || (r.status === 404 ? 'Most nie zna tej trasy — zrestartuj most.' : `HTTP ${r.status}`));
  return d as T;
}

export function utworzZakladkeGolDnia(pole: HTMLElement, { doStudia, komunikat }: { doStudia: (id: string) => void; komunikat: (t: string, blad?: boolean) => void }) {
  const S = {
    stan: null as Stan | null, mecze: [] as Mecz[], mecz: null as Mecz | null, gole: null as Gol[] | null, zrodla: [] as string[],
    komp: [] as Pozycja[],   // ⚽⚽ kompilacja: kilka meczów w jednym odcinku
    narrator: '', wspol: [] as string[], wideo: 'napisy', pracuje: null as string | null, otwarty: null as string | null,
    edycja: null as Scenariusz | null, kanaly: [] as { id: string; nazwa: string }[], glosy: null as Glosy | null, glosyStada: {} as Record<string, { profil?: string; voicestudio?: string }>,
  };
  const N = () => S.stan?.narratorzy ?? {};
  const MAX = () => S.stan?.maxWspol ?? 3;
  const imie = (k: string) => `${N()[k]?.emoji ?? ''} ${N()[k]?.imie ?? k}`;

  const zajety = (co: string, fn: () => Promise<void>) => async () => {
    S.pracuje = co; rysuj();
    try { await fn(); } catch (e) { komunikat(`⚽ ${(e as Error).message}`, true); } finally { S.pracuje = null; rysuj(); }
  };
  async function odswiez(): Promise<void> {
    try {
      S.stan = await api<Stan>('/api/gol-dnia');
      if (!S.narrator) { S.narrator = S.stan.ustawienia.narrator; }
      rysuj();
    } catch (e) { pole.replaceChildren(el('div', { class: 'info' }, `⚠ ${(e as Error).message}`)); }
  }
  async function wczytajPomocnicze(): Promise<void> {
    S.kanaly = await api<{ kanaly: { id: string; nazwa: string }[] }>('/api/youtube/kanaly').then((d) => d.kanaly ?? []).catch(() => []);
    S.glosy = await api<Glosy>('/api/glos/glosy').catch(() => null);
    S.glosyStada = await api<{ glosy: Record<string, { profil?: string; voicestudio?: string }> }>('/api/glos/stado').then((d) => d.glosy ?? {}).catch(() => ({}));
  }
  const ustaw = (z: Record<string, unknown>) => api('/api/gol-dnia/ustawienia', { method: 'PUT', body: JSON.stringify(z) }).then(odswiez).catch((e) => komunikat((e as Error).message, true));

  // ── 🗣️ głos jednej osoby ze składu ──
  const naWartosc = (g?: { profil?: string; voicestudio?: string }) => (g?.voicestudio ? `voicestudio:${g.voicestudio}` : g?.profil ? `profil:${g.profil}` : '');
  function wyborGlosu(id: string): HTMLElement {
    const sel = el('select', { title: `Głos: ${N()[id]?.imie ?? id}` }, el('option', { value: '' }, 'Piper (domyślny)'));
    if (S.glosy?.katedra.length) sel.append(el('optgroup', { label: 'Profile Katedry' }, S.glosy.katedra.map((p) => el('option', { value: `profil:${p.id}` }, `${p.nazwa} · ${p.przewod}`))));
    if (S.glosy?.voicestudio.profile.length) sel.append(el('optgroup', { label: `VoiceStudio${S.glosy.voicestudio.zywe ? '' : ' (śpi)'}` }, S.glosy.voicestudio.profile.map((p) => el('option', { value: `voicestudio:${p.id}` }, p.nazwa))));
    sel.value = naWartosc(S.glosyStada[id]);
    sel.addEventListener('change', async () => {
      const v = sel.value;
      const glos = v.startsWith('voicestudio:') ? { voicestudio: v.slice(12) } : v.startsWith('profil:') ? { profil: v.slice(7) } : null;
      try { await api('/api/glos/stado', { method: 'PUT', body: JSON.stringify({ id, glos }) }); S.glosyStada[id] = glos ?? {}; komunikat(`🗣️ ${imie(id)}: barwa zapisana.`); }
      catch (e) { komunikat(`🗣️ ${(e as Error).message}`, true); }
    });
    const test = el('button', { class: 'przycisk maly', onclick: async () => {
      try { const r = await fetch('/api/voice/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: `Cześć, tu ${N()[id]?.imie ?? id}.`, teogochi: id }) }); if (r.ok) void new Audio(URL.createObjectURL(await r.blob())).play(); else komunikat('🗣️ głos nie odpowiedział', true); } catch { komunikat('🗣️ głos nie odpowiedział', true); }
    } }, '▶');
    return el('div', { class: 'wiersz' }, el('span', { class: 'imieGlosu' }, imie(id)), sel, test);
  }

  // ── rysowanie ──
  function sekcjaMeczu(st: Stan): HTMLElement {
    const ligi = el('select', { onchange: (e) => void ustaw({ liga: Number((e.target as HTMLSelectElement).value) }) }, Object.entries(st.ligi).map(([id, n]) => el('option', { value: id }, n)));
    ligi.value = String(st.ustawienia.liga);
    const wynik = el('div', {});
    wynik.append(el('div', { class: 'rzad' }, ligi,
      el('button', { class: 'przycisk', disabled: !!S.pracuje, onclick: zajety('mecze', async () => { S.mecze = (await api<{ mecze: Mecz[] }>(`/api/gol-dnia/mecze?liga=${st.ustawienia.liga}`)).mecze; S.mecz = null; S.gole = null; komunikat(`📋 ${S.mecze.length} meczów ${st.ligi[st.ustawienia.liga] ?? ''}`); }) }, S.pracuje === 'mecze' ? '⟳' : '📋 Ostatnie mecze'),
      el('button', { class: 'przycisk', onclick: () => { S.mecz = { id: `r-${Date.now().toString(36)}`, liga: st.ligi[st.ustawienia.liga] ?? null, data: new Date().toISOString().slice(0, 10), gospodarze: '', goscie: '', wynik: [0, 0] }; S.gole = null; rysuj(); } }, '✎ Mecz ręcznie')));
    if (S.mecze.length) wynik.append(el('div', { class: 'mecze' }, S.mecze.map((m) => {
      const wKomp = S.komp.some((x) => x.mecz.id === m.id);
      return el('div', { class: 'meczWiersz' },
        el('button', { class: `mecz${S.mecz?.id === m.id ? ' wybrany' : ''}`, onclick: () => { S.mecz = m; S.gole = null; S.zrodla = []; rysuj(); } }, el('small', {}, m.data ?? ''), ` ${m.gospodarze} `, el('b', {}, `${m.wynik[0]}:${m.wynik[1]}`), ` ${m.goscie}`),
        el('button', { class: `chip${wKomp ? ' wybrany' : ''}`, title: wKomp ? 'Zdejmij z kompilacji' : 'Dodaj do kompilacji (kilka meczów w jednym odcinku)', onclick: () => przelaczKomp({ mecz: m, gole: null, zrodla: [] }) }, wKomp ? '✓⚽⚽' : '＋⚽⚽'));
    })));
    return wynik;
  }

  function przelaczKomp(p: Pozycja): void {
    const i = S.komp.findIndex((x) => x.mecz.id === p.mecz.id);
    if (i >= 0) S.komp.splice(i, 1);
    else if (S.komp.length >= (S.stan?.maxMeczow ?? 6)) { komunikat(`⚽⚽ Kompilacja: najwyżej ${S.stan?.maxMeczow ?? 6} meczów.`, true); return; }
    else S.komp.push(p);
    rysuj();
  }
  /** ⚽⚽ Kompilacja: każdy mecz z faktami osobno (zwiad tu albo przy tworzeniu, albo wpisane). */
  function sekcjaKompilacji(): HTMLElement | null {
    if (!S.komp.length) return null;
    return el('div', { class: 'info komp' },
      el('div', { class: 'rzad' }, el('b', {}, `⚽⚽ Kompilacja — ${S.komp.length}/${S.stan?.maxMeczow ?? 6} meczów`), el('small', {}, S.komp.length < 2 ? 'dodaj jeszcze co najmniej jeden mecz (＋⚽⚽ przy meczu)' : 'jeden scenariusz: intro, zapowiedź każdego meczu z jego golami, outro; oprawa z klocków Klocki Football')),
      S.komp.map((p) => edytorFaktow(p, () => przelaczKomp(p))));
  }

  function sekcjaFaktow(): HTMLElement | null {
    const m = S.mecz; if (!m) return null;
    const box = edytorFaktow(S as unknown as Pozycja, null);
    const wKomp = S.komp.some((x) => x.mecz.id === m.id);
    box.append(el('div', { class: 'rzad' }, el('button', { class: 'przycisk', onclick: () => { if (!wKomp) { przelaczKomp({ mecz: m, gole: S.gole, zrodla: S.zrodla }); S.mecz = null; S.gole = null; rysuj(); } } , disabled: wKomp || !m.gospodarze || !m.goscie }, wKomp ? '✓ w kompilacji' : '＋⚽⚽ do kompilacji')));
    return box;
  }

  /** Edytor jednego meczu: drużyny (mecz ręczny), 🔭 zwiad, ✎ gole, źródła. */
  function edytorFaktow(poz: Pozycja, usun: (() => void) | null): HTMLElement {
    const m = poz.mecz;
    const box = el('div', { class: 'info' });
    if (m.id.startsWith('r-')) {
      const pole2 = (v: string, ph: string, f: (x: string) => void) => el('input', { type: 'text', value: v, placeholder: ph, class: 'krotkie', oninput: (e) => f((e.target as HTMLInputElement).value) });
      const liczba = (i: 0 | 1) => el('input', { type: 'number', min: 0, max: 20, value: m.wynik[i], class: 'liczba', oninput: (e) => { m.wynik[i] = Number((e.target as HTMLInputElement).value) || 0; } });
      box.append(el('div', { class: 'rzad' }, pole2(m.gospodarze, 'gospodarze', (x) => { m.gospodarze = x; }), liczba(0), ':', liczba(1), pole2(m.goscie, 'goście', (x) => { m.goscie = x; }), el('input', { type: 'date', value: m.data ?? '', oninput: (e) => { m.data = (e.target as HTMLInputElement).value; } })));
    } else box.append(el('div', { class: 'rzad' }, el('b', {}, `${m.gospodarze} ${m.wynik[0]}:${m.wynik[1]} ${m.goscie}`), ` ${m.data ?? ''}`, usun && el('button', { class: 'przycisk maly usun', title: 'Zdejmij z kompilacji', onclick: usun }, '✕')));
    box.append(el('div', { class: 'rzad' },
      el('button', { class: 'przycisk', disabled: !!S.pracuje, onclick: zajety('fakty', async () => { const d = await api<{ gole: Gol[]; zrodla: string[]; dostawca?: string | null; pominieci?: string[] }>('/api/gol-dnia/fakty', { method: 'POST', body: JSON.stringify({ mecz: m }) }); poz.gole = d.gole; poz.zrodla = d.zrodla; komunikat(`⚽ ${m.gospodarze} – ${m.goscie}: ${d.gole.length} ${odmiana(d.gole.length, 'bramka', 'bramki', 'bramek')}, zgodne z wynikiem${d.dostawca ? ` · zwiad: ${d.dostawca}` : ''}${d.pominieci?.length ? ` (wcześniej: ${d.pominieci.join(' · ')})` : ''}`); }) }, S.pracuje === 'fakty' ? '⟳ Zwiadowca szuka…' : '🔭 Zbierz fakty bramek'),
      el('button', { class: 'przycisk', onclick: () => { poz.gole = Array.from({ length: m.wynik[0] + m.wynik[1] }, (_, i) => ({ minuta: '', strzelec: '', druzyna: i < m.wynik[0] ? 'gospodarze' : 'goscie', asysta: null, opis: null })); rysuj(); } }, '✎ Wpiszę sam')));
    box.append(el('div', { class: 'uwaga' }, 'Fakty najpierw z osi zdarzeń TheSportsDB (darmowe, bez modelu: minuta, strzelec, asysta, karny). Gdy oś niepełna (darmowy klucz = 5 zdarzeń meczu), Zwiadowca szuka w sieci kluczem chmury z Kibla (auto: Claude → Gemini). Inaczej „✎ Wpiszę sam”. Liczba goli musi zgadzać się z wynikiem.'));
    if (poz.gole) {
      poz.gole.forEach((g) => {
        const zmien = (k: keyof Gol) => (e: Event) => { (g as unknown as Record<string, unknown>)[k] = (e.target as HTMLInputElement).value || null; };
        const druz = el('select', { onchange: zmien('druzyna') }, el('option', { value: 'gospodarze' }, m.gospodarze || 'gospodarze'), el('option', { value: 'goscie' }, m.goscie || 'goście'));
        druz.value = g.druzyna ?? 'gospodarze';
        box.append(el('div', { class: 'rzad gol' },
          el('input', { type: 'text', value: g.minuta, placeholder: 'min', class: 'liczba', oninput: zmien('minuta') }),
          el('input', { type: 'text', value: g.strzelec, placeholder: 'strzelec', class: 'krotkie', oninput: zmien('strzelec') }), druz,
          el('input', { type: 'text', value: g.asysta ?? '', placeholder: 'asysta', class: 'krotkie', oninput: zmien('asysta') }),
          el('input', { type: 'text', value: g.opis ?? '', placeholder: 'opis akcji', class: 'dlugie', oninput: zmien('opis') })));
      });
      if (poz.zrodla.length) box.append(el('div', { class: 'uwaga' }, `źródła: ${poz.zrodla.slice(0, 4).map((z) => z.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]).join(', ')}`));
    }
    return box;
  }

  function sekcjaSkladu(st: Stan): HTMLElement {
    const box = el('div', { class: 'info' });
    const chip = (id: string, n: Narrator, aktywny: boolean, onclick: () => void, dopisek = '') => el('button', { class: `chip${aktywny ? ' wybrany' : ''}`, title: n.temperament, onclick }, `${n.emoji} ${n.imie}${dopisek}`);
    for (const [rola, opis] of [['prowadzacy', '🦓🦁 Prowadzący studia'], ['stado', '🐾 Stado']] as const) {
      box.append(el('div', { class: 'rzad' }, el('small', {}, `${opis} — prowadzi:`), Object.entries(N()).filter(([, n]) => (n.rola ?? 'stado') === rola)
        .map(([id, n]) => chip(id, n, S.narrator === id, () => { S.narrator = id; S.wspol = S.wspol.filter((x) => x !== id); rysuj(); }))));
    }
    box.append(el('div', { class: 'uwaga' }, N()[S.narrator]?.temperament ?? ''));
    box.append(el('div', { class: 'rzad' }, el('small', {}, `👥 współprowadzący (do ${MAX()}, kolejność = kto komentuje gol 1, 2, 3…):`),
      Object.entries(N()).filter(([id]) => id !== S.narrator).map(([id, n]) => {
        const nr = S.wspol.indexOf(id);
        return chip(id, n, nr >= 0, () => { S.wspol = przelaczWspol(S.wspol, id, S.narrator, MAX()); rysuj(); }, nr >= 0 ? ` ${nr + 1}` : '');
      })));
    box.append(el('div', { class: 'uwaga' }, S.wspol.length ? `${imie(S.narrator)}: intro, karta strzelca, outro · okrzyk i opis gola: ${S.wspol.map(imie).join(' → ')} po kolei` : 'Solo: prowadzący mówi wszystko.'));
    box.append(el('details', {}, el('summary', {}, '🗣️ Głosy składu (Głosy Stada pod id)'), [S.narrator, ...S.wspol].map(wyborGlosu)));
    const wideo = el('select', { onchange: (e) => { S.wideo = (e.target as HTMLSelectElement).value; } }, Object.entries(st.wideo ?? { napisy: '🎞️ kadry z napisami' }).map(([k, v]) => el('option', { value: k }, v)));
    wideo.value = S.wideo;
    const komp = S.komp.length >= 2;
    const pelne = (g: Gol[] | null) => !g || g.every((x) => x.strzelec && x.minuta);
    const gotowe = komp ? S.komp.every((p) => pelne(p.gole)) : !!S.mecz && !!S.gole && S.gole.every((g) => g.strzelec && g.minuta);
    box.append(el('div', { class: 'rzad' }, el('label', { class: 'inline' }, 'wideo ', wideo),
      el('button', { class: 'przycisk glowny', disabled: !!S.pracuje || !gotowe, onclick: zajety('odcinek', async () => {
        const cialo = komp
          ? { kompilacja: S.komp.map((p) => ({ mecz: p.mecz, gole: p.gole ?? undefined })), narrator: S.narrator, wspolprowadzacy: S.wspol, wideo: S.wideo }
          : { mecz: S.mecz, gole: S.gole ?? undefined, narrator: S.narrator, wspolprowadzacy: S.wspol, wideo: S.wideo };
        if (komp) komunikat(`⚽⚽ Zbieram fakty ${S.komp.filter((p) => !p.gole).length} meczów bez wpisanych goli i tworzę kompilację…`);
        const d = await api<{ odcinek: Odcinek }>('/api/gol-dnia', { method: 'POST', body: JSON.stringify(cialo) });
        komunikat(`${komp ? '⚽⚽ Kompilacja' : '⚽ Odcinek'} w kolejce — scenariusz, obrazy FLUX, potem głos albo Studio.`); S.otwarty = d.odcinek.id; S.mecz = null; S.gole = null; if (komp) S.komp = []; await odswiez();
      }) }, S.pracuje === 'odcinek' ? '⟳' : `🎬 ${komp ? `Zrób kompilację (${S.komp.length} ${odmiana(S.komp.length, 'mecz', 'mecze', 'meczów')})` : 'Zrób odcinek'} — ${[S.narrator, ...S.wspol].map(imie).join(' & ')}`)));
    return box;
  }

  function odcinekWiersz(o: Odcinek): HTMLElement {
    const sklad = [o.narrator, ...wspolOdcinka(o)];
    const tu = S.otwarty === o.id;
    const glowa = el('button', { class: 'odcinekGlowa', onclick: () => { S.otwarty = tu ? null : o.id; S.edycja = null; rysuj(); } },
      el('span', {}, sklad.map((k) => N()[k]?.emoji ?? '').join(''), ' ', el('b', {}, (o.mecze?.length ?? 0) > 1 ? `⚽⚽ ${o.mecze!.map((m) => `${m.gospodarze} ${m.wynik[0]}:${m.wynik[1]} ${m.goscie}`).join(' · ')}` : `${o.mecz.gospodarze} ${o.mecz.wynik[0]}:${o.mecz.wynik[1]} ${o.mecz.goscie}`), el('small', {}, ` · ${sklad.map((k) => N()[k]?.imie ?? k).join(' & ')} · ${o.jezyk}${o.wideo === 'studio' ? ' · 🎥' : ''}`)),
      el('code', {}, `${ETAPY.map((e) => ZNAK[o.etapy[e]?.stan] ?? '·').join(' ')} ${o.stan === 'gotowy' ? '✅' : o.stan === 'blad' ? '⚠' : o.stan === 'studio' ? '🎥' : '⟳'}`));
    const w = el('div', { class: 'odcinek' }, glowa);
    if (!tu) return w;
    w.append(el('div', { class: 'uwaga' }, ETAPY.map((e) => `${e}: ${o.etapy[e]?.stan ?? '—'}${o.etapy[e]?.powod ? ` (${o.etapy[e].powod})` : ''}`).join(' · ')));
    if (o.powod) w.append(el('div', { class: 'blad' }, `⚠ ${o.powod}`));
    if (o.uwagi?.length) w.append(el('div', { class: 'ostrzezenie' }, o.uwagi.join(' · ')));
    if (o.stan === 'studio') w.append(el('div', { class: 'info' }, '🎥 Scenariusz i obrazy gotowe — odcinek czeka na nagranie w Studiu. ', el('button', { class: 'przycisk glowny', onclick: () => doStudia(o.id) }, '🦓 Do Studia')));
    if (o.obrazy) w.append(el('div', { class: 'obrazy' }, [o.obrazy.intro, ...o.obrazy.gole.flatMap((g) => [g.karta, g.scena]), o.obrazy.wynik].map((p) => el('img', { src: `/api/gol-dnia/${o.id}/obraz/${p}`, alt: p }))));
    if (o.scenariusz && !S.edycja) {
      const kw = el('div', { class: 'scenariusz' }, el('div', {}, el('b', {}, 'Intro: '), o.scenariusz.intro));
      (o.scenariusz.mecze ?? []).forEach((z, k) => kw.append(el('div', {}, el('b', {}, `Mecz ${k + 1} (${o.mecze?.[k]?.gospodarze ?? ''} – ${o.mecze?.[k]?.goscie ?? ''}): `), z)));
      o.scenariusz.gole.forEach((g, i) => kw.append(el('div', {}, el('b', {}, `${o.gole[i]?.minuta}' ${o.gole[i]?.strzelec}: `), g.przed, ' ', el('i', {}, `„${g.okrzyk}”`), ' ', g.po)));
      kw.append(el('div', {}, el('b', {}, 'Outro: '), o.scenariusz.outro));
      w.append(kw);
    }
    if (S.edycja) {
      const e = S.edycja;
      const ta = (v: string, f: (x: string) => void) => el('textarea', { rows: 2, oninput: (x) => f((x.target as HTMLTextAreaElement).value) }, v);
      w.append(el('div', { class: 'edycja' }, el('small', {}, 'Intro'), ta(e.intro, (x) => { e.intro = x; }),
        (e.mecze ?? []).map((z, k) => el('input', { type: 'text', value: z, placeholder: `zapowiedź meczu ${k + 1}`, oninput: (x) => { e.mecze![k] = (x.target as HTMLInputElement).value; } })),
        e.gole.flatMap((g, i) => (['przed', 'okrzyk', 'po', 'scena'] as const).map((k) => el('input', { type: 'text', value: g[k], placeholder: `${i + 1} ${k}`, oninput: (x) => { g[k] = (x.target as HTMLInputElement).value; } }))),
        el('small', {}, 'Outro'), ta(e.outro, (x) => { e.outro = x; }),
        el('div', { class: 'rzad' },
          el('button', { class: 'przycisk glowny', onclick: zajety('popraw', async () => { await api(`/api/gol-dnia/${o.id}/scenariusz`, { method: 'PUT', body: JSON.stringify({ scenariusz: e }) }); S.edycja = null; komunikat('✎ Zapisane — mówca uczy się z poprawki, odcinek liczy się od nowa.'); await odswiez(); }) }, '💾 Zapisz i przerób'),
          el('button', { class: 'przycisk', onclick: () => { S.edycja = null; rysuj(); } }, 'Anuluj'))));
    }
    if (o.plik) w.append(el('video', { src: `/api/gol-dnia/${o.id}/wideo`, controls: true, class: 'wideo' }));
    if (o.studio?.plik && o.studio.plik !== o.plik) w.append(el('div', { class: 'uwaga' }, '🎥 Wersja ze Studia (obok):', el('video', { src: `/api/gol-dnia/${o.id}/wideo?studio=1`, controls: true, class: 'wideo' })));
    const pracuje = ['robi', 'w_kolejce'].includes(o.stan);
    w.append(el('div', { class: 'rzad' },
      o.scenariusz && !S.edycja && !pracuje && el('button', { class: 'przycisk', onclick: () => { S.edycja = JSON.parse(JSON.stringify(o.scenariusz)); rysuj(); } }, '✎ Popraw scenariusz'),
      o.scenariusz && o.obrazy && !pracuje && o.stan !== 'studio' && el('button', { class: 'przycisk', onclick: () => doStudia(o.id) }, '🎥 Nagraj w Studiu'),
      o.stan === 'blad' && el('button', { class: 'przycisk', onclick: zajety('ponow', async () => { await api(`/api/gol-dnia/${o.id}/ponow`, { method: 'POST', body: '{}' }); await odswiez(); }) }, '↻ Ponów'),
      el('button', { class: 'przycisk usun', onclick: zajety('usun', async () => { if (!confirm('Usunąć odcinek (pliki pracy)? Gotowy film w Montażowni zostaje.')) return; await api(`/api/gol-dnia/${o.id}`, { method: 'DELETE' }); await odswiez(); }) }, '🗑')));
    w.append(el('div', { class: 'rzad' }, el('small', {}, '🎙️ Ten sam mecz innym składem (prowadzący z wybranymi wyżej współprowadzącymi):'),
      Object.entries(N()).filter(([id]) => id !== o.narrator || S.wspol.length).map(([id, n]) => el('button', { class: 'chip', title: n.temperament, onclick: zajety('wersja', async () => {
        const d = await api<{ odcinek: Odcinek }>(`/api/gol-dnia/${o.id}/wersja`, { method: 'POST', body: JSON.stringify({ narrator: id, wspolprowadzacy: S.wspol.filter((x) => x !== id) }) });
        S.otwarty = d.odcinek.id; komunikat(`🎙️ Nowa wersja: ${imie(id)}${S.wspol.filter((x) => x !== id).length ? ` + ${S.wspol.filter((x) => x !== id).map(imie).join(', ')}` : ''}`); await odswiez();
      }) }, `${n.emoji} ${n.imie}`))));
    if (o.publikacja?.id || o.studio?.publikacja?.id) w.append(el('div', { class: 'ok' }, '📺 Opis od Kronikarza czeka na Twoje ✓ w Izbie (Impresariat → publikacje YouTube).'));
    return w;
  }

  function rysuj(): void {
    const st = S.stan; if (!st) return;
    const jezyk = el('select', { onchange: (e) => void ustaw({ jezyk: (e.target as HTMLSelectElement).value }) }, Object.entries(st.jezyki).map(([k, v]) => el('option', { value: k }, v)));
    jezyk.value = st.ustawienia.jezyk;
    const kanal = el('select', { title: 'Kanał programu (zakładasz go ręcznie w YouTube, potem „➕ Dodaj kanał” w Impresariacie)', onchange: (e) => void api('/api/gol-dnia/kanal', { method: 'PUT', body: JSON.stringify({ kanalId: (e.target as HTMLSelectElement).value || null }) }).then(odswiez).catch((x) => komunikat((x as Error).message, true)) },
      el('option', { value: '' }, 'kanał: domyślny'), S.kanaly.map((k) => el('option', { value: k.id }, `📺 ${k.nazwa}`)));
    kanal.value = st.kanal?.kanalId ?? '';
    pole.replaceChildren(...([
      el('div', { class: 'rzad' }, jezyk, kanal),
      el('p', { class: 'uwaga' }, 'Obraz nie pochodzi z nagrań meczów — Katedra rysuje gole z FAKTÓW (wynik z TheSportsDB, strzelcy od Zwiadowcy ze źródłami, sprawdzeni wynikiem). Stworki TeOgochi w barwach drużyn, bez prawdziwych twarzy i herbów.'),
      el('h3', {}, '1. Mecz'), sekcjaMeczu(st),
      S.mecz || S.komp.length ? el('h3', {}, '2. Fakty i skład') : null, sekcjaFaktow(), sekcjaKompilacji(), S.mecz || S.komp.length >= 2 ? sekcjaSkladu(st) : null,
      el('h3', {}, `Odcinki (${st.odcinki.length})`), ...st.odcinki.slice(0, 15).map(odcinekWiersz),
    ] as (Node | null)[]).filter((x): x is Node => !!x));
  }

  let timer = 0;
  return {
    async pokaz(): Promise<void> { await wczytajPomocnicze(); await odswiez(); window.clearInterval(timer); timer = window.setInterval(() => { if (!S.edycja && !S.pracuje && !pole.contains(document.activeElement)) void odswiez(); }, 8000); },
    ukryj(): void { window.clearInterval(timer); },
    stan: () => S,
  };
}
