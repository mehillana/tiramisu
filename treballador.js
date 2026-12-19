// El model corre aquí, en un fil a part, perquè la pantalla no es quedi encallada mentre pensa.
import { WebWorkerMLCEngineHandler } from './vendor/web-llm.js';

const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (msg) => handler.onmessage(msg);
