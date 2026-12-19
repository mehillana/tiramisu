// Pàgina d'inici de Tiramisú: animacions suaus, demostració del xat i comptador d'aigua.
(function () {
  var redueix = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var h = location.hostname;
  if (h === 'mehillana.cat' || h.endsWith('.mehillana.cat')) {
    var p = document.getElementById('perfil');
    if (p) p.href = 'https://mehillana.cat/';
  }

  // Capçalera amb línia en baixar
  var cap = document.getElementById('cap');
  var marca = function () { cap.classList.toggle('amb-linia', window.scrollY > 8); };
  window.addEventListener('scroll', marca, { passive: true });
  marca();

  // Revela els blocs en entrar a la pantalla
  var revela = [].slice.call(document.querySelectorAll('.revela'));
  if (redueix || !('IntersectionObserver' in window)) {
    revela.forEach(function (e) { e.classList.add('vist'); });
  } else {
    var obs = new IntersectionObserver(function (entrades) {
      entrades.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('vist'); obs.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revela.forEach(function (e, i) {
      e.style.transitionDelay = (i % 3) * 70 + 'ms';
      obs.observe(e);
    });
  }

  // Comptador d'aigua
  var rang = document.getElementById('n-respostes');
  var fmt = function (ml) {
    if (ml >= 1000) return (ml / 1000).toLocaleString('ca', { maximumFractionDigits: 1 }) + ' l';
    return Math.round(ml).toLocaleString('ca') + ' ml';
  };
  function pinta() {
    var n = +rang.value;
    document.getElementById('n-text').textContent = n;
    var baix = n * 0.26, alt = n * 15, max = 500 * 15;
    document.getElementById('t-baix').textContent = fmt(baix);
    document.getElementById('t-alt').textContent = fmt(alt);
    document.getElementById('b-baix').style.width = Math.max(1.5, (baix / max) * 100) + '%';
    document.getElementById('b-alt').style.width = (alt / max) * 100 + '%';
  }
  rang.addEventListener('input', pinta);
  var aigua = document.getElementById('aigua');
  if ('IntersectionObserver' in window && !redueix) {
    var o2 = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { pinta(); o2.disconnect(); } }, { threshold: 0.3 });
    o2.observe(aigua);
  } else pinta();

  // Demostració del xat
  var cos = document.getElementById('demo-cos');
  var escriu = document.getElementById('demo-escriu');
  var CONVERSES = [
    ['Recorda que m’agrada el cafè sense sucre', 'Fet! Ho tindré present. La propera vegada que parlem de receptes o de berenars, ni un gram de sucre al cafè.'],
    ['com funciona un forn solar? explicam com si tingues 10 anys', 'Imagina que tens molts miralls que apunten tots al mateix punt. Cada mirall hi envia una mica de llum del sol, i tota junta escalfa moltíssim: tant, que pot fondre metall!'],
    ['quina aigua he gastat parlant amb tu?', 'Gens en centres de dades: penso aquí mateix, al teu aparell. Només gasto una mica de l’electricitat del teu ordinador.'],
  ];
  var esc = function (s) { return s.replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); };
  var espera = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function mostra(i) {
    var c = CONVERSES[i % CONVERSES.length];
    cos.innerHTML = '';
    if (redueix) {
      cos.innerHTML = '<div class="msg usuari"><div class="bombolla">' + esc(c[0]) + '</div></div><div class="msg ia"><img class="avatar" src="./icon.svg" alt=""><div class="cos"><div class="text"><p>' + esc(c[1]) + '</p></div></div></div>';
      return;
    }
    escriu.textContent = '';
    for (var k = 0; k <= c[0].length; k++) { escriu.textContent = c[0].slice(0, k) || 'Escriu com parles…'; await espera(28); }
    await espera(350);
    escriu.textContent = 'Escriu com parles…';
    cos.insertAdjacentHTML('beforeend', '<div class="msg usuari"><div class="bombolla">' + esc(c[0]) + '</div></div>');
    await espera(400);
    cos.insertAdjacentHTML('beforeend', '<div class="msg ia"><img class="avatar" src="./icon.svg" alt=""><div class="cos"><div class="text"><span class="pensant"><svg class="guspira" aria-hidden="true"><use href="#i-guspira"/></svg>Pensant…</span></div></div></div>');
    var t = cos.lastElementChild.querySelector('.text');
    await espera(900);
    var paraules = c[1].split(' ');
    for (var j = 1; j <= paraules.length; j++) { t.innerHTML = '<p>' + esc(paraules.slice(0, j).join(' ')) + '</p>'; await espera(55); }
    await espera(3200);
    mostra(i + 1);
  }
  mostra(0);
})();
