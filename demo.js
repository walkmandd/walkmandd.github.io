// Use the same local playback and metadata path for the included track.
let demoTrack = null;
function installDemo() {
  const encoded = demoBase64;
  const parts = [];
  for (let i = 0; i < encoded.length; i += 65536) {
    const raw = atob(encoded.slice(i, i + 65536));
    const bytes = new Uint8Array(raw.length);
    for (let n = 0; n < raw.length; n++) bytes[n] = raw.charCodeAt(n);
    parts.push(bytes);
  }
  demoTrack = new File(parts, 'Michael Learns to Rock – Complicated Heart.m4a', { type: 'audio/mp4' });
  songs.push(demoTrack);
  load(0, false);
}
installDemo();
