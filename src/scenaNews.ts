/**
 * 📰 Scena Studia Zebrra News — 2.5D z wzoru Suwerena (newsPlan.ts). Kadr 1280×720 składa się warstwami:
 * obraz („cover”) → NASZ główny ekran (zakrywa globus, namalowanych prowadzących i bełkotliwy pasek) z nagłówkiem,
 * ilustracją (podpis „ilustracja AI”), źródłem i żywym paskiem nagłówków → ekrany boczne (ilustracja, dziedzina, region,
 * źródło, zegar) → prowadzący (WebGL, przezroczyste tło, kamera ortograficzna) → stół z TEGO SAMEGO obrazu nad nimi →
 * zbliżenie (kadrowanie: ekran albo mówiący) → belki (logo Zebrra Sports, „ZEBRRA NEWS”, data, imię mówcy + napis).
 */
import * as THREE from 'three';
import { zawin } from './plan';
import { okladka, ustawienie, wycinek, type Prost } from './studioMameLeon';
import { OBRAZ, EKRAN, PASEK, STOL, BOCZNE, SRODEK_EKRANU, miejscaNews, tekstPaska, przesunieciePaska, zegar, type NewsDnia } from './newsPlan';
import { LOGO, logoGotowe } from './ekrany';
import type { Prowadzacy, Chwila } from './prowadzacy';
import type { StanUst } from './usta';

export const SZER = 1280, WYS = 720;
const DZ: Record<string, [string, string, string]> = {   // ikona, pl, en
  konflikt: ['🕊️', 'KONFLIKTY', 'CONFLICTS'], polityka: ['🏛️', 'POLITYKA', 'POLITICS'], gospodarka: ['📈', 'GOSPODARKA', 'ECONOMY'], technologia: ['💡', 'TECHNOLOGIA', 'TECHNOLOGY'],
  nauka: ['🔬', 'NAUKA', 'SCIENCE'], kosmos: ['🚀', 'KOSMOS', 'SPACE'], klimat: ['🌦️', 'KLIMAT', 'CLIMATE'], zdrowie: ['🩺', 'ZDROWIE', 'HEALTH'], kultura: ['🎭', 'KULTURA', 'CULTURE'],
  sport: ['🏅', 'SPORT', 'SPORT'], swiat: ['🌍', 'ŚWIAT', 'WORLD'],
};
export interface KadrNews { news: number | null; tryb: 'intro' | 'news' | 'outro' | null; mowca: string | null; chwila: Chwila; plan: 'ogolny' | 'ekran' | 'mowca'; kto: string | null; napis: { imie: string; kolor: string; tekst: string } | null; t: number }
export interface ScenaNews { kadr: HTMLCanvasElement; dane(newsy: NewsDnia[], jezyk: string): void; ustawProwadzacych(p: Prowadzacy[]): void; klatka(dt: number, s: KadrNews, usta: (kto: string) => StanUst | null): void }

const UCHWYT = new WeakMap<Prowadzacy, THREE.Group>();
const uchwyt = (p: Prowadzacy) => { let h = UCHWYT.get(p); if (!h) { h = new THREE.Group(); h.add(p.grupa); UCHWYT.set(p, h); } return h; };

