// Loaded in <head>, so the theme is set before the first paint.
// Light unless the person turned dark on. Storage may be blocked or hold junk.
;(function () {
  var theme = 'light'
  try {
    if (window.localStorage.getItem('theme') === 'dark') theme = 'dark'
  } catch {
    // blocked storage: stay light
  }
  document.documentElement.dataset.theme = theme
})()
