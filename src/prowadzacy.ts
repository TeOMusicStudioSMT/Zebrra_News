/**
 * 🦓🦁 Prowadzący Studia Zebrra Football w 3D.
 *  · Bryła z Assetów 3D Katedry (wybór Suwerena) — klipy z riga Meshy grają według chwili: spoczynek, mowa (gest),
 *    okrzyk (radość). Szczęka/głowa z kości „jaw”/„head”, gdy rig je ma.
 *  · Bez bryły — postać proceduralna: Zebra „Gol Donna” (pasy, żakiet, mikrofon), Lew „Zlat Kadabra” (grzywa, złoty
 *    garnitur, okulary na czole), a narrator ze stada — okrągły stworek w swojej barwie.
 * Usta: z głośności głosu (usta.ts) — to nie lip-sync, bo bryły nie mają kształtów ust pod fonemy.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { StanUst } from './usta';

const WZROST = 1.75;
export const loader = new GLTFLoader();

export type Chwila = 'stoi' | 'mowi' | 'okrzyk';
export interface Prowadzacy {
  kto: string; grupa: THREE.Group; zrodlo: 'bryla' | 'proceduralny'; opisRuchu: string;
  /** Klatka: `usta` z głosu mówcy (null = nie mówi), `chwila` steruje gestem, `energia` 0–1 kołysaniem. */
  klatka(dt: number, usta: StanUst | null, chwila: Chwila, energia: number): void;
  zwolnij(): void;
}

/** Rola klipu z nazwy (biblioteka Meshy: „Idle”, „Talking”, „Cheering”, „Wave”, „Clapping”…). */
export function rolaKlipu(nazwa: string): Chwila | null {
  const n = nazwa.toLowerCase();
  if (/baselayer|\|clip\d|^t.?pose$|^a.?pose$/.test(n)) return null;
  if (/cheer|celebrat|victory|clap|jump|fist|happy|win|hooray/.test(n)) return 'okrzyk';
  if (/talk|speak|explain|gesture|point|present|wave|argue|conversation/.test(n)) return 'mowi';
  if (/idle|breath|stand|wait/.test(n)) return 'stoi';
  return null;
}

