/**
 * 🦎 Mame Leon — kameleon-gospodarz w 3D (postać proceduralna, gdy Suweren nie wybrał bryły z Assetów 3D).
 * Grzebień na głowie, wyłupiaste oczy na wieżyczkach (każde patrzy osobno), zwinięty ogon, marynarka. SKÓRA przelewa
 * się w barwę nastroju (`ustawBarwe`) — nastrój pisze model w scenariuszu (services/MameLeonShow.js `NASTROJE`).
 * Usta: szczęka z głośności głosu (usta.ts) — to nie lip-sync.
 */
import * as THREE from 'three';
import type { Prowadzacy } from './prowadzacy';

export interface Kameleon extends Prowadzacy { ustawBarwe(kolor: string): void; barwa(): string }

export function kameleonProceduralny(kto = 'kameleon', { siedzi = false } = {}): Kameleon {
  const grupa = new THREE.Group();
  const skora = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.45, metalness: 0.05 });
  const skoraJasna = new THREE.MeshStandardMaterial({ color: '#86efac', roughness: 0.5 });
  const marynarka = new THREE.MeshStandardMaterial({ color: '#312e81', roughness: 0.4 });
  const czern = new THREE.MeshStandardMaterial({ color: '#0b0b0b', roughness: 0.2 });
  const biel = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.25 });
  const mats = [skora, skoraJasna, marynarka, czern, biel];
  const dodaj = <T extends THREE.Object3D>(r: THREE.Object3D, o: T, x = 0, y = 0, z = 0): T => { o.position.set(x, y, z); r.add(o); return o; };

  // nogi, tułów w marynarce z muszką
  // 🪑 w fotelu: nogi poziomo do przodu (biurko je chowa)
  for (const x of [-0.12, 0.12]) { const n = dodaj(grupa, new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.48, 4, 10), skora), x, siedzi ? 0.66 : 0.36, siedzi ? 0.26 : 0); if (siedzi) n.rotation.x = Math.PI / 2; }
  const tulow = dodaj(grupa, new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.42, 6, 16), marynarka), 0, 0.98, 0);
  tulow.scale.set(1, 1, 0.8);
  dodaj(grupa, new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.3, 4, 12), skoraJasna), 0, 1.0, 0.12).scale.set(0.9, 1, 0.5);   // jasny brzuch
  const muszka = new THREE.Group(); dodaj(grupa, muszka, 0, 1.24, 0.2);
  for (const s of [-1, 1]) dodaj(muszka, new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 4), czern), s * 0.05, 0, 0).rotation.z = s * Math.PI / 2;
  // ramiona
  const ramie = (s: number) => {
    const r = dodaj(grupa, new THREE.Group(), s * 0.32, 1.22, 0);
    dodaj(r, new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.38, 4, 10), marynarka), 0, -0.24, 0);
    dodaj(r, new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), skora), 0, -0.5, 0);
    r.rotation.z = s * 0.15;
    return r;
  };
  const ramieL = ramie(-1), ramieP = ramie(1);
  // zwinięty ogon (spirala z torusów) za plecami
  const ogon = dodaj(grupa, new THREE.Group(), 0, 0.55, -0.28);
  dodaj(ogon, new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 10, 28, Math.PI * 1.7), skora), 0, 0, 0).rotation.y = Math.PI / 2;
  dodaj(ogon, new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.04, 8, 20, Math.PI * 1.8), skora), 0, 0.02, -0.02).rotation.y = Math.PI / 2;
  // głowa: wydłużony pysk, grzebień (kask), szczęka
  const glowa = dodaj(grupa, new THREE.Group(), 0, 1.52, 0.02);
  const czaszka = dodaj(glowa, new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 18), skora), 0, 0.1, 0);
  czaszka.scale.set(0.95, 1, 1.15);
  dodaj(glowa, new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 18), skora), 0, 0.32, -0.08).rotation.x = -0.5;   // grzebień-kask
  const pysk = dodaj(glowa, new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), skora), 0, 0.04, 0.2);
  pysk.scale.set(0.95, 0.7, 1.3);
  const szczeka = dodaj(glowa, new THREE.Group(), 0, -0.02, 0.1);
  const zuchwa = dodaj(szczeka, new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), skoraJasna), 0, 0, 0.12);
  zuchwa.scale.set(0.9, 0.55, 1.3);
  dodaj(szczeka, new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshStandardMaterial({ color: '#9f1239' })), 0, 0.01, 0.15).scale.set(1, 0.3, 1);
  // oczy na wieżyczkach — każde patrzy osobno
  const oczy: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const w = dodaj(glowa, new THREE.Group(), s * 0.17, 0.16, 0.1);
    dodaj(w, new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), skora), 0, 0, 0);
    dodaj(w, new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), biel), 0, 0, 0.055);
    dodaj(w, new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), czern), 0, 0, 0.098);
    oczy.push(w);
  }
  grupa.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });

  let t = 0, gest = 0;
  // kolor jako liczby zmiennoprzecinkowe (THREE.Color) — zaokrąglanie do #rrggbb co klatkę zatrzymałoby przejście
  const cel = new THREE.Color('#22c55e'), bialy = new THREE.Color('#ffffff');
  return {
    kto, grupa, zrodlo: 'proceduralny', opisRuchu: 'kameleon proceduralny · skóra w barwie nastroju · szczęka z głośności głosu',
    ustawBarwe(k) { cel.set(k); },
    barwa: () => `#${skora.color.getHexString()}`,
    klatka(dt, usta, chwila, energia) {
      t += dt;
      // skóra przelewa się w barwę nastroju (~0,8 s), jasny brzuch idzie za nią
      skora.color.lerp(cel, Math.min(1, dt * 2.5));
      skoraJasna.color.copy(skora.color).lerp(bialy, 0.45);
      gest += ((chwila === 'okrzyk' ? 1 : 0) - gest) * Math.min(1, dt * 5);
      tulow.scale.y = 1 + Math.sin(t * 2) * 0.012;
      szczeka.rotation.x = (usta?.szczeka ?? 0) * 0.5;
      glowa.rotation.x = -(usta?.glowa ?? 0) * 0.1 + Math.sin(t * 1.2) * 0.03;
      glowa.rotation.y = Math.sin(t * 0.6) * 0.15;
      // każde oko po swojemu (kameleon!), mówiący patrzy oboma przed siebie
      oczy[0].rotation.y = usta ? 0.1 : Math.sin(t * 0.9) * 0.6; oczy[1].rotation.y = usta ? -0.1 : Math.sin(t * 0.7 + 2) * 0.6;
      oczy[0].rotation.x = Math.sin(t * 1.3) * 0.25; oczy[1].rotation.x = Math.cos(t * 1.1) * 0.25;
      ogon.rotation.x = Math.sin(t * 1.5) * 0.12 * (0.5 + energia);
      const mowa = usta ? 1 : 0;
      ramieL.rotation.x = -gest * 2.2 - mowa * (0.4 + Math.sin(t * 3) * 0.3);
      ramieP.rotation.x = -gest * 2.2 - mowa * (0.3 + Math.cos(t * 2.6) * 0.25);
    },
    zwolnij() { grupa.traverse((o) => { (o as THREE.Mesh).geometry?.dispose?.(); }); for (const m of mats) m.dispose(); },
  };
}
