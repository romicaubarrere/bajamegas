// Quita el fondo de una imagen en el dispositivo. La imagen no se envía a ningún servidor:
// solo se descargan la librería (jsDelivr) y el modelo (Hugging Face).
const MODELS = { person: 'Xenova/modnet', object: 'briaai/RMBG-1.4' };
const loaded = new Map();
let busy = false;
self.onmessage = async ({ data }) => {
  if (busy) return; busy = true;
  try {
    self.postMessage({ type: 'status', text: 'Cargando el modelo… La primera vez puede tardar unos minutos.' });
    const { pipeline, RawImage, env } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');
    env.allowLocalModels = false; env.backends.onnx.wasm.numThreads = 1;
    const id = MODELS[data.model] || MODELS.person;
    if (!loaded.has(id)) {
      loaded.set(id, await pipeline('background-removal', id, { dtype: 'q8', device: 'wasm', progress_callback: p => {
        if (p.status === 'progress') self.postMessage({ type: 'status', text: 'Descargando modelo · ' + Math.round(p.progress || 0) + '%' });
      } }));
    }
    self.postMessage({ type: 'status', text: 'Quitando el fondo en tu dispositivo…' });
    const image = await RawImage.fromBlob(data.blob);
    const result = await loaded.get(id)(image);
    const out = Array.isArray(result) ? result[0] : result;
    const rgba = out.channels === 4 ? out : out.rgba();
    const pixels = new Uint8ClampedArray(rgba.data);
    self.postMessage({ type: 'result', data: pixels.buffer, width: rgba.width, height: rgba.height }, [pixels.buffer]);
  } catch (error) {
    self.postMessage({ type: 'error', message: error?.message || 'No se pudo quitar el fondo.' });
  } finally { busy = false; }
};
