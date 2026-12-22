import { parseMidi } from './midifile.js';
import { parseMusicXml } from './musicxml.js';
import { mxlToXml } from './mxl.js';
import { candidatesFrom } from './build.js';

/** Read a file's bytes and work out what is in it. Looks at the contents, not the file name. */
export async function readMusicFile(buf, fileName = '') {
  const u8 = new Uint8Array(buf);
  const head = String.fromCharCode(...u8.subarray(0, 4));
  let parsed;
  if (head === 'MThd') parsed = parseMidi(u8);
  else if (head.startsWith('PK')) parsed = parseMusicXml(await mxlToXml(u8));
  else if (/\.(musicxml|xml)$/i.test(fileName) || head.startsWith('<') || head.startsWith('\u00ef\u00bb\u00bf')) parsed = parseMusicXml(new TextDecoder().decode(u8));
  else throw new Error('This file type is not supported. Please choose a MIDI (.mid) or MusicXML (.musicxml or .mxl) file.');
  if (!parsed.title) parsed.title = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return { parsed, candidates: candidatesFrom(parsed) };
}
