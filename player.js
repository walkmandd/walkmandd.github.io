const $ = (s) => document.querySelector(s),
  audio = new Audio(),
  files = $('#files'),
  seek = $('#seek'),
  vol = $('#vol'),
  canvas = $('canvas'),
  ctx = canvas.getContext('2d');
let songs = [],
  index = -1,
  url = '',
  pending = false;
const pad = (n) => String(n).padStart(2, '0'),
  clock = (t) => pad(Math.floor(t / 60)) + ':' + pad(Math.floor(t % 60));
function draw() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = devicePixelRatio;
  canvas.width = w * d;
  canvas.height = h * d;
  ctx.scale(d, d);
  const pos = (w * audio.currentTime) / (audio.duration || 1);
  for (let i = 0; i < w / 5; i++) {
    const height =
      h *
      (0.13 +
        0.87 *
          Math.abs(
            Math.sin(i * 12.31 + 0.8) * Math.cos(i * 0.36) * 0.55 +
              0.36 * Math.sin(i * 0.17) +
              0.13 * Math.cos(i * 2),
          ));
    ctx.fillStyle =
      document.documentElement.dataset.theme === 'dark'
        ? i * 5 < pos
          ? '#6ad4ac'
          : '#898b8a'
        : i * 5 < pos
          ? '#287859'
          : '#bcbeb9';
    ctx.fillRect(i * 5, (h - height) / 2, 2.7, height);
  }
  ctx.fillStyle = document.documentElement.dataset.theme === 'dark' ? '#6ad4ac' : '#13835b';
  ctx.fillRect(Math.min(w - 3, pos), 0, 3, h);
}
new ResizeObserver(draw).observe(canvas);
function update() {
  let t = audio.currentTime || 0,
    d = Number.isFinite(audio.duration) ? audio.duration : 0;
  seek.disabled = !d;
  seek.max = d;
  seek.value = t;
  $('#now').textContent = clock(t);
  $('#end').textContent = clock(d);
  draw();
}
function label(t) {
  $('#status').textContent = t;
  display.dataset.state = wind
    ? wind.direction > 0
      ? 'ff'
      : 'rew'
    : t === 'Paused'
      ? 'pause'
      : !audio.paused
        ? 'play'
        : 'stop';
}

// Playlist and track selection
function render() {
  showInfo(songs[index]);
  $('#queue span').textContent = songs.length;

  const list = $('#list');
  list.replaceChildren();

  songs.forEach((file, i) => {
    let row = document.createElement('div'),
      b = document.createElement('button'),
      x = document.createElement('button');
    row.className = 'row';
    b.dataset.no = pad(i + 1);
    const name = document.createElement('span');
    name.textContent = file.name.replace(/\.[^.]+$/, '');
    b.append(name);
    b.ariaCurrent = String(i === index);
    b.title = file.name;
    b.onclick = () => {
      load(i, true);
    };
    x.textContent = '×';
    x.ariaLabel = 'Remove' + file.name;
    x.onclick = () => {
      songs.splice(i, 1);
      if (i === index) load(Math.min(i, songs.length - 1), !audio.paused);
      else {
        if (i < index) index--;
        render();
      }
    };
    row.append(b, x);
    list.append(row);
  });
}
function load(i, start) {
  cancelStart();
  releaseWind(false);
  reverseBuffer = null;
  phaseL = phaseR = 0;
  audio.pause();
  if (url) URL.revokeObjectURL(url);
  index = i;
  render();
  if (i < 0) {
    audio.removeAttribute('src');
    audio.load();
    label('Add music from your device');
    update();
    return;
  }
  url = URL.createObjectURL(songs[i]);
  audio.src = url;
  label('Ready · Press PLAY to start');
  update();
  if (start) play();
}
function play() {
  startVU();
  let current = url;
  audio.play().catch((e) => {
    if (url === current && e.name !== 'AbortError')
      label('Unable to play this file. Try another track.');
  });
}
audio.onplaying = () => {
  if (!wind && !audio.paused) label('Playing');
};
audio.onerror = () => {
  cancelStart();
  releaseWind(false);
  if (index >= 0) label('Unable to read this file. Try another track.');
};
audio.onended = () => {
  releaseWind(false);
  if (index < songs.length - 1) load(index + 1, true);
  else label('End of track');
};
audio.ontimeupdate = audio.onloadedmetadata = audio.onemptied = update;

// Import local files
const addButton = $('#add'),
  importBar = $('#importBar'),
  importText = $('#importText');
let importing = false,
  hideImport;
