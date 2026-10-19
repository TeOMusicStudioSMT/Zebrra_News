// 📰 Studio Zebrra News — czysta logika: pomiary wzoru (ekran zakrywa namalowanych prowadzących, stół nad naszymi),
// oś serwisu, plan kamery (ekran na początku newsa, potem mówiący), pasek nagłówków, zegar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EKRAN, PASEK, STOL, BOCZNE, miejscaNews, harmonogramNews, krokNewsW, planNews, tekstPaska, przesunieciePaska, zegar, type KwestiaNews, type NewsDnia } from '../src/newsPlan.ts';

test('wzór: nasz ekran zakrywa namalowanych prowadzących (zebra ~720 px, lew ~1345 px z 2000) aż do stołu; pasek na dole ekranu', () => {
  assert.ok(EKRAN.x0 * 2000 <= 700 && EKRAN.x1 * 2000 >= 1350, 'cała szerokość namalowanego duetu');
  assert.ok(Math.abs(EKRAN.y1 - STOL.y0) < 0.005, 'ekran kończy się na krawędzi stołu — bez szpary z namalowanymi torsami');
  assert.equal(PASEK.y1, EKRAN.y1);
  for (const r of Object.values(BOCZNE)) assert.ok(r.x1 <= EKRAN.x0 || r.x0 >= EKRAN.x1, 'ekrany boczne poza głównym');
  for (const n of [1, 2, 3, 4]) for (const m of miejscaNews(n)) {
    assert.ok(m.x > STOL.x0 && m.x < STOL.x1, 'za stołem');
    assert.ok(m.biodra > STOL.y0 && m.gora < EKRAN.y1, 'biodra za blatem, głowa nad nim');
  }
  assert.equal(miejscaNews(4).length, 4);
});

const kw = (nr: number, typ: KwestiaNews['typ'], news: number | null, kto: string): KwestiaNews => ({ nr, typ, news, kto, tekst: 'Krótka kwestia serwisu.' });
test('oś serwisu i kamera: dłuższa przerwa przed nowym newsem; ekran z nagłówkiem 1,6 s, potem mówiący; koniec ogólny', () => {
  const k = [kw(1, 'intro', null, 'zebra'), kw(2, 'news', 0, 'zebra'), kw(3, 'news', 1, 'lew'), kw(4, 'outro', null, 'zebra')];
  const { kroki, dlugosc } = harmonogramNews(k, { 1: 2, 2: 3, 3: null, 4: 1 }, { wstep: 1, przerwa: 0.5, nowyNews: 1, koniec: 2 });
  assert.deepEqual(kroki.map((x) => [x.od, x.do]), [[1, 3], [4, 7], [8, 10.5], [11, 12]], 'napis bez głosu = 2,5 s');
  assert.equal(dlugosc, 14.5, 'koniec 12 + przerwa 0,5 + zakończenie 2');
  assert.equal(krokNewsW(kroki, 9).krok?.k.news, 1);
  assert.deepEqual(planNews(kroki, 2), { plan: 'ogolny', kto: null }, 'intro');
  assert.deepEqual(planNews(kroki, 4.5), { plan: 'ekran', kto: null }, 'początek newsa — nagłówek na ekranie');
  assert.deepEqual(planNews(kroki, 9.8), { plan: 'mowca', kto: 'lew' }, 'news od 8 s: po 1,6 s na mówiącego');
  assert.deepEqual(planNews(kroki, 13), { plan: 'ogolny', kto: null });
});

test('pasek nagłówków, przesunięcie w pętli, zegar', () => {
  const n = (zrodlo: string, tytul: string) => ({ zrodlo, tytul } as NewsDnia);
  assert.equal(tekstPaska([n('BBC News', 'Rates rise'), n('DW', 'Summit ends')]), 'BBC NEWS: Rates rise   •   DW: Summit ends');
  assert.equal(przesunieciePaska(0, 1000), 0);
  assert.equal(przesunieciePaska(10, 1000, 90, 120), 900);
  assert.equal(przesunieciePaska(20, 1000, 90, 120), 680, 'po pętli wraca (1800 mod 1120)');
  assert.deepEqual(zegar(new Date(2026, 9, 19, 7, 5)), { godzina: '07:05', data: '19.10.2026' });
});
