// 📋 Plan odcinka: ekrany z faktów (bez herbów), duet po bokach, oś czasu z długości głosu, sekcja osi Kompozytora.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ekranKwestii, wynikPo, prowadzacyOdcinka, miejsca, harmonogram, krokW, sekcjaOsi, kontrast, zawin, czasBezGlosu, type Kwestia, type Gol } from '../src/plan.ts';

const GOLE: Gol[] = [
  { minuta: '12', strzelec: 'A', druzyna: 'gospodarze', asysta: null, opis: null },
  { minuta: '55', strzelec: 'B', druzyna: 'goscie', asysta: null, opis: null },
  { minuta: '90+2', strzelec: 'C', druzyna: 'gospodarze', asysta: null, opis: null },
];
const K = (nr: number, typ: Kwestia['typ'], gol: number | null, kto: string): Kwestia => ({ nr, typ, gol, kto, tekst: 'x'.repeat(28), naglowek: '', obraz: gol === null ? null : `scena-${gol + 1}.png` });
const DUET: Kwestia[] = [K(1, 'intro', null, 'zebra'), K(2, 'przed', 0, 'zebra'), K(3, 'okrzyk', 0, 'lew'), K(4, 'po', 0, 'lew'), K(5, 'outro', null, 'zebra')];

test('ekrany z faktów: mecz → strzelec → GOL z wynikiem po bramce → bramka → wynik', () => {
  assert.deepEqual(wynikPo(GOLE, 1), [1, 1]);
  assert.deepEqual(wynikPo(GOLE, 2), [2, 1]);
  assert.deepEqual(DUET.map((k) => ekranKwestii(k, GOLE).tryb), ['mecz', 'strzelec', 'gol', 'bramka', 'wynik']);
  const g = ekranKwestii(K(9, 'okrzyk', 1, 'lew'), GOLE);
  assert.ok(g.tryb === 'gol' && g.wynikPo[0] === 1 && g.wynikPo[1] === 1);
});

test('prowadzący: solo na środku, duet po bokach, troje i czworo równo, prowadzący pierwszy', () => {
  assert.deepEqual(prowadzacyOdcinka(DUET), ['zebra', 'lew']);
  assert.deepEqual(prowadzacyOdcinka(DUET.map((k) => ({ ...k, kto: 'byk' }))), ['byk']);
  assert.deepEqual(miejsca(1), [0]);
  const [l, p] = miejsca(2);
  assert.ok(l < 0 && p > 0 && l === -p);
  for (const n of [3, 4]) { const m = miejsca(n); assert.equal(m.length, n); assert.ok(m.every((x, i) => i === 0 || x - m[i - 1] >= 1.6), 'nikt na nikim'); assert.ok(Math.abs(m[0] + m[n - 1]) < 1e-9, 'symetrycznie'); }
  const czworo = [K(1, 'intro', null, 'zebra'), K(2, 'okrzyk', 0, 'lew'), K(3, 'okrzyk', 1, 'byk'), K(4, 'okrzyk', 2, 'krolik'), K(5, 'okrzyk', 3, 'sowa')];
  assert.deepEqual(prowadzacyOdcinka(czworo), ['zebra', 'lew', 'byk', 'krolik'], 'najwyżej czworo na scenie');
});

test('harmonogram: głos wyznacza długość, bez głosu czas z tekstu, dłuższa pauza po okrzyku', () => {
  const { kroki, dlugosc } = harmonogram(DUET, GOLE, { 1: 3, 2: 2.5, 3: 1.2, 4: null, 5: 4 }, { wstep: 2, przerwa: 0.5, koniec: 2 });
  assert.equal(kroki[0].od, 2);
  assert.equal(kroki[0].do, 5);
  assert.equal(kroki[3].mowa, 0, 'kwestia bez głosu');
  assert.equal(kroki[3].do - kroki[3].od, czasBezGlosu('x'.repeat(28)));
  assert.equal(kroki[3].od - kroki[2].do, 1, 'pauza po okrzyku = 2× przerwa');
  assert.ok(Math.abs(dlugosc - (kroki[4].do + 0.5 + 2)) < 0.01);
  assert.equal(krokW(kroki, 1).krok, null);
  assert.equal(krokW(kroki, 3).krok?.k.nr, 1);
  assert.equal(krokW(kroki, 5.2).mowi, false, 'przerwa po kwestii: ekran trzyma obraz, nikt nie mówi');
  assert.equal(krokW(kroki, 5.6).krok?.k.nr, 2);
});

test('oś Kompozytora: sekcja z taktu utworu; kontrast monogramu; napisy w kadrze', () => {
  const os = { bpm: 120, takty: 16, sekcje: [{ typ: 'intro', od: 0, do: 4, energia: 0.25 }, { typ: 'drop', od: 4, do: 16, energia: 1, swiatla: { kolor: '#dc2626' } }], utwor: { przesuniecieSek: 0 } };
  assert.equal(sekcjaOsi(os, 1)?.typ, 'intro');
  assert.deepEqual(sekcjaOsi(os, 8.1), { typ: 'drop', energia: 1, kolor: '#dc2626' });   // takt 4 = 8 s przy 120 BPM
  assert.equal(sekcjaOsi(os, 999)?.typ, 'drop');
  assert.equal(sekcjaOsi(null, 1), null);
  assert.equal(kontrast('#ffffff'), '#000000');
  assert.equal(kontrast('#000000'), '#ffffff');
  assert.equal(kontrast('#87CEEB'), '#000000');
  const l = zawin('Zlat Kadabra widział już takie gole, ale ten był naprawdę wyjątkowy i piękny jak on sam w najlepszych latach kariery', 30, 3);
  assert.equal(l.length, 3);
  assert.ok(l.every((x) => x.length <= 30));
  assert.ok(l[2].endsWith('…'));
});
