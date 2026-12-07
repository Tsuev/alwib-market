export function applyTheme(themeId: string) {
  if (themeId === 'minimal') {
    document.documentElement.removeAttribute('data-theme')
  } else {
    document.documentElement.setAttribute('data-theme', themeId)
  }
  // Body background follows the theme via CSS (var(--bg)); keep inline styles out
  // of the way so the app-level dark theme can take over.
  document.body.style.background = ''
}
