// Ergänzt src/i18n/en.ts um Paare aus einer JSON-Datei {deutsch: englisch}
const fs = require('fs');
const f = 'src/i18n/en.ts';
const src = fs.readFileSync(f, 'utf8');
const obj = new Function('return ' + src.replace(/^[\s\S]*?=\s*/, '').replace(/;\s*$/, ''))();
Object.assign(obj, JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
const sorted = Object.fromEntries(Object.entries(obj).sort(([a], [b]) => (a < b ? -1 : 1)));
fs.writeFileSync(f, 'export const en: Record<string, string> = ' + JSON.stringify(sorted, null, 1) + ';\n');
console.log(Object.keys(sorted).length);
