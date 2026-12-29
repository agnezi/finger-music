// Copia o WASM do MediaPipe para public/wasm, sempre na versão do pacote instalado.
import { cp, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const from = new URL('node_modules/@mediapipe/tasks-vision/wasm/', root);
const to = new URL('public/wasm/', root);

await mkdir(to, { recursive: true });
// A variante "module" é a que carrega dentro de um worker.
for (const file of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) {
  await cp(fileURLToPath(new URL(file, from)), fileURLToPath(new URL(file, to)));
}
