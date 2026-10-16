/**
 * 📺 Ekrany LED za sceną Studia Zebrra Football — łuk paneli pokazuje OMAWIANY mecz z faktów odcinka: drużyny w ich
 * barwach, wynik (także „po bramce”), minutę, kartę strzelca i sceny gola narysowane przez FLUX
 * (`/api/gol-dnia/:id/obraz/:plik`).
 *
 * PRAWA: herbów klubów NIE pokazujemy (znaki towarowe). Odznaka to NASZ rysunek: tarcza w dwóch barwach drużyny
 * z monogramem (most: `monogram()`), bez kształtów i symboli prawdziwych herbów.
 */
import * as THREE from 'three';
import { kontrast, zawin, nazwaOkresu, linkNaEkranie, type Barwy, type Ekran, type Gol, type Mecz, type Wystep } from './plan';

const W = 2048, H = 512, PANELI = 8;

export interface MeczEkranow { mecz: Mecz; barwy: Barwy; monogramy: { gospodarze: string; goscie: string } }
/** `mecze` = kompilacja (kilka meczów w odcinku); pola mecz/barwy/monogramy = mecz pokazywany teraz. */
export interface DaneEkranow { id: string; mecz: Mecz; gole: Gol[]; barwy: Barwy; monogramy: { gospodarze: string; goscie: string }; jezyk: string; mecze?: MeczEkranow[]; taniec?: Wystep[] }
/** 🩰 Logo Zebrra Sports (public/) — plansze programu i belka. */
export const LOGO = new Image();
LOGO.decoding = 'async'; LOGO.src = './zebrra-sports-logo.png';
export const logoGotowe = (): boolean => LOGO.complete && LOGO.naturalWidth > 0;
/** Dane z meczem nr `k` kompilacji na wierzchu (pojedynczy mecz = bez zmian). */
export function widokMeczu(d: DaneEkranow, k: number): DaneEkranow {
  const m = d.mecze?.[k];
  return m ? { ...d, mecz: m.mecz, barwy: m.barwy, monogramy: m.monogramy } : d;
}
export interface Ekrany {
  pokaz(e: Ekran | null): void; dane(d: DaneEkranow): void; rysuj(dt: number, energia: number, akcent: string | null): void; zniszcz(): void;
  /** 🩰 Klip występu nr `i` (wideo z mostu; gra wyciszony, gdy ekran go pokazuje) — także dla hologramu studia futurystycznego. */
  klip(i: number): HTMLVideoElement | null;
}

