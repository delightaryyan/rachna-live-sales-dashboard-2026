(() => {
  const userName = document.getElementById('signed-in-user');
  const avatar = document.getElementById('user-avatar');
  fetch('/api/auth/me', { cache: 'no-store' }).then((response) => {
    if (response.status === 401) throw new Error('session');
    return response.json();
  }).then(({ user }) => {
    if (!user) return;
    document.body.dataset.dashboardRole = user.role;
    userName.textContent = user.username;
    avatar.textContent = user.username.slice(0, 1).toLocaleUpperCase('en-IN');
    avatar.setAttribute('aria-label', `${user.username}${user.role === 'admin' ? ', administrator' : ''}`);
    window.dispatchEvent(new CustomEvent('dashboard-user-ready', { detail: user }));
  }).catch(() => {});

  document.getElementById('logout-button')?.addEventListener('click', async () => {
    try { await fetch('/api/auth/logout', { method: 'POST' }); } finally { window.location.replace('/login'); }
  });
})();
