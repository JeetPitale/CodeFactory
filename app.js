'use strict';

/**
 * Configure the demo video here (optional single JS constant).
 * Leave empty ('') to use project.demo_video_url or show the placeholder panel.
 */
const DEMO_VIDEO_URL = 'assets/demo.mp4';

const ALLOWED_REPO_PRESETS = {
  'pallets/click': {
    url: 'https://github.com/pallets/click',
    language: 'Python',
    test_runner: 'pytest'
  },
  'colinhacks/zod': {
    url: 'https://github.com/colinhacks/zod',
    language: 'TypeScript',
    test_runner: 'vitest, pnpm'
  },
  'open-source-parsers/jsoncpp': {
    url: 'https://github.com/open-source-parsers/jsoncpp',
    language: 'C++',
    test_runner: 'CMake / ctest'
  }
};

const STORAGE_KEYS = {
  project: 't1_factory_project_draft_v1',
  tasks: 't1_factory_tasks_draft_v1'
};

const TOUR_STEPS = [
  {
    id: 'workbench',
    selector: '.workbench-bar',
    tag: 'Top Bar',
    title: 'Workbench Controls & Mode',
    desc: 'Shows whether the site is running in Live Server mode (persisting to data/*.json and running Git/Harbor) or Static/file:// mode (browser drafts + JSON import/export).',
    how: 'Use Configure Project & Repo, Env & Validator, Download/Import JSON, or Set Passcode here.'
  },
  {
    id: 'hero',
    selector: '#hero',
    tag: 'Section 1',
    title: 'Hero, Chosen Repo & Pinned Commit',
    desc: 'Displays the team name, Track 1 allowed repositories (pallets/click, colinhacks/zod, open-source-parsers/jsoncpp), and the exact 40-character base_commit hash.',
    how: 'Click Copy to copy the commit SHA, or Pin from Git to read HEAD directly from a local git clone.'
  },
  {
    id: 'metrics',
    selector: '#hero .metrics-grid',
    tag: 'KPIs',
    title: 'Headline Validation Metrics',
    desc: 'Tracks Tasks Generated, Tasks Passing Validation Matrix, and Mutation-Test Kill Rate. Unmeasured values stay "pending" and are auto-computed when real results are saved.',
    how: 'Update tasks or mutation counts to watch these headline metrics recalculate live.'
  },
  {
    id: 'pipeline',
    selector: '#pipeline',
    tag: 'Section 2',
    title: '10-Stage Task Factory Pipeline',
    desc: 'Visualizes the automated flow from Repo ingest and Commit pinning through Feature proposal, Variation check, Reference patch, Test generation, Docker build, nop/oracle validation, and Packaging.',
    how: 'Click Edit Steps / Models to declare the exact LLM or tool used at each stage.'
  },
  {
    id: 'tasks',
    selector: '#tasks',
    tag: 'Section 3',
    title: 'Task Variant Gallery (5 Variants)',
    desc: 'Cards loaded from data/tasks.json showing behaviour changed, distinct variant notes, fail_to_pass / pass_to_pass counts, and nop/oracle rewards.',
    how: 'Filter by status, search, or click any card to inspect instruction.md/task.toml, export tasks/<id>/, or run Harbor.'
  },
  {
    id: 'validation',
    selector: '#validation',
    tag: 'Section 4',
    title: 'Validation Matrix, Logs & Mutation Testing',
    desc: 'Summarizes Harbor 0.25.x reward rules (nop = 0.0, oracle = 1.0), per-task log links in evidence/logs/, broken-mutant kill rate, and MANUAL fix records.',
    how: 'Click Run Data Validator to check gates, Update Mutation Results, or + Log Manual Fix.'
  },
  {
    id: 'technical',
    selector: '#technical',
    tag: 'Section 5',
    title: 'Technical Explanation & Model Declarations',
    desc: 'Documents design decisions, assumptions, reused components, task-variation strategy, and all declared models and coding agents.',
    how: 'Click Edit Technical Notes to customize declarations stored in data/project.json.'
  },
  {
    id: 'reproduce',
    selector: '#reproduce',
    tag: 'Section 6',
    title: 'Reproduce Setup & CLI Commands',
    desc: 'Lists Python/Harbor 0.25.x and Docker prerequisites alongside copyable pipeline and harbor run validation commands.',
    how: 'Use Copy on any command block to run locally.'
  },
  {
    id: 'demo',
    selector: '#demo',
    tag: 'Section 7',
    title: 'Demo Video Recording',
    desc: 'Embeds a YouTube walkthrough or local MP4/WebM recording configured via DEMO_VIDEO_URL in app.js or the Configure Video URL form.',
    how: 'Click Configure Video URL to link your walkthrough video without editing code.'
  }
];

const HOVER_ELEMENT_HINTS = [
  { selector: '#open-project-modal-btn', title: 'Configure Project & Repo', desc: 'Opens the editor for team metadata, Track 1 repo presets, local Git inspection/cloning, pipeline steps, and technical JSON.' },
  { selector: '#open-studio-modal-btn', title: 'Env & Validator Studio', desc: 'Probes node, python3, git, docker, and harbor on your host, runs check_data.js gates, and uploads/views Harbor logs.' },
  { selector: '#export-json-btn', title: 'Download JSON Bundle', desc: 'Downloads your current project.json and tasks.json files for backup or static deployment.' },
  { selector: '#open-auth-modal-btn', title: 'Passcode Lock (scrypt)', desc: 'Secures mutating APIs and CLI runners with an scrypt-hashed passcode and HttpOnly session cookie.' },
  { selector: '#copy-commit-btn', title: 'Copy Base Commit', desc: 'Copies the 40-character pinned base_commit SHA to your clipboard.' },
  { selector: '#hero-pin-commit-btn', title: 'Pin from Git', desc: 'Reads git rev-parse HEAD from a local clone or clones an allowed Track 1 repository.' },
  { selector: '#add-task-btn', title: 'New Task Variant', desc: 'Creates a new Harbor 0.25.x task variant card and persists it to data/tasks.json.' },
  { selector: '.task-card', title: 'Task Variant Card', desc: 'Click or press Enter/Space to inspect instruction.md, file tree, task.toml, export tasks/<id>/, or run Harbor.' },
  { selector: '#run-validate-inline-btn', title: 'Run Data Validator', desc: 'Runs scripts/check_data.js checks: 40-hex base_commit, nop=0.0, oracle=1.0 gate, and disk artifact checks.' },
  { selector: '#toggle-mutation-form-btn', title: 'Mutation Testing Form', desc: 'Enter total broken mutants and caught mutants to auto-calculate the mutation kill rate.' },
  { selector: '#toggle-manual-form-btn', title: 'Log Manual Fix', desc: 'Records any manual intervention with a required MANUAL badge for judge transparency.' },
  { selector: '#toggle-demo-form-btn', title: 'Configure Video URL', desc: 'Set a YouTube link or MP4/WebM file path for the embedded demo player.' }
];

const state = {
  mode: 'static',
  project: null,
  tasksDoc: null,
  tasks: [],
  exportedTasks: {},
  logFiles: [],
  auth: { authEnabled: false, authenticated: true },
  activeTaskId: null,
  isNewTaskMode: false,
  statusFilter: 'all',
  searchQuery: '',
  lastFocusedElement: null,
  eventSource: null,
  tourIndex: -1,
  hoverInspectEnabled: false,
  highlightedEl: null
};

function getAppMode() {
  const meta = document.querySelector('meta[name="app-mode"]');
  return meta && meta.content === 'server' ? 'server' : 'static';
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function showToast(message, variant = 'info') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  const toast = el('div', `toast toast-${variant}`, message);
  stack.appendChild(toast);
  window.setTimeout(() => {
    toast.remove();
  }, 4200);
}

function isPendingValue(val) {
  return val === null || val === undefined || val === '' || String(val).toLowerCase() === 'pending';
}

function formatReward(val) {
  if (isPendingValue(val)) return 'pending';
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return num.toFixed(1);
}

function makeBadge(label, variant) {
  return el('span', `badge badge-${variant}`, label);
}

function getTaskDisplayStatus(task) {
  const raw = String(task.status || 'pending').toLowerCase();
  const nopOk = typeof task.nop_reward === 'number' && task.nop_reward === 0;
  const oracleOk = typeof task.oracle_reward === 'number' && task.oracle_reward === 1;

  if (raw === 'validated') {
    if (nopOk && oracleOk) return { label: 'validated', variant: 'pass' };
    return { label: 'invalid-status', variant: 'fail' };
  }
  if (raw === 'fail' || raw === 'failed') return { label: 'fail', variant: 'fail' };
  if (!isPendingValue(task.nop_reward) && !nopOk) return { label: 'fail', variant: 'fail' };
  if (!isPendingValue(task.oracle_reward) && !oracleOk) return { label: 'fail', variant: 'fail' };
  return { label: 'pending', variant: 'pending' };
}

function getRewardBadge(val, expected) {
  if (isPendingValue(val)) return makeBadge('pending', 'pending');
  const num = Number(val);
  if (!Number.isNaN(num) && num === expected) return makeBadge(num.toFixed(1), 'pass');
  return makeBadge(formatReward(val), 'fail');
}