/** Odznaka-monogram (nasz wzór, nie herb): tarcza, barwa 1, pas barwy 2, monogram w kontrastowym kolorze. */
export function rysujOdznake(g: CanvasRenderingContext2D, x: number, y: number, r: number, barwy: [string, string], tekst: string): void {
  g.save();
  g.translate(x, y);
  const tarcza = new Path2D();
  tarcza.moveTo(-r, -r * 0.9); tarcza.lineTo(r, -r * 0.9); tarcza.lineTo(r, r * 0.15);
  tarcza.quadraticCurveTo(r * 0.9, r * 0.8, 0, r * 1.1); tarcza.quadraticCurveTo(-r * 0.9, r * 0.8, -r, r * 0.15); tarcza.closePath();
  g.shadowColor = barwy[0]; g.shadowBlur = r * 0.4;
  g.fillStyle = barwy[0]; g.fill(tarcza);
  g.shadowBlur = 0;
  g.save(); g.clip(tarcza);
  g.fillStyle = barwy[1];
  g.fillRect(-r * 0.22, -r, r * 0.44, r * 2.2);   // pionowy pas w drugiej barwie
  g.restore();
  g.lineWidth = r * 0.08; g.strokeStyle = '#ffffffcc'; g.stroke(tarcza);
  const lit = tekst.length > 2 ? 0.62 : 0.8;
  g.font = `900 ${Math.round(r * lit)}px system-ui, 'Segoe UI', sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = r * 0.12; g.strokeStyle = barwy[0]; g.strokeText(tekst, 0, r * 0.05);
  g.fillStyle = kontrast(barwy[0]) === '#000000' && kontrast(barwy[1]) === '#000000' ? '#111111' : '#ffffff';
  g.fillText(tekst, 0, r * 0.05);
  g.restore();
}

export function utworzEkrany(scena: THREE.Object3D): Ekrany {
  const plotno = document.createElement('canvas');
  plotno.width = W; plotno.height = H;
  const g = plotno.getContext('2d')!;
  const tekstura = new THREE.CanvasTexture(plotno);
  tekstura.colorSpace = THREE.SRGBColorSpace;
  tekstura.wrapS = THREE.RepeatWrapping; tekstura.repeat.x = -1;   // od środka łuku obraz nie jest lustrzany
  tekstura.anisotropy = 4;
  const R = 7.2, LUK = 1.75, WYS = 3.4;
  const ekran = new THREE.Mesh(new THREE.CylinderGeometry(R, R, WYS, 72, 1, true, Math.PI - LUK / 2, LUK),
    new THREE.MeshBasicMaterial({ map: tekstura, side: THREE.BackSide, toneMapped: false }));
  ekran.position.set(0, 2.55, 0.6);
  scena.add(ekran);
  const ramaMat = new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.5, metalness: 0.6 });
  const rama: THREE.Mesh[] = [];
  for (let i = 0; i <= PANELI; i++) {
    const a = Math.PI - LUK / 2 + (i / PANELI) * LUK;
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.12, WYS + 0.3, 0.12), ramaMat);
    s.position.set(Math.sin(a) * (R - 0.04), 2.55, Math.cos(a) * (R - 0.04) + 0.6);
    scena.add(s); rama.push(s);
  }

  let baza: DaneEkranow | null = null;
  let d: DaneEkranow | null = null;   // baza z meczem bieżącego ekranu na wierzchu (kompilacja)
  let co: Ekran | null = null;
  let czas = 0, odZmiany = 0;
  const obrazy = new Map<string, HTMLImageElement>();
  const obraz = (plik: string | null): HTMLImageElement | null => {
    if (!plik || !d) return null;
    const u = `/api/gol-dnia/${d.id}/obraz/${plik}`;
    let im = obrazy.get(u);
    if (!im) { im = new Image(); im.decoding = 'async'; im.src = u; obrazy.set(u, im); }
    return im.complete && im.naturalWidth ? im : null;
  };
  const en = () => d?.jezyk === 'en';
  // 🩰 klipy występów: <video> wyciszone (dźwięk studia = głosy i podkład), grają tylko na ekranie, który je pokazuje
  let klipy: HTMLVideoElement[] = [];
  const zwolnijKlipy = () => { for (const v of klipy) { v.pause(); v.removeAttribute('src'); v.load(); } klipy = []; };
  const grajKlip = (i: number | null) => klipy.forEach((v, j) => { if (j === i) { if (v.paused) void v.play().catch(() => {}); } else if (!v.paused) v.pause(); });
  const druzyna = (s: 'gospodarze' | 'goscie' | null) => (s === 'goscie' ? 'goscie' : 'gospodarze');

  function obrazW(im: HTMLImageElement | null, x: number, y: number, w: number, h: number, ramka: string): void {
    g.save();
    const p = new Path2D(); p.roundRect(x, y, w, h, 18);
    g.fillStyle = '#050a14'; g.fill(p);
    if (im) {
      g.clip(p);
      const sk = Math.max(w / im.naturalWidth, h / im.naturalHeight) * (1 + 0.04 * Math.min(1, odZmiany / 6));   // wolny najazd
      const iw = im.naturalWidth * sk, ih = im.naturalHeight * sk;
      g.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
    } else {
      g.fillStyle = '#64748b'; g.font = '600 28px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(en() ? 'drawing…' : 'rysunek…', x + w / 2, y + h / 2);
    }
    g.restore();
    g.lineWidth = 6; g.strokeStyle = ramka; g.stroke(p);
  }
  function tekst(t: string, x: number, y: number, rozmiar: number, kolor = '#fff', waga = 800, wyr: CanvasTextAlign = 'center'): void {
    g.font = `${waga} ${rozmiar}px system-ui, 'Segoe UI', sans-serif`; g.textAlign = wyr; g.textBaseline = 'middle';
    g.fillStyle = kolor; g.fillText(t, x, y);
  }
  function wynikPanel(x: number, y: number, w: [number, number], skala = 1): void {
    if (!d) return;
    rysujOdznake(g, x - 190 * skala, y, 62 * skala, d.barwy.gospodarze, d.monogramy.gospodarze);
    rysujOdznake(g, x + 190 * skala, y, 62 * skala, d.barwy.goscie, d.monogramy.goscie);
    tekst(`${w[0]} : ${w[1]}`, x, y + 4 * skala, 110 * skala, '#ffffff', 900);
  }

  /** Klip w ramce (contain, czarne pasy) — klatka filmu, a gdy jeszcze się nie wczytał: napis. */
  function klipW(v: HTMLVideoElement | null, x: number, y: number, w: number, h: number, ramka: string): void {
    g.save();
    const p = new Path2D(); p.roundRect(x, y, w, h, 18);
    g.fillStyle = '#000'; g.fill(p); g.clip(p);
    if (v && v.readyState >= 2 && v.videoWidth) {
      const sk = Math.min(w / v.videoWidth, h / v.videoHeight);
      g.drawImage(v, x + (w - v.videoWidth * sk) / 2, y + (h - v.videoHeight * sk) / 2, v.videoWidth * sk, v.videoHeight * sk);
    } else tekst(en() ? 'loading the performance…' : 'wczytuję występ…', x + w / 2, y + h / 2, 30, '#64748b', 600);
    g.restore();
    g.lineWidth = 6; g.strokeStyle = ramka; g.stroke(p);
  }
  /** Pasek procentu (takt / energia / różnorodność). */
  function pasek(etyk: string, proc: number, x: number, y: number, w: number, kolor: string): void {
    tekst(etyk, x, y, 30, '#e2e8f0', 700, 'left');
    g.fillStyle = '#1e293b'; g.fillRect(x + 250, y - 12, w - 330, 24);
    g.fillStyle = kolor; g.fillRect(x + 250, y - 12, ((w - 330) * Math.max(0, Math.min(100, proc))) / 100, 24);
    tekst(`${proc}%`, x + w, y, 30, '#ffffff', 800, 'right');
  }
  /** 🩰 Ekrany odcinka tanecznego: plansza programu, występ (klip + fakty), tablica ocen. Nic spoza faktów z mostu. */
  function rysujTaniec(e: Ekran, puls: number): void {
    const T = baza?.taniec ?? [];
    const E = en();
    if (e.tryb === 'taniecIntro') {
      if (logoGotowe()) g.drawImage(LOGO, W / 2 - 600, 70, 360, 360);
      tekst('ZEBRRA SPORTS', W / 2 + 160, 170, 110, '#ffffff', 900);
      tekst(E ? '🩰 DANCE' : '🩰 TANIEC', W / 2 + 160, 280, 70, '#f0abfc', 900);
      tekst(T.map((w) => w.tancerz).join('  ·  '), W / 2 + 160, 380, 40, '#e2e8f0', 700);
      return;
    }
    if (e.tryb === 'taniecKoniec') {
      tekst(E ? "TONIGHT'S SCORES" : 'OCENY WIECZORU', W / 2, 60, 46, '#f0abfc', 800);
      const wiersz = Math.min(120, (H - 120) / Math.max(1, T.length));
      T.forEach((w, i) => {
        const y = 120 + wiersz * (i + 0.5);
        tekst(w.tancerz, W / 2 - 80, y, wiersz * 0.42, '#ffffff', 800, 'right');
        tekst(`${w.ocena.wynik}`, W / 2 + 40, y, wiersz * 0.6, '#fde047', 900);
        tekst(w.ranga, W / 2 + 170, y, wiersz * 0.5, '#f0abfc', 900);
        tekst(w.utwor.tytul, W / 2 + 260, y, wiersz * 0.3, '#94a3b8', 600, 'left');
      });
      return;
    }
    if (e.tryb !== 'taniec') return;
    const w = T[e.wystep];
    if (!w) return;
    klipW(klipy[e.wystep] ?? null, W / 2 - 660, 40, 760, H - 130, '#e879f9');
    tekst(linkNaEkranie(w.link), W / 2 - 280, H - 45, 30, w.link ? '#fde047' : '#94a3b8', 700);
    const x = W / 2 + 150, sz = 560;
    tekst(w.tancerz.toUpperCase(), x, 80, 60, '#ffffff', 900, 'left');
    tekst(`♪ ${w.utwor.tytul} · ${w.utwor.bpm} BPM`, x, 140, 32, '#c4b5fd', 700, 'left');
    if (e.pole === 'ocena') {
      tekst(`${w.ocena.wynik}`, x + 90, 250, 130 + 6 * puls, '#fde047', 900);
      tekst(E ? `/100 · rank ${w.ranga}` : `/100 · ranga ${w.ranga}`, x + 190, 255, 44, '#ffffff', 800, 'left');
      pasek(E ? 'timing' : 'takt', w.ocena.takt, x, 340, sz, '#38bdf8');
      pasek(E ? 'energy' : 'energia', w.ocena.energia, x, 385, sz, '#f97316');
      pasek(E ? 'variety' : 'różnorodność', w.ocena.roznorodnosc, x, 430, sz, '#a3e635');
      if (w.turnieje.length) tekst(`🏆 ${w.turnieje.map((o) => nazwaOkresu(o, E)).join(' · ')}`, x, 478, 28, '#fde68a', 700, 'left');
    } else if (e.pole === 'ruchy') {
      tekst(E ? `${w.ruchow} moves · ${w.frazy} phrases × ${w.fraza ?? '?'} beats` : `${w.ruchow} ruchów · ${w.frazy} fraz × ${w.fraza ?? '?'} uderzeń`, x, 210, 34, '#e2e8f0', 700, 'left');
      w.ruchy.forEach((r, i) => tekst(`${i + 1}. ${r}`, x, 280 + i * 56, 40, '#ffffff', 800, 'left'));
      if (w.najmocniejszy) tekst(`⚡ ${w.najmocniejszy}`, x, 460, 34, '#f97316', 800, 'left');
    } else {
      tekst(E ? 'NOW ON THE FLOOR' : 'TERAZ NA PARKIECIE', x, 240, 40, '#f0abfc', 900, 'left');
      tekst(`${w.ocena.wynik}/100 · ${w.ranga}`, x, 320, 56, '#fde047', 900, 'left');
      if (w.gameShow?.tytul) zawin(w.gameShow.tytul, 30, 2).forEach((l, i) => tekst(i ? l : `🎪 ${l}`, x, 400 + i * 40, 30, '#c4b5fd', 700, 'left'));
    }
  }

  function rysuj(dt: number, energia: number, akcent: string | null): void {
    czas += dt; odZmiany += dt;
    d = baza && co ? widokMeczu(baza, co.mecz ?? 0) : baza;
    const puls = 0.5 + 0.5 * Math.sin(czas * (2 + energia * 6));
    // tło: noc stadionu, pasy murawy i poświata w barwie akcentu (oś Kompozytora albo barwa drużyny)
    const tlo = g.createLinearGradient(0, 0, 0, H);
    tlo.addColorStop(0, '#04122a'); tlo.addColorStop(1, '#020610');
    g.fillStyle = tlo; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#06301e44' : '#0a3d2644'; g.fillRect(i * (W / 16), H * 0.72, W / 16, H * 0.28); }
    const blask = akcent ?? '#22c55e';
    const gr = g.createRadialGradient(W / 2, H * 0.55, 20, W / 2, H * 0.55, W * 0.6);
    gr.addColorStop(0, `${blask}${Math.round(40 + 60 * energia * puls).toString(16).padStart(2, '0')}`); gr.addColorStop(1, '#00000000');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const taniec = !!co && (co.tryb === 'taniec' || co.tryb === 'taniecIntro' || co.tryb === 'taniecKoniec');
    grajKlip(co?.tryb === 'taniec' ? co.wystep : null);
    if (!d || !co) {
      tekst('ZEBRRA SPORTS', W / 2, H / 2 - 20, 120, '#ffffff', 900);
      tekst(baza?.taniec ? (en() ? 'dance · scored by the Katedra bridge' : 'taniec · ocena mostu Katedry') : en() ? 'goals drawn from the facts · by Katedra OtakOS' : 'gole rysowane z faktów · Katedra OtakOS', W / 2, H / 2 + 80, 34, '#86efac', 600);
    } else if (taniec) {
      rysujTaniec(co, puls);
    } else if (co.tryb === 'mecz') {
      const m = d.mecz;
      tekst([m.liga, m.data].filter(Boolean).join(' · ').toUpperCase(), W / 2, 60, 34, '#86efac', 700);
      rysujOdznake(g, W / 2 - 520, H / 2 + 10, 120, d.barwy.gospodarze, d.monogramy.gospodarze);
      rysujOdznake(g, W / 2 + 520, H / 2 + 10, 120, d.barwy.goscie, d.monogramy.goscie);
      tekst('VS', W / 2, H / 2 + 6, 120 + 10 * puls, '#ffffff', 900);
      tekst(m.gospodarze, W / 2 - 520, H - 70, 46, '#fff', 800);
      tekst(m.goscie, W / 2 + 520, H - 70, 46, '#fff', 800);
    } else if (co.tryb === 'strzelec') {
      const gol = d.gole[co.gol];
      const b = d.barwy[druzyna(gol?.druzyna ?? null)];
      obrazW(obraz(co.obraz), 120, 40, 620, H - 80, b[0]);
      tekst(`${gol?.minuta ?? ''}'`, 900, 150, 140, b[0] === '#ffffff' ? b[1] : '#ffffff', 900);
      const linie = zawin(gol?.strzelec ?? '', 18, 2);
      linie.forEach((l, i) => tekst(l.toUpperCase(), 1480, (linie.length > 1 ? 115 : 150) + i * 74, 64, '#ffffff', 900));
      rysujOdznake(g, 1080, 380, 70, b, d.monogramy[druzyna(gol?.druzyna ?? null)]);
      tekst(gol?.druzyna === 'goscie' ? d.mecz.goscie : d.mecz.gospodarze, 1200, 380, 46, '#e2e8f0', 700, 'left');
      if (gol?.karny) tekst(en() ? 'PENALTY' : 'RZUT KARNY', 1700, 380, 40, '#fde047', 800);
    } else if (co.tryb === 'gol') {
      const gol = d.gole[co.gol];
      const b = d.barwy[druzyna(gol?.druzyna ?? null)];
      const migaj = Math.sin(odZmiany * 14) > -0.2;
      g.fillStyle = `${b[0]}55`; g.fillRect(0, 0, W, H);
      obrazW(obraz(co.obraz), 80, 50, 760, H - 100, b[1]);
      if (migaj) { g.save(); g.shadowColor = b[0]; g.shadowBlur = 40; tekst(en() ? 'GOAL!' : 'GOL!', 1420, 190, 210, '#ffffff', 900); g.restore(); }
      wynikPanel(1420, 390, co.wynikPo, 0.8);
    } else if (co.tryb === 'bramka') {
      const gol = d.gole[co.gol];
      const b = d.barwy[druzyna(gol?.druzyna ?? null)];
      obrazW(obraz(co.obraz), 360, 30, 1328, H - 150, b[0]);
      g.fillStyle = '#000000aa'; g.fillRect(0, H - 110, W, 110);
      g.fillStyle = b[0]; g.fillRect(0, H - 110, 18, 110);
      // środek łuku jest w kadrze kamery — tam pasek z faktami gola
      tekst(`${gol?.minuta ?? ''}'  ${gol?.strzelec ?? ''}${gol?.asysta ? `  ·  ${en() ? 'assist' : 'asysta'}: ${gol.asysta}` : ''}`, W / 2 - 120, H - 55, 44, '#ffffff', 800, 'right');
      tekst(`${d.monogramy.gospodarze} ${co.wynikPo[0]}:${co.wynikPo[1]} ${d.monogramy.goscie}`, W / 2 + 120, H - 55, 48, '#fde047', 900, 'left');
    } else if (baza?.mecze && baza.mecze.length > 1) {
      // kompilacja: tablica wszystkich wyników — odznaki-monogramy, nie herby
      const n = baza.mecze.length, wiersz = Math.min(110, (H - 110) / n);
      tekst(en() ? `FULL TIME · ${n} MATCHES` : `KONIEC · ${n} ${n >= 2 && n <= 4 ? 'MECZE' : 'MECZÓW'}`, W / 2, 50, 40, '#86efac', 800);
      baza.mecze.forEach((m, i) => {
        const y = 100 + wiersz * (i + 0.5);
        rysujOdznake(g, W / 2 - 330, y, wiersz * 0.36, m.barwy.gospodarze, m.monogramy.gospodarze);
        rysujOdznake(g, W / 2 + 330, y, wiersz * 0.36, m.barwy.goscie, m.monogramy.goscie);
        tekst(m.mecz.gospodarze, W / 2 - 400, y, wiersz * 0.36, '#e2e8f0', 700, 'right');
        tekst(m.mecz.goscie, W / 2 + 400, y, wiersz * 0.36, '#e2e8f0', 700, 'left');
        tekst(`${m.mecz.wynik[0]} : ${m.mecz.wynik[1]}`, W / 2, y + 2, wiersz * 0.55, '#ffffff', 900);
      });
    } else {
      tekst(en() ? 'FULL TIME' : 'KONIEC MECZU', W / 2, 70, 46, '#86efac', 800);
      wynikPanel(W / 2, H / 2 + 20, d.mecz.wynik, 1.5);
      tekst(`${d.mecz.gospodarze}  –  ${d.mecz.goscie}`, W / 2, H - 50, 40, '#e2e8f0', 700);
    }
    g.fillStyle = '#000';
    for (let i = 1; i < PANELI; i++) g.fillRect((i / PANELI) * W - 3, 0, 6, H);
    tekstura.needsUpdate = true;
  }

  return {
    pokaz(e) { if (JSON.stringify(e) !== JSON.stringify(co)) { co = e; odZmiany = 0; } },
    dane(x) {
      baza = x; d = x; obrazy.clear();
      zwolnijKlipy();
      klipy = (x.taniec ?? []).map((w) => { const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.src = w.klipUrl; return v; });
    },
    rysuj,
    klip: (i) => klipy[i] ?? null,
    zniszcz() {
      zwolnijKlipy(); ekran.geometry.dispose(); (ekran.material as THREE.Material).dispose(); tekstura.dispose(); for (const s of rama) s.geometry.dispose(); ramaMat.dispose(); },
  };
}
