const fs = require('fs');
const path = require('path');
const matter = require('gray-matter');

const FOLDERS = [
  { dir: 'content/reading', category: 'read' },
  { dir: 'content/watching', category: 'watch' },
  { dir: 'content/entries', category: null } // keeps any legacy entries working
];

const entries = [];

for (const { dir, category } of FOLDERS) {
  const fullDir = path.join(__dirname, dir);
  if (!fs.existsSync(fullDir)) continue;

  for (const file of fs.readdirSync(fullDir)) {
    if (!file.endsWith('.md')) continue;
    const raw = fs.readFileSync(path.join(fullDir, file), 'utf8');
    const { data, content } = matter(raw);
    const id = file.replace(/\.md$/, '');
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