function choose(start = false) {
  if (importing) return;
  pending = start;
  files.click();
}
addButton.onclick = () => choose();
function trackInfo(file) {
  if (!tagCache.has(file))
    tagCache.set(
      file,
      readInfo(file).catch(() => ({})),
    );
  return tagCache.get(file);
}
files.onchange = async () => {
  const batch = Array.from(files.files);
  files.value = '';
  if (!batch.length || importing) return;
  const total = batch.length;
  let next = 0,
    done = 0;
  clearTimeout(hideImport);
  importing = true;
  addButton.disabled = true;
  addButton.classList.add('importing');
  function progress() {
    const percent = Math.floor((done * 100) / total);
    importBar.value = percent;
    importText.textContent =
      done === total
        ? 'Added · 100%'
        : 'Adding ' + (total > 1 ? done + '/' + total + ' · ' : '') + percent + '%';
    importBar.setAttribute('aria-valuetext', done + ' of ' + total + ' tracks · ' + percent + '%');
  }
  progress();
  try {
    if (songs.length === 1 && songs[0] === demoTrack) songs.length = 0;
    const first = songs.length;
    for (const file of batch) songs.push(file);
    if (!first || audio.error) {
      load(first, false);
      if (pending) startWithClick();
    } else render();
    async function scan() {
      while (next < total) {
        const file = batch[next++];
        await trackInfo(file);
        done++;
        progress();
      }
    }
    await Promise.all(Array.from({ length: Math.min(3, total) }, scan));
  } finally {
    importing = false;
    addButton.disabled = false;
    hideImport = setTimeout(() => addButton.classList.remove('importing'), 1300);
  }
};

// Mechanical button sounds
const keySounds = {
  wind: new Audio(soundData.wind),
  play: new Audio(soundData.play),
  stop: new Audio(soundData.stop),
};
for (const clip of Object.values(keySounds)) clip.preload = 'auto';
// The embedded FX files are mono PCM16 WAV with a 44-byte header.
// Keep the original waveform at 70%. Above it, soften only the largest peaks.
const fxOriginals = new Map(Object.values(keySounds).map((clip) => [clip, clip.src]));
const fxPrepared = new WeakMap();
function prepareKey(clip) {
  const level = fxLevel.valueAsNumber;
  const boost = Math.max(70, level);
  if (fxPrepared.get(clip) !== boost) {
    const original = fxOriginals.get(clip);
    if (boost === 70) {
      if (clip.src !== original) clip.src = original;
    } else {
      const bytes = Uint8Array.from(atob(original.split(',')[1]), (c) => c.charCodeAt(0));
      const data = new DataView(bytes.buffer);
      for (let i = 44; i < bytes.length; i += 2) {
        const x = ((data.getInt16(i, true) / 32768) * boost) / 70;
        const y =
          Math.abs(x) <= 0.92
            ? x
            : Math.sign(x) * (0.92 + 0.06 * Math.tanh((Math.abs(x) - 0.92) / 0.06));
        data.setInt16(i, Math.round(y * 32768), true);
      }
      clip.src = 'data:audio/wav;base64,' + btoa(String.fromCharCode(...bytes));
    }
    fxPrepared.set(clip, boost);
  }
  clip.volume = Math.min(1, level / 70);
}
function clickSound(action) {
  const clip = keySounds[action];
  if (!fxLevel.valueAsNumber) return;
  prepareKey(clip);
  clip.currentTime = 0;
  clip.play().catch(() => {});
}

// Play and stop
let starting = null,
  phaseL = 0,
  phaseR = 0;
