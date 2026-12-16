const tagCache = new WeakMap();
function showInfo(file) {
  const set = (id, s) => {
    const el = $(id);
    el.textContent = el.title = s;
  };
  function paint(t) {
    set('#song', t.title || file?.name.replace(/\.[^.]+$/, '') || 'No track selected');
    set('#artist', t.artist || '');
    set('#album', t.album || '');
  }
  paint({});
  if (!file) return;
  trackInfo(file).then((tags) => {
    if (songs[index] === file) paint(tags);
  });
}
async function readInfo(file) {
  const tags = {};
  const part = async (p, n) => new Uint8Array(await file.slice(p, p + n).arrayBuffer());
  const decode = (b, enc = 'utf-8') =>
    new TextDecoder(enc).decode(b).replace(/\0+$/g, '').replace(/\0+/g, ' / ').trim();
  const text = (b) => {
    const s = decode(b);
    return s.includes('�') ? decode(b, 'windows-1252') : s;
  };
  const code = (b, p, n = 4) => String.fromCharCode(...b.subarray(p, p + n));
  const num = (b, p, le = false) => new DataView(b.buffer, b.byteOffset, b.length).getUint32(p, le);
  const sync = (b, p) => b[p] * 2097152 + b[p + 1] * 16384 + b[p + 2] * 128 + b[p + 3];
  function put(key, value) {
    if (key && value && !tags[key]) tags[key] = value;
  }
  function id3(b) {
    const v = b[3],
      end = Math.min(b.length, 10 + sync(b, 6));
    let p = 10;
    if (v >= 3 && b[5] & 64) p += v === 4 ? sync(b, p) : 4 + num(b, p);
    while (p + 10 <= end) {
      const key = code(b, p, v === 2 ? 3 : 4);
      if (!/^[A-Z0-9]+$/.test(key)) break;
      const size =
        v === 2
          ? b[p + 3] * 65536 + b[p + 4] * 256 + b[p + 5]
          : v === 4
            ? sync(b, p + 4)
            : num(b, p + 4);
      p += v === 2 ? 6 : 10;
      if (p + size > end) break;
      const field = {
        TT2: 'title',
        TP1: 'artist',
        TAL: 'album',
        TIT2: 'title',
        TPE1: 'artist',
        TPE2: 'albumartist',
        TALB: 'album',
      }[key];
      if (field && size > 1) {
        const data = b.subarray(p + 1, p + size);
        put(
          field,
          b[p] === 0
            ? text(data)
            : decode(
                data,
                b[p] === 2 || (b[p] === 1 && data[0] === 254)
                  ? 'utf-16be'
                  : b[p] === 1
                    ? 'utf-16le'
                    : 'utf-8',
              ),
        );
      }
      p += size;
    }
  }
  function comments(b, p) {
    p += 4 + num(b, p, true);
    if (p + 4 > b.length) return;
    const count = num(b, p, true);
    p += 4;
    for (let i = 0; i < count && p + 4 <= b.length; i++) {
      const len = num(b, p, true);
      p += 4;
      if (len < 65536) {
        const s = decode(b.subarray(p, p + len)),
          eq = s.indexOf('='),
          key = s.slice(0, eq).toLowerCase();
        if (['title', 'album', 'artist', 'albumartist'].includes(key)) put(key, s.slice(eq + 1).trim());
      }
      p += len;
    }
  }
  const b = await part(0, Math.min(2097152, file.size));
  const magic = code(b, 0);
  if (magic.startsWith('ID3')) id3(b);
  else if (magic === 'fLaC') {
    for (let p = 4; p + 4 <= b.length; ) {
      const n = num(b, p) & 0xffffff;
      if ((b[p] & 127) === 4) {
        comments(b, p + 4);
        break;
      }
      if (b[p] & 128) break;
      p += 4 + n;
    }
  } else if (magic === 'OggS') {
    for (let p = 0; p + 27 < b.length && code(b, p) === 'OggS'; ) {
      const count = b[p + 26],
        start = p + 27 + count;
      if (code(b, start, 8) === 'OpusTags') {
        comments(b, start + 8);
        break;
      }
      if (code(b, start, 7) === '\x03vorbis') {
        comments(b, start + 7);
        break;
      }
      p = start + b.subarray(p + 27, start).reduce((s, n) => s + n, 0);
    }
  } else if (code(b, 4) === 'ftyp') {
    // Skip audio payloads even when the moov atom is at the end.
    let remaining = 1024;
    async function atoms(p, end, field) {
      while (p + 8 <= end && remaining-- > 0) {
        const h = p + 16 <= b.length ? b.subarray(p, p + 16) : await part(p, 16);
        const type = code(h, 4),
          short = num(h, 0),
          size = short === 1 ? num(h, 8) * 4294967296 + num(h, 12) : short;
        const start = p + (short === 1 ? 16 : 8),
          stop = p + size;
        if (stop < start || stop > end) return;
        const key = { '©nam': 'title', '©ART': 'artist', aART: 'albumartist', '©alb': 'album' }[type];
        if (key || ['moov', 'udta', 'meta', 'ilst'].includes(type))
          await atoms(start + (type === 'meta' ? 4 : 0), stop, key);
        else if (field && type === 'data' && stop - start >= 8 && size < 65536) {
          const data = await part(start, stop - start);
          put(field, decode(data.subarray(8), data[3] === 2 ? 'utf-16be' : 'utf-8'));
        }
        p = stop;
      }
    }
    await atoms(0, file.size);
  } else if (magic === 'RIFF' || magic === 'FORM') {
    const le = magic === 'RIFF';
    for (let p = 12, i = 0; p + 8 <= file.size && i++ < 512; ) {
      const h = p + 8 <= b.length ? b.subarray(p, p + 8) : await part(p, 8);
      const key = code(h, 0),
        size = num(h, 4, le);
      if (['LIST', 'id3 ', 'ID3 ', 'NAME', 'AUTH'].includes(key)) {
        const data = await part(p + 8, Math.min(size, 2097152));
        if (key.toLowerCase() === 'id3 ') id3(data);
        else if (key === 'LIST' && code(data, 0) === 'INFO') {
          for (let q = 4; q + 8 <= data.length; ) {
            const len = num(data, q + 4, true);
            put(
              { INAM: 'title', IART: 'artist', IPRD: 'album' }[code(data, q)],
              text(data.subarray(q + 8, q + 8 + len)),
            );
            q += 8 + len + (len & 1);
          }
        } else if (key !== 'LIST') put(key === 'NAME' ? 'title' : 'artist', text(data));
      }
      p += 8 + size + (size & 1);
    }
  }
  if (file.size >= 128 && (!tags.title || !tags.artist || !tags.album)) {
    const tail = await part(file.size - 128, 128);
    if (code(tail, 0, 3) === 'TAG') {
      put('title', text(tail.subarray(3, 33)));
      put('artist', text(tail.subarray(33, 63)));
      put('album', text(tail.subarray(63, 93)));
    }
  }
  return tags;
}
