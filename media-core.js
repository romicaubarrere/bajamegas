// Cálculos de audio y video, sin DOM.

// Acepta "83", "1:23", "1:02:03" y "1:23,5". Devuelve segundos o NaN.
export function parseTime(text) {
  const value = String(text ?? '').trim().replace(',', '.');
  if (!value) return NaN;
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(value)) return NaN;
  return value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export function formatTime(seconds, decimals = false) {
  const s = Math.max(0, Number(seconds) || 0);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), rest = s % 60;
  const sec = decimals ? rest.toFixed(1).padStart(4, '0') : String(Math.floor(rest)).padStart(2, '0');
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + sec;
}

// Valida un fragmento [start, end] dentro de la duración.
export function checkRange(start, end, duration, maxLength = Infinity) {
  if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error('Escribí el inicio y el final como 1:23 o en segundos.');
  if (start < 0 || end <= start) throw new Error('El final tiene que ser posterior al inicio.');
  if (Number.isFinite(duration) && start >= duration) throw new Error('El inicio supera la duración (' + formatTime(duration) + ').');
  const realEnd = Number.isFinite(duration) ? Math.min(end, duration) : end;
  if (realEnd - start > maxLength) throw new Error('Elegí un fragmento de hasta ' + maxLength + ' segundos.');
  return { start, end: realEnd, length: realEnd - start };
}

// Momentos de cada cuadro del GIF.
export function gifFrameTimes(start, length, fps) {
  const count = Math.max(1, Math.round(length * fps));
  return Array.from({ length: count }, (_, i) => start + i / fps);
}

// Tamaño del GIF manteniendo la proporción; alto par para que los cuadros no tiemblen.
export function gifSize(videoWidth, videoHeight, targetWidth) {
  const width = Math.min(targetWidth, videoWidth || targetWidth);
  const height = Math.max(2, Math.round(width * (videoHeight || width) / (videoWidth || width) / 2) * 2);
  return { width: Math.max(2, Math.round(width)), height };
}

// Recorta canales de audio (Float32Array por canal).
export function sliceChannels(channels, sampleRate, start, end) {
  const a = Math.max(0, Math.floor(start * sampleRate)), b = Math.min(channels[0].length, Math.ceil(end * sampleRate));
  return channels.map(channel => channel.subarray(a, b));
}

export function toInt16(samples) {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

// Codifica a MP3 con el Mp3Encoder de lamejs. channels: Float32Array[] (1 o 2).
// onChunk(progreso 0–1) puede devolver una promesa para ceder el control a la interfaz.
export async function encodeMp3(Mp3Encoder, channels, sampleRate, kbps = 192, onChunk = null, signal = null) {
  const stereo = channels.length > 1;
  const encoder = new Mp3Encoder(stereo ? 2 : 1, sampleRate, kbps);
  const left = toInt16(channels[0]), right = stereo ? toInt16(channels[1]) : null;
  const parts = [], block = 1152 * 40;
  for (let i = 0; i < left.length; i += block) {
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
    const l = left.subarray(i, i + block);
    const data = stereo ? encoder.encodeBuffer(l, right.subarray(i, i + block)) : encoder.encodeBuffer(l);
    if (data.length) parts.push(new Uint8Array(data));
    if (onChunk) await onChunk(Math.min(1, (i + block) / left.length));
  }
  const end = encoder.flush();
  if (end.length) parts.push(new Uint8Array(end));
  return parts;
}

// Bits por segundo para volver a grabar un video sin perder mucha calidad.
export function recordingBitrate(fileSize, duration) {
  const original = duration > 0 ? (fileSize * 8) / duration : 5e6;
  return Math.round(Math.min(10e6, Math.max(2.5e6, original * 1.15)));
}