// Keep the extra rotation from each mechanical start without seeking the song.
function spinUp() {
  const now = performance.now();
  const elapsed = (now - starting.lastSpin) / 1000;
  starting.lastSpin = now;
  const p = audio.duration ? Math.min(1, audio.currentTime / audio.duration) : 0;
  const { l, r } = reelRadii(p);
  const degrees = (560 * elapsed * 180) / Math.PI;
  phaseL = (phaseL + degrees / l) % 360;
  phaseR = (phaseR + degrees / r) % 360;
}
function reelRadii(p) {
  const core = 174,
    full = 268,
    area = full * full - core * core;
  return { core, full, l: Math.sqrt(full * full - area * p), r: Math.sqrt(core * core + area * p) };
}
function cancelStart() {
  if (!starting) return;
  starting.clear();
  keySounds.play.pause();
  starting = null;
  syncMechanism();
}
function startWithClick() {
  if (!fxLevel.valueAsNumber) return play();
  startVU();
  const clip = keySounds.play;
  const request = (starting = {
    lastSpin: performance.now(),
    clear() {
      spinUp();
      clip.removeEventListener('ended', finish);
      clip.removeEventListener('error', finish);
      clearTimeout(request.timer);
    },
  });
  function finish() {
    if (starting !== request) return;
    request.clear();
    starting = null;
    play();
    syncMechanism();
  }
  clip.addEventListener('ended', finish);
  clip.addEventListener('error', finish);
  request.timer = setTimeout(() => {
    if (starting === request) {
      clip.pause();
      finish();
    }
  }, 2500);
  prepareKey(clip);
  clip.currentTime = 0;
  clip.play().catch(finish);
  label('Starting');
  syncMechanism();
}
function toggle() {
  if (starting) return stopMusic();
  if (index < 0) return choose(true);
  if (wind) {
    releaseWind(false);
    audio.pause();
  }
  if (audio.paused) startWithClick();
  else {
    clickSound('stop');
    audio.pause();
    label('Paused');
  }
}
function stopMusic() {
  cancelStart();
  clickSound('stop');
  if (index < 0 || audio.error) return;
  releaseWind(false);
  audio.pause();
  label('Stopped');
  syncMechanism();
  update();
}
$('#play').onclick = toggle;
const stopKey = $('#stop'),
  stopFace = $('.stopCap');
let stopTimer;
function showStopPress() {
  clearTimeout(stopTimer);
  stopFace.classList.add('pressed');
  stopTimer = setTimeout(() => stopFace.classList.remove('pressed'), 180);
}
stopKey.addEventListener('pointerdown', (e) => {
  if (e.isPrimary && e.button === 0) showStopPress();
});
stopKey.onclick = () => {
  if (!stopFace.classList.contains('pressed') && !stopKey.matches(':active')) showStopPress();
  stopMusic();
};

// Fast-forward and rewind
const WIND_RATE = 10;
function windPosition(w) {
  return w.from + (w.direction * (performance.now() - w.start) * WIND_RATE) / 1000;
}
let wind = null,
  context,
  reverseBuffer;
async function reverseSound(w) {
  try {
    if (audio.duration > 1200) return;
    context ||= new AudioContext();
    await context.resume();
    if (wind !== w) return;
    if (!reverseBuffer) {
      const data = await songs[index].arrayBuffer();
      if (wind !== w) return;
      const buffer = await context.decodeAudioData(data);
      if (wind !== w) return;
      for (let c = 0; c < buffer.numberOfChannels; c++) buffer.getChannelData(c).reverse();
      reverseBuffer = buffer;
    }
    w.source = context.createBufferSource();
    w.source.buffer = reverseBuffer;
    w.source.playbackRate.value = WIND_RATE;
    w.gain = context.createGain();
    w.gain.gain.value = audio.muted ? 0 : audio.volume;
    startVU();
    w.source.connect(w.gain).connect(vuBus || context.destination);
    w.source.start(0, Math.max(0, reverseBuffer.duration - audio.currentTime));
  } catch {} // Position still moves if the browser cannot decode reverse audio.
}
function moveTape(w) {
  if (w.native) return;
  const target = windPosition(w);
  audio.currentTime = Math.max(0, Math.min(audio.duration, target));
  update();
  return target <= 0 || target >= audio.duration;
}
function releaseWind(resume = true) {
  const w = wind;
  if (!w) return;
  wind = null;
  machine.classList.remove('winding');
  clearInterval(w.timer);
  if (!audio.error && Number.isFinite(audio.duration)) moveTape(w);
  w.source?.stop();
  w.button.ariaPressed = 'false';
  audio.playbackRate = 1;
  if (!resume) return;
  if (w.playing && audio.currentTime < audio.duration) {
    play();
    label('Playing');
  } else {
    audio.pause();
    label('Stopped');
  }
  syncMechanism();
}
function beginWind(button, direction) {
  clickSound('wind');
  if (starting) {
    cancelStart();
    label('Stopped');
  }
  if (index < 0 || !Number.isFinite(audio.duration) || audio.error) return;
  const playing = wind ? wind.playing : !audio.paused;
  if (wind?.button === button) {
    releaseWind();
    return;
  }
  releaseWind(false);
  const w = (wind = {
    button,
    direction,
    playing,
    native: playing && direction > 0,
    from: audio.currentTime,
    start: performance.now(),
  });
  button.ariaPressed = 'true';
  machine.classList.add('winding');
  label(direction > 0 ? 'Fast-forward 10×' : 'Rewind 10×');
  if (w.native) {
    audio.playbackRate = WIND_RATE;
    play();
  } else {
    audio.pause();
    if (playing && direction < 0) reverseSound(w);
    w.timer = setInterval(() => {
      if (wind === w && moveTape(w)) releaseWind();
    }, 35);
  }
  syncMechanism();
  return w;
}
for (const [id, dir] of [
  ['ff', 1],
  ['rew', -1],
]) {
  const button = $('#' + id);
  let held;
  button.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    button.setPointerCapture(e.pointerId);
    held = beginWind(button, dir);
  };
  button.onpointerup = () => {
    if (held && wind === held && performance.now() - held.start >= 260) releaseWind();
    held = null;
  };
  button.onpointercancel = button.onlostpointercapture = () => {
    if (held && wind === held) releaseWind();
    held = null;
  };
  button.oncontextmenu = (e) => e.preventDefault();
  button.onclick = (e) => {
    if (index < 0) return choose();
    if (!e.detail && !e.pointerType) beginWind(button, dir);
  };
}
window.addEventListener('blur', () => releaseWind());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseWind();
});
audio.addEventListener('volumechange', () => {
  if (wind?.gain) wind.gain.gain.value = audio.muted ? 0 : audio.volume;
});
seek.oninput = () => {
  releaseWind();
  audio.currentTime = +seek.value;
  update();
};

