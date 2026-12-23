'use strict';
/* ===== Datos y almacenamiento ===== */
const KEY = 'habitos-v1', BACKUP = 'habitos-backup';
const COLORS = ['#7c5cff','#3b82f6','#06b6d4','#10b981','#84cc16','#f59e0b','#f97316','#ef4444','#ec4899'];
const DAYS = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
const defaults = () => ({ habits: [], settings: { name: '', theme: 'auto', accent: COLORS[0], weekStart: 1, grid: true, all: false, size: 10 } });

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
const isColor = s => /^#[0-9a-f]{6}$/i.test(s);

/* Valida datos guardados o importados; lanza error si no sirven */
function clean(d) {
  if (!d || !Array.isArray(d.habits)) throw Error('Formato no válido');
  const base = defaults(), s = { ...base.settings, ...d.settings };
  if (!isColor(s.accent)) s.accent = COLORS[0];
  s.name = String(s.name); s.weekStart = [0, 1, 6].includes(+s.weekStart) ? +s.weekStart : 1; s.size = +s.size || 10;
  const ids = new Set();
  return { settings: s, habits: d.habits.map((h, i) => {
    if (!h || !h.name || !isDate(h.start)) throw Error('Hábito no válido');
    let id = String(h.id || '').replace(/\W/g, '') || 'h' + Date.now() + i;
    while (ids.has(id)) id += 'x';
    ids.add(id);
    return { id, name: String(h.name), desc: String(h.desc || ''), emoji: String(h.emoji || '⭐'),
      color: isColor(h.color) ? h.color : COLORS[0], type: ['d','w','n'].includes(h.type) ? h.type : 'd',
      days: Array.isArray(h.days) ? h.days.map(Number) : [], every: Math.max(1, parseInt(h.every) || 2),
      start: h.start, archived: !!h.archived,
      done: Object.fromEntries(Object.keys(h.done || {}).filter(isDate).map(k => [k, 1])) };
  }) };
}
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { toast('No se pudo guardar. Exporta una copia.'); return false; } };

let data = defaults();
const raw = read(KEY);
if (raw) try { data = clean(JSON.parse(raw)); }
catch { write(KEY + '-dañado', raw); setTimeout(() => toast('Datos dañados: se guardó una copia aparte'), 900); }
const save = () => write(KEY, JSON.stringify(data));
const snapshot = () => write(BACKUP, JSON.stringify(data));

/* ===== Fechas y estadísticas ===== */
const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const date = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const today = () => add(new Date(), 0);
const weekStart = d => add(d, -((d.getDay() - data.settings.weekStart + 7) % 7));
const due = (h, d) => {
  const k = key(d);
  if (k < h.start) return false;
  if (h.type === 'w') return h.days.includes(d.getDay());
  if (h.type === 'n') return Math.round((d - date(h.start)) / 864e5) % h.every === 0;
  return true;
};
/* Cumplimiento (%) de varios hábitos entre dos fechas */
function rate(list, from, to = today()) {
  let n = 0, ok = 0;
  for (let d = from; d <= to; d = add(d, 1))
    for (const h of list) if (due(h, d)) { n++; if (h.done[key(d)]) ok++; }
  return n ? Math.round(ok / n * 100) : 0;
}
/* Racha actual y mejor. Hoy sin marcar todavía no rompe la racha */
function streak(h) {
  let cur = 0, best = 0;
  const t = key(today());
  for (let d = date(h.start); key(d) <= t; d = add(d, 1)) {
    if (!due(h, d)) continue;
    if (h.done[key(d)]) best = Math.max(best, ++cur);
    else if (key(d) !== t) cur = 0;
  }
  return { cur, best };
}

