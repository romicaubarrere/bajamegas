// Audio y video: extraer MP3, recortar y pasar a GIF. Todo en el navegador.
import { $, tick, isAbort, setDownload, clearDownload } from './tool-kit.js';
import { parseTime, formatTime, checkRange, gifFrameTimes, gifSize, sliceChannels, encodeMp3, recordingBitrate } from './media-core.js';
import { formatBytes, withExtension } from './utils-core.js';

const MAX_AUDIO_MINUTES = 30, MAX_FILE = 500 * 1024 * 1024;
const abortError = () => new DOMException('Cancelado', 'AbortError');

function waitFor(target, event, signal, timeout = 20000) {
  return new Promise((resolve, reject) => {
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error('El navegador no pudo leer este archivo.')); };
    const abort = () => { cleanup(); reject(abortError()); };
    const timer = setTimeout(() => { cleanup(); reject(new Error('El archivo tardó demasiado en responder.')); }, timeout);
    const cleanup = () => { clearTimeout(timer); target.removeEventListener(event, done); target.removeEventListener('error', fail); signal?.removeEventListener('abort', abort); };
    target.addEventListener(event, done, { once: true }); target.addEventListener('error', fail, { once: true });
    signal?.addEventListener('abort', abort, { once: true });
  });
}

// Duración sin decodificar todo el archivo.
async function probe(url) {
  const media = document.createElement('video'); media.preload = 'metadata'; media.muted = true; media.src = url;
  try { await waitFor(media, 'loadedmetadata'); return { duration: media.duration, width: media.videoWidth, height: media.videoHeight }; }
  finally { media.removeAttribute('src'); media.load(); }
}

async function decodeAudio(file, signal) {
  if (file.size > MAX_FILE) throw new Error('Elegí un archivo de hasta 500 MB.');
  const url = URL.createObjectURL(file);
  try {
    const info = await probe(url).catch(() => null);
    if (info && Number.isFinite(info.duration) && info.duration > MAX_AUDIO_MINUTES * 60) throw new Error('Elegí un archivo de hasta ' + MAX_AUDIO_MINUTES + ' minutos.');
  } finally { URL.revokeObjectURL(url); }
  const data = await file.arrayBuffer();
  if (signal?.aborted) throw abortError();
  const Context = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  try { return await new Context(2, 1, 44100).decodeAudioData(data); }
  catch { throw new Error('No se encontró audio en el archivo, o el navegador no puede leerlo.'); }
}

async function toMp3(buffer, kbps, signal, progress, start = 0, end = buffer.duration) {
  const { Mp3Encoder } = await import('./vendor/lamejs.mjs');
  let channels = [buffer.getChannelData(0)];
  if (buffer.numberOfChannels > 1) channels.push(buffer.getChannelData(1));
  channels = sliceChannels(channels, buffer.sampleRate, start, end);
  let last = 0;
  const parts = await encodeMp3(Mp3Encoder, channels, buffer.sampleRate, kbps, async p => {
    if (Date.now() - last > 120) { last = Date.now(); progress(p); await tick(); }
  }, signal);
  return new Blob(parts, { type: 'audio/mpeg' });
}

// Botones de proceso con cancelación.
function job(id, run) {
  let controller = null;
  const go = $(id + 'Go'), cancel = $(id + 'Cancel'), status = text => $(id + 'Status').textContent = text;
  cancel.onclick = () => controller?.abort();
  go.onclick = async () => {
    if (controller) return;
    controller = new AbortController(); go.disabled = true; cancel.hidden = false; clearDownload($(id + 'Download'));
    try { await run(controller.signal, status); }
    catch (error) { status(isAbort(error) ? 'Cancelado.' : (error.message || 'No se pudo procesar el archivo.')); }
    finally { controller = null; go.disabled = false; cancel.hidden = true; }
  };
}

// Extraer audio
{
  let file = null;
  $('audioFile').onchange = () => {
    file = $('audioFile').files[0] || null; $('audioFile').value = '';
    $('audioName').textContent = file ? file.name + ' · ' + formatBytes(file.size) : 'Todavía no elegiste un video.';
    $('audioGo').disabled = !file; clearDownload($('audioDownload')); $('audioPreview').hidden = true; $('audioStatus').textContent = '';
  };
  job('audio', async (signal, status) => {
    status('Leyendo el audio…');
    const buffer = await decodeAudio(file, signal);
    const blob = await toMp3(buffer, Number($('audioBitrate').value), signal, p => status('Creando el MP3 · ' + Math.round(p * 100) + '%'));
    setDownload($('audioDownload'), blob, withExtension(file.name, 'mp3'));
    $('audioPreview').src = $('audioDownload').href; $('audioPreview').hidden = false;
    status('Listo · ' + formatTime(buffer.duration) + ' · ' + formatBytes(blob.size) + '.');
  });
}

