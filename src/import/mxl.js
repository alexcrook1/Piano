// Compressed MusicXML (.mxl) is a zip file. This reads just enough of the zip format to get the score out.
import { parseXml, kid } from './xml.js';

async function inflateRaw(u8) {
  const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function unzip(input) {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (d.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('This is not a valid MusicXML (.mxl) file.');
  const count = d.getUint16(eocd + 10, true);
  let p = d.getUint32(eocd + 16, true);
  const files = new Map();
  for (let i = 0; i < count; i++) {
    if (d.getUint32(p, true) !== 0x02014b50) break;
    const method = d.getUint16(p + 10, true);
    const csize = d.getUint32(p + 20, true);
    const nlen = d.getUint16(p + 28, true);
    const elen = d.getUint16(p + 30, true);
    const clen = d.getUint16(p + 32, true);
    const off = d.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    const dataStart = off + 30 + d.getUint16(off + 26, true) + d.getUint16(off + 28, true);
    files.set(name, { method, data: u8.subarray(dataStart, dataStart + csize) });
    p += 46 + nlen + elen + clen;
  }
  return {
    names: [...files.keys()],
    async read(name) {
      const f = files.get(name);
      if (!f) return null;
      return f.method === 0 ? f.data : inflateRaw(f.data);
    },
  };
}

/** The score's XML text from a .mxl file. */
export async function mxlToXml(buf) {
  const zip = await unzip(buf);
  let path = null;
  const container = await zip.read('META-INF/container.xml');
  if (container) {
    const root = parseXml(new TextDecoder().decode(container));
    const rf = kid(kid(root, 'rootfiles'), 'rootfile');
    path = rf && rf.attrs['full-path'];
  }
  if (!path || !zip.names.includes(path)) path = zip.names.find((n) => /\.(musicxml|xml)$/i.test(n) && !n.startsWith('META-INF'));
  if (!path) throw new Error('No score was found inside this .mxl file.');
  return new TextDecoder().decode(await zip.read(path));
}