/* ===== Componentes ===== */
const active = () => data.habits.filter(h => !h.archived);
const find = id => data.habits.find(h => h.id === id);
const tile = (v, l) => `<div class="card"><strong>${v}</strong><small>${l}</small></div>`;
/* Cuadrícula de los últimos 365 días. Sin hábito: actividad global */
function grid(h) {
  const t = today(), first = add(t, -364), list = active();
  let out = '';
  for (let d = weekStart(first); d <= add(weekStart(t), 6); d = add(d, 1)) {
    const k = key(d);
    let cls = d < first ? 'none' : d > t ? 'fut' : '', style = '';
    if (!cls && h) cls = h.done[k] ? 'on' : due(h, d) ? 'due' : '';
    if (!cls && !h) {
      const n = list.filter(x => x.done[k]).length;
      if (n) { cls = 'on'; style = `style="opacity:${.3 + .7 * n / list.length}"`; }
    }
    out += `<i class="${cls}" ${style} title="${k}"></i>`;
  }
  return `<div class="scroll"><div class="grid" style="--s:${data.settings.size}px;--c:${h ? h.color : data.settings.accent}">${out}</div></div>`;
}
function card(h) {
  const on = h.done[key(today())];
  return `<article class="card" style="--c:${h.color}"><div class="row">
  <button class="open grow" data-a="detail" data-id="${h.id}"><span class="ico">${esc(h.emoji)}</span>
  <span class="grow"><b>${esc(h.name)}</b><br><small>${esc(h.desc) || '🔥 Racha: ' + streak(h).cur}</small></span></button>
  <button class="check ${on ? 'on' : ''}" data-a="toggle" data-id="${h.id}" aria-label="Completar ${esc(h.name)}" aria-pressed="${!!on}" ${h.start > key(today()) ? 'disabled' : ''}>✓</button>
  </div>${data.settings.grid ? grid(h) : ''}</article>`;
}