async function apiRequest(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { ...(options.headers || {}) };
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    headers['X-Requested-With'] = 'Track1Workbench';
  }
  const res = await fetch(url, {
    ...options,
    method,
    headers,
    cache: 'no-store'
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      await refreshAuthStatus();
      openAuthModal();
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function copyText(text, button, defaultLabel) {
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch (_) {
    ok = false;
  }

  if (!ok) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(ta);
  }

  button.textContent = ok ? 'Copied' : 'Copy failed';
  window.setTimeout(() => {
    button.textContent = defaultLabel;
  }, 1800);
}

function readOfflineScript(id) {
  const node = document.getElementById(id);
  if (!node || !node.textContent.trim()) {
    throw new Error(`Missing offline snapshot element #${id}`);
  }
  return JSON.parse(node.textContent);
}

async function loadInitialData() {
  state.mode = getAppMode();

  if (state.mode === 'server') {
    const payload = await apiRequest('/api/data');
    state.project = payload.project;
    state.tasksDoc = payload.tasksDoc;
    state.tasks = payload.tasksDoc.tasks || [];
    state.exportedTasks = payload.exportedTasks || {};
    state.logFiles = payload.logFiles || [];
    return;
  }

  let project;
  let tasksDoc;
  if (window.location.protocol === 'file:') {
    project = readOfflineScript('offline-project-data');
    tasksDoc = readOfflineScript('offline-tasks-data');
  } else {
    const [projRes, tasksRes] = await Promise.all([
      fetch('./data/project.json', { cache: 'no-store' }),
      fetch('./data/tasks.json', { cache: 'no-store' })
    ]);
    if (!projRes.ok || !tasksRes.ok) {
      throw new Error(`HTTP error loading JSON (${projRes.status} / ${tasksRes.status})`);
    }
    [project, tasksDoc] = await Promise.all([projRes.json(), tasksRes.json()]);
  }

  // Merge optional browser-local drafts in static mode
  try {
    const savedProj = localStorage.getItem(STORAGE_KEYS.project);
    const savedTasks = localStorage.getItem(STORAGE_KEYS.tasks);
    if (savedProj) project = JSON.parse(savedProj);
    if (savedTasks) tasksDoc = JSON.parse(savedTasks);
  } catch (_) {}

  state.project = project;
  state.tasksDoc = tasksDoc;
  state.tasks = tasksDoc.tasks || [];
}

function saveStaticDraft() {
  try {
    localStorage.setItem(STORAGE_KEYS.project, JSON.stringify(state.project));
    localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(state.tasksDoc));
  } catch (_) {}
}

function recomputeStaticMetrics() {
  if (state.mode === 'server') return;
  const project = state.project;
  const tasks = state.tasks;
  if (!project.metrics) project.metrics = {};

  const nonPlaceholder = tasks.filter((t) => !String(t.title || '').startsWith('PLACEHOLDER')).length;
  const validated = tasks.filter(
    (t) =>
      String(t.status || '').toLowerCase() === 'validated' &&
      typeof t.nop_reward === 'number' &&
      t.nop_reward === 0 &&
      typeof t.oracle_reward === 'number' &&
      t.oracle_reward === 1
  ).length;
  const anyMeasured = tasks.some((t) => typeof t.nop_reward === 'number' || typeof t.oracle_reward === 'number');

  project.metrics.tasks_generated = nonPlaceholder > 0 ? tasks.length : 'pending';
  project.metrics.tasks_validated = anyMeasured ? `${validated} / ${tasks.length}` : 'pending';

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
    project.metrics.mutation_kill_rate = rate;
  } else {
    mut.kill_rate = 'pending';
    project.metrics.mutation_kill_rate = 'pending';
  }
}

async function refreshAuthStatus() {
  if (state.mode !== 'server') {
    document.getElementById('auth-status-badge').hidden = true;
    document.getElementById('open-auth-modal-btn').hidden = true;
    return;
  }
  const auth = await apiRequest('/api/auth/status');
  state.auth = auth;
  const badge = document.getElementById('auth-status-badge');
  const btn = document.getElementById('open-auth-modal-btn');
  badge.hidden = false;
  btn.hidden = false;

  if (!auth.authEnabled) {
    badge.className = 'badge badge-neutral';
    badge.textContent = 'Passcode: Off';
    btn.textContent = 'Set Passcode';
  } else if (auth.authenticated) {
    badge.className = 'badge badge-pass';
    badge.textContent = 'Unlocked';
    btn.textContent = 'Passcode Settings';
  } else {
    badge.className = 'badge badge-fail';
    badge.textContent = 'Locked';
    btn.textContent = 'Unlock';
  }
}

function renderWorkbenchStatus() {
  const modeBadge = document.getElementById('app-mode-badge');
  if (state.mode === 'server') {
    modeBadge.className = 'badge badge-pass';
    modeBadge.textContent = 'Live Server (Persistent + Runner)';
  } else if (window.location.protocol === 'file:') {
    modeBadge.className = 'badge badge-neutral';
    modeBadge.textContent = 'file:// Mode (Browser Drafts)';
  } else {
    modeBadge.className = 'badge badge-neutral';
    modeBadge.textContent = 'Static HTTP Mode (Browser Drafts)';
  }
}

function renderNoticeBanner() {
  const banner = document.getElementById('data-notice');
  if (!banner) return;
  const project = state.project;
  const tasksDoc = state.tasksDoc;
  const hasPlaceholders = Boolean(project.is_placeholder || tasksDoc.is_placeholder);

  banner.innerHTML = '';
  if (hasPlaceholders) {
    banner.hidden = false;
    banner.appendChild(el('strong', '', 'Template / Placeholder Data Active:'));
    banner.appendChild(
      el(
        'span',
        '',
        ' Unmeasured validation values remain "pending". Use "Configure Project & Repo" and task cards to populate real data and run validation.'
      )
    );
  } else {
    banner.hidden = true;
  }
}

function renderAll() {
  renderWorkbenchStatus();
  renderNoticeBanner();
  renderHero(state.project);
  renderPipeline(state.project);
  renderTaskGallery();
  renderValidation(state.project, state.tasks);
  renderTechnical(state.project);
  renderReproduce(state.project);
  renderDemo();
  renderFooter(state.project);
  populateLogTaskSelect();
}

function renderHero(project) {
  const team = project.team || {};
  const repo = project.target_repo || {};
  const metrics = project.metrics || {};

  document.getElementById('hero-track').textContent = team.track || 'Innodata AI Hackathon – Track 1: Coding Task Factory';
  document.getElementById('hero-team').textContent = team.name || 'PLACEHOLDER — Team Name';
  document.getElementById('hero-repo').textContent = repo.name || 'PLACEHOLDER — [REPO NAME]';
  document.getElementById('hero-repo-meta').textContent = `${repo.language || 'pending'} · ${repo.test_runner || 'pending'}`;

  const commitEl = document.getElementById('hero-commit');
  const commitHash = repo.base_commit || 'PLACEHOLDER_40_CHAR_HASH';
  commitEl.textContent = commitHash;

  const copyBtn = document.getElementById('copy-commit-btn');
  copyBtn.onclick = () => copyText(commitHash, copyBtn, 'Copy');

  const allowedContainer = document.getElementById('allowed-repos-list');
  allowedContainer.innerHTML = '';
  (repo.allowed_repos || []).forEach((r) => {
    allowedContainer.appendChild(el('span', 'repo-chip', `${r.name} (${r.language}, ${r.test_runner})`));
  });

  renderMetricCard('metric-generated', metrics.tasks_generated);
  renderMetricCard('metric-validated', metrics.tasks_validated);
  renderMetricCard('metric-mutation', metrics.mutation_kill_rate);
  document.getElementById('metrics-note').textContent = metrics.headline_note || '';
}

function renderMetricCard(elementId, value) {
  const container = document.getElementById(elementId);
  container.innerHTML = '';
  if (isPendingValue(value)) {
    container.appendChild(makeBadge('pending', 'pending'));
  } else {
    container.textContent = String(value);
  }
}

function renderPipeline(project) {
  const list = document.getElementById('pipeline-list');
  list.innerHTML = '';
  const steps = project.pipeline_steps || [];

  steps.forEach((step, idx) => {
    const li = el('li', 'pipeline-step');
    const head = el('div', 'pipeline-step-head');
    head.appendChild(el('span', 'step-num', `Step ${step.step}`));
    if (idx < steps.length - 1) head.appendChild(el('span', 'step-arrow', '→'));

    const title = el('h3', 'pipeline-step-title', step.name);
    const desc = el('p', 'pipeline-step-desc', step.description);
    const tool = el('div', 'pipeline-tool', `Tool / Model: ${step.tool_or_model}`);

    li.append(head, title, desc, tool);
    list.appendChild(li);
  });
}

function getFilteredTasks() {
  const q = state.searchQuery.trim().toLowerCase();
  return state.tasks.filter((task) => {
    const st = getTaskDisplayStatus(task).label;
    if (state.statusFilter !== 'all') {
      if (state.statusFilter === 'validated' && st !== 'validated') return false;
      if (state.statusFilter === 'pending' && st !== 'pending') return false;
      if (state.statusFilter === 'fail' && st !== 'fail' && st !== 'invalid-status') return false;
    }
    if (!q) return true;
    const hay = `${task.id} ${task.title} ${task.behaviour_changed} ${task.variation_note}`.toLowerCase();
    return hay.includes(q);
  });
}

