// Дополнение для коротких фраз: от 1 до 4 слов, максимум 40 символов.
function phraseWordCount(value) {
  return value.trim().split(/\s+/u).filter(Boolean).length;
}

function safePhraseSize(text, count, min, max, width) {
  const frequencySize = 18 + ((count - min) / (max - min || 1)) * 38;
  // Чем длиннее фраза, тем меньше базовый размер, чтобы она целиком вошла в SVG.
  const widthLimit = Math.floor((width * 0.72) / Math.max(1, text.length * 0.56));
  return Math.max(13, Math.min(56, frequencySize, widthLimit));
}

// Переопределяем только визуальный расчёт облака; остальной d3-cloud остаётся прежним.
layoutCloud = function(id, words = activeQuestion()?.words || [], dark = false) {
  const el = $(id);
  if (!el || !window.d3 || !d3.layout.cloud) return;
  const width = el.clientWidth || 500;
  const height = el.clientHeight || 400;
  el.innerHTML = '';
  if (!words.length) {
    el.innerHTML = '<div class="empty-cloud">Здесь пока нет ответов</div>';
    return;
  }
  const max = Math.max(...words.map(item => item[1]));
  const min = Math.min(...words.map(item => item[1]));
  const colors = dark ? ['#c6b5ff','#ff9eea','#a9c8ff','#ff9d93','#fff'] : ['#7a4be7','#c252f7','#0230a4','#f9423a','#7454d8'];
  const data = words.map(([text, count], index) => ({
    text,
    count,
    size: safePhraseSize(text, count, min, max, width),
    color: colors[index % colors.length],
    isLong: text.length > 18
  }));
  d3.layout.cloud()
    .size([width, height])
    .words(data)
    .padding(7)
    // Длинные фразы оставляем горизонтальными — так их проще читать на телефоне.
    .rotate(word => word.isLong ? 0 : (Math.random() > .78 ? 0 : (Math.random() > .5 ? 90 : -25)))
    .font('Manrope')
    .fontSize(word => word.size)
    .spiral('archimedean')
    .on('end', output => {
      const svg = d3.select(el).append('svg').attr('width', width).attr('height', height).attr('viewBox', `0 0 ${width} ${height}`);
      const group = svg.append('g').attr('transform', `translate(${width / 2},${height / 2})`);
      group.selectAll('text').data(output).enter().append('text')
        .style('font-family', 'Manrope')
        .style('font-weight', '800')
        .style('font-size', word => `${word.size}px`)
        .style('fill', word => word.color)
        .style('opacity', 0)
        .attr('text-anchor', 'middle')
        .attr('transform', word => `translate(${word.x},${word.y}) rotate(${word.rotate})`)
        .text(word => word.text)
        .transition().duration(650).delay((word, index) => index * 35).style('opacity', 1);
    })
    .start();
};

// Capture-фаза срабатывает раньше старого обработчика формы из app.js.
document.addEventListener('submit', event => {
  if (event.target?.id !== 'answerForm') return;
  // В реальном режиме обработку выполняет supabase-live.js.
  if (new URLSearchParams(location.search).has('session')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const input = document.querySelector('#answerInput');
  const value = input.value.trim();
  const count = phraseWordCount(value);
  if (state.status !== 'active') return toast('Сессия остановлена');
  if (!value) return toast('Напиши ответ перед отправкой');
  if (count > 4) return toast('Можно использовать максимум 4 слова');
  if (value.length > 40) return toast('Ответ не должен быть длиннее 40 символов');
  addWord(value);
  input.value = '';
  $('#answerMessage').textContent = 'Твой ответ добавлен! Спасибо';
  setTimeout(() => $('#answerMessage').textContent = '', 3000);
}, true);

document.addEventListener('DOMContentLoaded', () => {
  const input = document.querySelector('#answerInput');
  if (input) input.placeholder = 'Напиши до четырёх слов...';
  const cardText = document.querySelector('.answer-card p');
  if (cardText) cardText.innerHTML = 'До четырёх слов — одна мысль.<br>Пиши коротко и по делу.';
  const hint = document.querySelector('#participantHint');
  if (hint && state.status === 'active') hint.textContent = 'До четырёх слов — одна мысль';
});

window.addEventListener('load', () => {
  const input = document.querySelector('#answerInput');
  if (input) input.placeholder = 'Напиши до четырёх слов...';
  const cardText = document.querySelector('.answer-card p');
  if (cardText) cardText.innerHTML = 'До четырёх слов — одна мысль.<br>Пиши коротко и по делу.';
  const hint = document.querySelector('#participantHint');
  if (hint && state.status === 'active') hint.textContent = 'До четырёх слов — одна мысль';
});
