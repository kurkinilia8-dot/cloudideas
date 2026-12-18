// В production-режиме стартуем без тестовых вопросов и ответов.
state.questions = [];
state.activeQuestionId = null;
const previewWords = [['команда',8],['идеи',7],['фокус',6],['доверие',5],['ритм',4],['энергия',4],['синхронность',3]];

// Убираем тестовые значения из стартового интерфейса.
$('#cloudTitle').value = '';
$('#cloudQuestion').value = '';
$('#cloudHint').value = '';
$('#cloudQuestion').removeAttribute('required');
$('.mini-question').textContent = 'Предварительный просмотр появится после создания сессии';
$('.share-url').innerHTML = '<span id="shareUrlText">ссылка появится после создания</span><button id="copyLink">⧉</button>';
$('#adminSessionTitle').innerHTML = 'Новая <i>сессия.</i>';

renderAll = function() {
  layoutCloud('#homeCloud', previewWords);
  layoutCloud('#createCloud', previewWords);
  layoutCloud('#participantCloud', []);
  layoutCloud('#adminCloud', []);
};

function refreshCreatePreview() {
  const question = $('#cloudQuestion')?.value.trim();
  $('.mini-question').textContent = question || 'Так вопрос увидят участники';
  layoutCloud('#createCloud', previewWords);
}
$('#cloudQuestion')?.addEventListener('input', refreshCreatePreview);
refreshCreatePreview();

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

renderAdmin = function() {
  $('#adminSessionTitle').textContent = state.sessionTitle || 'Новая сессия';
  renderQuestions();
  const question = activeQuestion();
  if (!question) {
    $('#questionsList').innerHTML = '<div class="empty-list">Создайте первый вопрос для сессии</div>';
    $('#responsesList').innerHTML = '<div class="empty-list">Ответов пока нет</div>';
    $('#totalResponses').textContent = '0';
    $('#uniqueWords').textContent = '0';
    $('#activeQuestionLabel').textContent = 'Вопрос ещё не активирован';
    layoutCloud('#adminCloud', []);
  } else {
    renderResponses();
    layoutCloud('#adminCloud', question.words, state.theme === 'dark');
  }
  $('#sessionStatus').textContent = state.status === 'active' ? 'Сбор идёт' : 'Остановлено';
  $('#stopCollection').textContent = state.status === 'active' ? 'Остановить сбор' : 'Возобновить сбор';
};
