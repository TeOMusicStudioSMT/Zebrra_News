/**
 * 🤖 Automat nagrywania dla 🌙 Wieczoru Tańca (most: services/WieczorTanca.js) — wspólny dla Studia Zebrra Sports
 * (odcinki tańca `z-…`) i Mame Leon Show (`m-…`). Gdy włączony w tej karcie (jedno kliknięcie = gest, który
 * odblokowuje dźwięk), co minutę pyta most o odcinek Z POLEM `wieczor` w stanie „studio” bez filmu i nagrywa go sam.
 * Odcinki zrobione ręcznie nie są ruszane. Karta musi zostać otwarta (Pierścień trzyma ją w tle).
 */
export interface DoNagrania { id: string; opis: string }
export interface Automat { wlaczony(): boolean }

export function podepnijAutomat({ klucz, znajdz, nagraj, zajety, przebudz }: {
  klucz: string; znajdz: (pomin: Set<string>) => Promise<DoNagrania | null>; nagraj: (id: string) => Promise<void>; zajety: () => boolean; przebudz: () => Promise<void>;
}): Automat {
  // odcinek nagrany przed chwilą może jeszcze się wysyłać (stan „studio” do końca wysyłki) — 10 min przerwy na id
  const proby = new Map<string, number>();
  const pomin = () => new Set([...proby].filter(([, t]) => Date.now() - t < 10 * 60_000).map(([id]) => id));
  const cb = document.getElementById('automat') as HTMLInputElement | null;
  const stan = document.getElementById('automatStan');
  const napisz = (t: string) => { if (stan) stan.textContent = t; };
  let wl = false;
  try { wl = localStorage.getItem(klucz) === '1'; } catch { /* bez pamięci */ }
  let trwa = false;
  async function krok(): Promise<void> {
    if (!wl || trwa || zajety()) return;
    trwa = true;
    try {
      const o = await znajdz(pomin());
      if (!o) { napisz('🤖 czekam na odcinek 🌙 Wieczoru Tańca (most zakłada go po nagraniu występu)'); return; }
      napisz(`🤖 nagrywam: ${o.opis}`);
      proby.set(o.id, Date.now());
      await nagraj(o.id);
    } catch (e) { napisz(`🤖 ⚠ ${(e as Error).message}`); }
    finally { trwa = false; }
  }
  if (cb) {
    cb.checked = wl;
    cb.addEventListener('change', () => {
      wl = cb.checked;
      try { localStorage.setItem(klucz, wl ? '1' : '0'); } catch { /* bez pamięci */ }
      if (wl) { void przebudz().then(krok); } else napisz('🤖 automat nagrywania wyłączony');
    });
  }
  napisz(wl ? '🤖 włączony — kliknij raz w stronę, żeby przeglądarka pozwoliła na dźwięk' : '🤖 automat nagrywania wyłączony');
  window.setInterval(() => void krok(), 60_000);
  return { wlaczony: () => wl };
}
