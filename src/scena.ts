/**
 * 🎬 Scena Studia Zebrra Football — studio telewizyjne (nie scena taneczna): błyszcząca czarna podłoga, okrągła
 * murawa pod prowadzącymi, stół prezenterski z pasem LED, kratownica z reflektorami (widoczne stożki światła),
 * łuk ekranów LED z meczem (ekrany.ts). Kamera: plan ogólny na intro/wynik, bliżej mówiącego, najazd na gola.
 *
 * WebGL rysuje do własnego płótna 1280×720, a kadr (to, co widać i co się nagrywa) to płótno 2D, na którym po każdej
 * klatce dochodzą belki: logo programu, wynik na żywo i napis z imieniem mówcy — nagranie = dokładnie ten kadr.
 */
import * as THREE from 'three';
import { utworzEkrany, rysujOdznake, widokMeczu, LOGO, logoGotowe, type DaneEkranow, type Ekrany } from './ekrany';
import { zawin, nazwaOkresu, type Ekran } from './plan';
import type { Prowadzacy, Chwila } from './prowadzacy';
import type { StanUst } from './usta';
import { OBRAZ_STUDIA, LINIA_STOLU, PANELE, okladka, naKadr, kameraStolu, miejscaFuturystyczne, type RodzajStudia } from './futurystyczne';

export const SZER = 1280, WYS = 720;

