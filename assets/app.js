(() => {
  'use strict';
  const BASE_PATH = '/teamflow';
  const API = `${BASE_PATH}/api`;
  const DEMO_EMAIL = 'demo@nevenbubnjar.dev';
  const DEMO_PASSWORD = 'TeamFlowDemo2026!';
  const isDemoUser = () => state.user?.email === DEMO_EMAIL;
  const statuses = [
    { id: 'TODO', title: 'To do', tone: 'gray' },
    { id: 'IN_PROGRESS', title: 'In progress', tone: 'blue' },
    { id: 'REVIEW', title: 'In review', tone: 'amber' },
    { id: 'DONE', title: 'Done', tone: 'green' },
  ];
  const priorities = [
    { id: 'LOW', title: 'Low' }, { id: 'MEDIUM', title: 'Medium' },
    { id: 'HIGH', title: 'High' }, { id: 'URGENT', title: 'Urgent' },
  ];
  const roleLabels = { OWNER: 'Owner', ADMIN: 'Administrator', MEMBER: 'Member' };
  const state = { user: null, dashboard: null, project: null, projectId: '', role: 'MEMBER', page: 'dashboard', view: 'board', search: '', authMode: 'login', setupRequired: false, modal: null, task: null, comments: [], toastTimer: null };
  const $ = (selector, root = document) => root.querySelector(selector);
  const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const initials = (name = '') => name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'U';
  const dateLabel = (value) => value ? new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' }).format(new Date(value)) : 'No due date';
  const relativeDate = () => new Intl.DateTimeFormat('en-US', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const userAvatar = (user, small = false) => `<span class="avatar ${small ? 'avatar-small' : ''}" title="${escapeHtml(user.name)}">${escapeHtml(initials(user.name))}</span>`;
  const statusLabel = (id) => statuses.find((item) => item.id === id)?.title ?? id;
  const priorityBadge = (id) => `<span class="priority-badge priority-${String(id).toLowerCase()}"><i></i>${priorities.find((item) => item.id === id)?.title ?? id}</span>`;

  async function api(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      credentials: 'same-origin',
      ...options,
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    });
    if (response.status === 204) return null;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  }
  const json = (body) => JSON.stringify(body);
  function notify(message, error = false) {
    const host = $('#toast-root');
    host.innerHTML = `<div class="toast ${error ? 'toast-error' : ''}"><span>${error ? '!' : '✓'}</span>${escapeHtml(message)}<button data-action="dismiss-toast" aria-label="Close">×</button></div>`;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { host.innerHTML = ''; }, 4500);
  }
  async function loadDashboard() {
    state.dashboard = await api('/dashboard');
    if (state.projectId && !state.dashboard.projects.some((project) => project.id === state.projectId)) {
      state.projectId = ''; state.project = null; state.page = 'dashboard';
    }
  }
  async function loadProject(id = state.projectId) {
    if (!id) { state.project = null; return; }
    const data = await api(`/projects/${encodeURIComponent(id)}`);
    state.project = data.project; state.role = data.role;
  }
  async function refresh() {
    await loadDashboard();
    if (state.projectId) await loadProject();
    render();
  }
  function showAuth() {
    const registering = state.authMode === 'register';
    $('#root').innerHTML = `<div class="auth-screen"><section class="auth-left"><a class="brand auth-brand" href="#"><span class="brand-mark">T</span><span>team<span>flow</span></span></a><div class="auth-hero"><div class="auth-eyebrow"><span></span> TEAMWORK, IN FLOW</div><h1>Big plans.<br><em>Clear steps.</em></h1><p>Projects, tasks, and your team — all connected in one place. Less switching. More meaningful progress.</p><div class="auth-preview"><div class="preview-top"><span>THIS WEEK</span><span>TEAM OVERVIEW · ✳</span></div><div class="preview-bars">${[68, 38, 84, 55, 96, 63, 77].map((height) => `<i style="height:${height}%"></i>`).join('')}</div><div class="preview-bottom"><span><b></b> Ready to work together</span><strong>TEAMFLOW</strong></div></div></div><div class="auth-footer">© ${new Date().getFullYear()} TEAMFLOW <span>FOR TEAMS THAT BUILD</span></div></section><section class="auth-right"><div class="auth-card"><div class="auth-card-icon">✳</div><p class="panel-kicker">WELCOME TO TEAMFLOW</p><h2>${registering ? 'Create your account' : 'Sign in to your workspace'}</h2><p class="auth-sub">${registering ? 'Get your team organized.' : 'Pick up where your team left off.'}</p><form id="auth-form">${registering ? '<label>Full name<input name="name" placeholder="Neven Bubnjar" autocomplete="name" minlength="2" required></label>' : ''}<label>Email address<input type="email" name="email" placeholder="admin@nevenbubnjar.dev" autocomplete="email" required></label><label>Password<input type="password" name="password" placeholder="At least 8 characters" autocomplete="${registering ? 'new-password' : 'current-password'}" minlength="8" required></label>${registering && state.setupRequired ? '<label>Private setup key<input name="setupKey" placeholder="Key from api/config.php" autocomplete="off" required><small>Enter the setup key you added to api/config.php.</small></label>' : ''}<p class="auth-error" id="auth-error"></p><button class="button-primary auth-submit" type="submit">${registering ? 'Create account' : 'Sign in'} <span>→</span></button></form><div class="demo-access"><span class="demo-kicker">PUBLIC DEMO ACCOUNT</span><strong>Explore TeamFlow without registering</strong><p>Email: <code>${DEMO_EMAIL}</code><br>Password: <code>${DEMO_PASSWORD}</code></p><button type="button" class="button-outline" data-action="use-demo-account">Fill demo login</button><small>Shared demo workspace · read-only access</small></div><div class="auth-switch">${registering ? 'Already have an account?' : 'New to TeamFlow?'} <button data-action="toggle-auth">${registering ? 'Sign in' : 'Create an account'}</button></div><div class="auth-security">🔒 Your data is protected with a secure session</div></div><div class="auth-right-foot"><span>PRIVACY</span><span>TERMS OF USE</span><span>© ${new Date().getFullYear()} TEAMFLOW</span></div></section></div>`;
  }
  function statCard(label, value, icon, hint, tone) {
    return `<article class="stat-card"><span class="stat-icon ${tone}">${icon}</span><div class="stat-main"><small>${label}</small><strong>${value}</strong><span>${hint}</span></div><div class="sparkline ${tone}">${[40, 68, 51, 75, 46, 88, 65, 100, 74, 90].map((height) => `<i style="height:${height}%"></i>`).join('')}</div></article>`;
  }
  function projectCard(project) {
    const done = project.tasks.filter((task) => task.status === 'DONE').length;
    const percent = project.tasks.length ? Math.round(done / project.tasks.length * 100) : 0;
    return `<button class="project-card" data-action="open-project" data-id="${project.id}"><div class="project-card-top"><span class="project-icon" style="background:${project.color}18;color:${project.color}">▣</span><span>•••</span></div><h3>${escapeHtml(project.name)}</h3><p>${escapeHtml(project.description || 'No project description')}</p><div class="progress-meta"><span>${done} of ${project.tasks.length} tasks</span><span>${percent}%</span></div><div class="progress-track"><i style="width:${percent}%;background:${project.color}"></i></div><div class="project-card-footer"><div class="avatar-stack">${project.members.slice(0, 3).map((member) => userAvatar(member.user, true)).join('')}</div><span>▤ ${project.tasks.length} tasks</span></div></button>`;
  }
  function dashboardPage() {
    const projects = state.dashboard.projects;
    const tasks = projects.flatMap((project) => project.tasks.map((task) => ({ ...task, projectName: project.name, projectColor: project.color })));
    const due = tasks.filter((task) => task.status !== 'DONE' && task.dueDate).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)).slice(0, 5);
    const total = state.dashboard.stats.activeTasks + state.dashboard.stats.completedTasks;
    const donePercent = total ? Math.round(state.dashboard.stats.completedTasks / total * 100) : 0;
    return `<section class="dashboard-page"><div class="page-heading"><div><div class="eyebrow-line">${escapeHtml(relativeDate())} <span class="slash">/</span> WORKSPACE OVERVIEW</div><h1>Welcome, ${escapeHtml(state.user.name.split(' ')[0])} <span class="wave">✳</span></h1><p>Here’s what’s happening with your team today.</p></div><button class="button-primary" data-action="new-project">＋ New project</button></div><div class="stats-grid">${statCard('Active projects', state.dashboard.stats.projects, '▣', 'in your workspace', 'violet')}${statCard('Open tasks', state.dashboard.stats.activeTasks, '▤', 'across your teams', 'blue')}${statCard('Completed tasks', state.dashboard.stats.completedTasks, '✓', 'completed in total', 'green')}${statCard('Overdue', state.dashboard.stats.overdueTasks, '◷', 'needs attention', 'amber')}</div><div class="dashboard-grid"><div class="panel project-panel"><div class="panel-heading"><div><span class="panel-kicker">YOUR WORKSPACE</span><h2>Projects <span class="count-bubble">${projects.length}</span></h2></div><button class="subtle-link" data-action="new-project">New project →</button></div>${projects.length ? `<div class="project-cards">${projects.slice(0, 6).map(projectCard).join('')}</div>` : `<div class="empty-state"><span>▣</span><h3>Your first project starts here</h3><p>Create a project and invite your team to organize work together.</p><button class="button-primary" data-action="new-project">＋ Create project</button><button class="button-outline" data-action="load-demo">✦ Load demo data</button><small>Creates 3 sample projects and 12 tasks in your workspace.</small></div>`}</div><div class="panel progress-panel"><div class="panel-heading"><div><span class="panel-kicker">TEAM PERFORMANCE</span><h2>Progress</h2></div></div><div class="donut-wrap"><div class="donut" style="background:conic-gradient(#7667f5 ${donePercent}%,#ececf4 0)"><div class="donut-center"><strong>${donePercent}%</strong><small>complete</small></div></div></div><div class="chart-legend"><span><i class="legend-dot violet"></i>Completed tasks<b>${state.dashboard.stats.completedTasks}</b></span><span><i class="legend-dot pale"></i>Active tasks<b>${state.dashboard.stats.activeTasks}</b></span></div><div class="chart-foot">✳ Progress across all projects</div></div><div class="panel due-panel"><div class="panel-heading"><div><span class="panel-kicker">PLANNING</span><h2>Upcoming deadlines</h2></div></div>${due.length ? `<div class="due-list">${due.map((task) => `<button class="due-row" data-action="open-task" data-id="${task.id}" data-project="${task.projectId}"><span class="due-date">▦<b>${dateLabel(task.dueDate)}</b></span><span class="due-info"><strong>${escapeHtml(task.title)}</strong><small><i style="background:${task.projectColor}"></i>${escapeHtml(task.projectName)}</small></span>${priorityBadge(task.priority)}</button>`).join('')}</div>` : '<div class="no-deadlines"><span>▦</span><b>No upcoming deadlines</b><span>Add due dates to tasks to see them here.</span></div>'}</div><div class="panel activity-panel"><div class="panel-heading"><div><span class="panel-kicker">WORKLOAD OVERVIEW</span><h2>Task distribution</h2></div><span class="week-label">${tasks.length} TOTAL</span></div><div class="status-chart">${statuses.map((status) => { const count = tasks.filter((task) => task.status === status.id).length; const percent = tasks.length ? Math.round(count / tasks.length * 100) : 0; return `<div class="status-chart-row"><span class="column-dot ${status.tone}"></span><span class="status-chart-label">${status.title}</span><div class="status-chart-track"><i class="${status.tone}" style="width:${percent}%"></i></div><b>${count}</b></div>`; }).join('')}</div><div class="activity-foot"><span><i class="legend-dot violet"></i>Tasks across all projects</span><b>Live status</b></div></div></div></section>`;
  }
  function taskCard(task) {
    return `<article class="task-card" draggable="true" data-task-id="${task.id}"><div class="task-card-top"><span class="task-kind"><span class="kind-square"></span> TASK-${task.id.slice(-4).toUpperCase()}</span><button data-action="open-task" data-id="${task.id}" data-project="${task.projectId}">•••</button></div><h3>${escapeHtml(task.title)}</h3>${task.description ? `<p>${escapeHtml(task.description)}</p>` : ''}<div class="task-labels">${priorityBadge(task.priority)}${task.dueDate ? `<span class="task-due">▦ ${dateLabel(task.dueDate)}</span>` : ''}</div><div class="task-card-bottom"><div class="task-card-meta"><span>◉ ${task._count?.comments ?? 0}</span><span>${task.status === 'DONE' ? '✓ Done' : '↗ In progress'}</span></div>${task.assignee ? userAvatar(task.assignee, true) : '<span class="unassigned-avatar">?</span>'}</div></article>`;
  }
  function taskList(tasks) {
    return `<div class="table-wrap"><table class="task-table"><thead><tr><th>TASK</th><th>STATUS</th><th>PRIORITY</th><th>ASSIGNEE</th><th>DUE DATE</th></tr></thead><tbody>${tasks.map((task) => `<tr data-action="open-task" data-id="${task.id}" data-project="${task.projectId}"><td><span class="table-task-icon">✓</span><strong>${escapeHtml(task.title)}</strong></td><td><select class="status-select" data-task-status="${task.id}">${statuses.map((item) => `<option value="${item.id}" ${item.id === task.status ? 'selected' : ''}>${item.title}</option>`).join('')}</select></td><td>${priorityBadge(task.priority)}</td><td>${escapeHtml(task.assignee?.name ?? '—')}</td><td>${dateLabel(task.dueDate)}</td></tr>`).join('')}</tbody></table>${tasks.length ? '' : '<p class="list-empty">This project has no tasks yet.</p>'}</div>`;
  }
  function projectPage() {
    const project = state.project;
    const tasks = project.tasks;
    const canManage = state.role !== 'MEMBER' && !isDemoUser();
    return `<section class="project-page"><div class="page-heading project-page-heading"><div><div class="eyebrow-line"><span class="project-dot large" style="background:${project.color}"></span> PROJECT WORKSPACE <span class="slash">/</span> ${roleLabels[state.role] || 'Member'}</div><h1>${escapeHtml(project.name)}</h1><p>${escapeHtml(project.description || 'No project description yet.')}</p></div><div class="page-actions"><button class="button-outline" data-action="members">♧ Members <span class="member-count">${project.members.length}</span></button>${canManage ? '<button class="button-icon" data-action="project-settings">•••</button>' : ''}<button class="button-primary" data-action="new-task">＋ New task</button></div></div><div class="project-toolbar"><div class="board-tabs"><button class="${state.view === 'board' ? 'tab-active' : ''}" data-action="view-board">▦ Board</button><button class="${state.view === 'list' ? 'tab-active' : ''}" data-action="view-list">☷ List</button></div><div class="toolbar-right"><span class="updated-label">● Updated just now</span><div class="avatar-stack">${project.members.slice(0, 4).map((member) => userAvatar(member.user, true)).join('')}</div><button class="button-outline compact" data-action="members">＋ Invite</button></div></div>${state.view === 'board' ? `<div class="kanban-board">${statuses.map((status) => { const items = tasks.filter((task) => task.status === status.id); return `<div class="kanban-column" data-drop-status="${status.id}"><div class="column-heading"><div class="column-title"><i class="column-dot ${status.tone}"></i><strong>${status.title}</strong><span>${items.length}</span></div><button data-action="new-task">＋</button></div><div class="task-stack">${items.map(taskCard).join('') || '<div class="column-empty">Drop a task here</div>'}</div></div>`; }).join('')}</div>` : taskList(tasks)}</section>`;
  }
  function render() {
    if (!state.user) { showAuth(); return; }
    const projects = state.dashboard?.projects ?? [];
    const active = state.project && state.page === 'project';
    const pageTitle = active ? state.project.name : state.page === 'my-tasks' ? 'My tasks' : 'Overview';
    const myTasks = projects.flatMap((project) => project.tasks).filter((task) => task.assigneeId === state.user.id);
    const filtered = projects.filter((project) => project.name.toLowerCase().includes(state.search.toLowerCase()));
    $('#root').innerHTML = `<div class="app-shell"><aside class="sidebar" id="sidebar"><a class="brand" href="#"><span class="brand-mark">T</span><span>team<span>flow</span></span><b>✳</b></a><button class="workspace-switch"><span class="workspace-icon">N</span><span class="workspace-label"><small>WORKSPACE</small><strong>${escapeHtml(state.user.name)}</strong></span><span>⌄</span></button><div class="side-label">WORKSPACE</div><nav class="main-nav"><button class="nav-item ${state.page === 'dashboard' ? 'active' : ''}" data-action="dashboard">▦ Overview</button><button class="nav-item ${state.page === 'my-tasks' ? 'active' : ''}" data-action="my-tasks">☷ My tasks <span class="nav-count">${myTasks.filter((task) => task.status !== 'DONE').length}</span></button></nav><div class="side-project-head"><span class="side-label">MY PROJECTS</span><button data-action="new-project">＋</button></div><div class="project-nav">${filtered.map((project) => `<button class="project-nav-item ${project.id === state.projectId ? 'selected' : ''}" data-action="open-project" data-id="${project.id}"><span class="project-dot" style="background:${project.color}"></span><span class="project-nav-name">${escapeHtml(project.name)}</span><span class="project-nav-count">${project.tasks.length}</span></button>`).join('') || '<p class="empty-sidebar">No projects yet</p>'}</div><div class="sidebar-bottom"><button class="nav-item" data-action="help">? Help</button><div class="profile-row">${userAvatar(state.user)}<span><b>${escapeHtml(state.user.name)}</b><small>${escapeHtml(state.user.email)}</small></span><button data-action="logout" title="Sign out">↗</button></div></div></aside><main class="main-content"><header class="topbar"><button class="mobile-menu" data-action="mobile-menu">☰</button><div class="breadcrumbs"><span>Workspace</span><span>›</span><b>${escapeHtml(pageTitle)}</b></div><div class="topbar-actions"><label class="search-box"><span>⌕</span><input id="project-search" placeholder="Search projects..." value="${escapeHtml(state.search)}"></label><span class="avatar">${escapeHtml(initials(state.user.name))}</span></div></header>${isDemoUser() ? '<div class="demo-banner">Public demo account · Read-only access</div>' : ''}${active ? projectPage() : state.page === 'my-tasks' ? `<section class="dashboard-page"><div class="page-heading"><div><div class="eyebrow-line">PERSONAL WORKSPACE / MY SCHEDULE</div><h1>My tasks</h1><p>${myTasks.filter((task) => task.status !== 'DONE').length} open tasks assigned to you.</p></div></div>${taskList(myTasks)}</section>` : dashboardPage()}</main></div>`;
    bindDragDrop();
    if (state.modal) renderModal(); else $('#modal-root').innerHTML = '';
  }
  function modalFrame(title, subtitle, body) {
    return `<div class="modal-backdrop" data-action="backdrop-close"><div class="modal ${state.modal === 'task' ? 'modal-wide' : ''}"><div class="modal-header"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div><button class="icon-button" data-action="close-modal">×</button></div>${body}</div></div>`;
  }
  function renderModal() {
    if (!state.modal) return;
    if (state.modal === 'project') {
      $('#modal-root').innerHTML = modalFrame('Create project', 'Set up a shared space for your team.', `<form class="modal-form" id="project-form"><label>Project name<input name="name" placeholder="e.g. Website redesign" minlength="2" maxlength="100" required autofocus></label><label>Description<textarea name="description" placeholder="Briefly describe the project goal…" rows="3"></textarea></label><label>Project color<div class="color-options">${['#7667F5','#4E9DFA','#27B88A','#F3A94B','#EF7188','#232A3B'].map((color, i) => `<button type="button" class="${i === 0 ? 'color-selected' : ''}" style="background:${color}" data-color="${color}"></button>`).join('')}</div></label><div class="modal-actions"><button type="button" class="button-outline" data-action="close-modal">Cancel</button><button class="button-primary">＋ Create project</button></div></form>`);
    }
    if (state.modal === 'task') {
      const members = state.project.members;
      $('#modal-root').innerHTML = modalFrame('New task', `Add a task to ${escapeHtml(state.project.name)}.`, `<form class="modal-form" id="task-form"><label>Task name<input name="title" placeholder="What needs to be done?" minlength="2" maxlength="160" required autofocus></label><label>Description<textarea name="description" placeholder="Add context or acceptance criteria…" rows="3"></textarea></label><div class="form-two"><label>Priority<select name="priority">${priorities.map((p) => `<option value="${p.id}" ${p.id === 'MEDIUM' ? 'selected' : ''}>${p.title}</option>`).join('')}</select></label><label>Status<select name="status">${statuses.map((s) => `<option value="${s.id}">${s.title}</option>`).join('')}</select></label></div><div class="form-two"><label>Due date<input name="dueDate" type="date"></label><label>Assign to<select name="assigneeId"><option value="">Unassigned</option>${members.map((m) => `<option value="${m.user.id}">${escapeHtml(m.user.name)}</option>`).join('')}</select></label></div><div class="modal-actions"><button type="button" class="button-outline" data-action="close-modal">Cancel</button><button class="button-primary">＋ Add task</button></div></form>`);
    }
    if (state.modal === 'members') {
      const members = state.project.members;
      const canManage = state.role !== 'MEMBER' && !isDemoUser();
      const list = members.map((member) => `<div class="member-row">${userAvatar(member.user)}<span class="member-details"><strong>${escapeHtml(member.user.name)}${member.user.id === state.user.id ? '<small> · you</small>' : ''}</strong><small>${escapeHtml(member.user.email)}</small></span>${member.role === 'OWNER' ? '<span class="role-pill owner-pill">Owner</span>' : canManage ? `<select class="role-select" data-member-role="${member.user.id}" ${member.role === 'ADMIN' && state.role === 'ADMIN' ? 'disabled' : ''}><option value="MEMBER" ${member.role === 'MEMBER' ? 'selected' : ''}>Member</option><option value="ADMIN" ${member.role === 'ADMIN' ? 'selected' : ''}>Admin</option></select><button class="icon-button small-danger" data-action="remove-member" data-id="${member.user.id}">×</button>` : `<span class="role-pill">${member.role === 'ADMIN' ? 'Admin' : 'Member'}</span>`}</div>`).join('');
      const invite = canManage ? `<form class="invite-form" id="invite-form"><div class="invite-head"><span class="panel-kicker">ADD AN EXISTING USER</span></div><input name="email" type="email" placeholder="name@company.com" required><select name="role"><option value="MEMBER">Member</option><option value="ADMIN">Administrator</option></select><button class="button-primary">＋ Add</button><p>The user must register for TeamFlow first.</p></form>` : '';
      $('#modal-root').innerHTML = modalFrame('Project members', 'Manage collaborators and their access.', `<div class="member-list">${list}</div>${invite}`);
    }
    if (state.modal === 'settings') {
      const p = state.project;
      $('#modal-root').innerHTML = modalFrame('Project settings', 'Manage project details and access.', `<form class="modal-form" id="settings-form"><label>Name<input name="name" value="${escapeHtml(p.name)}" minlength="2" maxlength="100" required></label><label>Description<textarea name="description" rows="3">${escapeHtml(p.description)}</textarea></label><label>Color<div class="color-options">${['#7667F5','#4E9DFA','#27B88A','#F3A94B','#EF7188','#232A3B'].map((c) => `<button type="button" class="${p.color === c ? 'color-selected' : ''}" style="background:${c}" data-color="${c}"></button>`).join('')}</div></label><div class="modal-actions modal-between">${state.role === 'OWNER' ? '<button type="button" class="danger-text" data-action="delete-project">⌫ Delete project</button>' : '<span></span>'}<button type="button" class="button-outline" data-action="close-modal">Cancel</button><button class="button-primary">Save changes</button></div></form>`);
    }
    if (state.modal === 'task-detail') {
      const task = state.task; const members = state.project.members;
      const commentList = state.comments.map((comment) => `<div class="comment-item">${userAvatar(comment.author, true)}<div><div class="comment-meta"><strong>${escapeHtml(comment.author.name)}</strong><time>${new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(comment.createdAt))}</time>${comment.author.id === state.user.id || state.role !== 'MEMBER' ? `<button data-action="delete-comment" data-id="${comment.id}">×</button>` : ''}</div><p>${escapeHtml(comment.body)}</p></div></div>`).join('');
      const canDelete = task.creatorId === state.user.id || state.role !== 'MEMBER';
      $('#modal-root').innerHTML = modalFrame('Task details', escapeHtml(state.project.name), `<div class="task-detail"><div class="task-detail-main"><div class="task-kind"><span class="kind-square"></span> TASK-${task.id.slice(-4).toUpperCase()}</div><h2>${escapeHtml(task.title)}</h2><p class="task-detail-description">${escapeHtml(task.description || 'This task has no description yet.')}</p><div class="detail-fields"><label>Status<select data-task-field="status">${statuses.map((s) => `<option value="${s.id}" ${s.id === task.status ? 'selected' : ''}>${s.title}</option>`).join('')}</select></label><label>Priority<select data-task-field="priority">${priorities.map((p) => `<option value="${p.id}" ${p.id === task.priority ? 'selected' : ''}>${p.title}</option>`).join('')}</select></label><label>Assign to<select data-task-field="assigneeId"><option value="">Unassigned</option>${members.map((m) => `<option value="${m.user.id}" ${task.assigneeId === m.user.id ? 'selected' : ''}>${escapeHtml(m.user.name)}</option>`).join('')}</select></label><label>Due date<input type="date" data-task-field="dueDate" value="${task.dueDate ? new Date(task.dueDate).toISOString().slice(0,10) : ''}"></label></div>${canDelete ? '<button class="danger-text detail-delete" data-action="delete-task">⌫ Delete task</button>' : ''}</div><div class="comments-panel"><div class="comments-heading"><h3>Comments</h3><span>${state.comments.length}</span></div><div class="comment-list">${commentList || '<p class="comment-empty">No comments yet. Start the conversation.</p>'}</div><form class="comment-form" id="comment-form">${userAvatar(state.user, true)}<textarea name="body" placeholder="Write a comment…" rows="2" maxlength="2000" required></textarea><button class="button-primary">→</button></form></div></div>`);
    }
  }
  function bindDragDrop() {
    document.querySelectorAll('.task-card[draggable="true"]').forEach((card) => {
      card.addEventListener('dragstart', (event) => { event.dataTransfer.setData('text/plain', card.dataset.taskId); event.dataTransfer.effectAllowed = 'move'; });
    });
    document.querySelectorAll('[data-drop-status]').forEach((column) => {
      column.addEventListener('dragover', (event) => { event.preventDefault(); column.classList.add('drop-hover'); });
      column.addEventListener('dragleave', () => column.classList.remove('drop-hover'));
      column.addEventListener('drop', async (event) => { event.preventDefault(); column.classList.remove('drop-hover'); const id = event.dataTransfer.getData('text/plain'); if (id) await updateTask(id, { status: column.dataset.dropStatus }); });
    });
  }
  async function updateTask(id, values) {
    try { await api(`/tasks/${id}`, { method: 'PATCH', body: json(values) }); await refresh(); }
    catch (error) { notify(error.message, true); }
  }
  async function openTask(id, projectId) {
    try {
      if (projectId !== state.projectId) { state.projectId = projectId; state.page = 'project'; await loadProject(projectId); }
      state.task = state.project.tasks.find((item) => item.id === id);
      if (!state.task) return;
      state.modal = 'task-detail';
      state.comments = (await api(`/tasks/${id}/comments`)).comments;
      render();
    } catch (error) { notify(error.message, true); }
  }
  async function onClick(event) {
    if (event.target.closest('select, input, textarea')) return;
    const target = event.target.closest('[data-action]'); if (!target) return;
    const action = target.dataset.action; const id = target.dataset.id;
    if (isDemoUser() && ['new-project', 'new-task', 'project-settings', 'delete-task', 'delete-project', 'remove-member', 'delete-comment'].includes(action)) return notify('The public demo account is read-only.', true);
    try {
      if (action === 'toggle-auth') { state.authMode = state.authMode === 'login' ? 'register' : 'login'; showAuth(); }
      if (action === 'use-demo-account') { state.authMode = 'login'; showAuth(); $('#auth-form [name=email]').value = DEMO_EMAIL; $('#auth-form [name=password]').value = DEMO_PASSWORD; }
      if (action === 'dismiss-toast') $('#toast-root').innerHTML = '';
      if (action === 'dashboard') { state.page = 'dashboard'; state.projectId = ''; state.project = null; render(); }
      if (action === 'my-tasks') { state.page = 'my-tasks'; state.projectId = ''; state.project = null; render(); }
      if (action === 'open-project') { state.projectId = id; state.page = 'project'; await loadProject(); render(); }
      if (action === 'new-project') { state.modal = 'project'; renderModal(); }
      if (action === 'new-task') { if (!state.project) return notify('Choose a project first.', true); state.modal = 'task'; renderModal(); }
      if (action === 'members') { state.modal = 'members'; renderModal(); }
      if (action === 'project-settings') { state.modal = 'settings'; renderModal(); }
      if (action === 'view-board') { state.view = 'board'; render(); }
      if (action === 'view-list') { state.view = 'list'; render(); }
      if (action === 'close-modal') { state.modal = null; render(); }
      if (action === 'backdrop-close' && event.target === target) { state.modal = null; render(); }
      if (action === 'open-task') await openTask(id, target.dataset.project);
      if (action === 'logout') { await api('/auth/logout', { method: 'POST' }); state.user = null; state.dashboard = null; state.project = null; state.modal = null; showAuth(); }
      if (action === 'mobile-menu') $('#sidebar').classList.toggle('sidebar-open');
      if (action === 'help') notify('Create a project, invite members, then organize tasks on the board.');
      if (action === 'load-demo') {
        const result = await api('/demo/seed', { method: 'POST' });
        state.page = 'dashboard'; state.projectId = ''; state.project = null;
        await refresh(); notify(`Added ${result.projects} sample projects and ${result.tasks} tasks.`);
      }
      if (action === 'delete-task' && confirm('Delete this task?')) { await api(`/tasks/${state.task.id}`, { method: 'DELETE' }); state.modal = null; await refresh(); }
      if (action === 'delete-project' && confirm(`Delete project „${state.project.name}” and all its tasks?`)) { await api(`/projects/${state.project.id}`, { method: 'DELETE' }); state.modal = null; state.projectId = ''; state.project = null; state.page = 'dashboard'; await refresh(); }
      if (action === 'remove-member') { await api(`/projects/${state.project.id}/members/${id}`, { method: 'DELETE' }); await loadProject(); renderModal(); }
      if (action === 'delete-comment') { await api(`/comments/${id}`, { method: 'DELETE' }); state.comments = state.comments.filter((comment) => comment.id !== id); renderModal(); }
    } catch (error) { notify(error.message, true); }
  }
  async function onSubmit(event) {
    const form = event.target;
    if (!form.matches('form')) return;
    event.preventDefault(); const data = Object.fromEntries(new FormData(form).entries());
    try {
      if (form.id === 'auth-form') {
        const mode = state.authMode;
        const result = await api(`/auth/${mode}`, { method: 'POST', body: json(data) });
        if (mode === 'register') state.setupRequired = false;
        state.user = result.user; state.page = 'dashboard'; await refresh();
      }
      if (form.id === 'project-form') {
        const color = $('.color-selected', form)?.dataset.color || '#7667F5';
        const result = await api('/projects', { method: 'POST', body: json({ ...data, color }) });
        state.modal = null; state.projectId = result.project.id; state.page = 'project'; await refresh();
      }
      if (form.id === 'task-form') {
        const values = { ...data, dueDate: data.dueDate ? new Date(`${data.dueDate}T12:00:00`).toISOString() : null, assigneeId: data.assigneeId || null };
        await api(`/projects/${state.project.id}/tasks`, { method: 'POST', body: json(values) }); state.modal = null; await refresh();
      }
      if (form.id === 'settings-form') {
        const color = $('.color-selected', form)?.dataset.color || state.project.color;
        await api(`/projects/${state.project.id}`, { method: 'PATCH', body: json({ ...data, color }) }); state.modal = null; await refresh();
      }
      if (form.id === 'invite-form') { await api(`/projects/${state.project.id}/members`, { method: 'POST', body: json(data) }); await loadProject(); renderModal(); }
      if (form.id === 'comment-form') {
        const result = await api(`/tasks/${state.task.id}/comments`, { method: 'POST', body: json({ body: data.body }) }); state.comments.push(result.comment); await loadProject(); state.task = state.project.tasks.find((task) => task.id === state.task.id); renderModal();
      }
    } catch (error) {
      if (form.id === 'auth-form') $('#auth-error').textContent = error.message;
      else notify(error.message, true);
    }
  }
  document.addEventListener('click', onClick);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('change', async (event) => {
    const field = event.target;
    if (field.matches('[data-task-status]')) await updateTask(field.dataset.taskStatus, { status: field.value });
    if (field.matches('[data-task-field]')) {
      const key = field.dataset.taskField;
      let value = field.value;
      if (key === 'dueDate') value = value ? new Date(`${value}T12:00:00`).toISOString() : null;
      if (key === 'assigneeId') value = value || null;
      await updateTask(state.task.id, { [key]: value });
      state.task = state.project.tasks.find((task) => task.id === state.task.id); state.modal = 'task-detail';
      state.comments = (await api(`/tasks/${state.task.id}/comments`)).comments; render();
    }
    if (field.matches('[data-member-role]')) {
      await api(`/projects/${state.project.id}/members/${field.dataset.memberRole}`, { method: 'PATCH', body: json({ role: field.value }) }); await loadProject(); renderModal();
    }
  });
  document.addEventListener('input', (event) => {
    if (event.target.id === 'project-search') { const cursor = event.target.selectionStart; state.search = event.target.value; render(); const input = $('#project-search'); input?.focus(); input?.setSelectionRange(cursor, cursor); }
  });
  document.addEventListener('click', (event) => {
    const color = event.target.closest('[data-color]');
    if (color) { color.closest('.color-options').querySelectorAll('button').forEach((button) => button.classList.remove('color-selected')); color.classList.add('color-selected'); }
  });

  api('/setup/status').then((data) => { state.setupRequired = data.setupRequired; }).catch(() => {}).finally(() => {
    api('/auth/me').then(async (data) => { state.user = data.user; await refresh(); }).catch(() => showAuth());
  });
})();