function pickMime() {
  if (!window.MediaRecorder) return '';
  return ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
    .find(mime => MediaRecorder.isTypeSupported(mime)) || '';
}

// Recortar
{
  let file = null, url = null, info = null;
  const player = $('trimPlayer');
  $('trimFile').onchange = async () => {
    file = $('trimFile').files[0] || null; $('trimFile').value = '';
    if (url) URL.revokeObjectURL(url); url = null; info = null;
    clearDownload($('trimDownload')); $('trimStatus').textContent = ''; $('trimEditor').hidden = true; $('trimGo').disabled = true;
    $('trimName').textContent = file ? file.name + ' · ' + formatBytes(file.size) : 'Todavía no elegiste un archivo.';
    if (!file) return;
    url = URL.createObjectURL(file); player.src = url;
    try {
      await waitFor(player, 'loadedmetadata');
      info = { duration: player.duration, video: player.videoWidth > 0 };
      $('trimStart').value = '0:00'; $('trimEnd').value = formatTime(info.duration);
      $('trimEditor').hidden = false; $('trimGo').disabled = false;
      $('trimDownload').textContent = info.video ? 'Descargar video' : 'Descargar MP3';
    } catch { $('trimStatus').textContent = 'El navegador no puede reproducir este archivo.'; }
  };
  $('trimSetStart').onclick = () => $('trimStart').value = formatTime(player.currentTime, true);
  $('trimSetEnd').onclick = () => $('trimEnd').value = formatTime(player.currentTime, true);
  job('trim', async (signal, status) => {
    const range = checkRange(parseTime($('trimStart').value), parseTime($('trimEnd').value), info.duration);
    player.pause();
    if (!info.video) {
      status('Leyendo el audio…');
      const buffer = await decodeAudio(file, signal);
      const blob = await toMp3(buffer, 192, signal, p => status('Creando el MP3 · ' + Math.round(p * 100) + '%'), range.start, range.end);
      setDownload($('trimDownload'), blob, withExtension(file.name, 'mp3', '-recorte'));
      status('Listo · ' + formatTime(range.length) + ' · ' + formatBytes(blob.size) + '.');
      return;
    }
    const blob = await recordVideo(url, range, recordingBitrate(file.size, info.duration), signal, status);
    setDownload($('trimDownload'), blob, withExtension(file.name, blob.type.includes('mp4') ? 'mp4' : 'webm', '-recorte'));
    status('Listo · ' + formatTime(range.length) + ' · ' + formatBytes(blob.size) + ' · formato ' + (blob.type.includes('mp4') ? 'MP4' : 'WebM') + '.');
  });
}

