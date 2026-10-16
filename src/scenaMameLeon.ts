/**
 * 🌃 Scena Mame Leon Show — nocny talk-show (wybór Suwerena: „late-night”): biurko i fotel gospodarza po lewej,
 * kanapa gości po prawej, za nimi okno na nocne miasto (nasz rysunek: niebo, księżyc, wieżowce z zapalonymi oknami),
 * ciepłe lampy, roślina, dywan, neon z nazwą programu. Kamera: plan ogólny, zbliżenie na gospodarza albo gościa.
 *
 * 🌃 Domyślnie scenografia Suwerena (studioMameLeon.ts): obraz jako tło, postacie wstawione w fotel i na kanapę, meble
 * z obrazu NAD nimi, zbliżenia = kadrowanie; „🧊 studio 3D” zostaje jako drugi wybór.
 * WebGL rysuje do własnego płótna, a kadr (to, co się nagrywa) to płótno 2D 1280×720 z belkami: logo programu,
 * temat odcinka, imię mówcy i napis — nagranie = dokładnie ten kadr (jak w Studiu Zebrra).
 */
import * as THREE from 'three';
import { zawin } from './plan';
import { miejscaKanapy } from './mameLeonPlan';
import { OBRAZ, OSLONY, FOTEL as FOTEL_OBRAZU, miejscaGosci, okladka, ustawienie, wycinek, type StudioML } from './studioMameLeon';
import type { Prowadzacy, Chwila } from './prowadzacy';
import type { StanUst } from './usta';

export const SZER = 1280, WYS = 720;
/** Gdzie siada gospodarz (fotel za biurkiem) i wysokość siedziska kanapy. */
export const FOTEL = { x: -1.75, z: -0.15 };
const SIEDZISKO = 0.48;

