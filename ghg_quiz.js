/* 온실가스관리기사 암기 HTML 학습 모드
   - 기존 HTML의 <article class="problem">, <div class="q">, <div class="answer"> 구조를 그대로 사용
   - [기본] 정답을 가리고, [정답 보기/숨기기] 버튼으로 확인
   - [다시보기 체크] 문항별로 체크해두면 저장되고, "다시볼 문제만 보기"로 모아볼 수 있음
   - [랜덤 복습 모드] 다시보기 체크한 문제를 랜덤 순서로 하나씩 보여주고,
     사용자가 스스로 채점(⭕/❌)하면 다음 문제로 넘어감. 결과는 누적 저장되어
     "오답노트"에서 자주 틀리는 문제를 모아볼 수 있음
*/
(function () {
  'use strict';

  const REVIEW_KEY = 'ghg-quiz-review-v1';      // 다시보기 체크 여부
  const STATS_KEY = 'ghg-quiz-wrongstats-v1';    // 랜덤 복습 결과 누적(정답/오답 횟수)
  const ANSWER_KEY = 'ghg-quiz-answers-v1';      // 문항별로 적어둔 내 답안(자유 서술, 채점 없음)

  let reviewOnlyMode = false;
  let session = null; // 랜덤 복습 세션 상태

  /* ---------------------------- 스타일 ---------------------------- */
  function injectStyle() {
    const css = `
      .quiz-toolbar {
        position: sticky; top: 0; z-index: 9999;
        background: rgba(18, 58, 74, .96); color: #fff;
        padding: 10px 14px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap;
        box-shadow: 0 2px 8px rgba(0,0,0,.16);
      }
      .quiz-toolbar strong { margin-right: 8px; }
      .quiz-toolbar button, .quiz-btn {
        border: 0; border-radius: 8px; padding: 7px 11px; cursor: pointer;
        font-weight: 700; background: #eef4f5; color: #123a4a;
      }
      .quiz-toolbar button:hover, .quiz-btn:hover { filter: brightness(.96); }
      .quiz-toolbar button.active { background: #c0392b; color: #fff; }
      .quiz-toolbar .quiz-stat { margin-left: auto; font-size: 12px; opacity: .95; }

      .problem.quiz-mode .answer { display: none; }
      .problem.quiz-mode.revealed .answer { display: block; margin-top: 9px; }

      .problem.marked-review { border-left-color: #c0392b !important; background: #fff8f6 !important; }
      .problem.review-hidden { display: none !important; }
      .problem.flash-highlight { animation: ghgFlash 1.6s ease; }
      @keyframes ghgFlash {
        0% { box-shadow: 0 0 0 4px rgba(192,57,43,.55); }
        100% { box-shadow: 0 0 0 0 rgba(192,57,43,0); }
      }

      .review-toggle-wrap { flex: 0 0 auto; display:flex; align-items:center; gap:5px; }
      .review-toggle-btn {
        border: 1px solid #d7ded8; border-radius: 999px; padding: 3px 10px;
        cursor: pointer; font-size: 8.8pt; font-weight: 700; background: #fff; color: #6b7280;
        white-space: nowrap;
      }
      .review-toggle-btn.on { background: #c0392b; color: #fff; border-color: #c0392b; }

      .quiz-actions { display: flex; gap: 7px; align-items: center; flex-wrap: wrap; margin-top: 8px; }
      .quiz-btn.secondary { background: #e8ede8; color: #17473b; }
      .quiz-btn.warn { background: #fff3cd; color: #6b4e00; }

      .quiz-box {
        margin-top: 10px; padding: 10px; border: 1px dashed #b8c5bd;
        border-radius: 8px; background: #fbfcf8; page-break-inside: avoid;
      }
      .quiz-answer-input {
        width: 100%; min-height: 78px; resize: vertical;
        border: 1px solid #cfd8d3; border-radius: 7px; padding: 9px;
        font-family: inherit; font-size: 10.2pt; line-height: 1.5; background: #fff;
      }

      .wrong-tag {
        display:inline-block; margin-left:6px; font-size:8.2pt; font-weight:700;
        color:#9f1d14; background:#fff1f0; border:1px solid #e7a5a0; border-radius:999px; padding:1px 7px;
      }

      /* ---------- 오버레이 공통 ---------- */
      .ghg-overlay {
        position: fixed; inset: 0; background: rgba(20,25,30,.55);
        display: none; align-items: center; justify-content: center; z-index: 100000; padding: 16px;
      }
      .ghg-overlay.show { display: flex; }
      .ghg-modal {
        background: #fffdf8; border-radius: 14px; max-width: 640px; width: 100%;
        max-height: 88vh; overflow-y: auto; box-shadow: 0 12px 40px rgba(0,0,0,.35);
        padding: 18px 20px 20px;
      }
      .ghg-modal-head {
        display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;
      }
      .ghg-modal-head h3 { margin:0; font-size:14pt; color:#123a4a; }
      .ghg-close-btn {
        border:0; background:#eef1ee; color:#374151; border-radius:8px; padding:5px 10px; cursor:pointer; font-weight:700;
      }
      .ghg-progress { font-size: 9.5pt; color:#65727f; margin-bottom:10px; }
      .ghg-progress-bar { height:6px; background:#e6e9e3; border-radius:99px; overflow:hidden; margin-bottom:12px; }
      .ghg-progress-bar-fill { height:100%; background:#17473b; transition: width .25s ease; }

      .ghg-flash-badge { display:inline-block; background:#123a4a; color:#fff; font-size:8.6pt; font-weight:700; border-radius:99px; padding:2px 9px; margin-bottom:8px;}
      .ghg-flash-q { font-weight:700; font-size:11.5pt; line-height:1.55; color:#111827; margin-bottom:12px; white-space:pre-line; }
      .ghg-flash-input {
        width:100%; min-height:70px; resize:vertical; margin-bottom:12px;
        border:1px solid #cfd8d3; border-radius:8px; padding:9px;
        font-family:inherit; font-size:10.2pt; line-height:1.5; background:#fff;
      }
      .ghg-flash-ans {
        display:none; background:#f5f7f1; border:1px solid #e1e5dc; border-radius:8px;
        padding:10px 12px; margin-bottom:14px; line-height:1.55; white-space:pre-line; font-size:10.3pt;
      }
      .ghg-flash-ans.show { display:block; }
      .ghg-flash-actions { display:flex; gap:8px; flex-wrap:wrap; }
      .ghg-flash-actions button {
        flex:1 1 auto; border:0; border-radius:9px; padding:11px 12px; font-weight:800; cursor:pointer; font-size:10.5pt;
      }
      .btn-reveal { background:#17473b; color:#fff; }
      .btn-correct { background:#1c8a4b; color:#fff; }
      .btn-wrong { background:#c0392b; color:#fff; }
      .btn-skip { background:#eef1ee; color:#374151; }

      .ghg-summary-line { font-size:11pt; margin-bottom:10px; }
      .ghg-summary-list { list-style:none; margin:0 0 12px; padding:0; }
      .ghg-summary-list li {
        padding:8px 9px; border:1px solid #e6e6e0; border-radius:8px; margin-bottom:6px; font-size:9.6pt;
        background:#fff; display:flex; justify-content:space-between; gap:8px; align-items:center;
      }
      .ghg-summary-list li span.qtext { flex:1 1 auto; }
      .ghg-goto-btn { border:0; background:#eef4f5; color:#123a4a; border-radius:7px; padding:4px 9px; font-weight:700; cursor:pointer; font-size:8.8pt; white-space:nowrap; }

      .oddnote-item {
        border:1px solid #e6e6e0; border-radius:9px; padding:9px 10px; margin-bottom:8px; background:#fff;
      }
      .oddnote-top { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px; }
      .oddnote-q { font-size:9.8pt; font-weight:700; color:#111827; margin-bottom:4px; }
      .oddnote-stats { font-size:8.6pt; color:#6b7280; }
      .oddnote-empty { color:#6b7280; font-size:10pt; padding:14px 0; text-align:center; }

      @media print {
        .quiz-toolbar, .ghg-overlay { display: none !important; }
        .problem.quiz-mode .answer { display: block !important; }
        .problem.review-hidden { display: block !important; }
      }
    `;
    const style = document.createElement('style');
    style.id = 'ghg-quiz-style';
    style.textContent = css;
    document.head.appendChild(style);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>'"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[ch]));
  }

  /* ---------------------------- 저장소 ---------------------------- */
  function loadReview() {
    try { return JSON.parse(localStorage.getItem(REVIEW_KEY) || '{}'); }
    catch (_) { return {}; }
  }
  function setReview(problemId, marked) {
    const data = loadReview();
    if (marked) data[problemId] = true;
    else delete data[problemId];
    localStorage.setItem(REVIEW_KEY, JSON.stringify(data));
    updateToolbarStat();
  }
  function clearAllReview() {
    localStorage.removeItem(REVIEW_KEY);
    document.querySelectorAll('.problem.marked-review').forEach(p => {
      p.classList.remove('marked-review');
      const btn = p.querySelector('.review-toggle-btn');
      if (btn) { btn.classList.remove('on'); btn.textContent = '🔖 다시보기 체크'; }
    });
    applyReviewFilter();
    updateToolbarStat();
  }

  function loadStats() {
    try { return JSON.parse(localStorage.getItem(STATS_KEY) || '{}'); }
    catch (_) { return {}; }
  }
  function saveStats(data) {
    localStorage.setItem(STATS_KEY, JSON.stringify(data));
  }
  function recordResult(problemId, isCorrect) {
    const stats = loadStats();
    const s = stats[problemId] || { correct: 0, wrong: 0 };
    if (isCorrect) s.correct += 1; else s.wrong += 1;
    s.lastResult = isCorrect ? 'O' : 'X';
    s.updatedAt = Date.now();
    stats[problemId] = s;
    saveStats(stats);
  }
  function clearAllStats() {
    localStorage.removeItem(STATS_KEY);
  }

  function loadAnswers() {
    try { return JSON.parse(localStorage.getItem(ANSWER_KEY) || '{}'); }
    catch (_) { return {}; }
  }
  function saveAnswerText(problemId, text) {
    const data = loadAnswers();
    if (text) data[problemId] = text;
    else delete data[problemId];
    localStorage.setItem(ANSWER_KEY, JSON.stringify(data));
  }
  function clearAllAnswers() {
    localStorage.removeItem(ANSWER_KEY);
    document.querySelectorAll('.quiz-answer-input').forEach(t => t.value = '');
  }

  /* ---------------------------- 다시보기 필터 ---------------------------- */
  function applyReviewFilter() {
    document.querySelectorAll('article.problem').forEach(p => {
      if (reviewOnlyMode && !p.classList.contains('marked-review')) p.classList.add('review-hidden');
      else p.classList.remove('review-hidden');
    });
  }

  function initReviewToggle(problem, problemId, marked) {
    const headEl = problem.querySelector('.head') || problem;
    const wrap = document.createElement('div');
    wrap.className = 'review-toggle-wrap';
    wrap.innerHTML = `<button type="button" class="review-toggle-btn${marked ? ' on' : ''}">${marked ? '🔖 다시보기 ON' : '🔖 다시보기 체크'}</button>`;
    headEl.appendChild(wrap);
    if (marked) problem.classList.add('marked-review');

    const btn = wrap.querySelector('.review-toggle-btn');
    btn.addEventListener('click', () => {
      const nowMarked = !problem.classList.contains('marked-review');
      problem.classList.toggle('marked-review', nowMarked);
      btn.classList.toggle('on', nowMarked);
      btn.textContent = nowMarked ? '🔖 다시보기 ON' : '🔖 다시보기 체크';
      setReview(problemId, nowMarked);
      if (reviewOnlyMode && !nowMarked) applyReviewFilter();
    });
  }

  /* ---------------------------- 문항별 답안작성 + 정답 보기/숨기기 ---------------------------- */
  function initProblem(problem, index, reviewData, answerData) {
    const answerEl = problem.querySelector('.answer');
    if (!answerEl) return;
    problem.classList.add('quiz-mode');
    const problemId = `p-${index}`;
    problem.id = `ghg-${problemId}`;
    problem.dataset.pid = problemId;

    initReviewToggle(problem, problemId, !!(reviewData && reviewData[problemId]));

    const box = document.createElement('div');
    box.className = 'quiz-box';
    box.innerHTML = `
      <label class="label" for="quiz-input-${index}">내 답안 적어보기 (선택)</label>
      <textarea id="quiz-input-${index}" class="quiz-answer-input" placeholder="정답을 보기 전에 먼저 답을 적어보세요"></textarea>
      <div class="quiz-actions">
        <button type="button" class="quiz-btn secondary" data-action="reveal">정답 보기/숨기기</button>
        <button type="button" class="quiz-btn warn" data-action="clear-answer">답안 지우기</button>
      </div>
    `;
    answerEl.insertAdjacentElement('beforebegin', box);

    const textarea = box.querySelector('.quiz-answer-input');
    if (answerData && answerData[problemId]) textarea.value = answerData[problemId];
    textarea.addEventListener('input', () => saveAnswerText(problemId, textarea.value));

    box.addEventListener('click', e => {
      const action = e.target && e.target.dataset && e.target.dataset.action;
      if (action === 'reveal') {
        problem.classList.toggle('revealed');
        updateToolbarStat();
      }
      if (action === 'clear-answer') {
        textarea.value = '';
        saveAnswerText(problemId, '');
      }
    });
  }

  /* ---------------------------- 상단 툴바 ---------------------------- */
  function updateToolbarStat() {
    const total = document.querySelectorAll('article.problem').length;
    const revealed = document.querySelectorAll('.problem.revealed').length;
    const marked = document.querySelectorAll('.problem.marked-review').length;
    const stats = loadStats();
    const wrongCount = Object.values(stats).filter(s => s.lastResult === 'X').length;
    const stat = document.querySelector('.quiz-stat');
    if (stat) stat.textContent = `문항 ${total}개 · 정답공개 ${revealed}개 · 다시보기 체크 ${marked}개 · 오답노트 ${wrongCount}개`;
  }

  function addToolbar() {
    const toolbar = document.createElement('div');
    toolbar.className = 'quiz-toolbar';
    toolbar.innerHTML = `
      <strong>암기 학습 모드</strong>
      <button type="button" data-action="hide-all">전체 정답 가리기</button>
      <button type="button" data-action="show-all">전체 정답 보기</button>
      <button type="button" data-action="review-only">다시볼 문제만 보기</button>
      <button type="button" data-action="random-review">🎲 랜덤 복습 시작</button>
      <button type="button" data-action="odd-note">📒 오답노트</button>
      <button type="button" data-action="reset-review">다시보기 체크 초기화</button>
      <button type="button" data-action="reset-answers">적어둔 답안 전체 지우기</button>
      <span class="quiz-stat"></span>
    `;
    toolbar.addEventListener('click', e => {
      const action = e.target && e.target.dataset && e.target.dataset.action;
      if (!action) return;
      if (action === 'hide-all') document.querySelectorAll('.problem').forEach(p => p.classList.remove('revealed'));
      if (action === 'show-all') document.querySelectorAll('.problem').forEach(p => p.classList.add('revealed'));
      if (action === 'reset-review' && confirm('체크해둔 "다시보기" 표시를 모두 지울까요?')) clearAllReview();
      if (action === 'reset-answers' && confirm('적어둔 답안을 모두 지울까요?')) clearAllAnswers();
      if (action === 'review-only') {
        reviewOnlyMode = !reviewOnlyMode;
        e.target.classList.toggle('active', reviewOnlyMode);
        e.target.textContent = reviewOnlyMode ? '전체 문제 보기' : '다시볼 문제만 보기';
        applyReviewFilter();
      }
      if (action === 'random-review') startRandomReview();
      if (action === 'odd-note') openOddNote();
      updateToolbarStat();
    });
    document.body.insertBefore(toolbar, document.body.firstChild);
  }

  /* ---------------------------- 랜덤 복습(플래시카드) 모드 ---------------------------- */
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function buildOverlay() {
    let overlay = document.getElementById('ghg-overlay');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'ghg-overlay';
    overlay.className = 'ghg-overlay';
    overlay.innerHTML = `<div class="ghg-modal" id="ghg-modal-body"></div>`;
    overlay.addEventListener('click', e => {
      if (e.target === overlay) closeOverlay();
    });
    document.body.appendChild(overlay);
    return overlay;
  }

  function openOverlay() {
    buildOverlay().classList.add('show');
  }
  function closeOverlay() {
    const overlay = document.getElementById('ghg-overlay');
    if (overlay) overlay.classList.remove('show');
    session = null;
  }

  function getProblemData(problem) {
    const badgeEl = problem.querySelector('.badge');
    const qEl = problem.querySelector('.q');
    const ansEl = problem.querySelector('.answer');
    return {
      id: problem.dataset.pid,
      badge: badgeEl ? badgeEl.textContent.trim() : '',
      qText: qEl ? qEl.textContent.replace(/^질문\s*/, '').trim() : '',
      ansHtml: ansEl ? ansEl.innerHTML.replace(/^\s*<span class="label">정답<\/span>\s*(<br\/?>)?/, '') : '',
    };
  }

  const MAX_SESSION_SIZE = 10;

  function buildSession() {
    const marked = Array.from(document.querySelectorAll('article.problem.marked-review'));
    const shuffled = shuffle(marked.map(getProblemData));
    const limited = shuffled.slice(0, MAX_SESSION_SIZE);
    return {
      queue: limited,
      totalMarked: marked.length,
      pos: 0,
      correct: 0,
      wrong: 0,
      wrongList: [],
    };
  }

  function startRandomReview() {
    const markedCount = document.querySelectorAll('article.problem.marked-review').length;
    if (markedCount === 0) {
      alert('먼저 복습하고 싶은 문제에 "🔖 다시보기 체크"를 해주세요.\n체크된 문제가 없으면 랜덤 복습을 시작할 수 없어요.');
      return;
    }
    session = buildSession();
    openOverlay();
    renderFlashcard();
  }

  function renderFlashcard() {
    const body = document.getElementById('ghg-modal-body');
    if (!session || session.pos >= session.queue.length) {
      renderSessionSummary();
      return;
    }
    const item = session.queue[session.pos];
    const total = session.queue.length;
    const pct = Math.round((session.pos / total) * 100);
    const capNote = session.totalMarked > MAX_SESSION_SIZE
      ? `<div class="ghg-progress">다시보기 체크 ${session.totalMarked}개 중 최대 ${MAX_SESSION_SIZE}문제를 랜덤으로 뽑았어요.</div>`
      : '';
    body.innerHTML = `
      <div class="ghg-modal-head">
        <h3>🎲 랜덤 복습 모드</h3>
        <button type="button" class="ghg-close-btn" id="ghg-close-flash">닫기 ✕</button>
      </div>
      ${capNote}
      <div class="ghg-progress">${session.pos + 1} / ${total}문제 · 정답 ${session.correct} · 오답 ${session.wrong}</div>
      <div class="ghg-progress-bar"><div class="ghg-progress-bar-fill" style="width:${pct}%"></div></div>
      <div class="ghg-flash-badge">${escapeHtml(item.badge)}</div>
      <div class="ghg-flash-q">${escapeHtml(item.qText)}</div>
      <label class="label" for="ghg-flash-input">내 답안 적어보기 (선택)</label>
      <textarea id="ghg-flash-input" class="ghg-flash-input" placeholder="정답을 확인하기 전에 먼저 답을 적어보세요"></textarea>
      <div class="ghg-flash-ans" id="ghg-flash-ans">${item.ansHtml}</div>
      <div class="ghg-flash-actions" id="ghg-flash-actions">
        <button type="button" class="btn-reveal" id="ghg-btn-reveal">정답 보기</button>
        <button type="button" class="btn-skip" id="ghg-btn-skip">건너뛰기</button>
      </div>
    `;
    document.getElementById('ghg-close-flash').addEventListener('click', closeOverlay);
    document.getElementById('ghg-btn-skip').addEventListener('click', () => {
      session.pos += 1;
      renderFlashcard();
    });
    document.getElementById('ghg-btn-reveal').addEventListener('click', () => {
      document.getElementById('ghg-flash-ans').classList.add('show');
      document.getElementById('ghg-flash-actions').innerHTML = `
        <button type="button" class="btn-correct" id="ghg-btn-correct">⭕ 맞았어요</button>
        <button type="button" class="btn-wrong" id="ghg-btn-wrong">❌ 틀렸어요</button>
      `;
      document.getElementById('ghg-btn-correct').addEventListener('click', () => judge(true));
      document.getElementById('ghg-btn-wrong').addEventListener('click', () => judge(false));
    });
  }

  function judge(isCorrect) {
    const item = session.queue[session.pos];
    recordResult(item.id, isCorrect);
    if (isCorrect) session.correct += 1;
    else { session.wrong += 1; session.wrongList.push(item); }
    session.pos += 1;
    renderFlashcard();
  }

  function renderSessionSummary() {
    const body = document.getElementById('ghg-modal-body');
    const total = session.correct + session.wrong;
    const wrongItems = session.wrongList.map(item => `
      <li>
        <span class="qtext">${escapeHtml(item.badge)} · ${escapeHtml(item.qText.slice(0, 46))}${item.qText.length > 46 ? '…' : ''}</span>
        <button type="button" class="ghg-goto-btn" data-goto="${item.id}">문제로 이동</button>
      </li>
    `).join('');
    body.innerHTML = `
      <div class="ghg-modal-head">
        <h3>🎲 복습 결과</h3>
        <button type="button" class="ghg-close-btn" id="ghg-close-flash">닫기 ✕</button>
      </div>
      <div class="ghg-summary-line">이번 세션 · 총 <b>${total}</b>문제 중 정답 <b style="color:#1c8a4b;">${session.correct}</b>개 · 오답 <b style="color:#c0392b;">${session.wrong}</b>개</div>
      ${wrongItems ? `<div class="small" style="margin-bottom:6px;font-weight:700;">이번에 틀린 문제</div><ul class="ghg-summary-list">${wrongItems}</ul>` : '<div class="small" style="margin-bottom:10px;">이번 세션에 틀린 문제가 없어요. 정말 잘하셨어요! 🎉</div>'}
      <div class="quiz-actions">
        <button type="button" class="quiz-btn primary" id="ghg-restart" style="background:#17473b;color:#fff;">다시보기 문제 새로 랜덤 복습</button>
        <button type="button" class="quiz-btn secondary" id="ghg-to-oddnote">📒 오답노트 전체 보기</button>
      </div>
    `;
    document.getElementById('ghg-close-flash').addEventListener('click', closeOverlay);
    document.getElementById('ghg-restart').addEventListener('click', () => {
      session = buildSession();
      renderFlashcard();
    });
    document.getElementById('ghg-to-oddnote').addEventListener('click', openOddNote);
    body.querySelectorAll('[data-goto]').forEach(btn => {
      btn.addEventListener('click', () => gotoProblem(btn.dataset.goto));
    });
    updateToolbarStat();
  }

  function gotoProblem(problemId) {
    closeOverlay();
    const el = document.getElementById(`ghg-${problemId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('flash-highlight');
    // 리플로우 트릭으로 애니메이션 재실행
    void el.offsetWidth;
    el.classList.add('flash-highlight');
  }

  /* ---------------------------- 오답노트 ---------------------------- */
  function openOddNote() {
    openOverlay();
    renderOddNote();
  }

  function renderOddNote() {
    const body = document.getElementById('ghg-modal-body');
    const stats = loadStats();
    const rows = Object.keys(stats).map(id => {
      const s = stats[id];
      const el = document.getElementById(`ghg-${id}`);
      const data = el ? getProblemData(el) : { id, badge: '', qText: '(원문에서 찾을 수 없는 문항)' };
      const total = s.correct + s.wrong;
      const wrongRate = total ? Math.round((s.wrong / total) * 100) : 0;
      return { id, s, data, total, wrongRate };
    }).filter(r => r.s.wrong > 0)
      .sort((a, b) => (b.s.wrong - a.s.wrong) || (b.wrongRate - a.wrongRate));

    const listHtml = rows.map(r => `
      <div class="oddnote-item">
        <div class="oddnote-top">
          <span class="ghg-flash-badge" style="margin-bottom:0;">${escapeHtml(r.data.badge)}</span>
          <button type="button" class="ghg-goto-btn" data-goto="${r.id}">문제로 이동</button>
        </div>
        <div class="oddnote-q">${escapeHtml(r.data.qText.slice(0, 80))}${r.data.qText.length > 80 ? '…' : ''}</div>
        <div class="oddnote-stats">오답 ${r.s.wrong}회 · 정답 ${r.s.correct}회 · 오답률 ${r.wrongRate}% · 최근 결과 ${r.s.lastResult === 'X' ? '❌ 오답' : '⭕ 정답'}</div>
      </div>
    `).join('');

    body.innerHTML = `
      <div class="ghg-modal-head">
        <h3>📒 오답노트 (자주 틀리는 문제)</h3>
        <button type="button" class="ghg-close-btn" id="ghg-close-flash">닫기 ✕</button>
      </div>
      <div class="ghg-progress">랜덤 복습 모드에서 "❌ 틀렸어요"를 누른 기록이 오답 횟수 기준으로 정렬됩니다.</div>
      ${rows.length ? `<div>${listHtml}</div>` : '<div class="oddnote-empty">아직 오답 기록이 없어요.<br>🎲 랜덤 복습 모드를 먼저 진행해보세요.</div>'}
      <div class="quiz-actions" style="margin-top:10px;">
        ${rows.length ? '<button type="button" class="quiz-btn warn" id="ghg-clear-stats" style="background:#fff3cd;color:#6b4e00;">오답노트 기록 초기화</button>' : ''}
      </div>
    `;
    document.getElementById('ghg-close-flash').addEventListener('click', closeOverlay);
    body.querySelectorAll('[data-goto]').forEach(btn => {
      btn.addEventListener('click', () => gotoProblem(btn.dataset.goto));
    });
    const clearBtn = document.getElementById('ghg-clear-stats');
    if (clearBtn) clearBtn.addEventListener('click', () => {
      if (confirm('오답노트에 쌓인 정답/오답 기록을 모두 지울까요?')) {
        clearAllStats();
        renderOddNote();
        updateToolbarStat();
      }
    });
  }

  /* ---------------------------- 초기화 ---------------------------- */
  function init() {
    injectStyle();
    addToolbar();
    const reviewData = loadReview();
    const answerData = loadAnswers();
    document.querySelectorAll('article.problem').forEach((problem, index) => {
      initProblem(problem, index, reviewData, answerData);
    });
    updateToolbarStat();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
