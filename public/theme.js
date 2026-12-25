const systemTheme = matchMedia('(prefers-color-scheme: dark)');
let preference;
try {
  preference = localStorage.getItem('velocity-theme');
} catch {
  // Storage may be unavailable in private browsing.
}

function applyTheme() {
  const dark = preference ? preference === 'dark' : systemTheme.matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('#themeToggle')?.setAttribute('aria-pressed', String(dark));
}

applyTheme();
systemTheme.addEventListener('change', applyTheme);
document.addEventListener('DOMContentLoaded', () => {
  applyTheme();
  document.querySelector('#themeToggle').addEventListener('click', () => {
    preference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    try {
      localStorage.setItem('velocity-theme', preference);
    } catch {
      // Keep the selected theme for the current page.
    }
  });
});
