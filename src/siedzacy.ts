/**
 * 🪑 Bryła z Assetów 3D NA SIEDZĄCO (Mame Leon Show: fotel gospodarza i kanapa gości).
 * Klip siedzenia z riga (np. Meshy Chair_Sit_Idle_F) gra cały czas na DOLE ciała (biodra, nogi); góra ciała
 * (kręgosłup, ramiona, głowa) przechodzi płynnie: spoczynek z klipu siedzenia ↔ gest mowy ↔ gest radości. Dzięki temu
 * każdy gest — także stojący („Talk_with_Hands_Open”) — działa na siedzącej postaci, nogi zostają na kanapie.
 * Biodra po usiadnięciu dociągnięte do 0,7 (tej samej linii, którą scena mierzy na obrazie — studioMameLeon.ts).
 * Brak klipu siedzenia = zwykła bryła stojąca (prowadzacyZBryly) i `siedzi: false` — panel podpowiada zestaw 🪑 z Meshy.
 * Usta: szczęka/głowa z głośności głosu (jak w Studiu Zebrra) — to nie lip-sync.
 */
import * as THREE from 'three';
import { loader, prowadzacyZBryly, zwolnijObiekt, type Chwila, type Prowadzacy } from './prowadzacy';
import { czyGorna, przydzialRuchow, type Przydzial } from './ruchyKanapy';

const WZROST = 1.75, BIODRA = 0.7;
export interface Siedzacy extends Prowadzacy { siedzi: boolean; klipy: string[]; przydzial: Przydzial & { auto: boolean } }

/** Część klipu: tylko górne albo tylko dolne ścieżki (bez przesunięć góry — gest nie przesuwa siedzącego). */
function czesc(c: THREE.AnimationClip, gorna: boolean): THREE.AnimationClip {
  return new THREE.AnimationClip(`${c.name}#${gorna ? 'gora' : 'dol'}`, c.duration, c.tracks.filter((t) => czyGorna(t.name) === gorna && !(gorna && t.name.endsWith('.position'))));
}

export async function postacSiedzaca(kto: string, model: string, ruchy: string[], zapisany: Partial<Przydzial> | null = null): Promise<Siedzacy> {
  const gltf = await loader.loadAsync(model);
  const klipy: THREE.AnimationClip[] = [...gltf.animations];
  for (const u of ruchy) { try { klipy.push(...(await loader.loadAsync(u)).animations); } catch { /* plik ruchu nie wczytany — bez niego */ } }
  const nazwy = [...new Set(klipy.map((k) => k.name))];
  const p = przydzialRuchow(nazwy, zapisany);
  const klip = (n: string | null) => (n ? klipy.find((k) => k.name === n) ?? null : null);
  const siedz = klip(p.siedzi);
  if (!siedz) {
    // bez klipu siedzenia — postać stoi (jak w Studiu Zebrra); panel mówi, czego brakuje
    const s = await prowadzacyZBryly(kto, model, ruchy);
    return Object.assign(s, { siedzi: false, klipy: nazwy, przydzial: p, opisRuchu: `🧍 brak klipu siedzenia — stoi · ${s.opisRuchu}` });
  }
  const cialo = gltf.scene;
  const box = new THREE.Box3().setFromObject(cialo);
  const wys = box.max.y - box.min.y || 1;
  cialo.scale.setScalar(WZROST / wys);
  box.setFromObject(cialo);
  cialo.position.y -= box.min.y;
  cialo.position.x -= (box.min.x + box.max.x) / 2;
  cialo.position.z -= (box.min.z + box.max.z) / 2;
  const grupa = new THREE.Group(); grupa.add(cialo);
  const mixer = new THREE.AnimationMixer(cialo);
  mixer.clipAction(czesc(siedz, false)).play();
  const goraSiedz = mixer.clipAction(czesc(siedz, true));
  goraSiedz.play();
  const gesty = { mowi: p.mowi.map(klip).filter(Boolean).map((c) => mixer.clipAction(czesc(c!, true))), okrzyk: p.okrzyk.map(klip).filter(Boolean).map((c) => mixer.clipAction(czesc(c!, true))) };
  // biodra po usiadnięciu → 0,7 nad stopami grupy (linia siedziska sceny)
  let biodra: THREE.Object3D | null = null, glowa: THREE.Object3D | null = null, szczeka: THREE.Object3D | null = null;
  cialo.traverse((o) => { if ((o as THREE.Bone).isBone) { if (!biodra && /hips|pelvis/i.test(o.name)) biodra = o; if (!szczeka && /jaw/i.test(o.name)) szczeka = o; if (!glowa && /head/i.test(o.name) && !/end|top|front/i.test(o.name)) glowa = o; } });
  mixer.update(0); grupa.updateMatrixWorld(true);
  if (biodra) cialo.position.y += BIODRA - (biodra as THREE.Object3D).getWorldPosition(new THREE.Vector3()).y;
  let gora: THREE.AnimationAction = goraSiedz, chwilaGra: Chwila = 'stoi', dodGlowy = 0, dodSzczeki = 0;
  const graj = (c: Chwila) => {
    if (c === chwilaGra) return;
    chwilaGra = c;
    const lista = c === 'okrzyk' ? (gesty.okrzyk.length ? gesty.okrzyk : gesty.mowi) : c === 'mowi' ? gesty.mowi : [];
    const nowa = lista.length ? lista[Math.floor(Math.random() * lista.length)] : goraSiedz;   // każda kwestia — inny gest
    if (nowa === gora) return;
    nowa.reset().fadeIn(0.4).play(); gora.fadeOut(0.4); gora = nowa;
  };
  return {
    kto, grupa, zrodlo: 'bryla', siedzi: true, klipy: nazwy, przydzial: p,
    opisRuchu: `🪑 siedzi: ${p.siedzi} · 🗣️ ${gesty.mowi.length} gestów mowy · 🎉 ${gesty.okrzyk.length} radości${p.auto ? ' (dobrane same)' : ' (przypisane w programie)'}`,
    klatka(dt, usta, chwila) {
      graj(chwila);
      if (glowa) glowa.rotation.x -= dodGlowy;
      if (szczeka) szczeka.rotation.x -= dodSzczeki;
      mixer.update(dt);
      const a = usta?.szczeka ?? 0, akc = usta?.glowa ?? 0;
      dodSzczeki = szczeka ? a * 0.35 : 0;
      dodGlowy = glowa ? (szczeka ? 0 : a * 0.12) - akc * 0.08 : 0;
      if (szczeka) szczeka.rotation.x += dodSzczeki;
      if (glowa) glowa.rotation.x += dodGlowy;
    },
    zwolnij() { mixer.stopAllAction(); mixer.uncacheRoot(cialo); zwolnijObiekt(grupa); },
  };
}
