#!/usr/bin/env node
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');

const {
  ROOT,
  PROJECT_PATH,
  TASKS_PATH,
  INDEX_PATH,
  HEX_40_RE,
  readJson,
  syncOfflineSnapshot,
  validateData
} = require('./scripts/check_data');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 3000;
const AUTH_FILE = path.join(ROOT, 'data', '.auth.json');
const LOGS_DIR = path.join(ROOT, 'evidence', 'logs');
const TASKS_OUT_DIR = path.join(ROOT, 'tasks');
const REPOS_DIR = path.join(ROOT, 'repos');

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,40}$/;
const SAFE_LOG_NAME_RE = /^[a-zA-Z0-9_.-]{1,80}\.(log|md|txt)$/;
const SESSION_COOKIE = 't1_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const ALLOWED_CLONE_REPOS = {
  'pallets/click': {
    url: 'https://github.com/pallets/click.git',
    dir: 'click',
    language: 'Python',
    test_runner: 'pytest'
  },
  'colinhacks/zod': {
    url: 'https://github.com/colinhacks/zod.git',
    dir: 'zod',
    language: 'TypeScript',
    test_runner: 'vitest, pnpm'
  },
  'open-source-parsers/jsoncpp': {
    url: 'https://github.com/open-source-parsers/jsoncpp.git',
    dir: 'jsoncpp',
    language: 'C++',
    test_runner: 'CMake / ctest'
  }
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.log': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
};

const sessions = new Map();
const sseClients = new Set();
const activeRuns = new Map();

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeJsonAtomic(filePath, data) {
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, filePath);
}

function saveProjectAndSync(project) {
  const tasksDoc = readJson(TASKS_PATH);
  writeJsonAtomic(PROJECT_PATH, project);
  syncOfflineSnapshot(project, tasksDoc, INDEX_PATH);
}

function saveTasksAndSync(tasksDoc) {
  const project = readJson(PROJECT_PATH);
  recomputeProjectMetrics(project, tasksDoc);
  writeJsonAtomic(TASKS_PATH, tasksDoc);
  writeJsonAtomic(PROJECT_PATH, project);
  syncOfflineSnapshot(project, tasksDoc, INDEX_PATH);
  return { project, tasksDoc };
}

function recomputeProjectMetrics(project, tasksDoc) {
  const tasks = Array.isArray(tasksDoc?.tasks) ? tasksDoc.tasks : [];
  if (!project.metrics) project.metrics = {};

  const nonPlaceholderCount = tasks.filter(
    (t) => !String(t.title || '').startsWith('PLACEHOLDER')
  ).length;
  const validatedCount = tasks.filter(
    (t) =>
      String(t.status || '').toLowerCase() === 'validated' &&
      typeof t.nop_reward === 'number' &&
      t.nop_reward === 0 &&
      typeof t.oracle_reward === 'number' &&
      t.oracle_reward === 1
  ).length;

  const anyMeasured = tasks.some(
    (t) => typeof t.nop_reward === 'number' || typeof t.oracle_reward === 'number'
  );

  project.metrics.tasks_generated = nonPlaceholderCount > 0 ? tasks.length : 'pending';
  project.metrics.tasks_validated = anyMeasured ? `${validatedCount} / ${tasks.length}` : 'pending';

  const mut = project.mutation_testing || {};
  const total = Number(mut.mutants_total);
  const caught = Number(mut.mutants_caught);
  if (
    mut.mutants_total !== 'pending' &&
    mut.mutants_caught !== 'pending' &&
    Number.isInteger(total) &&
    Number.isInteger(caught) &&
    total > 0 &&
    caught >= 0 &&
    caught <= total
  ) {
    const rate = `${((caught / total) * 100).toFixed(1)}%`;
    mut.kill_rate = rate;
    mut.status = 'measured';
    project.metrics.mutation_kill_rate = rate;
  } else {
    mut.kill_rate = 'pending';
    mut.status = 'pending';
    project.metrics.mutation_kill_rate = 'pending';
  }
}

function broadcastEvent(type, payload) {
  const data = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

function execFileAsync(cmd, args, options = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: options.timeout || 8000, cwd: options.cwd || ROOT }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        code: err && typeof err.code === 'number' ? err.code : err ? 1 : 0,
        stdout: String(stdout || '').trim(),
        stderr: String(stderr || '').trim(),
        error: err ? err.message : null
      });
    });
  });
}

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-src https://www.youtube-nocookie.com; media-src 'self' https:; img-src 'self' data:;"
  );
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  setSecurityHeaders(res);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body exceeds 2 MB limit'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

// --- Authentication helpers (scrypt + timingSafeEqual + HttpOnly cookie) ---
function isAuthEnabled() {
  return fs.existsSync(AUTH_FILE);
}

function hashPasscode(passcode, saltHex) {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const derived = crypto.scryptSync(passcode, salt, 64);
  return { salt: salt.toString('hex'), hash: derived.toString('hex') };
}