function murawa(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#15803d' : '#16a34a'; g.fillRect(0, (i * 1024) / 12, 1024, 1024 / 12 + 1); }
  g.strokeStyle = '#f0fdf4cc'; g.lineWidth = 10;
  g.beginPath(); g.arc(512, 512, 300, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(0, 512); g.lineTo(1024, 512); g.stroke();
  g.beginPath(); g.arc(512, 512, 14, 0, Math.PI * 2); g.fillStyle = '#f0fdf4'; g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function napisLed(tekst: string): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 2048, 0);
  gr.addColorStop(0, '#052e16'); gr.addColorStop(0.5, '#065f46'); gr.addColorStop(1, '#052e16');
  g.fillStyle = gr; g.fillRect(0, 0, 2048, 128);
  g.font = '900 78px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.shadowColor = '#22c55e'; g.shadowBlur = 24;
  g.fillText(tekst, 1024, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface KadrStanu {
  ekran: Ekran | null; mowca: string | null; chwila: Chwila; napis: { imie: string; kolor: string; tekst: string } | null;
  energia: number; akcent: string | null; wynik: [number, number] | null;
  /** Mecz kompilacji, którego wynik pokazuje belka (0 = jedyny). */
  mecz?: number;
  /** 🩰 Belka odcinka tanecznego zamiast wyniku meczu: „Wizz · 74/100 · B”. */
  belkaTanca?: string | null;
}
export interface Scena {
  kadr: HTMLCanvasElement;
  ekrany: Ekrany;
  dane(d: DaneEkranow): void;
  ustawProwadzacych(p: Prowadzacy[], miejsca: number[]): void;
  /** 🏟️ klasyczne 3D albo 🌌 futurystyczne (kadr Suwerena, prowadzący za stołem). */
  ustawStudio(r: RodzajStudia): void;
  studio(): RodzajStudia;
  klatka(dt: number, s: KadrStanu, usta: (kto: string) => StanUst | null): void;
  zniszcz(): void;
}

export function utworzScene(kadr: HTMLCanvasElement): Scena {
  kadr.width = SZER; kadr.height = WYS;
  const k2 = kadr.getContext('2d')!;
  const gl = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, alpha: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(1); renderer.setSize(SZER, WYS, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  const scena = new THREE.Scene();
  scena.background = new THREE.Color('#030712');
  scena.fog = new THREE.Fog('#030712', 12, 26);
  const kamera = new THREE.PerspectiveCamera(38, SZER / WYS, 0.1, 60);
  // 🌌 studio futurystyczne: kamera ortograficzna — głowa u góry, biodra na linii stołu obrazu
  const ko = kameraStolu();
  const kameraStol = new THREE.OrthographicCamera(ko.left, ko.right, ko.top, ko.bottom, 0.1, 60);
  kameraStol.position.set(0, 0, 10);
  // wnętrze studia 3D — w futurystycznym chowane (tłem jest obraz)
  const wnetrze = new THREE.Group();
  scena.add(wnetrze);

  // podłoga i murawa
  const podloga = new THREE.Mesh(new THREE.CircleGeometry(16, 64), new THREE.MeshStandardMaterial({ color: '#05070d', roughness: 0.18, metalness: 0.7 }));
  podloga.rotation.x = -Math.PI / 2; podloga.receiveShadow = true; wnetrze.add(podloga);
  const trawa = murawa();
  const scenaKolo = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.5, 0.12, 64), [new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.6, roughness: 0.3 }), new THREE.MeshStandardMaterial({ map: trawa, roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: '#0f172a' })]);
  scenaKolo.position.y = 0.06; scenaKolo.receiveShadow = true; wnetrze.add(scenaKolo);
  const obwodka = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.025, 8, 96), new THREE.MeshBasicMaterial({ color: '#22c55e', toneMapped: false }));
  obwodka.rotation.x = Math.PI / 2; obwodka.position.y = 0.125; wnetrze.add(obwodka);
  // stół prezenterski z pasem LED
  const ledTekst = napisLed('🦓 ZEBRRA SPORTS');
  const stol = new THREE.Group();
  const blat = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.08, 0.9), new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.25, metalness: 0.2 }));
  blat.position.y = 0.74; blat.castShadow = true; stol.add(blat);
  const front = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.62, 0.06), new THREE.MeshBasicMaterial({ map: ledTekst, toneMapped: false }));
  front.position.set(0, 0.4, 0.42); stol.add(front);
  const korpus = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.68, 0.8), new THREE.MeshStandardMaterial({ color: '#0b1220', roughness: 0.4, metalness: 0.5 }));
  korpus.position.y = 0.36; stol.add(korpus);
  stol.position.set(0, 0.12, 1.45); wnetrze.add(stol);
  // światło: ogólne, kontra, reflektory na kratownicy (z widocznymi stożkami)
  scena.add(new THREE.HemisphereLight('#a5b4fc', '#0b1020', 0.55));
  const klucz = new THREE.DirectionalLight('#fff7ed', 1.6); klucz.position.set(3, 7, 6); klucz.castShadow = true; klucz.shadow.mapSize.set(1024, 1024); scena.add(klucz);
  const kontra = new THREE.DirectionalLight('#60a5fa', 0.9); kontra.position.set(-4, 5, -6); scena.add(kontra);
  const krata = new THREE.Mesh(new THREE.BoxGeometry(10, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.8, roughness: 0.3 }));
  krata.position.set(0, 5.6, 2.2); wnetrze.add(krata);
  const stozkiMat: THREE.MeshBasicMaterial[] = [];
  const reflektory: THREE.SpotLight[] = [];
  for (const [i, x] of [-3.6, -1.2, 1.2, 3.6].entries()) {
    const kol = i % 2 ? '#22c55e' : '#f8fafc';
    const sp = new THREE.SpotLight(kol, 22, 14, 0.42, 0.6, 1.2);
    sp.position.set(x, 5.5, 2.2); sp.target.position.set(x * 0.35, 0, 0.2);
    scena.add(sp, sp.target); reflektory.push(sp);
    const m = new THREE.MeshBasicMaterial({ color: kol, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    stozkiMat.push(m);
    const st = new THREE.Mesh(new THREE.ConeGeometry(1.9, 5.4, 32, 1, true), m);
    st.position.set(x * 0.67, 2.8, 1.2);
    st.lookAt(sp.position); st.rotateX(Math.PI / 2);
    wnetrze.add(st);
    const lampa = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.3, 16), new THREE.MeshStandardMaterial({ color: '#111827', emissive: kol, emissiveIntensity: 0.6 }));
    lampa.position.copy(sp.position); wnetrze.add(lampa);
  }
  const ekrany = utworzEkrany(wnetrze);

  let prowadzacy: Prowadzacy[] = [];
  let miejsca: number[] = [0];
  const cel = new THREE.Vector3(0, 1.45, 0), poz = new THREE.Vector3(0, 2.0, 7.4);
  const celC = cel.clone(), pozC = poz.clone();
  let t = 0, dane: DaneEkranow | null = null;
  let rodzaj: RodzajStudia = 'klasyczne';
  const tlo = new Image(); tlo.decoding = 'async';
  const tloGotowe = () => tlo.complete && tlo.naturalWidth > 0;
  const obrazy = new Map<string, HTMLImageElement>();
  const obrazOdcinka = (plik: string | null): HTMLImageElement | null => {
    if (!plik || !dane) return null;
    const u = `/api/gol-dnia/${dane.id}/obraz/${plik}`;
    let im = obrazy.get(u);
    if (!im) { im = new Image(); im.src = u; obrazy.set(u, im); }
    return im.complete && im.naturalWidth ? im : null;
  };

  /** Pozycje prowadzących: klasyczne (miejsca z plan.ts, na scenie) albo za stołem z obrazu. */
  function rozstaw(): void {
    const fut = rodzaj === 'futurystyczne';
    const m = fut ? miejscaFuturystyczne(prowadzacy.length, okladka(tlo.naturalWidth || 3168, tlo.naturalHeight || 1344, SZER, WYS), SZER, ko) : miejsca;
    prowadzacy.forEach((x, i) => {
      x.grupa.position.set(m[i] ?? 0, fut ? 0 : 0.12, fut ? 0 : 0.25);
      x.grupa.rotation.y = fut ? -(m[i] ?? 0) * 0.08 : -(m[i] ?? 0) * 0.16;   // lekko do środka
    });
  }

  /** 🌌 Hologram na szybie studia: lewy = fakty meczu (odznaki-monogramy, wynik, strzelec), prawy = scena gola z FLUX. */
  function rysujHolo(s: KadrStanu, o: { x: number; y: number; w: number; h: number }): void {
    const prost = (p: { x0: number; x1: number; y0: number; y1: number }) => { const [x0, y0] = naKadr(p.x0, p.y0, o), [x1, y1] = naKadr(p.x1, p.y1, o); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
    const L = prost(PANELE.lewy), P = prost(PANELE.prawy);
    const dm = dane ? widokMeczu(dane, s.mecz ?? 0) : null;
    const en = dane?.jezyk === 'en';
    const puls = 0.85 + 0.15 * Math.sin(t * 3);
    k2.save();
    for (const r of [L, P]) { k2.fillStyle = 'rgba(2,12,22,0.82)'; k2.fillRect(r.x, r.y, r.w, r.h); k2.strokeStyle = `rgba(110,231,183,${0.55 * puls})`; k2.lineWidth = 2; k2.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2); }
    k2.textAlign = 'center'; k2.textBaseline = 'middle';
    const tekst = (t2: string, x: number, y: number, px: number, kolor = '#e0fdf4', waga = 800) => { k2.font = `${waga} ${px}px system-ui, sans-serif`; k2.fillStyle = kolor; k2.fillText(t2, x, y, L.w - 14); };
    const cx = L.x + L.w / 2;
    const T = dane?.taniec;
    if (!dm || !s.ekran) { tekst('ZEBRRA', cx, L.y + L.h * 0.42, 30, '#ffffff', 900); tekst('SPORTS', cx, L.y + L.h * 0.62, 22, '#6ee7b7'); }
    else if (T && s.ekran.tryb === 'taniec') {
      // 🩰 lewy: fakty występu (ocena mostu, ranga, turnieje); prawy: klip występu
      const w = T[s.ekran.wystep];
      if (w) {
        tekst(w.tancerz.toUpperCase(), cx, L.y + L.h * 0.14, 15, '#fde68a', 900);
        tekst(`${w.ocena.wynik}`, cx, L.y + L.h * 0.4, 40 * puls, '#ffffff', 900);
        tekst(`/100 · ${w.ranga}`, cx, L.y + L.h * 0.58, 15, '#f0abfc', 800);
        tekst(s.ekran.pole === 'ruchy' ? (w.najmocniejszy ?? '') : `⏱ ${w.ocena.takt}% · ⚡ ${w.ocena.energia}% · 🎨 ${w.ocena.roznorodnosc}%`, cx, L.y + L.h * 0.74, 11, '#a7f3d0', 700);
        tekst(w.turnieje.length ? `🏆 ${nazwaOkresu(w.turnieje[0], en)}` : `♪ ${w.utwor.tytul}`, cx, L.y + L.h * 0.88, 11, '#6ee7b7', 600);
      }
    } else if (T) { tekst('ZEBRRA SPORTS', cx, L.y + L.h * 0.36, 18, '#ffffff', 900); tekst(en ? '🩰 DANCE' : '🩰 TANIEC', cx, L.y + L.h * 0.56, 16, '#f0abfc', 800); T.forEach((w, i) => tekst(`${w.tancerz} ${w.ocena.wynik}`, cx, L.y + L.h * (0.72 + i * 0.09), 11, '#a7f3d0', 700)); }
    else {
      const e = s.ekran;
      const odz = (x: number, y: number, r: number, str: 'gospodarze' | 'goscie') => rysujOdznake(k2, x, y, r, dm.barwy[str], dm.monogramy[str]);
      const gol = 'gol' in e ? dane!.gole[e.gol] : null;
      if (e.tryb === 'mecz') { odz(L.x + L.w * 0.25, L.y + L.h * 0.42, 22, 'gospodarze'); odz(L.x + L.w * 0.75, L.y + L.h * 0.42, 22, 'goscie'); tekst('VS', cx, L.y + L.h * 0.42, 22, '#ffffff', 900); tekst(`${dm.mecz.gospodarze} – ${dm.mecz.goscie}`, cx, L.y + L.h * 0.78, 13, '#a7f3d0', 700); tekst([dm.mecz.liga, dm.mecz.data].filter(Boolean).join(' · '), cx, L.y + L.h * 0.12, 11, '#6ee7b7', 600); }
      else if (e.tryb === 'wynik') {
        if (dane?.mecze && dane.mecze.length > 1) dane.mecze.forEach((m, i) => tekst(`${m.monogramy.gospodarze} ${m.mecz.wynik[0]}:${m.mecz.wynik[1]} ${m.monogramy.goscie}`, cx, L.y + L.h * ((i + 1) / (dane!.mecze!.length + 1)), 15, '#ffffff', 800));
        else { odz(L.x + L.w * 0.2, L.y + L.h * 0.5, 20, 'gospodarze'); odz(L.x + L.w * 0.8, L.y + L.h * 0.5, 20, 'goscie'); tekst(`${dm.mecz.wynik[0]} : ${dm.mecz.wynik[1]}`, cx, L.y + L.h * 0.5, 34, '#ffffff', 900); tekst(en ? 'FULL TIME' : 'KONIEC', cx, L.y + L.h * 0.14, 12, '#6ee7b7'); }
      } else {
        const str = gol?.druzyna === 'goscie' ? 'goscie' : 'gospodarze';
        if (e.tryb === 'gol') tekst(en ? 'GOAL!' : 'GOL!', cx, L.y + L.h * 0.24, 34 * puls, '#ffffff', 900);
        else tekst(`${gol?.minuta ?? ''}'`, cx, L.y + L.h * 0.22, 30, '#ffffff', 900);
        tekst((gol?.strzelec ?? '').toUpperCase(), cx, L.y + L.h * 0.48, 15, '#fde68a', 900);
        odz(L.x + L.w * 0.18, L.y + L.h * 0.76, 15, str);
        if ('wynikPo' in e) tekst(`${dm.monogramy.gospodarze} ${e.wynikPo[0]}:${e.wynikPo[1]} ${dm.monogramy.goscie}`, cx + 10, L.y + L.h * 0.76, 15, '#ffffff', 800);
        else tekst(str === 'goscie' ? dm.mecz.goscie : dm.mecz.gospodarze, cx + 10, L.y + L.h * 0.76, 12, '#a7f3d0', 700);
      }
    }
    // prawy: obraz bieżącego ekranu (karta strzelca / scena gola) albo intro; 🩰 taniec — klip występu
    const plik = s.ekran && 'obraz' in s.ekran ? s.ekran.obraz : null;
    const im = obrazOdcinka(plik);
    const v = s.ekran?.tryb === 'taniec' ? ekrany.klip(s.ekran.wystep) : null;
    if (v && v.readyState >= 2 && v.videoWidth) {
      k2.save(); k2.beginPath(); k2.rect(P.x + 3, P.y + 3, P.w - 6, P.h - 6); k2.clip();
      const sk = Math.min((P.w - 6) / v.videoWidth, (P.h - 6) / v.videoHeight);
      k2.fillStyle = '#000'; k2.fillRect(P.x + 3, P.y + 3, P.w - 6, P.h - 6);
      k2.drawImage(v, P.x + 3 + (P.w - 6 - v.videoWidth * sk) / 2, P.y + 3 + (P.h - 6 - v.videoHeight * sk) / 2, v.videoWidth * sk, v.videoHeight * sk);
      k2.restore();
    } else if (T && logoGotowe()) {
      const r = Math.min(P.w, P.h) * 0.8;
      k2.drawImage(LOGO, P.x + (P.w - r) / 2, P.y + (P.h - r) / 2, r, r);
    } else if (im) {
      k2.save(); k2.beginPath(); k2.rect(P.x + 3, P.y + 3, P.w - 6, P.h - 6); k2.clip();
      const sk = Math.max((P.w - 6) / im.naturalWidth, (P.h - 6) / im.naturalHeight);
      k2.globalAlpha = 0.92; k2.drawImage(im, P.x + 3 + (P.w - 6 - im.naturalWidth * sk) / 2, P.y + 3 + (P.h - 6 - im.naturalHeight * sk) / 2, im.naturalWidth * sk, im.naturalHeight * sk);
      k2.restore();
    } else { tekst('⚽', P.x + P.w / 2, P.y + P.h * 0.45, 40); tekst(dm ? `${dm.monogramy.gospodarze} · ${dm.monogramy.goscie}` : 'GOL DNIA', P.x + P.w / 2, P.y + P.h * 0.75, 14, '#6ee7b7'); }
    k2.restore();
  }

  function belki(s: KadrStanu): void {
    k2.save();
    // logo programu (lewy górny)
    k2.fillStyle = '#000000aa'; k2.beginPath(); k2.roundRect(28, 24, 330, 52, 12); k2.fill();
    k2.fillStyle = '#22c55e'; k2.fillRect(28, 24, 8, 52);
    k2.font = '900 26px system-ui, sans-serif'; k2.fillStyle = '#fff'; k2.textBaseline = 'middle'; k2.textAlign = 'left';
    if (logoGotowe()) {   // oficjalne logo Zebrra Sports na białym krążku (logo ma białe tło)
      k2.fillStyle = '#ffffff'; k2.beginPath(); k2.arc(66, 50, 24, 0, Math.PI * 2); k2.fill();
      k2.save(); k2.beginPath(); k2.arc(66, 50, 23, 0, Math.PI * 2); k2.clip(); k2.drawImage(LOGO, 43, 27, 46, 46); k2.restore();
      k2.fillStyle = '#fff'; k2.fillText('ZEBRRA SPORTS', 100, 51);
    } else k2.fillText('🦓 ZEBRRA SPORTS', 50, 51);
    if (s.belkaTanca) {
      k2.font = '800 24px system-ui, sans-serif';
      const w = Math.min(560, k2.measureText(s.belkaTanca).width + 70);
      k2.fillStyle = '#000000aa'; k2.beginPath(); k2.roundRect(SZER - w - 28, 24, w, 56, 12); k2.fill();
      k2.fillStyle = '#e879f9'; k2.fillRect(SZER - w - 28, 24, 8, 56);
      k2.fillStyle = '#fff'; k2.textAlign = 'center'; k2.fillText(`🩰 ${s.belkaTanca}`, SZER - 28 - w / 2 + 4, 53, w - 24);
      k2.textAlign = 'left';
    }
    // wynik na żywo (prawy górny) — odznaki-monogramy, nie herby
    const dm = dane ? widokMeczu(dane, s.mecz ?? 0) : null;
    if (dm && s.wynik) {
      k2.fillStyle = '#000000aa'; k2.beginPath(); k2.roundRect(SZER - 330, 24, 302, 60, 12); k2.fill();
      rysujOdznake(k2, SZER - 296, 54, 20, dm.barwy.gospodarze, dm.monogramy.gospodarze);
      rysujOdznake(k2, SZER - 62, 54, 20, dm.barwy.goscie, dm.monogramy.goscie);
      k2.font = '900 30px system-ui, sans-serif'; k2.textAlign = 'center'; k2.fillStyle = '#fff';
      k2.fillText(`${dm.monogramy.gospodarze} ${s.wynik[0]} : ${s.wynik[1]} ${dm.monogramy.goscie}`, SZER - 179, 55);
    }
    // napis: imię mówcy w jego barwie + kwestia
    if (s.napis) {
      const linie = zawin(s.napis.tekst, 64, 3);
      const h = 64 + linie.length * 38;
      const y = WYS - h - 34;
      k2.fillStyle = '#020617d9'; k2.beginPath(); k2.roundRect(60, y, SZER - 120, h, 16); k2.fill();
      k2.fillStyle = s.napis.kolor; k2.fillRect(60, y, 10, h);
      k2.font = '800 28px system-ui, sans-serif'; k2.textAlign = 'left'; k2.fillStyle = s.napis.kolor === '#f5f5f5' ? '#ffffff' : s.napis.kolor;
      k2.fillText(s.napis.imie, 92, y + 32);
      k2.font = '600 30px system-ui, sans-serif'; k2.fillStyle = '#f8fafc';
      linie.forEach((l, i) => k2.fillText(l, 92, y + 76 + i * 38));
    }
    k2.restore();
  }

  return {
    kadr, ekrany,
    dane(d) { dane = d; ekrany.dane(d); obrazy.clear(); },
    ustawProwadzacych(p, m) {
      for (const x of prowadzacy) { scena.remove(x.grupa); x.zwolnij(); }
      prowadzacy = p; miejsca = m;
      p.forEach((x) => {
        x.grupa.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
        scena.add(x.grupa);
      });
      rozstaw();
    },
    ustawStudio(r) {
      rodzaj = r;
      if (r === 'futurystyczne' && !tlo.src) { tlo.src = OBRAZ_STUDIA; tlo.onload = () => rozstaw(); }
      const fut = r === 'futurystyczne';
      wnetrze.visible = !fut;
      scena.background = fut ? null : new THREE.Color('#030712');
      scena.fog = fut ? null : new THREE.Fog('#030712', 12, 26);
      renderer.setClearColor(0x000000, fut ? 0 : 1);
      rozstaw();
    },
    studio: () => rodzaj,
    klatka(dt, s, usta) {
      t += dt;
      ekrany.pokaz(s.ekran);
      ekrany.rysuj(dt, s.energia, s.akcent);
      // prowadzący
      for (const p of prowadzacy) p.klatka(dt, p.kto === s.mowca ? usta(p.kto) : null, p.kto === s.mowca ? s.chwila : s.chwila === 'okrzyk' ? 'okrzyk' : 'stoi', s.energia);
      // kamera: ogólny (intro/wynik/brak mówcy), bliżej mówiącego, najazd na gola
      const i = prowadzacy.findIndex((p) => p.kto === s.mowca);
      const x = i >= 0 && prowadzacy.length > 1 ? miejsca[i] : 0;
      // 🩰 zapowiedź występu = najazd na ekran z klipem (jak gol); plansze tańca — plan ogólny
      const tr = s.ekran?.tryb;
      const plan = !s.ekran || tr === 'mecz' || tr === 'wynik' || tr === 'taniecIntro' || tr === 'taniecKoniec' ? 'ogolny'
        : tr === 'gol' || (tr === 'taniec' && s.ekran.pole === 'zapowiedz') ? 'gol' : 'blizej';
      if (plan === 'ogolny') { const dal = prowadzacy.length > 2 ? 1.6 : 0; cel.set(0, 1.75, 0); poz.set(Math.sin(t * 0.1) * 0.6, 2.05 + dal * 0.15, 8.4 + dal); }
      else if (plan === 'gol') { cel.set(0, 2.2, -1); poz.set(Math.sin(t * 0.4) * 0.3, 1.9, 5.4); }
      else { cel.set(x * 0.8, 1.55, 0.2); poz.set(x * 0.55 + Math.sin(t * 0.15) * 0.2, 1.75, 5.2); }
      const k = 1 - Math.exp(-dt * 1.6);
      celC.lerp(cel, k); pozC.lerp(poz, k);
      kamera.position.copy(pozC); kamera.lookAt(celC);
      // reflektory oddychają z energią podkładu, na golu migają
      const gol = s.ekran?.tryb === 'gol' || (s.ekran?.tryb === 'taniec' && s.ekran.pole === 'zapowiedz');
      reflektory.forEach((r, j) => { r.intensity = 18 + 10 * s.energia + (gol ? 14 * Math.max(0, Math.sin(t * 12 + j)) : 0); });
      stozkiMat.forEach((m) => { m.opacity = 0.05 + 0.05 * s.energia + (gol ? 0.05 : 0); });
      if (s.akcent) (obwodka.material as THREE.MeshBasicMaterial).color.set(s.akcent);
      if (rodzaj === 'futurystyczne') {
        // 🌌 tło z obrazu → hologramy → prowadzący → stół z tego samego obrazu NAD nimi → belki
        k2.fillStyle = '#020617'; k2.fillRect(0, 0, SZER, WYS);
        const o = okladka(tlo.naturalWidth || 3168, tlo.naturalHeight || 1344, SZER, WYS);
        if (tloGotowe()) k2.drawImage(tlo, o.x, o.y, o.w, o.h);
        rysujHolo(s, o);
        renderer.render(scena, kameraStol);
        k2.drawImage(gl, 0, 0, SZER, WYS);
        if (tloGotowe()) {
          const yS = o.y + LINIA_STOLU * o.h;
          const zrodloY = LINIA_STOLU * tlo.naturalHeight;
          k2.drawImage(tlo, 0, zrodloY, tlo.naturalWidth, tlo.naturalHeight - zrodloY, o.x, yS, o.w, o.h - (yS - o.y));
        }
        belki(s);
        return;
      }
      renderer.render(scena, kamera);
      k2.drawImage(gl, 0, 0, SZER, WYS);   // w tym samym zadaniu co render — bufor WebGL jeszcze jest
      belki(s);
    },
    zniszcz() {
      for (const x of prowadzacy) x.zwolnij();
      ekrany.zniszcz();
      scena.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []; for (const mt of mats) mt.dispose(); });
      trawa.dispose(); ledTekst.dispose(); renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
