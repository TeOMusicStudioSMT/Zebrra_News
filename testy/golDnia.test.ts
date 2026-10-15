// ⚽ Zakładka Gol Dnia: skład = prowadzący + do trzech współprowadzących (kolejność = kto komentuje gol 1, 2, 3…).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { przelaczWspol, wspolOdcinka } from '../src/golDnia.ts';

test('współprowadzący: dodawanie na koniec, zdejmowanie, nie prowadzący, najwyżej trzech', () => {
  let w: string[] = [];
  for (const id of ['lew', 'byk', 'zebra', 'krolik', 'sowa']) w = przelaczWspol(w, id, 'zebra');
  assert.deepEqual(w, ['lew', 'byk', 'krolik'], 'prowadząca pominięta, czwarty nie wchodzi');
  w = przelaczWspol(w, 'byk', 'zebra');
  assert.deepEqual(w, ['lew', 'krolik']);
  assert.deepEqual(przelaczWspol(w, 'sowa', 'zebra'), ['lew', 'krolik', 'sowa']);
  assert.deepEqual(wspolOdcinka({ wspol: 'lew' }), ['lew'], 'starszy odcinek z jednym wspol');
  assert.deepEqual(wspolOdcinka({ wspolprowadzacy: ['lew', 'byk'] }), ['lew', 'byk']);
  assert.deepEqual(wspolOdcinka({}), []);
});

import { odmiana } from '../src/golDnia.ts';
test('odmiana liczebników: 1 mecz, 2 mecze, 5 meczów, 12 meczów, 22 mecze', () => {
  assert.deepEqual([1, 2, 4, 5, 12, 22, 25].map((n) => odmiana(n, 'mecz', 'mecze', 'meczów')), ['mecz', 'mecze', 'mecze', 'meczów', 'meczów', 'mecze', 'meczów']);
});