function paski(jasny: string, ciemny: string, ile = 14, pion = false): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = jasny; g.fillRect(0, 0, 256, 256);
  g.fillStyle = ciemny;
  for (let i = 0; i < ile; i++) {
    g.beginPath();
    const a = (i / ile) * 256, f = 6 + (i % 3) * 4;
    if (pion) { g.moveTo(a, 0); g.bezierCurveTo(a + f, 85, a - f, 170, a + 2, 256); g.lineTo(a + 9, 256); g.bezierCurveTo(a + 4 - f, 170, a + 9 + f, 85, a + 9, 0); }
    else { g.moveTo(0, a); g.bezierCurveTo(85, a + f, 170, a - f, 256, a + 2); g.lineTo(256, a + 9); g.bezierCurveTo(170, a + 4 - f, 85, a + 9 + f, 0, a + 9); }
    g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

interface Czesci { glowa: THREE.Group; szczeka: THREE.Object3D; ramieL: THREE.Group; ramieP: THREE.Group; tulow: THREE.Object3D }

/** Postać proceduralna — każda część z własną geometrią i materiałem (zwalniane w `zwolnij`). */
function proceduralny(kto: string, kolor: string, siedzi = false): { grupa: THREE.Group; cz: Czesci } {
  const grupa = new THREE.Group();
  const mat = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.55, ...o });
  const dodaj = <T extends THREE.Object3D>(rodzic: THREE.Object3D, o: T, x = 0, y = 0, z = 0): T => { o.position.set(x, y, z); rodzic.add(o); return o; };
  const zebra = kto === 'zebra', lew = kto === 'lew';
  const skora = zebra ? mat({ map: paski('#f8fafc', '#0b0b0b', 12) }) : lew ? mat({ color: '#e0a43a' }) : mat({ color: kolor || '#22c55e' });
  const strój = zebra ? mat({ color: '#0f172a', roughness: 0.35 }) : lew ? mat({ color: '#d4a017', metalness: 0.55, roughness: 0.3 }) : mat({ color: new THREE.Color(kolor || '#22c55e').multiplyScalar(0.6) });
  // nogi i tułów (żakiet / garnitur)
  // 🪑 na siedząco (Mame Leon Show): nogi poziomo do przodu na wysokości bioder — uda na siedzisku, resztę chowa mebel
  for (const x of [-0.12, 0.12]) { const n = dodaj(grupa, new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.5, 4, 10), zebra || lew ? mat({ color: '#111827' }) : skora), x, siedzi ? 0.66 : 0.36, siedzi ? 0.26 : 0); if (siedzi) n.rotation.x = Math.PI / 2; }
  const tulow = dodaj(grupa, new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 6, 16), strój), 0, 0.98, 0);
  tulow.scale.set(1, 1, 0.75);
  if (zebra) dodaj(grupa, new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 3), mat({ color: '#22c55e' })), 0, 1.08, 0.17).rotation.set(Math.PI, 0, 0);   // zielona klapa
  if (lew) dodaj(grupa, new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.02), mat({ color: '#111' })), 0, 1.05, 0.19);   // krawat
  // ramiona (zawias w barku)
  const ramie = (strona: number) => {
    const r = dodaj(grupa, new THREE.Group(), strona * 0.3, 1.25, 0);
    dodaj(r, new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.4, 4, 10), strój), 0, -0.25, 0);
    dodaj(r, new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), skora), 0, -0.52, 0);
    r.rotation.z = strona * 0.12;
    return r;
  };
  const ramieL = ramie(-1), ramieP = ramie(1);
  if (zebra || !lew) {   // mikrofon w prawej ręce
    const mik = dodaj(ramieP, new THREE.Group(), 0, -0.55, 0.06);
    dodaj(mik, new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.2, 10), mat({ color: '#111', metalness: 0.8 })), 0, 0.08, 0);
    dodaj(mik, new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), mat({ color: '#9ca3af', metalness: 0.9, roughness: 0.2 })), 0, 0.2, 0);
  }
  // głowa z ruchomą szczęką
  const glowa = dodaj(grupa, new THREE.Group(), 0, 1.5, 0);
  const czaszka = dodaj(glowa, new THREE.Mesh(new THREE.SphereGeometry(0.21, 24, 18), skora), 0, 0.12, 0);
  czaszka.scale.set(1, zebra ? 1.15 : 1, 1);
  const pysk = dodaj(glowa, new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), zebra ? mat({ color: '#1f2937' }) : lew ? mat({ color: '#f5d08a' }) : skora), 0, 0.06, 0.17);
  pysk.scale.set(zebra ? 0.85 : 1.1, 0.75, zebra ? 1.5 : 0.9);
  const szczeka = dodaj(glowa, new THREE.Group(), 0, 0.03, 0.08);
  const zuchwa = dodaj(szczeka, new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), zebra ? mat({ color: '#111827' }) : lew ? mat({ color: '#f5d08a' }) : skora), 0, 0, zebra ? 0.14 : 0.1);
  zuchwa.scale.set(zebra ? 0.75 : 1, 0.6, zebra ? 1.4 : 0.9);
  dodaj(szczeka, new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), mat({ color: '#7f1d1d' })), 0, 0.0, zebra ? 0.16 : 0.12).scale.set(1, 0.3, 1);   // wnętrze ust
  for (const x of [-0.085, 0.085]) {
    dodaj(glowa, new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), mat({ color: '#ffffff', roughness: 0.2 })), x, 0.2, 0.17);
    dodaj(glowa, new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), mat({ color: '#0b0b0b' })), x, 0.2, 0.205);
    const ucho = dodaj(glowa, new THREE.Mesh(zebra ? new THREE.ConeGeometry(0.05, 0.18, 10) : new THREE.SphereGeometry(0.06, 10, 8), skora), x * 1.9, zebra ? 0.38 : 0.3, -0.02);
    ucho.rotation.z = -x * 3;
  }
  if (zebra) {   // grzywa zebry: czarno-biały grzebień
    const grzywa = dodaj(glowa, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.32), mat({ map: paski('#f8fafc', '#0b0b0b', 6, true) })), 0, 0.33, -0.05);
    grzywa.rotation.x = 0.3;
  }
  if (lew) {   // grzywa lwa: wieniec stożków + okulary na czole
    const grzywaMat = mat({ color: '#9a5b13', roughness: 0.8 });
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const st = dodaj(glowa, new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 8), grzywaMat), Math.cos(a) * 0.22, 0.12 + Math.sin(a) * 0.24, -0.05);
      st.rotation.z = a - Math.PI / 2;
    }
    const okulary = mat({ color: '#0b0b0b', metalness: 0.7, roughness: 0.15 });
    for (const x of [-0.07, 0.07]) dodaj(glowa, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.02), okulary), x, 0.33, 0.15).rotation.x = -0.5;
  }
  return { grupa, cz: { glowa, szczeka, ramieL, ramieP, tulow } };
}

