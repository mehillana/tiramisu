// Tiramisú — IA conversacional en català que pensa dins del navegador.
import { CreateWebWorkerMLCEngine, hasModelInCache } from './vendor/web-llm.js';

/* ---------- Models ---------- */
const MODELS = {
  rapid: { nom: 'Ràpid', id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', mida: '1,6 GB', desc: 'Respon de pressa i va bé a quasi tots els ordinadors.' },
  equilibrat: { nom: 'Equilibrat', id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC', mida: '2,5 GB', desc: 'Entén millor i escriu més bé en català. El recomanat.' },
  llest: { nom: 'Llest', id: 'Qwen3-4B-q4f16_1-MLC', mida: '3,4 GB', desc: 'El que raona millor. Pot «pensar-s’ho bé» abans de respondre.', pensa: true },
};
let f16 = true; // si la targeta gràfica no té shader-f16 fem servir la variant q4f32
const idModel = (k) => (f16 ? MODELS[k].id : MODELS[k].id.replace('q4f16_1', 'q4f32_1'));

const TONS = {
  natural: 'Respon de manera clara i natural, amb la llargada justa per al que et demanen.',
  breu: 'Respon en una o dues frases, directe al gra, sense introduccions.',
  nen: 'Explica-ho com a un nen o nena de 10 anys: paraules senzilles, frases curtes i exemples de la vida quotidiana.',
  humor: 'Respon amb un toc d’humor i algun joc de paraules, sense deixar de ser útil.',
  formal: 'Respon amb un registre formal, precís i acurat.',
};

/* ---------- Estat ---------- */
const CLAU = 'tiramisu.v1';
const nouId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function carregaEstat() {
  try {
    const e = JSON.parse(localStorage.getItem(CLAU));
    if (e && Array.isArray(e.converses)) return e;
  } catch (_) {}
  return { converses: [], actual: null, records: [], to: 'natural', model: 'equilibrat', nom: '', llegeix: false, pensa: false };
}
const estat = carregaEstat();
function desa() {
  try { localStorage.setItem(CLAU, JSON.stringify(estat)); } catch (_) {}
}
const conversaActual = () => estat.converses.find((c) => c.id === estat.actual) || null;

/* ---------- Elements ---------- */
const $ = (id) => document.getElementById(id);
const el = {
  app: $('app'), converses: $('converses'), missatges: $('missatges'), benvinguda: $('benvinguda'), xat: $('xat'),
  entrada: $('entrada'), form: $('compositor'), envia: $('envia'), atura: $('atura'), dicta: $('dicta'),
  estatText: $('estat-text'), punt: $('punt'), carrega: $('carrega'), carregaOmple: $('carrega-omple'),
  carregaPc: $('carrega-pc'), carregaText: $('carrega-text'), carregaTitol: $('carrega-titol'),
  tons: $('tons'), pensa: $('pensa'), pensaEtiqueta: $('pensa-etiqueta'),
  memoria: $('memoria'), llistaMemoria: $('llista-memoria'), compta: $('compta-memoria'),
  ajustos: $('ajustos'), models: $('models'), nom: $('nom-usuari'), llegeix: $('llegeix'),
};

/* ---------- Text i Markdown segur ---------- */
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function enLinia(s) {
  // s ja està escapat
  return s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}
function markdown(src) {
  const linies = src.replace(/\r/g, '').split('\n');
  let html = '', llista = null, para = [];
  const tancaPara = () => { if (para.length) { html += '<p>' + enLinia(esc(para.join('\n'))).replace(/\n/g, '<br>') + '</p>'; para = []; } };
  const tancaLlista = () => { if (llista) { html += `</${llista}>`; llista = null; } };
  for (let i = 0; i < linies.length; i++) {
    const l = linies[i];
    const codi = l.match(/^```(\w*)/);
    if (codi) {
      tancaPara(); tancaLlista();
      const cos = [];
      i++;
      while (i < linies.length && !/^```/.test(linies[i])) cos.push(linies[i++]);
      html += `<pre><code>${esc(cos.join('\n'))}</code></pre>`;
      continue;
    }
    const tit = l.match(/^(#{1,6})\s+(.*)/);
    const ul = l.match(/^\s*[-*•]\s+(.*)/);
    const ol = l.match(/^\s*\d+[.)]\s+(.*)/);
    const cita = l.match(/^>\s?(.*)/);
    if (tit) { tancaPara(); tancaLlista(); const n = tit[1].length <= 2 ? 3 : 4; html += `<h${n}>${enLinia(esc(tit[2]))}</h${n}>`; }
    else if (ul || ol) {
      tancaPara();
      const tipus = ul ? 'ul' : 'ol';
      if (llista !== tipus) { tancaLlista(); html += `<${tipus}>`; llista = tipus; }
      html += `<li>${enLinia(esc((ul || ol)[1]))}</li>`;
    } else if (cita) { tancaPara(); tancaLlista(); html += `<blockquote>${enLinia(esc(cita[1]))}</blockquote>`; }
    else if (!l.trim()) { tancaPara(); tancaLlista(); }
    else { tancaLlista(); para.push(l); }
  }
  tancaPara(); tancaLlista();
  return html;
}
const textPla = (s) => s.replace(/```[\s\S]*?```/g, ' ').replace(/[*_`#>]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

/* Separa el raonament (<think>…</think>) de la resposta */
function separaPensament(t) {
  const m = t.match(/^\s*<think>([\s\S]*?)(<\/think>|$)/);
  if (!m) return { pensament: '', resposta: t };
  return { pensament: m[1].trim(), resposta: m[2] ? t.slice(m[0].length).trimStart() : '', pensant: !m[2] };
}

/* ---------- Memòria natural ---------- */
const normal = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
function ordreMemoria(text) {
  const t = text.trim();
  let m = t.match(/^(?:si us plau,?\s*)?recorda(?:'t|-te|t)?(?:\s+(?:que|de))?\s+(.{3,})$/i);
  if (m) {
    const fet = m[1].replace(/[.!\s]+$/, '');
    if (!estat.records.some((r) => normal(r) === normal(fet))) estat.records.push(fet.charAt(0).toUpperCase() + fet.slice(1));
    desa(); pintaMemoria();
    return `🧠 Ho recordaré: «${fet}»`;
  }
  m = t.match(/^(?:si us plau,?\s*)?oblida(?:'t|-te|t)?(?:\s+(?:que|de|el|la|els|les))?\s+(.{2,})$/i);
  if (m) {
    const paraules = normal(m[1]).split(' ').filter((p) => p.length > 2);
    const abans = estat.records.length;
    estat.records = estat.records.filter((r) => {
      const nr = normal(r);
      const coincidencies = paraules.filter((p) => nr.includes(p)).length;
      return !(paraules.length && coincidencies / paraules.length >= 0.6);
    });
    desa(); pintaMemoria();
    return abans !== estat.records.length ? '🧠 Fet, ja no ho recordo.' : '🧠 No tenia res guardat sobre això.';
  }
  return null;
}

/* ---------- Instruccions per al model ---------- */
function instruccions() {
  const ara = new Date();
  const dia = ara.toLocaleDateString('ca', { weekday: 'long' });
  const data = ara.toLocaleDateString('ca', { day: 'numeric', month: 'long', year: 'numeric' });
  const hora = ara.toLocaleTimeString('ca', { hour: '2-digit', minute: '2-digit' });
  const parts = [
    'Ets Tiramisú, l’assistent conversacional de /mehillana, un projecte de programari lliure en català creat per l’Etienne González Zárate.',
    'Parla sempre en un català natural, proper i correcte. Si l’usuari t’escriu en una altra llengua, respon en català tret que et demani explícitament una altra llengua.',
    'Entén el que l’usuari vol dir encara que escrigui amb faltes, abreviatures, sense accents o barrejant idiomes. No li corregeixis mai l’ortografia si no t’ho demana.',
    'Si una petició és ambigua, fes una sola pregunta curta per aclarir-la. Si no saps una cosa, digues-ho amb sinceritat: no t’inventis dades, xifres, cites ni enllaços.',
    'Funciones dins del navegador de l’usuari: no tens accés a internet, ni pots obrir fitxers o enllaços. Si cal informació actual, explica-ho i ajuda amb el que sàpigues.',
    'Fes servir Markdown amb moderació (negretes, llistes curtes i blocs de codi quan calgui).',
    `Avui és ${dia}, ${data}, i són les ${hora}.`,
  ];
  if (estat.nom) parts.push(`L’usuari es diu ${estat.nom}. Pots dir-li pel nom de tant en tant, sense abusar-ne.`);
  if (estat.records.length) parts.push('Coses que l’usuari t’ha demanat que recordis (tingues-les en compte quan siguin rellevants):\n- ' + estat.records.join('\n- '));
  parts.push('Estil: ' + TONS[estat.to]);
  return parts.join('\n');
}
function historial(missatges) {
  // El model té una finestra de context limitada: s'hi envien els últims missatges que hi caben.
  const sortida = [];
  let total = 0;
  for (let i = missatges.length - 1; i >= 0; i--) {
    const m = missatges[i];
    if (m.rol === 'nota') continue;
    const text = m.text.slice(0, 6000);
    total += text.length;
    if (total > 7000 && sortida.length) break;
    sortida.unshift({ role: m.rol, content: text });
  }
  return [{ role: 'system', content: instruccions() }, ...sortida];
}

/* ---------- Motor ---------- */
let motor = null, modelCarregat = null, carregant = null, generant = false;
function posaEstat(text, tipus) {
  el.estatText.textContent = text;
  el.punt.className = 'punt' + (tipus ? ' ' + tipus : '');
}
async function preparaMotor() {
  const id = idModel(estat.model);
  if (motor && modelCarregat === id) return motor;
  if (carregant) return carregant;
  carregant = (async () => {
    const jaDesat = await hasModelInCache(id).catch(() => false);
    el.carrega.hidden = false;
    el.carregaTitol.textContent = jaDesat ? `Despertant Tiramisú (${MODELS[estat.model].nom})…` : `Descarregant el cervell ${MODELS[estat.model].nom}…`;
    el.carregaText.textContent = jaDesat ? 'Ja el tens guardat: només cal posar-lo en marxa.' : 'Només la primera vegada. Després quedarà guardat al navegador i funcionarà fins i tot sense connexió.';
    posaEstat('Carregant…', 'treballa');
    const progres = (r) => {
      const pc = Math.round((r.progress || 0) * 100);
      el.carregaOmple.style.width = pc + '%';
      el.carregaPc.textContent = pc + '%';
    };
    try {
      if (motor) {
        motor.setInitProgressCallback(progres);
        await motor.reload(id);
      } else {
        const treballador = new Worker(new URL('./treballador.js', import.meta.url), { type: 'module' });
        motor = await CreateWebWorkerMLCEngine(treballador, id, { initProgressCallback: progres });
      }
      modelCarregat = id;
      posaEstat(`${MODELS[estat.model].nom} · a punt`, 'llest');
      pintaModels();
      return motor;
    } catch (err) {
      console.error(err);
      posaEstat('No s’ha pogut carregar', '');
      notaSistema('No he pogut carregar el model. Si l’ordinador va just de memòria, prova el cervell «Ràpid» a Ajustos.');
      throw err;
    } finally {
      el.carrega.hidden = true;
      carregant = null;
    }
  })();
  return carregant;
}

/* ---------- Pintar ---------- */
function pintaConverses() {
  el.converses.innerHTML = '';
  const avui = new Date().toDateString();
  let grupAnterior = '';
  [...estat.converses].sort((a, b) => b.creada - a.creada).forEach((c) => {
    const d = new Date(c.creada);
    const grup = d.toDateString() === avui ? 'Avui' : d.toLocaleDateString('ca', { day: 'numeric', month: 'long' });
    if (grup !== grupAnterior) {
      const g = document.createElement('div');
      g.className = 'grup-data'; g.textContent = grup; el.converses.appendChild(g); grupAnterior = grup;
    }
    const fila = document.createElement('div');
    fila.className = 'conv' + (c.id === estat.actual ? ' activa' : '');
    const b = document.createElement('button');
    b.className = 'titol'; b.textContent = c.titol || 'Conversa nova';
    b.onclick = () => { estat.actual = c.id; desa(); pintaTot(); tancaMenu(); };
    const x = document.createElement('button');
    x.className = 'esborra'; x.textContent = '×'; x.setAttribute('aria-label', 'Esborra «' + (c.titol || 'conversa') + '»');
    x.onclick = () => {
      if (!confirm('Vols esborrar aquesta conversa?')) return;
      estat.converses = estat.converses.filter((y) => y.id !== c.id);
      if (estat.actual === c.id) estat.actual = null;
      desa(); pintaTot();
    };
    fila.append(b, x);
    el.converses.appendChild(fila);
  });
}
function notaSistema(text) {
  const n = document.createElement('div');
  n.className = 'nota-sistema'; n.textContent = text;
  el.missatges.appendChild(n); baixa();
}
function nodeMissatge(m, idx, total) {
  const div = document.createElement('div');
  div.className = 'msg ' + (m.rol === 'user' ? 'usuari' : 'ia');
  if (m.rol === 'nota') {
    div.className = 'nota-sistema'; div.textContent = m.text;
    return div;
  }
  if (m.rol === 'user') {
    const b = document.createElement('div');
    b.className = 'bombolla'; b.textContent = m.text;
    div.appendChild(b);
    return div;
  }
  div.innerHTML = '<img class="avatar" src="./icon.svg" alt="" /><div class="cos"><div class="text"></div><div class="accions"></div></div>';
  pintaResposta(div, m.text);
  const acc = div.querySelector('.accions');
  const boto = (t, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = f; acc.appendChild(b); return b; };
  boto('Copia', async (e) => { try { await navigator.clipboard.writeText(separaPensament(m.text).resposta); e.target.textContent = 'Copiat ✓'; setTimeout(() => (e.target.textContent = 'Copia'), 1500); } catch (_) {} });
  if ('speechSynthesis' in window) boto('Escolta', () => llegeix(separaPensament(m.text).resposta, true));
  if (idx === total - 1) boto('Torna-ho a provar', () => regenera());
  return div;
}
function pintaResposta(div, text, viu) {
  const { pensament, resposta, pensant } = separaPensament(text);
  const t = div.querySelector('.text');
  let html = '';
  if (pensament) html += `<details class="pensament"${pensant ? ' open' : ''}><summary>${pensant ? 'Pensant…' : 'Com ho he pensat'}</summary>${markdown(pensament)}</details>`;
  html += markdown(resposta);
  t.innerHTML = html;
  t.classList.toggle('cursor', !!viu);
}
function pintaMissatges() {
  const c = conversaActual();
  el.missatges.innerHTML = '';
  const buida = !c || !c.missatges.length;
  el.benvinguda.hidden = !buida;
  if (c) c.missatges.forEach((m, i) => el.missatges.appendChild(nodeMissatge(m, i, c.missatges.length)));
  baixa();
}
function pintaMemoria() {
  el.compta.textContent = estat.records.length;
  el.llistaMemoria.innerHTML = '';
  if (!estat.records.length) {
    el.llistaMemoria.innerHTML = '<li class="buida">Encara no recordo res. Prova de dir-me «recorda que…».</li>';
    return;
  }
  estat.records.forEach((r, i) => {
    const li = document.createElement('li');
    const s = document.createElement('span'); s.textContent = r;
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Oblida «' + r + '»');
    x.onclick = () => { estat.records.splice(i, 1); desa(); pintaMemoria(); };
    li.append(s, x); el.llistaMemoria.appendChild(li);
  });
}
async function pintaModels() {
  el.models.innerHTML = '';
  for (const [k, m] of Object.entries(MODELS)) {
    const desat = await hasModelInCache(idModel(k)).catch(() => false);
    const l = document.createElement('label');
    l.className = 'model';
    l.innerHTML = `<input type="radio" name="model" value="${k}" ${estat.model === k ? 'checked' : ''} /><span><b>${m.nom} <small>· necessita ${m.mida} de memòria gràfica</small>${desat ? '<span class="desat">✓ guardat</span>' : ''}</b><small>${m.desc}</small></span>`;
    l.querySelector('input').onchange = () => { estat.model = k; desa(); actualitzaPensa(); if (motor) preparaMotor().catch(() => {}); else posaEstat(`${MODELS[k].nom} · es carregarà en escriure`); };
    el.models.appendChild(l);
  }
}
function actualitzaPensa() {
  el.pensaEtiqueta.hidden = !MODELS[estat.model].pensa;
  el.pensa.checked = !!estat.pensa;
}
function pintaTons() {
  el.tons.querySelectorAll('[data-to]').forEach((b) => b.setAttribute('aria-checked', b.dataset.to === estat.to ? 'true' : 'false'));
}
function pintaTot() { pintaConverses(); pintaMissatges(); pintaMemoria(); pintaTons(); actualitzaPensa(); }
function baixa() { el.xat.scrollTop = el.xat.scrollHeight; }

/* ---------- Conversa ---------- */
function asseguraConversa(primerText) {
  let c = conversaActual();
  if (!c) {
    c = { id: nouId(), titol: '', creada: Date.now(), missatges: [] };
    estat.converses.push(c); estat.actual = c.id;
  }
  if (!c.titol && primerText) c.titol = primerText.replace(/\s+/g, ' ').slice(0, 48) + (primerText.length > 48 ? '…' : '');
  return c;
}
function modeGenerant(on) {
  generant = on;
  el.envia.hidden = on; el.atura.hidden = !on;
  el.envia.disabled = !el.entrada.value.trim();
  posaEstat(on ? 'Escrivint…' : `${MODELS[estat.model].nom} · a punt`, on ? 'treballa' : (motor ? 'llest' : ''));
}
async function respon(c) {
  const node = document.createElement('div');
  node.className = 'msg ia';
  node.innerHTML = '<img class="avatar" src="./icon.svg" alt="" /><div class="cos"><div class="text cursor"></div></div>';
  el.missatges.appendChild(node); baixa();
  let text = '';
  try {
    const m = await preparaMotor();
    modeGenerant(true);
    const opcions = { messages: historial(c.missatges), stream: true, temperature: 0.7, top_p: 0.9, max_tokens: 1200 };
    if (MODELS[estat.model].pensa) opcions.extra_body = { enable_thinking: !!estat.pensa };
    const flux = await m.chat.completions.create(opcions);
    let ultim = 0;
    for await (const tros of flux) {
      text += tros.choices[0]?.delta?.content || '';
      const ara = performance.now();
      if (ara - ultim > 50) { pintaResposta(node, text, true); baixa(); ultim = ara; }
    }
  } catch (err) {
    console.error(err);
    if (!text) { node.remove(); modeGenerant(false); return; }
  }
  modeGenerant(false);
  text = text.trim() || '…';
  c.missatges.push({ rol: 'assistant', text });
  desa();
  pintaMissatges();
  if (estat.llegeix) llegeix(separaPensament(text).resposta);
}
async function envia(text) {
  text = text.trim();
  if (!text || generant) return;
  const c = asseguraConversa(text);
  c.missatges.push({ rol: 'user', text });
  desa(); pintaConverses(); pintaMissatges();
  el.entrada.value = ''; ajustaAlcada();
  const nota = ordreMemoria(text);
  if (nota) { c.missatges.push({ rol: 'nota', text: nota }); desa(); pintaMissatges(); }
  await respon(c);
}
async function regenera() {
  const c = conversaActual();
  if (!c || generant) return;
  if (c.missatges.length && c.missatges[c.missatges.length - 1].rol === 'assistant') c.missatges.pop();
  desa(); pintaMissatges();
  await respon(c);
}

/* ---------- Veu ---------- */
let veus = [];
if ('speechSynthesis' in window) {
  const omple = () => (veus = speechSynthesis.getVoices());
  omple(); speechSynthesis.onvoiceschanged = omple;
}
function llegeix(text, forcat) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(textPla(text));
  const veu = veus.find((v) => /^ca(-|_|$)/i.test(v.lang));
  if (!veu && !forcat) return; // sense veu catalana, només llegim si ho demanen
  if (veu) u.voice = veu;
  u.lang = 'ca-ES';
  speechSynthesis.speak(u);
}
const Reconeixement = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!Reconeixement) el.dicta.hidden = true;
else {
  let rec = null;
  el.dicta.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new Reconeixement();
    rec.lang = 'ca-ES'; rec.interimResults = true; rec.continuous = false;
    const base = el.entrada.value ? el.entrada.value + ' ' : '';
    rec.onresult = (e) => {
      el.entrada.value = base + [...e.results].map((r) => r[0].transcript).join('');
      ajustaAlcada();
    };
    rec.onend = () => { rec = null; el.dicta.classList.remove('actiu'); el.entrada.focus(); };
    rec.onerror = () => { rec = null; el.dicta.classList.remove('actiu'); };
    el.dicta.classList.add('actiu');
    rec.start();
  };
}

/* ---------- Esdeveniments ---------- */
function ajustaAlcada() {
  el.entrada.style.height = 'auto';
  el.entrada.style.height = Math.min(el.entrada.scrollHeight, 200) + 'px';
  el.envia.disabled = !el.entrada.value.trim();
}
el.entrada.addEventListener('input', ajustaAlcada);
el.entrada.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); envia(el.entrada.value); }
});
el.form.addEventListener('submit', (e) => { e.preventDefault(); envia(el.entrada.value); });
el.atura.onclick = () => { if (motor) motor.interruptGenerate(); };
$('suggeriments').addEventListener('click', (e) => { const b = e.target.closest('button[data-p]'); if (b) envia(b.dataset.p); });
el.tons.addEventListener('click', (e) => { const b = e.target.closest('[data-to]'); if (!b) return; estat.to = b.dataset.to; desa(); pintaTons(); });
el.pensa.onchange = () => { estat.pensa = el.pensa.checked; desa(); };
$('nova').onclick = () => { estat.actual = null; desa(); pintaTot(); tancaMenu(); el.entrada.focus(); };
$('obre-memoria').onclick = () => { pintaMemoria(); el.memoria.showModal(); };
$('afegeix-record').onclick = () => {
  const v = $('nou-record').value.trim();
  if (!v) return;
  estat.records.push(v); $('nou-record').value = ''; desa(); pintaMemoria();
};
$('nou-record').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('afegeix-record').click(); } });
$('obre-ajustos').onclick = () => { el.nom.value = estat.nom; el.llegeix.checked = estat.llegeix; pintaModels(); el.ajustos.showModal(); };
el.nom.oninput = () => { estat.nom = el.nom.value.trim(); desa(); };
el.llegeix.onchange = () => { estat.llegeix = el.llegeix.checked; desa(); };
$('esborra-tot').onclick = () => {
  if (!confirm('S’esborraran totes les converses i tot el que recordo. Vols continuar?')) return;
  estat.converses = []; estat.actual = null; estat.records = []; desa(); pintaTot(); el.ajustos.close();
};
$('exporta').onclick = () => {
  const c = conversaActual();
  if (!c || !c.missatges.length) return;
  const md = `# ${c.titol}\n\n` + c.missatges.filter((m) => m.rol !== 'nota').map((m) => (m.rol === 'user' ? '**Tu:** ' : '**Tiramisú:** ') + separaPensament(m.text).resposta).join('\n\n') + '\n';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
  a.download = (c.titol || 'conversa').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 40).trim() + '.md';
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const tancaMenu = () => el.app.classList.remove('menu-obert');
$('obre-lateral').onclick = () => el.app.classList.add('menu-obert');
$('tanca-lateral').onclick = tancaMenu;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') tancaMenu(); });

/* ---------- Arrencada ---------- */
(async function arrenca() {
  pintaTot(); ajustaAlcada();
  const gpu = navigator.gpu ? await navigator.gpu.requestAdapter().catch(() => null) : null;
  if (!gpu) { $('sense-webgpu').hidden = false; return; }
  f16 = gpu.features.has('shader-f16');
  const desat = await hasModelInCache(idModel(estat.model)).catch(() => false);
  if (desat) preparaMotor().catch(() => {}); // si ja el té, el desperta de seguida
  else posaEstat(`${MODELS[estat.model].nom} · es descarregarà en escriure`);
  el.entrada.focus();
})();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
