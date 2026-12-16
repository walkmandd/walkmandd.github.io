// The two analysers share the audible stereo bus, including reverse playback.
let vuBus, vuSource, vuFrame, vuTime;
const channels = [...document.querySelectorAll('.dial')].map((dial) => ({
  needle: dial.querySelector('.needle'),
  level: 0,
  speed: 0,
}));
function startVU() {
  try {
    context ||= new AudioContext();
    if (context.state !== 'running') context.resume().catch(() => {});
    if (!vuBus) {
      const bus = context.createGain();
      bus.channelCount = 2;
      bus.channelCountMode = 'explicit';
      bus.connect(context.destination);
      const splitter = context.createChannelSplitter(2);
      bus.connect(splitter);
      channels.forEach((m, i) => {
        m.analyser = context.createAnalyser();
        m.analyser.fftSize = 4096;
        m.samples = new Float32Array(m.analyser.fftSize);
        splitter.connect(m.analyser, i);
      });
      vuSource = context.createMediaElementSource(audio);
      vuSource.connect(bus);
      vuBus = bus;
    }
    if (!vuFrame) {
      vuTime = context.currentTime;
      vuFrame = requestAnimationFrame(renderVU);
    }
  } catch (err) {
    console.warn('VU unavailable', err);
  }
}
// Rectified sine reference at -16 dBFS. Values are matched to the photographed ticks.
const reference = (2 / Math.PI) * 10 ** (-16 / 20);
// Apply trim only to the meter inputs. Audio output is unchanged.
const vuTrim = $('#vuTrim'),
  vuValue = $('#vuValue');
vuTrim.value = vuTrim.defaultValue;
let vuFactor = 1;

function setTrim() {
  const db = vuTrim.valueAsNumber;
  vuFactor = 10 ** (db / 20);
  vuValue.textContent =
    (db > 0 ? '+' : db < 0 ? '−' : '') + Math.abs(db).toLocaleString('vi-VN') + ' dB';
  vuTrim.setAttribute('aria-valuetext', vuValue.textContent);
  vuTrim.style.setProperty(
    '--trim',
    (100 * (db - Number(vuTrim.min))) / (vuTrim.max - vuTrim.min) + '%',
  );
}
vuTrim.addEventListener('input', setTrim);
setTrim();
const graduations = [
  [0, -38],
  [0.1, -33.7],
  [0.31623, -23],
  [0.44668, -13.6],
  [0.56234, -4.85],
  [0.70795, 4.8],
  [0.79433, 9.45],
  [0.89125, 14.1],
  [1, 18.55],
  [1.122, 23.2],
  [1.259, 27.35],
  [1.41254, 31.6],
  [1.58, 37.5],
];
function deflection(value) {
  for (let i = 1; i < graduations.length; i++) {
    const [hi, b] = graduations[i],
      [lo, a] = graduations[i - 1];
    if (value <= hi) return a + ((b - a) * (value - lo)) / (hi - lo);
  }
  return 37.5;
}
// Exact damped second-order step, including angular velocity between samples.
function moveCoil(m, input, seconds) {
  const z = 0.812,
    w = 13.5,
    k = z * w,
    d = w * Math.sqrt(1 - z * z);
  const decay = Math.exp(-k * seconds),
    c = Math.cos(d * seconds),
    s = Math.sin(d * seconds) / d;
  const offset = m.level - input;
  m.level = input + decay * (offset * c + (m.speed + k * offset) * s);
  m.speed = decay * (m.speed * c - (k * m.speed + w * w * offset) * s);
  if (m.level <= 0 || m.level >= 1.58) {
    m.level = Math.max(0, Math.min(1.58, m.level));
    m.speed = 0;
  }
}
function renderVU() {
  const time = context.currentTime,
    dt = Math.max(0, time - vuTime);
  vuTime = time;
  const live = !audio.paused || Boolean(wind?.source);
  let moving = false;
  for (const m of channels) {
    if (live && dt > 0) {
      const data = m.samples,
        rate = context.sampleRate;
      m.analyser.getFloatTimeDomainData(data);
      const size = Math.min(data.length, Math.max(1, Math.round(dt * rate)));
      for (let i = data.length - size; i < data.length; i += 128) {
        const end = Math.min(i + 128, data.length);
        let total = 0,
          peak = 0;
        for (let j = i; j < end; j++) {
          const amplitude = Math.abs(data[j]);
          total += amplitude;
          peak = Math.max(peak, amplitude);
        }
        driveBars(m, peak, (end - i) / rate, true);
        moveCoil(m, (vuFactor * total) / (end - i) / reference, (end - i) / rate);
      }
    } else if (!live) {
      driveBars(m, 0, Math.max(dt, 0.001), false);
      moveCoil(m, 0, Math.max(dt, 0.001));
      if (m.level < 0.0001 && Math.abs(m.speed) < 0.01) m.level = m.speed = 0;
    }
    m.needle.setAttribute('transform', 'rotate(' + deflection(m.level).toFixed(3) + ' 801 1010)');
    if (m.level || m.speed || m.held || m.envelope) moving = true;
  }
  vuFrame = live || moving ? requestAnimationFrame(renderVU) : 0;
}

