const fs = require('fs');
const path = require('path');

const entriesDir = path.join(__dirname, 'entries');
const outFile = path.join(__dirname, 'entries.json');

// Lightweight YAML frontmatter parser supporting nested lists & multi-line strings
function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { data: {}, body: raw.trim() };

  const lines = match[1].split(/\r?\n/);
  const body = match[2].trim();
  const data = {};

  let currentListKey = null;
  let currentItem = null;
  let multilineTarget = null; // { obj, key, indent, style }

  const unquote = (v) => {
    v = v.trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n');
    }
    return v;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      if (multilineTarget) multilineTarget.obj[multilineTarget.key] += '\n';
      continue;
    }

    const indent = line.search(/\S/);

    // Continue reading a multi-line block (| or >) or wrapped folded text
    if (multilineTarget) {
      if (indent >= multilineTarget.indent) {
        const text = line.slice(multilineTarget.indent);
        const sep = multilineTarget.style === '|' ? '\n' : ' ';
        multilineTarget.obj[multilineTarget.key] = multilineTarget.obj[multilineTarget.key]
          ? multilineTarget.obj[multilineTarget.key] + sep + text
          : text;
        continue;
      } else {
        multilineTarget.obj[multilineTarget.key] = multilineTarget.obj[multilineTarget.key].trim();
        multilineTarget = null;
      }
    }

    // List item start (e.g. "  - note_type: Quote")
    const listMatch = line.match(/^\s+-\s+([a-zA-Z0-9_]+):\s*(.*)$/);
    if (listMatch && currentListKey) {
      currentItem = {};
      data[currentListKey].push(currentItem);
      const [, k, val] = listMatch;
      if (val === '|' || val === '|-' || val === '>' || val === '>-') {
        currentItem[k] = '';
        multilineTarget = { obj: currentItem, key: k, indent: indent + 4, style: val[0] };
      } else {
        currentItem[k] = unquote(val);
      }
      continue;
    }

    // Property inside current list item (e.g. "    quote: >-")
    if (indent >= 2 && currentListKey && currentItem) {
      const subMatch = line.match(/^\s+([a-zA-Z0-9_]+):\s*(.*)$/);
      if (subMatch) {
        const [, k, val] = subMatch;
        if (val === '|' || val === '|-' || val === '>' || val === '>-') {
          currentItem[k] = '';
          multilineTarget = { obj: currentItem, key: k, indent: indent + 2, style: val[0] };
        } else {
          currentItem[k] = unquote(val);
          // Handle Decap CMS plain wrapped lines without | or >
          if (i + 1 < lines.length) {
            const nextIndent = lines[i + 1].search(/\S/);
            if (nextIndent > indent && !lines[i + 1].trim().startsWith('-')) {
              multilineTarget = { obj: currentItem, key: k, indent: nextIndent, style: '>' };
            }
          }
        }
        continue;
      }
    }

    // Top-level key (e.g. "title: Pasien" or "notes_list:")
    const topMatch = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    if (topMatch) {
      currentListKey = null;
      currentItem = null;
      const [, k, val] = topMatch;
      if (val === '') {
        data[k] = [];
        currentListKey = k;
      } else if (val === '|' || val === '|-' || val === '>' || val === '>-') {
        data[k] = '';
        multilineTarget = { obj: data, key: k, indent: 2, style: val[0] };
      } else {
        data[k] = unquote(val);
      }
    }
  }

  if (multilineTarget) {
    multilineTarget.obj[multilineTarget.key] = multilineTarget.obj[multilineTarget.key].trim();
  }

  return { data, body };
}

const entries = [];
if (fs.existsSync(entriesDir)) {
  const files = fs.readdirSync(entriesDir).filter(f => f.endsWith('.md')).sort().reverse();
  for (const file of files) {
    const raw = fs.readFileSync(path.join(entriesDir, file), 'utf8');
    const { data, body } = parseFrontmatter(raw);
    entries.push({
      id: file.replace(/\.md$/, ''),
      notes: body,
      notes_list: Array.isArray(data.notes_list) ? data.notes_list : [],
      ...data
    });
  }
}

fs.writeFileSync(outFile, JSON.stringify(entries, null, 2));
console.log(`Built ${entries.length} entries into entries.json`);