export function zwolnijObiekt(o: THREE.Object3D): void {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    m.geometry?.dispose?.();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mt of mats) { for (const v of Object.values(mt)) if (v instanceof THREE.Texture) v.dispose(); mt.dispose(); }
  });
}

/** Postać proceduralna jako prowadzący: gesty i usta liczone tu. */
export function prowadzacyProceduralny(kto: string, kolor: string, { siedzi = false } = {}): Prowadzacy {
  const { grupa, cz } = proceduralny(kto, kolor, siedzi);
  let t = 0, gest = 0;
  return {
    kto, grupa, zrodlo: 'proceduralny', opisRuchu: 'postać proceduralna · szczęka i głowa z głośności głosu',
    klatka(dt, usta, chwila, energia) {
      t += dt;
      gest += ((chwila === 'okrzyk' ? 1 : 0) - gest) * Math.min(1, dt * 5);
      const oddech = Math.sin(t * 2.1) * 0.012;
      cz.tulow.scale.y = 1 + oddech;
      grupa.position.y = Math.abs(Math.sin(t * (1.5 + energia * 2))) * 0.02 * energia + gest * Math.abs(Math.sin(t * 9)) * 0.06;
      cz.szczeka.rotation.x = (usta?.szczeka ?? 0) * 0.45;
      cz.glowa.rotation.x = -(usta?.glowa ?? 0) * 0.12 + Math.sin(t * 1.3) * 0.03;
      cz.glowa.rotation.y = Math.sin(t * 0.7) * 0.12 + (usta ? Math.sin(t * 2.3) * 0.06 : 0);
      // mówiący gestykuluje wolną ręką, okrzyk = obie ręce w górę
      const mowa = usta ? 1 : 0;
      cz.ramieL.rotation.x = -gest * 2.4 - mowa * (0.35 + Math.sin(t * 3.1) * 0.25);
      cz.ramieL.rotation.z = -0.12 - gest * 0.4;
      cz.ramieP.rotation.x = -gest * 2.4 - 0.9 * (1 - gest);   // mikrofon przy ustach
      cz.ramieP.rotation.z = 0.12 + gest * 0.4 - 0.25 * (1 - gest);
    },
    zwolnij() { zwolnijObiekt(grupa); },
  };
}