function renderTaskGallery() {
  const grid = document.getElementById('task-grid');
  grid.innerHTML = '';
  const filtered = getFilteredTasks();

  if (filtered.length === 0) {
    grid.appendChild(el('p', 'section-desc', 'No tasks match the current search/filter.'));
    return;
  }

  filtered.forEach((task) => {
    const card = el('article', 'task-card');
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Inspect ${task.title}`);

    const header = el('div', 'task-card-header');
    const leftMeta = el('div', '');
    leftMeta.style.display = 'flex';
    leftMeta.style.gap = '0.4rem';
    leftMeta.style.alignItems = 'center';
    leftMeta.appendChild(el('span', 'task-id', task.id));
    if (state.exportedTasks[task.id]) {
      leftMeta.appendChild(makeBadge('on disk', 'pass'));
    }

    const status = getTaskDisplayStatus(task);
    header.append(leftMeta, makeBadge(status.label, status.variant));

    const title = el('h3', 'task-title', task.title);

    const behaviour = el('p', 'task-block');
    behaviour.appendChild(el('strong', '', 'Behaviour changed: '));
    behaviour.appendChild(document.createTextNode(task.behaviour_changed || 'pending'));

    const variation = el('p', 'task-block');
    variation.appendChild(el('strong', '', 'Distinct variant: '));
    variation.appendChild(document.createTextNode(task.variation_note || 'pending'));

    const stats = el('div', 'task-stats');
    const statItems = [
      ['fail_to_pass', isPendingValue(task.fail_to_pass_count) ? 'pending' : String(task.fail_to_pass_count)],
      ['pass_to_pass', isPendingValue(task.pass_to_pass_count) ? 'pending' : String(task.pass_to_pass_count)],
      ['nop reward', formatReward(task.nop_reward)],
      ['oracle reward', formatReward(task.oracle_reward)]
    ];

    statItems.forEach(([label, val]) => {
      const row = el('div', 'task-stat-item');
      row.appendChild(el('span', 'task-stat-label', label));
      row.appendChild(el('span', 'task-stat-val', val));
      stats.appendChild(row);
    });

    const footer = el('div', 'task-card-footer');
    footer.appendChild(el('span', '', 'Inspect / Edit / Run →'));

    card.append(header, title, behaviour, variation, stats, footer);

    const openHandler = () => openTaskDetail(task, card, 'inspect');
    card.addEventListener('click', openHandler);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openHandler();
      }
    });

    grid.appendChild(card);
  });
}

function setTaskModalTab(tab) {
  const isInspect = tab === 'inspect';
  document.getElementById('tab-inspect-btn').classList.toggle('active', isInspect);
  document.getElementById('tab-inspect-btn').setAttribute('aria-selected', String(isInspect));
  document.getElementById('tab-edit-btn').classList.toggle('active', !isInspect);
  document.getElementById('tab-edit-btn').setAttribute('aria-selected', String(!isInspect));
  document.getElementById('detail-inspect-tab').hidden = !isInspect;
  document.getElementById('detail-edit-tab').hidden = isInspect;
}

function openTaskDetail(task, triggerEl, initialTab = 'inspect') {
  state.lastFocusedElement = triggerEl || document.activeElement;
  state.activeTaskId = task.id;
  state.isNewTaskMode = false;

  const backdrop = document.getElementById('task-detail-backdrop');
  const status = getTaskDisplayStatus(task);

  document.getElementById('detail-task-id').textContent = task.id;
  const badgeSlot = document.getElementById('detail-status-badge');
  badgeSlot.innerHTML = '';
  badgeSlot.appendChild(makeBadge(status.label, status.variant));

  const diskBadge = document.getElementById('detail-disk-badge');
  if (state.exportedTasks[task.id]) {
    diskBadge.hidden = false;
    diskBadge.textContent = `tasks/${task.id}/ exported`;
  } else {
    diskBadge.hidden = true;
  }

  document.getElementById('detail-title').textContent = task.title;
  document.getElementById('detail-f2p').textContent = isPendingValue(task.fail_to_pass_count)
    ? 'pending'
    : String(task.fail_to_pass_count);
  document.getElementById('detail-p2p').textContent = isPendingValue(task.pass_to_pass_count)
    ? 'pending'
    : String(task.pass_to_pass_count);
  document.getElementById('detail-nop').textContent = formatReward(task.nop_reward);
  document.getElementById('detail-oracle').textContent = formatReward(task.oracle_reward);
  document.getElementById('detail-variation').textContent = task.variation_note || '';
  document.getElementById('detail-instruction').textContent = task.instruction_md || '';

  const treeLines = state.exportedTasks[task.id] || task.file_tree;
  document.getElementById('detail-tree').textContent = Array.isArray(treeLines)
    ? treeLines.join('\n')
    : String(treeLines || '');
  document.getElementById('detail-toml').textContent = task.task_toml || '';

  // Populate edit form
  document.getElementById('edit-task-title').value = task.title || '';
  document.getElementById('edit-task-status').value = String(task.status || 'pending').toLowerCase();
  document.getElementById('edit-task-f2p').value = isPendingValue(task.fail_to_pass_count)
    ? ''
    : String(task.fail_to_pass_count);
  document.getElementById('edit-task-p2p').value = isPendingValue(task.pass_to_pass_count)
    ? ''
    : String(task.pass_to_pass_count);
  document.getElementById('edit-task-nop').value = isPendingValue(task.nop_reward) ? '' : String(task.nop_reward);
  document.getElementById('edit-task-oracle').value = isPendingValue(task.oracle_reward)
    ? ''
    : String(task.oracle_reward);
  document.getElementById('edit-task-behaviour').value = task.behaviour_changed || '';
  document.getElementById('edit-task-variation').value = task.variation_note || '';
  document.getElementById('edit-task-instruction').value = task.instruction_md || '';
  document.getElementById('edit-task-toml').value = task.task_toml || '';

  const consoleBox = document.getElementById('harbor-live-console');
  consoleBox.hidden = true;
  consoleBox.textContent = '';

  document.getElementById('tab-inspect-btn').hidden = false;
  document.getElementById('export-task-pkg-btn').hidden = false;
  document.getElementById('run-harbor-nop-btn').hidden = false;
  document.getElementById('run-harbor-oracle-btn').hidden = false;
  document.getElementById('delete-task-btn').hidden = false;

  setTaskModalTab(initialTab);
  backdrop.hidden = false;
  document.body.style.overflow = 'hidden';
  document.getElementById('detail-close-btn').focus();
}

function openNewTaskModal(triggerEl) {
  state.lastFocusedElement = triggerEl || document.activeElement;
  const nextNum = state.tasks.length + 1;
  const suggestedId = `task-${String(nextNum).padStart(2, '0')}`;
  state.activeTaskId = suggestedId;
  state.isNewTaskMode = true;

  const repoName = state.project?.target_repo?.name || '[REPO NAME]';
  const baseCommit = state.project?.target_repo?.base_commit || 'PLACEHOLDER_40_CHAR_HASH';
  const license = state.project?.team?.license || 'MIT';

  document.getElementById('detail-task-id').textContent = suggestedId;
  document.getElementById('detail-status-badge').innerHTML = '';
  document.getElementById('detail-status-badge').appendChild(makeBadge('new', 'neutral'));
  document.getElementById('detail-disk-badge').hidden = true;
  document.getElementById('detail-title').textContent = `Create New Variant (${suggestedId})`;

  document.getElementById('edit-task-title').value = `Variant ${nextNum}: New Feature`;
  document.getElementById('edit-task-status').value = 'pending';
  document.getElementById('edit-task-f2p').value = '';
  document.getElementById('edit-task-p2p').value = '';
  document.getElementById('edit-task-nop').value = '';
  document.getElementById('edit-task-oracle').value = '';
  document.getElementById('edit-task-behaviour').value = '';
  document.getElementById('edit-task-variation').value = '';
  document.getElementById('edit-task-instruction').value = `# ${suggestedId} Instruction\n\n## Goal\nImplement feature in ${repoName}.\n`;
  document.getElementById('edit-task-toml').value = `version = "0.25"\n\n[metadata]\ntask_id = ${JSON.stringify(
    suggestedId
  )}\ntitle = "Variant ${nextNum}"\nrepo = ${JSON.stringify(repoName)}\nbase_commit = ${JSON.stringify(
    baseCommit
  )}\nlicense = ${JSON.stringify(license)}\ncategory = "feature-development"\n\n[verifier]\ntimeout_sec = 300\n\n[agent]\ntimeout_sec = 600\n`;

  document.getElementById('tab-inspect-btn').hidden = true;
  document.getElementById('export-task-pkg-btn').hidden = true;
  document.getElementById('run-harbor-nop-btn').hidden = true;
  document.getElementById('run-harbor-oracle-btn').hidden = true;
  document.getElementById('delete-task-btn').hidden = true;
  document.getElementById('harbor-live-console').hidden = true;

  setTaskModalTab('edit');
  document.getElementById('task-detail-backdrop').hidden = false;
  document.body.style.overflow = 'hidden';
  document.getElementById('edit-task-title').focus();
}

function closeBackdrop(backdropId) {
  const backdrop = document.getElementById(backdropId);
  if (!backdrop || backdrop.hidden) return;
  backdrop.hidden = true;
  document.body.style.overflow = '';
  if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === 'function') {
    state.lastFocusedElement.focus();
  }
}

function renderValidation(project, tasks) {
  const rulesList = document.getElementById('reward-rules-list');
  rulesList.innerHTML = '';
  ((project.validation_summary && project.validation_summary.reward_rules) || []).forEach((rule) => {
    rulesList.appendChild(el('li', '', rule));
  });

  const tbody = document.getElementById('validation-tbody');
  tbody.innerHTML = '';

  tasks.forEach((task) => {
    const tr = document.createElement('tr');

    const tdTask = el('td');
    tdTask.appendChild(el('div', 'mono', task.id));
    tdTask.appendChild(el('div', '', task.title));

    const tdNop = el('td');
    tdNop.appendChild(getRewardBadge(task.nop_reward, 0));

    const tdOracle = el('td');
    tdOracle.appendChild(getRewardBadge(task.oracle_reward, 1));

    const tdStatus = el('td');
    const st = getTaskDisplayStatus(task);
    tdStatus.appendChild(makeBadge(st.label, st.variant));

    const tdLogs = el('td');
    const linksWrap = el('div', 'log-links');

    const appendLogRow = (label, href, expected) => {
      const filename = href.split('/').pop();
      const hasRealLog = href !== 'evidence/logs/README.md' && state.logFiles.includes(filename);
      if (state.mode === 'server' && hasRealLog) {
        const viewBtn = el('button', 'btn btn-sm', `View ${label} (${filename})`);
        viewBtn.type = 'button';
        viewBtn.addEventListener('click', () => openLogInStudio(filename));
        linksWrap.appendChild(viewBtn);
      } else {
        const link = el('a', '', `${label}: ${expected || href}`);
        link.href = href || 'evidence/logs/README.md';
        linksWrap.appendChild(link);
      }
    };

    appendLogRow('nop', task.nop_log || 'evidence/logs/README.md', task.expected_nop_log);
    appendLogRow('oracle', task.oracle_log || 'evidence/logs/README.md', task.expected_oracle_log);

    tdLogs.appendChild(linksWrap);
    tr.append(tdTask, tdNop, tdOracle, tdStatus, tdLogs);
    tbody.appendChild(tr);
  });

  const mut = project.mutation_testing || {};
  renderMetricCard('mut-total', mut.mutants_total);
  renderMetricCard('mut-caught', mut.mutants_caught);
  renderMetricCard('mut-rate', mut.kill_rate);
  document.getElementById('mut-notes').textContent = mut.notes || '';

  const manualList = document.getElementById('manual-fixes-list');
  manualList.innerHTML = '';
  const fixes = project.manual_fixes || [];
  if (fixes.length === 0) {
    manualList.appendChild(el('p', 'section-desc', 'No manual fixes recorded.'));
    return;
  }

  fixes.forEach((item) => {
    const card = el('article', 'manual-card');
    const head = el('div', 'manual-card-head');
    head.appendChild(makeBadge(item.label || 'MANUAL', 'manual'));
    head.appendChild(el('span', 'mono', `${item.id} · ${item.task_id}`));
    const st = String(item.status || 'pending').toLowerCase();
    head.appendChild(makeBadge(st, st === 'resolved' ? 'pass' : 'pending'));

    const delBtn = el('button', 'btn btn-danger btn-sm', 'Remove');
    delBtn.type = 'button';
    delBtn.style.marginLeft = 'auto';
    delBtn.addEventListener('click', () => deleteManualFix(item.id));
    head.appendChild(delBtn);

    const failP = el('p', 'task-block');
    failP.appendChild(el('strong', '', 'Failure case: '));
    failP.appendChild(document.createTextNode(item.failure_case || ''));

    const fixP = el('p', 'task-block');
    fixP.appendChild(el('strong', '', 'Manual fix: '));
    fixP.appendChild(document.createTextNode(item.fix_applied || ''));

    card.append(head, failP, fixP);
    manualList.appendChild(card);
  });
}

function renderTechnical(project) {
  const tech = project.technical_explanation || {};
  fillList('tech-design-list', tech.design_decisions || []);
  fillList('tech-assumptions-list', tech.assumptions || []);
  fillList('tech-reused-list', tech.reused_components || []);
  document.getElementById('tech-variation-text').textContent = tech.variation_strategy || '';

  const tbody = document.getElementById('models-tbody');
  tbody.innerHTML = '';
  (tech.models_and_agents || []).forEach((m) => {
    const tr = document.createElement('tr');
    tr.appendChild(el('td', '', m.component || ''));
    tr.appendChild(el('td', 'mono', m.model_or_agent || ''));
    tr.appendChild(el('td', '', m.role || ''));
    tbody.appendChild(tr);
  });
}

function fillList(id, items) {
  const ul = document.getElementById(id);
  ul.innerHTML = '';
  items.forEach((item) => ul.appendChild(el('li', '', item)));
}

function renderReproduce(project) {
  const rep = project.reproduce || {};
  fillList('repro-requirements', rep.requirements || []);

  const cmdContainer = document.getElementById('repro-commands');
  cmdContainer.innerHTML = '';
  (rep.commands || []).forEach((entry) => {
    const card = el('div', 'cmd-card');
    const head = el('div', 'cmd-head');
    head.appendChild(el('span', 'cmd-label', entry.label || 'Command'));

    const copyBtn = el('button', 'btn btn-sm', 'Copy');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', () => copyText(entry.command || '', copyBtn, 'Copy'));
    head.appendChild(copyBtn);

    const pre = el('pre', 'cmd-pre');
    pre.appendChild(el('code', '', entry.command || ''));

    card.append(head, pre);
    cmdContainer.appendChild(card);
  });
}

function parseYouTubeEmbedUrl(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.slice(1).split('/')[0];
    } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      videoId = parsed.pathname.startsWith('/embed/')
        ? parsed.pathname.split('/embed/')[1].split('/')[0]
        : parsed.searchParams.get('v') || '';
    }
    return videoId ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}` : null;
  } catch (_) {
    return null;
  }
}

function renderDemo() {
  const container = document.getElementById('demo-container');
  container.innerHTML = '';

  const configured = String(DEMO_VIDEO_URL || state.project?.demo_video_url || '').trim();
  if (!configured || configured === 'PLACEHOLDER_VIDEO_URL') {
    const box = el('div', 'demo-placeholder');
    box.appendChild(el('p', '', 'Demo video placeholder — not yet linked.'));
    const hint = el('p', '');
    hint.appendChild(document.createTextNode('Click "Configure Video URL" above or set '));
    hint.appendChild(el('code', 'mono', 'DEMO_VIDEO_URL'));
    hint.appendChild(document.createTextNode(' in '));
    hint.appendChild(el('code', 'mono', 'app.js'));
    hint.appendChild(document.createTextNode('.'));
    box.appendChild(hint);
    container.appendChild(box);
    return;
  }

  const ytEmbed = parseYouTubeEmbedUrl(configured);
  if (ytEmbed) {
    const iframe = document.createElement('iframe');
    iframe.className = 'video-embed';
    iframe.src = ytEmbed;
    iframe.title = 'Innodata AI Hackathon Track 1 Demo Video';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    iframe.allowFullscreen = true;
    container.appendChild(iframe);
    return;
  }

  const video = document.createElement('video');
  video.className = 'video-embed';
  video.controls = true;
  video.preload = 'metadata';
  video.src = configured;
  video.textContent = 'Your browser does not support embedded HTML5 video.';
  container.appendChild(video);
}

function renderFooter(project) {
  const team = project.team || {};
  document.getElementById('footer-license').textContent = team.license || 'PLACEHOLDER';

  const repoSlot = document.getElementById('footer-repo');
  repoSlot.innerHTML = '';
  const repoUrl = team.submission_repo_url || '';
  if (/^https?:\/\//i.test(repoUrl)) {
    const a = el('a', '', repoUrl);
    a.href = repoUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    repoSlot.appendChild(a);
  } else {
    repoSlot.textContent = repoUrl || 'PLACEHOLDER';
  }

  const membersUl = document.getElementById('footer-members');
  membersUl.innerHTML = '';
  (team.members || []).forEach((m) => {
    membersUl.appendChild(el('li', '', `${m.name} — ${m.role}`));
  });
}

function populateLogTaskSelect() {
  const sel = document.getElementById('log-task-select');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '';
  state.tasks.forEach((t) => {
    const opt = el('option', '', `${t.id} — ${t.title}`);
    opt.value = t.id;
    sel.appendChild(opt);
  });
  if (prev) sel.value = prev;
}

// --- Project Config Modal ---
function openProjectModal(triggerEl) {
  state.lastFocusedElement = triggerEl || document.activeElement;
  const p = state.project;
  const team = p.team || {};
  const repo = p.target_repo || {};

  document.getElementById('cfg-team-name').value = team.name || '';
  document.getElementById('cfg-license').value = team.license || '';
  document.getElementById('cfg-sub-url').value = team.submission_repo_url || '';

  const presetSel = document.getElementById('cfg-repo-preset');
  presetSel.value = ALLOWED_REPO_PRESETS[repo.name] ? repo.name : 'custom';

  document.getElementById('cfg-repo-name').value = repo.name || '';
  document.getElementById('cfg-repo-lang').value = repo.language || '';
  document.getElementById('cfg-repo-runner').value = repo.test_runner || '';
  document.getElementById('cfg-base-commit').value = repo.base_commit || '';
  document.getElementById('cfg-members').value = (team.members || [])
    .map((m) => `${m.name} | ${m.role}`)
    .join('\n');
  document.getElementById('cfg-pipeline-json').value = JSON.stringify(p.pipeline_steps || [], null, 2);
  document.getElementById('cfg-technical-json').value = JSON.stringify(p.technical_explanation || {}, null, 2);
  document.getElementById('git-inspect-result').hidden = true;

  document.getElementById('project-modal-backdrop').hidden = false;
  document.body.style.overflow = 'hidden';
  document.getElementById('cfg-team-name').focus();
}

async function handleSaveProject(e) {
  e.preventDefault();
  let pipelineSteps;
  let technicalExp;
  try {
    pipelineSteps = JSON.parse(document.getElementById('cfg-pipeline-json').value);
    technicalExp = JSON.parse(document.getElementById('cfg-technical-json').value);
  } catch (err) {
    showToast(`Invalid JSON in Pipeline or Technical field: ${err.message}`, 'error');
    return;
  }

  const members = document
    .getElementById('cfg-members')
    .value.split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, ...rest] = line.split('|');
      return { name: name.trim(), role: rest.join('|').trim() || 'Contributor' };
    });

  const payload = {
    is_placeholder: false,
    team: {
      name: document.getElementById('cfg-team-name').value.trim(),
      license: document.getElementById('cfg-license').value.trim(),
      submission_repo_url: document.getElementById('cfg-sub-url').value.trim(),
      members
    },
    target_repo: {
      name: document.getElementById('cfg-repo-name').value.trim(),
      language: document.getElementById('cfg-repo-lang').value.trim(),
      test_runner: document.getElementById('cfg-repo-runner').value.trim(),
      base_commit: document.getElementById('cfg-base-commit').value.trim()
    },
    pipeline_steps: pipelineSteps,
    technical_explanation: technicalExp,
    propagateToTasks: document.getElementById('cfg-propagate-tasks').checked
  };

  if (state.mode === 'server') {
    try {
      await apiRequest('/api/project', { method: 'PUT', body: JSON.stringify(payload) });
      await reloadFromServer();
      closeBackdrop('project-modal-backdrop');
      showToast('Project configuration saved to data/project.json.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  } else {
    state.project.is_placeholder = false;
    state.project.team = { ...state.project.team, ...payload.team };
    state.project.target_repo = { ...state.project.target_repo, ...payload.target_repo };
    state.project.pipeline_steps = payload.pipeline_steps;
    state.project.technical_explanation = payload.technical_explanation;
    if (payload.propagateToTasks) {
      state.tasks.forEach((t) => {
        if (typeof t.task_toml === 'string') {
          t.task_toml = t.task_toml
            .replace(/^repo\s*=\s*".*"$/m, `repo = ${JSON.stringify(payload.target_repo.name)}`)
            .replace(/^base_commit\s*=\s*".*"$/m, `base_commit = ${JSON.stringify(payload.target_repo.base_commit)}`);
        }
      });
    }
    recomputeStaticMetrics();
    saveStaticDraft();
    renderAll();
    closeBackdrop('project-modal-backdrop');
    showToast('Saved to browser draft (download JSON or run node server.js to persist to disk).', 'info');
  }
}

async function handleInspectGit() {
  if (state.mode !== 'server') {
    showToast('Git inspection requires live backend: run "node server.js".', 'error');
    return;
  }
  const repoPath = document.getElementById('git-local-path-input').value.trim();
  if (!repoPath) {
    showToast('Enter a local Git repository path.', 'error');
    return;
  }
  const box = document.getElementById('git-inspect-result');
  box.hidden = false;
  box.textContent = 'Inspecting local repository…';
  try {
    const res = await apiRequest('/api/repo/inspect', {
      method: 'POST',
      body: JSON.stringify({ repoPath, apply: false })
    });
    document.getElementById('cfg-base-commit').value = res.base_commit;
    box.textContent =
      `Repo Path : ${res.repoPath}\n` +
      `Branch    : ${res.branch}\n` +
      `HEAD SHA  : ${res.base_commit}\n` +
      `Clean Tree: ${res.is_clean}\n` +
      `Remote    : ${res.remote_url || '(none)'}\n` +
      `Commit Msg: ${res.latest_subject || ''}`;
    showToast('Pinned 40-char commit from Git repository.', 'success');
  } catch (err) {
    box.textContent = `Error: ${err.message}`;
    showToast(err.message, 'error');
  }
}

async function handleCloneRepo() {
  if (state.mode !== 'server') {
    showToast('Cloning requires live backend: run "node server.js".', 'error');
    return;
  }
  const repo = document.getElementById('git-clone-select').value;
  if (!repo) {
    showToast('Select one of the 3 allowed Track 1 repos first.', 'error');
    return;
  }
  const box = document.getElementById('git-inspect-result');
  box.hidden = false;
  box.textContent = `Cloning ${repo} into ./repos/ (this may take a few seconds)…`;
  try {
    const res = await apiRequest('/api/repo/clone', {
      method: 'POST',
      body: JSON.stringify({ repo })
    });
    await reloadFromServer();
    document.getElementById('cfg-repo-preset').value = repo;
    document.getElementById('cfg-repo-name').value = res.project.target_repo.name;
    document.getElementById('cfg-repo-lang').value = res.project.target_repo.language;
    document.getElementById('cfg-repo-runner').value = res.project.target_repo.test_runner;
    document.getElementById('cfg-base-commit').value = res.base_commit;
    document.getElementById('git-local-path-input').value = res.repoPath;
    box.textContent = `Cloned ${repo} to ${res.repoPath}\nPinned HEAD: ${res.base_commit}`;
    showToast(`Cloned ${repo} and pinned base_commit.`, 'success');
  } catch (err) {
    box.textContent = `Error: ${err.message}`;
    showToast(err.message, 'error');
  }
}

// --- Task Save / Export / Run / Delete ---
function parseTaskFormInput(raw) {
  const s = String(raw || '').trim();
  if (!s || s.toLowerCase() === 'pending') return null;
  const n = Number(s);
  return Number.isNaN(n) ? s : n;
}

async function handleSaveTask(e) {
  e.preventDefault();
  const payload = {
    id: state.activeTaskId,
    title: document.getElementById('edit-task-title').value.trim(),
    status: document.getElementById('edit-task-status').value,
    fail_to_pass_count: parseTaskFormInput(document.getElementById('edit-task-f2p').value) ?? 'pending',
    pass_to_pass_count: parseTaskFormInput(document.getElementById('edit-task-p2p').value) ?? 'pending',
    nop_reward: parseTaskFormInput(document.getElementById('edit-task-nop').value),
    oracle_reward: parseTaskFormInput(document.getElementById('edit-task-oracle').value),
    behaviour_changed: document.getElementById('edit-task-behaviour').value.trim(),
    variation_note: document.getElementById('edit-task-variation').value.trim(),
    instruction_md: document.getElementById('edit-task-instruction').value,
    task_toml: document.getElementById('edit-task-toml').value,
    is_placeholder: false
  };

  if (payload.status === 'validated' && (payload.nop_reward !== 0 || payload.oracle_reward !== 1)) {
    showToast('Validation gate: nop_reward must be 0.0 and oracle_reward must be 1.0 before marking "validated".', 'error');
    return;
  }

  if (state.mode === 'server') {
    try {
      if (state.isNewTaskMode) {
        await apiRequest('/api/tasks', { method: 'POST', body: JSON.stringify(payload) });
      } else {
        await apiRequest(`/api/tasks/${encodeURIComponent(state.activeTaskId)}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
      }
      await reloadFromServer();
      const updated = state.tasks.find((t) => t.id === state.activeTaskId);
      if (updated) openTaskDetail(updated, state.lastFocusedElement, 'inspect');
      showToast(`Saved ${state.activeTaskId} to data/tasks.json.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  } else {
    if (state.isNewTaskMode) {
      state.tasks.push({
        ...payload,
        nop_log: 'evidence/logs/README.md',
        oracle_log: 'evidence/logs/README.md',
        expected_nop_log: `evidence/logs/${payload.id}-nop.log`,
        expected_oracle_log: `evidence/logs/${payload.id}-oracle.log`,
        file_tree: [`${payload.id}/`, '├── instruction.md', '├── task.toml']
      });
    } else {
      const idx = state.tasks.findIndex((t) => t.id === state.activeTaskId);
      if (idx !== -1) state.tasks[idx] = { ...state.tasks[idx], ...payload };
    }
    state.tasksDoc.is_placeholder = false;
    recomputeStaticMetrics();
    saveStaticDraft();
    renderAll();
    const updated = state.tasks.find((t) => t.id === state.activeTaskId);
    if (updated) openTaskDetail(updated, state.lastFocusedElement, 'inspect');
    showToast(`Saved ${state.activeTaskId} to browser draft.`, 'info');
  }
}

async function handleExportTaskPackage() {
  if (state.mode !== 'server') {
    showToast('Exporting files to disk requires live backend: run "node server.js".', 'error');
    return;
  }
  try {
    const res = await apiRequest(`/api/tasks/${encodeURIComponent(state.activeTaskId)}/export`, {
      method: 'POST',
      body: JSON.stringify({ overwrite: false })
    });
    await reloadFromServer();
    const updated = state.tasks.find((t) => t.id === state.activeTaskId);
    if (updated) openTaskDetail(updated, state.lastFocusedElement, 'edit');
    showToast(`Exported Harbor package to ${res.taskDir}/`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleRunHarbor(agent) {
  if (state.mode !== 'server') {
    showToast('Running Harbor requires live backend: run "node server.js".', 'error');
    return;
  }
  const box = document.getElementById('harbor-live-console');
  box.hidden = false;
  box.textContent = `Starting harbor run -p tasks/${state.activeTaskId} -a ${agent} -k 1 …\n`;
  try {
    await apiRequest('/api/harbor/run', {
      method: 'POST',
      body: JSON.stringify({ taskId: state.activeTaskId, agent })
    });
    showToast(`Started Harbor ${agent} run for ${state.activeTaskId}.`, 'info');
  } catch (err) {
    box.textContent += `\n[Blocked] ${err.message}\n`;
    showToast(err.message, 'error');
  }
}

async function handleDeleteTask() {
  if (!state.activeTaskId) return;
  if (state.mode === 'server') {
    try {
      await apiRequest(`/api/tasks/${encodeURIComponent(state.activeTaskId)}`, { method: 'DELETE' });
      await reloadFromServer();
      closeBackdrop('task-detail-backdrop');
      showToast(`Deleted ${state.activeTaskId}.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  } else {
    state.tasks = state.tasks.filter((t) => t.id !== state.activeTaskId);
    state.tasksDoc.tasks = state.tasks;
    recomputeStaticMetrics();
    saveStaticDraft();
    renderAll();
    closeBackdrop('task-detail-backdrop');
    showToast(`Removed ${state.activeTaskId} from browser draft.`, 'info');
  }
}

