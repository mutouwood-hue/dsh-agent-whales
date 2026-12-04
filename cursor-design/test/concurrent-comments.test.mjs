import test from 'node:test';
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createStore } from '../core.mjs';

if (process.argv[2] === 'writer') {
  const store = createStore(process.argv[3]);
  const ids = [];
  for (let i = 0; i < 30; i++) {
    const row = store.addComment({ id: 'demo', text: 'comment ' + i });
    ids.push(row.id);
    store.resolveComments('demo', ['legacy', row.id]);
  }
  process.send(ids);
} else {
  test('independent writers preserve every receipt and resolution including legacy comments', async () => {
    const workspace = mkdtempSync(join(tmpdir(), 'whales-comments-'));
    try {
      const store = createStore(workspace);
      store.write({ id: 'demo', title: 'Demo', source: 'export default function Demo(){return <main>Hello</main>}' });
      writeFileSync(join(store.root, 'comments.json'), JSON.stringify([{ id: 'legacy', boardId: 'demo', resolved: false }]));
      const writes = Array.from({ length: 2 }, async () => {
        const child = fork(fileURLToPath(import.meta.url), ['writer', workspace], { execArgv: [] });
        const [reply, exit] = await Promise.all([once(child, 'message'), once(child, 'exit')]);
        assert.equal(exit[0], 0);
        return reply[0];
      });
      const ids = (await Promise.all(writes)).flat();
      const rows = store.comments();
      assert.equal(new Set(ids).size, 60);
      assert.deepEqual(new Set(rows.map(row => row.id)), new Set(['legacy', ...ids]));
      assert.ok(rows.every(row => row.resolved));
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
  });
}
