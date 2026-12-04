const { createHash, randomUUID } = require('node:crypto');
const { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

function readComments(root) {
  let legacy = [];
  try {
    legacy = JSON.parse(readFileSync(join(root, 'comments.json'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const byId = new Map(legacy.map(row => [row.id, row]));
  const directory = join(root, 'comments');
  let files;
  try {
    files = readdirSync(directory);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return legacy;
  }
  for (const file of files) {
    if (!/^[a-f0-9]{64}\.json$/.test(file)) continue;
    const row = JSON.parse(readFileSync(join(directory, file), 'utf8'));
    byId.set(row.id, row);
  }
  return [...byId.values()].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

// Adds have unique IDs. Resolution is monotonic and updates only that ID,
// including when the original record is still in the legacy array.
function writeComment(root, row) {
  const directory = join(root, 'comments');
  mkdirSync(directory, { recursive: true });
  const key = createHash('sha256').update(row.id).digest('hex');
  const temp = join(directory, randomUUID() + '.tmp');
  try {
    writeFileSync(temp, JSON.stringify(row), { flag: 'wx' });
    renameSync(temp, join(directory, key + '.json'));
  } finally {
    rmSync(temp, { force: true });
  }
}

module.exports = { readComments, writeComment };