// --- Studio: Environment, Validator & Logs ---
function formatValidationReport(rep) {
  const lines = [];
  lines.push(`Base commit check : ${rep.baseCommitValid ? 'PASS' : 'PENDING/INVALID'} (${rep.baseCommit || ''})`);
  lines.push(`Offline sync check: ${rep.offlineInSync ? 'PASS' : 'OUT OF SYNC'}`);
  lines.push(`Structural errors : ${rep.errors.length}`);
  lines.push(`Pending items     : ${rep.pending.length}`);
  lines.push('--- Tasks ---');
  for (const r of rep.rows || []) {
    lines.push(`  ${String(r.id).padEnd(8)} | status=${String(r.status).padEnd(9)} | nop=${String(r.nop).padEnd(7)} | oracle=${String(r.oracle).padEnd(7)} | gate=${r.gate}`);
  }
  if (rep.diskChecks) {
    lines.push('--- Disk Artifacts ---');
    for (const d of rep.diskChecks) {
      lines.push(`  ${d.id.padEnd(8)} | exported=${d.exported} | nop_log=${d.nopLogPresent} | oracle_log=${d.oracleLogPresent}`);
    }
  }
  if (rep.errors.length) {
    lines.push('--- Errors ---');
    rep.errors.forEach((e) => lines.push(`  ! ${e}`));
  }
  if (rep.pending.length) {
    lines.push('--- Pending Gates ---');
    rep.pending.forEach((p) => lines.push(`  * ${p}`));
  }
  lines.push(rep.ok ? '\nRESULT: ALL VALIDATION GATES PASSED' : '\nRESULT: VALIDATION INCOMPLETE / FAILED');
  return lines.join('\n');
}

