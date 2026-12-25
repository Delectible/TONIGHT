// The files in a zip, with what browsers bring themselves (Chrome 103, Firefox 113, Safari 16.4 and later).
const MOST = 20_000_000;
export async function unzip(data: ArrayBuffer, want: (path: string) => boolean): Promise<{path: string; text: string}[]> {
  const v = new DataView(data), out: {path: string; text: string}[] = []; let end = data.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--; if (end < 0) throw new Error('Not a zip.');
  let at = v.getUint32(end + 16, true), room = MOST;
  for (let n = v.getUint16(end + 10, true); n > 0 && v.getUint32(at, true) === 0x02014b50; n--) {
    const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), name = v.getUint16(at + 28, true), path = new TextDecoder().decode(new Uint8Array(data, at + 46, name)), local = v.getUint32(at + 42, true);
    at += 46 + name + v.getUint16(at + 30, true) + v.getUint16(at + 32, true); if (!want(path)) continue;
    const body = new Blob([new Uint8Array(data, local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), size)]);
    const r = (how ? body.stream().pipeThrough(new DecompressionStream('deflate-raw')) : body.stream()).getReader(), parts: Uint8Array<ArrayBuffer>[] = [];
    // Counted while unpacking: a small file can hold a huge one.
    for (;;) { const {done, value} = await r.read(); if (done) break; room -= value.length; if (room < 0) { await r.cancel(); throw new Error('Too big.'); } parts.push(value as Uint8Array<ArrayBuffer>); }
    out.push({path, text: await new Blob(parts).text()});
  }
  return out;
}
