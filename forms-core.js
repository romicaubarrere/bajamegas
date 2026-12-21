// Formularios PDF: nombres de campos legibles y límites. Sin DOM.
export const MAX_FIELDS = 150;

// Los formularios oficiales llaman a los campos «topmostSubform[0].Page1[0].f1_01[0]»: se muestra lo útil.
export function shortName(name) {
  const parts = String(name ?? '').split('.').map(p => p.replace(/\[\d+\]$/, '').trim()).filter(Boolean);
  const generic = /^(topmostSubform|form1|form|page\d*|subform\d*|pdf|root|data)$/i;
  const useful = parts.filter(p => !generic.test(p));
  const last = (useful.length ? useful : parts).slice(-2).join(' · ');
  return last.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Campo';
}

// Nombres repetidos (por ejemplo, varios «Campo»): se numeran para distinguirlos.
export function labelFields(names) {
  const counts = new Map(), seen = new Map();
  const short = names.map(shortName);
  for (const s of short) counts.set(s, (counts.get(s) || 0) + 1);
  return short.map(s => { if (counts.get(s) === 1) return s; const n = (seen.get(s) || 0) + 1; seen.set(s, n); return s + ' (' + n + ')'; });
}
