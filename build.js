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

// Built-in frontmatter parser supporting nested lists (notes_list), | / > blocks, AND YAML wrapped lines
function parseFrontmatterFallback(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { data: {}, content: raw };

  const lines = match[1].split(/\r?\n/);
  const data = {};
  let currentListKey = null;
  let currentItem = null;
  let lastTarget = null; // { obj, key, blockStyle, minIndent }

  for (const line of lines) {
    const indent = line.search(/\S/);

    // Blank line inside a multi-line value
    if (indent === -1) {
      if (lastTarget && typeof lastTarget.obj[lastTarget.key] === 'string') {
        lastTarget.obj[lastTarget.key] += '\n';
      }
      continue;
    }

    // Top-level key (indent === 0)
    if (indent === 0) {
      if (currentListKey && currentItem) {
        data[currentListKey].push(currentItem);
        currentItem = null;
      }
      currentListKey = null;
      lastTarget = null;

      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      const rest = line.slice(idx + 1).trim();

      if (rest === '') {
        data[key] = [];
        currentListKey = key;
      } else if (rest === '|' || rest === '>' || rest === '|-' || rest === '>-') {
        data[key] = '';
        lastTarget = { obj: data, key, blockStyle: rest[0], minIndent: 2 };
      } else {
        data[key] = parseScalar(rest);
        if (typeof data[key] === 'string') {
          lastTarget = { obj: data, key, blockStyle: 'plain', minIndent: 2 };
        }
      }
      continue;
    }

    // Indented lines (indent > 0)
    const trimmed = line.trim();

    // New item in a list (e.g. "  - note_type: Quote")
    if (currentListKey && trimmed.startsWith('- ')) {
      if (currentItem) data[currentListKey].push(currentItem);
      currentItem = {};
      lastTarget = null;

      const afterDash = trimmed.slice(2);
      const idx = afterDash.indexOf(':');
      if (idx !== -1) {
        const k = afterDash.slice(0, idx).trim();
        const v = afterDash.slice(idx + 1).trim();
        if (v === '|' || v === '>' || v === '|-' || v === '>-') {
          currentItem[k] = '';
          lastTarget = { obj: currentItem, key: k, blockStyle: v[0], minIndent: indent + 4 };
        } else {
          currentItem[k] = parseScalar(v);
          if (typeof currentItem[k] === 'string') {
            lastTarget = { obj: currentItem, key: k, blockStyle: 'plain', minIndent: indent + 4 };
          }
        }
      }
      continue;
    }

    // Key-value pair inside a list item (e.g. "    quote: Menyeramkan...")
    if (currentListKey && currentItem) {
      const keyMatch = trimmed.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
      if (keyMatch && (!lastTarget || lastTarget.blockStyle === 'plain' || indent < lastTarget.minIndent)) {
        const k = keyMatch[1];
        const v = keyMatch[2].trim();
        if (v === '|' || v === '>' || v === '|-' || v === '>-') {
          currentItem[k] = '';
          lastTarget = { obj: currentItem, key: k, blockStyle: v[0], minIndent: indent + 2 };
        } else {
          currentItem[k] = parseScalar(v);
          if (typeof currentItem[k] === 'string') {
            lastTarget = { obj: currentItem, key: k, blockStyle: 'plain', minIndent: indent + 2 };
          } else {
            lastTarget = null;
          }
        }
        continue;
      }
    }

    // Continuation / wrapped line for the previous string value
    if (lastTarget && typeof lastTarget.obj[lastTarget.key] === 'string') {
      const prev = lastTarget.obj[lastTarget.key];
      if (lastTarget.blockStyle === '|') {
        lastTarget.obj[lastTarget.key] = prev ? `${prev}\n${trimmed}` : trimmed;
      } else {
        // Folded ('>') or plain wrapped YAML lines join with a space
        lastTarget.obj[lastTarget.key] = prev
          ? (prev.endsWith('\n') ? `${prev}${trimmed}` : `${prev} ${trimmed}`)
          : trimmed;
      }
    }
  }

  if (currentListKey && currentItem) {
    data[currentListKey].push(currentItem);
  }

  // Clean up any trailing newlines/quotes from multi-line values
  const cleanStrings = (obj) => {
    for (const k of Object.keys(obj)) {
      if (typeof obj[k] === 'string') {
        obj[k] = unquote(obj[k].trim());
      } else if (Array.isArray(obj[k])) {
        obj[k].forEach(item => { if (item && typeof item === 'object') cleanStrings(item); });
      }
    }
  };
  cleanStrings(data);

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
