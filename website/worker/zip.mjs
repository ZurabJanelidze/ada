// A fixed ZIP layout for Python editions. No subdirectories, extra fields,
// timestamps from the host, data descriptors or ZIP64.
const maxArchive = 16 * 1024 * 1024;
const maxSource = 64 * 1024 * 1024;
const encoder = new TextEncoder();

function check(ok) {
  if (!ok) throw Error('Invalid or oversized Python archive.');
}

function validate(files) {
  check(Array.isArray(files) && files.length > 0 && files.length <= 64);
  const used = new Set();
  let total = 0;
  for (const {name,bytes} of files) {
    check(typeof name === 'string' && /^[A-Za-z_][A-Za-z0-9_]{0,189}\.(?:py|txt)$/.test(name) &&
      !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(name) && !used.has(name.toLowerCase()));
    used.add(name.toLowerCase());
    check(bytes instanceof Uint8Array);
    total += bytes.length;
    check(total <= maxSource);
  }
}

// gzip wraps the same DEFLATE data ZIP uses and supplies the CRC32 in its trailer.
async function compress({name,bytes}) {
  const stream = new Response(bytes).body.pipeThrough(new CompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  const view = new DataView(buffer), end = buffer.byteLength - 8;
  check(end >= 12 && view.getUint32(0,true) === 0x00088b1f && view.getUint32(end+4,true) === bytes.length);
  return {name,compressed:new Uint8Array(buffer,10,end-10),size:bytes.length,crc:view.getUint32(end,true)};
}

function header({name,compressed,size,crc},offset) {
  const central = offset !== undefined;
  const start = central ? 46 : 30;
  const bytes = new Uint8Array(start + name.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0,central ? 0x02014b50 : 0x04034b50,true);
  if (central) {
    view.setUint16(4,20,true); // Made by ZIP 2.0
    view.setUint32(42,offset,true);
  }
  const base = central ? 6 : 4;
  view.setUint16(base,20,true);
  view.setUint16(base+4,8,true); // DEFLATE
  view.setUint16(base+8,33,true); // 1980-01-01
  view.setUint32(base+10,crc,true);
  view.setUint32(base+14,compressed.length,true);
  view.setUint32(base+18,size,true);
  view.setUint16(base+22,name.length,true);
  bytes.set(encoder.encode(name),start);
  return bytes;
}

function footer(count,offset,length) {
  const bytes = new Uint8Array(22);
  const view = new DataView(bytes.buffer);
  view.setUint32(0,0x06054b50,true);
  view.setUint16(8,count,true);
  view.setUint16(10,count,true);
  view.setUint32(12,length,true);
  view.setUint32(16,offset,true);
  return bytes;
}

export async function makeZip(files) {
  validate(files);
  const local = [], directory = [];
  let offset = 0, length = 0;
  for (const file of files) {
    const entry = await compress(file);
    const record = header(entry), index = header(entry,offset);
    local.push(record,entry.compressed);
    directory.push(index);
    offset += record.length + entry.compressed.length;
    length += index.length;
    check(offset + length + 22 <= maxArchive);
  }
  const zip = new Uint8Array(offset + length + 22);
  let position = 0;
  for (const part of [...local,...directory,footer(files.length,offset,length)]) {
    zip.set(part,position);
    position += part.length;
  }
  return zip;
}
