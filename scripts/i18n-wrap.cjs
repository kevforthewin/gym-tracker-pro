/**
 * Codemod: packt deutsche UI-Texte in tr(...) ein (src/i18n). Mehrfach ausführbar.
 * node scripts/i18n-wrap.cjs <dateien…>
 */
const ts = require('typescript');
const fs = require('fs');
const path = require('path');

const GERMAN = /[äöüÄÖÜß]/;
const SKIP_ATTR = new Set([
  'className',
  'class',
  'key',
  'id',
  'to',
  'href',
  'type',
  'variant',
  'inputMode',
  'autoComplete',
  'accept',
  'src',
  'rel',
  'target',
  'name',
  'value',
  'role',
  'pattern',
  'step',
  'min',
  'max',
  'mode',
  'lang',
  'd',
  'fill',
  'stroke',
  'viewBox',
]);
const LABEL_KEYS = new Set([
  'label',
  'title',
  'subtitle',
  'text',
  'message',
  'hint',
  'placeholder',
  'ok',
  'cancel',
  'detail',
  'desc',
  'description',
  'caption',
  'empty',
  'tip',
  'note',
  'help',
  'headline',
  'kicker',
  'body',
  'cta',
  'reason',
  'why',
  'short',
  'long',
  'unit',
  'sub',
  'info',
  'question',
  'answer',
  'error',
  'confirm',
]);
const SKIP_CALLS = new Set([
  'tr',
  't',
  'getMeta',
  'setMeta',
  'all',
  'save',
  'patch',
  'remove',
  'table',
  'getItem',
  'setItem',
  'removeItem',
  'querySelector',
  'querySelectorAll',
  'getElementById',
  'addEventListener',
  'removeEventListener',
  'from',
  'select',
  'eq',
  'order',
  'rpc',
  'matchCatalog',
  'require',
  'import',
  'includes',
  'startsWith',
  'endsWith',
  'split',
  'replace',
  'indexOf',
  'match',
  'test',
  'get',
  'has',
  'set',
  'delete',
  'where',
  'equals',
  'toLocaleLowerCase',
  'toLowerCase',
  'localeCompare',
  'thumbUrl',
  'useParams',
  'navigate',
  'nav',
  'console.log',
  'log',
  'warn',
  'debug',
  'push',
]);

