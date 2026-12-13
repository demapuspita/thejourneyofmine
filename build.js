const fs = require('fs');
const path = require('path');

function readJsonEntries(relPath, category) {
  const fullPath = path.join(__dirname, relPath);
  if (!fs.existsSync(fullPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : (parsed.entries || []);
    return list.map((item, i) => ({
      id: item.id || `${category}-${i}`,
      category,
      ...item
    }));
  } catch {
    return [];
  }
}

const entries = [
  ...readJsonEntries('data/reading.json', 'read'),
  ...readJsonEntries('data/watching.json', 'watch')
];

fs.writeFileSync(path.join(__dirname, 'entries.json'), JSON.stringify(entries, null, 2));
console.log(`Built entries.json with ${entries.length} entries.`);