function plotno(w: number, h: number, rysuj: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  rysuj(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Nocne miasto za oknem — wieżowce z ziarna (ten sam widok przy każdym nagraniu). */
function miasto(): THREE.CanvasTexture {
  return plotno(2048, 768, (g) => {
    const niebo = g.createLinearGradient(0, 0, 0, 768);
    niebo.addColorStop(0, '#020617'); niebo.addColorStop(0.6, '#1e1b4b'); niebo.addColorStop(1, '#4c1d95');
    g.fillStyle = niebo; g.fillRect(0, 0, 2048, 768);
    let z = 7;
    const los = () => { z = (z * 16807) % 2147483647; return z / 2147483647; };
    for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + los() * 0.6})`; g.fillRect(los() * 2048, los() * 360, 2, 2); }
    g.fillStyle = '#fef9c3'; g.shadowColor = '#fde68a'; g.shadowBlur = 40; g.beginPath(); g.arc(1650, 140, 60, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    for (const [pietro, kolor] of [[0.55, '#1e1b4b'], [0.7, '#0f0a2e']] as const) {
      let x = 0;
      while (x < 2048) {
        const w = 60 + los() * 110, h = 768 * (pietro - 0.15) * (0.6 + los() * 0.9);
        g.fillStyle = kolor; g.fillRect(x, 768 - h, w, h);
        for (let wy = 768 - h + 14; wy < 760; wy += 22) for (let wx = x + 8; wx < x + w - 10; wx += 16) if (los() < 0.35) { g.fillStyle = los() < 0.8 ? '#fde68a' : '#93c5fd'; g.fillRect(wx, wy, 8, 11); }
        x += w + 6;
      }
    }
  });
}
function neon(tekst: string): THREE.CanvasTexture {
  return plotno(1024, 220, (g) => {
    g.font = "italic 900 120px 'Segoe Script', 'Brush Script MT', system-ui, cursive"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#e879f9'; g.shadowBlur = 36; g.fillStyle = '#fdf4ff'; g.fillText(tekst, 512, 115);
    g.shadowBlur = 12; g.fillText(tekst, 512, 115);
  });
}

export interface KadrMameLeon {
  mowca: string | null; chwila: Chwila; plan: 'ogolny' | 'gospodarz' | 'gosc'; kto: string | null;
  napis: { imie: string; kolor: string; tekst: string } | null; temat: string; energia: number;
}
export interface ScenaMameLeon {
  kadr: HTMLCanvasElement;
  ustawGospodarza(p: Prowadzacy): void;
  ustawGosci(p: Prowadzacy[]): void;
  klatka(dt: number, s: KadrMameLeon, usta: (kto: string) => StanUst | null): void;
  /** 🌃 scenografia Suwerena (obraz) albo 🧊 studio 3D. */
  ustawStudio(r: StudioML): void;
  studio(): StudioML;
}

/**
 * Uchwyt postaci: miejsce, skala i obrót ustawiamy na grupie-uchwycie, bo animacja postaci (kołysanie, podskok)
 * pisze SWOJE `grupa.position.y` — ustawione bezpośrednio, nadpisywałoby miejsce co klatkę (goście „lewitowali”).
 */
const UCHWYT = new WeakMap<Prowadzacy, THREE.Group>();
function uchwyt(p: Prowadzacy): THREE.Group {
  let h = UCHWYT.get(p);
  if (!h) { h = new THREE.Group(); h.add(p.grupa); UCHWYT.set(p, h); }
  return h;
}
/** Postać „siada”: biodra (≈ 40% wysokości postaci) na siedzisku; nogi chowa przód kanapy/biurka. */
function posadz(p: Prowadzacy, x: number, z: number, y: number, skala: number, obrot: number): void {
  const h = uchwyt(p);
  h.scale.setScalar(skala);
  h.position.set(x, y - 0.4 * 1.75 * skala, z);
  h.rotation.y = obrot;
}

export function utworzScene(kadr: HTMLCanvasElement): ScenaMameLeon {
  kadr.width = SZER; kadr.height = WYS;
  const k2 = kadr.getContext('2d')!;
  const gl = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, alpha: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(1); renderer.setSize(SZER, WYS, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  const scena = new THREE.Scene();
  scena.background = new THREE.Color('#0b0716');
  const kamera = new THREE.PerspectiveCamera(36, SZER / WYS, 0.1, 60);
  const mat = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o });
  // wnętrze studia 3D — w scenografii z obrazu schowane (tłem jest obraz Suwerena); światła zostają dla postaci
  const wnetrze = new THREE.Group(); scena.add(wnetrze);
  const dodaj = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0): T => { o.position.set(x, y, z); wnetrze.add(o); return o; };

  // podłoga (ciemne drewno), dywan, ściana z oknem na miasto
  const podloga = dodaj(new THREE.Mesh(new THREE.PlaneGeometry(14, 10), mat({ color: '#2b1a12', roughness: 0.35, metalness: 0.1 })));
  podloga.rotation.x = -Math.PI / 2; podloga.receiveShadow = true;
  const dywan = dodaj(new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), mat({ color: '#7c2d12', roughness: 0.95 })), 0, 0.005, 0.3);
  dywan.rotation.x = -Math.PI / 2; dywan.scale.set(1.5, 1, 1); dywan.receiveShadow = true;
  dodaj(new THREE.Mesh(new THREE.PlaneGeometry(14, 6), mat({ color: '#1c1330', roughness: 0.9 })), 0, 3, -2.2);
  dodaj(new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.15), new THREE.MeshBasicMaterial({ map: miasto(), toneMapped: false })), 0, 2.15, -2.18);
  for (const x of [-2.1, 0, 2.1]) dodaj(new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.2, 0.06), mat({ color: '#0f0a1a' })), x, 2.15, -2.15);
  dodaj(new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.1, 0.12), mat({ color: '#0f0a1a' })), 0, 3.75, -2.15);
  dodaj(new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.1, 0.12), mat({ color: '#0f0a1a' })), 0, 0.57, -2.15);
  const napisNeon = dodaj(new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.58), new THREE.MeshBasicMaterial({ map: neon('Mame Leon Show'), transparent: true, toneMapped: false })), 0, 3.98, -2.08);

  // biurko gospodarza (z kubkiem i mikrofonem) i fotel za nim
  const biurko = new THREE.Group(); biurko.position.set(FOTEL.x + 0.15, 0, FOTEL.z + 0.85); wnetrze.add(biurko);
  const drewno = mat({ color: '#78350f', roughness: 0.4 });
  const blat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.85), drewno); blat.position.y = 0.92; blat.castShadow = true; biurko.add(blat);
  const front = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.88, 0.06), mat({ color: '#451a03', roughness: 0.5 })); front.position.set(0, 0.46, 0.4); biurko.add(front);
  const pasek = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.05, 0.065), new THREE.MeshBasicMaterial({ color: '#e879f9', toneMapped: false })); pasek.position.set(0, 0.8, 0.41); biurko.add(pasek);
  const kubek = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.12, 16), mat({ color: '#f8fafc', roughness: 0.3 })); kubek.position.set(0.55, 1.02, 0.1); biurko.add(kubek);
  const mik = new THREE.Group(); mik.position.set(-0.25, 0.96, 0.15); biurko.add(mik);
  const statyw = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 8), mat({ color: '#111', metalness: 0.8 })); statyw.position.set(0, 0.15, 0); mik.add(statyw);
  const glowica = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.08, 4, 10), mat({ color: '#9ca3af', metalness: 0.9, roughness: 0.2 })); glowica.position.set(0, 0.34, 0.02); mik.add(glowica);
  const skora = mat({ color: '#3b0764', roughness: 0.55 });
  const fotel = new THREE.Group(); fotel.position.set(FOTEL.x, 0, FOTEL.z - 0.35); wnetrze.add(fotel);
  for (const [w, h, d, x, y, z] of [[0.9, 0.18, 0.8, 0, 0.45, 0.1], [0.9, 1.0, 0.18, 0, 0.95, -0.25], [0.14, 0.4, 0.8, -0.48, 0.65, 0.1], [0.14, 0.4, 0.8, 0.48, 0.65, 0.1]] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), skora); m.position.set(x, y, z); m.castShadow = true; fotel.add(m);
  }

  // kanapa gości po prawej (trzy poduchy), przodem lekko do gospodarza
  const kanapa = new THREE.Group(); kanapa.position.set(1.55, 0, -0.35); kanapa.rotation.y = -0.28; wnetrze.add(kanapa);
  const tkanina = mat({ color: '#0e7490', roughness: 0.85 });
  const poducha = mat({ color: '#155e75', roughness: 0.9 });
  for (const [w, h, d, x, y, z] of [[2.5, 0.42, 0.95, 0, 0.21, 0.08], [2.5, 0.75, 0.25, 0, 0.75, -0.32], [0.2, 0.62, 0.95, -1.32, 0.42, 0.08], [0.2, 0.62, 0.95, 1.32, 0.42, 0.08]] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tkanina); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; kanapa.add(m);
  }
  for (const x of [-0.82, 0, 0.82]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.85), poducha); m.position.set(x, SIEDZISKO - 0.03, 0.1); kanapa.add(m); }
  // stolik kawowy, roślina, lampy
  const stolik = dodaj(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 32), mat({ color: '#a16207', roughness: 0.3 })), 0.25, 0.42, 0.9);
  stolik.castShadow = true;
  dodaj(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.4, 12), mat({ color: '#111' })), 0.25, 0.2, 0.9);
  dodaj(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.4, 16), mat({ color: '#e7e5e4' })), 3.4, 0.2, -1.3);
  const lisc = mat({ color: '#166534', roughness: 0.7 });
  for (let i = 0; i < 9; i++) { const l = dodaj(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.9, 6), lisc), 3.4 + Math.cos(i * 0.7) * 0.12, 0.75, -1.3 + Math.sin(i * 0.7) * 0.12); l.rotation.set(Math.cos(i) * 0.5, 0, Math.sin(i * 1.3) * 0.5); }
  const swiatla: THREE.PointLight[] = [];
  for (const [x, z] of [[-3.2, -1.3], [3.0, 0.4]] as const) {
    dodaj(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 8), mat({ color: '#111', metalness: 0.7 })), x, 0.8, z);
    dodaj(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.32, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#fbbf24', emissiveIntensity: 1.2, side: THREE.DoubleSide })), x, 1.7, z);
    const p = new THREE.PointLight('#fbbf24', 6, 7, 1.6); p.position.set(x, 1.6, z); wnetrze.add(p); swiatla.push(p);
  }
  scena.add(new THREE.HemisphereLight('#a78bfa', '#1c1917', 0.6));
  const klucz = new THREE.SpotLight('#fff7ed', 40, 16, 0.65, 0.5, 1.4); klucz.position.set(0.5, 5.5, 4.5); klucz.target.position.set(0, 0.8, 0); klucz.castShadow = true; klucz.shadow.mapSize.set(1024, 1024);
  scena.add(klucz, klucz.target);
  const kontra = new THREE.DirectionalLight('#818cf8', 0.8); kontra.position.set(-3, 4, -4); scena.add(kontra);

  let gospodarz: Prowadzacy | null = null, goscie: Prowadzacy[] = [];
  // 🌃 scenografia z obrazu: kamera ortograficzna, K pikseli kadru na jednostkę sceny, środek kadru = (0, 0)
  const K = 200;
  const kameraObrazu = new THREE.OrthographicCamera(-SZER / 2 / K, SZER / 2 / K, WYS / 2 / K, -WYS / 2 / K, 0.1, 60);
  kameraObrazu.position.set(0, 0, 10);
  const swiatloObrazu = new THREE.DirectionalLight('#ffe4c4', 1.4); swiatloObrazu.position.set(-2, 3, 6);
  const cieploObrazu = new THREE.PointLight('#f0abfc', 3, 12, 1.2); cieploObrazu.position.set(0, 2, 4);
  scena.add(swiatloObrazu, cieploObrazu);
  let rodzaj: StudioML = 'obraz';
  const tlo = new Image(); tlo.decoding = 'async'; tlo.src = OBRAZ;
  const tloGotowe = () => tlo.complete && tlo.naturalWidth > 0;
  const pelny = document.createElement('canvas'); pelny.width = SZER; pelny.height = WYS;
  const kp = pelny.getContext('2d')!;
  const glowy = new Map<string, [number, number]>();   // piksel głowy każdej postaci (na zbliżenie)
  const zblizenie = { x: SZER / 2, y: WYS / 2, zoom: 1 };
  const oklad = () => okladka(tlo.naturalWidth || 2000, tlo.naturalHeight || 1116, SZER, WYS);
  /** Rozstawienie: w 3D fotel i kanapa sceny, w obrazie — zmierzone miejsca scenografii. */
  function rozstaw(): void {
    if (rodzaj === '3d') {
      if (gospodarz) posadz(gospodarz, FOTEL.x, FOTEL.z, SIEDZISKO + 0.02, 0.92, 0.45);
      const xs = miejscaKanapy(goscie.length, 0, 2.1);
      goscie.forEach((g, i) => {
        const lokal = new THREE.Vector3(xs[i], 0, 0.15).applyAxisAngle(new THREE.Vector3(0, 1, 0), kanapa.rotation.y).add(kanapa.position);
        posadz(g, lokal.x, lokal.z, SIEDZISKO + 0.02, 0.82, -0.55);
        miejsce.set(g.kto, new THREE.Vector3(lokal.x, 1.2, lokal.z));
      });
      if (gospodarz) miejsce.set(gospodarz.kto, new THREE.Vector3(FOTEL.x, 1.35, FOTEL.z));
      return;
    }
    const o = oklad();
    const postaw = (p: Prowadzacy, m: { x: number; gora: number; biodra: number }, obrot: number) => {
      const u = ustawienie(m, o, SZER, WYS, K);
      const h = uchwyt(p); h.scale.setScalar(u.skala); h.position.set(u.x, u.y, 0); h.rotation.y = obrot;
      glowy.set(p.kto, [o.x + m.x * o.w, o.y + (m.gora + (m.biodra - m.gora) * 0.3) * o.h]);
    };
    if (gospodarz) postaw(gospodarz, FOTEL_OBRAZU, 0.5);
    const mg = miejscaGosci(goscie.length);
    goscie.forEach((g, i) => postaw(g, mg[i], -0.45));
  }
  tlo.onload = () => rozstaw();
  /** Meble z obrazu NAD postaciami (te same piksele, ta sama okładka). */
  function oslony(o: { x: number; y: number; w: number; h: number }): void {
    const wi = tlo.naturalWidth, hi = tlo.naturalHeight;
    for (const r of OSLONY) kp.drawImage(tlo, r.x0 * wi, r.y0 * hi, (r.x1 - r.x0) * wi, (r.y1 - r.y0) * hi, o.x + r.x0 * o.w, o.y + r.y0 * o.h, (r.x1 - r.x0) * o.w, (r.y1 - r.y0) * o.h);
  }
  const cel = new THREE.Vector3(0, 1.1, 0), poz = new THREE.Vector3(0, 1.6, 7);
  const celC = cel.clone(), pozC = poz.clone();
  let t = 0;
  const miejsce = new Map<string, THREE.Vector3>();

  /** `logo` = belka z nazwą programu; scenografia Suwerena ma ją już w obrazie (i neon), więc tam bez drugiej. */
  function belki(s: KadrMameLeon, logo = true): void {
    k2.save();
    k2.textBaseline = 'middle'; k2.textAlign = 'left';
    if (logo) {
      k2.fillStyle = '#000000aa'; k2.beginPath(); k2.roundRect(28, 24, 300, 52, 12); k2.fill();
      k2.fillStyle = '#e879f9'; k2.fillRect(28, 24, 8, 52);
      k2.font = '900 26px system-ui, sans-serif'; k2.fillStyle = '#fff';
      k2.fillText('🦎 MAME LEON SHOW', 48, 51);
    }
    if (s.temat) {
      k2.font = '700 20px system-ui, sans-serif';
      const w = Math.min(560, k2.measureText(s.temat).width + 40);
      k2.fillStyle = '#000000aa'; k2.beginPath(); k2.roundRect(SZER - w - 28, 28, w, 44, 10); k2.fill();
      k2.fillStyle = '#f5d0fe'; k2.textAlign = 'center'; k2.fillText(s.temat, SZER - 28 - w / 2, 51, w - 24);
    }
    if (s.napis) {
      const linie = zawin(s.napis.tekst, 64, 3);
      const h = 64 + linie.length * 38, y = WYS - h - 34;
      k2.fillStyle = '#1e1028e0'; k2.beginPath(); k2.roundRect(60, y, SZER - 120, h, 16); k2.fill();
      k2.fillStyle = s.napis.kolor; k2.fillRect(60, y, 10, h);
      k2.font = '800 28px system-ui, sans-serif'; k2.textAlign = 'left'; k2.fillStyle = s.napis.kolor;
      k2.fillText(s.napis.imie, 92, y + 32);
      k2.font = '600 30px system-ui, sans-serif'; k2.fillStyle = '#fdf4ff';
      linie.forEach((l, i) => k2.fillText(l, 92, y + 76 + i * 38));
    }
    k2.restore();
  }

  return {
    kadr,
    ustawGospodarza(p) {
      if (gospodarz) { scena.remove(uchwyt(gospodarz)); gospodarz.zwolnij(); }
      gospodarz = p;
      p.grupa.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
      scena.add(uchwyt(p));
      rozstaw();
    },
    ustawGosci(lista) {
      for (const g of goscie) { scena.remove(uchwyt(g)); g.zwolnij(); }
      goscie = lista;
      for (const g of lista) { g.grupa.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; }); scena.add(uchwyt(g)); }
      rozstaw();
    },
    ustawStudio(r) {
      rodzaj = r;
      wnetrze.visible = r === '3d';
      scena.background = r === '3d' ? new THREE.Color('#0b0716') : null;
      renderer.setClearColor(0x000000, r === '3d' ? 1 : 0);
      swiatloObrazu.visible = cieploObrazu.visible = r === 'obraz';
      rozstaw();
    },
    studio: () => rodzaj,
    klatka(dt, s, usta) {
      t += dt;
      for (const p of [gospodarz, ...goscie]) if (p) p.klatka(dt, p.kto === s.mowca ? usta(p.kto) : null, p.kto === s.mowca ? s.chwila : 'stoi', s.energia);
      if (rodzaj === 'obraz') {
        // 🌃 obraz → postacie → meble z obrazu nad nimi → zbliżenie (kadrowanie) → belki
        const o = oklad();
        kp.fillStyle = '#0b0716'; kp.fillRect(0, 0, SZER, WYS);
        if (tloGotowe()) kp.drawImage(tlo, o.x, o.y, o.w, o.h);
        renderer.render(scena, kameraObrazu);
        kp.drawImage(gl, 0, 0, SZER, WYS);
        if (tloGotowe()) oslony(o);
        const g = s.kto ? glowy.get(s.kto) : null;
        const cel2 = s.plan !== 'ogolny' && g ? { x: g[0], y: g[1] + WYS * 0.12, zoom: 1.55 } : { x: SZER / 2, y: WYS / 2, zoom: 1 };
        const k = 1 - Math.exp(-dt * 1.6);
        zblizenie.x += (cel2.x - zblizenie.x) * k; zblizenie.y += (cel2.y - zblizenie.y) * k; zblizenie.zoom += (cel2.zoom - zblizenie.zoom) * k;
        const w = wycinek(zblizenie.x, zblizenie.y, zblizenie.zoom, SZER, WYS);
        k2.drawImage(pelny, w.x, w.y, w.w, w.h, 0, 0, SZER, WYS);
        belki(s, zblizenie.zoom > 1.15);   // w zbliżeniu logo z obrazu wypada z kadru — wtedy nasza belka
        return;
      }
      // kamera: plan ogólny — całe studio z miastem; zbliżenie — na mówiącego, z kawałkiem rozmówcy w tle
      const m = s.kto ? miejsce.get(s.kto) : null;
      if (s.plan === 'ogolny' || !m) { cel.set(0, 1.35, -0.4); poz.set(Math.sin(t * 0.08) * 0.5, 1.9, 7.6); }
      else if (s.plan === 'gospodarz') { cel.set(m.x, m.y, m.z); poz.set(m.x + 2.1, 1.55, m.z + 3.2); }
      else { cel.set(m.x, m.y - 0.05, m.z); poz.set(m.x - 1.9, 1.5, m.z + 3.1); }
      const k = 1 - Math.exp(-dt * 1.4);
      celC.lerp(cel, k); pozC.lerp(poz, k);
      kamera.position.copy(pozC); kamera.lookAt(celC);
      for (const [i, p] of swiatla.entries()) p.intensity = 5.5 + Math.sin(t * 0.7 + i) * 0.3 + s.energia * 1.5;
      (napisNeon.material as THREE.MeshBasicMaterial).opacity = 0.88 + Math.sin(t * 3.1) * 0.06 + (Math.sin(t * 17) > 0.97 ? -0.3 : 0);
      renderer.render(scena, kamera);
      k2.drawImage(gl, 0, 0, SZER, WYS);
      belki(s);
    },
  };
}