function runClientSideValidation() {
  const p = state.project;
  const tasks = state.tasks;
  const baseCommit = p?.target_repo?.base_commit || '';
  const baseCommitValid = /^[0-9a-fA-F]{40}$/.test(baseCommit);
  const errors = [];
  const pending = [];
  if (!baseCommitValid) pending.push(`target_repo.base_commit is not a 40-char hex hash (${baseCommit})`);
  if (tasks.length !== 5) errors.push(`Expected 5 tasks, found ${tasks.length}`);

  const rows = tasks.map((t) => {
    const nopOk = typeof t.nop_reward === 'number' && t.nop_reward === 0;
    const oracleOk = typeof t.oracle_reward === 'number' && t.oracle_reward === 1;
    const st = String(t.status || 'pending').toLowerCase();
    if (st === 'validated' && (!nopOk || !oracleOk)) {
      errors.push(`Task ${t.id} marked validated without nop=0.0 & oracle=1.0`);
    }
    if (isPendingValue(t.nop_reward) || isPendingValue(t.oracle_reward)) {
      pending.push(`Task ${t.id} has pending reward values`);
    }
    return {
      id: t.id,
      status: st,
      nop: t.nop_reward ?? 'pending',
      oracle: t.oracle_reward ?? 'pending',
      gate: st === 'validated' && nopOk && oracleOk ? 'VALIDATED' : isPendingValue(t.nop_reward) ? 'PENDING' : 'FAIL'
    };
  });

  return {
    ok: errors.length === 0 && pending.length === 0,
    baseCommit,
    baseCommitValid,
    offlineInSync: true,
    errors,
    pending,
    rows
  };
}

