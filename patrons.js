// Tiramisú · mode «Català perfecte»: respon amb regles i patrons, sense cap model d'IA.
// Tot el que diu està escrit a mà, així que el català és impecable. A canvi, sap fer menys coses.

const normal = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const tria = (llista) => llista[Math.floor(Math.random() * llista.length)];
const num = (n, dec = 4) => Number(n).toLocaleString('ca', { maximumFractionDigits: dec });

/* ---------- Càlcul segur (sense eval) ---------- */
function calcula(expr) {
  let e = normal(expr)
    .replace(/elevat a/g, '^').replace(/dividit per|dividit entre|entre/g, '/')
    .replace(/multiplicat per|per|x(?=\s*[\d(])/g, '*').replace(/mes/g, '+').replace(/menys/g, '-')
    .replace(/(\d),(\d)/g, '$1.$2').replace(/[^\d.+\-*/^()%\s]/g, '');
  if (!/\d/.test(e) || !/[+\-*/^%]/.test(e)) return null;
  const t = e.match(/\d+(?:\.\d+)?|[+\-*/^()%]/g);
  if (!t) return null;
  let i = 0;
  const mira = () => t[i];
  const pren = () => t[i++];
  function primari() {
    const x = pren();
    if (x === '(') { const v = suma(); if (pren() !== ')') throw 0; return v; }
    if (x === '-') return -primari();
    if (x === '+') return primari();
    const v = parseFloat(x);
    if (Number.isNaN(v)) throw 0;
    if (mira() === '%') { pren(); return v / 100; }
    return v;
  }
  function potencia() { let b = primari(); while (mira() === '^') { pren(); b = Math.pow(b, primari()); } return b; }
  function producte() {
    let v = potencia();
    while (mira() === '*' || mira() === '/') { const o = pren(); const d = potencia(); v = o === '*' ? v * d : v / d; }
    return v;
  }
  function suma() {
    let v = producte();
    while (mira() === '+' || mira() === '-') { const o = pren(); const d = producte(); v = o === '+' ? v + d : v - d; }
    return v;
  }
  try {
    const v = suma();
    if (i !== t.length || !Number.isFinite(v)) return null;
    return v;
  } catch (_) { return null; }
}

/* ---------- Dates ---------- */
const MESOS = ['gener', 'febrer', 'marc', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'];
const FESTES = [
  [/nadal/, 12, 25, 'Nadal'], [/cap d'any|any nou/, 1, 1, 'Cap d’Any'], [/reis/, 1, 6, 'Reis'],
  [/sant jordi/, 4, 23, 'Sant Jordi'], [/sant joan|revetlla/, 6, 24, 'Sant Joan'], [/diada|11 de setembre/, 9, 11, 'la Diada'],
  [/la merce/, 9, 24, 'la Mercè'], [/castanyada|tots sants/, 11, 1, 'la Castanyada'], [/sant esteve/, 12, 26, 'Sant Esteve'],
];
function diesFins(mes, dia) {
  const avui = new Date(); avui.setHours(0, 0, 0, 0);
  let d = new Date(avui.getFullYear(), mes - 1, dia);
  if (d < avui) d = new Date(avui.getFullYear() + 1, mes - 1, dia);
  return { dies: Math.round((d - avui) / 86400000), data: d };
}
const dataLlarga = (d) => d.toLocaleDateString('ca', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/* ---------- Conversions ---------- */
const CONVERSIONS = [
  { de: /(km|quilometres?)/, a: /(milles?)/, f: (v) => v / 1.609344, u: ['km', 'milles'] },
  { de: /(milles?)/, a: /(km|quilometres?)/, f: (v) => v * 1.609344, u: ['milles', 'km'] },
  { de: /(kg|quilos?|quilograms?)/, a: /(lliures?)/, f: (v) => v * 2.20462, u: ['kg', 'lliures'] },
  { de: /(lliures?)/, a: /(kg|quilos?)/, f: (v) => v / 2.20462, u: ['lliures', 'kg'] },
  { de: /(cm|centimetres?)/, a: /(polzades?)/, f: (v) => v / 2.54, u: ['cm', 'polzades'] },
  { de: /(polzades?)/, a: /(cm|centimetres?)/, f: (v) => v * 2.54, u: ['polzades', 'cm'] },
  { de: /(graus? )?(c|celsius|centigrads?)\b/, a: /(f|fahrenheit)\b/, f: (v) => v * 9 / 5 + 32, u: ['°C', '°F'] },
  { de: /(graus? )?(f|fahrenheit)\b/, a: /(c|celsius|centigrads?)\b/, f: (v) => (v - 32) * 5 / 9, u: ['°F', '°C'] },
  { de: /(euros?|€)/, a: /(pessetes?|pts)/, f: (v) => v * 166.386, u: ['€', 'pessetes'] },
  { de: /(pessetes?|pts)/, a: /(euros?|€)/, f: (v) => v / 166.386, u: ['pessetes', '€'] },
  { de: /(metres?|m)\b/, a: /(peus?)/, f: (v) => v * 3.28084, u: ['m', 'peus'] },
  { de: /(litres?|l)\b/, a: /(galons?)/, f: (v) => v / 3.78541, u: ['litres', 'galons'] },
];

/* ---------- Coneixement fix ---------- */
const EINES = {
  lavender: 'Lavender és el calendari de /mehillana: hi escrius frases com «dinar amb la Marta dijous a les 2» i ho entén i ho posa a l’agenda.',
  naan: 'Naan és el xat de /mehillana: crees una sala, envies l’enllaç i ja parleu, amb missatges xifrats, enquestes, llistes i notes de veu.',
  localteach: 'LocalTeach és l’alternativa lliure a Google Classroom: classes, tasques i correccions sense dependre de cap gran empresa.',
  ateneu: 'Ateneu és la plataforma de cursos gratuïts en català de /mehillana, amb lliçons interactives i, en acabar, un certificat imprimible.',
  noseque: 'Noséquè és la col·lecció d’articles curts de /mehillana sobre llengua, geografia, cultura i gastronomia. Té un cercador i tot.',
  chaufa: 'Chaufa és un llenguatge de programació minimalista: /text per mostrar coses i :funció per fer-ne. Té una consola amb :help.',
  'la conferencia': 'La Conferència és el webcòmic satíric de /mehillana sobre l’actualitat política, dibuixat per l’Etienne.',
  farmia: 'Farmia és un joc de gestió ambientat en un poble de muntanya: cuida l’hort, ajuda els veïns i descobreix la Dama del cim.',
  projectai: 'ProjectAI és l’eina de /mehillana per organitzar projectes i tasques.',
  tiramisu: 'Sóc jo! Tiramisú és el model de /mehillana. Tinc dos modes: la IA, que corre dins del teu navegador, i aquest, el de català perfecte, que funciona amb regles.',
};

const ACUDITS = [
  'Per què els ocells no fan servir Facebook? Perquè ja tenen Twitter.',
  'Què li diu un ou a una paella? Em tens fregit.',
  'Com es diu un gos que fa màgia? Un labracadabrador.',
  'Què fa una abella al gimnàs? Zum-ba.',
  'Doctor, doctor, tinc tendència a parlar sol. — I per què ho diu? — Perquè ningú m’escolta.',
  'Saps per què el llibre de matemàtiques està trist? Perquè té massa problemes.',
];

/* ---------- Noséquè: articles per respondre preguntes ---------- */
let articles = null;
async function carregaArticles() {
  if (articles) return articles;
  const h = location.hostname;
  const urls = h.endsWith('mehillana.cat')
    ? ['https://noseque.mehillana.cat/articles.json', 'https://mehillana.github.io/noseque/articles.json']
    : ['https://mehillana.github.io/noseque/articles.json', '../noseque/articles.json'];
  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (r.ok) { articles = await r.json(); return articles; }
    } catch (_) { /* provem la següent */ }
  }
  articles = [];
  return articles;
}
const BUIDES = new Set('el la els les un una uns unes de del dels a al als i o que qui com quan on per amb sense sobre en es em et li ho hi ens us se ja mes molt poc tant parla parlam explicam explica digues sabies saps sap coses cosa algo alguna res me te ni'.split(' '));
async function cercaArticle(pregunta) {
  const llista = await carregaArticles();
  const paraules = normal(pregunta).replace(/[^a-z0-9' ]/g, ' ').split(' ').map((p) => p.replace(/^[a-z]'/, '').replace(/'[a-z]+$/, '')).filter((p) => p.length > 2 && !BUIDES.has(p) && !/^\d+$/.test(p));
  if (!paraules.length) return null;
  let millor = null, punts = 0;
  for (const a of llista) {
    const titol = normal(a.titol);
    const cos = normal((a.explicacio || []).join(' '));
    let p = 0, encerts = 0;
    for (const w of paraules) {
      const arrel = w.length > 5 ? w.slice(0, w.length - 1) : w;
      if (titol.includes(arrel)) { p += 3; encerts++; }
      else if (cos.includes(arrel)) { p += 1; encerts++; }
    }
    // Cal que hi coincideixin almenys dues paraules (o l'única que hi ha) perquè no surtin articles que no hi tenen res a veure
    if (encerts < Math.min(2, paraules.length)) p = 0;
    if (p > punts) { punts = p; millor = a; }
  }
  return punts >= 4 || (paraules.length === 1 && punts >= 3) ? millor : null;
}

/* ---------- Respostes ---------- */
export async function responPatrons(text, ctx) {
  const n = normal(text);
  const nom = ctx.nom ? `, ${ctx.nom}` : '';
  const h = new Date().getHours();
  const salut = h < 6 ? 'Bona nit' : h < 13 ? 'Bon dia' : h < 20 ? 'Bona tarda' : 'Bon vespre';

  // Memòria (l'app ja ho desa; aquí només hi responem)
  if (/^(si us plau,? )?recorda/.test(n)) return tria(['Fet! Ho tindré present.', 'D’acord, ja m’ho he apuntat.', 'Entesos, no se m’oblidarà.']);
  if (/^(si us plau,? )?oblida/.test(n)) return 'Fet. Si hi havia res guardat sobre això, ja ho he esborrat.';
  if (/(que|que es el que) (recordes|saps de mi)|que tens guardat/.test(n)) {
    if (!ctx.records.length) return 'Encara no m’has demanat que recordi res. Prova de dir-me «recorda que…».';
    return 'Això és el que recordo:\n\n' + ctx.records.map((r) => `- ${r}`).join('\n');
  }

  // Comptar paraules
  let m = text.match(/(?:compta|quantes paraules te|quantes paraules hi ha a)[^"«“]*["«“](.+?)["»”]/i);
  if (m) {
    const t = m[1];
    const paraules = t.trim().split(/\s+/).filter(Boolean).length;
    return `El text té **${paraules} ${paraules === 1 ? 'paraula' : 'paraules'}** i **${t.length} caràcters** (${t.replace(/\s/g, '').length} sense espais).`;
  }

  // Salutacions i cortesia
  if (/^(hola|bon dia|bona tarda|bon vespre|bona nit|ei|eps|que tal|bones)\b/.test(n) && n.length < 40)
    return tria([`${salut}${nom}! En què et puc ajudar?`, `Hola${nom}! Què et ve de gust fer avui?`, `${salut}${nom}! Aquí em tens.`]);
  if (/^(i tu,? )?(com estas|com va|que tal estas|com et trobes)\b/.test(n)) return tria(['Molt bé, gràcies! Amb ganes de donar-te un cop de mà. I tu, com estàs?', 'Fresc com una rosa, que per a un tiramisú no és poc. I tu?']);
  if (/^(be|molt be|genial|perfecte|tot be|fatal|malament|regular)\b/.test(n) && n.length < 30)
    return /(fatal|malament|regular)/.test(n) ? 'Vaja, ho sento. Si vols parlar-ne o fer alguna cosa per distreure’t, aquí em tens.' : 'Me n’alegro molt! Què fem?';
  if (/^(gracies|merci|moltes gracies|mil gracies|grcs)/.test(n)) return tria(['De res! Per a això hi soc.', 'A tu! Si necessites res més, ja saps on trobar-me.', 'No es mereixen!']);
  if (/^(adeu|fins aviat|fins despres|bona nit|a reveure|ens veiem|deu)\b/.test(n)) return tria([`Fins aviat${nom}!`, 'Adeu! Que vagi molt bé.', 'Fins a la propera! Aquí seré.']);

  // Qui és
  if (/(qui ets|que ets|com et dius|presenta't)/.test(n)) return 'Sóc **Tiramisú**, el model de /mehillana. Ara estàs fent servir el mode **català perfecte**: no és una IA, sinó un conjunt de regles i respostes escrites a mà. Per això el català sempre és correcte, tot i que sé fer menys coses. A Ajustos pots canviar al mode IA.';
  if (/(que (saps|pots) fer|^ajuda[\s.!?]*$|com funciones|^que fas)/.test(n))
    return 'En el mode català perfecte puc:\n\n- dir-te l’**hora**, la **data** i quants **dies falten** per a Nadal, Sant Jordi o qualsevol data;\n- fer **càlculs** («quant és 15% de 80», «(3+4)*2»);\n- **convertir** unitats: km i milles, °C i °F, kg i lliures… i euros a pessetes;\n- **tirar un dau**, fer **cara o creu** o **triar** entre opcions;\n- **comptar** paraules d’un text;\n- **recordar** coses («recorda que…») i dir-te què recordo;\n- parlar-te de les **eines de /mehillana**;\n- explicar-te coses dels **articles de Noséquè** («parla’m del Pirineu francès»);\n- i explicar-te un **acudit**.';

  // Hora i data
  if (/(quina hora|hora es|quina hora tenim)/.test(n)) return `Són les ${new Date().toLocaleTimeString('ca', { hour: '2-digit', minute: '2-digit' })}.`;
  if (/(quin dia|quina data|a quin dia|quin dia de la setmana)/.test(n) && !/falten/.test(n)) return `Avui és ${dataLlarga(new Date())}.`;
  if (/(quants dies|quant falta|falten)/.test(n)) {
    for (const [re, mes, dia, nomFesta] of FESTES) {
      if (re.test(n)) {
        const { dies, data } = diesFins(mes, dia);
        return dies === 0 ? `Avui mateix és ${nomFesta}! Per molts anys!` : `Falten **${dies} ${dies === 1 ? 'dia' : 'dies'}** per a ${nomFesta} (${dataLlarga(data)}).`;
      }
    }
    const m = n.match(/(\d{1,2})(?:\/|-| de )(\d{1,2}|[a-z]+)/);
    if (m) {
      const dia = +m[1];
      const mes = /^\d+$/.test(m[2]) ? +m[2] : MESOS.findIndex((x) => m[2].startsWith(x.slice(0, 3))) + 1;
      if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) {
        const { dies, data } = diesFins(mes, dia);
        return dies === 0 ? 'És avui mateix!' : `Falten **${dies} ${dies === 1 ? 'dia' : 'dies'}** per al ${dataLlarga(data)}.`;
      }
    }
  }

  // Aleatori
  if (/(tira|llenca) (un )?dau/.test(n)) return `🎲 Ha sortit un **${1 + Math.floor(Math.random() * 6)}**.`;
  if (/cara o creu/.test(n)) return `🪙 Ha sortit **${Math.random() < 0.5 ? 'cara' : 'creu'}**.`;
  m = n.match(/(numero|nombre) (aleatori )?(entre|del) (-?\d+) (i|al) (-?\d+)/);
  if (m) { const a = Math.min(+m[4], +m[6]), b = Math.max(+m[4], +m[6]); return `Diria el **${a + Math.floor(Math.random() * (b - a + 1))}**.`; }
  m = text.match(/(?:tria|escull|que prefereixes)[:,]?\s+(?:entre\s+)?(.+)/i);
  if (m) {
    const ops = m[1].split(/\s*(?:,|\bo\b|\bi\b)\s*/i).map((x) => x.replace(/[?.!]+$/, '').trim()).filter(Boolean);
    if (ops.length >= 2) return `Jo triaria **${tria(ops)}**. Però si no et convenç, torna-m’ho a preguntar!`;
  }

  // Conversions
  m = n.replace(/(\d),(\d)/g, '$1.$2').match(/(-?\d+(?:\.\d+)?)\s*(.+?)\s+(?:a|en|son|quants?|quantes)\s+(.+)/);
  if (m) {
    const v = parseFloat(m[1]);
    for (const c of CONVERSIONS) {
      if (c.de.test(m[2]) && c.a.test(m[3])) return `${num(v)} ${c.u[0]} són **${num(c.f(v), 2)} ${c.u[1]}**.`;
    }
  }

  // Percentatges i càlculs
  m = n.replace(/(\d),(\d)/g, '$1.$2').match(/(\d+(?:\.\d+)?)\s*(?:%|per cent) (?:de|del) (\d+(?:\.\d+)?)/);
  if (m) return `El ${num(+m[1])}% de ${num(+m[2])} és **${num(+m[1] * +m[2] / 100)}**.`;
  const sensePregunta = text.replace(/^(quant [eé]s|quant fa|quant s[oó]n|calcula|calcula'm|fes|resol)\s*/i, '').replace(/[?=]+\s*$/, '');
  const v = calcula(sensePregunta);
  if (v !== null) return `${sensePregunta.trim()} = **${num(v, 6)}**`;

  // Acudits
  if (/(acudit|fes-me riure|explica'm una broma|una broma)/.test(n)) return tria(ACUDITS);

  // /mehillana i les seves eines
  if (/mehillana/.test(n) && !/(lavender|naan|ateneu|chaufa|noseque|tiramisu|farmia)/.test(n))
    return '**/mehillana** és el projecte de programari lliure en català de l’Etienne González Zárate, fet des de Sant Cugat. Inclou Lavender, Naan, LocalTeach, Ateneu, Noséquè, Chaufa, La Conferència, Farmia i jo mateix, Tiramisú. Aviat tindrà també un servidor propi, una Raspberry Pi a casa.';
  for (const [clau, desc] of Object.entries(EINES)) {
    if (n.includes(clau)) return desc;
  }

  // Correus i missatges: plantilla per omplir
  if (/(escriu|redacta|ajuda'?m a escriure|fes|prepara)[^.?!]*\b(correu|mail|e-mail|carta|missatge)/.test(n)) {
    const motiu = /(dia lliure|festa|vacances|dilluns|dimarts|dimecres|dijous|divendres)/.test(n)
      ? 'demanar-te un dia lliure el [dia]. Tinc la feina pendent ben organitzada i deixaré [tasca] preparada abans de marxar'
      : '[explica aquí el motiu en una o dues frases]';
    return `Aquí tens una proposta. Canvia el que hi ha entre claudàtors:\n\n**Assumpte:** ${/(dia lliure|festa|vacances)/.test(n) ? 'Petició d’un dia lliure' : '[assumpte]'}\n\nHola, [nom]:\n\nT’escric per ${motiu}.\n\nSi et va bé, m’ho confirmes quan puguis. Moltes gràcies!\n\nSalutacions,\n[el teu nom]\n\n*En el mode català perfecte faig servir plantilles. Per a un text fet a mida, canvia al mode IA a Ajustos.*`;
  }

  // Què sopo? Idees amb el que tens a casa
  if (/(sopar|sopo|dinar|dino|cuinar|cuino|recepta|que (puc )?fer (per|de) (sopar|dinar|menjar))/.test(n)) {
    const te = (x) => new RegExp('\\b' + x).test(n);
    const idees = [];
    if (te('ou') && te('formatge')) idees.push('**Truita de formatge** (10 min): bat dos ous, fon-hi el formatge a la paella i plega-la.');
    if (te('pa') && te('tomaquet')) idees.push('**Pa amb tomàquet** amb el que tinguis al costat: formatge, embotit o una truita.');
    if (te('ou') && te('tomaquet')) idees.push('**Ous remenats amb tomàquet** (10 min): sofregeix el tomàquet tallat i remena-hi els ous.');
    if (te('pasta') || te('macarrons') || te('espaguetis')) idees.push('**Pasta** amb el que tinguis: oli, all i formatge ratllat, o tomàquet triturat.');
    if (te('arros')) idees.push('**Arròs saltat** amb les verdures o l’ou que tinguis.');
    if (!idees.length) idees.push('Digues-me quins ingredients tens (per exemple: «tinc ou, tomàquet i pa») i et proposo un plat ràpid.');
    return idees.join('\n\n');
  }

  // Articles de Noséquè
  const art = await cercaArticle(text);
  if (art) {
    const p = (art.explicacio || [])[0] || '';
    return `**${art.titol}**\n\n${p}\n\n*Ho he tret de Noséquè, la col·lecció d’articles de /mehillana.*`;
  }

  return tria([
    'Aquesta encara no la sé respondre en el mode català perfecte. Pots preguntar-me l’hora, fer càlculs, convertir unitats, tirar un dau o demanar-me que et parli d’algun tema de Noséquè. Escriu «què saps fer?» per veure-ho tot.',
    'Uf, això se m’escapa. En aquest mode funciono amb regles i només sé fer unes quantes coses. Escriu «ajuda» per veure quines, o canvia al mode IA a Ajustos.',
  ]);
}
