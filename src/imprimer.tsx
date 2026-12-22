import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

/** Affiche le contenu hors écran, attend polices et images, puis ouvre l'impression du navigateur. */
export async function imprimer(contenu: ReactNode, format: 'portrait' | 'landscape'): Promise<void> {
  const boite = document.getElementById('impression')!;
  const div = document.createElement('div'), style = document.createElement('style');
  style.textContent = `@page{size:A4 ${format};margin:0}`;
  boite.replaceChildren(style, div);
  const racine = createRoot(div);
  flushSync(() => racine.render(contenu));
  const image = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await image(); await new Promise((r) => setTimeout(r, 120)); await document.fonts.ready;
  await Promise.all([...div.querySelectorAll('img')].map((i) => i.decode().catch(() => undefined)));
  await image();
  const fini = new Promise<void>((r) => addEventListener('afterprint', () => r(), { once: true }));
  window.print();
  await Promise.race([fini, new Promise((r) => setTimeout(r, 120_000))]);
  // Sur téléphone, "afterprint" arrive avant la fin : le contenu reste en place jusqu'à la prochaine impression.
  if (!/Android|iPhone|iPad/.test(navigator.userAgent)) { racine.unmount(); boite.replaceChildren(); }
}