/** Bryła z Assetów 3D: `model` + pliki z klipami ruchów (`ruchy`). Błąd wczytania = rzuca (wywołujący wraca do proceduralnej). */
export async function prowadzacyZBryly(kto: string, model: string, ruchy: string[]): Promise<Prowadzacy> {
  const gltf = await loader.loadAsync(model);
  const cialo = gltf.scene;
  const box = new THREE.Box3().setFromObject(cialo);
  const wys = box.max.y - box.min.y || 1;
  cialo.scale.setScalar(WZROST / wys);
  box.setFromObject(cialo);
  cialo.position.y -= box.min.y;
  cialo.position.x -= (box.min.x + box.max.x) / 2;
  cialo.position.z -= (box.min.z + box.max.z) / 2;
  const grupa = new THREE.Group(); grupa.add(cialo);
  const klipy: THREE.AnimationClip[] = [...gltf.animations];
  for (const u of ruchy) { try { klipy.push(...(await loader.loadAsync(u)).animations); } catch { /* plik ruchu nie wczytany — bez niego */ } }
  const mixer = klipy.length ? new THREE.AnimationMixer(cialo) : null;
  const akcje: Partial<Record<Chwila, THREE.AnimationAction[]>> = {};
  for (const k of klipy) { const r = rolaKlipu(k.name); if (r && mixer) (akcje[r] ??= []).push(mixer.clipAction(k)); }
  let kosc: { glowa: THREE.Object3D | null; szczeka: THREE.Object3D | null } = { glowa: null, szczeka: null };
  cialo.traverse((o) => { if ((o as THREE.Bone).isBone) { if (!kosc.szczeka && /jaw/i.test(o.name)) kosc.szczeka = o; if (!kosc.glowa && /head/i.test(o.name) && !/end|top/i.test(o.name)) kosc.glowa = o; } });
  let gra: THREE.AnimationAction | null = null, chwilaGra: Chwila | null = null, t = 0;
  const graj = (c: Chwila) => {
    const lista = akcje[c] ?? (c === 'okrzyk' ? akcje.mowi : null) ?? (c !== 'stoi' ? akcje.stoi : null) ?? null;
    if (!lista?.length || chwilaGra === c) return;
    const nowa = lista[Math.floor(Math.random() * lista.length)];
    nowa.reset().fadeIn(0.35).play();
    if (gra && gra !== nowa) gra.fadeOut(0.35);
    gra = nowa; chwilaGra = c;
  };
  const opis = [Object.keys(akcje).length ? `klipy z riga: ${Object.entries(akcje).map(([k, v]) => `${k}×${v!.length}`).join(', ')}` : 'bryła bez klipów (kołysanie proceduralne)',
    kosc.szczeka ? 'szczęka z kości „jaw” z głośności' : kosc.glowa ? 'brak kości szczęki — kiwa głową z głośności' : 'brak kości głowy — cała postać pulsuje z głośnością'].join(' · ');
  // dodatek z głosu zdejmowany przed mikserem i nakładany po nim — nie narasta, gdy klip nie rusza tej kości
  let dodGlowy = 0, dodSzczeki = 0;
  return {
    kto, grupa, zrodlo: 'bryla', opisRuchu: opis,
    klatka(dt, usta, chwila, energia) {
      t += dt;
      graj(chwila);
      if (kosc.glowa) kosc.glowa.rotation.x -= dodGlowy;
      if (kosc.szczeka) kosc.szczeka.rotation.x -= dodSzczeki;
      mixer?.update(dt);
      if (!gra) grupa.position.y = Math.abs(Math.sin(t * (1.5 + energia * 2))) * 0.02 * (0.3 + energia);
      const a = usta?.szczeka ?? 0, akc = usta?.glowa ?? 0;
      dodSzczeki = kosc.szczeka ? a * 0.35 : 0;
      dodGlowy = kosc.glowa ? (kosc.szczeka ? 0 : a * 0.12) - akc * 0.08 : 0;
      if (kosc.szczeka) kosc.szczeka.rotation.x += dodSzczeki;
      if (kosc.glowa) kosc.glowa.rotation.x += dodGlowy;
      if (!kosc.glowa && !kosc.szczeka) cialo.scale.y = (WZROST / wys) * (1 + a * 0.015);
    },
    zwolnij() { mixer?.stopAllAction(); if (mixer) mixer.uncacheRoot(cialo); zwolnijObiekt(grupa); },
  };
}
