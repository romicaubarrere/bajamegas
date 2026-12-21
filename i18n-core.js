// Traducción de textos de la página. Lógica pura: busca el texto exacto y, si no está, prueba los patrones.
export function makeTranslator(dictionary, patterns) {
  const lookup = new Map(Object.entries(dictionary));
  const t = text => {
    const value = String(text ?? '');
    const parts = /^(\s*)([\s\S]*?)(\s*)$/.exec(value), core = parts[2].replace(/\s+/g, ' ');
    if (!core) return value;
    let out = lookup.get(core);
    if (out === undefined) {
      for (const [pattern, build] of patterns) {
        const match = pattern.exec(core);
        if (match) { out = build(match, t); break; }
      }
    }
    return out === undefined ? value : parts[1] + out + parts[3];
  };
  return t;
}
export const LANGS = ['es', 'en', 'pt'];
export const validLang = value => LANGS.includes(value) ? value : 'es';