// Vuelve a grabar el fragmento mientras se reproduce (mismo método que «Comprimir video»).
async function recordVideo(src, range, bitrate, signal, status) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream || !AC) throw new Error('Este navegador no puede recortar videos. Probá en Chrome, Edge o Safari actualizados.');
  const video = document.createElement('video'); video.playsInline = true; video.preload = 'auto'; video.src = src;
  const audio = new AC(); let recorder = null, timer = null, canvasStream = null;
  const cleanup = () => {
    clearTimeout(timer); video.pause(); video.removeAttribute('src'); video.load();
    canvasStream?.getTracks().forEach(t => t.stop()); if (audio.state !== 'closed') audio.close().catch(() => {});
  };
  try {
    await waitFor(video, 'loadedmetadata', signal); await audio.resume();
    const scale = Math.min(1, 1920 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale / 2) * 2; canvas.height = Math.round(video.videoHeight * scale / 2) * 2;
    const ctx = canvas.getContext('2d');
    const destination = audio.createMediaStreamDestination();
    audio.createMediaElementSource(video).connect(destination);
    canvasStream = canvas.captureStream(30);
    const stream = new MediaStream([...canvasStream.getVideoTracks(), ...destination.stream.getAudioTracks()]);
    video.currentTime = range.start; await waitFor(video, 'seeked', signal);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const options = { videoBitsPerSecond: bitrate, audioBitsPerSecond: 192000 }, mime = pickMime();
    if (mime) options.mimeType = mime;
    try { recorder = new MediaRecorder(stream, options); } catch { delete options.mimeType; recorder = new MediaRecorder(stream, options); }
    const chunks = [];
    recorder.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
    const finished = new Promise((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || 'video/webm' }));
      recorder.onerror = () => reject(new Error('El navegador no pudo guardar el video.'));
      signal.addEventListener('abort', () => { try { recorder.stop(); } catch {} reject(abortError()); }, { once: true });
    });
    const frame = () => {
      if (signal.aborted || recorder.state === 'inactive') return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const done = Math.min(1, (video.currentTime - range.start) / range.length);
      status(document.hidden ? 'Volvé a esta pestaña para continuar.' : 'Recortando · ' + Math.round(done * 100) + '% · faltan ' + formatTime(range.end - video.currentTime));
      if (video.currentTime >= range.end || video.ended) { video.pause(); recorder.stop(); return; }
      timer = setTimeout(frame, 1000 / 30);
    };
    recorder.start(1000); await video.play(); frame();
    const blob = await finished;
    if (!blob.size) throw new Error('No se generó el video. Probá con otro navegador.');
    return blob;
  } finally { cleanup(); }
}

// Video a GIF
{
  let file = null, url = null, info = null, previewUrl = null;
  const player = $('gifPlayer');
  $('gifFile').onchange = async () => {
    file = $('gifFile').files[0] || null; $('gifFile').value = '';
    if (url) URL.revokeObjectURL(url); url = null; info = null;
    clearDownload($('gifDownload')); $('gifPreview').hidden = true; $('gifStatus').textContent = ''; $('gifEditor').hidden = true; $('gifGo').disabled = true;
    $('gifName').textContent = file ? file.name + ' · ' + formatBytes(file.size) : 'Todavía no elegiste un video.';
    if (!file) return;
    url = URL.createObjectURL(file); player.src = url;
    try {
      await waitFor(player, 'loadedmetadata');
      if (!player.videoWidth) throw new Error();
      info = { duration: player.duration, width: player.videoWidth, height: player.videoHeight };
      $('gifEditor').hidden = false; $('gifGo').disabled = false;
    } catch { $('gifStatus').textContent = 'El navegador no puede reproducir este video.'; }
  };
  $('gifSetStart').onclick = () => $('gifStart').value = formatTime(player.currentTime, true);
  job('gif', async (signal, status) => {
    const start = parseTime($('gifStart').value), length = Number($('gifLength').value), fps = Number($('gifFps').value);
    const range = checkRange(start, start + length, info.duration, 15);
    const size = gifSize(info.width, info.height, Number($('gifWidth').value));
    const { GIFEncoder, quantize, applyPalette } = await import('./vendor/gifenc.mjs');
    player.pause();
    const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = url;
    const canvas = document.createElement('canvas'); canvas.width = size.width; canvas.height = size.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    try {
      await waitFor(video, 'loadeddata', signal);
      const times = gifFrameTimes(range.start, range.length, fps), gif = GIFEncoder();
      for (let i = 0; i < times.length; i++) {
        if (signal.aborted) throw abortError();
        status('Creando el GIF · cuadro ' + (i + 1) + ' de ' + times.length + '…');
        video.currentTime = Math.min(times[i], info.duration - 0.01); await waitFor(video, 'seeked', signal);
        ctx.drawImage(video, 0, 0, size.width, size.height);
        const { data } = ctx.getImageData(0, 0, size.width, size.height);
        const palette = quantize(data, 256), index = applyPalette(data, palette);
        gif.writeFrame(index, size.width, size.height, { palette, delay: Math.round(1000 / fps) });
        await tick();
      }
      gif.finish();
      const blob = new Blob([gif.bytes()], { type: 'image/gif' });
      setDownload($('gifDownload'), blob, withExtension(file.name, 'gif'));
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(blob); $('gifPreview').src = previewUrl; $('gifPreview').hidden = false;
      status('Listo · ' + times.length + ' cuadros · ' + size.width + '×' + size.height + ' px · ' + formatBytes(blob.size) + '.');
    } finally { video.removeAttribute('src'); video.load(); canvas.width = canvas.height = 0; }
  });
}