export function utworzScene(kadr: HTMLCanvasElement): ScenaNews {
  kadr.width = SZER; kadr.height = WYS;
  const k2 = kadr.getContext('2d')!;
  const pelny = document.createElement('canvas'); pelny.width = SZER; pelny.height = WYS;
  const g = pelny.getContext('2d')!;
  const gl = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, alpha: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(1); renderer.setSize(SZER, WYS, false); renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scena = new THREE.Scene();
  const K = 200;
  const kamera = new THREE.OrthographicCamera(-SZER / 2 / K, SZER / 2 / K, WYS / 2 / K, -WYS / 2 / K, 0.1, 60); kamera.position.set(0, 0, 10);
  scena.add(new THREE.HemisphereLight('#c4b5fd', '#1e1b4b', 0.9));
  const klucz = new THREE.DirectionalLight('#e0f2fe', 1.5); klucz.position.set(-2, 3, 6); scena.add(klucz);
  const fiolet = new THREE.PointLight('#a855f7', 3, 14, 1.2); fiolet.position.set(2, 2, 4); scena.add(fiolet);

  const tlo = new Image(); tlo.decoding = 'async'; tlo.src = OBRAZ;
  const tloGotowe = () => tlo.complete && tlo.naturalWidth > 0;
  const oklad = () => okladka(tlo.naturalWidth || 2000, tlo.naturalHeight || 848, SZER, WYS);
  const naKadr = (r: Prost, o = oklad()) => ({ x: o.x + r.x0 * o.w, y: o.y + r.y0 * o.h, w: (r.x1 - r.x0) * o.w, h: (r.y1 - r.y0) * o.h });
  let prowadzacy: Prowadzacy[] = [], newsy: NewsDnia[] = [], en = true, pasek = '';
  const glowy = new Map<string, [number, number]>();
  const zbl = { x: SZER / 2, y: WYS / 2, zoom: 1 };
  const obrazy = new Map<string, HTMLImageElement>();
  const obraz = (u: string | null) => { if (!u) return null; let im = obrazy.get(u); if (!im) { im = new Image(); im.src = u; obrazy.set(u, im); } return im.complete && im.naturalWidth ? im : null; };

  function rozstaw(): void {
    const o = oklad(), m = miejscaNews(prowadzacy.length);
    prowadzacy.forEach((p, i) => {
      const u = ustawienie(m[i], o, SZER, WYS, K), h = uchwyt(p);
      h.scale.setScalar(u.skala); h.position.set(u.x, u.y, 0); h.rotation.y = (0.5 - m[i].x) * 0.9;   // lekko do środka stołu
      glowy.set(p.kto, [o.x + m[i].x * o.w, o.y + (m[i].gora + (m[i].biodra - m[i].gora) * 0.3) * o.h]);
    });
  }
  tlo.onload = () => rozstaw();

  const tekst = (t: string, x: number, y: number, px: number, kolor = '#fff', waga = 800, wyr: CanvasTextAlign = 'left', max?: number) => {
    g.font = `${waga} ${px}px system-ui, 'Segoe UI', sans-serif`; g.textAlign = wyr; g.textBaseline = 'middle'; g.fillStyle = kolor; g.fillText(t, x, y, max);
  };
  function obrazW(im: HTMLImageElement, r: { x: number; y: number; w: number; h: number }): void {
    const sk = Math.max(r.w / im.naturalWidth, r.h / im.naturalHeight);
    g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip();
    g.drawImage(im, r.x + (r.w - im.naturalWidth * sk) / 2, r.y + (r.h - im.naturalHeight * sk) / 2, im.naturalWidth * sk, im.naturalHeight * sk);
    g.restore();
  }

  /** Nasz główny ekran: tło newsroomu, nagłówek newsa ze źródłem, ilustracja AI, pasek nagłówków z zegarem. */
  function ekran(s: KadrNews): void {
    const r = naKadr(EKRAN), p = naKadr(PASEK);
    const gr = g.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
    gr.addColorStop(0, '#1e1b4b'); gr.addColorStop(0.55, '#3b0764'); gr.addColorStop(1, '#0c4a6e');
    g.fillStyle = gr; g.fillRect(r.x, r.y, r.w, r.h);
    g.strokeStyle = 'rgba(103,232,249,0.12)'; g.lineWidth = 1;   // siatka newsroomu
    for (let x = r.x; x < r.x + r.w; x += 22) { g.beginPath(); g.moveTo(x, r.y); g.lineTo(x, p.y); g.stroke(); }
    for (let y = r.y; y < p.y; y += 22) { g.beginPath(); g.moveTo(r.x, y); g.lineTo(r.x + r.w, y); g.stroke(); }
    const n = s.news !== null ? newsy[s.news] : null;
    if (!n) {
      // plansza programu: globus z linii + nazwa
      const cx = r.x + r.w / 2, cy = r.y + (p.y - r.y) * 0.46, R = (p.y - r.y) * 0.36;
      g.strokeStyle = 'rgba(125,211,252,0.55)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
      for (let i = 1; i < 6; i++) { g.beginPath(); g.ellipse(cx, cy, R * Math.abs(Math.cos((i / 6) * Math.PI + s.t * 0.15)), R, 0, 0, Math.PI * 2); g.stroke(); }
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(cx, cy + (i * R) / 3, R * Math.sqrt(1 - (i / 3) ** 2), R * 0.12, 0, 0, Math.PI * 2); g.stroke(); }
      g.save(); g.shadowColor = '#a855f7'; g.shadowBlur = 18;
      tekst('ZEBRRA', cx, cy - R * 0.25, R * 0.42, '#f5f3ff', 900, 'center'); tekst('NEWS', cx, cy + R * 0.25, R * 0.42, '#67e8f9', 900, 'center');
      g.restore();
    } else {
      // środkowa kolumna (w duecie prowadzący stoją po bokach ekranu): dziedzina · region, ilustracja, nagłówek, źródło
      const kx = r.x + SRODEK_EKRANU.x0 * r.w, kw = (SRODEK_EKRANU.x1 - SRODEK_EKRANU.x0) * r.w, kc = kx + kw / 2;
      const dz = DZ[n.dziedzina] ?? DZ.swiat;
      const etykieta = `${en ? dz[2] : dz[1]} · ${n.region.toUpperCase()}`;
      g.font = '800 12px system-ui, sans-serif';
      const ew = g.measureText(etykieta).width + 14;
      g.fillStyle = n.powaga ? '#7f1d1d' : '#6d28d9'; g.fillRect(kc - ew / 2, r.y + 10, ew, 22);
      tekst(etykieta, kc, r.y + 21, 12, '#fff', 800, 'center');
      const ob = { x: kx, y: r.y + 38, w: kw, h: (p.y - r.y) * 0.42 };
      const im = obraz(n.obrazUrl);
      if (im) { obrazW(im, ob); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(ob.x, ob.y + ob.h - 16, 84, 16); tekst(en ? 'AI illustration' : 'ilustracja AI', ob.x + 5, ob.y + ob.h - 8, 10, '#e9d5ff', 600); }
      else { g.fillStyle = 'rgba(15,23,42,0.55)'; g.fillRect(ob.x, ob.y, ob.w, ob.h); tekst(dz[0], kc, ob.y + ob.h / 2, ob.h * 0.62, '#fff', 400, 'center'); }
      g.strokeStyle = 'rgba(103,232,249,0.6)'; g.lineWidth = 1.5; g.strokeRect(ob.x, ob.y, ob.w, ob.h);
      const linie = zawin(n.tytul, Math.max(16, Math.floor(kw / 9.6)), 3);
      linie.forEach((l, i) => tekst(l, kc, ob.y + ob.h + 18 + i * 21, 17, '#ffffff', 800, 'center', kw));
      tekst(`${en ? 'Source' : 'Źródło'}: ${n.zrodlo}`, kc, p.y - 12, 12, '#67e8f9', 700, 'center', kw);
    }
    g.strokeStyle = 'rgba(103,232,249,0.7)'; g.lineWidth = 2; g.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  }

  /** Pasek nagłówków (w miejscu bełkotu z wzoru) — rysowany NAD prowadzącymi jak belka telewizyjna, inaczej zasłaniają go torsy. */
  function pasekNaglowkow(s: KadrNews): void {
    const p = naKadr(PASEK);
    g.fillStyle = '#020617'; g.fillRect(p.x, p.y, p.w, p.h);
    g.fillStyle = '#dc2626'; g.fillRect(p.x, p.y, 92, p.h);
    tekst(en ? 'NEWS' : 'NEWSY', p.x + 46, p.y + p.h / 2, 17, '#fff', 900, 'center');
    const zg = zegar(new Date());
    g.fillStyle = '#4c1d95'; g.fillRect(p.x + p.w - 70, p.y, 70, p.h); tekst(zg.godzina, p.x + p.w - 35, p.y + p.h / 2, 16, '#fff', 800, 'center');
    if (pasek) {
      g.save(); g.beginPath(); g.rect(p.x + 96, p.y, p.w - 170, p.h); g.clip();
      g.font = '700 16px system-ui, sans-serif';
      const sz = g.measureText(pasek).width, dx = przesunieciePaska(s.t, sz);
      for (const x0 of [p.x + 96 + p.w - 170 - dx, p.x + 96 + p.w - 170 - dx + sz + 120]) tekst(pasek, x0, p.y + p.h / 2, 16, '#f1f5f9', 700);
      g.restore();
    }
  }

  /** Ekrany boczne: tylko gdy jest odcinek; prawy dolny (LIVE) zostaje z wzoru. */
  function boczne(s: KadrNews): void {
    if (!newsy.length) return;
    const n = s.news !== null ? newsy[s.news] : null;
    const pole = (r: Prost, kolor = '#0f172a') => { const k = naKadr(r); g.fillStyle = kolor; g.fillRect(k.x, k.y, k.w, k.h); g.strokeStyle = 'rgba(167,139,250,0.7)'; g.lineWidth = 1.5; g.strokeRect(k.x, k.y, k.w, k.h); return k; };
    const lg = pole(BOCZNE.lewyGora), ls = pole(BOCZNE.lewySrodek, '#1e1b4b'), ld = pole(BOCZNE.lewyDol), pg = pole(BOCZNE.prawyGora, '#1e1b4b'), ps = pole(BOCZNE.prawySrodek);
    const dz = DZ[n?.dziedzina ?? 'swiat'] ?? DZ.swiat;
    const im = obraz(n?.obrazUrl ?? null);
    if (im) obrazW(im, lg); else tekst(dz[0], lg.x + lg.w / 2, lg.y + lg.h / 2, lg.h * 0.55, '#fff', 400, 'center');
    tekst(n ? (en ? dz[2] : dz[1]) : 'ZEBRRA', ls.x + ls.w / 2, ls.y + ls.h / 2, 11, '#e9d5ff', 900, 'center', ls.w - 6);
    tekst('🌍', ld.x + ld.w / 2, ld.y + ld.h * 0.35, ld.h * 0.32, '#fff', 400, 'center');
    tekst((n?.region ?? (en ? 'world' : 'świat')).toUpperCase(), ld.x + ld.w / 2, ld.y + ld.h * 0.78, 9, '#a5f3fc', 800, 'center', ld.w - 6);
    tekst(en ? 'SOURCE' : 'ŹRÓDŁO', pg.x + pg.w / 2, pg.y + pg.h * 0.3, 8, '#c4b5fd', 700, 'center');
    tekst(n?.zrodlo ?? `${newsy.length} news`, pg.x + pg.w / 2, pg.y + pg.h * 0.62, 10, '#fff', 900, 'center', pg.w - 6);
    const zg = zegar(new Date());
    tekst(zg.godzina, ps.x + ps.w / 2, ps.y + ps.h * 0.42, 16, '#67e8f9', 900, 'center'); tekst(zg.data, ps.x + ps.w / 2, ps.y + ps.h * 0.75, 8, '#e2e8f0', 700, 'center');
  }

  function belki(s: KadrNews): void {
    k2.save(); k2.textBaseline = 'middle'; k2.textAlign = 'left';
    k2.fillStyle = '#000000b0'; k2.beginPath(); k2.roundRect(28, 24, 300, 52, 12); k2.fill();
    if (logoGotowe()) { k2.fillStyle = '#fff'; k2.beginPath(); k2.arc(62, 50, 22, 0, Math.PI * 2); k2.fill(); k2.save(); k2.beginPath(); k2.arc(62, 50, 21, 0, Math.PI * 2); k2.clip(); k2.drawImage(LOGO, 41, 29, 42, 42); k2.restore(); }
    k2.font = '900 25px system-ui, sans-serif'; k2.fillStyle = '#fff'; k2.fillText('ZEBRRA NEWS', 96, 51);
    const zg = zegar(new Date());
    k2.fillStyle = '#000000b0'; k2.beginPath(); k2.roundRect(SZER - 210, 24, 182, 52, 12); k2.fill();
    k2.fillStyle = '#dc2626'; k2.beginPath(); k2.arc(SZER - 188, 50, 7, 0, Math.PI * 2); k2.fill();
    k2.font = '800 22px system-ui, sans-serif'; k2.fillStyle = '#fff'; k2.fillText(`${zg.godzina} · ${zg.data.slice(0, 5)}`, SZER - 172, 51);
    if (s.napis) {
      const linie = zawin(s.napis.tekst, 64, 3);
      const h = 64 + linie.length * 38, y = WYS - h - 34;
      k2.fillStyle = '#0f0a24e8'; k2.beginPath(); k2.roundRect(60, y, SZER - 120, h, 16); k2.fill();
      k2.fillStyle = s.napis.kolor; k2.fillRect(60, y, 10, h);
      k2.font = '800 28px system-ui, sans-serif'; k2.fillStyle = s.napis.kolor === '#f5f5f5' ? '#fff' : s.napis.kolor; k2.fillText(s.napis.imie, 92, y + 32);
      k2.font = '600 30px system-ui, sans-serif'; k2.fillStyle = '#f8fafc'; linie.forEach((l, i) => k2.fillText(l, 92, y + 76 + i * 38));
    }
    k2.restore();
  }

  return {
    kadr,
    dane(n, jezyk) { newsy = n; en = jezyk === 'en'; pasek = tekstPaska(n); obrazy.clear(); },
    ustawProwadzacych(p) {
      for (const x of prowadzacy) { scena.remove(uchwyt(x)); x.zwolnij(); }
      prowadzacy = p; for (const x of p) scena.add(uchwyt(x));
      rozstaw();
    },
    klatka(dt, s, usta) {
      for (const p of prowadzacy) p.klatka(dt, p.kto === s.mowca ? usta(p.kto) : null, p.kto === s.mowca ? s.chwila : 'stoi', 0.3);
      const o = oklad();
      g.fillStyle = '#0b0716'; g.fillRect(0, 0, SZER, WYS);
      if (tloGotowe()) g.drawImage(tlo, o.x, o.y, o.w, o.h);
      ekran(s); boczne(s);
      renderer.render(scena, kamera); g.drawImage(gl, 0, 0, SZER, WYS); pasekNaglowkow(s);
      if (tloGotowe()) { const wi = tlo.naturalWidth, hi = tlo.naturalHeight; g.drawImage(tlo, STOL.x0 * wi, STOL.y0 * hi, (STOL.x1 - STOL.x0) * wi, (STOL.y1 - STOL.y0) * hi, o.x + STOL.x0 * o.w, o.y + STOL.y0 * o.h, (STOL.x1 - STOL.x0) * o.w, (STOL.y1 - STOL.y0) * o.h); }
      const e = naKadr(EKRAN), gh = s.kto ? glowy.get(s.kto) : null;
      const cel = s.plan === 'ekran' ? { x: e.x + e.w / 2, y: e.y + e.h / 2, zoom: 1.3 } : s.plan === 'mowca' && gh ? { x: gh[0], y: gh[1] + WYS * 0.1, zoom: 1.45 } : { x: SZER / 2, y: WYS / 2, zoom: 1 };
      const k = 1 - Math.exp(-dt * 1.8);
      zbl.x += (cel.x - zbl.x) * k; zbl.y += (cel.y - zbl.y) * k; zbl.zoom += (cel.zoom - zbl.zoom) * k;
      const w = wycinek(zbl.x, zbl.y, zbl.zoom, SZER, WYS);
      k2.drawImage(pelny, w.x, w.y, w.w, w.h, 0, 0, SZER, WYS);
      belki(s);
    },
  };
}
