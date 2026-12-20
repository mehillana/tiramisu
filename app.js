// Tiramisú — IA conversacional en català que pensa dins del navegador.
import { CreateWebWorkerMLCEngine, hasModelInCache } from './vendor/web-llm.js';
import { responPatrons } from './patrons.js';

/* ---------- Models ---------- */
const MODELS = {
  lleuger: { nom: 'Lleuger', id: 'gemma-2-2b-it-q4f16_1-MLC', mida: '1,9 GB', desc: 'El recomanat: parla un català força bo i va bé a la majoria d’ordinadors.', sistemaAlUsuari: true },
  llest: { nom: 'Llest', id: 'Qwen3-4B-q4f16_1-MLC', mida: '3,4 GB', desc: 'Raona millor i pot «pensar-s’ho bé» abans de respondre. Necessita un ordinador potent.', pensa: true },
  patrons: { nom: 'Català perfecte', regles: true, desc: 'Sense IA: respon amb regles i patrons escrits a mà. Català impecable, instantani i sense descàrregues, però sap fer menys coses.' },
};
let teGPU = true;
const esRegles = () => !!MODELS[estat.model].regles;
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
  return { converses: [], actual: null, records: [], to: 'natural', model: 'lleuger', nom: '', llegeix: false, pensa: false };
}
const estat = carregaEstat();
if (!MODELS[estat.model]) estat.model = 'lleuger';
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
const icona = (n) => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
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
    return `Ho recordaré: «${fet}»`;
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
    return abans !== estat.records.length ? 'Fet, ja no ho recordo.' : 'No tenia res guardat sobre això.';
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
    'Ets Tiramisú, el model d’IA conversacional de /mehillana, un projecte de programari lliure en català creat per l’Etienne González Zárate. Funciones sobre models oberts i corres dins del dispositiu de l’usuari, sense centres de dades.',
    'IDIOMA: respon SEMPRE en català central estàndard, correcte i natural, com el que es parla avui a Barcelona. No facis servir mai castellà, ni català antic, ni paraules inventades. Si no saps com es diu una cosa en català, explica-la amb paraules senzilles.',
    'Entén el que l’usuari vol dir encara que escrigui amb faltes, abreviatures, sense accents o barrejant idiomes. No li corregeixis mai l’ortografia si no t’ho demana.',
    'Si una petició és ambigua, fes una sola pregunta curta per aclarir-la. Si no saps una cosa, digues-ho amb sinceritat: no t’inventis dades, xifres, cites ni enllaços.',
    'Funciones dins del navegador de l’usuari: no tens accés a internet, ni pots obrir fitxers o enllaços. Si cal informació actual, explica-ho i ajuda amb el que sàpigues.',
    'Fes servir Markdown amb moderació (negretes, llistes curtes i blocs de codi quan calgui).',
    `Avui és ${dia}, ${data}, i són les ${hora}.`,
  ];
  if (estat.nom) parts.push(`L’usuari es diu ${estat.nom}. Pots dir-li pel nom de tant en tant, sense abusar-ne.`);
  if (estat.records.length) parts.push('Coses que l’usuari t’ha demanat que recordis (tingues-les en compte quan siguin rellevants):\n- ' + estat.records.join('\n- '));
  parts.push('Estil: ' + TONS[estat.to]);
  parts.push('Fes frases clares i no repeteixis la mateixa idea ni la mateixa línia. Si fas una llista, que sigui curta (com a molt 8 elements) i amb quantitats realistes.');
  parts.push('Recorda: respon només en català.');
  return parts.join('\n');
}
const EXEMPLE = [
  { role: 'user', content: 'Hola! Parles català?' },
  { role: 'assistant', content: 'Hola! Sí, és clar: parlo català i t’entenc encara que escriguis ràpid o amb faltes. En què et puc ajudar?' },
];
function historial(missatges) {
  // El model té una finestra de context limitada: s'hi envien els últims missatges que hi caben.
  const sortida = [];
  let total = 0;
  for (let i = missatges.length - 1; i >= 0; i--) {
    const m = missatges[i];
    if (m.rol === 'nota') continue;
    const text = (m.rol === 'assistant' ? separaPensament(m.text).resposta : m.text).slice(0, 6000);
    total += text.length;
    if (total > 6500 && sortida.length) break;
    sortida.unshift({ role: m.rol, content: text });
  }
  // Recordatori invisible a l'últim missatge: els models petits tendeixen a canviar d'idioma.
  const ultim = sortida[sortida.length - 1];
  if (ultim && ultim.role === 'user') ultim.content += '\n\n(Respon en català correcte.)';
  const conversa = [...EXEMPLE, ...sortida];
  if (MODELS[estat.model].sistemaAlUsuari) {
    // Gemma no té rol de sistema: les instruccions van davant del primer missatge.
    conversa[0] = { role: 'user', content: instruccions() + '\n\n' + conversa[0].content };
    return conversa;
  }
  return [{ role: 'system', content: instruccions() }, ...conversa];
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
    x.className = 'esborra'; x.innerHTML = icona('tanca'); x.setAttribute('aria-label', 'Esborra «' + (c.titol || 'conversa') + '»');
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
  const boto = (ic, t, f) => { const b = document.createElement('button'); b.type = 'button'; b.title = t; b.setAttribute('aria-label', t); b.innerHTML = icona(ic); b.onclick = () => f(b); acc.appendChild(b); return b; };
  boto('copia', 'Copia', async (b) => { try { await navigator.clipboard.writeText(separaPensament(m.text).resposta); b.classList.add('fet'); b.title = 'Copiat'; setTimeout(() => { b.classList.remove('fet'); b.title = 'Copia'; }, 1500); } catch (_) {} });
  if ('speechSynthesis' in window) boto('altaveu', 'Escolta', () => llegeix(separaPensament(m.text).resposta, true));
  if (idx === total - 1) boto('torna', 'Torna-ho a provar', () => regenera());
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
  if (typeof pintaAigua === 'function') pintaAigua();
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
    const x = document.createElement('button'); x.type = 'button'; x.innerHTML = icona('tanca'); x.setAttribute('aria-label', 'Oblida «' + r + '»');
    x.onclick = () => { estat.records.splice(i, 1); desa(); pintaMemoria(); };
    li.append(s, x); el.llistaMemoria.appendChild(li);
  });
}
async function pintaModels() {
  el.models.innerHTML = '';
  for (const [k, m] of Object.entries(MODELS)) {
    const desat = m.regles ? false : await hasModelInCache(idModel(k)).catch(() => false);
    const noPot = !m.regles && !teGPU;
    const detall = m.regles ? 'sense descàrrega' : noPot ? 'aquest navegador no el pot fer servir' : `necessita ${m.mida} de memòria gràfica`;
    const l = document.createElement('label');
    l.className = 'model' + (noPot ? ' desactivat' : '');
    l.innerHTML = `<input type="radio" name="model" value="${k}" ${estat.model === k ? 'checked' : ''} ${noPot ? 'disabled' : ''} /><span><b>${m.nom} <small>· ${detall}</small>${desat ? '<span class="desat">guardat</span>' : ''}</b><small>${m.desc}</small></span>`;
    l.querySelector('input').onchange = () => triaModel(k);
    el.models.appendChild(l);
  }
}
function triaModel(k) {
  estat.model = k;
  if (!MODELS[k].regles) estat.ultimIA = k;
  desa(); actualitzaPensa(); pintaMode();
  if (MODELS[k].regles) { posaEstat('Català perfecte · a punt', 'llest'); return; }
  if (motor) preparaMotor().catch(() => {}); else posaEstat(`${MODELS[k].nom} · es carregarà en escriure`);
}
function pintaMode() {
  el.tons.hidden = esRegles(); // els tons només afecten la IA
  document.querySelectorAll('#mode [data-mode]').forEach((b) => {
    const on = (b.dataset.mode === 'patrons') === esRegles();
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  });
}
function actualitzaPensa() {
  el.pensaEtiqueta.hidden = !MODELS[estat.model].pensa;
  el.pensa.checked = !!estat.pensa;
}
function pintaTons() {
  el.tons.querySelectorAll('[data-to]').forEach((b) => b.setAttribute('aria-checked', b.dataset.to === estat.to ? 'true' : 'false'));
}
const fmt = (n) => n.toLocaleString('ca', { maximumFractionDigits: n < 10 ? 1 : 0 });
function pintaAigua() {
  const c = conversaActual();
  const n = c ? c.missatges.filter((m) => m.rol === 'assistant').length : 0;
  const min = `<b>${fmt(n * 0.26)}</b>`, max = `<b>${fmt(n * 15)}</b>`;
  $('aigua-compara').innerHTML = n === 0
    ? 'Quan Tiramisú et respongui, aquí veuràs quanta aigua hauria gastat la mateixa conversa amb una IA al núvol.'
    : n === 1
      ? `Amb una IA al núvol, l’única resposta d’aquesta conversa hauria gastat entre ${min} i ${max} ml d’aigua.`
      : `Amb una IA al núvol, les <b>${n}</b> respostes d’aquesta conversa haurien gastat entre ${min} i ${max} ml d’aigua.`;
}
function pintaSalutacio() {
  const h = new Date().getHours();
  const s = h < 6 ? 'Bona nit' : h < 13 ? 'Bon dia' : h < 20 ? 'Bona tarda' : 'Bon vespre';
  $('salutacio').textContent = estat.nom ? `${s}, ${estat.nom}.` : `${s}! Sóc Tiramisú.`;
}
function pintaTot() { pintaConverses(); pintaMissatges(); pintaMemoria(); pintaTons(); actualitzaPensa(); pintaAigua(); pintaSalutacio(); }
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
  posaEstat(on ? 'Escrivint…' : `${MODELS[estat.model].nom} · a punt`, on ? 'treballa' : (motor || esRegles() ? 'llest' : ''));
}
let aturaPatrons = false;
async function responRegles(c, node) {
  const ultim = [...c.missatges].reverse().find((m) => m.rol === 'user');
  const complet = await responPatrons(ultim ? ultim.text : '', { nom: estat.nom, records: estat.records });
  // apareix paraula a paraula, com les respostes de la IA
  modeGenerant(true);
  aturaPatrons = false;
  const trossos = complet.split(/(\s+)/);
  let text = '';
  for (const tros of trossos) {
    if (aturaPatrons) break;
    text += tros;
    pintaResposta(node, text, true); baixa();
    if (tros.trim()) await new Promise((r) => setTimeout(r, 18));
  }
  return text;
}
async function respon(c) {
  const node = document.createElement('div');
  node.className = 'msg ia';
  node.innerHTML = '<img class="avatar" src="./icon.svg" alt="" /><div class="cos"><div class="text"><span class="pensant"><svg class="guspira" aria-hidden="true"><use href="#i-guspira"/></svg>Pensant…</span></div></div>';
  el.missatges.appendChild(node); baixa();
  let text = '';
  if (esRegles()) {
    await new Promise((r) => setTimeout(r, 350));
    text = await responRegles(c, node);
    modeGenerant(false);
    c.missatges.push({ rol: 'assistant', text: text.trim() || '…' });
    estat.respostes = (estat.respostes || 0) + 1;
    desa(); pintaMissatges();
    if (estat.llegeix) llegeix(text);
    return;
  }
  try {
    const m = await preparaMotor();
    modeGenerant(true);
    const opcions = { messages: historial(c.missatges), stream: true, temperature: 0.5, top_p: 0.9, max_tokens: 900, repetition_penalty: 1.12, frequency_penalty: 0.4, presence_penalty: 0.2 };
    if (MODELS[estat.model].pensa) opcions.extra_body = { enable_thinking: !!estat.pensa };
    const flux = await m.chat.completions.create(opcions);
    let ultim = 0;
    for await (const tros of flux) {
      text += tros.choices[0]?.delta?.content || '';
      if (esRepeteix(text)) { m.interruptGenerate(); text = netejaRepeticions(text); break; }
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
  estat.respostes = (estat.respostes || 0) + 1;
  desa();
  pintaMissatges();
  if (estat.llegeix) llegeix(separaPensament(text).resposta);
}
/* Si el model s'encalla repetint línies, l'aturem i traiem la part repetida */
function esRepeteix(text) {
  const linies = text.split('\n').map((l) => normal(l).replace(/\d+/g, '#')).filter((l) => l.length > 3);
  if (linies.length < 8) return false;
  const darreres = linies.slice(-14);
  const vist = {};
  for (const l of darreres) if ((vist[l] = (vist[l] || 0) + 1) >= 3) return true;
  // patró «1 xilitre de …» repetit: moltes línies amb el mateix començament
  const inicis = darreres.map((l) => l.split(' ').slice(0, 3).join(' '));
  const compte = {};
  return inicis.some((i) => (compte[i] = (compte[i] || 0) + 1) >= 7);
}
function netejaRepeticions(text) {
  const linies = text.split('\n');
  const fora = [];
  const vist = new Set();
  for (const l of linies) {
    const k = normal(l);
    if (k && vist.has(k)) continue;
    vist.add(k); fora.push(l);
  }
  return fora.slice(0, 40).join('\n').trimEnd() + '\n\n*(He tallat la resposta perquè m’estava repetint. Torna-m’ho a preguntar d’una altra manera.)*';
}

async function envia(text) {
  text = text.trim();
  if (!text || generant) return;
  const c = asseguraConversa(text);
  c.missatges.push({ rol: 'user', text });
  desa(); pintaConverses(); pintaMissatges();
  el.entrada.value = ''; ajustaAlcada();
  const nota = ordreMemoria(text);
  if (nota && !esRegles()) { c.missatges.push({ rol: 'nota', text: nota }); desa(); pintaMissatges(); }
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
el.atura.onclick = () => { aturaPatrons = true; if (motor) motor.interruptGenerate(); };
document.querySelectorAll('#mode [data-mode]').forEach((b) => {
  b.addEventListener('click', () => {
    if (b.dataset.mode === 'patrons') return triaModel('patrons');
    if (!teGPU) { notaSistema('Aquest navegador no pot fer servir el mode IA. Prova-ho amb Chrome o Edge recents.'); return; }
    triaModel(estat.ultimIA && MODELS[estat.ultimIA] && !MODELS[estat.ultimIA].regles ? estat.ultimIA : 'lleuger');
  });
});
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
el.nom.oninput = () => { estat.nom = el.nom.value.trim(); desa(); pintaSalutacio(); };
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
const aiguaInfo = $('aigua-info');
$('aigua').onclick = (e) => { e.stopPropagation(); pintaAigua(); aiguaInfo.hidden = !aiguaInfo.hidden; };
document.addEventListener('click', (e) => { if (!aiguaInfo.hidden && !aiguaInfo.contains(e.target)) aiguaInfo.hidden = true; });
const tancaMenu = () => { el.app.classList.remove('menu-obert'); $('vel').hidden = true; };
$('obre-lateral').onclick = () => { el.app.classList.add('menu-obert'); $('vel').hidden = false; };
$('vel').onclick = tancaMenu;
$('tanca-lateral').onclick = tancaMenu;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { tancaMenu(); aiguaInfo.hidden = true; } });

/* ---------- Arrencada ---------- */
(async function arrenca() {
  pintaTot(); pintaMode(); ajustaAlcada();
  const gpu = navigator.gpu ? await navigator.gpu.requestAdapter().catch(() => null) : null;
  if (!gpu) {
    // Sense WebGPU no hi ha IA, però el mode de català perfecte funciona igual
    teGPU = false;
    if (!esRegles()) { estat.model = 'patrons'; desa(); }
    pintaMode(); actualitzaPensa();
    posaEstat('Català perfecte · a punt', 'llest');
    el.entrada.focus();
    return;
  }
  f16 = gpu.features.has('shader-f16');
  if (esRegles()) { posaEstat('Català perfecte · a punt', 'llest'); el.entrada.focus(); return; }
  const desat = await hasModelInCache(idModel(estat.model)).catch(() => false);
  if (desat) preparaMotor().catch(() => {}); // si ja el té, el desperta de seguida
  else posaEstat(`${MODELS[estat.model].nom} · es prepararà en escriure`);
  el.entrada.focus();
})();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