// Printed labels align with alternating segments, including the final +15 dB cell.
const marks = [-40, -30, -20, -10, -5, -3, -1, 0, 1, 3, 5, 10, 15];
const thresholds = marks.flatMap((v, i) => (i === marks.length - 1 ? [v] : [v, (v + marks[i + 1]) / 2]));
const display = $('#vfd'),
  analog = $('.meters');
function buildDisplay() {
  const labels = marks
    .map(
      (n, i) =>
        '<text class="' +
        (n < 0 ? 'cyan' : 'orange') +
        '" x="' +
        (67 + i * 42) +
        '" y="41">' +
        (n > 0 ? '+' : '') +
        String(n).replace('-', '−') +
        '</text>',
    )
    .join('');
  const rows = ['L', 'R']
    .map((channel, row) => {
      const y = 51 + row * 40;
      const segments = thresholds.map(
        (_, i) =>
          '<rect class="segment" x="' +
          (58 + 21 * i) +
          '" y="' +
          y +
          '" width="17.8" height="12.5" rx=".8"/>',
      );
      return (
        '<g class="rack"><text x="30" y="' +
        (y + 13) +
        '" class="cyan" font-size="23">' +
        channel +
        '</text><g class="segments" fill="url(#coldCells)">' +
        segments.slice(0, 14).join('') +
        '</g><g class="segments warm" fill="url(#warmCells)">' +
        segments.slice(14).join('') +
        '</g></g>'
      );
    })
    .join('');
  display.innerHTML = `<svg viewBox="0 0 608 174" text-anchor="middle" aria-hidden="true">
 <defs>
 <pattern id="coldCells" width="2.5" height="2.5" patternUnits="userSpaceOnUse"><rect width="2.5" height="2.5" fill="#7fc4b9"/><circle cx="1.2" cy="1.2" r="1.04" fill="#dcfff8"/></pattern>
 <pattern id="warmCells" width="2.5" height="2.5" patternUnits="userSpaceOnUse"><rect width="2.5" height="2.5" fill="#c33206"/><circle cx="1.2" cy="1.2" r="1.04" fill="#ff7226"/></pattern>
 </defs>
 <g class="marks"><text x="30" y="41" class="cyan">dB</text>${labels}</g>
 ${rows}
 <g class="symbols">
 <path class="play" d="M133 129L158 139L133 149Z"/>
 <path class="stop" d="M136 130h18v18h-18z"/>
 <path class="pause" d="M139 130v18m11-18v18" stroke-width="5"/>
 <path class="ff" d="M128 130l16 9-16 9zM145 130l16 9-16 9z"/>
 <path class="rew" d="M161 130l-16 9 16 9zM144 130l-16 9 16 9z"/>
 </g></svg>`;
  display.querySelectorAll('.rack').forEach((row, i) => {
    Object.assign(channels[i], {
      cells: Array.from(row.querySelectorAll('.segment')),
      envelope: 0,
      hold: 0,
      held: 0,
      lit: -1,
      marker: -1,
    });
  });
}
function paintBars(m) {
  const db = 20 * Math.log10(Math.max(1e-6, m.envelope * vuFactor));
  const heldDb = 20 * Math.log10(Math.max(1e-6, m.held * vuFactor));
  let count = 0,
    marker = -1;
  for (let i = 0; i < thresholds.length; i++) {
    if (db >= thresholds[i]) count++;
    if (heldDb >= thresholds[i]) marker = i;
  }
  if (count === m.lit && marker === m.marker) return;
  m.lit = count;
  m.marker = marker;
  m.cells.forEach((cell, i) => {
    cell.classList.toggle('lit', i < count);
    cell.classList.toggle('ember', i === marker && i >= count);
  });
}
function driveBars(m, peak, dt, live) {
  // Fast rise, logarithmic release and a brief, fading peak memory per channel.
  const input = peak / 10 ** (-16 / 20);
  const rise = 1 - Math.exp(-dt / 0.007);
  if (input > m.envelope) m.envelope += (input - m.envelope) * rise;
  else m.envelope = Math.max(input, m.envelope * Math.exp(-dt * (live ? 3.9 : 10)));
  if (m.envelope >= m.held) {
    m.held = m.envelope;
    m.hold = 0.32;
  } else if (live && m.hold > 0) m.hold -= dt;
  else m.held = Math.max(m.envelope, m.held * Math.exp(-dt * (live ? 2.8 : 10)));
  if (m.envelope < 0.0001) m.envelope = 0;
  if (m.held < 0.0001) m.held = 0;
  if (!display.hidden) paintBars(m);
}
function chooseMeter(mode) {
  const digital = mode === 'vfd';
  display.hidden = !digital;
  analog.hidden = digital;
  $('#digitalMode').setAttribute('aria-pressed', String(digital));
  $('#analogMode').setAttribute('aria-pressed', String(!digital));
  if (digital) channels.forEach(paintBars);
}
buildDisplay();
chooseMeter('analog');
for (const [id, value] of [
  ['digitalMode', 'vfd'],
  ['analogMode', 'analog'],
]) {
  $('#' + id).onclick = () => {
    chooseMeter(value);
  };
}
