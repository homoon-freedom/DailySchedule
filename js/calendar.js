/**
 * js/calendar.js
 * 일간 타임라인, 주간 달력, 월간 달력 및 선택 날짜 기준 일·주·월 통합 모달 렌더링
 */
(function (global) {
    'use strict';

    const { CONSTANTS, state } = global.DayFlowConfig;
    const {
        getDateKey,
        getMonthKey,
        enumerateDateKeys,
        getWeekDays,
        getISOWeekKey,
        getWeekNumberOfMonth,
        formatKoreanDate,
        formatShortDate,
        isToday,
        timeToMinutes,
        showToast,
        escapeHtml
    } = global.DayFlowUtils;
    const {
        readDayDataByKey,
        saveDayData,
        saveWeeklyGoals,
        saveMonthlyGoals
    } = global.DayFlowStorage;

    const calendarHoverTooltip = document.getElementById('calendar-hover-tooltip');
    const tooltipCategoryDot = document.getElementById('tooltip-category-dot');
    const tooltipCategoryLabel = document.getElementById('tooltip-category-label');
    const tooltipTimeRange = document.getElementById('tooltip-time-range');
    const tooltipTitle = document.getElementById('tooltip-title');
    const tooltipNote = document.getElementById('tooltip-note');

    const moreSchedulesTooltip = document.getElementById('more-schedules-tooltip');
    const moreTooltipDateTitle = document.getElementById('more-tooltip-date-title');
    const moreTooltipItems = document.getElementById('more-tooltip-items');

    let editingWeekGoalId = null;
    let editingMonthGoalId = null;

    function getSchedulesForDateKey(dateKey) {
        const raw = readDayDataByKey(dateKey);
        const list = Array.isArray(raw?.schedules) ? raw.schedules : [];
        return list
            .filter(sch => state.currentFilter === 'all' || sch.category === state.currentFilter)
            .slice()
            .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
    }

    function getWeeklyGoalsForDate(date) {
        const weekKey = getISOWeekKey(date);
        if (weekKey === getISOWeekKey(state.currentDate)) {
            return Array.isArray(state.weeklyGoals) ? state.weeklyGoals : [];
        }
        return state.weeklyCache.has(weekKey) ? state.weeklyCache.get(weekKey) : [];
    }

    function getMonthlyGoalsForDate(date) {
        const monthKey = getMonthKey(date);
        if (monthKey === getMonthKey(state.currentDate)) {
            return Array.isArray(state.monthlyGoals) ? state.monthlyGoals : [];
        }
        return state.monthlyCache.has(monthKey) ? state.monthlyCache.get(monthKey) : [];
    }

    function positionHoverTooltip(clientX, clientY) {
        if (!calendarHoverTooltip) return;
        const pad = 14;
        const rect = calendarHoverTooltip.getBoundingClientRect();
        let left = clientX + 14;
        let top = clientY + 14;

        if (left + rect.width > window.innerWidth - pad) {
            left = Math.max(pad, clientX - rect.width - 14);
        }
        if (top + rect.height > window.innerHeight - pad) {
            top = Math.max(pad, clientY - rect.height - 14);
        }

        calendarHoverTooltip.style.left = `${left}px`;
        calendarHoverTooltip.style.top = `${top}px`;
    }

    function showCalendarTooltip(sch, clientX, clientY) {
        if (!calendarHoverTooltip || !sch) return;
        const isWork = sch.category === 'work';

        tooltipCategoryDot.className = `w-2 h-2 rounded-full shrink-0 ${isWork ? 'bg-indigo-400' : 'bg-emerald-400'}`;
        tooltipCategoryLabel.className = `text-[10px] font-bold ${isWork ? 'text-indigo-300' : 'text-emerald-300'}`;
        tooltipCategoryLabel.textContent = isWork ? '업무' : '개인';
        tooltipTimeRange.textContent = `${sch.start} ~ ${sch.end}`;
        tooltipTitle.textContent = sch.title || '(제목 없음)';

        if (sch.note && sch.note.trim()) {
            tooltipNote.textContent = sch.note.trim();
            tooltipNote.classList.remove('hidden');
        } else {
            tooltipNote.textContent = '';
            tooltipNote.classList.add('hidden');
        }

        calendarHoverTooltip.classList.remove('hidden');
        positionHoverTooltip(clientX, clientY);
    }

    function hideCalendarTooltip() {
        if (calendarHoverTooltip) {
            calendarHoverTooltip.classList.add('hidden');
        }
    }

    function hideMoreSchedulesTooltip() {
        if (moreSchedulesTooltip) {
            moreSchedulesTooltip.classList.add('hidden');
        }
    }

    function openMoreSchedulesTooltip(dateObj, schedules, anchorEl) {
        if (!moreSchedulesTooltip || !moreTooltipItems || !moreTooltipDateTitle) return;
        hideCalendarTooltip();

        const dateKey = getDateKey(dateObj);
        moreTooltipDateTitle.textContent = `${formatShortDate(dateObj)} 전체 일정 (${schedules.length}건)`;
        moreTooltipItems.innerHTML = '';

        schedules.forEach(sch => {
            const isWork = sch.category === 'work';
            const row = document.createElement('div');
            row.className = `rounded-lg px-2.5 py-2 border cursor-pointer transition-colors ${
                isWork
                    ? 'bg-indigo-950/70 border-indigo-500/40 hover:bg-indigo-900/80'
                    : 'bg-emerald-950/70 border-emerald-500/40 hover:bg-emerald-900/80'
            }`;

            row.innerHTML = `
                <div class="flex items-center justify-between gap-1.5 mb-0.5">
                    <span class="text-[9.5px] font-bold px-1.5 py-0.2 rounded ${
                        isWork ? 'bg-indigo-500/30 text-indigo-200' : 'bg-emerald-500/30 text-emerald-200'
                    }">${isWork ? '업무' : '개인'}</span>
                    <span class="text-[10px] font-semibold text-slate-300">${escapeHtml(sch.start)} ~ ${escapeHtml(sch.end)}</span>
                </div>
                <div class="text-[11px] font-bold text-white leading-snug break-words">${escapeHtml(sch.title)}</div>
                ${sch.note ? `<div class="text-[10px] text-slate-300 mt-0.5 leading-snug break-words">${escapeHtml(sch.note)}</div>` : ''}
            `;

            row.addEventListener('click', (e) => {
                e.stopPropagation();
                hideMoreSchedulesTooltip();
                global.DayFlowApp.openEditModal(sch, dateKey, false);
            });

            moreTooltipItems.appendChild(row);
        });

        moreSchedulesTooltip.classList.remove('hidden');

        const rect = anchorEl.getBoundingClientRect();
        const tooltipWidth = Math.min(290, window.innerWidth - 24);
        const tooltipHeight = Math.min(300, moreSchedulesTooltip.offsetHeight || 220);
        const pad = 12;

        let left = rect.left;
        if (left + tooltipWidth > window.innerWidth - pad) {
            left = window.innerWidth - tooltipWidth - pad;
        }
        left = Math.max(pad, left);

        let top = rect.bottom + 6;
        if (top + tooltipHeight > window.innerHeight - pad) {
            top = Math.max(pad, rect.top - tooltipHeight - 6);
        }

        moreSchedulesTooltip.style.left = `${left}px`;
        moreSchedulesTooltip.style.top = `${top}px`;
        global.lucide.createIcons();
    }

    function createGoalListItem(goal, scope) {
        const li = document.createElement('li');
        li.className = `flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border transition-all ${
            goal.completed
                ? 'bg-slate-50/70 border-slate-100 text-slate-400'
                : 'bg-white border-slate-200/80 hover:border-slate-300 shadow-2xs'
        }`;

        const isEditing = (scope === 'week' && editingWeekGoalId === goal.id) ||
            (scope === 'month' && editingMonthGoalId === goal.id);

        const left = document.createElement('div');
        left.className = 'flex items-center gap-2 min-w-0 flex-1';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = Boolean(goal.completed);
        checkbox.className = 'w-3.5 h-3.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500 cursor-pointer shrink-0';
        checkbox.addEventListener('change', () => {
            goal.completed = !goal.completed;
            if (scope === 'week') saveWeeklyGoals();
            else saveMonthlyGoals();
            renderAllGoalViews();
        });

        left.appendChild(checkbox);

        if (isEditing) {
            const input = document.createElement('input');
            input.type = 'text';
            input.value = goal.text;
            input.className = 'flex-1 min-w-0 bg-violet-50/60 border border-violet-300 rounded-lg px-2 py-0.5 text-xs font-medium text-slate-800 focus:outline-none';

            const commitEdit = () => {
                const nextText = input.value.trim();
                if (nextText) {
                    goal.text = nextText;
                    if (scope === 'week') saveWeeklyGoals();
                    else saveMonthlyGoals();
                }
                editingWeekGoalId = null;
                editingMonthGoalId = null;
                renderAllGoalViews();
            };

            input.addEventListener('blur', commitEdit);
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    commitEdit();
                } else if (e.key === 'Escape') {
                    editingWeekGoalId = null;
                    editingMonthGoalId = null;
                    renderAllGoalViews();
                }
            });

            left.appendChild(input);
            setTimeout(() => {
                input.focus();
                input.select();
            }, 20);
        } else {
            const span = document.createElement('span');
            span.className = `text-xs truncate cursor-pointer ${
                goal.completed ? 'text-slate-400 font-normal' : 'text-slate-700 font-medium'
            }`;
            span.textContent = goal.text;
            span.title = '클릭하여 수정';
            span.addEventListener('click', () => {
                if (scope === 'week') editingWeekGoalId = goal.id;
                else editingMonthGoalId = goal.id;
                renderAllGoalViews();
            });
            left.appendChild(span);
        }

        const actions = document.createElement('div');
        actions.className = 'flex items-center gap-0.5 shrink-0';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'p-1 rounded-md text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 transition-colors';
        editBtn.title = '수정';
        editBtn.innerHTML = `<i data-lucide="pencil" class="w-3 h-3"></i>`;
        editBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (scope === 'week') editingWeekGoalId = goal.id;
            else editingMonthGoalId = goal.id;
            renderAllGoalViews();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'p-1 rounded-md text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors';
        delBtn.title = '삭제';
        delBtn.innerHTML = `<i data-lucide="trash-2" class="w-3 h-3"></i>`;
        delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (scope === 'week') {
                state.weeklyGoals = state.weeklyGoals.filter(item => item.id !== goal.id);
                saveWeeklyGoals();
            } else {
                state.monthlyGoals = state.monthlyGoals.filter(item => item.id !== goal.id);
                saveMonthlyGoals();
            }
            renderAllGoalViews();
            showToast('목표가 삭제되었습니다.');
        });

        actions.appendChild(editBtn);
        actions.appendChild(delBtn);

        li.appendChild(left);
        li.appendChild(actions);
        return li;
    }

    function renderGoalListInto(listEl, emptyEl, goals, scope) {
        if (!listEl) return;
        listEl.innerHTML = '';

        if (!Array.isArray(goals) || goals.length === 0) {
            if (emptyEl) emptyEl.classList.remove('hidden');
            return;
        }
        if (emptyEl) emptyEl.classList.add('hidden');

        goals.forEach(goal => {
            listEl.appendChild(createGoalListItem(goal, scope));
        });
    }

    function renderAllGoalViews() {
        const weekNum = getWeekNumberOfMonth(state.currentDate);
        const isoWeek = getISOWeekKey(state.currentDate).split('-')[1] || '';
        const weekLabel = `${state.currentDate.getMonth() + 1}월 ${weekNum}주차 (${isoWeek})`;
        const monthLabel = `${state.currentDate.getFullYear()}년 ${state.currentDate.getMonth() + 1}월`;

        const weekTopBadge = document.getElementById('week-top-goal-badge');
        const monthTopBadge = document.getElementById('month-top-goal-badge');
        if (weekTopBadge) weekTopBadge.textContent = weekLabel;
        if (monthTopBadge) monthTopBadge.textContent = monthLabel;

        renderGoalListInto(
            document.getElementById('week-top-goals-list'),
            document.getElementById('week-top-goals-empty'),
            state.weeklyGoals,
            'week'
        );
        renderGoalListInto(
            document.getElementById('month-top-goals-list'),
            document.getElementById('month-top-goals-empty'),
            state.monthlyGoals,
            'month'
        );

        renderGoalListInto(
            document.getElementById('panel-week-goals-list'),
            document.getElementById('panel-week-goals-empty'),
            state.weeklyGoals,
            'week'
        );
        renderGoalListInto(
            document.getElementById('panel-month-goals-list'),
            document.getElementById('panel-month-goals-empty'),
            state.monthlyGoals,
            'month'
        );

        global.lucide.createIcons();
    }

    function getOverlapColumns(schedules) {
        const sorted = schedules.slice().sort((a, b) => {
            const diff = timeToMinutes(a.start) - timeToMinutes(b.start);
            if (diff !== 0) return diff;
            return timeToMinutes(b.end) - timeToMinutes(a.end);
        });

        const colEndMinutes = [];
        const placements = [];

        sorted.forEach(sch => {
            const sMin = timeToMinutes(sch.start);
            const eMin = Math.max(sMin + 15, timeToMinutes(sch.end));

            let colIdx = colEndMinutes.findIndex(endMin => endMin <= sMin);
            if (colIdx === -1) {
                colIdx = colEndMinutes.length;
                colEndMinutes.push(eMin);
            } else {
                colEndMinutes[colIdx] = eMin;
            }

            placements.push({ sch, colIdx });
        });

        const totalCols = Math.max(1, colEndMinutes.length);
        return placements.map(p => ({ ...p, totalCols }));
    }

    function renderTimelineInto(containerEl, targetDate = state.currentDate) {
        if (!containerEl) return;
        containerEl.innerHTML = '';
        const dateKey = getDateKey(targetDate);

        const filtered = state.dayData.schedules.filter(sch => {
            if (state.currentFilter === 'all') return true;
            return sch.category === state.currentFilter;
        });

        const placedItems = getOverlapColumns(filtered);

        placedItems.forEach(({ sch, colIdx, totalCols }) => {
            const startMin = timeToMinutes(sch.start);
            const endMin = timeToMinutes(sch.end);
            const clampedStart = Math.max(CONSTANTS.START_HOUR * 60, startMin);
            const clampedEnd = Math.min(CONSTANTS.END_HOUR * 60, Math.max(clampedStart + 15, endMin));

            const topPx = ((clampedStart - CONSTANTS.START_HOUR * 60) / 60) * CONSTANTS.PIXELS_PER_HOUR;
            const heightPx = Math.max(20, ((clampedEnd - clampedStart) / 60) * CONSTANTS.PIXELS_PER_HOUR);

            const widthPercent = 100 / totalCols;
            const leftPercent = colIdx * widthPercent;

            const isWork = sch.category === 'work';
            const block = document.createElement('div');

            block.className = `schedule-block absolute rounded-xl px-2.5 py-1.5 border shadow-2xs cursor-pointer select-none overflow-hidden flex flex-col justify-between ${
                isWork
                    ? 'bg-indigo-50/95 border-indigo-200/90 text-indigo-950 border-l-[3.5px] border-l-indigo-500 hover:bg-indigo-100/90'
                    : 'bg-emerald-50/95 border-emerald-200/90 text-emerald-950 border-l-[3.5px] border-l-emerald-500 hover:bg-emerald-100/90'
            }`;

            block.style.top = `${topPx + 1}px`;
            block.style.height = `${Math.max(18, heightPx - 2)}px`;
            block.style.left = `calc(${leftPercent}% + 3px)`;
            block.style.width = `calc(${widthPercent}% - 6px)`;

            const isShort = heightPx < 44;

            block.innerHTML = `
                <div class="flex items-start justify-between gap-1.5 min-w-0">
                    <div class="flex items-center gap-1.5 min-w-0">
                        <input type="checkbox" ${sch.completed ? 'checked' : ''} class="sch-complete-checkbox w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0">
                        <span class="text-xs truncate ${
                            sch.completed
                                ? 'text-slate-400 font-normal'
                                : (isWork ? 'text-indigo-950 font-bold' : 'text-emerald-950 font-bold')
                        }">${escapeHtml(sch.title)}</span>
                    </div>
                    <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                        isWork ? 'bg-indigo-600 text-white' : 'bg-emerald-600 text-white'
                    }">${sch.start} - ${sch.end}</span>
                </div>
                ${(!isShort && sch.note) ? `<p class="text-[10.5px] truncate mt-0.5 ${sch.completed ? 'text-slate-400' : 'text-slate-600'}">${escapeHtml(sch.note)}</p>` : ''}
            `;

            const cb = block.querySelector('.sch-complete-checkbox');
            cb.addEventListener('click', (e) => {
                e.stopPropagation();
            });
            cb.addEventListener('change', (e) => {
                e.stopPropagation();
                sch.completed = cb.checked;
                if (sch.todoId && Array.isArray(state.dayData.todos)) {
                    const linkedTodo = state.dayData.todos.find(t => t.id === sch.todoId);
                    if (linkedTodo) linkedTodo.completed = sch.completed;
                }
                saveDayData();
                global.DayFlowApp.renderAll();
            });

            block.addEventListener('click', (e) => {
                e.stopPropagation();
                global.DayFlowApp.openEditModal(sch, dateKey, false);
            });

            containerEl.appendChild(block);
        });
    }

    function renderTimeline() {
        renderTimelineInto(document.getElementById('schedule-blocks-container'), state.currentDate);
    }

    function buildWeekBlockElement(weekStartDate, isCurrentWeek, containerClass = 'bg-white rounded-2xl border border-slate-200/90 p-3 shadow-2xs') {
        const days = [];
        for (let i = 0; i < 7; i++) {
            days.push(new Date(weekStartDate.getFullYear(), weekStartDate.getMonth(), weekStartDate.getDate() + i));
        }

        const isoWeek = getISOWeekKey(days[0]).split('-')[1] || '';
        const monthOfWeek = days[3].getMonth() + 1;
        const weekOfMonth = getWeekNumberOfMonth(days[3]);
        const rangeLabel = `${days[0].getMonth() + 1}/${days[0].getDate()} ~ ${days[6].getMonth() + 1}/${days[6].getDate()}`;

        let weekScheduleCount = 0;
        days.forEach(d => {
            weekScheduleCount += getSchedulesForDateKey(getDateKey(d)).length;
        });

        const weekBlock = document.createElement('div');
        weekBlock.className = containerClass;

        const weekHeader = document.createElement('div');
        weekHeader.className = 'flex items-center justify-between gap-2 mb-2.5 pb-2 border-b border-slate-100';

        const statusBadgeHtml = isCurrentWeek
            ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">이번 주</span>`
            : '';

        weekHeader.innerHTML = `
            <div class="flex items-center gap-2 flex-wrap">
                ${statusBadgeHtml}
                <span class="text-xs font-bold text-slate-800">${monthOfWeek}월 ${weekOfMonth}주차 (${isoWeek})</span>
                <span class="text-[11px] text-slate-400 font-medium">(${rangeLabel})</span>
            </div>
            <span class="text-[10.5px] font-semibold text-slate-500">일정 ${weekScheduleCount}건</span>
        `;
        weekBlock.appendChild(weekHeader);

        const weekDaysGrid = document.createElement('div');
        weekDaysGrid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2';

        const dayNames = ['일', '월', '화', '수', '목', '금', '토'];

        days.forEach(d => {
            const dKey = getDateKey(d);
            const daySchedules = getSchedulesForDateKey(dKey);
            const isSelectedDay = dKey === getDateKey(state.currentDate);
            const isTodayDay = isToday(d);
            const dow = d.getDay();

            const cell = document.createElement('div');
            cell.className = `rounded-xl border p-2 min-h-[128px] flex flex-col transition-all cursor-pointer ${
                isSelectedDay
                    ? 'bg-indigo-50/45 border-indigo-400 ring-1 ring-indigo-300'
                    : 'bg-slate-50/50 border-slate-200/80 hover:border-slate-300 hover:bg-white'
            }`;

            const topBar = document.createElement('div');
            topBar.className = 'flex items-center justify-between gap-1 mb-1.5';

            const dateBtn = document.createElement('button');
            dateBtn.type = 'button';
            dateBtn.className = 'flex items-center gap-1 text-left group/date';

            const dowColor = dow === 0 ? 'text-rose-500' : (dow === 6 ? 'text-indigo-600' : 'text-slate-500');
            dateBtn.innerHTML = `
                <span class="text-[11px] font-bold ${dowColor}">${dayNames[dow]}</span>
                <span class="text-xs font-bold px-1.5 py-0.5 rounded-md ${
                    isTodayDay
                        ? 'bg-indigo-600 text-white'
                        : (isSelectedDay ? 'bg-indigo-100 text-indigo-800' : 'text-slate-700 group-hover/date:bg-slate-200/70')
                }">${d.getDate()}</span>
            `;
            dateBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                state.currentDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
                await global.DayFlowApp.loadDayData(state.currentDate);
            });

            const addBtn = document.createElement('button');
            addBtn.type = 'button';
            addBtn.className = 'p-0.5 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors';
            addBtn.title = `${d.getMonth() + 1}/${d.getDate()} 일정 추가`;
            addBtn.innerHTML = `<i data-lucide="plus" class="w-3 h-3"></i>`;
            addBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                global.DayFlowApp.openAddModal('09:00', '10:00', dKey);
            });

            topBar.appendChild(dateBtn);
            topBar.appendChild(addBtn);
            cell.appendChild(topBar);

            const listWrap = document.createElement('div');
            listWrap.className = 'space-y-1 flex-1';

            if (daySchedules.length === 0) {
                const emptyHint = document.createElement('div');
                emptyHint.className = 'h-full min-h-[76px] flex items-center justify-center text-[10px] text-slate-300 select-none';
                emptyHint.textContent = '일정 없음';
                listWrap.appendChild(emptyHint);
            } else {
                const maxPreview = 2;
                daySchedules.slice(0, maxPreview).forEach(sch => {
                    const isWork = sch.category === 'work';
                    const chip = document.createElement('div');
                    chip.className = `rounded-lg px-1.5 py-1 border text-[10px] leading-tight cursor-pointer transition-colors ${
                        isWork
                            ? 'bg-indigo-50/90 border-indigo-200/80 text-indigo-950 hover:bg-indigo-100'
                            : 'bg-emerald-50/90 border-emerald-200/80 text-emerald-950 hover:bg-emerald-100'
                    }`;
                    chip.innerHTML = `
                        <div class="font-bold truncate ${sch.completed ? 'text-slate-400 font-normal' : ''}">${sch.start} ${escapeHtml(sch.title)}</div>
                    `;
                    chip.addEventListener('mouseenter', (e) => {
                        showCalendarTooltip(sch, e.clientX, e.clientY);
                    });
                    chip.addEventListener('mousemove', (e) => {
                        positionHoverTooltip(e.clientX, e.clientY);
                    });
                    chip.addEventListener('mouseleave', () => {
                        hideCalendarTooltip();
                    });
                    chip.addEventListener('click', (e) => {
                        e.stopPropagation();
                        hideCalendarTooltip();
                        global.DayFlowApp.openEditModal(sch, dKey, false);
                    });
                    listWrap.appendChild(chip);
                });

                if (daySchedules.length > maxPreview) {
                    const moreBtn = document.createElement('button');
                    moreBtn.type = 'button';
                    moreBtn.className = 'w-full text-left text-[10px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline px-1 pt-0.5 cursor-pointer';
                    moreBtn.textContent = `+${daySchedules.length - maxPreview}개 더보기`;
                    moreBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        openMoreSchedulesTooltip(d, daySchedules, moreBtn);
                    });
                    listWrap.appendChild(moreBtn);
                }
            }

            cell.appendChild(listWrap);

            cell.addEventListener('click', async () => {
                state.currentDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
                await global.DayFlowApp.loadDayData(state.currentDate);
            });

            weekDaysGrid.appendChild(cell);
        });

        weekBlock.appendChild(weekDaysGrid);
        return weekBlock;
    }

    function renderWeeklyCalendarInto(gridEl, targetDate = state.currentDate) {
        if (!gridEl) return;
        gridEl.innerHTML = '';

        const currentWeekDays = getWeekDays(targetDate);
        const thisWeekMonday = currentWeekDays[0];
        const thisIsoWeekKey = getISOWeekKey(new Date());

        gridEl.appendChild(
            buildWeekBlockElement(thisWeekMonday, getISOWeekKey(thisWeekMonday) === thisIsoWeekKey)
        );
    }

    function renderWeeklyCalendar() {
        renderWeeklyCalendarInto(document.getElementById('weekly-calendar-grid'), state.currentDate);
    }

    function renderMonthlyCalendarInto(gridEl, targetDate = state.currentDate) {
        if (!gridEl) return;
        gridEl.innerHTML = '';

        const year = targetDate.getFullYear();
        const month = targetDate.getMonth();

        const firstDayOfMonth = new Date(year, month, 1);
        const lastDayOfMonth = new Date(year, month + 1, 0);

        const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
        const totalCells = startOffset + lastDayOfMonth.getDate() <= 35 ? 35 : 42;
        const gridStartDate = new Date(year, month, 1 - startOffset);

        const selectedKey = getDateKey(state.currentDate);

        for (let i = 0; i < totalCells; i++) {
            const cellDate = new Date(gridStartDate.getFullYear(), gridStartDate.getMonth(), gridStartDate.getDate() + i);
            const dKey = getDateKey(cellDate);
            const isCurrentMonth = cellDate.getMonth() === month;
            const isSelected = dKey === selectedKey;
            const isTodayCell = isToday(cellDate);
            const dow = cellDate.getDay();
            const daySchedules = getSchedulesForDateKey(dKey);

            const cell = document.createElement('div');
            cell.className = `rounded-xl border p-1.5 sm:p-2 min-h-[108px] sm:min-h-[124px] flex flex-col transition-all cursor-pointer ${
                isSelected
                    ? 'bg-indigo-50/55 border-indigo-400 ring-1 ring-indigo-300'
                    : (isCurrentMonth
                        ? 'bg-white border-slate-200/80 hover:border-slate-300'
                        : 'bg-slate-50/60 border-slate-100 text-slate-400')
            }`;

            const header = document.createElement('div');
            header.className = 'flex items-center justify-between gap-1 mb-1';

            const numClass = isTodayCell
                ? 'bg-indigo-600 text-white font-bold px-1.5 py-0.5 rounded-md'
                : (!isCurrentMonth
                    ? 'text-slate-400 font-medium'
                    : (dow === 0 ? 'text-rose-500 font-bold' : (dow === 6 ? 'text-indigo-600 font-bold' : 'text-slate-700 font-bold')));

            const dayNumEl = document.createElement('span');
            dayNumEl.className = `text-[11px] leading-none ${numClass}`;
            dayNumEl.textContent = String(cellDate.getDate());

            const addBtn = document.createElement('button');
            addBtn.type = 'button';
            addBtn.className = 'p-0.5 rounded-md text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 transition-colors';
            addBtn.title = `${cellDate.getMonth() + 1}/${cellDate.getDate()} 일정 추가`;
            addBtn.innerHTML = `<i data-lucide="plus" class="w-3 h-3"></i>`;
            addBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                global.DayFlowApp.openAddModal('09:00', '10:00', dKey);
            });

            header.appendChild(dayNumEl);
            header.appendChild(addBtn);
            cell.appendChild(header);

            const itemsWrap = document.createElement('div');
            itemsWrap.className = 'space-y-1 flex-1 min-w-0';

            const maxItems = 1;
            daySchedules.slice(0, maxItems).forEach(sch => {
                const isWork = sch.category === 'work';
                const itemEl = document.createElement('div');
                itemEl.className = `rounded px-1.5 py-0.5 text-[10px] font-semibold truncate cursor-pointer border ${
                    isWork
                        ? 'bg-indigo-50 border-indigo-200/70 text-indigo-900 hover:bg-indigo-100'
                        : 'bg-emerald-50 border-emerald-200/70 text-emerald-900 hover:bg-emerald-100'
                } ${sch.completed ? 'text-slate-400 font-normal' : ''}`;
                itemEl.textContent = `${sch.start} ${sch.title}`;

                itemEl.addEventListener('mouseenter', (e) => {
                    showCalendarTooltip(sch, e.clientX, e.clientY);
                });
                itemEl.addEventListener('mousemove', (e) => {
                    positionHoverTooltip(e.clientX, e.clientY);
                });
                itemEl.addEventListener('mouseleave', () => {
                    hideCalendarTooltip();
                });
                itemEl.addEventListener('click', (e) => {
                    e.stopPropagation();
                    hideCalendarTooltip();
                    global.DayFlowApp.openEditModal(sch, dKey, false);
                });

                itemsWrap.appendChild(itemEl);
            });

            if (daySchedules.length > maxItems) {
                const moreBtn = document.createElement('button');
                moreBtn.type = 'button';
                moreBtn.className = 'w-full text-left text-[9.5px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline px-1 cursor-pointer';
                moreBtn.textContent = `+${daySchedules.length - maxItems}개 더보기`;
                moreBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openMoreSchedulesTooltip(cellDate, daySchedules, moreBtn);
                });
                itemsWrap.appendChild(moreBtn);
            }

            cell.appendChild(itemsWrap);

            cell.addEventListener('click', async () => {
                state.currentDate = new Date(cellDate.getFullYear(), cellDate.getMonth(), cellDate.getDate());
                await global.DayFlowApp.loadDayData(state.currentDate);
            });

            gridEl.appendChild(cell);
        }
    }

    function renderMonthlyCalendar() {
        renderMonthlyCalendarInto(document.getElementById('monthly-calendar-grid'), state.currentDate);
    }

    function renderIntegratedOverview() {
        const anchorDate = state.currentDate;
        const anchorKey = getDateKey(anchorDate);
        const weekKey = getISOWeekKey(anchorDate);
        const monthKey = getMonthKey(anchorDate);

        const anchorBadge = document.getElementById('overview-anchor-badge');
        const dayTitle = document.getElementById('overview-day-title');
        const weekTitle = document.getElementById('overview-week-title');
        const monthTitle = document.getElementById('overview-month-title');

        if (anchorBadge) anchorBadge.textContent = `기준일: ${formatKoreanDate(anchorDate)}`;
        if (dayTitle) dayTitle.textContent = `그날의 일정 (${formatShortDate(anchorDate)})`;
        if (weekTitle) weekTitle.textContent = `그 주의 주요 목표 (${weekKey})`;
        if (monthTitle) monthTitle.textContent = `그 달의 주요 목표 (${anchorDate.getMonth() + 1}월)`;

        const daySchedules = getSchedulesForDateKey(anchorKey);
        const weekGoals = getWeeklyGoalsForDate(anchorDate);
        const monthGoals = getMonthlyGoalsForDate(anchorDate);

        const dayCountEl = document.getElementById('overview-day-count');
        const weekCountEl = document.getElementById('overview-week-count');
        const monthCountEl = document.getElementById('overview-month-count');

        if (dayCountEl) dayCountEl.textContent = `${daySchedules.length}건`;
        if (weekCountEl) weekCountEl.textContent = `${weekGoals.length}건`;
        if (monthCountEl) monthCountEl.textContent = `${monthGoals.length}건`;

        const dayListEl = document.getElementById('overview-day-list');
        if (dayListEl) {
            dayListEl.innerHTML = '';
            if (daySchedules.length === 0) {
                dayListEl.innerHTML = `<div class="py-8 text-center text-xs text-slate-400">선택한 날짜에 등록된 일정이 없습니다.</div>`;
            } else {
                daySchedules.forEach(sch => {
                    const isWork = sch.category === 'work';
                    const card = document.createElement('div');
                    card.className = `p-2.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                        isWork
                            ? 'bg-indigo-50/60 border-indigo-100 hover:bg-indigo-50'
                            : 'bg-emerald-50/60 border-emerald-100 hover:bg-emerald-50'
                    }`;
                    card.innerHTML = `
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5 mb-0.5">
                                <span class="text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                    isWork ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'
                                }">${isWork ? '업무' : '개인'}</span>
                                <span class="text-[10.5px] font-semibold text-slate-500">${sch.start} ~ ${sch.end}</span>
                            </div>
                            <div class="text-xs font-bold truncate ${sch.completed ? 'text-slate-400 font-normal' : 'text-slate-800'}">${escapeHtml(sch.title)}</div>
                            ${sch.note ? `<p class="text-[10.5px] text-slate-500 truncate mt-0.5">${escapeHtml(sch.note)}</p>` : ''}
                        </div>
                        <i data-lucide="chevron-right" class="w-3.5 h-3.5 text-slate-400 shrink-0"></i>
                    `;
                    card.addEventListener('click', () => {
                        global.DayFlowApp.closeOverviewModal(true);
                        global.DayFlowApp.openEditModal(sch, anchorKey, true);
                    });
                    dayListEl.appendChild(card);
                });
            }
        }

        const renderOverviewGoalColumn = (listEl, goals, emptyMsg, onToggle) => {
            if (!listEl) return;
            listEl.innerHTML = '';
            if (!Array.isArray(goals) || goals.length === 0) {
                listEl.innerHTML = `<div class="py-8 text-center text-xs text-slate-400">${emptyMsg}</div>`;
                return;
            }
            goals.forEach(g => {
                const row = document.createElement('div');
                row.className = 'p-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 flex items-center gap-2';
                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.checked = Boolean(g.completed);
                cb.className = 'w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0';
                cb.addEventListener('change', () => {
                    g.completed = !g.completed;
                    onToggle();
                    renderIntegratedOverview();
                    renderAllGoalViews();
                });

                const txt = document.createElement('span');
                txt.className = `text-xs flex-1 break-words ${g.completed ? 'text-slate-400 font-normal' : 'text-slate-700 font-medium'}`;
                txt.textContent = g.text;

                row.appendChild(cb);
                row.appendChild(txt);
                listEl.appendChild(row);
            });
        };

        renderOverviewGoalColumn(
            document.getElementById('overview-week-list'),
            weekGoals,
            '해당 주에 등록된 주간 목표가 없습니다.',
            () => {
                state.weeklyCache.set(weekKey, [...weekGoals]);
                if (weekKey === getISOWeekKey(state.currentDate)) {
                    state.weeklyGoals = [...weekGoals];
                }
                saveWeeklyGoals();
            }
        );

        renderOverviewGoalColumn(
            document.getElementById('overview-month-list'),
            monthGoals,
            '해당 월에 등록된 월간 목표가 없습니다.',
            () => {
                state.monthlyCache.set(monthKey, [...monthGoals]);
                if (monthKey === getMonthKey(state.currentDate)) {
                    state.monthlyGoals = [...monthGoals];
                }
                saveMonthlyGoals();
            }
        );

        global.lucide.createIcons();
    }

    function updateCurrentTimeIndicator() {
        const lineEl = document.getElementById('current-time-line');
        const badgeEl = document.getElementById('current-time-badge');
        if (!lineEl || !badgeEl) return;

        if (!isToday(state.currentDate)) {
            lineEl.classList.add('hidden');
            return;
        }

        const now = new Date();
        const currentMins = now.getHours() * 60 + now.getMinutes();
        const startMins = CONSTANTS.START_HOUR * 60;
        const endMins = CONSTANTS.END_HOUR * 60;

        if (currentMins < startMins || currentMins > endMins) {
            lineEl.classList.add('hidden');
            return;
        }

        const topPx = ((currentMins - startMins) / 60) * CONSTANTS.PIXELS_PER_HOUR;
        lineEl.style.top = `${topPx}px`;
        badgeEl.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        lineEl.classList.remove('hidden');
    }

    global.DayFlowCalendar = {
        showCalendarTooltip,
        positionHoverTooltip,
        hideCalendarTooltip,
        hideMoreSchedulesTooltip,
        renderAllGoalViews,
        renderTimeline,
        renderWeeklyCalendar,
        renderMonthlyCalendar,
        renderIntegratedOverview,
        updateCurrentTimeIndicator
    };
})(window);