async function runValidator(targetPreId) {
  const pre = document.getElementById(targetPreId);
  pre.hidden = false;
  pre.textContent = 'Running validation gate checks…';
  if (state.mode === 'server') {
    try {
      const rep = await apiRequest('/api/validate', { method: 'POST', body: '{}' });
      pre.textContent = formatValidationReport(rep);
      showToast(rep.ok ? 'All validation gates passed.' : 'Validation completed with pending/error items.', rep.ok ? 'success' : 'info');
    } catch (err) {
      pre.textContent = `Error: ${err.message}`;
      showToast(err.message, 'error');
    }
  } else {
    const rep = runClientSideValidation();
    pre.textContent = formatValidationReport(rep);
  }
}

async function refreshEnvironment() {
  const grid = document.getElementById('env-grid');
  grid.innerHTML = '';
  if (state.mode !== 'server') {
    grid.appendChild(el('div', 'env-card', 'Static browser mode: start "node server.js" to probe git, docker, harbor, python3, and node.'));
    return;
  }
  grid.appendChild(el('div', 'env-card', 'Probing local toolchain…'));
  try {
    const env = await apiRequest('/api/env');
    grid.innerHTML = '';
    const items = [
      ['Node.js', env.node.installed, env.node.version],
      ['Python 3', env.python3.installed, env.python3.version],
      ['Git', env.git.installed, env.git.version],
      ['Docker', env.docker.installed && env.docker.daemonRunning, env.docker.installed ? (env.docker.daemonRunning ? env.docker.version : 'Daemon stopped') : 'Not installed'],
      ['Harbor 0.25.x', env.harbor.installed, env.harbor.installed ? env.harbor.version : 'Not installed']
    ];
    items.forEach(([name, ok, detail]) => {
      const card = el('div', 'env-card');
      const head = el('div', '');
      head.style.display = 'flex';
      head.style.justifyContent = 'space-between';
      head.style.alignItems = 'center';
      head.appendChild(el('strong', '', name));
      head.appendChild(makeBadge(ok ? 'ready' : 'missing', ok ? 'pass' : 'pending'));
      card.append(head, el('div', 'mono', detail || '—'));
      grid.appendChild(card);
    });
  } catch (err) {
    grid.innerHTML = '';
    grid.appendChild(el('div', 'env-card', `Probe failed: ${err.message}`));
  }
}

async function openStudioModal(triggerEl) {
  state.lastFocusedElement = triggerEl || document.activeElement;
  document.getElementById('studio-modal-backdrop').hidden = false;
  document.body.style.overflow = 'hidden';
  await refreshEnvironment();
  document.getElementById('studio-modal-close-btn').focus();
}

async function openLogInStudio(filename) {
  await openStudioModal(document.activeElement);
  const pre = document.getElementById('log-viewer-pre');
  pre.textContent = `Loading ${filename}…`;
  try {
    const res = await apiRequest(`/api/logs/${encodeURIComponent(filename)}`);
    pre.textContent = res.content;
  } catch (err) {
    pre.textContent = `Failed to read log: ${err.message}`;
  }
}

