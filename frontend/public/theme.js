// Sets the colour theme before the first paint so the page never flashes.
(function () {
  var saved = null;
  try {
    saved = localStorage.getItem('cm-theme');
  } catch (e) {
    /* storage blocked: follow the device */
  }
  var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
