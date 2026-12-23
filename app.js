'use strict';
/* ===== Datos y almacenamiento ===== */
const KEY = 'habitos-v1', BACKUP = 'habitos-backup';
const COLORS = ['#f87171','#fb923c','#fbbf24','#facc15','#a3e635','#4ade80','#34d399','#2dd4bf','#22d3ee','#38bdf8','#60a5fa','#818cf8','#a78bfa','#c084fc','#e879f9','#f472b6','#fb7185','#94a3b8','#9ca3af','#a3a3a3','#a8a29e'];
const DAYS = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
const defaults = () => ({ habits: [], settings: { name: '', theme: 'auto', accent: '#8b8cf8', weekStart: 1, grid: true, all: false, size: 10 } });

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
function grid(h, labels) {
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
  let months = '', prev = -1;
  if (labels) for (let d = weekStart(first); d <= t; d = add(d, 7)) {
    const m = d.getMonth();
    months += `<small>${m === prev ? '' : d.toLocaleDateString('es', { month: 'short' })}</small>`; prev = m;
  }
  if (labels) months = `<div class="months" style="--s:${data.settings.size}px">${months}</div>`;
  return `<div class="scroll">${months}<div class="grid" style="--s:${data.settings.size}px;--c:${h ? h.color : data.settings.accent}">${out}</div></div>`;
}
function card(h) {
  const on = h.done[key(today())];
  return `<article class="card drag" data-id="${h.id}" style="--c:${h.color}"><div class="row">
  <button class="open grow" data-a="detail" data-id="${h.id}"><span class="ico">${esc(h.emoji)}</span>
  <span class="grow txt"><b>${esc(h.name)}</b><small>${esc(h.desc) || '🔥 Racha: ' + streak(h).cur}</small></span></button>
  <button class="check ${on ? 'on' : ''}" data-a="toggle" data-id="${h.id}" aria-label="Completar ${esc(h.name)}" aria-pressed="${!!on}" ${h.start > key(today()) ? 'disabled' : ''}>✓</button>
  </div>${data.settings.grid ? grid(h) : ''}</article>`;
}

/* ===== Pantallas ===== */
const views = {
  home() {
    const list = data.settings.all ? active() : active().filter(h => due(h, today()));
    return list.map(card).join('') || `<p class="card mute">${active().length ? 'Hoy no toca ningún hábito.' : 'Aún no tienes hábitos. Toca + para crear el primero.'}</p>`;
  },
  week() {
    const t = today(), days = [4,3,2,1,0].map(n => add(t, -n));
    if (!active().length) return '<h1>Últimos 5 días</h1><p class="card mute">Aún no tienes hábitos.</p>';
    return `<h1>Últimos 5 días</h1><div class="card table"><div class="wk"><small>${active().length} hábitos</small>${days.map(d => `<small>${DAYS[d.getDay()].slice(0, 2)}<br>${d.getDate()}</small>`).join('')}</div>
    ${active().map(h => `<div class="wk drag" data-id="${h.id}" style="--c:${h.color}"><button class="open" data-a="detail" data-id="${h.id}"><span class="ico">${esc(h.emoji)}</span><span class="cut">${esc(h.name)}</span></button>${days.map(d => `<button class="sq ${h.done[key(d)] ? 'on' : ''}" data-a="toggle" data-id="${h.id}" data-d="${key(d)}" aria-label="${esc(h.name)} ${key(d)}" ${key(d) < h.start ? 'disabled' : ''}></button>`).join('')}</div>`).join('')}</div>`;
  },
  stats() {
    const t = today(), list = active(), dueList = list.filter(h => due(h, t));
    return `<h1>Estadísticas</h1><div class="tiles">
    ${tile(dueList.filter(h => h.done[key(t)]).length + '/' + dueList.length, 'Hoy')}${tile(rate(list, weekStart(t)) + ' %', 'Semana')}
    ${tile(rate(list, new Date(t.getFullYear(), t.getMonth(), 1, 12)) + ' %', 'Mes')}${tile(Math.max(0, ...data.habits.map(h => streak(h).best)), 'Mejor racha')}</div>
    <div class="card">${grid()}</div>
    ${list.length ? `<div class="card"><small>${list.length} hábitos, últimos 30 días</small>${list.map(h => { const p = rate([h], add(t, -29)); return `<button class="open line" style="--c:${h.color}" data-a="detail" data-id="${h.id}"><span>${esc(h.emoji)}</span><span class="bar"><b style="width:${p}%;background:var(--c)"></b></span><small>${p} %</small></button>`; }).join('')}</div>` : ''}`;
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
  $('meta[name=theme-color]').content = dark ? '#111113' : '#f2f3f7';
  const v = $('#view'), pos = [...v.querySelectorAll('.scroll')].map(e => e.scrollLeft);
  v.innerHTML = views[tab]();
  if (animate) { v.classList.remove('in'); void v.offsetWidth; v.classList.add('in'); scrollTo(0, 0); }
  v.querySelectorAll('.scroll').forEach((e, i) => e.scrollLeft = animate || pos[i] === undefined ? e.scrollWidth : pos[i]);
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('sel', b.dataset.v === tab));
}