function verifyPasscode(passcode) {
  if (!isAuthEnabled()) return true;
  const stored = readJson(AUTH_FILE);
  const { hash } = hashPasscode(passcode, stored.salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(stored.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function getSession(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token || !sessions.has(token)) return null;
  const sess = sessions.get(token);
  if (Date.now() > sess.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return { token, ...sess };
}

function requireCsrfAndAuth(req, res) {
  if (req.headers['x-requested-with'] !== 'Track1Workbench') {
    sendJson(res, 403, { error: 'Missing required CSRF protection header (X-Requested-With).' });
    return false;
  }
  const origin = req.headers.origin;
  if (origin && !origin.startsWith(`http://${HOST}:${PORT}`) && !origin.startsWith(`http://localhost:${PORT}`)) {
    sendJson(res, 403, { error: 'Cross-origin mutation blocked.' });
    return false;
  }
  if (isAuthEnabled() && !getSession(req)) {
    sendJson(res, 401, { error: 'Workspace is locked. Unlock with your passcode first.' });
    return false;
  }
  return true;
}

function listExportedTasks() {
  if (!fs.existsSync(TASKS_OUT_DIR)) return {};
  const result = {};
  for (const entry of fs.readdirSync(TASKS_OUT_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || !SAFE_ID_RE.test(entry.name)) continue;
    const dir = path.join(TASKS_OUT_DIR, entry.name);
    result[entry.name] = walkTree(dir, entry.name);
  }
  return result;
}

function walkTree(dir, label) {
  const lines = [`${label}/`];
  function visit(current, prefix) {
    const items = fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    items.forEach((item, idx) => {
      const isLast = idx === items.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const nextPrefix = prefix + (isLast ? '    ' : '│   ');
      if (item.isDirectory()) {
        lines.push(`${prefix}${connector}${item.name}/`);
        visit(path.join(current, item.name), nextPrefix);
      } else {
        lines.push(`${prefix}${connector}${item.name}`);
      }
    });
  }
  visit(dir, '');
  return lines;
}

function listLogFiles() {
  if (!fs.existsSync(LOGS_DIR)) return [];
  return fs
    .readdirSync(LOGS_DIR)
    .filter((f) => SAFE_LOG_NAME_RE.test(f))
    .sort();
}

function buildDockerfileTemplate(repoName) {
  const lower = String(repoName || '').toLowerCase();
  if (lower.includes('zod')) {
    return [
      'FROM node:20-slim',
      'RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*',
      'RUN corepack enable',
      'WORKDIR /workspace',
      '# Copy or clone pinned repository at base_commit during task packaging',
      'CMD ["bash"]'
    ].join('\n') + '\n';
  }
  if (lower.includes('jsoncpp')) {
    return [
      'FROM gcc:13',
      'RUN apt-get update && apt-get install -y --no-install-recommends cmake git python3 && rm -rf /var/lib/apt/lists/*',
      'WORKDIR /workspace',
      'CMD ["bash"]'
    ].join('\n') + '\n';
  }
  return [
    'FROM python:3.11-slim',
    'RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*',
    'RUN pip install --no-cache-dir pytest',
    'WORKDIR /workspace',
    'CMD ["bash"]'
  ].join('\n') + '\n';
}

function exportTaskPackage(task, project, overwrite = false) {
  if (!SAFE_ID_RE.test(task.id)) {
    throw Object.assign(new Error('Invalid task ID for export'), { statusCode: 400 });
  }
  const taskDir = path.join(TASKS_OUT_DIR, task.id);
  const envDir = path.join(taskDir, 'environment');
  const solDir = path.join(taskDir, 'solution');
  const testDir = path.join(taskDir, 'tests');

  ensureDir(envDir);
  ensureDir(solDir);
  ensureDir(testDir);

  fs.writeFileSync(path.join(taskDir, 'instruction.md'), String(task.instruction_md || ''), 'utf8');
  fs.writeFileSync(path.join(taskDir, 'task.toml'), String(task.task_toml || ''), 'utf8');

  const writeIfAllowed = (filePath, content, mode) => {
    if (overwrite || !fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, content, 'utf8');
      if (mode) fs.chmodSync(filePath, mode);
    }
  };

  writeIfAllowed(path.join(envDir, 'Dockerfile'), buildDockerfileTemplate(project?.target_repo?.name));
  writeIfAllowed(
    path.join(solDir, 'solve.sh'),
    '#!/usr/bin/env bash\nset -euo pipefail\n# Reference oracle patch application script\necho "Apply reference patch here"\nexit 1\n',
    0o755
  );
  writeIfAllowed(
    path.join(testDir, 'fail_to_pass.json'),
    JSON.stringify({ task_id: task.id, tests: [] }, null, 2) + '\n'
  );
  writeIfAllowed(
    path.join(testDir, 'pass_to_pass.json'),
    JSON.stringify({ task_id: task.id, tests: [] }, null, 2) + '\n'
  );
  writeIfAllowed(
    path.join(testDir, 'test.sh'),
    '#!/usr/bin/env bash\nset -euo pipefail\n# Harbor 0.25.x verifier entrypoint\necho "Run fail_to_pass and pass_to_pass checks here"\nexit 1\n',
    0o755
  );

  return walkTree(taskDir, task.id);
}

function parseHarborReward(outputText) {
  const m = outputText.match(/reward\s*[:=]\s*(0(?:\.0+)?|1(?:\.0+)?|0\.\d+|null)/i);
  if (!m) return undefined;
  if (m[1].toLowerCase() === 'null') return null;
  const num = Number(m[1]);
  return Number.isNaN(num) ? undefined : num;
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;

  // SSE stream
  if (req.method === 'GET' && pathname === '/api/events') {
    setSecurityHeaders(res);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    });
    res.write('event: connected\ndata: {"ok":true}\n\n');
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  // Auth status
  if (req.method === 'GET' && pathname === '/api/auth/status') {
    const authEnabled = isAuthEnabled();
    const sess = getSession(req);
    return sendJson(res, 200, {
      authEnabled,
      authenticated: authEnabled ? Boolean(sess) : true
    });
  }

  // Auth setup / change / disable
  if (req.method === 'POST' && pathname === '/api/auth/setup') {
    if (req.headers['x-requested-with'] !== 'Track1Workbench') {
      return sendJson(res, 403, { error: 'Missing CSRF header.' });
    }
    const body = await readJsonBody(req);
    const currentPasscode = String(body.currentPasscode || '');
    const newPasscode = String(body.newPasscode || '');
    const disable = Boolean(body.disable);

    if (isAuthEnabled() && !verifyPasscode(currentPasscode)) {
      return sendJson(res, 401, { error: 'Current passcode is incorrect.' });
    }

    if (disable) {
      if (fs.existsSync(AUTH_FILE)) fs.unlinkSync(AUTH_FILE);
      sessions.clear();
      return sendJson(res, 200, { ok: true, authEnabled: false, authenticated: true });
    }

    if (newPasscode.length < 6) {
      return sendJson(res, 400, { error: 'Passcode must be at least 6 characters.' });
    }

    const hashed = hashPasscode(newPasscode);
    writeJsonAtomic(AUTH_FILE, hashed);
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS });
    return sendJson(
      res,
      200,
      { ok: true, authEnabled: true, authenticated: true },
      { 'Set-Cookie': `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/` }
    );
  }

  // Auth login
  if (req.method === 'POST' && pathname === '/api/auth/login') {
    if (req.headers['x-requested-with'] !== 'Track1Workbench') {
      return sendJson(res, 403, { error: 'Missing CSRF header.' });
    }
    const body = await readJsonBody(req);
    const passcode = String(body.passcode || '');
    if (!verifyPasscode(passcode)) {
      return sendJson(res, 401, { error: 'Invalid passcode.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS });
    return sendJson(
      res,
      200,
      { ok: true, authEnabled: isAuthEnabled(), authenticated: true },
      { 'Set-Cookie': `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/` }
    );
  }

  // Auth logout
  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const sess = getSession(req);
    if (sess) sessions.delete(sess.token);
    return sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` }
    );
  }

  // Read main dataset
  if (req.method === 'GET' && pathname === '/api/data') {
    const project = readJson(PROJECT_PATH);
    const tasksDoc = readJson(TASKS_PATH);
    const validation = validateData(project, tasksDoc, { indexPath: INDEX_PATH });
    return sendJson(res, 200, {
      mode: 'server',
      project,
      tasksDoc,
      validation,
      exportedTasks: listExportedTasks(),
      logFiles: listLogFiles()
    });
  }

  // Environment probe
  if (req.method === 'GET' && pathname === '/api/env') {
    const [nodeV, pyV, gitV, dockerV, dockerInfo, harborV] = await Promise.all([
      execFileAsync('node', ['-v']),
      execFileAsync('python3', ['--version']),
      execFileAsync('git', ['--version']),
      execFileAsync('docker', ['--version']),
      execFileAsync('docker', ['info']),
      execFileAsync('harbor', ['--version'])
    ]);
    return sendJson(res, 200, {
      node: { installed: nodeV.ok, version: nodeV.stdout || nodeV.stderr },
      python3: { installed: pyV.ok, version: pyV.stdout || pyV.stderr },
      git: { installed: gitV.ok, version: gitV.stdout || gitV.stderr },
      docker: {
        installed: dockerV.ok,
        version: dockerV.stdout || dockerV.stderr,
        daemonRunning: dockerInfo.ok
      },
      harbor: { installed: harborV.ok, version: harborV.stdout || harborV.stderr }
    });
  }

  // Read log file safely
  if (req.method === 'GET' && pathname.startsWith('/api/logs/')) {
    const filename = decodeURIComponent(pathname.slice('/api/logs/'.length));
    if (!SAFE_LOG_NAME_RE.test(filename)) {
      return sendJson(res, 400, { error: 'Invalid log filename.' });
    }
    const target = path.resolve(LOGS_DIR, filename);
    if (!target.startsWith(LOGS_DIR + path.sep) || !fs.existsSync(target)) {
      return sendJson(res, 404, { error: 'Log file not found.' });
    }
    const content = fs.readFileSync(target, 'utf8');
    return sendJson(res, 200, { filename, path: `evidence/logs/${filename}`, content });
  }

  // All routes below are mutating / command-running -> enforce CSRF + Auth
  if (!requireCsrfAndAuth(req, res)) return;

  // Save project settings
  if (req.method === 'PUT' && pathname === '/api/project') {
    const body = await readJsonBody(req);
    const project = readJson(PROJECT_PATH);

    if (body.team) {
      project.team = { ...project.team, ...body.team };
    }
    if (body.target_repo) {
      const nextCommit = String(body.target_repo.base_commit ?? project.target_repo.base_commit).trim();
      if (body.strictCommit && !HEX_40_RE.test(nextCommit)) {
        return sendJson(res, 400, { error: 'base_commit must be exactly 40 hexadecimal characters.' });
      }
      project.target_repo = { ...project.target_repo, ...body.target_repo, base_commit: nextCommit };
    }
    if (body.pipeline_steps && Array.isArray(body.pipeline_steps)) {
      project.pipeline_steps = body.pipeline_steps;
    }
    if (body.technical_explanation) {
      project.technical_explanation = { ...project.technical_explanation, ...body.technical_explanation };
    }
    if (body.reproduce) {
      project.reproduce = { ...project.reproduce, ...body.reproduce };
    }
    if (typeof body.demo_video_url === 'string') {
      project.demo_video_url = body.demo_video_url.trim();
    }
    if (typeof body.is_placeholder === 'boolean') {
      project.is_placeholder = body.is_placeholder;
    }

    const tasksDoc = readJson(TASKS_PATH);
    recomputeProjectMetrics(project, tasksDoc);
    saveProjectAndSync(project);

    // Optionally propagate repo & base_commit into tasks' task_toml
    if (body.propagateToTasks && project.target_repo?.base_commit) {
      for (const t of tasksDoc.tasks || []) {
        if (typeof t.task_toml === 'string') {
          t.task_toml = t.task_toml
            .replace(/^repo\s*=\s*".*"$/m, `repo = ${JSON.stringify(project.target_repo.name || '')}`)
            .replace(/^base_commit\s*=\s*".*"$/m, `base_commit = ${JSON.stringify(project.target_repo.base_commit)}`)
            .replace(/^license\s*=\s*".*"$/m, `license = ${JSON.stringify(project.team?.license || '')}`);
        }
      }
      saveTasksAndSync(tasksDoc);
    }

    broadcastEvent('data-updated', { source: 'project' });
    return sendJson(res, 200, { ok: true, project });
  }

  // Create new task
  if (req.method === 'POST' && pathname === '/api/tasks') {
    const body = await readJsonBody(req);
    const id = String(body.id || '').trim();
    if (!SAFE_ID_RE.test(id)) {
      return sendJson(res, 400, { error: 'Task ID must be 1-40 chars of [a-zA-Z0-9_-].' });
    }
    const tasksDoc = readJson(TASKS_PATH);
    const project = readJson(PROJECT_PATH);
    if ((tasksDoc.tasks || []).some((t) => t.id === id)) {
      return sendJson(res, 409, { error: `Task "${id}" already exists.` });
    }

    const baseCommit = project?.target_repo?.base_commit || 'PLACEHOLDER_40_CHAR_HASH';
    const repoName = project?.target_repo?.name || 'PLACEHOLDER — [REPO NAME]';
    const license = project?.team?.license || 'PLACEHOLDER';

    const newTask = {
      id,
      title: String(body.title || `New Task (${id})`).trim(),
      behaviour_changed: String(body.behaviour_changed || '').trim(),
      variation_note: String(body.variation_note || '').trim(),
      fail_to_pass_count: body.fail_to_pass_count ?? 'pending',
      pass_to_pass_count: body.pass_to_pass_count ?? 'pending',
      nop_reward: null,
      oracle_reward: null,
      status: 'pending',
      nop_log: 'evidence/logs/README.md',
      oracle_log: 'evidence/logs/README.md',
      expected_nop_log: `evidence/logs/${id}-nop.log`,
      expected_oracle_log: `evidence/logs/${id}-oracle.log`,
      instruction_md: String(body.instruction_md || `# ${id} Instruction\n\n## Goal\nDescribe feature requirements.\n`),
      file_tree: Array.isArray(body.file_tree)
        ? body.file_tree
        : [
            `${id}/`,
            '├── instruction.md',
            '├── task.toml',
            '├── environment/',
            '│   └── Dockerfile',
            '├── solution/',
            '│   └── solve.sh',
            '└── tests/',
            '    ├── fail_to_pass.json',
            '    ├── pass_to_pass.json',
            '    └── test.sh'
          ],
      task_toml: String(
        body.task_toml ||
          `version = "0.25"\n\n[metadata]\ntask_id = ${JSON.stringify(id)}\ntitle = ${JSON.stringify(
            body.title || id
          )}\nrepo = ${JSON.stringify(repoName)}\nbase_commit = ${JSON.stringify(
            baseCommit
          )}\nlicense = ${JSON.stringify(license)}\ncategory = "feature-development"\n\n[verifier]\ntimeout_sec = 300\n\n[agent]\ntimeout_sec = 600\n`
      )
    };

    tasksDoc.tasks.push(newTask);
    if (typeof body.is_placeholder === 'boolean') tasksDoc.is_placeholder = body.is_placeholder;
    const saved = saveTasksAndSync(tasksDoc);
    broadcastEvent('data-updated', { source: 'tasks', taskId: id });
    return sendJson(res, 201, { ok: true, task: newTask, project: saved.project });
  }

  // Update task
  if (req.method === 'PUT' && pathname.startsWith('/api/tasks/')) {
    const id = decodeURIComponent(pathname.slice('/api/tasks/'.length));
    if (!SAFE_ID_RE.test(id)) return sendJson(res, 400, { error: 'Invalid task ID.' });

    const body = await readJsonBody(req);
    const tasksDoc = readJson(TASKS_PATH);
    const idx = (tasksDoc.tasks || []).findIndex((t) => t.id === id);
    if (idx === -1) return sendJson(res, 404, { error: `Task "${id}" not found.` });

    const current = tasksDoc.tasks[idx];
    const parseOptNum = (v) => {
      if (v === null || v === undefined || v === '' || String(v).toLowerCase() === 'pending') return null;
      const n = Number(v);
      return Number.isNaN(n) ? v : n;
    };

    const nextNop = body.nop_reward !== undefined ? parseOptNum(body.nop_reward) : current.nop_reward;
    const nextOracle = body.oracle_reward !== undefined ? parseOptNum(body.oracle_reward) : current.oracle_reward;
    const requestedStatus = String(body.status ?? current.status ?? 'pending').toLowerCase();

    if (requestedStatus === 'validated' && (nextNop !== 0 || nextOracle !== 1)) {
      return sendJson(res, 400, {
        error: 'Cannot mark task as "validated" unless nop_reward === 0.0 and oracle_reward === 1.0.'
      });
    }

    const updated = {
      ...current,
      title: body.title !== undefined ? String(body.title).trim() : current.title,
      behaviour_changed:
        body.behaviour_changed !== undefined ? String(body.behaviour_changed).trim() : current.behaviour_changed,
      variation_note: body.variation_note !== undefined ? String(body.variation_note).trim() : current.variation_note,
      fail_to_pass_count:
        body.fail_to_pass_count !== undefined
          ? parseOptNum(body.fail_to_pass_count) ?? 'pending'
          : current.fail_to_pass_count,
      pass_to_pass_count:
        body.pass_to_pass_count !== undefined
          ? parseOptNum(body.pass_to_pass_count) ?? 'pending'
          : current.pass_to_pass_count,
      nop_reward: nextNop,
      oracle_reward: nextOracle,
      status: requestedStatus,
      nop_log: body.nop_log !== undefined ? String(body.nop_log).trim() : current.nop_log,
      oracle_log: body.oracle_log !== undefined ? String(body.oracle_log).trim() : current.oracle_log,
      instruction_md: body.instruction_md !== undefined ? String(body.instruction_md) : current.instruction_md,
      task_toml: body.task_toml !== undefined ? String(body.task_toml) : current.task_toml,
      file_tree: body.file_tree !== undefined ? body.file_tree : current.file_tree
    };

    tasksDoc.tasks[idx] = updated;
    if (typeof body.is_placeholder === 'boolean') {
      tasksDoc.is_placeholder = body.is_placeholder;
    } else if (!String(updated.title || '').startsWith('PLACEHOLDER')) {
      tasksDoc.is_placeholder = tasksDoc.tasks.some((t) => String(t.title || '').startsWith('PLACEHOLDER'));
    }

    const saved = saveTasksAndSync(tasksDoc);
    broadcastEvent('data-updated', { source: 'tasks', taskId: id });
    return sendJson(res, 200, { ok: true, task: updated, project: saved.project });
  }

  // Export task package to tasks/<id>/
  if (req.method === 'POST' && pathname.endsWith('/export') && pathname.startsWith('/api/tasks/')) {
    const id = decodeURIComponent(pathname.slice('/api/tasks/'.length, -'/export'.length));
    if (!SAFE_ID_RE.test(id)) return sendJson(res, 400, { error: 'Invalid task ID.' });
    const body = await readJsonBody(req);
    const tasksDoc = readJson(TASKS_PATH);
    const project = readJson(PROJECT_PATH);
    const task = (tasksDoc.tasks || []).find((t) => t.id === id);
    if (!task) return sendJson(res, 404, { error: `Task "${id}" not found.` });

    const tree = exportTaskPackage(task, project, Boolean(body.overwrite));
    task.file_tree = tree;
    saveTasksAndSync(tasksDoc);
    broadcastEvent('data-updated', { source: 'export', taskId: id });
    return sendJson(res, 200, { ok: true, taskDir: `tasks/${id}`, file_tree: tree });
  }

  // Delete task
  if (req.method === 'DELETE' && pathname.startsWith('/api/tasks/')) {
    const id = decodeURIComponent(pathname.slice('/api/tasks/'.length));
    if (!SAFE_ID_RE.test(id)) return sendJson(res, 400, { error: 'Invalid task ID.' });
    const tasksDoc = readJson(TASKS_PATH);
    const before = tasksDoc.tasks.length;
    tasksDoc.tasks = tasksDoc.tasks.filter((t) => t.id !== id);
    if (tasksDoc.tasks.length === before) return sendJson(res, 404, { error: `Task "${id}" not found.` });
    const saved = saveTasksAndSync(tasksDoc);
    broadcastEvent('data-updated', { source: 'tasks', deleted: id });
    return sendJson(res, 200, { ok: true, project: saved.project });
  }

  // Inspect local Git repo
  if (req.method === 'POST' && pathname === '/api/repo/inspect') {
    const body = await readJsonBody(req);
    const repoPath = path.resolve(String(body.repoPath || '').trim());
    if (!repoPath || !fs.existsSync(repoPath) || !fs.statSync(repoPath).isDirectory()) {
      return sendJson(res, 400, { error: `Directory does not exist: ${repoPath}` });
    }

    const headRes = await execFileAsync('git', ['-C', repoPath, 'rev-parse', 'HEAD']);
    if (!headRes.ok || !HEX_40_RE.test(headRes.stdout)) {
      return sendJson(res, 400, { error: headRes.stderr || 'Directory is not a valid Git repository.' });
    }

    const [branchRes, statusRes, remoteRes, subjectRes] = await Promise.all([
      execFileAsync('git', ['-C', repoPath, 'rev-parse', '--abbrev-ref', 'HEAD']),
      execFileAsync('git', ['-C', repoPath, 'status', '--porcelain']),
      execFileAsync('git', ['-C', repoPath, 'remote', 'get-url', 'origin']),
      execFileAsync('git', ['-C', repoPath, 'log', '-1', '--format=%s'])
    ]);

    const info = {
      repoPath,
      base_commit: headRes.stdout,
      branch: branchRes.stdout || 'detached',
      is_clean: statusRes.ok && statusRes.stdout === '',
      remote_url: remoteRes.ok ? remoteRes.stdout : '',
      latest_subject: subjectRes.ok ? subjectRes.stdout : ''
    };

    if (body.apply) {
      const project = readJson(PROJECT_PATH);
      project.target_repo = {
        ...project.target_repo,
        base_commit: info.base_commit,
        url: info.remote_url || project.target_repo.url
      };
      if (body.repoName) project.target_repo.name = String(body.repoName);
      project.is_placeholder = false;
      saveProjectAndSync(project);
      broadcastEvent('data-updated', { source: 'repo-inspect' });
    }

    return sendJson(res, 200, { ok: true, ...info });
  }

  // Clone allowlisted Track 1 repo
  if (req.method === 'POST' && pathname === '/api/repo/clone') {
    const body = await readJsonBody(req);
    const repoKey = String(body.repo || '').trim();
    const spec = ALLOWED_CLONE_REPOS[repoKey];
    if (!spec) {
      return sendJson(res, 400, {
        error: `Repo must be one of the 3 Track 1 allowed repos: ${Object.keys(ALLOWED_CLONE_REPOS).join(', ')}`
      });
    }
    ensureDir(REPOS_DIR);
    const dest = path.join(REPOS_DIR, spec.dir);
    if (fs.existsSync(dest)) {
      return sendJson(res, 409, { error: `Clone directory already exists at repos/${spec.dir}. Use Inspect Local Repo instead.` });
    }

    const cloneRes = await execFileAsync('git', ['clone', '--depth', '1', spec.url, dest], { timeout: 120000 });
    if (!cloneRes.ok) {
      return sendJson(res, 500, { error: `git clone failed: ${cloneRes.stderr || cloneRes.error}` });
    }
    const headRes = await execFileAsync('git', ['-C', dest, 'rev-parse', 'HEAD']);
    const project = readJson(PROJECT_PATH);
    project.target_repo = {
      ...project.target_repo,
      name: repoKey,
      url: spec.url.replace(/\.git$/, ''),
      language: spec.language,
      test_runner: spec.test_runner,
      base_commit: headRes.stdout
    };
    project.is_placeholder = false;
    saveProjectAndSync(project);
    broadcastEvent('data-updated', { source: 'repo-clone' });
    return sendJson(res, 200, {
      ok: true,
      repoPath: dest,
      base_commit: headRes.stdout,
      project
    });
  }

  // Run check_data.js validation + disk checks
  if (req.method === 'POST' && pathname === '/api/validate') {
    const project = readJson(PROJECT_PATH);
    const tasksDoc = readJson(TASKS_PATH);
    const report = validateData(project, tasksDoc, { indexPath: INDEX_PATH });
    const exported = listExportedTasks();
    const logs = new Set(listLogFiles());

    report.diskChecks = (tasksDoc.tasks || []).map((t) => {
      const nopFile = path.basename(t.nop_log || '');
      const oracleFile = path.basename(t.oracle_log || '');
      return {
        id: t.id,
        exported: Boolean(exported[t.id]),
        nopLogPresent: t.nop_log !== 'evidence/logs/README.md' && logs.has(nopFile),
        oracleLogPresent: t.oracle_log !== 'evidence/logs/README.md' && logs.has(oracleFile)
      };
    });

    return sendJson(res, 200, report);
  }

  // Run real Harbor nop/oracle test
  if (req.method === 'POST' && pathname === '/api/harbor/run') {
    const body = await readJsonBody(req);
    const taskId = String(body.taskId || '').trim();
    const agent = body.agent === 'oracle' ? 'oracle' : body.agent === 'nop' ? 'nop' : null;

    if (!SAFE_ID_RE.test(taskId) || !agent) {
      return sendJson(res, 400, { error: 'Valid taskId and agent ("nop" or "oracle") are required.' });
    }

    const [harborCheck, dockerCheck] = await Promise.all([
      execFileAsync('harbor', ['--version']),
      execFileAsync('docker', ['info'])
    ]);

    if (!harborCheck.ok) {
      return sendJson(res, 503, {
        error: 'harbor CLI is not installed on this host (install with: pip install "harbor==0.25.*").'
      });
    }
    if (!dockerCheck.ok) {
      return sendJson(res, 503, {
        error: 'Docker daemon is not running or inaccessible on this host.'
      });
    }

    const taskDir = path.join(TASKS_OUT_DIR, taskId);
    if (!fs.existsSync(taskDir)) {
      return sendJson(res, 400, {
        error: `Task directory tasks/${taskId}/ does not exist yet. Click "Export Harbor Package" first.`
      });
    }

    const runKey = `${taskId}:${agent}`;
    if (activeRuns.has(runKey)) {
      return sendJson(res, 409, { error: `Harbor ${agent} run for ${taskId} is already in progress.` });
    }

    ensureDir(LOGS_DIR);
    const logFilename = `${taskId}-${agent}.log`;
    const logPath = path.join(LOGS_DIR, logFilename);

    const runId = crypto.randomUUID();
    activeRuns.set(runKey, runId);

    const child = spawn('harbor', ['run', '-p', taskDir, '-a', agent, '-k', '1'], { cwd: ROOT });
    let combined = `$ harbor run -p tasks/${taskId} -a ${agent} -k 1\n`;

    const onChunk = (chunk) => {
      const text = chunk.toString('utf8');
      combined += text;
      broadcastEvent('harbor-log', { runId, taskId, agent, chunk: text });
    };

    child.stdout.on('data', onChunk);
    child.stderr.on('data', onChunk);

    child.on('close', (code) => {
      activeRuns.delete(runKey);
      fs.writeFileSync(logPath, combined, 'utf8');

      const parsedReward = parseHarborReward(combined);
      const tasksDoc = readJson(TASKS_PATH);
      const task = (tasksDoc.tasks || []).find((t) => t.id === taskId);
      if (task) {
        if (agent === 'nop') {
          task.nop_log = `evidence/logs/${logFilename}`;
          if (parsedReward !== undefined) task.nop_reward = parsedReward;
        } else {
          task.oracle_log = `evidence/logs/${logFilename}`;
          if (parsedReward !== undefined) task.oracle_reward = parsedReward;
        }
        if (task.nop_reward === 0 && task.oracle_reward === 1) {
          task.status = 'validated';
        } else if (
          (typeof task.nop_reward === 'number' && task.nop_reward !== 0) ||
          (typeof task.oracle_reward === 'number' && task.oracle_reward !== 1)
        ) {
          task.status = 'fail';
        }
        saveTasksAndSync(tasksDoc);
      }

      broadcastEvent('harbor-done', {
        runId,
        taskId,
        agent,
        exitCode: code,
        logPath: `evidence/logs/${logFilename}`,
        parsedReward: parsedReward ?? null
      });
      broadcastEvent('data-updated', { source: 'harbor', taskId });
    });

    return sendJson(res, 202, { ok: true, runId, taskId, agent });
  }

  // Upload / attach a real Harbor log file
  if (req.method === 'POST' && pathname === '/api/logs/upload') {
    const body = await readJsonBody(req);
    const taskId = String(body.taskId || '').trim();
    const agent = body.agent === 'oracle' ? 'oracle' : body.agent === 'nop' ? 'nop' : null;
    const content = String(body.content || '');
    if (!SAFE_ID_RE.test(taskId) || !agent || !content.trim()) {
      return sendJson(res, 400, { error: 'taskId, agent ("nop"|"oracle"), and non-empty log content are required.' });
    }

    ensureDir(LOGS_DIR);
    const filename = `${taskId}-${agent}.log`;
    fs.writeFileSync(path.join(LOGS_DIR, filename), content, 'utf8');

    const parsedReward = parseHarborReward(content);
    const tasksDoc = readJson(TASKS_PATH);
    const task = (tasksDoc.tasks || []).find((t) => t.id === taskId);
    if (!task) return sendJson(res, 404, { error: `Task "${taskId}" not found.` });

    if (agent === 'nop') {
      task.nop_log = `evidence/logs/${filename}`;
      if (body.reward !== undefined && body.reward !== '') {
        task.nop_reward = body.reward === null ? null : Number(body.reward);
      } else if (parsedReward !== undefined) {
        task.nop_reward = parsedReward;
      }
    } else {
      task.oracle_log = `evidence/logs/${filename}`;
      if (body.reward !== undefined && body.reward !== '') {
        task.oracle_reward = body.reward === null ? null : Number(body.reward);
      } else if (parsedReward !== undefined) {
        task.oracle_reward = parsedReward;
      }
    }

    if (task.nop_reward === 0 && task.oracle_reward === 1) {
      task.status = 'validated';
    }
    saveTasksAndSync(tasksDoc);
    broadcastEvent('data-updated', { source: 'log-upload', taskId });
    return sendJson(res, 200, {
      ok: true,
      logPath: `evidence/logs/${filename}`,
      parsedReward: parsedReward ?? null,
      task
    });
  }

  // Update mutation testing
  if (req.method === 'PUT' && pathname === '/api/mutation') {
    const body = await readJsonBody(req);
    const project = readJson(PROJECT_PATH);
    const totalRaw = body.mutants_total;
    const caughtRaw = body.mutants_caught;

    const isBlank = (v) => v === null || v === undefined || v === '' || String(v).toLowerCase() === 'pending';
    const total = isBlank(totalRaw) ? 'pending' : Number(totalRaw);
    const caught = isBlank(caughtRaw) ? 'pending' : Number(caughtRaw);

    if (total !== 'pending' && (!Number.isInteger(total) || total < 0)) {
      return sendJson(res, 400, { error: 'mutants_total must be a non-negative integer or "pending".' });
    }
    if (caught !== 'pending' && (!Number.isInteger(caught) || caught < 0)) {
      return sendJson(res, 400, { error: 'mutants_caught must be a non-negative integer or "pending".' });
    }
    if (typeof total === 'number' && typeof caught === 'number' && caught > total) {
      return sendJson(res, 400, { error: 'mutants_caught cannot exceed mutants_total.' });
    }

    project.mutation_testing = {
      ...project.mutation_testing,
      mutants_total: total,
      mutants_caught: caught,
      notes: body.notes !== undefined ? String(body.notes) : project.mutation_testing?.notes || ''
    };
    const tasksDoc = readJson(TASKS_PATH);
    recomputeProjectMetrics(project, tasksDoc);
    saveProjectAndSync(project);
    broadcastEvent('data-updated', { source: 'mutation' });
    return sendJson(res, 200, { ok: true, mutation_testing: project.mutation_testing, metrics: project.metrics });
  }

  // Manual fixes CRUD
  if (req.method === 'POST' && pathname === '/api/manual-fixes') {
    const body = await readJsonBody(req);
    const project = readJson(PROJECT_PATH);
    if (!Array.isArray(project.manual_fixes)) project.manual_fixes = [];
    const nextNum = project.manual_fixes.length + 1;
    const id = `MANUAL-${String(nextNum).padStart(2, '0')}`;
    const entry = {
      id,
      task_id: String(body.task_id || 'task-01').trim(),
      label: 'MANUAL',
      failure_case: String(body.failure_case || '').trim(),
      fix_applied: String(body.fix_applied || '').trim(),
      status: String(body.status || 'resolved').toLowerCase() === 'pending' ? 'pending' : 'resolved'
    };
    if (!entry.failure_case || !entry.fix_applied) {
      return sendJson(res, 400, { error: 'Both failure_case and fix_applied are required.' });
    }
    project.manual_fixes.push(entry);
    saveProjectAndSync(project);
    broadcastEvent('data-updated', { source: 'manual-fixes' });
    return sendJson(res, 201, { ok: true, entry });
  }

  if (req.method === 'DELETE' && pathname.startsWith('/api/manual-fixes/')) {
    const id = decodeURIComponent(pathname.slice('/api/manual-fixes/'.length));
    const project = readJson(PROJECT_PATH);
    const before = (project.manual_fixes || []).length;
    project.manual_fixes = (project.manual_fixes || []).filter((m) => m.id !== id);
    if (project.manual_fixes.length === before) {
      return sendJson(res, 404, { error: `Manual fix "${id}" not found.` });
    }
    saveProjectAndSync(project);
    broadcastEvent('data-updated', { source: 'manual-fixes' });
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: 'API endpoint not found.' });
}