async function handleLogUpload(e) {
  e.preventDefault();
  if (state.mode !== 'server') {
    showToast('Saving logs to evidence/logs/ requires live backend: run "node server.js".', 'error');
    return;
  }
  const taskId = document.getElementById('log-task-select').value;
  const agent = document.getElementById('log-agent-select').value;
  const rewardRaw = document.getElementById('log-reward-input').value.trim();
  const content = document.getElementById('log-content-input').value;
  if (!content.trim()) {
    showToast('Paste log text or select a .log file first.', 'error');
    return;
  }

  try {
    const res = await apiRequest('/api/logs/upload', {
      method: 'POST',
      body: JSON.stringify({
        taskId,
        agent,
        reward: rewardRaw === '' ? undefined : rewardRaw,
        content
      })
    });
    await reloadFromServer();
    document.getElementById('log-viewer-pre').textContent = content;
    showToast(`Saved ${res.logPath}`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// --- Mutation & Manual Fixes ---
async function handleSaveMutation(e) {
  e.preventDefault();
  const totalRaw = document.getElementById('mut-total-input').value.trim();
  const caughtRaw = document.getElementById('mut-caught-input').value.trim();
  const notes = document.getElementById('mut-notes-input').value;

  if (state.mode === 'server') {
    try {
      await apiRequest('/api/mutation', {
        method: 'PUT',
        body: JSON.stringify({ mutants_total: totalRaw, mutants_caught: caughtRaw, notes })
      });
      await reloadFromServer();
      document.getElementById('mutation-form').hidden = true;
      showToast('Mutation testing results updated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  } else {
    const t = !totalRaw || totalRaw === 'pending' ? 'pending' : Number(totalRaw);
    const c = !caughtRaw || caughtRaw === 'pending' ? 'pending' : Number(caughtRaw);
    if (typeof t === 'number' && typeof c === 'number' && c > t) {
      showToast('Caught mutants cannot exceed total mutants.', 'error');
      return;
    }
    state.project.mutation_testing = {
      ...state.project.mutation_testing,
      mutants_total: Number.isNaN(t) ? 'pending' : t,
      mutants_caught: Number.isNaN(c) ? 'pending' : c,
      notes
    };
    recomputeStaticMetrics();
    saveStaticDraft();
    renderAll();
    document.getElementById('mutation-form').hidden = true;
    showToast('Mutation results updated in browser draft.', 'info');
  }
}

async function handleAddManualFix(e) {
  e.preventDefault();
  const payload = {
    task_id: document.getElementById('manual-task-input').value.trim(),
    status: document.getElementById('manual-status-input').value,
    failure_case: document.getElementById('manual-failure-input').value.trim(),
    fix_applied: document.getElementById('manual-fix-input').value.trim()
  };
  if (state.mode === 'server') {
    try {
      await apiRequest('/api/manual-fixes', { method: 'POST', body: JSON.stringify(payload) });
      await reloadFromServer();
      document.getElementById('manual-fix-form').reset();
      document.getElementById('manual-fix-form').hidden = true;
      showToast('Logged MANUAL fix entry.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  } else {
    if (!Array.isArray(state.project.manual_fixes)) state.project.manual_fixes = [];
    state.project.manual_fixes.push({
      id: `MANUAL-${String(state.project.manual_fixes.length + 1).padStart(2, '0')}`,
      label: 'MANUAL',
      ...payload
    });
    saveStaticDraft();
    renderAll();
    document.getElementById('manual-fix-form').reset();
    document.getElementById('manual-fix-form').hidden = true;
    showToast('Logged MANUAL fix in browser draft.', 'info');
  }
}

async function deleteManualFix(id) {
  if (state.mode === 'server') {
    try {
      await apiRequest(`/api/manual-fixes/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await reloadFromServer();
      showToast(`Removed ${id}.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  } else {
    state.project.manual_fixes = (state.project.manual_fixes || []).filter((m) => m.id !== id);
    saveStaticDraft();
    renderAll();
  }
}

// --- Demo URL ---
async function handleSaveDemoUrl(e) {
  e.preventDefault();
  const url = document.getElementById('demo-url-input').value.trim();
  if (state.mode === 'server') {
    try {
      await apiRequest('/api/project', {
        method: 'PUT',
        body: JSON.stringify({ demo_video_url: url })
      });
      await reloadFromServer();
      document.getElementById('demo-url-form').hidden = true;
      showToast('Demo video URL saved.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  } else {
    state.project.demo_video_url = url;
    saveStaticDraft();
    renderDemo();
    document.getElementById('demo-url-form').hidden = true;
    showToast('Demo URL updated in browser draft.', 'info');
  }
}

// --- Auth Modal ---
function openAuthModal() {
  if (state.mode !== 'server') return;
  const { authEnabled, authenticated } = state.auth;
  const desc = document.getElementById('auth-modal-desc');
  const loginForm = document.getElementById('auth-login-form');
  const setupForm = document.getElementById('auth-setup-form');
  const currentWrap = document.getElementById('auth-current-wrap');
  const disableBtn = document.getElementById('auth-disable-btn');
  const logoutBtn = document.getElementById('auth-logout-btn');

  if (authEnabled && !authenticated) {
    desc.textContent = 'Workspace mutations and CLI executions are protected by a local scrypt-hashed passcode.';
    loginForm.hidden = false;
    setupForm.hidden = true;
  } else if (authEnabled && authenticated) {
    desc.textContent = 'Workspace is currently unlocked. You can change, disable, or lock the passcode session below.';
    loginForm.hidden = true;
    setupForm.hidden = false;
    currentWrap.hidden = false;
    disableBtn.hidden = false;
    logoutBtn.hidden = false;
  } else {
    desc.textContent = 'Optional local security: set a passcode (stored hashed with scrypt, HttpOnly cookie session) to protect mutations.';
    loginForm.hidden = true;
    setupForm.hidden = false;
    currentWrap.hidden = true;
    disableBtn.hidden = true;
    logoutBtn.hidden = true;
  }

  document.getElementById('auth-modal-backdrop').hidden = false;
}

// --- JSON Export / Import ---
function downloadJsonFile(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function handleDownloadBundle() {
  downloadJsonFile('project.json', state.project);
  window.setTimeout(() => downloadJsonFile('tasks.json', state.tasksDoc), 200);
  showToast('Downloaded project.json and tasks.json.', 'success');
}

function handleImportJsonFile(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (Array.isArray(parsed.tasks)) {
        state.tasksDoc = parsed;
        state.tasks = parsed.tasks;
        if (state.mode === 'server') {
          for (const t of state.tasks) {
            await apiRequest(`/api/tasks/${encodeURIComponent(t.id)}`, {
              method: 'PUT',
              body: JSON.stringify(t)
            }).catch(async () => {
              await apiRequest('/api/tasks', { method: 'POST', body: JSON.stringify(t) });
            });
          }
          await reloadFromServer();
        } else {
          recomputeStaticMetrics();
          saveStaticDraft();
          renderAll();
        }
        showToast(`Imported tasks from ${file.name}.`, 'success');
      } else if (parsed.team || parsed.target_repo) {
        if (state.mode === 'server') {
          await apiRequest('/api/project', { method: 'PUT', body: JSON.stringify(parsed) });
          await reloadFromServer();
        } else {
          state.project = parsed;
          recomputeStaticMetrics();
          saveStaticDraft();
          renderAll();
        }
        showToast(`Imported project config from ${file.name}.`, 'success');
      } else {
        throw new Error('Unrecognized JSON schema (expected project.json or tasks.json).');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  };
  reader.readAsText(file);
}

async function reloadFromServer() {
  if (state.mode !== 'server') return;
  const payload = await apiRequest('/api/data');
  state.project = payload.project;
  state.tasksDoc = payload.tasksDoc;
  state.tasks = payload.tasksDoc.tasks || [];
  state.exportedTasks = payload.exportedTasks || {};
  state.logFiles = payload.logFiles || [];
  renderAll();
}

function connectSse() {
  if (state.mode !== 'server' || typeof EventSource === 'undefined') return;
  const es = new EventSource('/api/events');
  state.eventSource = es;

  es.addEventListener('data-updated', () => {
    reloadFromServer().catch(() => {});
  });

  es.addEventListener('harbor-log', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.taskId === state.activeTaskId) {
      const box = document.getElementById('harbor-live-console');
      box.hidden = false;
      box.textContent += msg.chunk;
      box.scrollTop = box.scrollHeight;
    }
  });

  es.addEventListener('harbor-done', (ev) => {
    const msg = JSON.parse(ev.data);
    showToast(
      `Harbor ${msg.agent} finished for ${msg.taskId} (exit=${msg.exitCode}, reward=${msg.parsedReward ?? 'unparsed'})`,
      msg.exitCode === 0 ? 'success' : 'error'
    );
    reloadFromServer().catch(() => {});
  });
}

function wireEvents() {
  // Task modal
  document.getElementById('detail-close-btn').addEventListener('click', () => closeBackdrop('task-detail-backdrop'));
  document.getElementById('tab-inspect-btn').addEventListener('click', () => setTaskModalTab('inspect'));
  document.getElementById('tab-edit-btn').addEventListener('click', () => setTaskModalTab('edit'));
  document.getElementById('detail-edit-tab').addEventListener('submit', handleSaveTask);
  document.getElementById('export-task-pkg-btn').addEventListener('click', handleExportTaskPackage);
  document.getElementById('run-harbor-nop-btn').addEventListener('click', () => handleRunHarbor('nop'));
  document.getElementById('run-harbor-oracle-btn').addEventListener('click', () => handleRunHarbor('oracle'));
  document.getElementById('delete-task-btn').addEventListener('click', handleDeleteTask);
  document.getElementById('add-task-btn').addEventListener('click', (e) => openNewTaskModal(e.currentTarget));

  // Filter & search
  document.querySelectorAll('.pill-btn[data-status-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pill-btn[data-status-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.statusFilter = btn.dataset.statusFilter;
      renderTaskGallery();
    });
  });
  document.getElementById('task-search-input').addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderTaskGallery();
  });

  // Project modal
  document.getElementById('open-project-modal-btn').addEventListener('click', (e) => openProjectModal(e.currentTarget));
  document.getElementById('hero-pin-commit-btn').addEventListener('click', (e) => openProjectModal(e.currentTarget));
  document.getElementById('edit-pipeline-btn').addEventListener('click', (e) => openProjectModal(e.currentTarget));
  document.getElementById('edit-technical-btn').addEventListener('click', (e) => openProjectModal(e.currentTarget));
  document.getElementById('project-modal-close-btn').addEventListener('click', () => closeBackdrop('project-modal-backdrop'));
  document.getElementById('project-modal-cancel-btn').addEventListener('click', () => closeBackdrop('project-modal-backdrop'));
  document.getElementById('project-config-form').addEventListener('submit', handleSaveProject);
  document.getElementById('inspect-git-btn').addEventListener('click', handleInspectGit);
  document.getElementById('clone-repo-btn').addEventListener('click', handleCloneRepo);
  document.getElementById('cfg-repo-preset').addEventListener('change', (e) => {
    const preset = ALLOWED_REPO_PRESETS[e.target.value];
    if (preset) {
      document.getElementById('cfg-repo-name').value = e.target.value;
      document.getElementById('cfg-repo-lang').value = preset.language;
      document.getElementById('cfg-repo-runner').value = preset.test_runner;
    }
  });

  // Studio modal & inline validator
  document.getElementById('open-studio-modal-btn').addEventListener('click', (e) => openStudioModal(e.currentTarget));
  document.getElementById('studio-modal-close-btn').addEventListener('click', () => closeBackdrop('studio-modal-backdrop'));
  document.getElementById('refresh-env-btn').addEventListener('click', refreshEnvironment);
  document.getElementById('studio-validate-btn').addEventListener('click', () => runValidator('studio-validate-terminal'));
  document.getElementById('run-validate-inline-btn').addEventListener('click', () => runValidator('inline-validate-output'));
  document.getElementById('log-upload-form').addEventListener('submit', handleLogUpload);
  document.getElementById('log-file-input').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      document.getElementById('log-content-input').value = String(reader.result || '');
    };
    reader.readAsText(file);
  });

  // Mutation & manual fixes
  document.getElementById('toggle-mutation-form-btn').addEventListener('click', () => {
    const f = document.getElementById('mutation-form');
    f.hidden = !f.hidden;
    if (!f.hidden) {
      const m = state.project.mutation_testing || {};
      document.getElementById('mut-total-input').value = m.mutants_total ?? 'pending';
      document.getElementById('mut-caught-input').value = m.mutants_caught ?? 'pending';
      document.getElementById('mut-notes-input').value = m.notes || '';
    }
  });
  document.getElementById('cancel-mutation-btn').addEventListener('click', () => {
    document.getElementById('mutation-form').hidden = true;
  });
  document.getElementById('mutation-form').addEventListener('submit', handleSaveMutation);

  document.getElementById('toggle-manual-form-btn').addEventListener('click', () => {
    const f = document.getElementById('manual-fix-form');
    f.hidden = !f.hidden;
  });
  document.getElementById('cancel-manual-btn').addEventListener('click', () => {
    document.getElementById('manual-fix-form').hidden = true;
  });
  document.getElementById('manual-fix-form').addEventListener('submit', handleAddManualFix);

  // Demo URL form
  document.getElementById('toggle-demo-form-btn').addEventListener('click', () => {
    const f = document.getElementById('demo-url-form');
    f.hidden = !f.hidden;
    if (!f.hidden) {
      document.getElementById('demo-url-input').value = state.project.demo_video_url || DEMO_VIDEO_URL || '';
    }
  });
  document.getElementById('cancel-demo-btn').addEventListener('click', () => {
    document.getElementById('demo-url-form').hidden = true;
  });
  document.getElementById('demo-url-form').addEventListener('submit', handleSaveDemoUrl);

  // Auth modal
  document.getElementById('open-auth-modal-btn').addEventListener('click', openAuthModal);
  document.getElementById('auth-modal-close-btn').addEventListener('click', () => closeBackdrop('auth-modal-backdrop'));
  document.getElementById('auth-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ passcode: document.getElementById('auth-login-passcode').value })
      });
      document.getElementById('auth-login-passcode').value = '';
      await refreshAuthStatus();
      closeBackdrop('auth-modal-backdrop');
      showToast('Workspace unlocked.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
  document.getElementById('auth-setup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/setup', {
        method: 'POST',
        body: JSON.stringify({
          currentPasscode: document.getElementById('auth-current-passcode').value,
          newPasscode: document.getElementById('auth-new-passcode').value
        })
      });
      document.getElementById('auth-current-passcode').value = '';
      document.getElementById('auth-new-passcode').value = '';
      await refreshAuthStatus();
      closeBackdrop('auth-modal-backdrop');
      showToast('Passcode protection saved.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
  document.getElementById('auth-disable-btn').addEventListener('click', async () => {
    try {
      await apiRequest('/api/auth/setup', {
        method: 'POST',
        body: JSON.stringify({
          currentPasscode: document.getElementById('auth-current-passcode').value,
          disable: true
        })
      });
      document.getElementById('auth-current-passcode').value = '';
      await refreshAuthStatus();
      closeBackdrop('auth-modal-backdrop');
      showToast('Passcode lock disabled.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
  document.getElementById('auth-logout-btn').addEventListener('click', async () => {
    await apiRequest('/api/auth/logout', { method: 'POST', body: '{}' });
    await refreshAuthStatus();
    closeBackdrop('auth-modal-backdrop');
    showToast('Workspace locked.', 'info');
  });

  // Export / Import JSON
  document.getElementById('export-json-btn').addEventListener('click', handleDownloadBundle);
  document.getElementById('import-json-input').addEventListener('change', handleImportJsonFile);

  // Backdrop click & Escape key
  ['task-detail-backdrop', 'project-modal-backdrop', 'studio-modal-backdrop', 'auth-modal-backdrop'].forEach((id) => {
    const bd = document.getElementById(id);
    bd.addEventListener('click', (e) => {
      if (e.target === bd) closeBackdrop(id);
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      endGuidedTour();
      hideHoverTooltip();
      ['task-detail-backdrop', 'project-modal-backdrop', 'studio-modal-backdrop', 'auth-modal-backdrop'].forEach(
        closeBackdrop
      );
    }
  });

  setupTourHoverTab();
}

// --- Hover Tour Tab, Guided Spotlight & Element Inspector ---
function clearTourHighlight() {
  if (state.highlightedEl) {
    state.highlightedEl.classList.remove('tour-highlight');
    state.highlightedEl = null;
  }
}

function highlightElement(selector) {
  clearTourHighlight();
  const target = typeof selector === 'string' ? document.querySelector(selector) : selector;
  if (!target) return null;
  target.classList.add('tour-highlight');
  state.highlightedEl = target;
  return target;
}

function showTourStep(idx) {
  if (idx < 0 || idx >= TOUR_STEPS.length) {
    endGuidedTour();
    return;
  }
  state.tourIndex = idx;
  const step = TOUR_STEPS[idx];
  const target = highlightElement(step.selector);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  document.getElementById('spotlight-step-badge').textContent = `Step ${idx + 1} / ${TOUR_STEPS.length}`;
  document.getElementById('spotlight-title').textContent = step.title;
  document.getElementById('spotlight-desc').textContent = step.desc;
  document.getElementById('spotlight-how').textContent = `How to use: ${step.how}`;
  document.getElementById('spotlight-prev-btn').disabled = idx === 0;
  document.getElementById('spotlight-next-btn').textContent = idx === TOUR_STEPS.length - 1 ? 'Finish' : 'Next →';
  document.getElementById('tour-spotlight-card').hidden = false;

  document.querySelectorAll('.tour-element-btn').forEach((btn, i) => {
    btn.classList.toggle('active', i === idx);
  });
}

function endGuidedTour() {
  state.tourIndex = -1;
  const card = document.getElementById('tour-spotlight-card');
  if (card) card.hidden = true;
  clearTourHighlight();
  document.querySelectorAll('.tour-element-btn').forEach((btn) => btn.classList.remove('active'));
}

function hideHoverTooltip() {
  const tip = document.getElementById('hover-inspector-tooltip');
  if (tip) tip.hidden = true;
}

function findHoverHint(target) {
  if (!target || target.closest('#tour-hover-dock') || target.closest('#tour-spotlight-card')) return null;
  for (const h of HOVER_ELEMENT_HINTS) {
    const matched = target.closest(h.selector);
    if (matched) return { el: matched, title: h.title, desc: h.desc };
  }
  for (const s of TOUR_STEPS) {
    const matched = target.closest(s.selector);
    if (matched) return { el: matched, title: s.title, desc: `${s.desc} (${s.how})` };
  }
  return null;
}

function setupTourHoverTab() {
  const dock = document.getElementById('tour-hover-dock');
  const trigger = document.getElementById('tour-tab-trigger');
  const pinBtn = document.getElementById('tour-panel-pin-btn');
  const list = document.getElementById('tour-elements-list');
  const detailTitle = document.getElementById('tour-hover-detail-title');
  const detailDesc = document.getElementById('tour-hover-detail-desc');
  const inspectBtn = document.getElementById('toggle-hover-inspect-btn');

  list.innerHTML = '';
  TOUR_STEPS.forEach((step, idx) => {
    const li = el('li', '');
    const btn = el('button', 'tour-element-btn');
    btn.type = 'button';
    btn.appendChild(el('span', '', step.title));
    btn.appendChild(el('span', 'tour-element-tag', step.tag));

    const previewStep = () => {
      detailTitle.textContent = step.title;
      detailDesc.textContent = `${step.desc} — ${step.how}`;
      highlightElement(step.selector);
    };

    btn.addEventListener('mouseenter', previewStep);
    btn.addEventListener('focus', previewStep);
    btn.addEventListener('click', () => showTourStep(idx));
    li.appendChild(btn);
    list.appendChild(li);
  });

  dock.addEventListener('mouseleave', () => {
    if (state.tourIndex === -1 && !state.hoverInspectEnabled) {
      clearTourHighlight();
    }
  });

  trigger.addEventListener('click', () => {
    const open = dock.classList.toggle('is-open');
    trigger.setAttribute('aria-expanded', String(open));
  });

  pinBtn.addEventListener('click', () => {
    const pinned = dock.classList.toggle('is-open');
    pinBtn.setAttribute('aria-pressed', String(pinned));
    pinBtn.textContent = pinned ? 'Pinned' : 'Pin';
  });

  document.getElementById('start-guided-tour-btn').addEventListener('click', () => showTourStep(0));
  document.getElementById('spotlight-prev-btn').addEventListener('click', () => showTourStep(state.tourIndex - 1));
  document.getElementById('spotlight-next-btn').addEventListener('click', () => {
    if (state.tourIndex >= TOUR_STEPS.length - 1) endGuidedTour();
    else showTourStep(state.tourIndex + 1);
  });
  document.getElementById('spotlight-close-btn').addEventListener('click', endGuidedTour);

  inspectBtn.addEventListener('click', () => {
    state.hoverInspectEnabled = !state.hoverInspectEnabled;
    inspectBtn.setAttribute('aria-pressed', String(state.hoverInspectEnabled));
    inspectBtn.textContent = state.hoverInspectEnabled ? 'Inspect on Hover: On' : 'Inspect on Hover: Off';
    inspectBtn.classList.toggle('btn-primary', state.hoverInspectEnabled);
    if (!state.hoverInspectEnabled) {
      hideHoverTooltip();
      if (state.tourIndex === -1) clearTourHighlight();
    } else {
      showToast('Hover over any website element to see its explanation.', 'info');
    }
  });

  document.addEventListener('mousemove', (e) => {
    if (!state.hoverInspectEnabled) return;
    const hit = findHoverHint(e.target);
    const tip = document.getElementById('hover-inspector-tooltip');
    if (!hit) {
      hideHoverTooltip();
      if (state.tourIndex === -1) clearTourHighlight();
      return;
    }
    highlightElement(hit.el);
    document.getElementById('hover-tip-title').textContent = hit.title;
    document.getElementById('hover-tip-desc').textContent = hit.desc;
    tip.hidden = false;
    const x = Math.min(e.clientX + 14, window.innerWidth - 316);
    const y = Math.min(e.clientY + 14, window.innerHeight - 130);
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, y)}px`;
  });
}

async function init() {
  wireEvents();
  try {
    await loadInitialData();
    await refreshAuthStatus();
    renderAll();
    connectSse();
  } catch (err) {
    const banner = document.getElementById('data-notice');
    if (banner) {
      banner.hidden = false;
      banner.textContent = `Unable to load project/task data: ${err.message}`;
    }
  }
}

document.addEventListener('DOMContentLoaded', init);
