
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execFile } from 'node:child_process';
import { once } from 'node:events';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const cli = fileURLToPath(new URL('../planner/cli.mjs', import.meta.url));
let root;
const args = (...extra) => ['--disable-warning=ExperimentalWarning', cli, ...extra, '--project', root];
const call = (...extra) => execute(process.execPath, args(...extra), {
  env: { ...process.env, WORKFLOW_STATE_DIR: '' },
});

before(async () => { root = await mkdtemp(join(tmpdir(), 'project-workflow-')); });
after(async () => { await rm(root, { recursive: true, force: true }); });

test('initialize twice, reserve a batch, report progress and show results in the planner', async () => {
  await call('init');
  const guide = join(root, 'WORKFLOW.md');
  await writeFile(guide, 'keep this guide');
  await call('init');
  assert.equal(await readFile(guide, 'utf8'), 'keep this guide');
  assert.equal(await readFile(join(root, '.gitignore'), 'utf8'), '/.workflow/\n');
  await call('check');

  const status = async () => JSON.parse((await call('status')).stdout);
  assert.deepEqual((await status()).phases[0].batch, ['1.1', '1.2']);
  await assert.rejects(call('run', 'start', '--tasks', '1.3'), /ready task/);
  const starts = await Promise.allSettled([
    call('run', 'start', '--tasks', '1.1,1.2', '--model', 'example'),
    call('run', 'start', '--tasks', '1.1,1.2', '--model', 'example'),
  ]);
  assert.equal(starts.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(starts.filter(result => result.status === 'rejected').length, 1);
  const id = starts.find(result => result.status === 'fulfilled').value.stdout.trim();
  await call('run', 'blocked', '--run', id, '--note', 'Waiting for sample input.');
  assert.equal((await status()).runs[0].events.at(-1).type, 'blocked');
  assert.equal((await status()).phases[0].tasks[0].status, 'working');
  await call('run', 'done', '--run', id, '--note', 'Smoke check passed.');
  await assert.rejects(call('run', 'progress', '--run', id, '--note', 'Late'), /already closed/);

  const server = spawn(process.execPath, args('serve', '--port', '0'), {
    env: { ...process.env, WORKFLOW_STATE_DIR: '' },
  });
  const closed = once(server, 'close');
  try {
    const [chunk] = await Promise.race([
      once(server.stdout, 'data'),
      closed.then(() => { throw new Error('Planner exited before listening'); }),
    ]);
    const url = String(chunk).trim().split(' ').at(-1);
    const html = await (await fetch(url)).text();
    assert.match(html, /Project planner/);
    const snapshot = await (await fetch(url + '/api/state')).json();
    assert.equal(snapshot.runs[0].events.at(-1).note, 'Smoke check passed.');
    assert.equal(snapshot.timings[0].model, 'example');
    assert.equal((await fetch(url + '/api/state', { method: 'POST' })).status, 405);
    await (await fetch(url + '/app.js')).body.cancel();
  } finally {
    server.kill();
    await closed;
  }
});

test('reject a completed owner gate without approval and a dependency cycle', async () => {
  const filename = join(root, 'docs', 'roadmap', 'phases', '01-pilot.md');
  const original = await readFile(filename, 'utf8');
  try {
    await writeFile(filename, original.replace('[ ] **1.3', '[x] **1.3'));
    await assert.rejects(call('check'), /record owner approval/);
    await writeFile(filename, original.replace('- Size: S', '- Blocked by: 1.2\n  - Size: S'));
    await assert.rejects(call('check'), /Task dependency cycle/);
  } finally {
    await writeFile(filename, original);
  }
});
