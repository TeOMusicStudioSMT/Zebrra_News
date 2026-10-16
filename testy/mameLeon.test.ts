// 🦎 Mame Leon Show + 🩰 taniec w Studiu Zebrra — czysta logika: miejsca na kanapie, oś rozmowy, nastrój i barwa
// kameleona, plan kamery; ekrany odcinka tanecznego, link na ekranie LED, belka, wybór występów.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { miejscaKanapy, harmonogramRozmowy, krokRozmowyW, nastrojW, planKamery, mieszajKolor, type KwestiaRozmowy } from '../src/mameLeonPlan.ts';
import { OSLONY, FOTEL, miejscaGosci, okladka, ustawienie, wycinek } from '../src/studioMameLeon.ts';
import { rolaSiedzaca, rolaGestu, przydzialRuchow, czyGorna } from '../src/ruchyKanapy.ts';
import { ekranKwestii, czyTaniec, linkNaEkranie, belkaTanca, nazwaOkresu, przelaczWystep, type Kwestia, type Wystep } from '../src/plan.ts';

const kw = (nr: number, kto: string, nastroj: string | null = null): KwestiaRozmowy => ({ nr, typ: kto === 'kameleon' ? 'host' : 'gosc', kto, imie: kto, glos: kto, nastroj, tekst: 'Krótka kwestia rozmowy.' });

test('kanapa: jeden gość w środku, dwóch i trzech równo po szerokości', () => {
  assert.deepEqual(miejscaKanapy(1, 0), [0]);
  assert.deepEqual(miejscaKanapy(2, 0, 2), [-0.5, 0.5]);
  assert.deepEqual(miejscaKanapy(3, 0, 2.1), [-0.7, 0, 0.7]);
  assert.equal(miejscaKanapy(5, 0).length, 3, 'najwyżej trzech');
});

test('oś rozmowy: głos albo czas napisu, dłuższa przerwa przy zmianie mówcy; krok w chwili t', () => {
  const k = [kw(1, 'kameleon', 'cieply'), kw(2, 'kameleon', 'ciekawy'), kw(3, 'g1'), kw(4, 'kameleon', 'rozbawiony')];
  const { kroki, dlugosc } = harmonogramRozmowy(k, { 1: 2, 2: 1, 3: null, 4: 1.5 }, { wstep: 1, przerwa: 0.5, zmiana: 1, koniec: 2 });
  assert.deepEqual(kroki.map((x) => [x.od, x.do]), [[1, 3], [3.5, 4.5], [5.5, 8], [9, 10.5]], 'napis bez głosu = 2,5 s minimum');
  assert.equal(dlugosc, 12.5);
  assert.equal(krokRozmowyW(kroki, 4).krok?.k.nr, 2);
  assert.equal(krokRozmowyW(kroki, 4.8).mowi, false);
  assert.equal(nastrojW(kroki, 0), 'cieply');
  assert.equal(nastrojW(kroki, 6), 'ciekawy', 'gość nie zmienia barwy kameleona');
  assert.equal(nastrojW(kroki, 9), 'rozbawiony');
  assert.deepEqual(planKamery(kroki, 1.5), { plan: 'ogolny', kto: null }, 'otwarcie — plan ogólny');
  assert.deepEqual(planKamery(kroki, 3.8), { plan: 'gospodarz', kto: 'kameleon' });
  assert.deepEqual(planKamery(kroki, 6), { plan: 'gosc', kto: 'g1' });
  assert.deepEqual(planKamery(kroki, 11), { plan: 'ogolny', kto: null }, 'po ostatniej kwestii — ogólny');
});

