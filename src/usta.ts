/**
 * 👄 Ruch ust w studiu — UCZCIWIE: to NIE jest lip-sync. Bryły z Meshy/TRELLIS nie mają blendshape'ów (kształtów ust
 * pod fonemy), więc szczęka i głowa ruszają się z GŁOŚNOŚCI głosu (WebAudio AnalyserNode, próbki w czasie).
 * Głośniej = szerzej otwarta szczęka, akcenty = skinienie głowy. Czysta matematyka — testy w testy/usta.test.ts.
 */

/** Głośność RMS 0–1 z próbek AnalyserNode.getByteTimeDomainData (128 = cisza). */
export function amplituda(probki: ArrayLike<number>): number {
  if (!probki.length) return 0;
  let s = 0;
  for (let i = 0; i < probki.length; i++) { const x = (probki[i] - 128) / 128; s += x * x; }
  return Math.min(1, Math.sqrt(s / probki.length));
}

export interface StanUst { szczeka: number; glowa: number; szczyt: number; czasAkcentu: number }
export const START_UST: StanUst = { szczeka: 0, glowa: 0, szczyt: 0.05, czasAkcentu: 0 };

/**
 * Następna klatka: szczęka otwiera się szybko, zamyka wolniej (jak przy mowie), skalowana do szczytu głośności
 * mówcy (cichy i głośny głos otwierają usta podobnie). Bramka szumu: poniżej `prog` usta zamknięte.
 * `glowa` = skinienie na akcencie (nagły skok głośności), wygasa w ~0,4 s.
 */
export function krokUst(st: StanUst, amp: number, dt: number, { prog = 0.02 } = {}): StanUst {
  const szczyt = Math.max(amp, st.szczyt * Math.exp(-dt / 3), 0.05);
  const cel = amp < prog ? 0 : Math.min(1, (amp / szczyt) ** 0.7);
  const tempo = cel > st.szczeka ? 28 : 12;
  const szczeka = st.szczeka + (cel - st.szczeka) * Math.min(1, dt * tempo);
  const akcent = amp - st.szczeka * szczyt > 0.35 * szczyt && st.czasAkcentu > 0.25;
  const czasAkcentu = akcent ? 0 : st.czasAkcentu + dt;
  const glowa = akcent ? 1 : st.glowa * Math.exp(-dt / 0.15);
  return { szczeka, glowa, szczyt, czasAkcentu };
}
