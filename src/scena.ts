/**
 * 🎬 Scena Studia Zebrra Football — studio telewizyjne (nie scena taneczna): błyszcząca czarna podłoga, okrągła
 * murawa pod prowadzącymi, stół prezenterski z pasem LED, kratownica z reflektorami (widoczne stożki światła),
 * łuk ekranów LED z meczem (ekrany.ts). Kamera: plan ogólny na intro/wynik, bliżej mówiącego, najazd na gola.
 *
 * WebGL rysuje do własnego płótna 1280×720, a kadr (to, co widać i co się nagrywa) to płótno 2D, na którym po każdej
 * klatce dochodzą belki: logo programu, wynik na żywo i napis z imieniem mówcy — nagranie = dokładnie ten kadr.
 */
import * as THREE from 'three';
import { utworzEkrany, rysujOdznake, type DaneEkranow, type Ekrany } from './ekrany';
import { zawin, type Ekran } from './plan';
import type { Prowadzacy, Chwila } from './prowadzacy';
import type { StanUst } from './usta';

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
}
export interface Scena {
  kadr: HTMLCanvasElement;
  ekrany: Ekrany;
  dane(d: DaneEkranow): void;
  ustawProwadzacych(p: Prowadzacy[], miejsca: number[]): void;
  klatka(dt: number, s: KadrStanu, usta: (kto: string) => StanUst | null): void;
  zniszcz(): void;
}