/* ===== Pantallas ===== */
const views = {
  home() {
    const t = today(), hr = new Date().getHours(), s = data.settings;
    const dueList = active().filter(h => due(h, t)), ok = dueList.filter(h => h.done[key(t)]).length;
    const pct = dueList.length ? Math.round(ok / dueList.length * 100) : 0;
    const list = s.all ? active() : dueList;
    return `<small>${t.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}</small>
    <h1>${hr < 6 || hr >= 20 ? 'Buenas noches' : hr < 12 ? 'Buenos días' : 'Buenas tardes'}${s.name ? ', ' + esc(s.name) : ''}</h1>
    <button class="card open" style="display:block;width:100%" data-a="tab" data-v="stats"><b>${ok} de ${dueList.length} completados</b> (${pct} %)<div class="bar"><b style="width:${pct}%"></b></div><small>Ver historial y estadísticas</small></button>
    ${list.map(card).join('') || `<p class="card mute">${active().length ? 'Hoy no toca ningún hábito. Puedes verlos todos desde Ajustes.' : 'Aún no tienes hábitos. Toca + para crear el primero.'}</p>`}`;
  },
  stats() {
    const t = today(), list = active(), m = new Date(t.getFullYear(), t.getMonth(), 1, 12);
    const weeks = [...Array(8)].map((_, i) => { const a = add(weekStart(t), (i - 7) * 7), z = add(a, 6); return { a, p: rate(list, a, z > t ? t : z) }; });
    return `<h1>Estadísticas</h1><div class="tiles">
    ${tile(list.length, 'Hábitos activos')}${tile(list.filter(h => h.done[key(t)]).length, 'Completados hoy')}
    ${tile(rate(list, weekStart(t)) + ' %', 'Esta semana')}${tile(rate(list, m) + ' %', 'Este mes')}
    ${tile(Math.max(0, ...data.habits.map(h => streak(h).best)), 'Racha más larga')}</div>
    <h2>Actividad del último año</h2><div class="card">${grid()}</div>
    <h2>Últimas 8 semanas</h2><div class="card chart">${weeks.map(w => `<div>${w.p}%<b style="height:${w.p * .75}%"></b>${w.a.getDate()}/${w.a.getMonth() + 1}</div>`).join('')}</div>
    <h2>Por hábito (30 días)</h2>${list.map(h => { const p = rate([h], add(t, -29)); return `<button class="card open" style="display:block;width:100%;--c:${h.color}" data-a="detail" data-id="${h.id}">${esc(h.emoji)} ${esc(h.name)}: <b>${p} %</b><div class="bar"><b style="width:${p}%;background:var(--c)"></b></div></button>`; }).join('') || '<p class="mute">Crea un hábito para ver su progreso.</p>'}`;
  },
  set() {
    const s = data.settings, arch = data.habits.filter(h => h.archived);
    const sel = (k, opts) => `<select data-set="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(s[k]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    return `<h1>Ajustes</h1><div class="card">
    <label>Tu nombre<input data-set="name" value="${esc(s.name)}" maxlength="30"></label>
    <label>Tema${sel('theme', [['auto','Automático'],['light','Claro'],['dark','Oscuro']])}</label>
    <label>Primer día de la semana${sel('weekStart', [[1,'Lunes'],[0,'Domingo'],[6,'Sábado']])}</label>
    <label>Cuadrículas en la pantalla Hoy${sel('grid', [[true,'Mostrar'],[false,'Ocultar']])}</label>
    <label>Tamaño de los cuadros${sel('size', [[8,'Pequeño'],[10,'Mediano'],[14,'Grande']])}</label>
    <label>Lista de la pantalla Hoy${sel('all', [[false,'Solo los de hoy'],[true,'Todos los activos']])}</label>
    <label>Color de la app</label><div class="wrap">${COLORS.map(c => `<button class="swatch" style="--c:${c}" data-a="accent" data-v="${c}" aria-label="Color ${c}">${c === s.accent ? '✓' : ''}</button>`).join('')}<input type="color" data-set="accent" value="${s.accent}" aria-label="Color propio"></div></div>
    <h2>Archivados</h2>${arch.map(h => `<button class="card open" style="width:100%;--c:${h.color}" data-a="detail" data-id="${h.id}">${esc(h.emoji)} ${esc(h.name)}</button>`).join('') || '<p class="mute">No hay hábitos archivados.</p>'}
    <h2>Tus datos</h2><div class="card wrap"><button data-a="export">Exportar copia JSON</button><button data-a="import">Importar copia</button><button data-a="restore">Restaurar copia automática</button><button class="danger" data-a="wipe">Borrar todo</button><input type="file" id="file" accept=".json,application/json" hidden></div>`;
  }
};

let tab = 'home', open = null, month = today();
function render(animate) {
  const s = data.settings, root = document.documentElement;
  const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.style.setProperty('--accent', s.accent);
  $('meta[name=theme-color]').content = dark ? '#0e0f13' : '#f2f3f7';
  const v = $('#view'), pos = [...v.querySelectorAll('.scroll')].map(e => e.scrollLeft);
  v.innerHTML = views[tab]();
  if (animate) { v.classList.remove('in'); void v.offsetWidth; v.classList.add('in'); scrollTo(0, 0); }
  v.querySelectorAll('.scroll').forEach((e, i) => e.scrollLeft = animate || pos[i] === undefined ? e.scrollWidth : pos[i]);
  $('#fab').hidden = tab !== 'home';
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('sel', b.dataset.v === tab));
}

/* ===== Hojas: detalle y formulario ===== */
function show(html) { $('#panel').innerHTML = html; $('#sheet').hidden = false; document.body.style.overflow = 'hidden'; }
function close() { open = null; $('#sheet').hidden = true; document.body.style.overflow = ''; }
function detail(keep) {
  const h = find(open); if (!h) return close();
  const t = today(), st = streak(h), y = month.getFullYear(), m = month.getMonth();
  const blanks = (new Date(y, m, 1).getDay() - data.settings.weekStart + 7) % 7;
  let cells = [...Array(7)].map((_, i) => `<small>${DAYS[(i + data.settings.weekStart) % 7]}</small>`).join('') + '<span></span>'.repeat(blanks);
  for (let n = 1; n <= new Date(y, m + 1, 0).getDate(); n++) {
    const d = new Date(y, m, n, 12), k = key(d);
    cells += `<button class="${h.done[k] ? 'on' : ''} ${k === key(t) ? 'td' : ''}" data-a="toggle" data-id="${h.id}" data-d="${k}" ${k > key(t) || k < h.start ? 'disabled' : ''}>${n}</button>`;
  }
  const scroll = $('#panel').scrollTop;
  show(`<div style="--c:${h.color}"><div class="row"><span class="ico">${esc(h.emoji)}</span><div class="grow"><b>${esc(h.name)}</b><br><small>${esc(h.desc)}</small></div><button data-a="close" aria-label="Cerrar">✕</button></div>
  <div class="tiles">${tile(st.cur, 'Racha actual')}${tile(st.best, 'Mejor racha')}${tile(rate([h], add(t, -29)) + ' %', '30 días')}${tile(rate([h], add(t, -364)) + ' %', '365 días')}${tile(Object.keys(h.done).length, 'Días completados')}</div>
  ${grid(h)}<div class="row" style="margin-top:16px"><button data-a="month" data-v="-1" aria-label="Mes anterior">‹</button><b class="grow" style="text-align:center">${month.toLocaleDateString('es', { month: 'long', year: 'numeric' })}</b><button data-a="month" data-v="1" aria-label="Mes siguiente">›</button></div>
  <div class="month" data-id="${h.id}">${cells}</div>
  <div class="wrap"><button data-a="edit">Editar</button><button data-a="move" data-v="-1">↑ Subir</button><button data-a="move" data-v="1">↓ Bajar</button><button data-a="archive">${h.archived ? 'Reactivar' : 'Archivar'}</button><button class="danger" data-a="delete">Eliminar</button></div></div>`);
  if (keep) $('#panel').scrollTop = scroll;
  const g = $('#panel .scroll'); g.scrollLeft = g.scrollWidth;
}
function form(h) {
  const x = h || { name: '', desc: '', emoji: '⭐', color: data.settings.accent, type: 'd', days: [1,2,3,4,5], every: 2, start: key(today()) };
  show(`<form id="form"><div class="row"><h2 class="grow" style="margin:0">${h ? 'Editar' : 'Nuevo'} hábito</h2><button type="button" data-a="close" aria-label="Cerrar">✕</button></div>
  <label>Nombre<input name="name" required maxlength="60" value="${esc(x.name)}"></label>
  <label>Descripción (opcional)<input name="desc" maxlength="140" value="${esc(x.desc)}"></label>
  <label>Emoji<input name="emoji" maxlength="8" value="${esc(x.emoji)}"></label>
  <div class="wrap">${['💧','🏃','📚','🧘','💪','🥗','😴','✍️','🎸','💊'].map(e => `<button type="button" data-a="emoji">${e}</button>`).join('')}</div>
  <label>Color<input type="color" name="color" value="${x.color}"></label>
  <div class="wrap">${COLORS.map(c => `<button type="button" class="swatch" style="--c:${c}" data-a="color" data-v="${c}" aria-label="Color ${c}"></button>`).join('')}</div>
  <label>Frecuencia<select name="type">${[['d','Diaria'],['w','Días de la semana'],['n','Personalizada (cada N días)']].map(([v, l]) => `<option value="${v}" ${x.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <div class="wrap days" data-for="w">${DAYS.map((d, i) => `<label><input type="checkbox" name="days" value="${i}" ${x.days.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>
  <label data-for="n">Cada cuántos días<input type="number" name="every" min="1" max="365" inputmode="numeric" value="${x.every}"></label>
  <label>Fecha de inicio<input type="date" name="start" required value="${x.start}"></label>
  <div class="wrap"><button class="primary">${h ? 'Guardar cambios' : 'Crear hábito'}</button></div></form>`);
  freq();
}
const freq = () => document.querySelectorAll('[data-for]').forEach(e => e.hidden = e.dataset.for !== $('[name=type]').value);
let timer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(timer); timer = setTimeout(() => t.classList.remove('show'), 2500); }
function refresh() { save(); render(); if (open) detail(true); }

/* ===== Acciones ===== */
const actions = {
  tab: b => { tab = b.dataset.v; render(true); },
  new: () => { open = null; form(); },
  close,
  detail: b => { open = b.dataset.id; month = today(); $('#panel').scrollTop = 0; detail(); },
  edit: () => form(find(open)),
  toggle: b => {
    const h = find(b.dataset.id), k = b.dataset.d || key(today());
    if (h.done[k]) delete h.done[k]; else h.done[k] = 1;
    navigator.vibrate?.(10); refresh();
  },
  month: b => { month = new Date(month.getFullYear(), month.getMonth() + +b.dataset.v, 1, 12); detail(true); },
  move: b => { /* intercambia con el vecino del mismo grupo */
    const h = find(open), group = data.habits.filter(x => x.archived === h.archived);
    const other = group[group.indexOf(h) + +b.dataset.v]; if (!other) return;
    const i = data.habits.indexOf(h), j = data.habits.indexOf(other);
    [data.habits[i], data.habits[j]] = [data.habits[j], data.habits[i]];
    refresh(); toast('Orden actualizado');
  },
  archive: () => { const h = find(open); h.archived = !h.archived; close(); refresh(); toast(h.archived ? 'Archivado. Lo encuentras en Ajustes' : 'Reactivado'); },
  delete: () => { if (!confirm('¿Eliminar este hábito y su historial?')) return; snapshot(); data.habits = data.habits.filter(h => h.id !== open); close(); refresh(); },
  emoji: b => $('[name=emoji]').value = b.textContent,
  color: b => $('[name=color]').value = b.dataset.v,
  accent: b => { data.settings.accent = b.dataset.v; refresh(); },
  export: async () => {
    const file = new File([JSON.stringify(data, null, 2)], `habitos-${key(today())}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch {} return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  import: () => $('#file').click(),
  restore: () => {
    const b = read(BACKUP); if (!b) return toast('Todavía no hay copia automática');
    if (!confirm('¿Reemplazar los datos actuales por la copia automática?')) return;
    try { const old = clean(JSON.parse(b)); snapshot(); data = old; refresh(); toast('Datos restaurados'); } catch { toast('La copia no es válida'); }
  },
  wipe: () => { if (!confirm('¿Borrar todos los hábitos y ajustes?')) return; snapshot(); data = defaults(); refresh(); }
};

document.addEventListener('click', e => {
  if (e.target.id === 'sheet') return close();
  const b = e.target.closest('[data-a]');
  if (b) actions[b.dataset.a](b);
});
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.name === 'type') freq();
  if (el.dataset.set) {
    const k = el.dataset.set, v = el.value;
    data.settings[k] = ['grid','all'].includes(k) ? v === 'true' : ['weekStart','size'].includes(k) ? +v : v;
    refresh();
  }
  if (el.id === 'file' && el.files[0]) {
    try {
      const next = clean(JSON.parse(await el.files[0].text()));
      if (confirm(`¿Importar ${next.habits.length} hábitos? Reemplazarán los actuales.`)) { snapshot(); data = next; refresh(); toast('Copia importada'); }
    } catch { toast('Ese archivo no es una copia válida'); }
    el.value = '';
  }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target), v = Object.fromEntries(f);
  v.name = v.name.trim(); v.days = f.getAll('days').map(Number);
  if (!v.name) return toast('Escribe un nombre');
  if (v.type === 'w' && !v.days.length) return toast('Elige al menos un día');
  const old = find(open);
  const h = clean({ habits: [{ ...old, ...v, id: old?.id, done: old?.done }] }).habits[0];
  if (old) Object.assign(old, h); else data.habits.push(h);
  close(); refresh(); toast('Hábito guardado');
});

/* ===== Gestos: deslizar el calendario (meses) o la cabecera (cerrar) ===== */
let touch;
document.addEventListener('touchstart', e => touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, el: e.target }, { passive: true });
document.addEventListener('touchend', e => {
  if (!touch) return;
  const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
  if (touch.el.closest('.month') && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) actions.month({ dataset: { v: dx < 0 ? 1 : -1 } });
  else if (touch.el.closest('#panel > div > .row:first-child') && dy > 80) close();
  touch = null;
}, { passive: true });

/* ===== Inicio ===== */
render(true);
setTimeout(() => $('#splash').classList.add('off'), 350);
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); }); // cambio de día
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => render());
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});