/** sieht der String wie natürliche Sprache aus? */
function isProse(s, { loose = false } = {}) {
  if (!/[A-Za-zÄÖÜäöüß]/.test(s)) return false;
  if (/^[a-z0-9_\-:./#?=&%@+*[\]()|<>!,;~^$ ]+$/.test(s) && !/ [a-z]+ [a-z]+/.test(s) && !GERMAN.test(s)) return false; // ids, Pfade, Klassen
  if (/^(https?:|mailto:|\/|#|\.|data:)/.test(s)) return false;
  if (/^[\w-]+(\s+[\w:/[\]().%-]+)*$/.test(s) && /\b(flex|grid|text-|bg-|px-|py-|rounded|gap-|w-|h-|mt-|mb-|items-|justify-|font-|border)/.test(s)) return false; // Tailwind
  if (GERMAN.test(s)) return true;
  if (/^[A-ZÄÖÜ][a-zäöüß]+([ ,.:!?–-]|$)/.test(s) && (/\s/.test(s) || loose)) return true;
  if (/^[„“"(]/.test(s) && /\s/.test(s)) return true;
  const CLS =
    /\b(flex|grid|block|inline|hidden|truncate|italic|underline|uppercase|lowercase|relative|absolute|fixed|sticky|static|shrink|grow|border|rounded|shadow|ring|transition|sr|peer|group|container|contents|table|visible|invisible|outline)\b/;
  if (/^[a-zäöüß]+( [a-zäöüß.,!?…]+)+$/.test(s.trim()) && !CLS.test(s)) return true;
  return false;
}

function cookJsxText(raw) {
  if (!raw.includes('\n')) return raw;
  const lines = raw.split('\n');
  const out = [];
  lines.forEach((l, i) => {
    let x = l.replace(/\t/g, ' ');
    if (i > 0) x = x.replace(/^\s+/, '');
    if (i < lines.length - 1) x = x.replace(/\s+$/, '');
    if (x) out.push(x);
  });
  return out.join(' ');
}

const q = (s) => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";

function hasJsx(node) {
  let found = false;
  const v = (n) => {
    if (found) return;
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)) found = true;
    else ts.forEachChild(n, v);
  };
  v(node);
  return found;
}

function calleeName(call) {
  const e = call.expression;
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e)) return e.name.text;
  return '';
}

function processFile(file) {
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = []; // {start,end,text}
  const covered = (n) => edits.some((e) => n.getStart(sf) >= e.start && n.getEnd() <= e.end);

  const exprText = (n) => src.slice(n.getStart(sf), n.getEnd());

  function templateToCall(tpl) {
    // `a ${x} b` -> tr('a {0} b', [x])
    let key = tpl.head.text;
    const args = [];
    tpl.templateSpans.forEach((sp, i) => {
      key += `{${i}}` + sp.literal.text;
      args.push(exprText(sp.expression));
    });
    return { key, args };
  }

  function skipStringContext(node) {
    const p = node.parent;
    if (!p) return true;
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isExternalModuleReference(p)) return true;
    if (ts.isPropertyAssignment(p) && p.name === node) return true;
    if (ts.isElementAccessExpression(p) && p.argumentExpression === node) return true;
    if (ts.isCaseClause(p)) return true;
    if (
      ts.isBinaryExpression(p) &&
      [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken].includes(
        p.operatorToken.kind,
      )
    )
      return true;
    if (ts.isCallExpression(p) && p.arguments.includes(node) && SKIP_CALLS.has(calleeName(p))) return true;
    if (ts.isJsxAttribute(p)) return SKIP_ATTR.has(p.name.getText(sf)) || p.name.getText(sf).startsWith('data-');
    return false;
  }

  function labelContext(node) {
    const p = node.parent;
    if (ts.isPropertyAssignment(p) && p.initializer === node) return LABEL_KEYS.has(p.name.getText(sf).replace(/['"]/g, ''));
    if (ts.isJsxAttribute(p)) return true;
    if (ts.isJsxExpression(p) && ts.isJsxAttribute(p.parent)) return !SKIP_ATTR.has(p.parent.name.getText(sf));
    if (ts.isConditionalExpression(p) && (p.whenTrue === node || p.whenFalse === node)) return ts.isJsxExpression(p.parent) || labelContext(p);
    return false;
  }

  function visit(node) {
    if (covered(node)) return;
    // JSX-Kinder: Text (+ einfache Ausdrücke) zusammenfassen
    if ((ts.isJsxElement(node) || ts.isJsxFragment(node)) && node.children.length) {
      const kids = node.children;
      const textKids = kids.filter((k) => ts.isJsxText(k) && /[A-Za-zÄÖÜäöüß]/.test(k.text) && !k.text.includes('&'));
      if (textKids.length) {
        const simple = kids.every((k) => ts.isJsxText(k) || (ts.isJsxExpression(k) && (!k.expression || !hasJsx(k.expression))));
        const meaningful = kids.filter((k) => !(ts.isJsxText(k) && !k.text.trim()));
        if (simple && meaningful.length > 1 && meaningful.some((k) => ts.isJsxExpression(k) && k.expression)) {
          let key = '';
          const args = [];
          for (const k of kids) {
            if (ts.isJsxText(k)) key += cookJsxText(k.text);
            else if (k.expression) {
              if (ts.isStringLiteral(k.expression)) key += k.expression.text;
              else {
                key += `{${args.length}}`;
                args.push(exprText(k.expression));
              }
            }
          }
          const lead = key.match(/^\s*/)[0],
            trail = key.match(/\s*$/)[0];
          const core = key.trim();
          if (isProse(core, { loose: true }) || /[A-Za-zÄÖÜäöüß]{3}/.test(core.replace(/\{\d+\}/g, ''))) {
            const first = kids[0],
              last = kids[kids.length - 1];
            edits.push({
              start: first.getStart(sf),
              end: last.getEnd(),
              text: `${lead ? "{' '}" : ''}{tr(${q(core)}${args.length ? `, [${args.join(', ')}]` : ''})}${trail ? "{' '}" : ''}`,
            });
            return;
          }
        }
        for (const k of textKids) {
          const cooked = cookJsxText(k.text);
          const core = cooked.trim();
          if (!core || !/[A-Za-zÄÖÜäöüß]/.test(core)) continue;
          if (/^[A-Za-z0-9 ×·.,:+\-–/%()]*$/.test(core) && !/[a-z]{3}/i.test(core)) continue; // Zahlen/Symbole
          const lead = /^\s/.test(cooked) ? "{' '}" : '';
          const trail = /\s$/.test(cooked) ? "{' '}" : '';
          edits.push({ start: k.getStart(sf, false) === k.pos ? k.pos : k.pos, end: k.end, text: `${lead}{tr(${q(core)})}${trail}` });
        }
      }
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const s = node.text;
      if (!skipStringContext(node) && (isProse(s) || (labelContext(node) && isProse(s, { loose: true })))) {
        const inAttr = ts.isJsxAttribute(node.parent);
        const call = `tr(${q(s)})`;
        edits.push({ start: node.getStart(sf), end: node.getEnd(), text: inAttr ? `{${call}}` : call });
        return;
      }
    }
    if (ts.isTemplateExpression(node)) {
      const { key, args } = templateToCall(node);
      if (!skipStringContext(node) && isProse(key.replace(/\{\d+\}/g, ' ').trim() ? key : '', { loose: labelContext(node) })) {
        edits.push({ start: node.getStart(sf), end: node.getEnd(), text: `tr(${q(key)}, [${args.join(', ')}])` });
        return;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  if (!edits.length) return 0;
  edits.sort((a, b) => b.start - a.start);
  let out = src;
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  if (!/import \{[^}]*\btr\b[^}]*\} from '[./]+i18n'/.test(out)) {
    let rel = path.relative(path.dirname(file), 'src/i18n').replace(/\\/g, '/');
    if (!rel.startsWith('.')) rel = './' + rel;
    out = `import { tr } from '${rel}';\n` + out;
  }
  fs.writeFileSync(file, out);
  return edits.length;
}

let total = 0;
for (const f of process.argv.slice(2)) {
  const n = processFile(f);
  if (n) console.log(String(n).padStart(4), f);
  total += n;
}
console.log('total', total);
