document.addEventListener('DOMContentLoaded', async () => {
    'use strict';

    const { supabaseClient, CONSTANTS, state } = window.DayFlowConfig;
    const {
        normalizePrioritySlot,
        normalizeDayData,
        getDateKey,
        getMonthKey,
        parseDateKey,
        enumerateDateKeys,
        resolveMonthlyTargetDate,
        formatRecurringRuleLabel,
        getWeekDays,
        getISOWeekKey,
        formatKoreanDate,
        formatShortDate,
        isToday,
        timeToMinutes,
        minutesToTime,
        showToast,
        escapeHtml
    } = window.DayFlowUtils;
    const {
        DayFlowDB,
        readDayDataByKey,
        findGroupDateKeys,
        saveDayData,
        saveWeeklyGoals,
        saveMonthlyGoals,
        postponeRecurringOccurrence,
        carryOverUncompletedTodos,
        applyRecurringRulesToDates,
        initializeDatabaseAndSampleData
    } = window.DayFlowStorage;
    const {
        hideCalendarTooltip,
        hideMoreSchedulesTooltip,
        renderAllGoalViews,
        renderTimeline,
        renderWeeklyCalendar,
        renderMonthlyCalendar,
        renderIntegratedOverview,
        updateCurrentTimeIndicator
    } = window.DayFlowCalendar;
    const {
        findLinkedTodoForSlot,
        renderTodos,
        renderPrioritiesAndMemo
    } = window.DayFlowManagement;

    // 기기별 글씨 크기 배율 저장 키 및 상수
    const FONT_SCALE_META_KEYS = {
        mobile: 'dayflow_font_scale_mobile_v1',
        tablet: 'dayflow_font_scale_tablet_v1'
    };
    const FONT_SCALE_STEP = 0.06;
    const FONT_SCALE_MIN = 0.82;
    const FONT_SCALE_MAX = 1.36;
    const BIOMETRIC_CRED_ID_META_KEY = 'dayflow_personal_memo_passkey_id_v1';
    const PC_MEMO_PASSWORD_META_KEY = 'dayflow_pc_personal_memo_password_v1';
    const ALWAYS_MEMO_META_KEY = 'dayflow_always_memo_v1';

    // 주요 DOM 요소 참조
    const currentDateText = document.getElementById('current-date-text');
    const datePickerInput = document.getElementById('date-picker-input');
    const prevPeriodBtn = document.getElementById('prev-period-btn');
    const nextPeriodBtn = document.getElementById('next-period-btn');
    const zoomOutBtn = document.getElementById('zoom-out-btn');
    const zoomInBtn = document.getElementById('zoom-in-btn');
    const todayBtn = document.getElementById('today-btn');
    const filterBtns = document.querySelectorAll('.filter-btn');
    const mobilePaneControls = document.getElementById('mobile-pane-controls');
    const mobilePaneTabs = mobilePaneControls?.querySelector('.mobile-pane-tabs');
    const mobilePaneBtns = document.querySelectorAll('.mobile-pane-btn');
    const openRecurringSummaryBtn = document.getElementById('open-recurring-summary-btn');
    const calendarPaneWrapper = document.getElementById('calendar-pane-wrapper');
    const managementPaneWrapper = document.getElementById('management-pane-wrapper');
    const viewModeBtns = document.querySelectorAll('.view-mode-btn');
    const dayViewModeLabel = document.querySelector('.view-mode-label--day');
    const viewModeSwitcher = document.getElementById('view-mode-switcher');
    const selectedDatePill = document.getElementById('selected-date-pill');
    const calendarToolbar = document.getElementById('calendar-toolbar');

    // 태블릿 가로모드 및 중간 해상도 홈 버튼 · 주간달력 · 월간달력 버튼/오버레이 DOM
    const tabletLandscapeHomeBtn = document.getElementById('tablet-landscape-home-btn');
    const topCalGroup = document.getElementById('top-cal-group');
    const topCalBtns = document.querySelectorAll('.top-cal-btn');
    const fullscreenCalModal = document.getElementById('fullscreen-calendar-modal');
    const fullscreenCalTitle = document.getElementById('fullscreen-cal-title');
    const fullscreenCalDateBadge = document.getElementById('fullscreen-cal-date-badge');
    const fullscreenCalAddBtn = document.getElementById('fullscreen-cal-add-btn');
    const closeFullscreenCalBtn = document.getElementById('close-fullscreen-cal-btn');
    const fullscreenCalBody = document.getElementById('fullscreen-cal-body');
    const calendarSectionEl = calendarPaneWrapper?.querySelector('section');
    let fullscreenCalMode = null; // null | 'week' | 'month'

    // 설정 및 주기 모달 DOM
    const openSettingsModalBtn = document.getElementById('open-settings-modal-btn');
    const settingsModal = document.getElementById('settings-modal');
    const closeSettingsModalBtn = document.getElementById('close-settings-modal-btn');
    const modalExportJsonBtn = document.getElementById('modal-export-json-btn');
    const modalImportJsonInput = document.getElementById('modal-import-json-input');

    const recurringScheduleForm = document.getElementById('recurring-schedule-form');
    const recurringTitleInput = document.getElementById('recurring-title');
    const recurringFrequencySelect = document.getElementById('recurring-frequency');
    const recurringCategorySelect = document.getElementById('recurring-category');
    const recurringWeeklyOpts = document.getElementById('recurring-weekly-opts');
    const recurringWeekdaySelect = document.getElementById('recurring-weekday');
    const recurringMonthlyOpts = document.getElementById('recurring-monthly-opts');
    const recurringDayOfMonthSelect = document.getElementById('recurring-day-of-month');
    const recurringMonthlyFallbackSelect = document.getElementById('recurring-monthly-fallback');
    const recurringStartSelect = document.getElementById('recurring-start');
    const recurringEndSelect = document.getElementById('recurring-end');
    const recurringNoteInput = document.getElementById('recurring-note');
    const recurringErrorMsg = document.getElementById('recurring-error-msg');

    const recurringSummaryModal = document.getElementById('recurring-summary-modal');
    const closeRecurringSummaryBtn = document.getElementById('close-recurring-summary-btn');
    const recurringSummaryList = document.getElementById('recurring-summary-list');
    const recurringSummaryEmpty = document.getElementById('recurring-summary-empty');

    // 주기적 일정 강제 미루기 모달 DOM
    const postponeRecurringModal = document.getElementById('postpone-recurring-modal');
    const closePostponeModalBtn = document.getElementById('close-postpone-modal-btn');
    const cancelPostponeModalBtn = document.getElementById('cancel-postpone-modal-btn');
    const postponeRecurringForm = document.getElementById('postpone-recurring-form');
    const postponeRuleTitle = document.getElementById('postpone-rule-title');
    const postponeRuleInfo = document.getElementById('postpone-rule-info');
    const postponeSourceDateInput = document.getElementById('postpone-source-date');
    const postponeTargetDateInput = document.getElementById('postpone-target-date');
    const postponeErrorMsg = document.getElementById('postpone-error-msg');
    let pendingPostponeRule = null;

    // 뷰 컨테이너 & 목표/타임라인 DOM
    const dayViewContainer = document.getElementById('day-view-container');
    const weekViewContainer = document.getElementById('week-view-container');
    const monthViewContainer = document.getElementById('month-view-container');
    const weekTopGoalForm = document.getElementById('week-top-goal-form');
    const weekTopGoalInput = document.getElementById('week-top-goal-input');
    const monthTopGoalForm = document.getElementById('month-top-goal-form');
    const monthTopGoalInput = document.getElementById('month-top-goal-input');
    const moreSchedulesTooltip = document.getElementById('more-schedules-tooltip');
    const closeMoreTooltipBtn = document.getElementById('close-more-tooltip-btn');

    // 목표 카드 폴더 탭 전환 DOM
    const goalSheetTabs = document.querySelectorAll('.goal-sheet-tab');
    const goalTabPanes = {
        today: document.getElementById('goal-pane-today'),
        week: document.getElementById('goal-pane-week'),
        month: document.getElementById('goal-pane-month')
    };
    let activeGoalTab = 'today';

    const timeLabelsContainer = document.getElementById('time-labels');
    const timelineCanvas = document.getElementById('timeline-canvas');
    const scheduleBlocksContainer = document.getElementById('schedule-blocks-container');

    const priorityRows = document.querySelectorAll('.priority-slot-row');
    const clearPriorityBtns = document.querySelectorAll('.clear-priority-btn');
    const todoForm = document.getElementById('todo-form');
    const todoInput = document.getElementById('todo-input');
    const todoCategorySelect = document.getElementById('todo-category-select');
    const todoSortBtn = document.getElementById('todo-sort-btn');
    const dailyMemo = document.getElementById('daily-memo');
    const pcPersonalMemoLockBtn = document.getElementById('pc-personal-memo-lock-btn');
    const togglePersonalMemoBtn = document.getElementById('toggle-personal-memo-btn');
    const personalMemoBody = document.getElementById('personal-memo-body');
    const personalMemo = document.getElementById('personal-memo');

    // 상시 메모장 모달 DOM (날짜와 무관하게 항상 유지 · 다중 메모 카드 지원)
    const openAlwaysMemoModalBtn = document.getElementById('open-always-memo-modal-btn');
    const alwaysMemoModal = document.getElementById('always-memo-modal');
    const closeAlwaysMemoModalBtn = document.getElementById('close-always-memo-modal-btn');
    const addAlwaysMemoBtn = document.getElementById('add-always-memo-btn');
    const alwaysMemoList = document.getElementById('always-memo-list');
    const alwaysMemoEmpty = document.getElementById('always-memo-empty');

    let alwaysMemoItems = []; // [{ id, content, expanded, isEditing }]
    let alwaysMemoSaveTimer;

    // PC 개인 메모 비밀번호 모달 DOM
    const pcMemoPwModal = document.getElementById('pc-memo-password-modal');
    const closePcMemoPwBtn = document.getElementById('close-pc-memo-pw-btn');
    const cancelPcMemoPwBtn = document.getElementById('cancel-pc-memo-pw-btn');
    const pcMemoPwForm = document.getElementById('pc-memo-pw-form');
    const pcMemoPwTitle = document.getElementById('pc-memo-pw-title');
    const pcMemoPwDesc = document.getElementById('pc-memo-pw-desc');
    const pcMemoPwInput = document.getElementById('pc-memo-pw-input');
    const pcMemoPwError = document.getElementById('pc-memo-pw-error');
    const resetPcMemoPwBtn = document.getElementById('reset-pc-memo-pw-btn');
    let pcMemoPwMode = 'verify'; // 'setup' | 'verify'

    // 일정 추가/수정 모달 DOM
    const scheduleModal = document.getElementById('schedule-modal');
    const scheduleModalDialog = document.getElementById('schedule-modal-dialog');
    const modalTitle = document.getElementById('modal-title');
    const scheduleForm = document.getElementById('schedule-form');
    const scheduleIdInput = document.getElementById('schedule-id');
    const scheduleGroupIdInput = document.getElementById('schedule-group-id');
    const scheduleOriginalDateInput = document.getElementById('schedule-original-date');
    const scheduleDateLabel = document.getElementById('schedule-date-label');
    const toggleRangeBtn = document.getElementById('toggle-range-btn');
    const singleDateWrapper = document.getElementById('single-date-wrapper');
    const rangeDateWrapper = document.getElementById('range-date-wrapper');
    const scheduleDateInput = document.getElementById('schedule-date-input');
    const scheduleStartDateInput = document.getElementById('schedule-start-date-input');
    const scheduleEndDateInput = document.getElementById('schedule-end-date-input');
    const scheduleTitleInput = document.getElementById('schedule-title');
    const allDayTimeBtn = document.getElementById('all-day-time-btn');
    const scheduleStartSelect = document.getElementById('schedule-start');
    const scheduleEndSelect = document.getElementById('schedule-end');
    const scheduleNoteInput = document.getElementById('schedule-note');
    const modalErrorMsg = document.getElementById('modal-error-msg');
    const deleteScheduleBtn = document.getElementById('delete-schedule-btn');
    const openAddModalBtn = document.getElementById('open-add-modal-btn');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const cancelModalBtn = document.getElementById('cancel-modal-btn');

    // 전체일정 통합 모달 DOM
    const overviewModal = document.getElementById('overview-modal');
    const openOverviewModalBtn = document.getElementById('open-overview-modal-btn');
    const closeOverviewModalBtn = document.getElementById('close-overview-modal-btn');

    const mainGridEl = document.getElementById('main-content-grid');
    const wideCalendarPaneWrapper = document.getElementById('wide-calendar-pane-wrapper');
    const wideCalendarPaneSlot = document.getElementById('wide-calendar-pane-slot');
    const wideCalTabBtns = document.querySelectorAll('.wide-cal-tab');
    const wideCalPrevBtn = document.getElementById('wide-cal-prev-btn');
    const wideCalNextBtn = document.getElementById('wide-cal-next-btn');
    const wideCalPeriodText = document.getElementById('wide-cal-period-text');
    let wideCalendarTab = 'week'; // 'week' | 'month'

    // 개인 메모 모달 DOM
    const openPersonalMemoModalBtn = document.getElementById('open-personal-memo-modal-btn');
    const personalMemoModal = document.getElementById('personal-memo-modal');
    const closePersonalMemoModalBtn = document.getElementById('close-personal-memo-modal-btn');
    const personalMemoLockedHint = document.getElementById('personal-memo-locked-hint');

    // 아이콘 툴팁 및 할 일/주요 목표 말줄임 툴팁만 표시하는 전역 커스텀 툴팁 초기화
    let appCustomTooltipEl = document.getElementById('app-custom-tooltip');
    if (!appCustomTooltipEl) {
        appCustomTooltipEl = document.createElement('div');
        appCustomTooltipEl.id = 'app-custom-tooltip';
        appCustomTooltipEl.className = 'fixed z-50 hidden pointer-events-none max-w-[270px] bg-slate-900/95 text-white rounded-xl px-3 py-2 shadow-xl border border-slate-700/80 backdrop-blur-2xs text-xs font-bold leading-snug break-words';
        document.body.appendChild(appCustomTooltipEl);
    }

    function hasIconElement(el) {
        if (!el) return false;
        if (el.matches('svg, i[data-lucide]')) return true;
        return Boolean(el.querySelector('svg, i[data-lucide]'));
    }

    function migrateIconTooltipsOnly() {
        document.querySelectorAll('[title]').forEach(el => {
            const t = el.getAttribute('title');
            if (t && t.trim() && hasIconElement(el)) {
                el.setAttribute('data-tooltip', t.trim());
            }
            el.removeAttribute('title');
        });

        document.querySelectorAll('[data-tooltip]').forEach(el => {
            if (!hasIconElement(el)) {
                el.removeAttribute('data-tooltip');
            }
        });
    }

    function getTooltipTextForTarget(target) {
        if (!target) return '';
        if (target.matches('[data-tooltip]') && hasIconElement(target)) {
            return (target.getAttribute('data-tooltip') || '').trim();
        }
        if (target.matches('#todo-list .todo-text[data-trunc-tooltip], .top-goal-text[data-trunc-tooltip]')) {
            return (target.getAttribute('data-trunc-tooltip') || '').trim();
        }
        return '';
    }

    function findTooltipTarget(eventTarget) {
        if (!eventTarget || typeof eventTarget.closest !== 'function') return null;
        return eventTarget.closest('[data-tooltip], #todo-list .todo-text[data-trunc-tooltip], .top-goal-text[data-trunc-tooltip]');
    }

    function positionAppCustomTooltip(clientX, clientY) {
        if (!appCustomTooltipEl || appCustomTooltipEl.classList.contains('hidden')) return;
        const pad = 12;
        const rect = appCustomTooltipEl.getBoundingClientRect();
        let left = clientX + 14;
        let top = clientY + 14;

        if (left + rect.width > window.innerWidth - pad) {
            left = Math.max(pad, clientX - rect.width - 14);
        }
        if (top + rect.height > window.innerHeight - pad) {
            top = Math.max(pad, clientY - rect.height - 14);
        }

        appCustomTooltipEl.style.left = `${left}px`;
        appCustomTooltipEl.style.top = `${top}px`;
    }

    function showAppCustomTooltip(text, clientX, clientY) {
        if (!appCustomTooltipEl || !text) return;
        appCustomTooltipEl.textContent = text;
        appCustomTooltipEl.classList.remove('hidden');
        positionAppCustomTooltip(clientX, clientY);
    }

    function hideAppCustomTooltip() {
        if (appCustomTooltipEl) {
            appCustomTooltipEl.classList.add('hidden');
        }
    }

    document.addEventListener('mouseover', (e) => {
        const target = findTooltipTarget(e.target);
        const text = getTooltipTextForTarget(target);
        if (!text) return;
        const clientX = typeof e.clientX === 'number' && e.clientX > 0 ? e.clientX : target.getBoundingClientRect().left;
        const clientY = typeof e.clientY === 'number' && e.clientY > 0 ? e.clientY : target.getBoundingClientRect().top;
        showAppCustomTooltip(text, clientX, clientY);
    });

    document.addEventListener('mousemove', (e) => {
        if (appCustomTooltipEl && !appCustomTooltipEl.classList.contains('hidden')) {
            positionAppCustomTooltip(e.clientX, e.clientY);
        }
    });

    document.addEventListener('mouseout', (e) => {
        const target = findTooltipTarget(e.target);
        if (!target) return;
        const related = e.relatedTarget;
        if (related && target.contains(related)) return;
        hideAppCustomTooltip();
    });

    document.addEventListener('pointerdown', hideAppCustomTooltip);
    document.addEventListener('scroll', hideAppCustomTooltip, true);

    // ================= 상시 메모장 (다중 카드 추가 · 접기/펼치기 · 수정 · 삭제) =================
    function normalizeAlwaysMemos(raw) {
        if (Array.isArray(raw)) {
            return raw
                .filter(item => item && typeof item === 'object')
                .map((item, idx) => ({
                    id: item.id || `amemo-${Date.now()}-${idx}`,
                    content: typeof item.content === 'string' ? item.content : '',
                    expanded: false,
                    isEditing: false
                }));
        }
        if (typeof raw === 'string' && raw.trim()) {
            // 기존 단일 텍스트 데이터를 첫 번째 메모 카드로 자동 변환
            return [{
                id: `amemo-migrated-${Date.now()}`,
                content: raw,
                expanded: false,
                isEditing: false
            }];
        }
        return [];
    }

    function persistAlwaysMemos(immediate = false) {
        const payload = alwaysMemoItems.map(({ id, content }) => ({ id, content }));
        clearTimeout(alwaysMemoSaveTimer);
        if (immediate) {
            DayFlowDB.setMeta(ALWAYS_MEMO_META_KEY, payload);
        } else {
            alwaysMemoSaveTimer = setTimeout(() => {
                DayFlowDB.setMeta(ALWAYS_MEMO_META_KEY, payload);
            }, 300);
        }
    }

    function getFirstLineText(text) {
        if (!text || !text.trim()) return '내용 없는 메모';
        const firstLine = text.split('\n').find(line => line.trim() !== '') || '';
        return firstLine.trim() || '내용 없는 메모';
    }

    function renderAlwaysMemoList() {
        if (!alwaysMemoList || !alwaysMemoEmpty) return;
        alwaysMemoList.innerHTML = '';

        if (alwaysMemoItems.length === 0) {
            alwaysMemoEmpty.classList.remove('hidden');
            return;
        }
        alwaysMemoEmpty.classList.add('hidden');

        alwaysMemoItems.forEach((item) => {
            const card = document.createElement('div');
            card.className = `rounded-xl border transition-all overflow-hidden ${
                item.isEditing
                    ? 'bg-white border-indigo-400 ring-2 ring-indigo-500/15 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-indigo-300 shadow-2xs'
            }`;

            const firstLine = getFirstLineText(item.content);
            const hasMultiLine = (item.content || '').split('\n').length > 1;

            if (item.isEditing) {
                card.innerHTML = `
                    <div class="p-3 space-y-2">
                        <textarea data-amemo-input="${item.id}" rows="4" placeholder="메모 내용을 입력하세요... (첫 줄이 접힌 상태에서 제목처럼 보입니다)" class="w-full min-w-0 box-border bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs font-medium text-slate-700 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500 resize-y leading-relaxed">${escapeHtml(item.content)}</textarea>
                        <div class="flex items-center justify-end gap-1.5">
                            <button type="button" data-amemo-cancel="${item.id}" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition-colors">
                                취소
                            </button>
                            <button type="button" data-amemo-save="${item.id}" class="px-3 py-1 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors">
                                저장
                            </button>
                        </div>
                    </div>
                `;

                const textarea = card.querySelector(`[data-amemo-input="${item.id}"]`);
                const autoSize = () => {
                    textarea.style.height = 'auto';
                    textarea.style.height = `${Math.max(88, textarea.scrollHeight)}px`;
                };
                setTimeout(() => {
                    autoSize();
                    textarea.focus();
                    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
                }, 20);
                textarea.addEventListener('input', autoSize);

                card.querySelector(`[data-amemo-save="${item.id}"]`).addEventListener('click', () => {
                    const nextVal = textarea.value;
                    if (!nextVal.trim()) {
                        alwaysMemoItems = alwaysMemoItems.filter(m => m.id !== item.id);
                    } else {
                        item.content = nextVal;
                        item.isEditing = false;
                        item.expanded = true;
                    }
                    persistAlwaysMemos(true);
                    renderAlwaysMemoList();
                    lucide.createIcons();
                    migrateIconTooltipsOnly();
                    showToast('메모가 저장되었습니다.');
                });

                card.querySelector(`[data-amemo-cancel="${item.id}"]`).addEventListener('click', () => {
                    if (!item.content.trim()) {
                        alwaysMemoItems = alwaysMemoItems.filter(m => m.id !== item.id);
                    } else {
                        item.isEditing = false;
                    }
                    renderAlwaysMemoList();
                    lucide.createIcons();
                    migrateIconTooltipsOnly();
                });
            } else {
                const header = document.createElement('div');
                header.className = 'flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer select-none hover:bg-slate-50/70 transition-colors';
                header.innerHTML = `
                    <div class="flex items-center gap-2 min-w-0 flex-1">
                        <i data-lucide="${item.expanded ? 'chevron-down' : 'chevron-right'}" class="w-3.5 h-3.5 text-slate-400 shrink-0"></i>
                        <span class="text-xs font-medium text-slate-700 truncate ${!item.content.trim() ? 'text-slate-400 italic' : ''}">
                            ${escapeHtml(firstLine)}
                        </span>
                        ${!item.expanded && hasMultiLine ? '<span class="text-[10px] text-slate-400 shrink-0">...</span>' : ''}
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" data-amemo-edit="${item.id}" class="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors" title="수정" aria-label="메모 수정">
                            <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" data-amemo-del="${item.id}" class="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors" title="삭제" aria-label="메모 삭제">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                    </div>
                `;

                header.addEventListener('click', (e) => {
                    if (e.target.closest('button')) return;
                    item.expanded = !item.expanded;
                    renderAlwaysMemoList();
                    lucide.createIcons();
                    migrateIconTooltipsOnly();
                });

                header.querySelector(`[data-amemo-edit="${item.id}"]`).addEventListener('click', (e) => {
                    e.stopPropagation();
                    item.isEditing = true;
                    item.expanded = true;
                    renderAlwaysMemoList();
                    lucide.createIcons();
                    migrateIconTooltipsOnly();
                });

                header.querySelector(`[data-amemo-del="${item.id}"]`).addEventListener('click', (e) => {
                    e.stopPropagation();
                    alwaysMemoItems = alwaysMemoItems.filter(m => m.id !== item.id);
                    persistAlwaysMemos(true);
                    renderAlwaysMemoList();
                    lucide.createIcons();
                    migrateIconTooltipsOnly();
                    showToast('메모가 삭제되었습니다.');
                });

                card.appendChild(header);

                if (item.expanded) {
                    const body = document.createElement('div');
                    body.className = 'px-3.5 pb-3 pt-1.5 border-t border-slate-100 text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed bg-slate-50/40 cursor-pointer';
                    body.textContent = item.content || '';
                    body.addEventListener('click', () => {
                        item.expanded = false;
                        renderAlwaysMemoList();
                        lucide.createIcons();
                        migrateIconTooltipsOnly();
                    });
                    card.appendChild(body);
                }
            }

            alwaysMemoList.appendChild(card);
        });
    }

    function syncAlwaysMemoUi() {
        renderAlwaysMemoList();
    }

    function openAlwaysMemoModal() {
        hideCalendarTooltip();
        hideMoreSchedulesTooltip();
        hideAppCustomTooltip();
        renderAlwaysMemoList();
        alwaysMemoModal?.classList.remove('hidden');
        alwaysMemoModal?.classList.add('flex');
        lucide.createIcons();
        migrateIconTooltipsOnly();
    }

    function closeAlwaysMemoModal() {
        alwaysMemoModal?.classList.add('hidden');
        alwaysMemoModal?.classList.remove('flex');
    }

    function revealPersonalMemoBody() {
        personalMemoBody.classList.remove('hidden');
        personalMemoLockedHint?.classList.add('hidden');
        togglePersonalMemoBtn.setAttribute('aria-expanded', 'true');
        togglePersonalMemoBtn.innerHTML = `<i data-lucide="eye-off" class="w-3.5 h-3.5"></i><span>숨기기</span>`;
        syncAutoExpandableMemoHeights();
        lucide.createIcons();
        migrateIconTooltipsOnly();
        setTimeout(() => personalMemo.focus(), 30);
    }

    function hidePersonalMemoBody() {
        personalMemoBody.classList.add('hidden');
        personalMemoLockedHint?.classList.remove('hidden');
        togglePersonalMemoBtn.setAttribute('aria-expanded', 'false');
        togglePersonalMemoBtn.innerHTML = `<i data-lucide="eye" class="w-3.5 h-3.5"></i><span>보기</span>`;
        lucide.createIcons();
        migrateIconTooltipsOnly();
    }

    function openPersonalMemoModal() {
        hideCalendarTooltip();
        hideMoreSchedulesTooltip();
        hideAppCustomTooltip();
        if (personalMemoLockedHint) {
            personalMemoLockedHint.classList.toggle('hidden', !personalMemoBody.classList.contains('hidden'));
        }
        personalMemoModal?.classList.remove('hidden');
        personalMemoModal?.classList.add('flex');
        if (!personalMemoBody.classList.contains('hidden')) {
            syncAutoExpandableMemoHeights();
        }
        lucide.createIcons();
        migrateIconTooltipsOnly();
    }

    function closePersonalMemoModal() {
        personalMemoModal?.classList.add('hidden');
        personalMemoModal?.classList.remove('flex');
    }

    async function hashPasswordText(plainText) {
        const encoded = new TextEncoder().encode(plainText);
        const digest = await crypto.subtle.digest('SHA-256', encoded);
        return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    async function openPcMemoPasswordModal(forceSetup = false) {
        const savedHash = await DayFlowDB.getMeta(PC_MEMO_PASSWORD_META_KEY);
        pcMemoPwMode = (!savedHash || forceSetup) ? 'setup' : 'verify';

        if (pcMemoPwMode === 'setup') {
            pcMemoPwTitle.textContent = 'PC 개인 메모 비밀번호 설정';
            pcMemoPwDesc.textContent = 'PC에서 개인 메모를 열 때 사용할 새 비밀번호(4자 이상)를 설정하세요.';
            resetPcMemoPwBtn.classList.add('hidden');
        } else {
            pcMemoPwTitle.textContent = 'PC 개인 메모 비밀번호 확인';
            pcMemoPwDesc.textContent = '개인 메모를 보려면 설정한 비밀번호를 입력하세요.';
            resetPcMemoPwBtn.classList.remove('hidden');
        }

        pcMemoPwInput.value = '';
        pcMemoPwError.classList.add('hidden');
        pcMemoPwModal.classList.remove('hidden');
        pcMemoPwModal.classList.add('flex');
        lucide.createIcons();
        migrateIconTooltipsOnly();
        setTimeout(() => pcMemoPwInput.focus(), 30);
    }

    function closePcMemoPasswordModal() {
        pcMemoPwModal.classList.add('hidden');
        pcMemoPwModal.classList.remove('flex');
        pcMemoPwInput.value = '';
        pcMemoPwError.classList.add('hidden');
    }

    // WebAuthn 패스키(Face ID / Touch ID) 헬퍼
    function isBiometricAuthSupported() {
        return Boolean(
            window.isSecureContext &&
            window.PublicKeyCredential &&
            navigator.credentials &&
            typeof navigator.credentials.create === 'function' &&
            typeof navigator.credentials.get === 'function'
        );
    }

    function bufferToBase64Url(buffer) {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function base64UrlToBuffer(base64url) {
        const padded = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=');
        const binary = atob(padded);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes.buffer;
    }

    function randomChallenge(length = 32) {
        const arr = new Uint8Array(length);
        crypto.getRandomValues(arr);
        return arr;
    }

    async function verifyPersonalMemoBiometric() {
        if (!isBiometricAuthSupported()) {
            showToast('HTTPS 환경 또는 생체 인증 지원 기기에서만 사용할 수 있습니다.');
            return false;
        }

        const savedCredId = await DayFlowDB.getMeta(BIOMETRIC_CRED_ID_META_KEY);
        const rpId = window.location.hostname;

        if (!savedCredId) {
            const userIdBytes = new TextEncoder().encode('dayflow-personal-memo-user');
            const created = await navigator.credentials.create({
                publicKey: {
                    challenge: randomChallenge(),
                    rp: {
                        name: 'DayFlow',
                        ...(rpId ? { id: rpId } : {})
                    },
                    user: {
                        id: userIdBytes,
                        name: 'personal-memo',
                        displayName: '개인 메모'
                    },
                    pubKeyCredParams: [
                        { type: 'public-key', alg: -7 },
                        { type: 'public-key', alg: -257 }
                    ],
                    authenticatorSelection: {
                        authenticatorAttachment: 'platform',
                        userVerification: 'required',
                        residentKey: 'preferred'
                    },
                    timeout: 60000
                }
            });

            if (!created || !created.rawId) {
                return false;
            }
            await DayFlowDB.setMeta(BIOMETRIC_CRED_ID_META_KEY, bufferToBase64Url(created.rawId));
            return true;
        }

        const assertion = await navigator.credentials.get({
            publicKey: {
                challenge: randomChallenge(),
                ...(rpId ? { rpId } : {}),
                allowCredentials: [{
                    type: 'public-key',
                    id: base64UrlToBuffer(savedCredId)
                }],
                userVerification: 'required',
                timeout: 60000
            }
        });

        return Boolean(assertion);
    }

    // 기기 및 방향 판별
    function isTouchTabletDevice() {
        const isCoarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        const isIPadUA = /iPad/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
        const isAndroidTablet = /Android/i.test(navigator.userAgent) && !/Mobile/i.test(navigator.userAgent);
        return Boolean(isIPadUA || isAndroidTablet || (isCoarsePointer && window.innerWidth >= 768 && window.innerWidth <= 1366));
    }

    function isPortraitOrientation() {
        if (window.matchMedia && window.matchMedia('(orientation: portrait)').matches) {
            return true;
        }
        return window.innerHeight >= window.innerWidth;
    }

    function isTabletPortrait() {
        if (window.innerWidth >= 768 && window.innerWidth < 1024) {
            return isPortraitOrientation();
        }
        return isTouchTabletDevice() && isPortraitOrientation();
    }

    function isTabletLandscape() {
        if (isTouchTabletDevice() && !isPortraitOrientation() && window.innerWidth >= 768 && window.innerWidth <= 1366) {
            return true;
        }
        return window.innerWidth >= 768 && window.innerWidth < 1024 && !isPortraitOrientation();
    }

    function isTabletViewport() {
        return isTabletPortrait() || isTabletLandscape() || (window.innerWidth >= 768 && window.innerWidth < 1024);
    }

    function isMobileOnlyViewport() {
        return !isTabletViewport() && window.innerWidth < 768;
    }

    function isWideQuadViewport() {
        return window.innerWidth >= 1440;
    }

    function isMidDesktopViewport() {
        return !isWideQuadViewport() && window.innerWidth >= 1024 && window.innerWidth < 1440;
    }

    // 초광폭 통합 패널 탭 UI 및 속성 동기화
    function syncWideCalendarTabs() {
        if (mainGridEl) {
            mainGridEl.dataset.wideCalTab = wideCalendarTab;
        }
        wideCalTabBtns.forEach(btn => {
            const isActive = btn.dataset.wideCalTab === wideCalendarTab;
            btn.setAttribute('aria-selected', String(isActive));
            btn.classList.toggle('wide-cal-tab--active', isActive);
            btn.classList.toggle('font-bold', isActive);
            btn.classList.toggle('font-semibold', !isActive);
        });
    }

    // 최대화면 주간달력/월간달력 기간 텍스트 및 버튼 툴팁 갱신
    function syncWideCalendarPeriodNav() {
        if (!wideCalPeriodText) return;
        if (wideCalendarTab === 'month') {
            wideCalPeriodText.textContent = `${state.currentDate.getFullYear()}년 ${state.currentDate.getMonth() + 1}월`;
            if (wideCalPrevBtn) wideCalPrevBtn.setAttribute('data-tooltip', '이전 달');
            if (wideCalNextBtn) wideCalNextBtn.setAttribute('data-tooltip', '다음 달');
        } else {
            const weekDays = getWeekDays(state.currentDate);
            const mon = weekDays[0];
            const sun = weekDays[6];
            const monStr = `${mon.getFullYear()}.${mon.getMonth() + 1}.${mon.getDate()} (월)`;
            const sunStr = `${sun.getFullYear()}.${sun.getMonth() + 1}.${sun.getDate()} (일)`;
            wideCalPeriodText.textContent = `${monStr} ~ ${sunStr}`;
            if (wideCalPrevBtn) wideCalPrevBtn.setAttribute('data-tooltip', '지난주');
            if (wideCalNextBtn) wideCalNextBtn.setAttribute('data-tooltip', '다음 주');
        }
    }

    // 초광폭 3분할 통합 주간·월간 컨테이너 이동 및 동기화
    function syncWideQuadContainers() {
        const isWide = isWideQuadViewport() && !fullscreenCalMode;
        if (mainGridEl) {
            mainGridEl.classList.toggle('wide-quad-grid', isWide);
        }

        syncWideCalendarTabs();

        if (isWide) {
            if (weekViewContainer && wideCalendarPaneSlot && weekViewContainer.parentElement !== wideCalendarPaneSlot) {
                wideCalendarPaneSlot.appendChild(weekViewContainer);
            }
            if (monthViewContainer && wideCalendarPaneSlot && monthViewContainer.parentElement !== wideCalendarPaneSlot) {
                wideCalendarPaneSlot.appendChild(monthViewContainer);
            }
            wideCalendarPaneWrapper?.classList.remove('hidden');
        } else {
            if (weekViewContainer && calendarSectionEl && weekViewContainer.parentElement !== calendarSectionEl) {
                calendarSectionEl.appendChild(weekViewContainer);
            }
            if (monthViewContainer && calendarSectionEl && monthViewContainer.parentElement !== calendarSectionEl) {
                calendarSectionEl.appendChild(monthViewContainer);
            }
            wideCalendarPaneWrapper?.classList.add('hidden');
        }
    }

    // 현재 '일정' 패널이 활성화된 상태인지 여부
    function isScheduleManageActive() {
        return !isWideQuadViewport() && !isTabletLandscape() && (isTabletPortrait() || isMobileOnlyViewport()) && state.mobilePane === 'manage';
    }

    // 태블릿 가로모드 및 중간 해상도에서 메인 화면 전환 ('day' = 홈 2열, 'week'/'month' = 메인 화면 달력 전환)
    function selectTabletLandscapeMainView(targetView) {
        if (fullscreenCalModal) {
            fullscreenCalModal.classList.add('hidden');
            fullscreenCalModal.classList.remove('flex');
        }
        fullscreenCalMode = null;

        if (calendarSectionEl && calendarPaneWrapper && calendarSectionEl.parentElement !== calendarPaneWrapper) {
            calendarPaneWrapper.appendChild(calendarSectionEl);
        }

        state.currentView = (targetView === 'week' || targetView === 'month') ? targetView : 'day';

        viewModeBtns.forEach(b => {
            const active = b.dataset.view === state.currentView;
            b.classList.toggle('bg-white', active);
            b.classList.toggle('text-indigo-600', active);
            b.classList.toggle('font-bold', active);
            b.classList.toggle('shadow-2xs', active);
            b.classList.toggle('text-slate-600', !active);
            b.classList.toggle('font-semibold', !active);
        });

        renderAll();
    }

    // 태블릿 가로모드 및 중간 해상도(1024px~1439px) 상단 버튼 활성 상태 동기화
    function syncTabletLandscapeHeaderButtons() {
        const showTopNav = isTabletLandscape() || isMidDesktopViewport();
        const activeView = (!fullscreenCalMode && (state.currentView === 'week' || state.currentView === 'month'))
            ? state.currentView
            : 'day';

        if (tabletLandscapeHomeBtn) {
            const isHomeActive = showTopNav && activeView === 'day';
            tabletLandscapeHomeBtn.classList.toggle('bg-indigo-600', isHomeActive);
            tabletLandscapeHomeBtn.classList.toggle('text-white', isHomeActive);
            tabletLandscapeHomeBtn.classList.toggle('font-bold', isHomeActive);
            tabletLandscapeHomeBtn.classList.toggle('bg-slate-100', !isHomeActive);
            tabletLandscapeHomeBtn.classList.toggle('text-slate-700', !isHomeActive);
        }

        topCalBtns.forEach(btn => {
            const mode = btn.dataset.topCal;
            const isActive = showTopNav && activeView === mode;
            btn.classList.toggle('bg-indigo-600', isActive);
            btn.classList.toggle('text-white', isActive);
            btn.classList.toggle('font-bold', isActive);
            btn.classList.toggle('shadow-2xs', isActive);
            btn.classList.toggle('text-slate-600', !isActive);
            btn.classList.toggle('font-semibold', !isActive);
        });
    }

    // 할 일 목록 시간대별 정렬 (시간 미지정 항목 상단 · 시간 지정 항목 하단 시간순)
    function sortTodosByTimeSlot() {
        if (!Array.isArray(state.dayData.todos) || state.dayData.todos.length <= 1) return;

        state.dayData.todos.sort((a, b) => {
            const aHasTime = Boolean(a.start && a.start.trim());
            const bHasTime = Boolean(b.start && b.start.trim());

            if (!aHasTime && !bHasTime) return 0;
            if (!aHasTime && bHasTime) return -1;
            if (aHasTime && !bHasTime) return 1;

            const startDiff = timeToMinutes(a.start) - timeToMinutes(b.start);
            if (startDiff !== 0) return startDiff;

            const aEnd = a.end && a.end.trim() ? timeToMinutes(a.end) : timeToMinutes(a.start);
            const bEnd = b.end && b.end.trim() ? timeToMinutes(b.end) : timeToMinutes(b.start);
            return aEnd - bEnd;
        });

        saveDayData();
        renderTodos();
        lucide.createIcons();
        migrateIconTooltipsOnly();
        showToast('할 일을 시간대별로 정렬했습니다.');
    }

    // 내용에 따라 메모 입력창 세로 높이 자동 조절
    function syncAutoExpandableMemoHeights() {
        if (scheduleModalDialog) {
            scheduleModalDialog.style.width = '';
            scheduleModalDialog.style.maxWidth = '';
        }

        const memoEls = [dailyMemo, personalMemo, scheduleNoteInput].filter(Boolean);
        memoEls.forEach(el => {
            el.style.width = '';
            el.style.height = 'auto';
            const minHeight = el.id === 'schedule-note'
                ? 56
                : (el.id === 'personal-memo' ? 110 : 78);
            el.style.height = `${Math.max(minHeight, el.scrollHeight)}px`;
        });
    }

    // 모바일/태블릿 별도 글씨 크기 줌 상태
    const deviceFontScales = {
        mobile: 1,
        tablet: 1
    };

    function getCurrentFontDeviceType() {
        if (isWideQuadViewport()) return 'desktop';
        if (isTabletViewport()) return 'tablet';
        if (window.innerWidth < 768) return 'mobile';
        return 'desktop';
    }

    function clampFontScale(val) {
        const num = Number(val);
        if (!Number.isFinite(num) || num <= 0) return 1;
        return Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, Number(num.toFixed(2))));
    }

    async function loadSavedFontScales() {
        const [savedMobile, savedTablet] = await Promise.all([
            DayFlowDB.getMeta(FONT_SCALE_META_KEYS.mobile),
            DayFlowDB.getMeta(FONT_SCALE_META_KEYS.tablet)
        ]);
        deviceFontScales.mobile = clampFontScale(savedMobile ?? 1);
        deviceFontScales.tablet = clampFontScale(savedTablet ?? 1);
    }

    function applyFontScaleForViewport() {
        const deviceType = getCurrentFontDeviceType();
        const scale = deviceType === 'desktop' ? 1 : clampFontScale(deviceFontScales[deviceType]);
        document.documentElement.style.fontSize = `${16 * scale}px`;
    }

    async function adjustFontScale(delta) {
        const deviceType = getCurrentFontDeviceType();
        const targetKey = deviceType === 'tablet' ? 'tablet' : 'mobile';
        const nextScale = clampFontScale(deviceFontScales[targetKey] + delta);
        deviceFontScales[targetKey] = nextScale;
        applyFontScaleForViewport();
        await DayFlowDB.setMeta(FONT_SCALE_META_KEYS[targetKey], nextScale);
        const label = targetKey === 'tablet' ? '태블릿' : '모바일';
        showToast(`${label} 글씨 크기 ${Math.round(nextScale * 100)}%`);
    }

    // 목표 폴더 탭 UI 동기화
    function syncGoalTabUi() {
        goalSheetTabs.forEach(tab => {
            const isSelected = tab.dataset.goalTab === activeGoalTab;
            tab.setAttribute('aria-selected', String(isSelected));
            tab.classList.toggle('goal-sheet-tab--active', isSelected);
            tab.classList.toggle('font-bold', isSelected);
            tab.classList.toggle('font-semibold', !isSelected);
        });

        Object.entries(goalTabPanes).forEach(([key, pane]) => {
            if (!pane) return;
            pane.classList.toggle('hidden', key !== activeGoalTab);
            pane.classList.toggle('block', key === activeGoalTab);
        });
    }

    // 상단 주간달력 · 월간달력 전환 제어 (태블릿 가로모드 및 중간 해상도는 메인 화면만 전환)
    function setFullscreenCalendar(mode) {
        if (isTabletLandscape() || isMidDesktopViewport()) {
            const nextMode = (mode === 'week' || mode === 'month') ? mode : 'day';
            selectTabletLandscapeMainView(nextMode);
            return;
        }

        fullscreenCalMode = (mode === 'week' || mode === 'month') ? mode : null;

        topCalBtns.forEach(btn => {
            const isActive = btn.dataset.topCal === fullscreenCalMode;
            btn.classList.toggle('bg-indigo-600', isActive);
            btn.classList.toggle('text-white', isActive);
            btn.classList.toggle('font-bold', isActive);
            btn.classList.toggle('shadow-2xs', isActive);
            btn.classList.toggle('text-slate-600', !isActive);
            btn.classList.toggle('font-semibold', !isActive);
        });

        if (!fullscreenCalMode) {
            fullscreenCalModal.classList.add('hidden');
            fullscreenCalModal.classList.remove('flex');
            if (calendarSectionEl && calendarPaneWrapper && calendarSectionEl.parentElement !== calendarPaneWrapper) {
                calendarPaneWrapper.appendChild(calendarSectionEl);
            }
            renderAll();
            return;
        }

        state.currentView = fullscreenCalMode;
        viewModeBtns.forEach(b => {
            const active = b.dataset.view === state.currentView;
            b.classList.toggle('bg-white', active);
            b.classList.toggle('text-indigo-600', active);
            b.classList.toggle('font-bold', active);
            b.classList.toggle('shadow-2xs', active);
            b.classList.toggle('text-slate-600', !active);
            b.classList.toggle('font-semibold', !active);
        });

        if (calendarSectionEl && fullscreenCalBody && calendarSectionEl.parentElement !== fullscreenCalBody) {
            fullscreenCalBody.appendChild(calendarSectionEl);
        }

        fullscreenCalTitle.textContent = fullscreenCalMode === 'week' ? '주간 달력 전체화면' : '월간 달력 전체화면';
        fullscreenCalDateBadge.textContent = formatKoreanDate(state.currentDate);
        fullscreenCalModal.classList.remove('hidden');
        fullscreenCalModal.classList.add('flex');
        renderAll();
    }

    // 태블릿 가로모드 및 중간 해상도 홈 버튼 클릭 시 좌측(일정관리) · 우측(일간) 화면으로 복귀
    function goToTabletLandscapeHome() {
        selectTabletLandscapeMainView('day');
    }

    // 모바일·태블릿 세로 모드 상세 버튼(일간 / 주간달력 / 월간달력) 표시 및 활성 상태 동기화
    function syncMobileDetailViewButtons() {
        const useThreeDetailViews = isMobileOnlyViewport() || isTabletPortrait();
        const detailBtns = document.querySelectorAll('.mobile-pane-detail-btn');
        const manageBtn = document.querySelector('.mobile-pane-btn[data-mobile-pane="manage"]');

        if (manageBtn) {
            const isManageActive = state.mobilePane === 'manage';
            manageBtn.setAttribute('aria-selected', String(isManageActive));
            manageBtn.className = isManageActive
                ? 'mobile-pane-btn px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 text-white shadow-2xs transition-all'
                : 'mobile-pane-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:text-indigo-600 transition-all';
        }

        detailBtns.forEach(btn => {
            const viewKey = btn.dataset.mobileDetailView || 'day';
            if (!useThreeDetailViews) {
                btn.classList.remove('hidden');
                btn.textContent = viewKey === 'week' ? '주간달력' : (viewKey === 'month' ? '월간달력' : '상세');
                const isActive = state.mobilePane === 'detail' && state.currentView === viewKey;
                btn.setAttribute('aria-selected', String(isActive));
                btn.className = isActive
                    ? 'mobile-pane-btn mobile-pane-detail-btn px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 text-white shadow-2xs transition-all'
                    : 'mobile-pane-btn mobile-pane-detail-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:text-indigo-600 transition-all';
                return;
            }

            btn.classList.remove('hidden');
            btn.textContent = viewKey === 'week' ? '주간' : (viewKey === 'month' ? '월간' : '일간');
            const isActive = state.mobilePane === 'detail' && state.currentView === viewKey;
            btn.setAttribute('aria-selected', String(isActive));
            btn.className = isActive
                ? 'mobile-pane-btn mobile-pane-detail-btn px-2 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 text-white shadow-2xs transition-all'
                : 'mobile-pane-btn mobile-pane-detail-btn px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:text-indigo-600 transition-all';
        });
    }

    // 기기 및 가로/세로 방향에 따른 레이아웃 및 버튼 가시성 동기화
    function syncPaneVisibilityForDevice() {
        const isWide = isWideQuadViewport() && !fullscreenCalMode;
        const landscapeTablet = !isWide && isTabletLandscape();
        const portraitTablet = !isWide && isTabletPortrait();
        const mobileOnly = !isWide && isMobileOnlyViewport();
        const isMidDesktop = !isWide && isMidDesktopViewport();
        const hideTopCalInPortrait = isPortraitOrientation() || mobileOnly;
        const hideCalendarToolbarForView = isWide || landscapeTablet || isMidDesktop || state.currentView === 'week' || state.currentView === 'month';

        if (dayViewModeLabel) {
            dayViewModeLabel.textContent = '일간';
        }

        const showHomeAndTopCal = !isWide && (landscapeTablet || isMidDesktop);
        if (tabletLandscapeHomeBtn) {
            tabletLandscapeHomeBtn.classList.toggle('hidden', !showHomeAndTopCal);
            tabletLandscapeHomeBtn.classList.toggle('inline-flex', showHomeAndTopCal);
        }

        if (calendarToolbar) {
            calendarToolbar.classList.toggle('hidden', hideCalendarToolbarForView);
        }

        if (viewModeSwitcher) {
            viewModeSwitcher.classList.add('hidden');
        }

        if (topCalGroup) {
            const showTopCal = !isWide && !hideTopCalInPortrait;
            topCalGroup.classList.toggle('hidden', !showTopCal);
            topCalGroup.classList.toggle('flex', showTopCal);
        }

        const isTabletCalendarOnly = (landscapeTablet || isMidDesktop) && !fullscreenCalMode && (state.currentView === 'week' || state.currentView === 'month');

        if (mainGridEl) {
            mainGridEl.classList.toggle('tablet-landscape-split', landscapeTablet || isMidDesktop);
            mainGridEl.classList.toggle('tablet-landscape-split--calendar-only', isTabletCalendarOnly);
        }
        if (managementPaneWrapper) {
            managementPaneWrapper.classList.toggle('tablet-landscape-left', (landscapeTablet || isMidDesktop) && !isTabletCalendarOnly);
            managementPaneWrapper.classList.toggle('tablet-landscape-right', false);
        }
        if (calendarPaneWrapper) {
            calendarPaneWrapper.classList.toggle('tablet-landscape-right', (landscapeTablet || isMidDesktop) && !isTabletCalendarOnly);
            calendarPaneWrapper.classList.toggle('tablet-landscape-left', (landscapeTablet || isMidDesktop) && isTabletCalendarOnly);
        }

        if (mobilePaneControls) {
            const showControls = isWide || landscapeTablet || portraitTablet || mobileOnly || window.innerWidth >= 1024;
            mobilePaneControls.classList.toggle('hidden', !showControls);
            mobilePaneControls.classList.toggle('flex', showControls);
        }

        if (mobilePaneTabs) {
            const showMobileTabs = !isWide && !landscapeTablet && !isMidDesktop;
            mobilePaneTabs.classList.toggle('hidden', !showMobileTabs);
            mobilePaneTabs.classList.toggle('flex', showMobileTabs);
        }

        syncMobileDetailViewButtons();

        if (openRecurringSummaryBtn) {
            openRecurringSummaryBtn.classList.remove('hidden');
            openRecurringSummaryBtn.classList.add('inline-flex');
        }

        syncTabletLandscapeHeaderButtons();

        if (fullscreenCalMode) {
            calendarPaneWrapper.classList.remove('hidden');
            calendarPaneWrapper.classList.add('flex');
            return;
        }

        if (isWide) {
            managementPaneWrapper.classList.remove('hidden');
            managementPaneWrapper.classList.add('flex');
            calendarPaneWrapper.classList.remove('hidden');
            calendarPaneWrapper.classList.add('flex');
            updateCurrentTimeIndicator();
            return;
        }

        if (landscapeTablet || isMidDesktop) {
            calendarPaneWrapper.classList.remove('hidden');
            calendarPaneWrapper.classList.add('flex');
            if (isTabletCalendarOnly) {
                managementPaneWrapper.classList.add('hidden');
                managementPaneWrapper.classList.remove('flex');
            } else {
                managementPaneWrapper.classList.remove('hidden');
                managementPaneWrapper.classList.add('flex');
            }
            updateCurrentTimeIndicator();
            return;
        }

        if (portraitTablet || mobileOnly) {
            if (state.mobilePane === 'detail') {
                managementPaneWrapper.classList.add('hidden');
                managementPaneWrapper.classList.remove('flex');
                calendarPaneWrapper.classList.remove('hidden');
                calendarPaneWrapper.classList.add('flex');
                updateCurrentTimeIndicator();
            } else {
                calendarPaneWrapper.classList.add('hidden');
                calendarPaneWrapper.classList.remove('flex');
                managementPaneWrapper.classList.remove('hidden');
                managementPaneWrapper.classList.add('flex');
            }
            return;
        }

        calendarPaneWrapper.classList.remove('hidden');
        calendarPaneWrapper.classList.add('flex');
        managementPaneWrapper.classList.remove('hidden');
        managementPaneWrapper.classList.add('flex');
    }

    // 모바일/태블릿 화면 전환(일정 / 상세[일간·주간·월간])
    function setMobilePane(pane, detailView = null) {
        state.mobilePane = pane === 'detail' ? 'detail' : 'manage';

        if (state.mobilePane === 'detail' && (detailView === 'day' || detailView === 'week' || detailView === 'month')) {
            state.currentView = detailView;
            viewModeBtns.forEach(b => {
                const active = b.dataset.view === state.currentView;
                b.classList.toggle('bg-white', active);
                b.classList.toggle('text-indigo-600', active);
                b.classList.toggle('font-bold', active);
                b.classList.toggle('shadow-2xs', active);
                b.classList.toggle('text-slate-600', !active);
                b.classList.toggle('font-semibold', !active);
            });
        }

        syncPaneVisibilityForDevice();
        renderAll();
    }

    // All Day 버튼 시각 상태 동기화
    function syncAllDayButtonState() {
        if (!allDayTimeBtn) return;
        const isAllDay = scheduleStartSelect.value === CONSTANTS.ALL_DAY_START && scheduleEndSelect.value === CONSTANTS.ALL_DAY_END;
        if (isAllDay) {
            allDayTimeBtn.classList.remove('border-slate-200', 'bg-slate-50', 'text-slate-600');
            allDayTimeBtn.classList.add('border-indigo-500', 'bg-indigo-50', 'text-indigo-700');
        } else {
            allDayTimeBtn.classList.remove('border-indigo-500', 'bg-indigo-50', 'text-indigo-700');
            allDayTimeBtn.classList.add('border-slate-200', 'bg-slate-50', 'text-slate-600');
        }
    }

    // 기간 입력 모드 전환 UI 반영
    function setDateRangeMode(active, startVal = '', endVal = '') {
        state.isDateRangeMode = Boolean(active);
        if (state.isDateRangeMode) {
            scheduleDateLabel.textContent = '일정 기간 (시작 ~ 종료)';
            singleDateWrapper.classList.add('hidden');
            rangeDateWrapper.classList.remove('hidden');
            scheduleDateInput.required = false;
            scheduleStartDateInput.required = true;
            scheduleEndDateInput.required = true;

            const baseStart = startVal || scheduleDateInput.value || getDateKey(state.currentDate);
            scheduleStartDateInput.value = baseStart;
            scheduleEndDateInput.value = endVal || baseStart;

            toggleRangeBtn.classList.remove('border-slate-200', 'bg-slate-50', 'text-slate-600');
            toggleRangeBtn.classList.add('border-indigo-500', 'bg-indigo-50', 'text-indigo-700');
        } else {
            scheduleDateLabel.textContent = '일정 날짜';
            rangeDateWrapper.classList.add('hidden');
            singleDateWrapper.classList.remove('hidden');
            scheduleStartDateInput.required = false;
            scheduleEndDateInput.required = false;
            scheduleDateInput.required = true;

            if (startVal) {
                scheduleDateInput.value = startVal;
            } else if (scheduleStartDateInput.value) {
                scheduleDateInput.value = scheduleStartDateInput.value;
            }

            toggleRangeBtn.classList.remove('border-indigo-500', 'bg-indigo-50', 'text-indigo-700');
            toggleRangeBtn.classList.add('border-slate-200', 'bg-slate-50', 'text-slate-600');
        }
    }

    // 시간 눈금 및 모달 셀렉트 박스 초기화
    function initTimeControls() {
        timeLabelsContainer.innerHTML = '';
        for (let h = CONSTANTS.START_HOUR; h < CONSTANTS.END_HOUR; h++) {
            const labelDiv = document.createElement('div');
            labelDiv.className = 'h-[32px] text-[10.5px] font-medium text-slate-400 relative -top-1.5 leading-none';
            labelDiv.textContent = `${String(h).padStart(2, '0')}:00`;
            timeLabelsContainer.appendChild(labelDiv);
        }

        const timeSelects = [
            scheduleStartSelect,
            scheduleEndSelect,
            recurringStartSelect,
            recurringEndSelect
        ];

        timeSelects.forEach(sel => {
            sel.innerHTML = '';
            for (let h = CONSTANTS.START_HOUR; h <= 23; h++) {
                for (const m of [0, 30]) {
                    const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
                    sel.add(new Option(timeStr, timeStr));
                }
            }
            sel.add(new Option('23:59', '23:59'));
        });

        recurringStartSelect.value = '09:00';
        recurringEndSelect.value = '10:00';

        recurringDayOfMonthSelect.innerHTML = '';
        for (let d = 1; d <= 31; d++) {
            recurringDayOfMonthSelect.add(new Option(`${d}일`, String(d)));
        }
        recurringDayOfMonthSelect.value = String(new Date().getDate());
        recurringWeekdaySelect.value = String(new Date().getDay());
    }

    // 전체 화면 렌더링
    function renderAll() {
        applyFontScaleForViewport();
        syncWideQuadContainers();
        syncPaneVisibilityForDevice();
        hideCalendarTooltip();
        hideMoreSchedulesTooltip();
        hideAppCustomTooltip();

        const isWide = isWideQuadViewport() && !fullscreenCalMode;
        const isMobileManageVisible = isScheduleManageActive();

        if (isWide || isMobileManageVisible || ((isTabletLandscape() || isMidDesktopViewport()) && !fullscreenCalMode && state.currentView === 'day') || state.currentView === 'day') {
            currentDateText.textContent = formatKoreanDate(state.currentDate);
        } else if (state.currentView === 'week') {
            const selectedWeekDays = getWeekDays(state.currentDate);
            const startStr = `${selectedWeekDays[0].getMonth() + 1}월 ${selectedWeekDays[0].getDate()}일`;
            const endStr = `${selectedWeekDays[6].getMonth() + 1}월 ${selectedWeekDays[6].getDate()}일`;
            currentDateText.textContent = `${startStr} ~ ${endStr}`;
        } else {
            currentDateText.textContent = `${state.currentDate.getFullYear()}년 ${state.currentDate.getMonth() + 1}월`;
        }

        datePickerInput.value = getDateKey(state.currentDate);
        selectedDatePill.textContent = formatKoreanDate(new Date());
        if (fullscreenCalDateBadge) {
            fullscreenCalDateBadge.textContent = formatKoreanDate(state.currentDate);
        }

        if (isToday(state.currentDate)) {
            todayBtn.classList.add('bg-indigo-50', 'text-indigo-700', 'border-indigo-200');
            todayBtn.classList.remove('bg-white', 'text-slate-700', 'border-slate-300');
        } else {
            todayBtn.classList.remove('bg-indigo-50', 'text-indigo-700', 'border-indigo-200');
            todayBtn.classList.add('bg-white', 'text-slate-700', 'border-slate-300');
        }

        if (isWide) {
            dayViewContainer.classList.remove('hidden');
            renderTimeline();
            syncWideCalendarPeriodNav();
            if (wideCalendarTab === 'month') {
                monthViewContainer.classList.remove('hidden');
                weekViewContainer.classList.add('hidden');
                renderMonthlyCalendar();
            } else {
                weekViewContainer.classList.remove('hidden');
                monthViewContainer.classList.add('hidden');
                renderWeeklyCalendar();
            }
        } else {
            dayViewContainer.classList.toggle('hidden', state.currentView !== 'day');
            weekViewContainer.classList.toggle('hidden', state.currentView !== 'week');
            monthViewContainer.classList.toggle('hidden', state.currentView !== 'month');

            if (state.currentView === 'day') {
                renderTimeline();
            } else if (state.currentView === 'week') {
                renderWeeklyCalendar();
            } else {
                renderMonthlyCalendar();
            }
        }

        syncGoalTabUi();
        renderIntegratedOverview();
        renderAllGoalViews();
        renderTodos();
        renderPrioritiesAndMemo();
        syncAlwaysMemoUi();
        syncAutoExpandableMemoHeights();
        updateCurrentTimeIndicator();
        lucide.createIcons();
        migrateIconTooltipsOnly();
    }

    // 데이터 불러오기
    async function loadDayData(date) {
        state.activeTimePickerTodoId = null;
        await carryOverUncompletedTodos(new Date());
        await applyRecurringRulesToDates(date);

        const key = getDateKey(date);
        if (state.dailyCache.has(key)) {
            state.dayData = normalizeDayData(state.dailyCache.get(key));
        } else {
            state.dayData = normalizeDayData({});
        }

        const weekKey = getISOWeekKey(date);
        if (state.weeklyCache.has(weekKey)) {
            state.weeklyGoals = [...state.weeklyCache.get(weekKey)];
        } else {
            state.weeklyGoals = [];
        }

        const monthKey = getMonthKey(date);
        if (state.monthlyCache.has(monthKey)) {
            state.monthlyGoals = [...state.monthlyCache.get(monthKey)];
        } else {
            state.monthlyGoals = [];
        }

        renderAll();
    }

    // 주기적 일정 강제 미루기 모달 열기/닫기
    function openPostponeRecurringModal(rule) {
        pendingPostponeRule = rule;
        const currentKey = getDateKey(state.currentDate);
        let defaultSourceDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth(), state.currentDate.getDate());

        if (rule.frequency === 'monthly') {
            defaultSourceDate = resolveMonthlyTargetDate(
                state.currentDate.getFullYear(),
                state.currentDate.getMonth(),
                rule.dayOfMonth,
                rule.monthlyFallback || 'prev_workday'
            );
        }

        const defaultSourceKey = getDateKey(defaultSourceDate);
        const nextDay = new Date(defaultSourceDate.getFullYear(), defaultSourceDate.getMonth(), defaultSourceDate.getDate() + 1);
        const defaultTargetKey = getDateKey(nextDay);

        postponeRuleTitle.textContent = rule.title;
        postponeRuleInfo.textContent = `${formatRecurringRuleLabel(rule)} · ${rule.start} ~ ${rule.end} (기준일: ${currentKey})`;
        postponeSourceDateInput.value = defaultSourceKey;
        postponeTargetDateInput.value = defaultTargetKey;
        postponeErrorMsg.classList.add('hidden');

        postponeRecurringModal.classList.remove('hidden');
        postponeRecurringModal.classList.add('flex');
        lucide.createIcons();
        migrateIconTooltipsOnly();
    }

    function closePostponeRecurringModal() {
        pendingPostponeRule = null;
        postponeRecurringModal.classList.add('hidden');
        postponeRecurringModal.classList.remove('flex');
    }

    // 해당 규칙의 미뤄진 날짜 텍스트 계산
    function getPostponedDateTextForRule(rule) {
        if (!rule) return '';
        let latestTargetKey = '';

        if (Array.isArray(rule.postponedEntries) && rule.postponedEntries.length > 0) {
            const currentMonthPrefix = getMonthKey(state.currentDate);
            const matchedInMonth = rule.postponedEntries
                .filter(entry => entry && typeof entry.targetDate === 'string' && entry.targetDate.startsWith(currentMonthPrefix))
                .pop();
            const picked = matchedInMonth || rule.postponedEntries[rule.postponedEntries.length - 1];
            latestTargetKey = picked?.targetDate || '';
        } else if (typeof rule.lastPostponedTo === 'string' && rule.lastPostponedTo) {
            latestTargetKey = rule.lastPostponedTo;
        }

        if (!latestTargetKey) return '';
        const parsedTarget = parseDateKey(latestTargetKey);
        return formatKoreanDate(parsedTarget);
    }

    // 주기적 일정 요약 모달 렌더링 (실제 반영일 우측에 미뤄진 날짜 표시)
    function renderRecurringSummaryModal() {
        recurringSummaryList.innerHTML = '';

        if (!Array.isArray(state.recurringRules) || state.recurringRules.length === 0) {
            recurringSummaryEmpty.classList.remove('hidden');
            lucide.createIcons();
            migrateIconTooltipsOnly();
            return;
        }

        recurringSummaryEmpty.classList.add('hidden');

        state.recurringRules.forEach(rule => {
            const isWork = rule.category === 'work';
            const postponedDateText = getPostponedDateTextForRule(rule);
            let extraInfoHtml = '';

            if (rule.frequency === 'monthly') {
                const resolvedThisMonth = resolveMonthlyTargetDate(
                    state.currentDate.getFullYear(),
                    state.currentDate.getMonth(),
                    rule.dayOfMonth,
                    rule.monthlyFallback || 'prev_workday'
                );
                const postponedBadgeHtml = postponedDateText
                    ? `<span class="text-[10.5px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">미뤄진 날짜: ${escapeHtml(postponedDateText)}</span>`
                    : '';
                extraInfoHtml = `
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-[10.5px] text-violet-700 font-medium">이번 달(${state.currentDate.getMonth() + 1}월) 실제 반영일: ${formatKoreanDate(resolvedThisMonth)}</span>
                        ${postponedBadgeHtml}
                    </div>
                `;
            } else if (postponedDateText) {
                extraInfoHtml = `
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-[10.5px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">미뤄진 날짜: ${escapeHtml(postponedDateText)}</span>
                    </div>
                `;
            }

            const li = document.createElement('li');
            li.className = 'bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex items-start justify-between gap-3';

            li.innerHTML = `
                <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-100">
                            ${escapeHtml(formatRecurringRuleLabel(rule))}
                        </span>
                        <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${isWork ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'}">
                            ${isWork ? '업무' : '개인'}
                        </span>
                        <span class="text-[10.5px] font-semibold text-slate-500">${rule.start} ~ ${rule.end}</span>
                    </div>
                    <div class="text-xs font-bold text-slate-800 truncate">${escapeHtml(rule.title)}</div>
                    ${extraInfoHtml}
                    ${rule.note ? `<p class="text-[11px] text-slate-500 truncate">${escapeHtml(rule.note)}</p>` : ''}
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    <button type="button" data-postpone-rule-id="${rule.id}" class="postpone-recurring-rule-btn p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-colors shrink-0" data-tooltip="날짜 지정하여 강제 미루기" aria-label="날짜 지정하여 강제 미루기">
                        <i data-lucide="calendar-arrow-up" class="w-3.5 h-3.5"></i>
                    </button>
                    <button type="button" data-del-rule-id="${rule.id}" class="del-recurring-rule-btn p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0" data-tooltip="주기 일정 삭제" aria-label="주기 일정 삭제">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    </button>
                </div>
            `;

            li.querySelector('.postpone-recurring-rule-btn').addEventListener('click', () => {
                openPostponeRecurringModal(rule);
            });

            li.querySelector('.del-recurring-rule-btn').addEventListener('click', async () => {
                state.recurringRules = state.recurringRules.filter(r => r.id !== rule.id);
                await DayFlowDB.saveRecurringRules(state.recurringRules);

                for (const [dKey, dVal] of state.dailyCache.entries()) {
                    const norm = normalizeDayData(dVal);
                    const filtered = norm.schedules.filter(s => s.recurringRuleId !== rule.id);
                    if (filtered.length !== norm.schedules.length) {
                        norm.schedules = filtered;
                        await DayFlowDB.putDaily(dKey, norm);
                    }
                }

                renderRecurringSummaryModal();
                await loadDayData(state.currentDate);
                showToast('주기적 일정이 삭제되었습니다.');
            });

            recurringSummaryList.appendChild(li);
        });

        lucide.createIcons();
        migrateIconTooltipsOnly();
    }

    // 모달 열기 (새 일정)
    function openAddModal(defaultStart = '09:00', defaultEnd = '10:00', targetDateKey = null) {
        hideCalendarTooltip();
        hideMoreSchedulesTooltip();
        hideAppCustomTooltip();
        state.returnToOverviewAfterEdit = false;
        const baseDateKey = targetDateKey || getDateKey(state.currentDate);
        modalTitle.textContent = '새 일정 추가';
        scheduleIdInput.value = '';
        scheduleGroupIdInput.value = '';
        scheduleOriginalDateInput.value = baseDateKey;
        scheduleDateInput.value = baseDateKey;
        scheduleStartDateInput.value = baseDateKey;
        scheduleEndDateInput.value = baseDateKey;
        setDateRangeMode(false, baseDateKey, baseDateKey);

        scheduleTitleInput.value = '';
        scheduleNoteInput.value = '';
        scheduleStartSelect.value = defaultStart;
        scheduleEndSelect.value = defaultEnd;
        syncAllDayButtonState();

        const defaultCat = state.currentFilter === 'personal' ? 'personal' : 'work';
        document.querySelector(`input[name="schedule-category"][value="${defaultCat}"]`).checked = true;

        deleteScheduleBtn.classList.add('hidden');
        modalErrorMsg.classList.add('hidden');
        scheduleModal.classList.remove('hidden');
        scheduleModal.classList.add('flex');
        syncAutoExpandableMemoHeights();
        setTimeout(() => scheduleTitleInput.focus(), 50);
    }

    // 모달 열기 (일정 수정)
    function openEditModal(item, targetDateKey = null, fromOverview = false) {
        hideCalendarTooltip();
        hideMoreSchedulesTooltip();
        hideAppCustomTooltip();
        state.returnToOverviewAfterEdit = Boolean(fromOverview);
        const dateKey = targetDateKey || getDateKey(state.currentDate);
        modalTitle.textContent = '일정 수정';
        scheduleIdInput.value = item.id;
        scheduleGroupIdInput.value = item.groupId || '';
        scheduleOriginalDateInput.value = dateKey;
        scheduleDateInput.value = dateKey;

        const groupKeys = item.groupId ? findGroupDateKeys(item.groupId) : [];
        if (groupKeys.length > 1) {
            setDateRangeMode(true, groupKeys[0], groupKeys[groupKeys.length - 1]);
        } else {
            setDateRangeMode(false, dateKey, dateKey);
        }

        scheduleTitleInput.value = item.title;
        scheduleNoteInput.value = item.note || '';
        scheduleStartSelect.value = item.start;
        scheduleEndSelect.value = item.end;
        syncAllDayButtonState();
        document.querySelector(`input[name="schedule-category"][value="${item.category}"]`).checked = true;

        deleteScheduleBtn.classList.remove('hidden');
        modalErrorMsg.classList.add('hidden');
        scheduleModal.classList.remove('hidden');
        scheduleModal.classList.add('flex');
        syncAutoExpandableMemoHeights();
    }

    function closeModal(preserveOverviewReturn = false) {
        if (!preserveOverviewReturn) {
            state.returnToOverviewAfterEdit = false;
        }
        scheduleModal.classList.add('hidden');
        scheduleModal.classList.remove('flex');
    }

    function syncRecurringFrequencyFields() {
        const freq = recurringFrequencySelect.value;
        recurringWeeklyOpts.classList.toggle('hidden', freq !== 'weekly');
        recurringMonthlyOpts.classList.toggle('hidden', freq !== 'monthly');
    }

    function openSettingsModal() {
        hideCalendarTooltip();
        hideMoreSchedulesTooltip();
        hideAppCustomTooltip();
        recurringErrorMsg.classList.add('hidden');
        syncRecurringFrequencyFields();
        settingsModal.classList.remove('hidden');
        settingsModal.classList.add('flex');
        lucide.createIcons();
        migrateIconTooltipsOnly();
    }

    function closeSettingsModal() {
        settingsModal.classList.add('hidden');
        settingsModal.classList.remove('flex');
    }

    function openRecurringSummaryModal() {
        hideCalendarTooltip();
        hideMoreSchedulesTooltip();
        hideAppCustomTooltip();
        renderRecurringSummaryModal();
        recurringSummaryModal.classList.remove('hidden');
        recurringSummaryModal.classList.add('flex');
    }

    function closeRecurringSummaryModal() {
        recurringSummaryModal.classList.add('hidden');
        recurringSummaryModal.classList.remove('flex');
    }

    function openOverviewModal() {
        hideCalendarTooltip();
        hideMoreSchedulesTooltip();
        hideAppCustomTooltip();
        state.returnToOverviewAfterEdit = false;
        renderIntegratedOverview();
        overviewModal.classList.remove('hidden');
        overviewModal.classList.add('flex');
        lucide.createIcons();
        migrateIconTooltipsOnly();
    }

    function closeOverviewModal(keepReturnFlag = false) {
        if (!keepReturnFlag) {
            state.returnToOverviewAfterEdit = false;
        }
        overviewModal.classList.add('hidden');
        overviewModal.classList.remove('flex');
    }

    // 전역 앱 API 노출 (하위 모듈에서 호출)
    window.DayFlowApp = {
        renderAll,
        loadDayData,
        openAddModal,
        openEditModal,
        closeModal,
        openOverviewModal,
        closeOverviewModal
    };

    // ================= 이벤트 리스너 등록 =================
    window.addEventListener('resize', () => {
        if ((isTabletLandscape() || isMidDesktopViewport()) && fullscreenCalMode) {
            selectTabletLandscapeMainView(fullscreenCalMode);
        }
        renderAll();
    });

    wideCalTabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const nextTab = btn.dataset.wideCalTab;
            if (nextTab !== 'week' && nextTab !== 'month') return;
            wideCalendarTab = nextTab;
            renderAll();
        });
    });

    wideCalPrevBtn?.addEventListener('click', async () => {
        if (wideCalendarTab === 'month') {
            state.currentDate.setMonth(state.currentDate.getMonth() - 1);
        } else {
            state.currentDate.setDate(state.currentDate.getDate() - 7);
        }
        await loadDayData(state.currentDate);
    });

    wideCalNextBtn?.addEventListener('click', async () => {
        if (wideCalendarTab === 'month') {
            state.currentDate.setMonth(state.currentDate.getMonth() + 1);
        } else {
            state.currentDate.setDate(state.currentDate.getDate() + 7);
        }
        await loadDayData(state.currentDate);
    });

    openAlwaysMemoModalBtn?.addEventListener('click', openAlwaysMemoModal);
    closeAlwaysMemoModalBtn?.addEventListener('click', closeAlwaysMemoModal);
    alwaysMemoModal?.addEventListener('click', (e) => {
        if (e.target === alwaysMemoModal) closeAlwaysMemoModal();
    });
    addAlwaysMemoBtn?.addEventListener('click', () => {
        const newMemo = {
            id: `amemo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            content: '',
            expanded: true,
            isEditing: true
        };
        alwaysMemoItems.unshift(newMemo);
        renderAlwaysMemoList();
        lucide.createIcons();
        migrateIconTooltipsOnly();
    });

    openPersonalMemoModalBtn?.addEventListener('click', openPersonalMemoModal);
    closePersonalMemoModalBtn?.addEventListener('click', closePersonalMemoModal);
    personalMemoModal?.addEventListener('click', (e) => {
        if (e.target === personalMemoModal) closePersonalMemoModal();
    });

    tabletLandscapeHomeBtn?.addEventListener('click', () => {
        goToTabletLandscapeHome();
    });

    topCalBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetMode = btn.dataset.topCal;
            if (isTabletLandscape() || isMidDesktopViewport()) {
                if (state.currentView === targetMode) {
                    goToTabletLandscapeHome();
                } else {
                    selectTabletLandscapeMainView(targetMode);
                }
                return;
            }
            if (fullscreenCalMode === targetMode) {
                setFullscreenCalendar(null);
            } else {
                setFullscreenCalendar(targetMode);
            }
        });
    });

    closeFullscreenCalBtn?.addEventListener('click', () => {
        setFullscreenCalendar(null);
    });

    fullscreenCalAddBtn?.addEventListener('click', () => {
        openAddModal('09:00', '10:00');
    });

    zoomOutBtn?.addEventListener('click', () => {
        adjustFontScale(-FONT_SCALE_STEP);
    });

    zoomInBtn?.addEventListener('click', () => {
        adjustFontScale(FONT_SCALE_STEP);
    });

    goalSheetTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            activeGoalTab = tab.dataset.goalTab || 'today';
            syncGoalTabUi();
        });
    });

    mobilePaneBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const pane = btn.dataset.mobilePane;
            const detailView = btn.dataset.mobileDetailView || null;
            setMobilePane(pane, detailView);
        });
    });

    openRecurringSummaryBtn.addEventListener('click', openRecurringSummaryModal);
    closeRecurringSummaryBtn.addEventListener('click', closeRecurringSummaryModal);
    recurringSummaryModal.addEventListener('click', (e) => {
        if (e.target === recurringSummaryModal) closeRecurringSummaryModal();
    });

    closePostponeModalBtn?.addEventListener('click', closePostponeRecurringModal);
    cancelPostponeModalBtn?.addEventListener('click', closePostponeRecurringModal);
    postponeRecurringModal?.addEventListener('click', (e) => {
        if (e.target === postponeRecurringModal) closePostponeRecurringModal();
    });

    postponeRecurringForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!pendingPostponeRule) return;

        const sourceDateKey = postponeSourceDateInput.value;
        const targetDateKey = postponeTargetDateInput.value;

        if (!sourceDateKey || !targetDateKey) {
            postponeErrorMsg.textContent = '미루기 전 날짜와 미룰 날짜를 모두 선택해주세요.';
            postponeErrorMsg.classList.remove('hidden');
            return;
        }

        if (sourceDateKey === targetDateKey) {
            postponeErrorMsg.textContent = '미룰 날짜는 기존 날짜와 다른 날짜로 선택해주세요.';
            postponeErrorMsg.classList.remove('hidden');
            return;
        }

        postponeErrorMsg.classList.add('hidden');
        const ruleToMove = pendingPostponeRule;
        await postponeRecurringOccurrence(ruleToMove, sourceDateKey, targetDateKey);

        const targetRule = state.recurringRules.find(r => r.id === ruleToMove.id);
        if (targetRule) {
            if (!Array.isArray(targetRule.postponedEntries)) {
                targetRule.postponedEntries = [];
            }
            targetRule.postponedEntries = targetRule.postponedEntries.filter(entry => entry.sourceDate !== sourceDateKey);
            targetRule.postponedEntries.push({
                sourceDate: sourceDateKey,
                targetDate: targetDateKey
            });
            targetRule.lastPostponedTo = targetDateKey;
            await DayFlowDB.saveRecurringRules(state.recurringRules);
        }

        closePostponeRecurringModal();
        renderRecurringSummaryModal();
        await loadDayData(state.currentDate);
        showToast(`"${ruleToMove.title}" 일정이 ${targetDateKey}로 미뤄졌습니다.`);
    });

    openSettingsModalBtn.addEventListener('click', openSettingsModal);
    closeSettingsModalBtn.addEventListener('click', closeSettingsModal);
    settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) closeSettingsModal();
    });

    recurringFrequencySelect.addEventListener('change', syncRecurringFrequencyFields);

    // 주기적 일정 등록 폼 제출
    recurringScheduleForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = recurringTitleInput.value.trim();
        const frequency = recurringFrequencySelect.value;
        const category = recurringCategorySelect.value;
        const weekday = Number(recurringWeekdaySelect.value);
        const dayOfMonth = Number(recurringDayOfMonthSelect.value);
        const monthlyFallback = recurringMonthlyFallbackSelect.value || 'prev_workday';
        const start = recurringStartSelect.value;
        const end = recurringEndSelect.value;
        const note = recurringNoteInput.value.trim();

        if (!title) {
            recurringErrorMsg.textContent = '일정 제목을 입력해주세요.';
            recurringErrorMsg.classList.remove('hidden');
            return;
        }

        if (timeToMinutes(end) <= timeToMinutes(start)) {
            recurringErrorMsg.textContent = '종료 시간은 시작 시간보다 늦어야 합니다.';
            recurringErrorMsg.classList.remove('hidden');
            return;
        }

        recurringErrorMsg.classList.add('hidden');

        const newRule = {
            id: 'rec-rule-' + Date.now(),
            title,
            frequency,
            weekday,
            dayOfMonth,
            monthlyFallback,
            category,
            start,
            end,
            note,
            createdAt: new Date().toISOString()
        };

        state.recurringRules.push(newRule);
        await DayFlowDB.saveRecurringRules(state.recurringRules);
        await applyRecurringRulesToDates(state.currentDate);
        await loadDayData(state.currentDate);

        recurringTitleInput.value = '';
        recurringNoteInput.value = '';
        closeSettingsModal();
        showToast(`주기적 일정(${formatRecurringRuleLabel(newRule)})이 등록되었습니다.`);
    });

    closeMoreTooltipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        hideMoreSchedulesTooltip();
    });

    document.addEventListener('click', (e) => {
        if (!moreSchedulesTooltip.classList.contains('hidden') && !moreSchedulesTooltip.contains(e.target)) {
            hideMoreSchedulesTooltip();
        }
    });

    allDayTimeBtn.addEventListener('click', () => {
        scheduleStartSelect.value = CONSTANTS.ALL_DAY_START;
        scheduleEndSelect.value = CONSTANTS.ALL_DAY_END;
        modalErrorMsg.classList.add('hidden');
        syncAllDayButtonState();
    });

    scheduleStartSelect.addEventListener('change', syncAllDayButtonState);
    scheduleEndSelect.addEventListener('change', syncAllDayButtonState);

    toggleRangeBtn.addEventListener('click', () => {
        if (!state.isDateRangeMode) {
            const startVal = scheduleDateInput.value || getDateKey(state.currentDate);
            setDateRangeMode(true, startVal, startVal);
        } else {
            setDateRangeMode(false, scheduleStartDateInput.value || scheduleDateInput.value);
        }
    });

    prevPeriodBtn.addEventListener('click', async () => {
        if (isScheduleManageActive() || state.currentView === 'day') {
            state.currentDate.setDate(state.currentDate.getDate() - 1);
        } else if (state.currentView === 'week') {
            state.currentDate.setDate(state.currentDate.getDate() - 7);
        } else {
            state.currentDate.setMonth(state.currentDate.getMonth() - 1);
        }
        await loadDayData(state.currentDate);
    });

    nextPeriodBtn.addEventListener('click', async () => {
        if (isScheduleManageActive() || state.currentView === 'day') {
            state.currentDate.setDate(state.currentDate.getDate() + 1);
        } else if (state.currentView === 'week') {
            state.currentDate.setDate(state.currentDate.getDate() + 7);
        } else {
            state.currentDate.setMonth(state.currentDate.getMonth() + 1);
        }
        await loadDayData(state.currentDate);
    });

    todayBtn.addEventListener('click', async () => {
        state.currentDate = new Date();
        await loadDayData(state.currentDate);
    });

    datePickerInput.addEventListener('change', async (e) => {
        if (!e.target.value) return;
        const [y, m, d] = e.target.value.split('-').map(Number);
        state.currentDate = new Date(y, m - 1, d);
        await loadDayData(state.currentDate);
    });

    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            state.currentFilter = btn.dataset.filter;
            filterBtns.forEach(b => {
                b.classList.remove('bg-white', 'text-slate-800', 'shadow-2xs');
                b.classList.add('text-slate-600');
            });
            btn.classList.add('bg-white', 'text-slate-800', 'shadow-2xs');
            btn.classList.remove('text-slate-600');
            renderAll();
        });
    });

    weekTopGoalForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = weekTopGoalInput.value.trim();
        if (!text) return;

        state.weeklyGoals.push({
            id: 'week-' + Date.now(),
            text,
            completed: false
        });

        weekTopGoalInput.value = '';
        saveWeeklyGoals();
        renderAllGoalViews();
        showToast('주간 목표가 추가되었습니다.');
    });

    monthTopGoalForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = monthTopGoalInput.value.trim();
        if (!text) return;

        state.monthlyGoals.push({
            id: 'month-' + Date.now(),
            text,
            completed: false
        });

        monthTopGoalInput.value = '';
        saveMonthlyGoals();
        renderAllGoalViews();
        showToast('월간 목표가 추가되었습니다.');
    });

    // 설정 모달 내 JSON 백업
    modalExportJsonBtn.addEventListener('click', async () => {
        await DayFlowDB.hydrateCaches();

        const exportObj = {
            daily: Object.fromEntries(state.dailyCache.entries()),
            weekly: Object.fromEntries(state.weeklyCache.entries()),
            monthly: Object.fromEntries(state.monthlyCache.entries()),
            recurring: [...state.recurringRules],
            alwaysMemo: alwaysMemoItems.map(({ id, content }) => ({ id, content })),
            personalMemo: state.personalMemoText
        };

        const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `dayflow_backup_${getDateKey(new Date())}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('전체 데이터가 백업되었습니다.');
    });

    // 설정 모달 내 JSON 복원
    modalImportJsonInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (ev) => {
            try {
                const parsed = JSON.parse(ev.target.result);
                if (
                    parsed.daily ||
                    parsed.weekly ||
                    parsed.monthly ||
                    parsed.recurring ||
                    Array.isArray(parsed.alwaysMemo) ||
                    typeof parsed.alwaysMemo === 'string' ||
                    typeof parsed.personalMemo === 'string'
                ) {
                    await DayFlowDB.bulkImport(
                        parsed.daily || {},
                        parsed.weekly || {},
                        parsed.monthly || {},
                        Array.isArray(parsed.recurring) ? parsed.recurring : null
                    );
                    if (Array.isArray(parsed.alwaysMemo) || typeof parsed.alwaysMemo === 'string') {
                        alwaysMemoItems = normalizeAlwaysMemos(parsed.alwaysMemo);
                        await DayFlowDB.setMeta(
                            ALWAYS_MEMO_META_KEY,
                            alwaysMemoItems.map(({ id, content }) => ({ id, content }))
                        );
                        syncAlwaysMemoUi();
                    }
                    if (typeof parsed.personalMemo === 'string') {
                        state.personalMemoText = parsed.personalMemo;
                        await DayFlowDB.setMeta(CONSTANTS.PERSONAL_MEMO_META_KEY, state.personalMemoText);
                    }
                } else {
                    await DayFlowDB.bulkImport(parsed, {}, {}, null);
                }
                await loadDayData(state.currentDate);
                closeSettingsModal();
                showToast('백업 데이터가 복원되었습니다.');
            } catch (err) {
                showToast('올바른 JSON 백업 파일이 아닙니다.');
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    });

    viewModeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const nextView = btn.dataset.view;
            if (isTabletLandscape() || isMidDesktopViewport()) {
                selectTabletLandscapeMainView(nextView);
                return;
            }
            state.currentView = nextView;
            viewModeBtns.forEach(b => {
                b.classList.remove('bg-white', 'text-indigo-600', 'font-bold', 'shadow-2xs');
                b.classList.add('text-slate-600', 'font-semibold');
            });
            btn.classList.add('bg-white', 'text-indigo-600', 'font-bold', 'shadow-2xs');
            btn.classList.remove('text-slate-600', 'font-semibold');
            renderAll();
        });
    });

    openAddModalBtn.addEventListener('click', () => openAddModal('09:00', '10:00'));
    closeModalBtn.addEventListener('click', () => closeModal(false));
    cancelModalBtn.addEventListener('click', () => closeModal(false));
    scheduleModal.addEventListener('click', (e) => {
        if (e.target === scheduleModal) closeModal(false);
    });

    openOverviewModalBtn.addEventListener('click', openOverviewModal);
    closeOverviewModalBtn.addEventListener('click', () => closeOverviewModal(false));
    overviewModal.addEventListener('click', (e) => {
        if (e.target === overviewModal) closeOverviewModal(false);
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (!moreSchedulesTooltip.classList.contains('hidden')) {
                hideMoreSchedulesTooltip();
            } else if (!alwaysMemoModal?.classList.contains('hidden')) {
                closeAlwaysMemoModal();
            } else if (!pcMemoPwModal.classList.contains('hidden')) {
                closePcMemoPasswordModal();
            } else if (!personalMemoModal?.classList.contains('hidden')) {
                closePersonalMemoModal();
            } else if (!postponeRecurringModal.classList.contains('hidden')) {
                closePostponeRecurringModal();
            } else if (!scheduleModal.classList.contains('hidden')) {
                closeModal(false);
            } else if (!settingsModal.classList.contains('hidden')) {
                closeSettingsModal();
            } else if (!recurringSummaryModal.classList.contains('hidden')) {
                closeRecurringSummaryModal();
            } else if (!overviewModal.classList.contains('hidden')) {
                closeOverviewModal(false);
            } else if (fullscreenCalMode) {
                setFullscreenCalendar(null);
            }
        }
    });

    timelineCanvas.addEventListener('click', (e) => {
        if (e.target !== timelineCanvas && e.target !== scheduleBlocksContainer) return;
        const rect = timelineCanvas.getBoundingClientRect();
        const offsetY = e.clientY - rect.top;
        const clickedHours = CONSTANTS.START_HOUR + (offsetY / CONSTANTS.PIXELS_PER_HOUR);
        const snappedMins = Math.floor((clickedHours * 60) / 30) * 30;
        const clampedStartMins = Math.max(CONSTANTS.START_HOUR * 60, Math.min(23 * 60, snappedMins));
        const endMins = Math.min(23 * 60 + 59, clampedStartMins + 60);
        openAddModal(minutesToTime(clampedStartMins), minutesToTime(endMins));
    });

    // 일정 저장 (신규 추가 시 해당 날짜의 할 일 목록에도 함께 추가)
    scheduleForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = scheduleIdInput.value;
        const existingGroupId = scheduleGroupIdInput.value;
        const originalDateKey = scheduleOriginalDateInput.value || getDateKey(state.currentDate);
        const title = scheduleTitleInput.value.trim();
        const category = document.querySelector('input[name="schedule-category"]:checked').value;
        const start = scheduleStartSelect.value;
        const end = scheduleEndSelect.value;
        const note = scheduleNoteInput.value.trim();

        if (!title) {
            modalErrorMsg.textContent = '일정 제목을 입력해주세요.';
            modalErrorMsg.classList.remove('hidden');
            return;
        }

        if (timeToMinutes(end) <= timeToMinutes(start)) {
            modalErrorMsg.textContent = '종료 시간은 시작 시간보다 늦어야 합니다.';
            modalErrorMsg.classList.remove('hidden');
            return;
        }

        let startDateKey = scheduleDateInput.value || getDateKey(state.currentDate);
        let endDateKey = startDateKey;

        if (state.isDateRangeMode) {
            startDateKey = scheduleStartDateInput.value;
            endDateKey = scheduleEndDateInput.value || startDateKey;
            if (!startDateKey || !endDateKey) {
                modalErrorMsg.textContent = '시작 날짜와 종료 날짜를 모두 입력해주세요.';
                modalErrorMsg.classList.remove('hidden');
                return;
            }
            if (endDateKey < startDateKey) {
                modalErrorMsg.textContent = '종료 날짜는 시작 날짜보다 빠를 수 없습니다.';
                modalErrorMsg.classList.remove('hidden');
                return;
            }
        }

        const shouldReopenOverview = state.returnToOverviewAfterEdit;
        const targetKeys = enumerateDateKeys(startDateKey, endDateKey);
        const isMultiDay = targetKeys.length > 1;
        const newGroupId = isMultiDay ? (existingGroupId || ('grp-' + Date.now())) : null;
        let preservedTodoId = null;

        if (id) {
            if (existingGroupId) {
                const prevGroupKeys = findGroupDateKeys(existingGroupId);
                for (const k of prevGroupKeys) {
                    const dData = normalizeDayData(readDayDataByKey(k));
                    dData.schedules = dData.schedules.filter(s => s.groupId !== existingGroupId);
                    await DayFlowDB.putDaily(k, dData);
                }
            } else {
                const origData = normalizeDayData(readDayDataByKey(originalDateKey));
                const prevSch = origData.schedules.find(s => s.id === id);
                if (prevSch && prevSch.todoId) {
                    preservedTodoId = prevSch.todoId;
                }
                origData.schedules = origData.schedules.filter(s => s.id !== id);
                await DayFlowDB.putDaily(originalDateKey, origData);
            }
        }

        for (let i = 0; i < targetKeys.length; i++) {
            const k = targetKeys[i];
            const dData = normalizeDayData(readDayDataByKey(k));
            const itemId = (i === 0 && id && !existingGroupId)
                ? id
                : `sch-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;

            let linkedTodoIdForDay = null;

            if (!id) {
                const newTodoId = `todo-sch-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`;
                linkedTodoIdForDay = newTodoId;
                dData.todos.push({
                    id: newTodoId,
                    text: title,
                    category,
                    completed: false,
                    scheduleId: itemId,
                    start,
                    end
                });
            } else if (i === 0 && preservedTodoId) {
                linkedTodoIdForDay = preservedTodoId;
                const linkedTodo = dData.todos.find(t => t.id === preservedTodoId);
                if (linkedTodo) {
                    linkedTodo.text = title;
                    linkedTodo.category = category;
                    linkedTodo.scheduleId = itemId;
                    linkedTodo.start = start;
                    linkedTodo.end = end;
                }
            }

            dData.schedules.push({
                id: itemId,
                groupId: newGroupId,
                todoId: linkedTodoIdForDay,
                title,
                category,
                start,
                end,
                note,
                completed: false
            });

            await DayFlowDB.putDaily(k, dData);
        }

        showToast(
            id
                ? (isMultiDay ? `기간(${startDateKey} ~ ${endDateKey}) 일정이 수정되었습니다.` : '일정이 수정되었습니다.')
                : (isMultiDay ? `기간(${startDateKey} ~ ${endDateKey}) 일정 및 할 일이 추가되었습니다.` : '새 일정이 추가되고 할 일 목록에도 반영되었습니다.')
        );

        state.currentDate = parseDateKey(startDateKey);
        await loadDayData(state.currentDate);
        closeModal(true);

        if (shouldReopenOverview) {
            openOverviewModal();
        }
    });

    // 일정 삭제
    deleteScheduleBtn.addEventListener('click', async () => {
        const id = scheduleIdInput.value;
        const existingGroupId = scheduleGroupIdInput.value;
        const targetDateKey = scheduleOriginalDateInput.value || scheduleDateInput.value || getDateKey(state.currentDate);
        const shouldReopenOverview = state.returnToOverviewAfterEdit;

        if (id) {
            if (existingGroupId) {
                const groupKeys = findGroupDateKeys(existingGroupId);
                for (const k of groupKeys) {
                    const dData = normalizeDayData(readDayDataByKey(k));
                    dData.schedules = dData.schedules.filter(s => s.groupId !== existingGroupId);
                    await DayFlowDB.putDaily(k, dData);
                }
            } else {
                const targetData = normalizeDayData(readDayDataByKey(targetDateKey));
                const targetSch = targetData.schedules.find(s => s.id === id);
                if (targetSch && targetSch.todoId) {
                    const linkedTodo = targetData.todos.find(t => t.id === targetSch.todoId);
                    if (linkedTodo) {
                        linkedTodo.scheduleId = null;
                        linkedTodo.start = '';
                        linkedTodo.end = '';
                    }
                }
                targetData.schedules = targetData.schedules.filter(s => s.id !== id);
                await DayFlowDB.putDaily(targetDateKey, targetData);
            }
            await loadDayData(state.currentDate);
            closeModal(true);
            showToast(existingGroupId ? '기간 일정이 모두 삭제되었습니다.' : '일정이 삭제되었습니다.');

            if (shouldReopenOverview) {
                openOverviewModal();
            }
        }
    });

    // 투두 추가 폼
    todoForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = todoInput.value.trim();
        if (!text) return;

        state.dayData.todos.push({
            id: 'todo-' + Date.now(),
            text,
            category: todoCategorySelect.value,
            completed: false,
            scheduleId: null,
            start: '',
            end: ''
        });

        todoInput.value = '';
        saveDayData();
        renderTodos();
        lucide.createIcons();
        migrateIconTooltipsOnly();
    });

    // 투두 시간대별 정렬 버튼 클릭
    todoSortBtn?.addEventListener('click', () => {
        sortTodosByTimeSlot();
    });

    // 핵심 목표 슬롯 클릭 시 연결된 할 일 완료 상태 토글
    priorityRows.forEach((rowEl, idx) => {
        rowEl.addEventListener('click', () => {
            const slot = normalizePrioritySlot(state.dayData.priorities?.[idx]);
            const linkedTodo = findLinkedTodoForSlot(slot);
            if (!linkedTodo) return;

            linkedTodo.completed = !linkedTodo.completed;
            if (linkedTodo.scheduleId) {
                const sch = state.dayData.schedules.find(s => s.id === linkedTodo.scheduleId);
                if (sch) sch.completed = linkedTodo.completed;
            }
            saveDayData();
            renderAll();
            showToast(linkedTodo.completed ? '핵심 목표와 연결된 할 일을 완료 처리했습니다.' : '핵심 목표와 연결된 할 일 완료를 해제했습니다.');
        });
    });

    // 핵심 목표 개별 삭제 버튼
    clearPriorityBtns.forEach((btn, idx) => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!Array.isArray(state.dayData.priorities)) state.dayData.priorities = [];
            state.dayData.priorities[idx] = { text: '', todoId: null };
            saveDayData();
            renderPrioritiesAndMemo();
            showToast(`핵심 목표 ${idx + 1}번이 해제되었습니다.`);
        });
    });

    // 하루 회고 메모 자동 저장 및 세로 높이 자동 조절
    let memoSaveTimer;
    dailyMemo.addEventListener('input', () => {
        state.dayData.memo = dailyMemo.value;
        syncAutoExpandableMemoHeights();
        clearTimeout(memoSaveTimer);
        memoSaveTimer = setTimeout(() => {
            saveDayData();
        }, 400);
    });

    // PC 개인 메모 비밀번호 버튼 클릭
    pcPersonalMemoLockBtn?.addEventListener('click', async () => {
        const isHidden = personalMemoBody.classList.contains('hidden');
        if (!isHidden) {
            hidePersonalMemoBody();
            return;
        }
        await openPcMemoPasswordModal(false);
    });

    closePcMemoPwBtn?.addEventListener('click', closePcMemoPasswordModal);
    cancelPcMemoPwBtn?.addEventListener('click', closePcMemoPasswordModal);
    pcMemoPwModal?.addEventListener('click', (e) => {
        if (e.target === pcMemoPwModal) closePcMemoPasswordModal();
    });

    resetPcMemoPwBtn?.addEventListener('click', async () => {
        await openPcMemoPasswordModal(true);
    });

    pcMemoPwForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const enteredPw = pcMemoPwInput.value;

        if (!enteredPw || enteredPw.trim().length < 4) {
            pcMemoPwError.textContent = '비밀번호는 4자 이상 입력해주세요.';
            pcMemoPwError.classList.remove('hidden');
            return;
        }

        const enteredHash = await hashPasswordText(enteredPw);

        if (pcMemoPwMode === 'setup') {
            await DayFlowDB.setMeta(PC_MEMO_PASSWORD_META_KEY, enteredHash);
            closePcMemoPasswordModal();
            revealPersonalMemoBody();
            showToast('PC 개인 메모 비밀번호가 설정되었습니다.');
            return;
        }

        const savedHash = await DayFlowDB.getMeta(PC_MEMO_PASSWORD_META_KEY);
        if (enteredHash !== savedHash) {
            pcMemoPwError.textContent = '비밀번호가 일치하지 않습니다.';
            pcMemoPwError.classList.remove('hidden');
            pcMemoPwInput.focus();
            pcMemoPwInput.select();
            return;
        }

        closePcMemoPasswordModal();
        revealPersonalMemoBody();
        showToast('개인 메모 잠금이 해제되었습니다.');
    });

    // 개인 메모 보기/숨기기 토글 (열 때 Face ID / Touch ID 생체 인증 적용)
    togglePersonalMemoBtn.addEventListener('click', async () => {
        const isHidden = personalMemoBody.classList.contains('hidden');
        if (isHidden) {
            try {
                const verified = await verifyPersonalMemoBiometric();
                if (!verified) {
                    showToast('생체 인증이 취소되었거나 실패했습니다.');
                    return;
                }
            } catch (err) {
                console.warn('Biometric auth error:', err);
                showToast('생체 인증을 완료할 수 없습니다.');
                return;
            }

            revealPersonalMemoBody();
        } else {
            hidePersonalMemoBody();
        }
    });

    // 개인 메모 자동 저장 및 세로 높이 자동 조절
    let personalMemoSaveTimer;
    personalMemo.addEventListener('input', () => {
        state.personalMemoText = personalMemo.value;
        syncAutoExpandableMemoHeights();
        clearTimeout(personalMemoSaveTimer);
        personalMemoSaveTimer = setTimeout(() => {
            DayFlowDB.setMeta(CONSTANTS.PERSONAL_MEMO_META_KEY, state.personalMemoText);
        }, 400);
    });

    // 일정 상세 메모 입력 시 세로 높이 자동 조절
    scheduleNoteInput.addEventListener('input', () => {
        syncAutoExpandableMemoHeights();
    });

    // 초기화 실행
    migrateIconTooltipsOnly();
    setMobilePane('manage');
    initTimeControls();
    await initializeDatabaseAndSampleData();
    const savedAlwaysMemo = await DayFlowDB.getMeta(ALWAYS_MEMO_META_KEY);
    alwaysMemoItems = normalizeAlwaysMemos(savedAlwaysMemo);
    syncAlwaysMemoUi();
    await loadSavedFontScales();
    applyFontScaleForViewport();
    const movedTodosCount = await carryOverUncompletedTodos(new Date());
    await loadDayData(state.currentDate);
    syncAutoExpandableMemoHeights();
    if (movedTodosCount > 0) {
        showToast(`미완료된 할 일 ${movedTodosCount}건이 다음 날로 자동 이월되었습니다.`);
    }
    if (!supabaseClient) {
        showToast('Supabase 키 미입력 상태로 로컬 캐시 모드로 실행 중입니다.');
    }

    // 현재 시간선 갱신 및 자정 넘어갈 때 자동 이월 체크
    let lastCheckedDateKey = getDateKey(new Date());
    setInterval(async () => {
        updateCurrentTimeIndicator();
        const nowKey = getDateKey(new Date());
        if (nowKey !== lastCheckedDateKey) {
            lastCheckedDateKey = nowKey;
            const count = await carryOverUncompletedTodos(new Date());
            if (count > 0) {
                await loadDayData(state.currentDate);
                showToast(`미완료된 할 일 ${count}건이 다음 날로 자동 이월되었습니다.`);
            }
        }
    }, 60000);
});
