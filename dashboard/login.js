// Demonstration only: the static dashboard has no authentication service.
// Keep sample passwords out of browser storage, URLs and logs.
(() => {
  const DEMO_USER = { username: 'jiggy.bola', name: 'Jiggy Bola', role: 'Presidency' };
  const DEMO_PASSWORD = 'ADRdemo2026!';
  const $ = id => document.getElementById(id);
  let identified = false;

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const next = theme === 'dark' ? 'light' : 'dark';
    $('login-theme').setAttribute('aria-label', `Switch to ${next} mode`);
    $('login-theme').querySelector('use').setAttribute('href', theme === 'dark' ? '#sun' : '#moon');
    try { localStorage.setItem('theme', theme); } catch { /* Theme still works without storage. */ }
  }
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  $('login-theme').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
  $('login-year').textContent = new Date().getFullYear();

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

  $('username-form').addEventListener('submit', event => {
    event.preventDefault();
    clearError('username');
    if ($('username').value.trim().toLowerCase() !== DEMO_USER.username) {
      showError('username', 'For this demo, use the username jiggy.bola.');
      return;
    }
    identified = true;
    $('profile-name').textContent = DEMO_USER.name;
    $('profile-username').textContent = DEMO_USER.username;
    $('profile-role').textContent = DEMO_USER.role;
    $('login-title').textContent = 'Welcome back, Jiggy.';
    $('login-subtitle').textContent = 'Your workspace is ready. Enter your password to continue.';
    $('username-form').hidden = true;
    $('password-panel').hidden = false;
    $('account-step').removeAttribute('aria-current');
    $('account-step').setAttribute('data-complete', '');
    $('password-step').setAttribute('aria-current', 'step');
    $('password').focus();
  });

  $('password-toggle').addEventListener('click', () => {
    const show = $('password').type === 'password';
    $('password').type = show ? 'text' : 'password';
    $('password-toggle').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    $('password-toggle').setAttribute('aria-pressed', String(show));
  });
  $('fill-password').addEventListener('click', () => {
    $('password').value = DEMO_PASSWORD;
    clearError('password');
    $('password').focus();
  });
  $('change-account').addEventListener('click', () => {
    identified = false;
    $('password').value = '';
    maskPassword();
    clearError('password');
    $('password-panel').hidden = true;
    $('username-form').hidden = false;
    $('login-title').textContent = 'Welcome to ADR.';
    $('login-subtitle').textContent = 'A clearer picture starts here. Sign in to your workspace.';
    $('account-step').setAttribute('aria-current', 'step');
    $('account-step').removeAttribute('data-complete');
    $('password-step').removeAttribute('aria-current');
    $('username').focus();
  });
  for (const field of ['username', 'password']) $(field).addEventListener('input', () => clearError(field));

  $('password-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!identified) return;
    clearError('password');
    if ($('password').value !== DEMO_PASSWORD) {
      showError('password', 'That password doesn’t match. Use “Fill demo password” to try the demo.');
      return;
    }
    try {
      sessionStorage.setItem('adr-demo-profile', JSON.stringify(DEMO_USER));
    } catch {
      showError('password', 'Browser storage is unavailable. Allow session storage to open your demo profile.');
      return;
    }
    $('password').value = '';
    $('sign-in').disabled = true;
    $('sign-in').textContent = 'Opening your workspace…';
    window.location.assign('index.html');
  });
  // A browser back navigation must not restore a typed password.
  addEventListener('pageshow', () => {
    $('password').value = '';
    maskPassword();
    $('sign-in').disabled = false;
    $('sign-in').innerHTML = 'Sign in to workspace <svg><use href="#arrow"/></svg>';
  });
})();