test('barwa: płynne przejście #rrggbb', () => {
  assert.equal(mieszajKolor('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mieszajKolor('#22c55e', '#facc15', 0), '#22c55e');
  assert.equal(mieszajKolor('#22c55e', '#facc15', 2), '#facc15');
});

test('🩰 taniec: kwestie z polem wystep → ekrany taneczne; piłka bez zmian', () => {
  const k = (typ: Kwestia['typ'], wystep: number | null | undefined): Kwestia => ({ nr: 1, typ, gol: null, kto: 'zebra', tekst: '', naglowek: '', obraz: null, ...(wystep !== undefined ? { wystep } : {}) });
  assert.deepEqual(ekranKwestii(k('intro', null), []), { tryb: 'taniecIntro', mecz: 0 });
  assert.deepEqual(ekranKwestii(k('outro', null), []), { tryb: 'taniecKoniec', mecz: 0 });
  assert.deepEqual(ekranKwestii(k('wystep', 1), []), { tryb: 'taniec', mecz: 0, wystep: 1, pole: 'zapowiedz' });
  assert.deepEqual(ekranKwestii(k('ocena', 0), []), { tryb: 'taniec', mecz: 0, wystep: 0, pole: 'ocena' });
  assert.deepEqual(ekranKwestii(k('ruchy', 2), []), { tryb: 'taniec', mecz: 0, wystep: 2, pole: 'ruchy' });
  assert.deepEqual(ekranKwestii(k('intro', undefined), []), { tryb: 'mecz', mecz: 0 }, 'odcinek piłkarski jak dawniej');
  assert.equal(czyTaniec([k('intro', null)]), true);
  assert.equal(czyTaniec([k('intro', undefined)]), false);
});

test('🩰 link na ekranie, belka, turnieje, wybór występów', () => {
  assert.equal(linkNaEkranie('https://www.youtu.be/abc'), '▶ youtu.be/abc');
  assert.equal(linkNaEkranie(null), '🩰 Taneczne Starcie · Katedra OtakOS');
  const w = { tancerz: 'Wizz', ocena: { wynik: 74 }, ranga: 'B' } as unknown as Wystep;
  assert.equal(belkaTanca(w), 'Wizz · 74/100 · B');
  assert.equal(belkaTanca(undefined), null);
  assert.equal(nazwaOkresu('mistrzostwa', true), 'World Championship');
  assert.equal(nazwaOkresu('dzien', false), 'Taniec Dnia');
  let l: string[] = [];
  for (const id of ['a', 'b', 'c', 'd']) l = przelaczWystep(l, id);
  assert.deepEqual(l, ['a', 'b', 'c']);
  assert.deepEqual(przelaczWystep(l, 'b'), ['a', 'c']);
});

test('🌃 scenografia Suwerena: okładka 16:9, postać siada biodrami na zmierzonej linii, zbliżenie nie wychodzi poza kadr', () => {
  const o = okladka(2000, 1116, 1280, 720);
  assert.ok(Math.abs(o.h - 720) < 1e-9 && o.w >= 1280, 'cover: pełna wysokość, boki ucięte po równo');
  const u = ustawienie(FOTEL, o, 1280, 720, 200);
  // biodra (0,7 × skala nad stopami) trafiają w linię bioder z obrazu, czubek głowy w górę zmierzoną
  const pyB = o.y + FOTEL.biodra * o.h, pyG = o.y + FOTEL.gora * o.h;
  assert.ok(Math.abs((720 / 2 - (u.y + 0.7 * u.skala) * 200) - pyB) < 1e-6);
  assert.ok(Math.abs((720 / 2 - (u.y + 1.75 * u.skala) * 200) - pyG) < 1e-6);
  assert.deepEqual(miejscaGosci(3).map((m) => m.x), [0.58, 0.6725, 0.765]);
  for (const m of miejscaGosci(3)) assert.ok(m.x > OSLONY[1].x0 && m.x < OSLONY[1].x1 && m.biodra > OSLONY[1].y0, 'goście na kanapie, biodra za jej przodem');
  assert.ok(FOTEL.x > OSLONY[0].x0 && FOTEL.x < OSLONY[0].x1 && FOTEL.biodra > OSLONY[0].y0, 'gospodarz za biurkiem');
  assert.deepEqual(wycinek(1270, 10, 2, 1280, 720), { x: 640, y: 0, w: 640, h: 360 });
  assert.deepEqual(wycinek(640, 360, 0.5, 1280, 720), { x: 0, y: 0, w: 1280, h: 720 });
});

// prawdziwe nazwy klipów z brył Katedry (Kot Tancerz, Zlat Kadabra) i z biblioteki Meshy
const KOT = ['Armature|walking_man|baselayer', 'Idle', 'Boom_Dance', 'Agree_Gesture', 'Big_Wave_Hello', 'Chair_Sit_Idle_F', 'Chair_Sit_Idle_M', 'Talk_Passionately', 'Sit_to_Stand_Transition_F', 'Victory_Cheer', 'Big_Heart_Gesture', 'Hip_Hop_Dance'];
test('🪑 role na siedząco z nazw klipów: siedzenie, mowa, radość; przejścia i taniec odrzucone', () => {
  assert.equal(rolaSiedzaca('Chair_Sit_Idle_F'), 'siedzi');
  assert.equal(rolaSiedzaca('Sit_on_Chair_Arms_Crossed'), 'siedzi');
  assert.equal(rolaSiedzaca('Sitting_Answering_Questions'), 'mowi');
  assert.equal(rolaSiedzaca('Sit_Thumbs_Up_Right'), 'mowi');
  assert.equal(rolaSiedzaca('Sitting_Clap'), 'okrzyk');
  assert.equal(rolaSiedzaca('Seated_Fist_Pump'), 'okrzyk');
  assert.equal(rolaSiedzaca('Sit_to_Stand_Transition_F'), null);
  assert.equal(rolaSiedzaca('Stand_Clap_and_Sit_Down'), null);
  assert.equal(rolaSiedzaca('Talk_Passionately'), null, 'gest stojący to nie siedzenie');
  assert.equal(rolaGestu('Talk_with_Hands_Open'), 'mowi');
  assert.equal(rolaGestu('Victory_Fist_Pump'), 'okrzyk');
  assert.equal(rolaGestu('Hip_Hop_Dance'), null);
});
test('🪑 przydział: sam z nazw (gesty stojące, gdy brak siedzących); zapisany w programie wygrywa — tylko istniejące klipy', () => {
  const a = przydzialRuchow(KOT);
  assert.equal(a.siedzi, 'Chair_Sit_Idle_F');
  assert.deepEqual(a.mowi, ['Agree_Gesture', 'Big_Wave_Hello', 'Talk_Passionately', 'Big_Heart_Gesture']);
  assert.deepEqual(a.okrzyk, ['Victory_Cheer']);
  assert.equal(a.auto, true);
  const s = przydzialRuchow([...KOT, 'Sitting_Answering_Questions', 'Sitting_Clap']);
  assert.deepEqual([s.mowi, s.okrzyk], [['Sitting_Answering_Questions'], ['Sitting_Clap']], 'gesty na siedząco mają pierwszeństwo');
  const z = przydzialRuchow(KOT, { siedzi: 'Chair_Sit_Idle_M', mowi: ['Talk_Passionately', 'Nie_ma'], okrzyk: [] });
  assert.deepEqual([z.siedzi, z.mowi, z.okrzyk, z.auto], ['Chair_Sit_Idle_M', ['Talk_Passionately'], [], false]);
  assert.equal(przydzialRuchow(['Idle', 'Walk']).siedzi, null, 'bez klipu siedzenia — studio poda zestaw 🪑 z Meshy');
});
test('🪑 kości riga Meshy: góra (gest) i dół (siedzenie)', () => {
  for (const g of ['Spine01.quaternion', 'neck.quaternion', 'Head.quaternion', 'LeftShoulder.quaternion', 'RightForeArm.quaternion', 'LeftHand.quaternion']) assert.equal(czyGorna(g), true, g);
  for (const d of ['Hips.position', 'Hips.quaternion', 'LeftUpLeg.quaternion', 'RightLeg.quaternion', 'LeftFoot.quaternion', 'RightToeBase.quaternion', 'Armature.quaternion']) assert.equal(czyGorna(d), false, d);
});
