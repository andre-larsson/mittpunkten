// Reads the map pack that tools/build-map.mjs writes. The layout is in README.md.

const text = new TextDecoder();

export async function loadPack(url, progress = () => {}) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  // A compressed answer gives its compressed length, but the bytes arrive unpacked: then there is no total to count against.
  const total = res.headers.get('content-encoding') ? 0 : Number(res.headers.get('content-length')) || 0, chunks = [];
  let got = 0;
  for (const reader = res.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length; progress(got, total);
  }
  const bytes = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) { bytes.set(c, o); o += c.length; }
  return openPack(bytes.buffer);
}

export function openPack(buffer) {
  const view = new DataView(buffer);
  if (text.decode(new Uint8Array(buffer, 0, 4)) !== 'KP98') throw new Error('not a Mittpunkten map pack');
  const headLen = view.getUint32(4, true), head = JSON.parse(text.decode(new Uint8Array(buffer, 8, headLen)).trimEnd().replace(/\0+$/, ''));
  const base = 8 + headLen;

  // One tile: arrays that look straight into the pack, nothing is copied.
  function tile(i, k) {
    const entry = head.tiles[`${i},${k}`];
    if (!entry) return null;
    const start = base + entry[0], len = view.getUint32(start, true);
    const info = JSON.parse(text.decode(new Uint8Array(buffer, start + 4, len)).replace(/\0+$/, '')), data = start + 4 + len;
    const part = (Type, name) => { const [off, bytes] = info.sections[name]; return new Type(buffer, data + off, bytes / Type.BYTES_PER_ELEMENT); };
    const mesh = (name) => ({ pos: part(Int16Array, `${name}Pos`), col: part(Uint8Array, `${name}Col`) });
    return { i, k, names: info.names, area: mesh('area'), line: mesh('line'), solid: mesh('solid'), wall: info.sections.wallPos ? { ...mesh('wall'), spot: part(Uint16Array, 'wallSpot'), size: part(Uint8Array, 'wallSize'), kind: part(Uint8Array, 'wallKind'), extra: part(Uint8Array, 'wallExtra'), trim: part(Uint8Array, 'wallTrim') } : null, walls: part(Int16Array, 'walls'), streets: part(Int16Array, 'streets'),
      ground: info.sections.ground ? part(Int16Array, 'ground') : null, decks: info.sections.decks ? part(Int16Array, 'decks') : null, under: info.sections.under ? part(Int16Array, 'under') : null,
      room: info.sections.roomPos ? { pos: part(Int16Array, 'roomPos'), col: part(Uint8Array, 'roomCol'), uv: part(Int16Array, 'roomUv'), look: part(Uint8Array, 'roomLook') } : null,
      floors: info.sections.floors ? part(Int16Array, 'floors') : null, holes: info.sections.holes ? part(Int16Array, 'holes') : null,
      lamps: info.sections.lamps ? part(Int16Array, 'lamps') : null, plants: info.sections.plants ? part(Int16Array, 'plants') : null, cover: info.sections.cover ? part(Uint8Array, 'cover') : null };
  }
  return { ...head, tile };
}
