# Tiramisú

Una IA increïble. Meravellosa. I al teu navegador. Vols més que això? Et fots.

**Convertim la IA en una <u>cosa que sembla un pastís amb alcohol i cafè</u> humana.**

Tiramisú és la IA conversacional de [/mehillana](https://mehillana.github.io/mehillana/). Parla en català, t'entén encara que escriguis amb faltes o abreviatures, i **pensa dins del teu navegador**: no hi ha cap servidor ni cap clau, i les converses no surten mai del teu dispositiu.

- Web: https://mehillana.github.io/tiramisu/ (al gener, també tiramisu.mehillana.cat)

## Què fa

- **Xat com el de qualsevol IA**: respostes en directe, historial de converses, tornar-ho a provar, aturar, copiar i desar la conversa en Markdown.
- **Memòria natural**: digues «recorda que…» i ho tindrà present a totes les converses. «Oblida…» ho esborra. Es pot veure i editar a «El que recordo».
- **Tons**: Natural, Breu, Com si tingués 10 anys, Amb humor o Formal.
- **Sap quin dia és**: a cada missatge rep la data i l'hora.
- **Veu**: dictat amb el micròfon i lectura en veu alta (si el navegador té veus en català).
- **Mode «català perfecte»**: sense IA, respon amb regles i patrons escrits a mà (`patrons.js`). Català impecable, funciona a qualsevol navegador i sense descàrregues: hora i dates, quants dies falten, càlculs, conversions, dau i cara o creu, memòria, les eines de /mehillana i els articles de Noséquè.
- **Dos cervells d'IA**: Lleuger (basat en Gemma 2 2B, el recomanat) i Llest (basat en Qwen3 4B, amb l'opció «Pensa-ho bé»).
- **Comptador d'aigua**: et diu quanta aigua hauria gastat la conversa en una IA al núvol (Tiramisú no fa servir centres de dades).
- **Guardes contra errors típics dels models petits**: recordatori invisible perquè respongui en català i tall automàtic quan es posa a repetir línies.
- **Sense connexió**: després de la primera descàrrega, el model queda guardat al navegador.

## Requisits

Un navegador amb **WebGPU**: Chrome o Edge recents a l'ordinador, o Chrome en un Android recent. La primera vegada es descarrega el model (uns quants gigues).

## Com funciona

És una web estàtica, sense compilació. El model s'executa amb [WebLLM](https://github.com/mlc-ai/web-llm) (Apache-2.0), inclòs a `vendor/` perquè l'app no depengui de cap CDN. Els pesos dels models es descarreguen de Hugging Face la primera vegada.

```
index.html        pàgina d'inici
xat.html          el xat
inici.js          animacions de la pàgina d'inici
estil.css         estils (clar i fosc automàtic)
app.js            lògica: converses, memòria, tons, veu
patrons.js        mode «català perfecte» (regles i patrons)
treballador.js    fil a part on corre el model
sw.js             permet obrir l'app sense connexió
vendor/           WebLLM
fonts/            Mona Sans (OFL)
```

Per provar-la en local: `python3 -m http.server` i obrir `http://localhost:8000`.

## Llicència

MIT. WebLLM té la seva pròpia llicència (vegeu `vendor/LICENSE-web-llm.txt`).
