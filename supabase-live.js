// Реальный режим Supabase. Без session в URL стартовая страница остаётся чистой.
(function setupSupabaseLive() {
  if (!window.cloudApi || !window.supabaseClient) return;

  const params = new URLSearchParams(location.search);
  const sessionId = params.get('session');
  const adminToken = location.hash.startsWith('#admin=') ? decodeURIComponent(location.hash.slice(7)) : '';
  const participantId = getParticipantId();

  // Этот обработчик должен работать на стартовой странице, где session ещё нет.
  document.addEventListener('submit', async event => {
    if (event.target?.id !== 'createForm') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const title = $('#cloudTitle').value.trim() || 'Новая сессия';
    const firstQuestion = $('#cloudQuestion').value.trim();
    const token = `${crypto.randomUUID()}${crypto.randomUUID()}`;
    try {
      const result = await window.cloudApi.createSession(title, firstQuestion ? [firstQuestion] : [], token);
      const adminUrl = `${location.pathname}?session=${result.session_id}#admin=${encodeURIComponent(token)}`;
      history.replaceState({}, '', adminUrl);
      await hydrateSession(result.session_id);
      window.setApplicationMode?.('admin');
      navigate('admin');
      const participantUrl = `${location.origin}${location.pathname}?session=${result.session_id}`;
      $('#shareUrlText').textContent = participantUrl;
      $('.share-url').dataset.shareUrl = participantUrl;
      toast('Сессия сохранена в Supabase');
      subscribe(result.session_id);
      bindAdminActions(result.session_id, token);
    } catch (error) {
      console.error(error);
      toast(`Ошибка Supabase: ${error.message || 'не удалось создать сессию'}`);
    }
  }, true);

  if (!sessionId) return;

  async function hydrateSession(id = sessionId) {
    const liveSession = await window.cloudApi.getPublicSession(id);
    if (!liveSession) throw new Error('Сессия не найдена');
    state.sessionTitle = liveSession.title;
    state.status = liveSession.status;
    state.activeQuestionId = liveSession.active_question_id;
    state.questions = (liveSession.questions || []).sort((a, b) => a.sort_order - b.sort_order).map(question => ({
      id: question.id, text: question.text, words: [], responses: []
    }));
    await Promise.all(state.questions.map(async question => {
      const rows = await window.cloudApi.getQuestionCloud(question.id);
      question.words = rows.map(row => [row.normalized_word, Number(row.count)]);
      question.responses = rows.flatMap(row => Array.from({ length: Number(row.count) }, () => row.word));
      question.responseRows = [];
      if (adminToken) {
        try {
          question.responseRows = await window.cloudApi.getAdminResponses(question.id, adminToken);
        } catch (error) {
          // Старые сессии могут быть открыты до применения admin-response-rpcs.sql.
          // Не скрываем ответы в панели, даже если список с ID ещё недоступен.
          console.warn('Admin response details unavailable', error);
        }
      }
    }));
    renderParticipant();
    renderAdmin();
    if ($('#presentation')?.classList.contains('presentation-cloud-only')) {
      layoutCloud('#presentationCloud', activeQuestion()?.words || [], true);
    }
    if (adminToken && $('#shareUrlText')) {
      const participantUrl = `${location.origin}${location.pathname}?session=${id}`;
      $('#shareUrlText').textContent = participantUrl;
      $('.share-url').dataset.shareUrl = participantUrl;
    }
  }

  function subscribe(id) {
    window.cloudApi.subscribeToSession(id, async () => {
      await hydrateSession(id);
      $('#answerInput').value = '';
    });
    window.supabaseClient.channel(`responses:${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'responses' }, async payload => {
        const questionId = payload.new?.question_id || payload.old?.question_id;
        if (!questionId) return;
        const question = state.questions.find(item => item.id === questionId);
        if (!question) return;
        const rows = await window.cloudApi.getQuestionCloud(questionId);
        question.words = rows.map(row => [row.normalized_word, Number(row.count)]);
        question.responses = rows.flatMap(row => Array.from({ length: Number(row.count) }, () => row.word));
        renderParticipant();
        renderAdmin();
        if ($('#presentation')?.classList.contains('presentation-cloud-only')) {
          layoutCloud('#presentationCloud', activeQuestion()?.words || [], true);
        }
      }).subscribe();
    startPolling(id);
  }

  // Надёжный fallback для GitHub Pages: Realtime может не доставить событие
  // из-за ограничений RLS/publication, поэтому состояние регулярно сверяется с БД.
  function startPolling(id) {
    if (window.__oblakoPolling) clearInterval(window.__oblakoPolling);
    let busy = false;
    window.__oblakoPolling = setInterval(async () => {
      if (busy || document.hidden) return;
      busy = true;
      const previousQuestion = state.activeQuestionId;
      try {
        await hydrateSession(id);
        if (previousQuestion && previousQuestion !== state.activeQuestionId) {
          $('#answerInput').value = '';
          toast('Организатор переключил вопрос');
        }
      } catch (error) {
        console.warn('Polling Supabase failed', error);
      } finally {
        busy = false;
      }
    }, 2000);
  }

  function bindAdminActions(id, token) {
    document.addEventListener('click', event => {
      if (!event.target.closest('#downloadButton')) return;
      event.preventDefault(); event.stopImmediatePropagation();
      downloadCloudPng();
    }, true);
    document.addEventListener('click', event => {
      if (!event.target.closest('#copyLink')) return;
      event.preventDefault(); event.stopImmediatePropagation();
      const link = document.querySelector('.share-url')?.dataset.shareUrl || `${location.origin}${location.pathname}?session=${id}`;
      navigator.clipboard?.writeText(link).then(() => toast('Ссылка скопирована')).catch(() => toast('Не удалось скопировать ссылку'));
    }, true);
    document.addEventListener('click', event => {
      if (!event.target.closest('#presentationButton')) return;
      event.preventDefault(); event.stopImmediatePropagation();
      const overlay = $('#presentation');
      overlay.classList.add('open', 'presentation-cloud-only');
      const question = activeQuestion();
      layoutCloud('#presentationCloud', question?.words || [], true);
    }, true);
    document.addEventListener('click', event => {
      if (!event.target.closest('#closePresentation')) return;
      $('#presentation').classList.remove('open', 'presentation-cloud-only');
    }, true);
    document.addEventListener('click', async event => {
      const activate = event.target.closest('[data-q]');
      const addButton = event.target.closest('#addQuestion');
      const editButton = event.target.closest('[data-edit]');
      const deleteButton = event.target.closest('[data-delete]');
      const responseDeleteButton = event.target.closest('[data-response-delete]');
      const stopButton = event.target.closest('#stopCollection');
      try {
        if (responseDeleteButton) {
          event.preventDefault(); event.stopImmediatePropagation();
          if (confirm('Удалить этот ответ?')) {
            await window.cloudApi.deleteResponse(responseDeleteButton.dataset.responseDelete, token);
            await hydrateSession(id);
            toast('Ответ удалён');
          }
        } else if (addButton) {
          event.preventDefault(); event.stopImmediatePropagation();
          const text = prompt('Новый вопрос для участников');
          if (text?.trim()) { await window.cloudApi.addQuestion(id, token, text.trim()); await hydrateSession(id); toast('Вопрос сохранён'); }
        } else if (editButton) {
          event.preventDefault(); event.stopImmediatePropagation();
          const q = state.questions.find(item => item.id === editButton.dataset.edit);
          const text = prompt('Текст вопроса', q?.text || '');
          if (text?.trim()) { await window.cloudApi.editQuestion(editButton.dataset.edit, token, text.trim()); await hydrateSession(id); toast('Вопрос обновлён'); }
        } else if (deleteButton) {
          event.preventDefault(); event.stopImmediatePropagation();
          const q = state.questions.find(item => item.id === deleteButton.dataset.delete);
          if (confirm(`Удалить вопрос «${q?.text || ''}»?`)) { await window.cloudApi.deleteQuestion(deleteButton.dataset.delete, token); await hydrateSession(id); toast('Вопрос удалён'); }
        } else if (stopButton) {
          event.preventDefault(); event.stopImmediatePropagation();
          const nextStatus = state.status === 'active' ? 'stopped' : 'active';
          await window.cloudApi.setStatus(id, token, nextStatus); await hydrateSession(id); toast(nextStatus === 'active' ? 'Сбор возобновлён' : 'Сбор остановлен');
        } else if (activate && !activate.disabled) {
          event.preventDefault(); event.stopImmediatePropagation();
          await window.cloudApi.setActiveQuestion(id, token, activate.dataset.q); await hydrateSession(id); toast('Вопрос активирован');
        }
      } catch (error) {
        console.error(error);
        toast(`Ошибка Supabase: ${error.message || 'операция не выполнена'}`);
      }
    }, true);
  }

  function downloadCloudPng() {
    const source = document.querySelector('#adminCloud svg');
    if (!source) return toast('В облаке пока нет ответов для экспорта');
    const width = Number(source.getAttribute('width')) || source.viewBox.baseVal.width || 900;
    const height = Number(source.getAttribute('height')) || source.viewBox.baseVal.height || 600;
    const background = state.theme === 'dark' ? '#1a1b32' : '#ffffff';
    const serialized = new XMLSerializer().serializeToString(source);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${background}"/>${serialized.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const context = canvas.getContext('2d');
      context.scale(scale, scale);
      context.drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(url);
      canvas.toBlob(result => {
        if (!result) return toast('Не удалось подготовить PNG');
        const link = document.createElement('a');
        const title = (state.sessionTitle || 'oblako-idey').toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '-').replace(/^-|-$/g, '');
        link.href = URL.createObjectURL(result);
        link.download = `${title || 'oblako-idey'}-cloud.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }, 'image/png');
    };
    image.onerror = () => { URL.revokeObjectURL(url); toast('Не удалось подготовить PNG'); };
    image.src = url;
  }

  document.addEventListener('submit', async event => {
    if (event.target?.id !== 'answerForm') return;
    event.preventDefault(); event.stopImmediatePropagation();
    const input = $('#answerInput');
    const word = input.value.trim();
    if (!word) return toast('Напиши ответ перед отправкой');
    if (word.split(/\s+/u).length > 4) return toast('Можно использовать максимум 4 слова');
    if (word.length > 40) return toast('Ответ не должен быть длиннее 40 символов');
    try {
      await window.cloudApi.submitResponse(state.activeQuestionId, word, participantId);
      input.value = '';
      // Не полагаемся только на Realtime: сразу перечитываем облако из базы.
      await hydrateSession();
      $('#answerMessage').textContent = 'Твой ответ добавлен! Спасибо';
      setTimeout(() => $('#answerMessage').textContent = '', 3000);
    } catch (error) {
      console.error(error);
      toast(`Ошибка отправки: ${error.message || 'проверьте статус сессии'}`);
    }
  }, true);

  hydrateSession().then(() => { subscribe(sessionId); if (adminToken) bindAdminActions(sessionId, adminToken); }).catch(error => {
    console.error(error);
    toast(`Не удалось загрузить сессию: ${error.message || 'ошибка Supabase'}`);
  });
})();

function getParticipantId() {
  const key = 'oblako-idey-participant-id';
  let value = localStorage.getItem(key);
  if (!value) { value = `${crypto.randomUUID()}${crypto.randomUUID()}`; localStorage.setItem(key, value); }
  return value;
}