function serveStatic(req, res, urlObj) {
  let relPath = decodeURIComponent(urlObj.pathname);
  if (relPath === '/') relPath = '/index.html';

  // Block hidden files (e.g. .auth.json, .gitignore) and parent traversal
  const segments = relPath.split('/').filter(Boolean);
  if (segments.some((s) => s.startsWith('.') || s === '..')) {
    setSecurityHeaders(res);
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const fullPath = path.resolve(ROOT, '.' + relPath);
  if (!fullPath.startsWith(ROOT + path.sep) && fullPath !== ROOT) {
    setSecurityHeaders(res);
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    setSecurityHeaders(res);
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  const mime = MIME_TYPES[ext];
  if (!mime) {
    setSecurityHeaders(res);
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Unsupported file type');
    return;
  }

  setSecurityHeaders(res);
  res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });

  if (fullPath === INDEX_PATH) {
    const html = fs
      .readFileSync(INDEX_PATH, 'utf8')
      .replace('<meta name="app-mode" content="static">', '<meta name="app-mode" content="server">');
    res.end(html);
    return;
  }

  fs.createReadStream(fullPath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
    } else {
      serveStatic(req, res, urlObj);
    }
  } catch (err) {
    const status = err.statusCode || 500;
    sendJson(res, status, { error: err.message || 'Internal server error' });
  }
});

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`Track 1 Coding Task Factory server listening at http://${HOST}:${PORT}`);
  });
}

module.exports = { server };
