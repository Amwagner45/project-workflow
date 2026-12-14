import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const phaseStatuses = new Set(['planned', 'in-progress', 'review', 'done']);
const sizes = { S: 1, M: 2, L: 4, XL: 6 };
const list = value => (value || '').split(',').map(id => id.trim()).filter(Boolean);

function parsePhase(source, file) {
  const content = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const header = content.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!header) throw new Error(file + ': expected phase frontmatter');
  const fields = {};
  for (const line of header[1].split('\n')) {
    const match = line.match(/^([a-z_]+):\s*(.*)$/);
    if (!match || Object.hasOwn(fields, match[1])) throw new Error(file + ': invalid phase field');
    fields[match[1]] = match[2].trim();
  }
  const { phase: id, title, goal, status, depends_on } = fields;
  if (!/^[1-9]\d*$/.test(id || '') || !title || !goal || !phaseStatuses.has(status)) {
    throw new Error(file + ': expected phase number, title, goal and valid status');
  }
  const phase = { id, title, goal, status, dependsOn: list(depends_on), tasks: [], criteria: [] };
  let section, task, fence;
  for (const line of content.slice(header[0].length).split('\n')) {
    const marker = line.match(/^\s*([~]{3,}|\x60{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length &&
        line.trim() === marker[1]) fence = undefined;
      continue;
    }
    if (fence) continue;
    const heading = line.match(/^## (.+)$/);
    if (heading) {
      section = heading[1].trim();
      task = undefined;
      continue;
    }
    const checkbox = line.match(/^- \[([ xX-])\] (.+)$/);
    if (section === 'Exit criteria' && checkbox) {
      if (checkbox[1] === '-') throw new Error(file + ': remove retired exit criteria');
      phase.criteria.push({ text: checkbox[2], done: checkbox[1].toLowerCase() === 'x' });
    }
    if (section !== 'Tasks') continue;
    if (checkbox) {
      const match = checkbox[2].match(/^\*\*(\d+\.\d+) (.+?)\*\*\s*$/);
      if (!match || !match[1].startsWith(id + '.')) {
        throw new Error(file + ': invalid task ID or title in ' + checkbox[2]);
      }
      task = { id: match[1], title: match[2], mark: checkbox[1].toLowerCase(),
        phaseId: id, dependsOn: [], ownerGate: false, ownerApproved: false };
      phase.tasks.push(task);
      continue;
    }
    const detail = line.match(/^\s{2,}- (Delivers|Check|Blocked by|Size|Owner gate|Owner approval):\s*(.*)$/);
    if (!task || !detail) continue;
    const [, key, value] = detail;
    if (key === 'Delivers') task.delivers = value.trim();
    if (key === 'Check') task.check = value.trim();
    if (key === 'Blocked by') task.dependsOn = list(value);
    if (key === 'Size') task.size = value.trim();
    if (key === 'Owner gate') {
      if (value.trim() !== 'yes') throw new Error(task.id + ': Owner gate must be yes');
      task.ownerGate = true;
    }
    if (key === 'Owner approval') {
      if (!value.trim()) throw new Error(task.id + ': record the approver and evidence');
      task.ownerApproved = true;
    }
  }
  if (!phase.tasks.length || !phase.criteria.length) {
    throw new Error(file + ': add at least one task and one exit criterion');
  }
  for (const task of phase.tasks) {
    if (!task.delivers || !task.check || !Object.hasOwn(sizes, task.size)) {
      throw new Error(task.id + ': expected Delivers, Check and Size (S, M, L or XL)');
    }
    if (task.ownerGate && task.mark === 'x' && !task.ownerApproved) {
      throw new Error(task.id + ': record owner approval before completing the gate');
    }
  }
  if (phase.status === 'done' && (
    phase.tasks.some(task => task.mark === ' ') || phase.criteria.some(item => !item.done)
  )) throw new Error(file + ': finish tasks and exit criteria before closing the phase');
  return phase;
}

function indexGraph(items, label) {
  const byId = new Map();
  for (const item of items) {
    if (byId.has(item.id)) throw new Error('Duplicate ' + label + ' ID ' + item.id);
    byId.set(item.id, item);
  }
  const done = new Set();
  const visiting = new Set();
  function visit(item) {
    if (done.has(item.id)) return;
    if (visiting.has(item.id)) throw new Error(label + ' dependency cycle at ' + item.id);
    visiting.add(item.id);
    for (const id of item.dependsOn) {
      if (!byId.has(id)) throw new Error(label + ' ' + item.id + ' depends on unknown ' + id);
      visit(byId.get(id));
    }
    visiting.delete(item.id);
    done.add(item.id);
  }
  for (const item of items) visit(item);
  return { byId, order: [...done] };
}

export async function loadPlan(root) {
  const dir = join(root, 'docs', 'roadmap', 'phases');
  const files = (await readdir(dir)).filter(file => /^\d+-[\w-]+\.md$/.test(file))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!files.length) throw new Error('No phase files found in docs/roadmap/phases');
  const phases = await Promise.all(files.map(async file =>
    parsePhase(await readFile(join(dir, file), 'utf8'), file)));
  const phaseGraph = indexGraph(phases, 'Phase');
  const tasks = phases.flatMap(phase => phase.tasks);
  indexGraph(tasks, 'Task');
  const decisions = await readFile(join(root, 'docs', 'roadmap', 'decisions.md'), 'utf8');
  return { phases: phaseGraph.order.map(id => phaseGraph.byId.get(id)), decisions };
}

