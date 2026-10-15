/**
 * 🔊 Dźwięk studia — jeden AudioContext = jeden zegar odcinka. Głos każdej kwestii z mostu (Głosy Stada pod id mówcy,
 * `/api/gol-dnia/:id/glos/:nr`) jest planowany co do próbki na osi odcinka; każdy prowadzący ma własny AnalyserNode
 * (jego szczęka rusza się z JEGO głosu). Pod spodem podkład z biblioteki muzyki Katedry ściszany pod mowę.
 * Okrzyk gola = syntetyczny róg i szum trybun (nasze, bez cudzych nagrań). Wszystko idzie też do strumienia nagrania.
 */
import { amplituda } from './usta';

export interface Utwor { plik: string; tytul: string; url: string }

export function utworzDzwiek() {
  const ctx = new AudioContext();
  const glowny = ctx.createGain(); glowny.gain.value = 0.9;
  glowny.connect(ctx.destination);
  const nagranie = ctx.createMediaStreamDestination();
  glowny.connect(nagranie);
  const muzykaG = ctx.createGain(); muzykaG.gain.value = 0; muzykaG.connect(glowny);
  const efektyG = ctx.createGain(); efektyG.gain.value = 0.6; efektyG.connect(glowny);
  const analizatory = new Map<string, { a: AnalyserNode; dane: Uint8Array<ArrayBuffer> }>();
  const zrodla: AudioScheduledSourceNode[] = [];
  let szum: AudioBuffer | null = null;

  const analizator = (kto: string) => {
    let x = analizatory.get(kto);
    if (!x) { const a = ctx.createAnalyser(); a.fftSize = 512; a.connect(glowny); x = { a, dane: new Uint8Array(new ArrayBuffer(a.fftSize)) }; analizatory.set(kto, x); }
    return x;
  };

  async function dekoduj(u: string): Promise<AudioBuffer> {
    const r = await fetch(u);
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.message || `HTTP ${r.status}`); }
    return ctx.decodeAudioData(await r.arrayBuffer());
  }

  /** Planuje bufor głosu na czas `kiedy` (sekundy zegara ctx) przez analizator mówcy. */
  function glos(kto: string, bufor: AudioBuffer, kiedy: number): void {
    const s = ctx.createBufferSource(); s.buffer = bufor;
    s.connect(analizator(kto).a);
    s.start(kiedy); zrodla.push(s);
  }

  /** Podkład: zapętlony, głośniej w przerwach, ściszony pod każdą kwestią (`mowa` = przedziały w sekundach ctx). */
  function podklad(bufor: AudioBuffer, od: number, doKiedy: number, mowa: [number, number][], { glosno = 0.42, cicho = 0.1 } = {}): void {
    const s = ctx.createBufferSource(); s.buffer = bufor; s.loop = true;
    s.connect(muzykaG); s.start(od); s.stop(doKiedy + 0.05); zrodla.push(s);
    const g = muzykaG.gain;
    g.cancelScheduledValues(0); g.setValueAtTime(0, od); g.linearRampToValueAtTime(glosno, od + 1.2);
    for (const [a, b] of mowa) { g.setTargetAtTime(cicho, Math.max(od, a - 0.25), 0.08); g.setTargetAtTime(glosno, b + 0.15, 0.35); }
    g.setTargetAtTime(0, doKiedy - 1.5, 0.4);
  }

  function rog(kiedy: number): void {
    for (const [f, d] of [[392, 0], [523, 0.18], [659, 0.36]] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = f;
      g.gain.setValueAtTime(0, kiedy + d); g.gain.linearRampToValueAtTime(0.18, kiedy + d + 0.03); g.gain.exponentialRampToValueAtTime(0.001, kiedy + d + 0.5);
      o.connect(g).connect(efektyG); o.start(kiedy + d); o.stop(kiedy + d + 0.55); zrodla.push(o);
    }
    if (!szum) { szum = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = szum.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(); s.buffer = szum;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.6;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, kiedy); g.gain.linearRampToValueAtTime(0.35, kiedy + 0.25); g.gain.exponentialRampToValueAtTime(0.001, kiedy + 2);
    s.connect(f).connect(g).connect(efektyG); s.start(kiedy); s.stop(kiedy + 2.05); zrodla.push(s);
  }

  return {
    ctx,
    dekoduj,
    glos, podklad, rog,
    async utwory(): Promise<Utwor[]> { try { const j = await (await fetch('/api/rytm/utwory')).json(); return Array.isArray(j?.utwory) ? j.utwory : []; } catch { return []; } },
    /** Głośność 0–1 mówcy teraz (z jego analizatora). */
    amp(kto: string): number { const x = analizatory.get(kto); if (!x) return 0; x.a.getByteTimeDomainData(x.dane); return amplituda(x.dane); },
    strumien: () => nagranie.stream,
    zatrzymaj(): void { for (const z of zrodla.splice(0)) { try { z.stop(); } catch { /* już stoi */ } z.disconnect(); } muzykaG.gain.cancelScheduledValues(0); muzykaG.gain.value = 0; },
  };
}
export type Dzwiek = ReturnType<typeof utworzDzwiek>;
