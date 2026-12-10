const fs = require('fs');
const path = require('path');

const entriesDir = path.join(__dirname, 'entries');
const outputFile = path.join(__dirname, 'entries.json');

if (!fs.existsSync(entriesDir)) {
  fs.writeFileSync(outputFile, '[]');
  process.exit(0);
}

function parseMarkdown(raw, filename) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const data = { id: filename.replace(/\.md$/, ''), notes: '' };
  if (!match) {
    data.notes = raw.trim();
    return data;
  }
  const [, frontmatter, body] = match;
  for (const line of frontmatter.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    data[key] = val;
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