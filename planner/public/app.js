
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

const label = value => ({ owner: 'Owner review', 'in-progress': 'In progress' })[value] ??
  (value.charAt(0).toUpperCase() + value.slice(1));

function phaseCard(phase) {
  const article = element('article');
  const cardHeader = element('div', undefined, 'row');
  cardHeader.append(element('h3', phase.title), element('span', label(phase.status), 'badge'));
  article.append(cardHeader, element('p', phase.goal, 'secondary'));
  if (phase.dependsOn.length) article.append(element('p', 'Requires phase ' + phase.dependsOn.join(', ')));
  if (phase.batch.length) article.append(element('p', 'Suggested batch · ' + phase.batch.join(' → '), 'batch'));
  const checked = phase.criteria.filter(item => item.done).length;
  const exit = element('details');
  exit.append(element('summary', 'Exit criteria · ' + checked + '/' + phase.criteria.length));
  const criteria = element('ul');
  for (const item of phase.criteria) criteria.append(element('li', (item.done ? '✓ ' : '○ ') + item.text));
  exit.append(criteria);
  article.append(exit);
  for (const task of phase.tasks) {
    const item = element('details');
    const summary = element('summary');
    summary.append(element('span', task.id + ' ' + task.title), element('span', label(task.status), 'badge ' + task.status));
    item.append(summary, element('p', 'Delivers · ' + task.delivers), element('p', 'Check · ' + task.check));
    if (task.dependsOn.length) item.append(element('p', 'Depends on · ' + task.dependsOn.join(', ')));
    article.append(item);
  }
  return article;
}

function runCard(run) {
  const card = element('article');
  const last = run.events.at(-1);
  const minutes = Math.max(0, Math.round(((run.endedAt ? Date.parse(run.endedAt) : Date.now()) - Date.parse(run.startedAt)) / 60000));
  const header = element('div', undefined, 'row');
  header.append(element('h3', 'Tasks ' + run.tasks.join(', ')),
    element('span', label(run.outcome || (last.type === 'blocked' ? 'blocked' : 'working')), 'badge'));
  card.append(header, element('p', [run.model, run.effort, minutes + ' min'].join(' · '), 'secondary'),
    element('p', 'Updated ' + new Date(last.at).toLocaleString(), 'secondary'));
  const details = element('details');
  details.append(element('summary', 'Run events · ' + run.events.length), element('p', run.id, 'secondary'));
  for (const event of run.events) {
    const time = new Date(event.at).toLocaleString();
    details.append(element('p', [time, label(event.type), event.note].filter(Boolean).join(' · ')));
  }
  card.append(details);
  return card;
}

const errorBox = document.querySelector('#error');
const refreshButton = document.querySelector('#refresh');
async function refresh() {
  refreshButton.disabled = true;
  try {
    const response = await fetch('/api/state');
    const state = await response.json();
    if (!response.ok) throw new Error(state.error);
    document.querySelector('#phases').replaceChildren(...state.phases.map(phaseCard));
    document.querySelector('#history').replaceChildren(...(state.runs.length
      ? state.runs.map(runCard) : [element('p', 'No runs reported yet.', 'secondary')]));
    document.querySelector('#timings').replaceChildren(...state.timings.map(group =>
      element('p', group.model + ' · ' + group.effort + ' · ' + group.count +
        ' completed · median ' + group.median.toFixed(1) + ' min', 'secondary')));
    document.querySelector('#decision-log').textContent = state.decisions;
    errorBox.hidden = true;
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  } finally {
    refreshButton.disabled = false;
  }
}

refreshButton.addEventListener('click', refresh);
await refresh();
