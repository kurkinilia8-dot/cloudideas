// В production-режиме стартуем без тестовых вопросов и ответов.
state.questions = [];
state.activeQuestionId = null;
const previewWords = [['команда',8],['идеи',7],['фокус',6],['доверие',5],['ритм',4],['энергия',4],['синхронность',3]];

// Убираем тестовые значения из стартового интерфейса.
$('#cloudTitle').value = '';
$('#cloudQuestion').value = '';
$('#cloudHint').value = '';
$('#cloudQuestion').removeAttribute('required');
// Ограничение «один ответ с браузера» пока не входит в модель сессии Supabase.
// Убираем неработающую настройку из production-интерфейса.
document.querySelectorAll('.setting-line').forEach(line => {
  if (line.textContent.includes('Один ответ с браузера') || line.textContent.includes('Показывать облако участникам')) line.remove();
});
$('.mini-question').textContent = 'Предварительный просмотр появится после создания сессии';
$('.share-url').innerHTML = '<span id="shareUrlText">ссылка появится после создания</span><button id="copyLink">⧉</button>';
$('#adminSessionTitle').innerHTML = 'Новая <i>сессия.</i>';
const recentResponsesLabel = document.querySelector('.stat-card small');
if (recentResponsesLabel) recentResponsesLabel.innerHTML = '<b id="recentResponses">+0</b> за последний час';

renderAll = function() {
  layoutCloud('#homeCloud', previewWords, state.theme === 'dark');
  layoutCloud('#createCloud', previewWords, state.theme === 'dark');
  layoutCloud('#participantCloud', []);
  layoutCloud('#adminCloud', []);
};

function refreshCreatePreview() {
  const question = $('#cloudQuestion')?.value.trim();
  $('.mini-question').textContent = question || 'Так вопрос увидят участники';
  layoutCloud('#createCloud', previewWords, state.theme === 'dark');
}
$('#cloudQuestion')?.addEventListener('input', refreshCreatePreview);
refreshCreatePreview();

// Переключатель темы работает и на стартовой странице, и в production-режиме.
$('#themeToggle')?.addEventListener('click', event => {
  event.preventDefault();
  event.stopImmediatePropagation();
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  document.body.classList.toggle('dark', state.theme === 'dark');
  renderAll();
}, true);

renderParticipant = function() {
  const question = activeQuestion();
  $('#participantSessionLabel').textContent = state.sessionTitle || 'облако команды';
  if (!question) {
    $('#participantTitle').textContent = 'Ожидание активного вопроса';
    $('#participantHint').textContent = 'Организатор ещё не активировал вопрос';
    $('#responseCount').textContent = '0 ответов';
    $('#answerInput').disabled = true;
    $('#answerForm button').disabled = true;
    layoutCloud('#participantCloud', []);
    return;
  }
  $('#participantTitle').textContent = question.text;
  $('#participantHint').textContent = state.status === 'active' ? 'До четырёх слов — одна мысль' : 'Сессия остановлена';
  $('#responseCount').textContent = `${question.responses.length} ответов · обновляется сейчас`;
  $('#participantStopped').classList.toggle('hidden', state.status === 'active');
  $('#answerInput').disabled = state.status !== 'active';
  $('#answerForm button').disabled = state.status !== 'active';
  layoutCloud('#participantCloud', question.words);
};

function escapeResponseHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[character]));
}

function updateRecentResponses(question) {
  const recent = (question?.responseRows || []).filter(row => {
    const timestamp = Date.parse(row.created_at);
    return Number.isFinite(timestamp) && timestamp >= Date.now() - 60 * 60 * 1000;
  }).length;
  $('#recentResponses').textContent = `+${recent}`;
}

renderResponses = function() {
  const question = activeQuestion();
  const list = $('#responsesList');
  if (!question || !list) return;
  const rows = question.responseRows?.length
    ? question.responseRows
    : question.responses.map(word => ({ word, id: '', created_at: '' }));
  list.innerHTML = rows.map(row => `<div class="response-item"><div><b>${escapeResponseHtml(row.word)}</b><small>${row.created_at ? new Date(row.created_at).toLocaleString('ru-RU') : 'ответ получен'}</small></div>${row.id ? `<button class="question-action danger-mini" data-response-delete="${row.id}" title="Удалить ответ">Удалить</button>` : '<small class="response-legacy-note">обновите SQL для удаления</small>'}</div>`).join('') || '<div class="empty-list">Ответов пока нет</div>';
  $('#totalResponses').textContent = question.responses.length;
  $('#uniqueWords').textContent = new Set(question.responses.map(word => word.toLowerCase())).size;
  $('#activeQuestionLabel').textContent = question.text;
  updateRecentResponses(question);
};

renderAdmin = function() {
  $('#adminSessionTitle').textContent = state.sessionTitle || 'Новая сессия';
  renderQuestions();
  const question = activeQuestion();
  if (!question) {
    $('#questionsList').innerHTML = '<div class="empty-list">Создайте первый вопрос для сессии</div>';
    $('#responsesList').innerHTML = '<div class="empty-list">Ответов пока нет</div>';
    $('#totalResponses').textContent = '0';
    $('#uniqueWords').textContent = '0';
    $('#recentResponses').textContent = '+0';
    $('#activeQuestionLabel').textContent = 'Вопрос ещё не активирован';
    layoutCloud('#adminCloud', []);
  } else {
    renderResponses();
    layoutCloud('#adminCloud', question.words, state.theme === 'dark');
  }
  $('#sessionStatus').textContent = state.status === 'active' ? 'Сбор идёт' : 'Остановлено';
  $('#stopCollection').textContent = state.status === 'active' ? 'Остановить сбор' : 'Возобновить сбор';
};
