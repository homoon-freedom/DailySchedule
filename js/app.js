(() => {
  const STORAGE_KEY = 'dayflow_planner_v2';
  const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];

  // 앱 상태
  const state = {
    today: new Date(),
    selectedDate: new Date(),
    weekAnchorDate: new Date(),
    categoryFilter: 'all',     // 'all' | 'work' | 'personal'
    mobileMode: 'detail',      // 'schedule' | 'detail'
    schedules: [],
    todos: [],
    top3: [null, null, null],
    weeklyGoals: [],
    monthlyGoals: [],
    reflection: '',
    privateMemo: ''
  };

  // 날짜 유틸리티
  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatMonthDay(date) {
    return `${date.getMonth() + 1}월 ${date.getDate()}일`;
  }

  function formatTodayFull(date) {
    return `${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS_KO[date.getDay()]})`;
  }

  function getWeekStartMonday(baseDate) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    const day = d.getDay(); // 0(일) ~ 6(토)
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d;
  }

  function addDays(baseDate, days) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    d.setDate(d.getDate() + days);
    return d;
  }

  // 데이터 로드 & 저장
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state.schedules = parsed.schedules || [];
        state.todos = parsed.todos || [];
        state.top3 = parsed.top3 || [null, null, null];
        state.weeklyGoals = parsed.weeklyGoals || ['주간 공정 및 원가 정산 마무리'];
        state.monthlyGoals = parsed.monthlyGoals || ['12월 프로젝트 마일스톤 달성'];
        state.reflection = parsed.reflection || '';
        state.privateMemo = parsed.privateMemo || '';
      } else {
        // 초기 샘플 데이터
        const todayStr = toISODate(state.today);
        state.schedules = [
          {
            id: 's1',
            title: '주간 팀 미팅',
            date: todayStr,
            start: '09:30',
            end: '10:30',
            category: 'work'
          }
        ];
        state.weeklyGoals = ['주간 공정 및 원가 정산 마무리'];
        state.monthlyGoals = ['12월 프로젝트 마일스톤 달성'];
      }
    } catch (e) {
      console.error('Failed to load state:', e);
    }
  }

  function saveState() {
    const payload = {
      schedules: state.schedules,
      todos: state.todos,
      top3: state.top3,
      weeklyGoals: state.weeklyGoals,
      monthlyGoals: state.monthlyGoals,
      reflection: state.reflection,
      privateMemo: state.privateMemo
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }

  // 1) 주간달력 상단: "이번 주 ·" 문구 없이 날짜 범위만 렌더링
  function renderHeaderRange() {
    const monday = getWeekStartMonday(state.weekAnchorDate);
    const sunday = addDays(monday, 6);
    const labelEl = document.getElementById('headerRangeLabel');
    if (labelEl) {
      labelEl.textContent = `${formatMonthDay(monday)} ~ ${formatMonthDay(sunday)}`;
    }
  }

  // 2) 일정 상단: "이번 주 · 월요일~일요일" 대신 오늘 날짜만 표시
  function renderScheduleTopToday() {
    const todayEl = document.getElementById('scheduleTopTodayLabel');
    if (todayEl) {
      todayEl.textContent = formatTodayFull(state.today);
    }
  }

  // 주간 달력 (현재 주 7일) 렌더링
  function renderWeeklyCalendar() {
    const container = document.getElementById('weeklyCalendarContainer');
    if (!container) return;

    const monday = getWeekStartMonday(state.weekAnchorDate);
    const todayISO = toISODate(state.today);
    const selectedISO = toISODate(state.selectedDate);

    container.innerHTML = '';

    for (let i = 0; i < 7; i++) {
      const dayDate = addDays(monday, i);
      const dayISO = toISODate(dayDate);

      const col = document.createElement('div');
      col.className = 'week-day-col';
      if (dayISO === todayISO) col.classList.add('is-today');
      if (dayISO === selectedISO) col.classList.add('is-selected');

      const daySchedules = getFilteredItems(state.schedules).filter((s) => s.date === dayISO);

      col.innerHTML = `
        <div class="week-day-head">
          <span class="week-day-name">${WEEKDAYS_KO[dayDate.getDay()]}</span>
          <span class="week-day-num">${dayDate.getDate()}</span>
        </div>
        <div class="week-day-events">
          ${daySchedules
            .map(
              (ev) =>
                `<div class="mini-event-chip ${ev.category}" title="${ev.title}">${ev.title}</div>`
            )
            .join('')}
        </div>
      `;

      col.addEventListener('click', () => {
        state.selectedDate = dayDate;
        renderWeeklyCalendar();
        renderScheduleList();
      });

      container.appendChild(col);
    }
  }

  function getFilteredItems(list) {
    if (state.categoryFilter === 'all') return list;
    return list.filter((item) => item.category === state.categoryFilter);
  }

  // 선택된 날짜의 일정 목록 렌더링
  function renderScheduleList() {
    const container = document.getElementById('scheduleListContainer');
    if (!container) return;

    const selectedISO = toISODate(state.selectedDate);
    const items = getFilteredItems(state.schedules).filter((s) => s.date === selectedISO);

    if (items.length === 0) {
      container.innerHTML = `<div class="empty-placeholder">${formatMonthDay(state.selectedDate)} 등록된 일정이 없습니다.</div>`;
      return;
    }

    container.innerHTML = items
      .map(
        (item) => `
        <div class="schedule-item">
          <div class="schedule-item-left">
            <span class="dot ${item.category === 'work' ? 'dot-work' : 'dot-personal'}"></span>
            <span class="schedule-time">${item.start || ''} ~ ${item.end || ''}</span>
            <span class="schedule-title">${item.title}</span>
          </div>
          <button type="button" class="btn-delete-xs" data-del-sched="${item.id}" aria-label="삭제">✕</button>
        </div>
      `
      )
      .join('');

    container.querySelectorAll('[data-del-sched]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-sched');
        state.schedules = state.schedules.filter((s) => s.id !== id);
        saveState();
        renderWeeklyCalendar();
        renderScheduleList();
      });
    });
  }

  // 핵심 목표 Top 3 렌더링 (할 일 목록과 완료 상태 동기화)
  function renderTop3() {
    const container = document.getElementById('top3Container');
    if (!container) return;

    container.innerHTML = state.top3
      .map((todoId, idx) => {
        const linkedTodo = todoId ? state.todos.find((t) => t.id === todoId) : null;
        if (!linkedTodo) {
          return `
            <div class="top3-slot">
              <div class="top3-slot-left">
                <span class="top3-badge">${idx + 1}</span>
                <span class="top3-text">할 일 목록에서 + 버튼으로 추가하세요</span>
              </div>
            </div>
          `;
        }
        return `
          <div class="top3-slot filled ${linkedTodo.done ? 'done' : ''}">
            <div class="top3-slot-left">
              <span class="top3-badge">${idx + 1}</span>
              <span class="top3-text">${linkedTodo.text}</span>
            </div>
            <button type="button" class="btn-delete-xs" data-remove-top3="${idx}" aria-label="목표 해제">✕</button>
          </div>
        `;
      })
      .join('');

    container.querySelectorAll('[data-remove-top3]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-remove-top3'));
        state.top3[idx] = null;
        saveState();
        renderTop3();
      });
    });
  }

  // 할 일 목록 렌더링
  function renderTodos() {
    const container = document.getElementById('todoListContainer');
    if (!container) return;

    const filtered = getFilteredItems(state.todos);
    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-placeholder">등록된 할 일이 없습니다.</div>`;
      return;
    }

    container.innerHTML = filtered
      .map((todo) => {
        const timeTag =
          todo.startTime || todo.endTime
            ? `<span class="todo-time-tag">${todo.startTime || ''}~${todo.endTime || ''}</span>`
            : '';
        return `
          <div class="todo-item ${todo.done ? 'done' : ''}">
            <div class="todo-item-left" data-toggle-todo="${todo.id}">
              <input type="checkbox" ${todo.done ? 'checked' : ''} />
              <span class="dot ${todo.category === 'work' ? 'dot-work' : 'dot-personal'}"></span>
              <span class="todo-item-text">${todo.text}</span>
              ${timeTag}
            </div>
            <button type="button" class="btn-pin-top3" data-pin-todo="${todo.id}" title="핵심 목표 Top 3에 추가">+</button>
            <button type="button" class="btn-delete-xs" data-del-todo="${todo.id}" aria-label="삭제">✕</button>
          </div>
        `;
      })
      .join('');

    container.querySelectorAll('[data-toggle-todo]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-toggle-todo');
        const target = state.todos.find((t) => t.id === id);
        if (target) {
          target.done = !target.done;
          saveState();
          renderTodos();
          renderTop3();
        }
      });
    });

    container.querySelectorAll('[data-pin-todo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-pin-todo');
        if (state.top3.includes(id)) return;
        const emptyIdx = state.top3.findIndex((slot) => slot === null);
        if (emptyIdx !== -1) {
          state.top3[emptyIdx] = id;
          saveState();
          renderTop3();
        }
      });
    });

    container.querySelectorAll('[data-del-todo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-todo');
        state.todos = state.todos.filter((t) => t.id !== id);
        state.top3 = state.top3.map((slot) => (slot === id ? null : slot));
        saveState();
        renderTodos();
        renderTop3();
      });
    });
  }

  // 전체일정 모달 렌더링 (주간 · 월간 주목표만 노출)
  function renderAllSchedulesModal() {
    const body = document.getElementById('allSchedulesModalBody');
    if (!body) return;

    body.innerHTML = `
      <div class="form-stack">
        <div>
          <h4 style="margin-bottom:6px; font-size:14px;">📌 주간 주목표</h4>
          <ul style="padding-left:18px; color:var(--text-primary);">
            ${state.weeklyGoals.map((g) => `<li>${g}</li>`).join('') || '<li>등록된 주간 주목표 없음</li>'}
          </ul>
        </div>
        <div>
          <h4 style="margin-bottom:6px; font-size:14px;">🗓️ 월간 주목표</h4>
          <ul style="padding-left:18px; color:var(--text-primary);">
            ${state.monthlyGoals.map((g) => `<li>${g}</li>`).join('') || '<li>등록된 월간 주목표 없음</li>'}
          </ul>
        </div>
      </div>
    `;
  }

  // 이벤트 바인딩
  function bindEvents() {
    // 주간 이전/다음 이동
    document.getElementById('prevRangeBtn')?.addEventListener('click', () => {
      state.weekAnchorDate = addDays(state.weekAnchorDate, -7);
      renderHeaderRange();
      renderWeeklyCalendar();
    });

    document.getElementById('nextRangeBtn')?.addEventListener('click', () => {
      state.weekAnchorDate = addDays(state.weekAnchorDate, 7);
      renderHeaderRange();
      renderWeeklyCalendar();
    });

    // 오늘 버튼
    document.getElementById('todayBtn')?.addEventListener('click', () => {
      state.today = new Date();
      state.selectedDate = new Date();
      state.weekAnchorDate = new Date();
      renderAll();
    });

    // 전체일정 모달
    document.getElementById('allSchedulesBtn')?.addEventListener('click', () => {
      renderAllSchedulesModal();
      document.getElementById('allSchedulesModal')?.classList.remove('hidden');
    });

    // 카테고리 필터 (전체 / 업무 / 개인)
    document.querySelectorAll('.category-filter .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.category-filter .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.categoryFilter = btn.getAttribute('data-filter');
        renderWeeklyCalendar();
        renderScheduleList();
        renderTodos();
      });
    });

    // 모바일 전용: 일정 / 상세 토글
    document.querySelectorAll('.mobile-mode-toggle .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mobile-mode-toggle .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const mode = btn.getAttribute('data-mobile-mode');
        state.mobileMode = mode;
        document.getElementById('mainWorkspace')?.setAttribute('data-mobile-active', mode);
      });
    });

    // 할 일 추가 (시간 설정 시 일정에도 연동 반영)
    document.getElementById('todoForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('todoInput');
      const startTime = document.getElementById('todoStartTime').value;
      const endTime = document.getElementById('todoEndTime').value;
      const category = document.getElementById('todoCategory').value;
      const text = input.value.trim();
      if (!text) return;

      const id = 't_' + Date.now();
      state.todos.push({
        id,
        text,
        startTime,
        endTime,
        category,
        done: false
      });

      // 시작/종료 시간이 지정된 경우 캘린더 일정에도 자동 반영
      if (startTime || endTime) {
        state.schedules.push({
          id: 's_' + Date.now(),
          title: text,
          date: toISODate(state.selectedDate),
          start: startTime || '09:00',
          end: endTime || '10:00',
          category
        });
      }

      input.value = '';
      document.getElementById('todoStartTime').value = '';
      document.getElementById('todoEndTime').value = '';
      saveState();
      renderTodos();
      renderWeeklyCalendar();
      renderScheduleList();
    });

    // 일정 추가 모달
    document.getElementById('openAddScheduleBtn')?.addEventListener('click', () => {
      document.getElementById('schedDate').value = toISODate(state.selectedDate);
      document.getElementById('addScheduleModal')?.classList.remove('hidden');
    });

    document.getElementById('scheduleModalForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = document.getElementById('schedTitle').value.trim();
      const date = document.getElementById('schedDate').value;
      const category = document.getElementById('schedCategory').value;
      const start = document.getElementById('schedStart').value;
      const end = document.getElementById('schedEnd').value;
      if (!title || !date) return;

      state.schedules.push({
        id: 's_' + Date.now(),
        title,
        date,
        start,
        end,
        category
      });

      document.getElementById('schedTitle').value = '';
      document.getElementById('addScheduleModal')?.classList.add('hidden');
      saveState();
      renderWeeklyCalendar();
      renderScheduleList();
    });

    // 회고 & 개인 메모 토글 및 자동 저장
    const reflectionInput = document.getElementById('reflectionInput');
    const privateMemoInput = document.getElementById('privateMemoInput');
    if (reflectionInput) {
      reflectionInput.value = state.reflection;
      reflectionInput.addEventListener('input', () => {
        state.reflection = reflectionInput.value;
        saveState();
      });
    }
    if (privateMemoInput) {
      privateMemoInput.value = state.privateMemo;
      privateMemoInput.addEventListener('input', () => {
        state.privateMemo = privateMemoInput.value;
        saveState();
      });
    }

    document.getElementById('togglePrivateMemoBtn')?.addEventListener('click', (e) => {
      const box = document.getElementById('privateMemoBox');
      if (!box) return;
      const isHidden = box.classList.toggle('hidden');
      e.target.textContent = isHidden ? '개인 메모 펼치기' : '개인 메모 숨기기';
    });

    // 모달 닫기 공통
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modalId = btn.getAttribute('data-close-modal');
        document.getElementById(modalId)?.classList.add('hidden');
      });
    });
  }

  function renderAll() {
    renderHeaderRange();
    renderScheduleTopToday();
    renderWeeklyCalendar();
    renderScheduleList();
    renderTop3();
    renderTodos();
  }

  // 초기화
  loadState();
  bindEvents();
  renderAll();
})();