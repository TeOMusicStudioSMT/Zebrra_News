// 👄 Usta z amplitudy głosu (nie lip-sync): cisza = zamknięte, mowa = otwierają się i zamykają, akcent = skinienie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amplituda, krokUst, START_UST } from '../src/usta.ts';

test('amplituda: cisza 0, pełna fala blisko 1', () => {
  assert.equal(amplituda(new Uint8Array(256).fill(128)), 0);
  const fala = Uint8Array.from({ length: 256 }, (_, i) => (i % 2 ? 255 : 1));
  assert.ok(amplituda(fala) > 0.95);
  assert.equal(amplituda([]), 0);
});

test('szczęka: cisza trzyma usta zamknięte, głos otwiera szybko, zamykają się wolniej', () => {
  let s = START_UST;
  for (let i = 0; i < 30; i++) s = krokUst(s, 0.005, 1 / 30);
  assert.equal(s.szczeka, 0, 'szum poniżej progu = zamknięte');
  const otwarcie = krokUst(s, 0.3, 1 / 30);
  assert.ok(otwarcie.szczeka > 0.5, `szybkie otwarcie (${otwarcie.szczeka})`);
  let z = otwarcie;
  z = krokUst(z, 0, 1 / 30);
  assert.ok(z.szczeka > 0.2 && z.szczeka < otwarcie.szczeka, 'zamyka się wolniej niż otwiera');
  for (let i = 0; i < 60; i++) z = krokUst(z, 0, 1 / 30);
  assert.ok(z.szczeka < 0.01);
});

test('głośny i cichy mówca otwierają usta podobnie (skala do szczytu), akcent kiwa głową', () => {
  const mow = (glosnosc: number) => { let s = START_UST; for (let i = 0; i < 90; i++) s = krokUst(s, i % 6 < 3 ? glosnosc : glosnosc * 0.3, 1 / 30); return s; };
  const cichy = mow(0.08), glosny = mow(0.6);
  assert.ok(Math.abs(cichy.szczeka - glosny.szczeka) < 0.2, `${cichy.szczeka} ≈ ${glosny.szczeka}`);
  let s = START_UST;
  for (let i = 0; i < 20; i++) s = krokUst(s, 0.01, 1 / 30);
  s = krokUst(s, 0.7, 1 / 30);
  assert.equal(s.glowa, 1, 'nagły skok głośności = akcent');
  for (let i = 0; i < 15; i++) s = krokUst(s, 0, 1 / 30);
  assert.ok(s.glowa < 0.1, 'skinienie wygasa');
});
