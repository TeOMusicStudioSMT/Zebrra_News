// 🦎 Mame Leon Show + 🩰 taniec w Studiu Zebrra — czysta logika: miejsca na kanapie, oś rozmowy, nastrój i barwa
// kameleona, plan kamery; ekrany odcinka tanecznego, link na ekranie LED, belka, wybór występów.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { miejscaKanapy, harmonogramRozmowy, krokRozmowyW, nastrojW, planKamery, mieszajKolor, type KwestiaRozmowy } from '../src/mameLeonPlan.ts';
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
