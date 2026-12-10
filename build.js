const fs = require('fs');
const path = require('path');

const entriesDir = path.join(__dirname, 'entries');
const outputFile = path.join(__dirname, 'entries.json');

if (!fs.existsSync(entriesDir)) {
  fs.writeFileSync(outputFile, '[]');
  process.exit(0);
}

function unquote(val) {
  val = val.trim();
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    return val.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n');
  }
  return val;
}

function parseMarkdown(raw, filename) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const data = { id: filename.replace(/\.md$/, ''), notes: '', notes_list: [] };
  if (!match) {
    data.notes = raw.trim();
    return data;
  }

  const [, frontmatter, body] = match;
  const lines = frontmatter.split(/\r?\n/);
  let currentListKey = null;
  let currentItem = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;

    // Top-level key
    if (!line.startsWith(' ') && !line.startsWith('-')) {
      currentListKey = null;
      currentItem = null;
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim();
      if (val === '' || val === '[]') {
        data[key] = [];
        currentListKey = key;
      } else {
        data[key] = unquote(val);
      }
    } else if (currentListKey) {
      // List item start: "  - key: val"
      const itemStart = line.match(/^\s*-\s+([^:]+):\s*(.*)$/);
      if (itemStart) {
        currentItem = {};
        data[currentListKey].push(currentItem);
        currentItem[itemStart[1].trim()] = unquote(itemStart[2]);
        continue;
      }
      // List item property: "    key: val"
      const itemProp = line.match(/^\s+([^:]+):\s*(.*)$/);
      if (itemProp && currentItem) {
        currentItem[itemProp[1].trim()] = unquote(itemProp[2]);
      }
    }
  }

  data.notes = body.trim();
  return data;
}

const files = fs.readdirSync(entriesDir).filter(f => f.endsWith('.md'));
const entries = files.map(file => {
  const content = fs.readFileSync(path.join(entriesDir, file), 'utf8');
  return parseMarkdown(content, file);
});

fs.writeFileSync(outputFile, JSON.stringify(entries, null, 2));
console.log(`Built ${entries.length} entries into entries.json`);