// Volume and mute
function volume() {
  const v = audio.muted ? 0 : audio.volume * 100;
  $('#volValue').textContent = Math.round(v) + '%';
  $('#mute span').textContent = v ? 'Mute' : 'Unmute';
  vol.value = v;
  vol.style.setProperty('--v', v + '%');
  $('#sound').setAttribute('d', v ? 'M16 9q3 3 0 6M19 5q6 7 0 14' : 'M16 9l6 6m0-6-6 6');
  $('#muteSound').setAttribute('d', $('#sound').getAttribute('d'));
}
audio.volume = 0.75;
volume();
vol.oninput = () => {
  audio.muted = false;
  audio.volume = vol.value / 100;
  volume();
};
$('#mute').onclick = () => {
  if (!audio.volume) {
    audio.volume = 0.75;
    audio.muted = false;
  } else audio.muted = !audio.muted;
  volume();
};

// Playlist positioning and keyboard shortcuts
const stage = $('main'),
  deck = $('.machine'),
  playerSection = $('main>section'),
  tray = $('.queue-dock');
function measureTray() {
  if (!matchMedia('(min-width:741px)').matches) return;
  const original = deck.offsetWidth;
  const gap = parseFloat(getComputedStyle(stage).getPropertyValue('column-gap'));
  const space = tray.offsetLeft - playerSection.offsetWidth;
  const available = stage.clientWidth * 0.95 - playerSection.offsetWidth - tray.offsetWidth - space * 2;
  const width = Math.min(original, available);
  stage.style.setProperty('--ratio', width / original);
  stage.style.setProperty('--delta', width - original + 'px');
}
new ResizeObserver(measureTray).observe(stage);
window.addEventListener('resize', measureTray);
measureTray();
let revealTimer;
function playlist(open) {
  clearTimeout(revealTimer);
  stage.classList.toggle('with-list', open);
  $('#queue').setAttribute('aria-expanded', String(open));
  tray.inert = !open;
  if (!open) {
    if (tray.contains(document.activeElement)) $('#queue').focus({ preventScroll: true });
    return;
  }
  const current = $('#list [aria-current=true]');
  if (current) {
    const list = $('#list'),
      row = current.parentElement;
    const y = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (y < 0 || y + row.offsetHeight > list.clientHeight) list.scrollTop += y - list.clientHeight / 2;
  }
  if (matchMedia('(max-width:740px)').matches) {
    const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
    revealTimer = setTimeout(
      () => tray.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' }),
      reduced ? 0 : 350,
    );
  }
}
$('#queue').onclick = () => playlist(tray.inert);
$('#close').onclick = () => playlist(false);
document.addEventListener(
  'keydown',
  (e) => {
    if (
      e.key === 'Escape' &&
      !tray.inert &&
      $('#vuPanel').hidden &&
      $('#volPanel').hidden &&
      $('#fxPanel').hidden &&
      $('#lightPanel').hidden
    )
      playlist(false);
  },
  true,
);
document.onkeydown = (e) => {
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    if (!e.repeat) toggle();
  }
};
const machine = $('.machine');
function syncMechanism() {
  refreshTape();
  tapeAction();
  if (starting || ((wind ? wind.playing : !audio.paused) && !audio.ended && !audio.error)) {
    machine.classList.add('running');
  } else if (machine.classList.contains('running')) {
    machine.classList.remove('running');
  }
}
for (const event of ['play', 'playing', 'pause', 'ended', 'error', 'emptied'])
  audio.addEventListener(event, syncMechanism);
