
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { plannerState } from './plan.mjs';

export function openRuns(root) {
  const folder = process.env.WORKFLOW_STATE_DIR
    ? resolve(process.env.WORKFLOW_STATE_DIR)
    : join(root, '.workflow');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(folder, 'runs.sqlite'));
  db.exec('PRAGMA busy_timeout = 5000; CREATE TABLE IF NOT EXISTS events (run TEXT, payload TEXT)');
  return db;
}

export function readRuns(db) {
  const rows = db.prepare('SELECT run, payload FROM events ORDER BY rowid').all();
  const runs = new Map();
  for (const row of rows) {
    const event = JSON.parse(row.payload);
    if (event.type === 'start') {
      const { tasks, model, effort } = event;
      runs.set(row.run, { id: row.run, tasks, model, effort, startedAt: event.at, events: [] });
    }
    const run = runs.get(row.run);
    run.events.push(event);
    if (['done', 'failed'].includes(event.type)) {
      run.endedAt = event.at;
      run.outcome = event.type;
    }
  }
  return [...runs.values()].reverse();
}

export function report(db, plan, type, { id, tasks, model, effort, note, budget = 6 }) {
  const at = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    const runs = readRuns(db);
    let event = { type, at, note };
    if (type === 'start') {
      const { phases } = plannerState(plan, runs, budget);
      const matchingPhase = phases.find(phase => tasks.every(id => phase.tasks.some(task => task.id === id)));
      const isBatch = matchingPhase && tasks.every((id, i) => matchingPhase.batch[i] === id);
      const isReady = tasks.length === 1 && matchingPhase?.tasks.some(task =>
        task.id === tasks[0] && task.status === 'ready');
      if (!tasks.length || (!isBatch && !isReady)) {
        throw new Error('Start one ready task or an ordered prefix of a suggested batch');
      }
      id = randomUUID();
      event = { ...event, tasks, model, effort };
    } else {
      const run = runs.find(run => run.id === id);
      if (!run) throw new Error('Run ID was not found');
      if (run.endedAt) throw new Error('Run is already closed');
    }
    db.prepare('INSERT INTO events (run, payload) VALUES (?, ?)').run(id, JSON.stringify(event));
    db.exec('COMMIT');
    return id;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
