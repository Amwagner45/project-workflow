
import { copyFile, mkdir, readFile, appendFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createServer } from 'node:http';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadPlan, plannerState } from './plan.mjs';

const tool = fileURLToPath(new URL('../', import.meta.url));
const skills = ['project-roadmap', 'phase-review', 'project-run-observability'];
const site = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
]);

async function init(root) {
  const files = ['WORKFLOW.md', 'docs/roadmap/decisions.md', 'docs/roadmap/phases/01-pilot.md']
    .map(file => ['template/' + file, file]);
  for (const skill of skills) {
    files.push(['skills/' + skill + '/SKILL.md', '.agents/skills/' + skill + '/SKILL.md']);
  }
  for (const [source, relative] of files) {
    const target = join(root, relative);
    await mkdir(dirname(target), { recursive: true });
    try {
      await copyFile(join(tool, source), target, constants.COPYFILE_EXCL);
      console.log('Created ' + relative);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      console.log('Kept existing ' + relative);
    }
  }
  const ignore = join(root, '.gitignore');
  const existing = await readFile(ignore, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  if (!existing.split(/\r?\n/).some(line => ['.workflow/', '/.workflow/'].includes(line))) {
    const separator = existing && !existing.endsWith('\n') ? '\n' : '';
    await appendFile(ignore, separator + '/.workflow/\n');
  }
}

async function serve(root, db, port, budget) {
  await loadPlan(root);
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.host !== '127.0.0.1:' + server.address().port) {
      res.writeHead(403).end('Use the loopback URL printed by the planner.');
      return;
    }
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' }).end();
      return;
    }
    const { readRuns } = await import('./runs.mjs');
    try {
      if (req.url === '/api/state') {
        const state = plannerState(await loadPlan(root), readRuns(db), budget);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
          .end(JSON.stringify(state));
      } else if (site.has(req.url)) {
        const [file, type] = site.get(req.url);
        const body = await readFile(join(tool, 'planner', 'public', file));
        res.writeHead(200, { 'Content-Type': type }).end(body);
      } else {
        res.writeHead(404).end();
      }
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
        .end(JSON.stringify({ error: error.message }));
    }
  });
  await new Promise((ready, failed) => {
    server.once('error', failed);
    server.listen(port, '127.0.0.1', ready);
  });
  console.log('Planner running at http://127.0.0.1:' + server.address().port);
}

function integer(raw, name, min, max) {
  if (!/^\d+$/.test(raw) || Number(raw) < min || Number(raw) > max) {
    throw new Error('--' + name + ' must be an integer from ' + min + ' to ' + max);
  }
  return Number(raw);
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      project: { type: 'string', default: '.' },
      port: { type: 'string', default: '4310' },
      budget: { type: 'string', default: '6' },
      tasks: { type: 'string', default: '' },
      model: { type: 'string', default: 'unspecified' },
      effort: { type: 'string', default: 'unspecified' },
      note: { type: 'string', default: '' },
      run: { type: 'string' },
    },
  });
  const [command, event] = positionals;
  const root = resolve(values.project);
  const budget = integer(values.budget, 'budget', 1, 100);
  if (command === 'init') return init(root);
  if (!['check', 'serve', 'status', 'run'].includes(command)) {
    throw new Error('Usage: node planner/cli.mjs <init|check|serve|status|run> [--project PATH]');
  }
  const plan = await loadPlan(root);
  if (command === 'check') {
    console.log('Validated ' + plan.phases.length + ' roadmap phase(s).');
    return;
  }
  const { openRuns, readRuns, report } = await import('./runs.mjs');
  const db = openRuns(root);
  if (command === 'serve') return serve(root, db, integer(values.port, 'port', 0, 65535), budget);
  try {
    if (command === 'status') {
      console.log(JSON.stringify(plannerState(plan, readRuns(db), budget), null, 2));
      return;
    }
    if (!['start', 'progress', 'blocked', 'done', 'failed'].includes(event)) {
      throw new Error('Expected run start, progress, blocked, done or failed');
    }
    if (event !== 'start' && !values.note.trim()) throw new Error('Add a concise --note');
    if (values.note.length > 2000 || values.model.length > 100 || values.effort.length > 100) {
      throw new Error('Keep notes under 2,001 characters and model and effort under 101');
    }
    console.log(report(db, plan, event, {
      id: values.run, tasks: values.tasks.split(',').map(id => id.trim()).filter(Boolean),
      model: values.model, effort: values.effort, note: values.note.trim(), budget,
    }));
  } finally {
    db.close();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
