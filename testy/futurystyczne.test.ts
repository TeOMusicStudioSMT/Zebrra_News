// 🌌 Studio futurystyczne: okładka obrazu 2,36:1 w kadrze 16:9, kamera trzyma głowę u góry i biodra na linii stołu,
// miejsca prowadzących za stołem jak na „studio whit”.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { okladka, naKadr, kameraStolu, miejscaFuturystyczne, LINIA_STOLU, PANELE, MIEJSCA_OBRAZU } from '../src/futurystyczne.ts';

test('okładka: obraz 3168×1344 wypełnia 1280×720, boki przycięte równo, stół (0,2–0,8) w kadrze', () => {
  const o = okladka(3168, 1344, 1280, 720);
  assert.equal(o.h, 720);
  assert.ok(o.x < 0 && Math.abs(o.x + o.w - 1280 + o.x) < 1e-6, 'symetrycznie');
  const [xl] = naKadr(0.2, 0, o), [xp] = naKadr(0.8, 0, o);
  assert.ok(xl > 0 && xp < 1280, 'stół cały w kadrze');
  for (const p of Object.values(PANELE)) { const [a] = naKadr(p.x0, 0, o), [b] = naKadr(p.x1, 0, o); assert.ok(a > 0 && b < 1280, 'hologram w kadrze'); }
});

test('kamera stołu: czubek głowy u góry, biodra dokładnie na linii stołu', () => {
  const k = kameraStolu({ wzrost: 1.75, ukryta: 0.95, gora: 0.28 });
  const naEkran = (Y: number) => (k.top - Y) / (k.top - k.bottom);
  assert.ok(Math.abs(naEkran(1.75) - 0.28) < 1e-9);
  assert.ok(Math.abs(naEkran(0.95) - LINIA_STOLU) < 1e-9);
  assert.ok(Math.abs((k.right - k.left) / (k.top - k.bottom) - 16 / 9) < 1e-9);
});

test('miejsca: 1–4 osoby, od lewej, w obrębie stołu, czwórka jak na „studio whit”', () => {
  const o = okladka(3168, 1344, 1280, 720), k = kameraStolu();
  for (const n of [1, 2, 3, 4]) {
    const m = miejscaFuturystyczne(n, o, 1280, k);
    assert.equal(m.length, n);
    assert.ok(m.every((x, i) => i === 0 || x > m[i - 1]));
    const [sl] = naKadr(0.2, 0, o), [sp] = naKadr(0.8, 0, o);
    const wKadrze = (X: number) => ((X - k.left) / (k.right - k.left)) * 1280;
    assert.ok(m.every((x) => wKadrze(x) > sl && wKadrze(x) < sp), `n=${n}: za stołem`);
  }
  assert.deepEqual(MIEJSCA_OBRAZU[4], [0.30, 0.42, 0.585, 0.71]);
  assert.equal(miejscaFuturystyczne(9, o, 1280, k).length, 4, 'więcej niż 4 = cztery miejsca');
});
