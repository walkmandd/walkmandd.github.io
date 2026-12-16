const themeButton = $('#theme');
function paintTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeButton.setAttribute('aria-pressed', String(dark));
  themeButton.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
  draw();
}
const browserTheme = window.matchMedia('(prefers-color-scheme: dark)');
paintTheme(browserTheme.matches);
browserTheme.addEventListener('change', (event) => paintTheme(event.matches));
themeButton.onclick = () => {
  paintTheme(document.documentElement.dataset.theme !== 'dark');
};

function setupSlider(button, panel, input) {
  function show(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }
  button.onclick = (e) => {
    show(panel.hidden);
    if (!panel.hidden && e.detail === 0) input.focus();
  };
  function outside(e) {
    if (!panel.hidden && !panel.contains(e.target) && !button.contains(e.target)) show(false);
  }
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      show(false);
      button.focus();
    }
  });
}
setupSlider($('#vuSwitch'), $('#vuPanel'), vuTrim);
setupSlider($('#volSwitch'), $('#volPanel'), vol);

function chooseView(back) {
  refreshTape();
  stage.classList.toggle('rear', back);
  $('#portrait').setAttribute('aria-pressed', String(!back));
  $('#landscape').setAttribute('aria-pressed', String(back));
  $('.original').setAttribute('aria-hidden', String(back));
  $('.backcase').setAttribute('aria-hidden', String(!back));
}
deck.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.target.closest('button')) return;
  const back = stage.classList.contains('rear');
  const surface = back ? $('.backcase') : $('.original');
  const rect = surface.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
    return;
  chooseView(!back);
});
$('#portrait').onclick = () => chooseView(false);
$('#landscape').onclick = () => chooseView(true);
const rotorL = $('#wheelL'),
  rotorR = $('#wheelR'),
  supply = $('#supply'),
  takeup = $('#takeup');
let tapeFrame = 0;
function showTape() {
  tapeFrame = 0;
  if (!stage.classList.contains('rear') || document.hidden) return;
  const d = Number.isFinite(audio.duration) ? audio.duration : 0;
  const t = wind && !wind.native ? windPosition(wind) : audio.currentTime;
  const p = d ? Math.min(1, Math.max(0, t / d)) : 0;
  // Wound tape area is proportional to elapsed time. Integrate angular speed v/r.
  const { core, full, l, r } = reelRadii(p);
  if (starting) spinUp();
  const travel = (2 * 560 * d * p * 180) / Math.PI;
  supply.setAttribute('r', l);
  takeup.setAttribute('r', r);
  rotorL.setAttribute('transform', 'rotate(' + ((33 - phaseL - travel / (full + l)) % 360) + ')');
  rotorR.setAttribute('transform', 'rotate(' + ((-8 - phaseR - travel / (core + r)) % 360) + ')');
  if (starting || wind || (!audio.paused && !audio.ended)) tapeFrame = requestAnimationFrame(showTape);
}
function refreshTape() {
  if (!tapeFrame) tapeFrame = requestAnimationFrame(showTape);
}
for (const evt of ['play', 'pause', 'seeking', 'loadedmetadata', 'emptied', 'ended'])
  audio.addEventListener(evt, refreshTape);
document.addEventListener('visibilitychange', refreshTape);
const tapeKey = $('#tapeKey');
tapeKey.onclick = () => {
  if (starting || wind || !audio.paused) stopMusic();
  else toggle();
};
function tapeAction() {
  const action = starting || wind || !audio.paused ? 'Stop' : 'Play';
  tapeKey.setAttribute('aria-label', action + ' via cassette window');
}
for (const evt of ['play', 'pause', 'ended', 'emptied']) audio.addEventListener(evt, tapeAction);
tapeAction();

const lightLevel = $('#lightLevel');
lightLevel.value = lightLevel.defaultValue;
setupSlider($('#lightSwitch'), $('#lightPanel'), lightLevel);
function setDeckBrightness() {
  const value = lightLevel.valueAsNumber;
  deck.style.setProperty('--deck-filter', value === 100 ? 'none' : 'brightness(' + value + '%)');
  lightLevel.style.setProperty('--trim', value - 50 + '%');
  lightLevel.setAttribute('aria-valuetext', value + '%');
  $('#lightValue').value = value + '%';
}

lightLevel.addEventListener('input', setDeckBrightness);
setDeckBrightness();
const fxLevel = $('#fxLevel');
fxLevel.value = fxLevel.defaultValue;
setupSlider($('#fxSwitch'), $('#fxPanel'), fxLevel);
function adjustFX() {
  const value = fxLevel.valueAsNumber;
  fxLevel.style.setProperty('--trim', value + '%');
  fxLevel.setAttribute('aria-valuetext', value + '%');
  $('#fxValue').value = value + '%';
  for (const clip of Object.values(keySounds)) clip.volume = Math.min(1, value / 70);
}

fxLevel.oninput = adjustFX;
adjustFX();