/* ===== Hojas: detalle y formulario ===== */
function show(html, cls) { $('#panel').className = cls; $('#panel').innerHTML = html; $('#sheet').hidden = false; document.body.style.overflow = 'hidden'; }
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
  const freqText = h.type === 'd' ? 'Todos los días' : h.type === 'w' ? h.days.map(d => DAYS[d]).join(', ') : `Cada ${h.every} días`;
  show(`<div style="--c:${h.color}"><div class="top"><button class="round" data-a="close" aria-label="Volver">‹</button><span class="grow"></span><button class="round" data-a="edit" aria-label="Editar">✎</button></div>
  <div class="row"><span class="ico big">${esc(h.emoji)}</span><div class="grow"><h1>${esc(h.name)}</h1><small>${esc(h.desc)}</small></div></div>
  <div class="card tint">${grid(h, true)}</div>
  <div class="wrap"><span class="chip">🔥 ${st.cur} días</span><span class="chip">↻ ${freqText}</span></div>
  <div class="card"><div class="month" data-id="${h.id}">${cells}</div>
  <div class="row" style="margin-top:12px"><b class="pill grow">${month.toLocaleDateString('es', { month: 'short', year: 'numeric' })}</b><button class="pill" data-a="now">Hoy</button><button class="round" data-a="month" data-v="-1" aria-label="Mes anterior">‹</button><button class="round" data-a="month" data-v="1" aria-label="Mes siguiente">›</button></div></div>
  <div class="tiles">${tile(st.best, 'Mejor racha')}${tile(rate([h], add(t, -29)) + ' %', '30 días')}${tile(rate([h], add(t, -364)) + ' %', '365 días')}${tile(Object.keys(h.done).length, 'Completados')}</div>
  <div class="wrap"><button data-a="archive">${h.archived ? 'Reactivar' : 'Archivar'}</button><button class="danger" data-a="delete">Eliminar</button></div></div>`, 'full');
  if (keep) $('#panel').scrollTop = scroll;
  const g = $('#panel .scroll'); g.scrollLeft = g.scrollWidth;
}
/* Buscador en español: "emoji palabra palabra" separados por | (sin distinguir acentos) */
const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const WORDS = '⏰ despertar despertador alarma reloj madrugar hora|🌅 amanecer mañana|🌙 luna noche dormir|😴 dormir sueño descansar siesta|🛏 cama tender recamara cuarto|💧 agua beber tomar hidratar|🥤 bebida vaso refresco|☕ cafe te taza|🍵 te infusion|🥛 leche vaso|🍺 cerveza alcohol|🍷 vino alcohol|🚭 fumar cigarro dejar|🍎 manzana fruta desayuno comida sano|🍌 platano banana fruta|🥗 ensalada dieta verduras comida|🥦 brocoli verdura|🥕 zanahoria verdura|🍳 cocinar huevo desayuno|🍽 comer cena comida plato|🍞 pan|🍔 hamburguesa chatarra|🍕 pizza|🍬 dulce azucar|🍫 chocolate|🏃 correr trotar ejercicio cardio|🚶 caminar pasos paseo|🚲 bici bicicleta|🏋 pesas gimnasio gym entrenar|💪 fuerza musculo gym ejercicio|🧘 meditar yoga respirar calma|🏊 nadar natacion alberca|⚽ futbol balon deporte|🏀 basquet baloncesto|🎾 tenis|🏐 voleibol|⚾ beisbol|🥊 boxeo box|🥋 karate artes marciales|⛰ montaña senderismo|💃 bailar baile|🛹 patineta skate|📚 libros estudiar leer|📖 leer lectura libro|📒 cuaderno notas pendientes|📝 apuntar tarea escribir|✍ escribir diario|✅ hecho tareas pendientes revisar|📅 calendario agenda planear|🎓 escuela universidad estudiar|🧠 cerebro mente aprender|🗣 idioma hablar ingles|💻 computadora trabajo programar|📱 celular telefono pantalla redes|📵 sin celular desconectar|📞 llamar llamada|📧 correo email|💼 trabajo oficina|🎯 meta objetivo enfoque|💡 idea|🧹 limpiar barrer limpieza aseo|🧺 ropa lavar lavanderia|🧽 trastes esponja lavar|🗑 basura sacar|🛒 compras super mandado|🌱 planta regar crecer|🪴 maceta plantas regar|🚿 bañar ducha regadera|🛁 baño tina|🪥 dientes cepillar|🦷 diente dentista|🧴 crema piel bloqueador skincare|💇 cabello pelo corte|🪒 afeitar rasurar|💊 pastilla medicina vitaminas|💉 inyeccion vacuna|🩺 doctor medico salud|❤ corazon amor salud|⚖ peso bascula|🐶 perro pasear mascota|🐱 gato mascota|🐟 pez alimentar|👨‍👩‍👧 familia|👫 amigos pareja|🤝 ayudar saludar|🙏 rezar orar gracias gratitud|⛪ iglesia misa|💰 dinero ahorrar ahorro|💳 tarjeta gastos pagar|📈 inversion progreso|🧾 recibo cuentas|🎸 guitarra musica tocar|🎹 piano teclado|🎤 cantar|🎧 musica escuchar podcast|🎨 pintar dibujar arte|📷 foto camara|🎮 videojuegos jugar|🎬 pelicula cine|📺 television tele series|🧩 rompecabezas puzzle|♟ ajedrez|🧶 tejer|🚗 carro auto manejar|🚌 autobus camion|✈ avion viajar viaje|🏠 casa hogar|😀 feliz sonrisa alegre|😌 tranquilo relajado|😢 triste llorar|😡 enojo molesto|🤒 enfermo|🔥 fuego racha|⭐ estrella favorito|✨ brillo limpio|🎉 fiesta celebrar|🏆 trofeo ganar logro|🎁 regalo|☀ sol dia|🌧 lluvia|🌳 arbol naturaleza'.split('|').map(x => { const [e, ...w] = x.split(' '); return [e, w.map(plain)]; });
const search = q => {
  const parts = plain(q).split(/\s+/).filter(Boolean);
  return WORDS.filter(([, w]) => parts.every(p => w.some(k => k.startsWith(p)))).map(([e]) => e);
};
/* Todos los emojis de un solo carácter, por categorías */
function picker() {
  const range = (a, z) => Array.from({ length: z - a + 1 }, (_, i) => String.fromCodePoint(a + i)).filter(c => /\p{Emoji_Presentation}/u.test(c));
  const groups = [['Populares', '⏰ 💧 🏃 📚 📒 🍎 🧺 🧘 💪 🥗 😴 ✍️ 🎸 💊 🚲 🪥 ☕ 💻 🐶 🌱 💰 🧹 🚿 ❤️'.split(' ')],
    ['Actividades', range(0x1F380, 0x1F3FA)], ['Comida y naturaleza', range(0x1F300, 0x1F37F)], ['Animales', range(0x1F400, 0x1F43F)],
    ['Personas y ropa', range(0x1F440, 0x1F4A9)], ['Objetos', range(0x1F4AA, 0x1F5FF)], ['Caras', range(0x1F600, 0x1F64F)],
    ['Transporte', range(0x1F680, 0x1F6FF)], ['Más', range(0x1F90C, 0x1FAF8)], ['Símbolos', [...range(0x2300, 0x23FF), ...range(0x2600, 0x27BF), ...range(0x2B00, 0x2B55)]]];
  return `<div class="top"><button type="button" class="round" data-a="picker" aria-label="Volver">‹</button><h2 class="grow">Emoji</h2><span class="round ghost"></span></div><input id="buscar" type="search" placeholder="Buscar: agua, correr, leer…" aria-label="Buscar emoji" autocomplete="off" enterkeyhint="search"><div id="found" class="emojis" hidden></div><div id="groups">` +
    groups.map(([n, l]) => `<h3>${n}</h3><div class="emojis">${l.map(e => `<button type="button" data-a="emoji">${e}</button>`).join('')}</div>`).join('') + '</div>';
}
function form(h) {
  const x = h || { name: '', desc: '', emoji: '⭐', color: '#60a5fa', type: 'd', days: [1,2,3,4,5], every: 2, start: key(today()) };
  const pal = COLORS.includes(x.color) ? COLORS : [x.color, ...COLORS.slice(0, -1)];
  show(`<form id="form" style="--c:${x.color}"><div id="fields"><div class="top"><button type="button" class="round" data-a="close" aria-label="Cerrar">✕</button><h2 class="grow">${h ? 'Editar' : 'Nuevo'} hábito</h2><span class="round ghost"></span></div>
  <button type="button" class="preview" data-a="picker" aria-label="Elegir emoji">${esc(x.emoji)}</button><p class="hint" data-a="picker">Cambiar emoji</p>
  <input type="hidden" name="emoji" value="${esc(x.emoji)}">
  <label>Nombre<input name="name" required maxlength="60" value="${esc(x.name)}"></label>
  <label>Descripción<input name="desc" maxlength="140" value="${esc(x.desc)}"></label>
  <h3>Color</h3><div class="pal">${pal.map(c => `<label style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === x.color ? 'checked' : ''}><i></i></label>`).join('')}</div>
  <label>Color propio<input type="color" data-custom value="${x.color}"></label>
  <h3>Frecuencia</h3><div class="seg">${[['d','Diaria'],['w','Días'],['n','Cada N']].map(([v, l]) => `<label><input type="radio" name="type" value="${v}" ${x.type === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
  <div class="wrap days" data-for="w">${DAYS.map((d, i) => `<label><input type="checkbox" name="days" value="${i}" ${x.days.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>
  <label data-for="n">Cada cuántos días<input type="number" name="every" min="1" max="365" inputmode="numeric" value="${x.every}"></label>
  <label>Fecha de inicio<input type="date" name="start" required value="${x.start}"></label>
  <button class="primary save">Guardar</button></div><div id="picker" hidden></div></form>`, 'full');
  freq();
}
const freq = () => document.querySelectorAll('[data-for]').forEach(e => e.hidden = e.dataset.for !== $('[name=type]:checked').value);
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
  archive: () => { const h = find(open); h.archived = !h.archived; close(); refresh(); toast(h.archived ? 'Archivado. Lo encuentras en Ajustes' : 'Reactivado'); },
  delete: () => { if (!confirm('¿Eliminar este hábito y su historial?')) return; snapshot(); data.habits = data.habits.filter(h => h.id !== open); close(); refresh(); },
  emoji: b => { $('[name=emoji]').value = $('.preview').textContent = b.textContent; actions.picker(); },
  hello: () => {
    const name = $('#who').value.trim();
    if (!name) return $('#who').focus();
    data.settings.name = name; save(); $('#who').blur(); welcome();
  },
  picker: () => {
    const p = $('#picker');
    if (p.hidden) p.innerHTML = picker(); // abre siempre con la búsqueda vacía
    p.hidden = !p.hidden; $('#fields').hidden = !p.hidden; $('#panel').scrollTop = 0;
  },
  now: () => { month = today(); detail(true); },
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

let drag, hold, from, dropped = 0;
function grab(target, p) {
  const el = target.closest('.drag');
  if (!el || target.closest('.check,.sq')) return;
  from = p; clearTimeout(hold);
  hold = setTimeout(() => { drag = el; el.classList.add('lift'); navigator.vibrate?.(15); }, 400);
}
function slide(p, e) {
  if (!drag) { if (from && Math.hypot(p.clientX - from.clientX, p.clientY - from.clientY) > 8) clearTimeout(hold); return; }
  e.preventDefault();
  const middle = n => n.getBoundingClientRect().top + n.offsetHeight / 2;
  let n;
  while ((n = drag.previousElementSibling)?.matches('.drag') && p.clientY < middle(n)) drag.after(n);
  while ((n = drag.nextElementSibling)?.matches('.drag') && p.clientY > middle(n)) drag.before(n);
  if (p.clientY < 100) scrollBy(0, -12); else if (p.clientY > innerHeight - 130) scrollBy(0, 12);
}
function drop() {
  clearTimeout(hold);
  if (!drag) return;
  const order = [...document.querySelectorAll('#view .drag')].map(el => find(el.dataset.id)), shown = new Set(order);
  let i = 0;
  data.habits = data.habits.map(h => shown.has(h) ? order[i++] : h);
  drag = null; dropped = Date.now(); save(); render();
}
document.addEventListener('touchstart', e => grab(e.target, e.touches[0]), { passive: true });
document.addEventListener('touchmove', e => slide(e.touches[0], e), { passive: false });
document.addEventListener('touchend', drop);
document.addEventListener('touchcancel', drop);
document.addEventListener('mousedown', e => grab(e.target, e));
document.addEventListener('mousemove', e => slide(e, e));
document.addEventListener('mouseup', drop);
document.addEventListener('click', e => {
  if (Date.now() - dropped < 400) return;
  if (e.target.id === 'sheet') return close();
  const b = e.target.closest('[data-a]');
  if (b) actions[b.dataset.a](b);
});
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.name === 'type') freq();
  if (el.dataset.custom !== undefined) { const r = $('[name=color]:checked'); r.value = el.value; r.parentElement.style.setProperty('--c', el.value); }
  if (el.name === 'color' || el.dataset.custom !== undefined) $('#form').style.setProperty('--c', el.value);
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
document.addEventListener('input', e => {
  if (e.target.id !== 'buscar') return;
  const q = e.target.value.trim(), found = $('#found');
  found.hidden = !q; $('#groups').hidden = !!q;
  found.innerHTML = search(q).map(x => `<button type="button" data-a="emoji">${x}</button>`).join('') || '<small style="grid-column:1/-1">Sin resultados. Prueba otra palabra.</small>';
});
document.addEventListener('keydown', e => { if (e.target.id === 'buscar' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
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
  else if (touch.el.closest('#panel .top') && dy > 80) close();
  touch = null;
}, { passive: true });

/* ===== Inicio ===== */
render(true);
const splash = $('#splash');
const bye = ms => setTimeout(() => splash.classList.add('off'), ms);
/* Cada letra entra con un pequeño retraso */
function letters(text) {
  let n = 0;
  return text.split(' ').map(w => `<span class="word">${[...w].map(c => `<i style="animation-delay:${n++ * 60}ms">${c === '<' ? '&lt;' : c === '&' ? '&amp;' : c}</i>`).join('')}</span>`).join(' ');
}
function welcome() {
  splash.innerHTML = `<div class="hello"><h1 aria-label="Hola, ${esc(data.settings.name)}">${letters('Hola, ' + data.settings.name)}</h1><p>Un día a la vez ✨</p></div>`;
  bye(2600);
}
if (data.settings.name) welcome();
else {
  splash.innerHTML = `<div class="hello"><h1>${letters('Bienvenido')}</h1><p class="mute">¿Cómo te llamas?</p><input id="who" maxlength="30" aria-label="Tu nombre" autocomplete="given-name"><button class="primary" data-a="hello">Empezar</button></div>`;
  $('#who').addEventListener('keydown', e => { if (e.key === 'Enter') actions.hello(); });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); }); // cambio de día
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => render());
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});