export function utworzScene(kadr: HTMLCanvasElement): Scena {
  kadr.width = SZER; kadr.height = WYS;
  const k2 = kadr.getContext('2d')!;
  const gl = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(1); renderer.setSize(SZER, WYS, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  const scena = new THREE.Scene();
  scena.background = new THREE.Color('#030712');
  scena.fog = new THREE.Fog('#030712', 12, 26);
  const kamera = new THREE.PerspectiveCamera(38, SZER / WYS, 0.1, 60);

  // podłoga i murawa
  const podloga = new THREE.Mesh(new THREE.CircleGeometry(16, 64), new THREE.MeshStandardMaterial({ color: '#05070d', roughness: 0.18, metalness: 0.7 }));
  podloga.rotation.x = -Math.PI / 2; podloga.receiveShadow = true; scena.add(podloga);
  const trawa = murawa();
  const scenaKolo = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.5, 0.12, 64), [new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.6, roughness: 0.3 }), new THREE.MeshStandardMaterial({ map: trawa, roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: '#0f172a' })]);
  scenaKolo.position.y = 0.06; scenaKolo.receiveShadow = true; scena.add(scenaKolo);
  const obwodka = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.025, 8, 96), new THREE.MeshBasicMaterial({ color: '#22c55e', toneMapped: false }));
  obwodka.rotation.x = Math.PI / 2; obwodka.position.y = 0.125; scena.add(obwodka);
  // stół prezenterski z pasem LED
  const ledTekst = napisLed('🦓 ZEBRRA FOOTBALL · GOL DNIA');
  const stol = new THREE.Group();
  const blat = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.08, 0.9), new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.25, metalness: 0.2 }));
  blat.position.y = 0.74; blat.castShadow = true; stol.add(blat);
  const front = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.62, 0.06), new THREE.MeshBasicMaterial({ map: ledTekst, toneMapped: false }));
  front.position.set(0, 0.4, 0.42); stol.add(front);
  const korpus = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.68, 0.8), new THREE.MeshStandardMaterial({ color: '#0b1220', roughness: 0.4, metalness: 0.5 }));
  korpus.position.y = 0.36; stol.add(korpus);
  stol.position.set(0, 0.12, 1.45); scena.add(stol);
  // światło: ogólne, kontra, reflektory na kratownicy (z widocznymi stożkami)
  scena.add(new THREE.HemisphereLight('#a5b4fc', '#0b1020', 0.55));
  const klucz = new THREE.DirectionalLight('#fff7ed', 1.6); klucz.position.set(3, 7, 6); klucz.castShadow = true; klucz.shadow.mapSize.set(1024, 1024); scena.add(klucz);
  const kontra = new THREE.DirectionalLight('#60a5fa', 0.9); kontra.position.set(-4, 5, -6); scena.add(kontra);
  const krata = new THREE.Mesh(new THREE.BoxGeometry(10, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.8, roughness: 0.3 }));
  krata.position.set(0, 5.6, 2.2); scena.add(krata);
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
    scena.add(st);
    const lampa = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.3, 16), new THREE.MeshStandardMaterial({ color: '#111827', emissive: kol, emissiveIntensity: 0.6 }));
    lampa.position.copy(sp.position); scena.add(lampa);
  }
  const ekrany = utworzEkrany(scena);

  let prowadzacy: Prowadzacy[] = [];
  let miejsca: number[] = [0];
  const cel = new THREE.Vector3(0, 1.45, 0), poz = new THREE.Vector3(0, 2.0, 7.4);
  const celC = cel.clone(), pozC = poz.clone();
  let t = 0, dane: DaneEkranow | null = null;

  function belki(s: KadrStanu): void {
    k2.save();
    // logo programu (lewy górny)
    k2.fillStyle = '#000000aa'; k2.beginPath(); k2.roundRect(28, 24, 330, 52, 12); k2.fill();
    k2.fillStyle = '#22c55e'; k2.fillRect(28, 24, 8, 52);
    k2.font = '900 26px system-ui, sans-serif'; k2.fillStyle = '#fff'; k2.textBaseline = 'middle'; k2.textAlign = 'left';
    k2.fillText('🦓 ZEBRRA FOOTBALL', 50, 51);
    // wynik na żywo (prawy górny) — odznaki-monogramy, nie herby
    if (dane && s.wynik) {
      k2.fillStyle = '#000000aa'; k2.beginPath(); k2.roundRect(SZER - 330, 24, 302, 60, 12); k2.fill();
      rysujOdznake(k2, SZER - 296, 54, 20, dane.barwy.gospodarze, dane.monogramy.gospodarze);
      rysujOdznake(k2, SZER - 62, 54, 20, dane.barwy.goscie, dane.monogramy.goscie);
      k2.font = '900 30px system-ui, sans-serif'; k2.textAlign = 'center'; k2.fillStyle = '#fff';
      k2.fillText(`${dane.monogramy.gospodarze} ${s.wynik[0]} : ${s.wynik[1]} ${dane.monogramy.goscie}`, SZER - 179, 55);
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
    dane(d) { dane = d; ekrany.dane(d); },
    ustawProwadzacych(p, m) {
      for (const x of prowadzacy) { scena.remove(x.grupa); x.zwolnij(); }
      prowadzacy = p; miejsca = m;
      p.forEach((x, i) => {
        x.grupa.position.set(m[i] ?? 0, 0.12, 0.25);
        x.grupa.rotation.y = -(m[i] ?? 0) * 0.16;   // lekko do środka
        x.grupa.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
        scena.add(x.grupa);
      });
    },
    klatka(dt, s, usta) {
      t += dt;
      ekrany.pokaz(s.ekran);
      ekrany.rysuj(dt, s.energia, s.akcent);
      // prowadzący
      for (const p of prowadzacy) p.klatka(dt, p.kto === s.mowca ? usta(p.kto) : null, p.kto === s.mowca ? s.chwila : s.chwila === 'okrzyk' ? 'okrzyk' : 'stoi', s.energia);
      // kamera: ogólny (intro/wynik/brak mówcy), bliżej mówiącego, najazd na gola
      const i = prowadzacy.findIndex((p) => p.kto === s.mowca);
      const x = i >= 0 && prowadzacy.length > 1 ? miejsca[i] : 0;
      const plan = !s.ekran || s.ekran.tryb === 'mecz' || s.ekran.tryb === 'wynik' ? 'ogolny' : s.ekran.tryb === 'gol' ? 'gol' : 'blizej';
      if (plan === 'ogolny') { const dal = prowadzacy.length > 2 ? 1.6 : 0; cel.set(0, 1.75, 0); poz.set(Math.sin(t * 0.1) * 0.6, 2.05 + dal * 0.15, 8.4 + dal); }
      else if (plan === 'gol') { cel.set(0, 2.2, -1); poz.set(Math.sin(t * 0.4) * 0.3, 1.9, 5.4); }
      else { cel.set(x * 0.8, 1.55, 0.2); poz.set(x * 0.55 + Math.sin(t * 0.15) * 0.2, 1.75, 5.2); }
      const k = 1 - Math.exp(-dt * 1.6);
      celC.lerp(cel, k); pozC.lerp(poz, k);
      kamera.position.copy(pozC); kamera.lookAt(celC);
      // reflektory oddychają z energią podkładu, na golu migają
      const gol = s.ekran?.tryb === 'gol';
      reflektory.forEach((r, j) => { r.intensity = 18 + 10 * s.energia + (gol ? 14 * Math.max(0, Math.sin(t * 12 + j)) : 0); });
      stozkiMat.forEach((m) => { m.opacity = 0.05 + 0.05 * s.energia + (gol ? 0.05 : 0); });
      if (s.akcent) (obwodka.material as THREE.MeshBasicMaterial).color.set(s.akcent);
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
