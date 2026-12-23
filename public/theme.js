// Loaded in <head>, so the theme is set before the first paint.
// A saved choice wins over the device setting. Storage may be blocked or hold junk.
;(function () {
  var root = document.documentElement
  var device = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null

  function saved() {
    try {
      var value = window.localStorage.getItem('theme')
      return value === 'dark' || value === 'light' ? value : null
    } catch {
      return null
    }
  }
  function apply() {
    // set by the header button, so a device change cannot undo a choice that could not be saved
    if (root.dataset.themeChosen) return
    root.dataset.theme = saved() || (device && device.matches ? 'dark' : 'light')
  }

  apply()
  if (device && device.addEventListener) device.addEventListener('change', apply)
})()
