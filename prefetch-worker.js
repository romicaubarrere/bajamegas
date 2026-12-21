// Descarga un modelo de IA y lo deja guardado en el navegador, para usarlo después sin conexión.
// Usa las mismas opciones que bg-worker.js y speech-worker.js: así se reutilizan los mismos archivos guardados.
const TRANSFORMERS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const MODELS = {
  'bg-person': { task: 'background-removal', model: 'Xenova/modnet' },
  'bg-object': { task: 'background-removal', model: 'briaai/RMBG-1.4' },
  speech: { task: 'automatic-speech-recognition', model: 'Xenova/whisper-tiny' }
};
self.onmessage = async ({ data }) => {
  try {
    const spec = MODELS[data.model];
    if (!spec) throw new Error('Modelo desconocido.');
    const { pipeline, env } = await import(TRANSFORMERS);
    env.allowLocalModels = false; env.backends.onnx.wasm.numThreads = 1;
    const files = new Map();
    const loaded = await pipeline(spec.task, spec.model, { dtype: 'q8', device: 'wasm', progress_callback: p => {
      if (p.status === 'progress' && p.file) {
        files.set(p.file, p.progress || 0);
        const percent = [...files.values()].reduce((sum, value) => sum + value, 0) / files.size;
        self.postMessage({ type: 'progress', percent: Math.round(percent) });
      }
    } });
    await loaded.dispose?.();
    self.postMessage({ type: 'done' });
  } catch (error) {
    self.postMessage({ type: 'error', message: error?.message || 'No se pudo descargar el modelo.' });
  }
};
