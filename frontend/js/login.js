(() => {
  const form = document.getElementById('login-form');
  const submit = document.getElementById('login-submit');
  const error = document.getElementById('login-error');
  const params = new URLSearchParams(window.location.search);
  const requestedNext = params.get('next') || '/';
  const nextPath = requestedNext.startsWith('/') && !requestedNext.startsWith('//') ? requestedNext : '/';

  fetch('/api/auth/me', { cache: 'no-store' }).then((response) => response.json()).then(({ user }) => {
    if (user) window.location.replace(nextPath);
  }).catch(() => {});

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.hidden = true;
    submit.disabled = true;
    submit.innerHTML = 'Signing in…';
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: form.elements.username.value.trim(),
          password: form.elements.password.value
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Sign in failed.');
      window.location.replace(nextPath);
    } catch (cause) {
      error.textContent = cause.message || 'Unable to sign in. Try again.';
      error.hidden = false;
      submit.disabled = false;
      submit.innerHTML = 'Sign in <span aria-hidden="true">→</span>';
    }
  });
})();
