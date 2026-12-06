#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PROJECT_PATH = path.join(ROOT, 'data', 'project.json');
const TASKS_PATH = path.join(ROOT, 'data', 'tasks.json');
const INDEX_PATH = path.join(ROOT, 'index.html');

const HEX_40_RE = /^[0-9a-fA-F]{40}$/;

function readJson(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function escapeForHtmlScript(jsonText) {
  return jsonText.replace(/<\//g, '<\\/');
}

function syncOfflineSnapshot(project, tasksDoc, indexPath = INDEX_PATH) {
  let html = fs.readFileSync(indexPath, 'utf8');
  const projPayload = escapeForHtmlScript(JSON.stringify(project, null, 2));
  const tasksPayload = escapeForHtmlScript(JSON.stringify(tasksDoc, null, 2));

  const projRe = /(<script id="offline-project-data" type="application\/json">)[\s\S]*?(<\/script>)/;
  const tasksRe = /(<script id="offline-tasks-data" type="application\/json">)[\s\S]*?(<\/script>)/;

  if (!projRe.test(html) || !tasksRe.test(html)) {
    throw new Error('Could not find offline snapshot <script> tags in index.html');
  }

  html = html.replace(
    projRe,
    () => `<script id="offline-project-data" type="application/json">\n${projPayload}\n  </script>`
  );
  html = html.replace(
    tasksRe,
    () => `<script id="offline-tasks-data" type="application/json">\n${tasksPayload}\n  </script>`
  );
  fs.writeFileSync(indexPath, html, 'utf8');
}

function checkOfflineSync(project, tasksDoc, indexPath = INDEX_PATH) {
  const html = fs.readFileSync(indexPath, 'utf8');
  const projMatch = html.match(/<script id="offline-project-data" type="application\/json">([\s\S]*?)<\/script>/);
  const tasksMatch = html.match(/<script id="offline-tasks-data" type="application\/json">([\s\S]*?)<\/script>/);
  if (!projMatch || !tasksMatch) return false;

  try {
    const embProj = JSON.parse(projMatch[1]);
    const embTasks = JSON.parse(tasksMatch[1]);
    return (
      JSON.stringify(embProj) === JSON.stringify(project) &&
      JSON.stringify(embTasks) === JSON.stringify(tasksDoc)
    );
  } catch (_) {
    return false;
  }
}

function validateData(project, tasksDoc, options = {}) {
  const indexPath = options.indexPath || INDEX_PATH;
  const errors = [];
  const pending = [];
  const rows = [];

  const baseCommit = project?.target_repo?.base_commit;
  const baseCommitValid = typeof baseCommit === 'string' && HEX_40_RE.test(baseCommit);
  if (!baseCommitValid) {
    pending.push(`target_repo.base_commit is not a 40-char hex hash (got: ${JSON.stringify(baseCommit)})`);
  }

  const tasks = tasksDoc?.tasks;
  if (!Array.isArray(tasks)) {
    errors.push('data/tasks.json must contain a "tasks" array');
  } else {
    if (tasks.length !== 5) {
      errors.push(`Expected 5 tasks in data/tasks.json, found ${tasks.length}`);
    }

    for (const task of tasks) {
      const id = task.id || '(missing id)';
      if (!task.title || !task.instruction_md || !task.task_toml || !task.file_tree) {
        errors.push(`Task ${id} is missing required detail fields (title, instruction_md, task_toml, or file_tree)`);
      }

      const nop = task.nop_reward;
      const oracle = task.oracle_reward;
      const status = String(task.status || 'pending').toLowerCase();

      const nopOk = typeof nop === 'number' && nop === 0;
      const oracleOk = typeof oracle === 'number' && oracle === 1;
      const nopPending = nop === null || nop === undefined || nop === '' || String(nop).toLowerCase() === 'pending';
      const oraclePending = oracle === null || oracle === undefined || oracle === '' || String(oracle).toLowerCase() === 'pending';

      if (status === 'validated' && (!nopOk || !oracleOk)) {
        errors.push(
          `Task ${id} is marked "validated" but fails reward gate (nop_reward=${JSON.stringify(nop)}, oracle_reward=${JSON.stringify(oracle)}; expected 0.0 and 1.0)`
        );
      }

      if (nopPending || oraclePending) {
        pending.push(`Task ${id} has pending reward measurements (nop=${nop ?? 'pending'}, oracle=${oracle ?? 'pending'})`);
      } else {
        if (!nopOk) errors.push(`Task ${id} failed nop check: expected 0.0, got ${nop}`);
        if (!oracleOk) errors.push(`Task ${id} failed oracle check: expected 1.0, got ${oracle}`);
        if (nopOk && oracleOk && status !== 'validated') {
          errors.push(`Task ${id} passed rewards (0.0 / 1.0) but status is "${status}" instead of "validated"`);
        }
      }

      if (baseCommitValid && typeof task.task_toml === 'string' && !task.task_toml.includes(baseCommit)) {
        errors.push(`Task ${id} task_toml does not contain pinned base_commit ${baseCommit}`);
      }

      const gate =
        status === 'validated' && nopOk && oracleOk
          ? 'VALIDATED'
          : nopPending || oraclePending
          ? 'PENDING'
          : 'FAIL';

      rows.push({
        id,
        status,
        nop: nop ?? 'pending',
        oracle: oracle ?? 'pending',
        gate
      });
    }
  }

  const offlineInSync = checkOfflineSync(project, tasksDoc, indexPath);
  if (!offlineInSync) {
    errors.push('Offline snapshot in index.html is out of sync with data/*.json (run: node scripts/check_data.js --sync-offline)');
  }

  return {
    ok: errors.length === 0 && pending.length === 0,
    baseCommit: baseCommit || '',
    baseCommitValid,
    offlineInSync,
    errors,
    pending,
    rows
  };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const doSync = args.has('--sync-offline');

  const project = readJson(PROJECT_PATH);
  const tasksDoc = readJson(TASKS_PATH);

  if (doSync) {
    syncOfflineSnapshot(project, tasksDoc);
    console.log('[sync] Updated offline JSON snapshot inside index.html');
  }

  const result = validateData(project, tasksDoc);

  console.log('\nTask Validation Summary:');
  console.log('------------------------------------------------------------------------');
  for (const row of result.rows) {
    console.log(
      `  ${String(row.id).padEnd(8)} | status=${String(row.status).padEnd(9)} | nop=${String(row.nop).padEnd(7)} | oracle=${String(row.oracle).padEnd(7)} | gate=${row.gate}`
    );
  }
  console.log('------------------------------------------------------------------------');

  console.log(`\nBase commit check : ${result.baseCommitValid ? 'PASS' : 'PENDING/INVALID'} (${result.baseCommit})`);
  console.log(`Offline sync check: ${result.offlineInSync ? 'PASS' : 'OUT OF SYNC'}`);
  console.log(`Structural errors : ${result.errors.length}`);
  console.log(`Pending items     : ${result.pending.length}`);

  if (result.errors.length > 0) {
    console.error('\nErrors:');
    result.errors.forEach((e) => console.error(`  - ${e}`));
  }

  if (result.pending.length > 0) {
    console.warn('\nPending submission gates:');
    result.pending.forEach((p) => console.warn(`  - ${p}`));
  }

  if (!result.ok) {
    process.exitCode = 1;
    return;
  }

  console.log('\nALL VALIDATION GATES PASSED.');
}

if (require.main === module) {
  main();
}

module.exports = {
  ROOT,
  PROJECT_PATH,
  TASKS_PATH,
  INDEX_PATH,
  HEX_40_RE,
  readJson,
  syncOfflineSnapshot,
  checkOfflineSync,
  validateData
};
