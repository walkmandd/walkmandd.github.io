// Scale the face artwork to the size of the player.
const surface = document.querySelector('.original');
function fitFace() {
  const z = parseFloat(getComputedStyle(surface).width) / 1070;
  surface.style.setProperty(
    '--projection',
    'matrix3d(' +
      [
        1.0506058924923751, 0.03295688751649754, 0, -0.00003648053854593108, -0.0032227174616328183,
        0.8596254827219757, 0, -0.0000017162681697307798, 0, 0, 1, 0, -1207.1203887340462,
        -885.5570603828733, 0, 1,
      ]
        .map((n, i) => (i % 4 < 2 ? n * z : n))
        .join(',') +
      ')',
  );
}
fitFace();
new ResizeObserver(fitFace).observe(surface);
