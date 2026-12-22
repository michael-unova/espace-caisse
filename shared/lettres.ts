const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const D = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];
/** final : vrai si rien ne suit (accord de "vingts" et "cents"). */
function sous100(n: number, final: boolean): string {
  if (n < 20) return U[n];
  if (n < 70) {
    const u = n % 10, d = D[Math.floor(n / 10)];
    return u === 0 ? d : u === 1 ? `${d} et un` : `${d}-${U[u]}`;
  }
  if (n < 80) return n === 71 ? 'soixante et onze' : `soixante-${U[n - 60]}`;
  return n === 80 ? (final ? 'quatre-vingts' : 'quatre-vingt') : `quatre-vingt-${U[n - 80]}`;
}
function sous1000(n: number, final: boolean): string {
  const c = Math.floor(n / 100), r = n % 100;
  if (c === 0) return sous100(r, final);
  const cent = c === 1 ? 'cent' : `${U[c]} cent${r === 0 && final ? 's' : ''}`;
  return r === 0 ? cent : `${cent} ${sous100(r, final)}`;
}
export function enLettres(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1e12) throw new Error('nombre hors limites');
  if (n === 0) return U[0];
  const p: string[] = [];
  const md = Math.floor(n / 1e9), mi = Math.floor(n / 1e6) % 1000, k = Math.floor(n / 1000) % 1000, r = n % 1000;
  if (md) p.push(`${sous1000(md, true)} milliard${md > 1 ? 's' : ''}`);
  if (mi) p.push(`${sous1000(mi, true)} million${mi > 1 ? 's' : ''}`);
  if (k) p.push(k === 1 ? 'mille' : `${sous1000(k, false)} mille`);
  if (r) p.push(sous1000(r, true));
  return p.join(' ');
}
/** "cinquante mille ariary", "deux millions d'ariary" */
export const montantEnLettres = (n: number) => `${enLettres(n)} ${n >= 1e6 && n % 1e6 === 0 ? "d'" : ''}ariary`;