export function plannerState(plan, runs, budget = 6) {
  const donePhases = new Set(plan.phases.filter(phase => phase.status === 'done').map(phase => phase.id));
  const closed = new Set(plan.phases.flatMap(phase =>
    phase.tasks.filter(task => task.mark !== ' ').map(task => task.id)));
  const active = new Set(runs.filter(run => !run.endedAt).flatMap(run => run.tasks));
  const phases = plan.phases.map(phase => {
    const waitingForPhase = phase.dependsOn.some(id => !donePhases.has(id));
    const complete = new Set(closed);
    const batch = [];
    let remaining = budget;
    const tasks = phase.tasks.map(task => {
      let status = 'ready';
      if (task.mark === 'x') status = 'done';
      else if (task.mark === '-') status = 'retired';
      else if (active.has(task.id)) status = 'working';
      else if (waitingForPhase || task.dependsOn.some(id => !closed.has(id))) status = 'blocked';
      else if (task.ownerGate) status = 'owner';
      return { ...task, status };
    });
    for (const task of tasks) {
      if (closed.has(task.id)) continue;
      if (waitingForPhase || task.ownerGate || active.has(task.id) ||
        task.dependsOn.some(id => !complete.has(id))) break;
      const points = sizes[task.size];
      if (points > remaining && batch.length) break;
      batch.push(task.id);
      complete.add(task.id);
      remaining -= points;
    }
    return { ...phase, tasks, batch };
  });
  const groups = new Map();
  for (const run of runs) {
    if (run.outcome !== 'done') continue;
    const key = JSON.stringify([run.model, run.effort]);
    if (!groups.has(key)) groups.set(key, { model: run.model, effort: run.effort, minutes: [] });
    groups.get(key).minutes.push((Date.parse(run.endedAt) - Date.parse(run.startedAt)) / 60000);
  }
  const timings = [...groups.values()].map(({ model, effort, minutes }) => {
    minutes.sort((a, b) => a - b);
    const middle = Math.floor(minutes.length / 2);
    const median = minutes.length % 2 ? minutes[middle] : (minutes[middle - 1] + minutes[middle]) / 2;
    return { model, effort, count: minutes.length, median };
  });
  return { ...plan, phases, runs, timings };
}
