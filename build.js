const fs = require('fs');
const path = require('path');

const FOLDERS = [
  { dir: 'content/reading', category: 'read' },
  { dir: 'content/watching', category: 'watch' },
  { dir: 'content/entries', category: null }
];

// Uses gray-matter if installed, otherwise parses YAML frontmatter directly
let parseFrontmatter;
try {
  const matter = require('gray-matter');
  parseFrontmatter = (raw) => {
    const { data, content } = matter(raw);
    return { data, content };
  };
} catch {
  parseFrontmatter = (raw) => {
    const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!match) return { data: {}, content: raw };
    const data = {};
    for (const line of match[1].split(/\r?\n/)) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      let val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      if (val !== '' && !isNaN(val)) val = Number(val);
      data[key] = val;
    }
    return { data, content: match[2] };
  };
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
