import assert from 'node:assert/strict';

// Read the local records of makeZip test fixtures for assertions on their
// contents. Python zipfile independently verifies the complete archives.
export function readZip(bytes) {
  const data = Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const files = [];
  let pos = 0;
  while (data.readUInt32LE(pos) === 0x04034b50) {
    assert.equal(data.readUInt16LE(pos+8),8);
    assert.equal(data.readUInt16LE(pos+28),0);
    const start = pos + 30 + data.readUInt16LE(pos+26);
    const end = start + data.readUInt32LE(pos+18);
    files.push({name:data.toString('ascii',pos+30,start),compressed:data.subarray(start,end),
      size:data.readUInt32LE(pos+22),crc:data.readUInt32LE(pos+14)});
    pos = end;
  }
  assert.equal(data.readUInt32LE(pos),0x02014b50);
  assert.equal(files.length,data.readUInt16LE(data.length-12));
  return files;
}
