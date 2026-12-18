// Разделяет публичный интерфейс участника и секретную панель организатора.
(function configureApplicationMode() {
  const params = new URLSearchParams(location.search);
  const hasSession = params.has('session');
  const isAdmin = location.hash.startsWith('#admin=');

  window.setApplicationMode = function(mode) {
    document.body.dataset.appMode = mode;
    const show = id => document.querySelector(id)?.classList.add('active-view');
    const hide = id => document.querySelector(id)?.classList.remove('active-view');
    hide('#homeView'); hide('#createView'); hide('#participantView'); hide('#adminView');
    if (mode === 'participant') show('#participantView');
    else if (mode === 'admin') show('#adminView');
    else show('#homeView');
    document.querySelector('.topbar nav')?.classList.toggle('hidden', mode !== 'landing');
  };

  // На публичной странице нет доступа к созданию, админке и демо-переходам.
  document.querySelectorAll('.nav-link[data-view="home"], .nav-link[data-view="participant"], .nav-link[data-view="admin"], [data-view="participant"]').forEach(item => item.remove());
  const themeToggle = document.querySelector('#themeToggle');
  if (themeToggle) { themeToggle.textContent = '☾'; themeToggle.title = 'Сменить тему'; }
  if (hasSession) setApplicationMode(isAdmin ? 'admin' : 'participant');
  else setApplicationMode('landing');
})();
