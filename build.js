const fs = require('fs');
const path = require('path');

const FOLDERS = [
  { dir: 'content/reading', category: 'read' },
  { dir: 'content/watching', category: 'watch' },
  { dir: 'content/entries', category: null }
];

function unquote(str) {
  const s = str.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n');
  }
  return s;
}

function parseScalar(rawVal) {
  const s = rawVal.trim();
  if (s === '' || s === 'null' || s === '~') return '';
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return unquote(s);
}

// Built-in frontmatter parser supporting nested lists (notes_list) and multiline blocks
function parseFrontmatterFallback(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { data: {}, content: raw };

  const lines = match[1].split(/\r?\n/);
  const data = {};
  let currentListKey = null;
  let currentItem = null;
  let multilineTarget = null;
  let multilineIndent = 0;
  let multilineLines = [];

  const flushMultiline = () => {
    if (!multilineTarget) return;
    const joined = multilineLines.join('\n').trim();
    if (multilineTarget.item) {
      multilineTarget.item[multilineTarget.key] = joined;
    } else {
      data[multilineTarget.key] = joined;
    }
    multilineTarget = null;
    multilineLines = [];
  };

  for (const line of lines) {
    const indent = line.search(/\S/);

    // Handle YAML block scalars (| or >)
    if (multilineTarget) {
      if (indent === -1 || indent >= multilineIndent) {
        multilineLines.push(indent === -1 ? '' : line.slice(multilineIndent));
        continue;
      } else {
        flushMultiline();
      }
    }

    if (indent === -1) continue;

    // Top-level key
    if (indent === 0) {
      if (currentListKey && currentItem) {
        data[currentListKey].push(currentItem);
        currentItem = null;
      }
      currentListKey = null;

      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      const rest = line.slice(idx + 1).trim();

      if (rest === '') {
        data[key] = [];
        currentListKey = key;
      } else if (rest === '|' || rest === '>' || rest === '|-' || rest === '>-') {
        multilineTarget = { item: null, key };
        multilineIndent = 2;
      } else {
        data[key] = parseScalar(rest);
      }
      continue;
    }

    // List item inside a top-level list (e.g. notes_list)
    if (currentListKey && indent > 0) {
      const trimmed = line.trim();
      if (trimmed.startsWith('- ')) {
        if (currentItem) data[currentListKey].push(currentItem);
        currentItem = {};
        const afterDash = trimmed.slice(2);
        const idx = afterDash.indexOf(':');
        if (idx !== -1) {
          const k = afterDash.slice(0, idx).trim();
          const v = afterDash.slice(idx + 1).trim();
          if (v === '|' || v === '>' || v === '|-' || v === '>-') {
            multilineTarget = { item: currentItem, key: k };
            multilineIndent = indent + 4;
          } else {
            currentItem[k] = parseScalar(v);
          }
        }
      } else if (currentItem) {
        const idx = trimmed.indexOf(':');
        if (idx !== -1) {
          const k = trimmed.slice(0, idx).trim();
          const v = trimmed.slice(idx + 1).trim();
          if (v === '|' || v === '>' || v === '|-' || v === '>-') {
            multilineTarget = { item: currentItem, key: k };
            multilineIndent = indent + 2;
          } else {
            currentItem[k] = parseScalar(v);
          }
        }
      }
    }
  }

  flushMultiline();
  if (currentListKey && currentItem) {
    data[currentListKey].push(currentItem);
  }

  return { data, content: match[2] };
}

let parseFrontmatter;
try {
  const matter = require('gray-matter');
  parseFrontmatter = (raw) => {
    const { data, content } = matter(raw);
    return { data, content };
  };
} catch {
  parseFrontmatter = parseFrontmatterFallback;
}

const entries = [];
const seenIds = new Set();

for (const { dir, category } of FOLDERS) {
  const fullDir = path.join(__dirname, dir);
  if (!fs.existsSync(fullDir)) continue;

  for (const file of fs.readdirSync(fullDir)) {
    if (!file.endsWith('.md')) continue;
    const id = file.replace(/\.md$/, '');
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const raw = fs.readFileSync(path.join(fullDir, file), 'utf8');
    const { data, content } = parseFrontmatter(raw);
    const inferredCategory = category || (['Movie', 'Series', 'Anime', 'Documentary'].includes(data.type) ? 'watch' : 'read');

    entries.push({
      id,
      category: inferredCategory,
      ...data,
      notes: data.notes || content.trim()
    });
  }
}

fs.writeFileSync(path.join(__dirname, 'entries.json'), JSON.stringify(entries, null, 2));
console.log(`Built entries.json with ${entries.length} entries.`);
