// Static demo: any non-empty sample password opens the dashboard.
(() => {
  const DEMO_USER = { username: 'jiggy.bola', name: 'Jiggy Bola', role: 'Presidency' };
  const $ = id => document.getElementById(id);
  let identified = false;

  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const systemTheme = () => systemDark.matches ? 'dark' : 'light';
  function showTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const next = theme === 'dark' ? 'light' : 'dark';
    $('login-theme').setAttribute('aria-label', `Switch to ${next} mode`);
    $('login-theme').querySelector('use').setAttribute('href', theme === 'dark' ? '#sun' : '#moon');
  }
  showTheme(document.documentElement.dataset.theme);
  $('login-theme').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    // Same rule as the dashboard: going back to the system's own theme follows the system again
    try { localStorage.setItem('theme-choice', next === systemTheme() ? '' : next); } catch { /* Theme still works without storage. */ }
    showTheme(next);
  });
  systemDark.addEventListener('change', () => {
    let choice = null;
    try { choice = localStorage.getItem('theme-choice'); } catch { /* private window */ }
    if (!choice) showTheme(systemTheme());
  });

  function clearError(field) {
    $(field).removeAttribute('aria-invalid');
    $(`${field}-error`).hidden = true;
    $(`${field}-error`).textContent = '';
  }
  function showError(field, message) {
    $(field).setAttribute('aria-invalid', 'true');
    $(`${field}-error`).textContent = message;
    $(`${field}-error`).hidden = false;
    $(field).focus();
  }
  function maskPassword() {
    $('password').type = 'password';
    $('password-toggle').setAttribute('aria-label', 'Show password');
    $('password-toggle').setAttribute('aria-pressed', 'false');
  }

  // The line fills to the password once the account is known, then to the button once a password is typed.
  function showFlow() {
    const typed = identified && $('password').value !== '';
    $('account-station').className = `login-station ${identified ? 'flowing' : 'open'}`;
    $('password-station').className = `login-station ${typed ? 'flowing' : identified ? 'open' : ''}`;
    $('password-lock').setAttribute('href', identified ? '#lock-open' : '#lock');
  }
  function setIdentified(value) {
    identified = value;
    $('password').value = '';
    maskPassword();
    clearError('username');
    clearError('password');
    $('username-entry').hidden = value;
    $('profile-entry').hidden = !value;
    $('password').disabled = !value;
    $('password-toggle').hidden = !value;
    $('sign-in').textContent = value ? 'Sign in' : 'Continue';
    showFlow();
  }
  setIdentified(false);

  $('password-toggle').addEventListener('click', () => {
    const show = $('password').type === 'password';
    $('password').type = show ? 'text' : 'password';
    $('password-toggle').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    $('password-toggle').setAttribute('aria-pressed', String(show));
  });
  $('change-account').addEventListener('click', () => {
    setIdentified(false);
    $('username').focus();
  });
  for (const field of ['username', 'password']) $(field).addEventListener('input', () => { clearError(field); showFlow(); });

  $('login-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!identified) {
      if ($('username').value.trim().toLowerCase() !== DEMO_USER.username) {
        showError('username', 'Use jiggy.bola.');
        return;
      }
      $('profile-name').textContent = DEMO_USER.name;
      $('profile-role').textContent = DEMO_USER.role;
      setIdentified(true);
      $('password').focus();
      return;
    }
    if (!$('password').value) {
      showError('password', 'Enter a password.');
      return;
    }
    try {
      sessionStorage.setItem('adr-demo-profile', JSON.stringify(DEMO_USER));
    } catch {
      showError('password', 'Allow session storage to continue.');
      return;
    }
    $('password').value = '';
    $('sign-in').disabled = true;
    window.location.assign('index.html');
  });
  addEventListener('pageshow', () => {
    $('password').value = '';
    maskPassword();
    showFlow();
    $('sign-in').disabled = false;
  });
})();
