import { crc32, inflateSync } from 'node:zlib';

const signature = Buffer.from('89504e470d0a1a0a', 'hex');
const channels = [1, 0, 3, 1, 2, 0, 4];
// Adam7 passes as [first column, first row, column step, row step].
const adam7 = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
];

// Bound inflation by the declared dimensions, including one filter byte per
// scanline. No pixel conversion or decompression of optional metadata is needed.
function checkScanlines(header: Buffer, compressed: Buffer) {
  const width = header.readUInt32BE(16);
  const height = header.readUInt32BE(20);
  if (!width || !height || width > 4096 || height > 4096) throw Error('Invalid image size.');
  const depth = header[24];
  const color = header[25];
  if (
    !channels[color] ||
    ![1, 2, 4, 8, 16].includes(depth) ||
    (depth < 8 && color !== 0 && color !== 3) ||
    (color === 3 && depth === 16) ||
    header[26] !== 0 ||
    header[27] !== 0 ||
    header[28] > 1
  )
    throw Error('Invalid PNG format.');
  const passes = header[28] ? adam7 : [[0, 0, 1, 1]];
  const strides: number[] = [];
  for (const [x, y, dx, dy] of passes) {
    if (x >= width) continue;
    const pixels = Math.ceil((width - x) / dx);
    const stride = 1 + Math.ceil((pixels * channels[color] * depth) / 8);
    for (let row = y; row < height; row += dy) strides.push(stride);
  }
  const expected = strides.reduce((total, stride) => total + stride, 0);
  let rows: Buffer;
  try {
    rows = inflateSync(compressed, { maxOutputLength: expected });
  } catch {
    throw Error('Invalid PNG image data.');
  }
  if (rows.length !== expected) throw Error('Incomplete PNG image data.');
  let offset = 0;
  for (const stride of strides) {
    if (rows[offset] > 4) throw Error('Invalid PNG filter.');
    offset += stride;
  }
}

export function validatePng(bytes: Buffer) {
  if (
    bytes.length < 33 ||
    !bytes.subarray(0, 8).equals(signature) ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString('latin1', 12, 16) !== 'IHDR'
  )
    throw Error('Invalid PNG header.');
  const data: Buffer[] = [];
  let palette = false;
  let dataEnded = false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    const checksum = offset + 8 + length;
    if (
      checksum + 4 > bytes.length ||
      crc32(bytes.subarray(offset + 4, checksum)) !== bytes.readUInt32BE(checksum)
    )
      throw Error('Damaged PNG chunk.');
    if (type === 'IDAT') {
      if (dataEnded || (bytes[25] === 3 && !palette)) throw Error('Invalid PNG image data.');
      if (length) data.push(bytes.subarray(offset + 8, checksum));
    } else if (type === 'IEND') {
      if (length || checksum + 4 !== bytes.length || !data.length) break;
      checkScanlines(bytes, data.length === 1 ? data[0] : Buffer.concat(data));
      return bytes;
    } else if (type === 'PLTE') {
      if (palette || data.length || !length || length % 3 || length > 768)
        throw Error('Invalid PNG palette.');
      palette = true;
    } else if (offset !== 8 && !(bytes[offset + 4] & 32)) {
      throw Error('Unexpected PNG chunk.');
    } else if (data.length) dataEnded = true;
    offset = checksum + 4;
  }
  throw Error('Choose a complete PNG image.');
}
