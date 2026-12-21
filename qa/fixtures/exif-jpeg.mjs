// JPG de prueba con EXIF armado a mano (cámara, fecha, orientación y ubicación).
// JPG mínimo con un EXIF armado a mano (little endian): marca, modelo, fecha, orientación y ubicación.
export function exifSegment({ gps = true, orientation = 1, make = 'Apple', model = 'iPhone 14', date = '2026:12:01 10:20:30' } = {}) {
  const le16 = n => [n & 255, n >> 8], le32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  const str = s => [...[...s].map(c => c.charCodeAt(0)), 0];
  const entry = (tag, type, n, value) => [...le16(tag), ...le16(type), ...le32(n), ...value];
  const ifd0Entries = 5 - (gps ? 0 : 1);
  const ifd0Size = 2 + ifd0Entries * 12 + 4;
  const gpsOffset = 8 + ifd0Size;
  const gpsIfd = [...le16(2), ...entry(2, 2, 2, [78, 0, 0, 0]), ...entry(4, 2, 2, [87, 0, 0, 0]), ...le32(0)];
  const dataStart = gpsOffset + (gps ? gpsIfd.length : 0);
  const makeBytes = str(make), modelBytes = str(model), dateBytes = str(date);
  const makeAt = dataStart, modelAt = makeAt + makeBytes.length, dateAt = modelAt + modelBytes.length;
  const ifd0 = [
    ...le16(ifd0Entries),
    ...entry(0x010F, 2, makeBytes.length, le32(makeAt)),
    ...entry(0x0110, 2, modelBytes.length, le32(modelAt)),
    ...entry(0x0112, 3, 1, [...le16(orientation), 0, 0]),
    ...entry(0x0132, 2, dateBytes.length, le32(dateAt)),
    ...(gps ? entry(0x8825, 4, 1, le32(gpsOffset)) : []),
    ...le32(0)
  ];
  const tiff = [0x49, 0x49, 42, 0, ...le32(8), ...ifd0, ...(gps ? gpsIfd : []), ...makeBytes, ...modelBytes, ...dateBytes];
  const exifBody = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const app1Len = exifBody.length + 2;
  return new Uint8Array([0xFF, 0xE1, app1Len >> 8, app1Len & 255, ...exifBody]);
}

export function buildJpeg(opts = {}) {
  const segment = exifSegment(opts);
  const jfif = [0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const comment = [0xFF, 0xFE, 0, 7, 104, 111, 108, 97, 33];
  const sos = [0xFF, 0xDA, 0, 8, 1, 1, 0, 0, 63, 0, 0x12, 0x34, 0x56, 0xFF, 0xD9];
  return new Uint8Array([0xFF, 0xD8, ...jfif, ...segment, ...comment, ...sos]);
}


// Mete un EXIF en un JPG real (de verdad decodificable) justo después de la cabecera.
export function withExif(jpeg, opts = {}) {
  const segment = exifSegment(opts), out = new Uint8Array(jpeg.length + segment.length);
  out.set(jpeg.subarray(0, 2)); out.set(segment, 2); out.set(jpeg.subarray(2), 2 + segment.length);
  return out;
}
