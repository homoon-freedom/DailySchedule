/**
 * js/calendar.js
 * 일간 타임라인, 주간 달력, 월간 달력, 주간/월간 목표, 통합 보기 및 툴팁 렌더링
 */
(function (global) {
    'use strict';

    const { CONSTANTS, state } = global.DayFlowConfig;
    const {
        getDateKey,
        getMonthKey,
        getWeekDays,
        getISOWeekKey,
        getWeekDisplayLabel,
        getMonthDisplayLabel,
        formatKoreanDate,
        formatShortDate,
        isToday,
        timeToMinutes,
        minutesToTime,
        showToast,
        escapeHtml
    } = global.DayFlowUtils;
    const {
        readDayDataByKey,
        saveDayData,
        saveWeeklyGoals,
        saveMonthlyGoals
    } = global.DayFlowStorage;

    function positionHoverTooltip(clientX, clientY) {
        const tooltip = document.getElementById('calendar-hover-tooltip');
        if (!tooltip || tooltip.classList.contains('hidden')) return;
        const pad = 12;
        const rect = tooltip.getBoundingClientRect();
        let left = clientX + 14;
        let top = clientY + 14;

        if (left + rect.width > window.innerWidth - pad) {
            left = Math.max(pad, clientX - rect.width - 14);
        }
        if (top + rect.height > window.innerHeight - pad) {
            top = Math.max(pad, clientY - rect.height - 14);
        }

        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
    }

    function showCalendarTooltip(item, e) {
        const tooltip = document.getElementById('calendar-hover-tooltip');
        if (!tooltip) return;
        const isWork = item.category === 'work';
        document.getElementById('tooltip-category-dot').className = `w-2 h-2 rounded-full shrink-0 ${isWork ? 'bg-indigo-400' : 'bg-emerald-400'}`;
        const labelEl = document.getElementById('tooltip-category-label');
        labelEl.className = `text-[10px] font-bold ${isWork ? 'text-indigo-300' : 'text-emerald-300'}`;
        labelEl.textContent = isWork ? '업무' : '개인';
        document.getElementById('tooltip-time-range').textContent = `${item.start} ~ ${item.end}`;
        document.getElementById('tooltip-title').textContent = item.title;

        const noteEl = document.getElementById('tooltip-note');
        if (item.note && item.note.trim()) {
            noteEl.textContent = item.note.trim();
            noteEl.classList.remove('hidden');
        } else {
            noteEl.textContent = '';
            noteEl.classList.add('hidden');
        }

        tooltip.classList.remove('hidden');
        positionHoverTooltip(e.clientX, e.clientY);
    }

    function hideCalendarTooltip() {
        const tooltip = document.getElementById('calendar-hover-tooltip');
        if (tooltip) tooltip.classList.add('hidden');
    }

    function hideMoreSchedulesTooltip() {
        const moreTooltip = document.getElementById('more-schedules-tooltip');
        if (moreTooltip) moreTooltip.classList.add('hidden');
    }

    function showMoreSchedulesTooltip(anchorEl, schedules, dateObj, dateKey) {
        const moreTooltip = document.getElementById('more-schedules-tooltip');
        if (!moreTooltip) return;
        hideCalendarTooltip();

        document.getElementById('more-tooltip-date-title').textContent = `${formatShortDate(dateObj)} 전체 일정 (${schedules.length}건)`;
        const itemsContainer = document.getElementById('more-tooltip-items');
        itemsContainer.innerHTML = '';

        schedules.forEach(item => {
            const isWork = item.category === 'work';
            const row = document.createElement('button');
            row.type = 'button';
            row.className = `w-full text-left p-2 rounded-lg border transition-colors flex flex-col gap-0.5 ${
                isWork
                    ? 'bg-indigo-950/60 border-indigo-700/60 hover:bg-indigo-900/70'
                    : 'bg-emerald-950/60 border-emerald-700/60 hover:bg-emerald-900/70'
            }`;
            row.innerHTML = `
                <div class="flex items-center justify-between gap-1.5 text-[10px]">
                    <span class="font-bold ${isWork ? 'text-indigo-300' : 'text-emerald-300'}">${isWork ? '업무' : '개인'}</span>
                    <span class="font-semibold text-slate-300">${item.start} ~ ${item.end}</span>
                </div>
                <div class="text-[11px] font-bold truncate ${item.completed ? 'text-slate-400' : 'text-white'}">${escapeHtml(item.title)}</div>
                ${item.note && item.note.trim() ? `<div class="text-[10px] text-slate-300 truncate">${escapeHtml(item.note.trim())}</div>` : ''}
            `;

            row.addEventListener('click', (e) => {
                e.stopPropagation();
                hideMoreSchedulesTooltip();
                state.currentDate = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
                global.DayFlowApp.loadDayData(state.currentDate);
                global.DayFlowApp.openEditModal(item, dateKey, false);
            });

            itemsContainer.appendChild(row);
        });

        moreTooltip.classList.remove('hidden');
        lucide.createIcons();

        const pad = 12;
        const rect = anchorEl.getBoundingClientRect();
        const tipRect = moreTooltip.getBoundingClientRect();
        let left = rect.left;
        let top = rect.bottom + 6;

        if (left + tipRect.width > window.innerWidth - pad) {
            left = Math.max(pad, window.innerWidth - tipRect.width - pad);
        }
        if (top + tipRect.height > window.innerHeight - pad) {
            top = Math.max(pad, rect.top - tipRect.height - 6);
        }

        moreTooltip.style.left = `${left}px`;
        moreTooltip.style.top = `${top}px`;
    }

    function bindCalendarScheduleItemEvents(el, item, allDaySchedules, dateObj, dateKey) {
        const moreTooltip = document.getElementById('more-schedules-tooltip');
        el.addEventListener('mouseenter', (e) => {
            if (moreTooltip && !moreTooltip.classList.contains('hidden')) return;
            showCalendarTooltip(item, e);
        });
        el.addEventListener('mousemove', (e) => {
            if (moreTooltip && !moreTooltip.classList.contains('hidden')) return;
            positionHoverTooltip(e.clientX, e.clientY);
        });
        el.addEventListener('mouseleave', () => {
            hideCalendarTooltip();
        });
        el.addEventListener('click', (e) => {
            e.stopPropagation();
            hideCalendarTooltip();
            const listToShow = Array.isArray(allDaySchedules) && allDaySchedules.length > 0 ? allDaySchedules : [item];
            showMoreSchedulesTooltip(el, listToShow, dateObj, dateKey);
        });
    }

    function renderGoalListInto(goalsArray, opts) {
        const { listEl, emptyEl, badgeEl, badgeText, save, toastEdited, toastDeleted } = opts;
        if (!listEl || !emptyEl) return;

        if (badgeEl) badgeEl.textContent = badgeText;
        const totalCount = Array.isArray(goalsArray) ? goalsArray.length : 0;

        listEl.innerHTML = '';
        if (!totalCount) {
            emptyEl.classList.remove('hidden');
            return;
        }
        emptyEl.classList.add('hidden');

        goalsArray.forEach(goal => {
            const li = document.createElement('li');
            li.className = `flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border transition-all group min-w-0 ${
                goal.completed
                    ? 'bg-violet-50/40 border-violet-100 text-slate-400'
                    : 'bg-white border-slate-200/80 hover:border-violet-300 shadow-2xs'
            }`;

            li.innerHTML = `
                <div class="flex items-center gap-2 min-w-0 flex-1">
                    <input type="checkbox" ${goal.completed ? 'checked' : ''} class="top-goal-cb w-3.5 h-3.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500 cursor-pointer shrink-0">
                    <span class="top-goal-text text-xs truncate cursor-pointer ${goal.completed ? 'text-slate-400 font-normal' : 'text-slate-700 font-medium'}" title="클릭하여 수정">
                        ${escapeHtml(goal.text)}
                    </span>
                </div>
                <div class="flex items-center gap-0.5 shrink-0">
                    <button type="button" class="edit-top-goal p-0.5 rounded-md text-slate-300 hover:text-violet-600 hover:bg-violet-50 transition-colors opacity-100 sm:opacity-0 sm:group-hover:opacity-100" title="수정">
                        <i data-lucide="pencil" class="w-3 h-3"></i>
                    </button>
                    <button type="button" class="del-top-goal p-0.5 rounded-md text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors opacity-100 sm:opacity-0 sm:group-hover:opacity-100" title="삭제">
                        <i data-lucide="trash-2" class="w-3 h-3"></i>
                    </button>
                </div>
            `;

            li.querySelector('.top-goal-cb').addEventListener('change', () => {
                goal.completed = !goal.completed;
                save();
                global.DayFlowApp.renderAll();
            });

            const startEdit = () => {
                const span = li.querySelector('.top-goal-text');
                if (!span) return;
                const input = document.createElement('input');
                input.type = 'text';
                input.value = goal.text;
                input.className = 'w-full bg-violet-50/70 border border-violet-300 rounded-lg px-2 py-0.5 text-xs text-slate-800 focus:outline-none';
                span.replaceWith(input);
                input.focus();
                input.select();

                let finished = false;
                const commit = () => {
                    if (finished) return;
                    finished = true;
                    const nextVal = input.value.trim();
                    if (nextVal && nextVal !== goal.text) {
                        goal.text = nextVal;
                        save();
                        showToast(toastEdited);
                    }
                    global.DayFlowApp.renderAll();
                };

                input.addEventListener('blur', commit);
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        commit();
                    } else if (e.key === 'Escape') {
                        finished = true;
                        global.DayFlowApp.renderAll();
                    }
                });
            };

            li.querySelector('.top-goal-text').addEventListener('click', startEdit);
            li.querySelector('.edit-top-goal').addEventListener('click', startEdit);

            li.querySelector('.del-top-goal').addEventListener('click', () => {
                const idx = goalsArray.findIndex(g => g.id === goal.id);
                if (idx !== -1) goalsArray.splice(idx, 1);
                save();
                global.DayFlowApp.renderAll();
                showToast(toastDeleted);
            });

            listEl.appendChild(li);
        });
    }

    function renderAllGoalViews() {
        const weekLabel = getWeekDisplayLabel(state.currentDate);
        const monthLabel = getMonthDisplayLabel(state.currentDate);

        renderGoalListInto(state.weeklyGoals, {
            listEl: document.getElementById('week-top-goals-list'),
            emptyEl: document.getElementById('week-top-goals-empty'),
            badgeEl: document.getElementById('week-top-goal-badge'),
            badgeText: weekLabel,
            save: saveWeeklyGoals,
            toastEdited: '주간 목표가 수정되었습니다.',
            toastDeleted: '주간 목표가 삭제되었습니다.'
        });
        renderGoalListInto(state.weeklyGoals, {
            listEl: document.getElementById('panel-week-goals-list'),
            emptyEl: document.getElementById('panel-week-goals-empty'),
            badgeEl: null,
            badgeText: weekLabel,
            save: saveWeeklyGoals,
            toastEdited: '주간 목표가 수정되었습니다.',
            toastDeleted: '주간 목표가 삭제되었습니다.'
        });

        renderGoalListInto(state.monthlyGoals, {
            listEl: document.getElementById('month-top-goals-list'),
            emptyEl: document.getElementById('month-top-goals-empty'),
            badgeEl: document.getElementById('month-top-goal-badge'),
            badgeText: monthLabel,
            save: saveMonthlyGoals,
            toastEdited: '월간 목표가 수정되었습니다.',
            toastDeleted: '월간 목표가 삭제되었습니다.'
        });
        renderGoalListInto(state.monthlyGoals, {
            listEl: document.getElementById('panel-month-goals-list'),
            emptyEl: document.getElementById('panel-month-goals-empty'),
            badgeEl: null,
            badgeText: monthLabel,
            save: saveMonthlyGoals,
            toastEdited: '월간 목표가 수정되었습니다.',
            toastDeleted: '월간 목표가 삭제되었습니다.'
        });

        lucide.createIcons();
    }

    function computeScheduleLayout(schedules) {
        const sorted = [...schedules].sort((a, b) => {
            const startDiff = timeToMinutes(a.start) - timeToMinutes(b.start);
            if (startDiff !== 0) return startDiff;
            return timeToMinutes(b.end) - timeToMinutes(a.end);
        });

        const columns = [];
        sorted.forEach(item => {
            const itemStart = timeToMinutes(item.start);
            let placed = false;
            for (let i = 0; i < columns.length; i++) {
                const lastInCol = columns[i][columns[i].length - 1];
                if (timeToMinutes(lastInCol.end) <= itemStart) {
                    columns[i].push(item);
                    item._col = i;
                    placed = true;
                    break;
                }
            }
            if (!placed) {
                item._col = columns.length;
                columns.push([item]);
            }
        });

        const totalCols = Math.max(columns.length, 1);
        return sorted.map(item => ({
            ...item,
            _totalCols: totalCols
        }));
    }

    function toggleScheduleComplete(id) {
        const target = state.dayData.schedules.find(s => s.id === id);
        if (target) {
            target.completed = !target.completed;
            if (target.todoId) {
                const linkedTodo = state.dayData.todos.find(t => t.id === target.todoId);
                if (linkedTodo) linkedTodo.completed = target.completed;
            }
            saveDayData();
            global.DayFlowApp.renderAll();
        }
    }

    // 화면 높이에 맞춰 일간 타임라인 높이만 조정 (가로 폭 유지)
    function syncDayTimelineHeightToViewport() {
        const scrollArea = document.getElementById('timeline-scroll-area');
        const daySection = document.getElementById('day-calendar-section');
        const toolbar = document.getElementById('calendar-toolbar');
        const timelineInner = document.getElementById('timeline-inner');
        const timelineCanvas = document.getElementById('timeline-canvas');
        const timeLabels = document.getElementById('time-labels');
        if (!scrollArea || !timelineInner || !timelineCanvas || !timeLabels) return;

        const totalHours = CONSTANTS.END_HOUR - CONSTANTS.START_HOUR;
        const sectionHeight = daySection ? daySection.clientHeight : 0;
        const toolbarHeight = toolbar ? toolbar.offsetHeight : 0;
        const availableHeight = sectionHeight > 0
            ? Math.max(576, sectionHeight - toolbarHeight - 4)
            : Math.max(576, Math.floor(window.innerHeight - scrollArea.getBoundingClientRect().top - 24));

        const dynamicPxPerHour = Math.max(32, availableHeight / totalHours);
        const computedTotalHeight = Math.round(dynamicPxPerHour * totalHours);

        CONSTANTS.PIXELS_PER_HOUR = dynamicPxPerHour;
        timelineInner.style.height = `${computedTotalHeight}px`;
        timelineInner.style.minHeight = `${computedTotalHeight}px`;
        timelineCanvas.style.height = `${computedTotalHeight}px`;

        timelineCanvas.style.backgroundSize = `100% ${dynamicPxPerHour}px`;
        timelineCanvas.style.backgroundImage = `
            linear-gradient(to bottom, #e2e8f0 1px, transparent 1px),
            linear-gradient(to bottom, transparent ${Math.max(12, dynamicPxPerHour / 2 - 1)}px, #f1f5f9 ${dynamicPxPerHour / 2}px, transparent ${dynamicPxPerHour / 2 + 1}px)
        `;

        const labelEls = timeLabels.children;
        for (let i = 0; i < labelEls.length; i++) {
            labelEls[i].style.height = `${dynamicPxPerHour}px`;
        }
    }

    function renderTimeline() {
        syncDayTimelineHeightToViewport();

        const scheduleBlocksContainer = document.getElementById('schedule-blocks-container');
        if (!scheduleBlocksContainer) return;
        scheduleBlocksContainer.innerHTML = '';

        const filteredSchedules = state.dayData.schedules.filter(s => {
            if (state.currentFilter === 'all') return true;
            return s.category === state.currentFilter;
        });

        const layoutItems = computeScheduleLayout(filteredSchedules);
        const startBaseMins = CONSTANTS.START_HOUR * 60;

        layoutItems.forEach(item => {
            const startMins = Math.max(timeToMinutes(item.start), startBaseMins);
            const endMins = Math.min(timeToMinutes(item.end), CONSTANTS.END_HOUR * 60);
            if (endMins <= startMins) return;

            const topPx = ((startMins - startBaseMins) / 60) * CONSTANTS.PIXELS_PER_HOUR;
            const heightPx = Math.max(((endMins - startMins) / 60) * CONSTANTS.PIXELS_PER_HOUR, 20);

            const widthPercent = 100 / item._totalCols;
            const leftPercent = item._col * widthPercent;

            const isWork = item.category === 'work';
            const colorClasses = isWork
                ? (item.completed
                    ? 'bg-indigo-50/55 border-indigo-300 text-indigo-900/55'
                    : 'bg-indigo-50/95 border-indigo-500 text-indigo-950 hover:bg-indigo-100/90')
                : (item.completed
                    ? 'bg-emerald-50/55 border-emerald-300 text-emerald-900/55'
                    : 'bg-emerald-50/95 border-emerald-500 text-emerald-950 hover:bg-emerald-100/90');

            const badgeColor = isWork ? 'bg-indigo-600 text-white' : 'bg-emerald-600 text-white';

            const block = document.createElement('div');
            block.className = `absolute rounded-lg border-l-4 px-2 py-0.5 shadow-2xs transition-all cursor-pointer overflow-hidden flex flex-col justify-center group ${colorClasses}`;
            block.style.top = `${topPx + 1}px`;
            block.style.height = `${heightPx - 2}px`;
            block.style.left = `calc(${leftPercent}% + 4px)`;
            block.style.width = `calc(${widthPercent}% - 8px)`;

            const showNote = heightPx >= 36 && item.note;

            block.innerHTML = `
                <div class="flex items-center justify-between gap-1.5 min-w-0">
                    <div class="flex items-center gap-1.5 min-w-0">
                        <button type="button" class="toggle-schedule-check shrink-0 w-3.5 h-3.5 rounded border flex items-center justify-center transition-colors ${
                            item.completed
                                ? (isWork ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-emerald-600 border-emerald-600 text-white')
                                : 'bg-white border-slate-300 hover:border-slate-400'
                        }" title="완료 상태 변경">
                            ${item.completed ? '<i data-lucide="check" class="w-2.5 h-2.5 stroke-[3]"></i>' : ''}
                        </button>
                        <span class="font-bold text-[11px] truncate ${item.completed ? 'opacity-65 font-semibold' : ''}">
                            ${escapeHtml(item.title)}
                        </span>
                    </div>
                    <span class="text-[9.5px] font-semibold px-1.5 py-0.2 rounded shrink-0 ${badgeColor} opacity-90 hidden sm:inline">
                        ${item.start} - ${item.end}
                    </span>
                </div>
                ${showNote ? `<p class="text-[10px] opacity-75 truncate mt-0.5 pl-5">${escapeHtml(item.note)}</p>` : ''}
            `;

            block.querySelector('.toggle-schedule-check').addEventListener('click', (e) => {
                e.stopPropagation();
                toggleScheduleComplete(item.id);
            });

            block.addEventListener('click', (e) => {
                e.stopPropagation();
                global.DayFlowApp.openEditModal(item, null, false);
            });

            scheduleBlocksContainer.appendChild(block);
        });
    }

    function isTabletMode() {
        const w = window.innerWidth;
        const isCoarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        const isIPadUA = /iPad/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
        const isAndroidTablet = /Android/i.test(navigator.userAgent) && !/Mobile/i.test(navigator.userAgent);
        if (isIPadUA || isAndroidTablet) return true;
        if (isCoarsePointer && w >= 768 && w <= 1366) return true;
        return w >= 768 && w < 1024;
    }

    function buildSingleWeekElement(weekAnchorDate, badgeLabel, isHighlightedWeek) {
        const selectedKey = getDateKey(state.currentDate);
        const dayNames = ['월', '화', '수', '목', '금', '토', '일'];
        const weekDays = getWeekDays(weekAnchorDate);
        const weekLabel = getWeekDisplayLabel(weekAnchorDate);
        const rangeStr = `${weekDays[0].getMonth() + 1}/${weekDays[0].getDate()} ~ ${weekDays[6].getMonth() + 1}/${weekDays[6].getDate()}`;

        let weekScheduleCount = 0;
        weekDays.forEach(d => {
            const dData = readDayDataByKey(getDateKey(d));
            weekScheduleCount += dData.schedules.filter(s => state.currentFilter === 'all' || s.category === state.currentFilter).length;
        });

        const weekBlock = document.createElement('div');
        weekBlock.className = `rounded-2xl border p-2.5 transition-all ${
            isHighlightedWeek
                ? 'bg-indigo-50/25 border-indigo-300 ring-1 ring-indigo-300/60'
                : 'bg-white border-slate-200/90'
        }`;

        const headerHtml = `
            <div class="flex flex-wrap items-center justify-between gap-2 mb-2 pb-1.5 border-b border-slate-200/70">
                <div class="flex items-center gap-1.5 flex-wrap">
                    ${badgeLabel ? `
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            isHighlightedWeek
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                        }">
                            ${badgeLabel}
                        </span>
                    ` : ''}
                    <span class="text-xs font-bold text-slate-800">${weekLabel}</span>
                    <span class="text-[10.5px] font-medium text-slate-400">(${rangeStr})</span>
                </div>
                <span class="text-[10.5px] font-semibold text-slate-500">일정 ${weekScheduleCount}건</span>
            </div>
        `;

        const daysGrid = document.createElement('div');
        daysGrid.className = 'grid grid-cols-1 sm:grid-cols-7 gap-1.5';

        weekDays.forEach((d, idx) => {
            const key = getDateKey(d);
            const isSelected = key === selectedKey;
            const isTodayDate = isToday(d);
            const data = readDayDataByKey(key);
            const schedules = data.schedules
                .filter(s => state.currentFilter === 'all' || s.category === state.currentFilter)
                .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

            const card = document.createElement('div');
            card.className = `rounded-xl border p-1.5 flex flex-col min-h-[64px] cursor-pointer transition-all ${
                isSelected
                    ? 'bg-indigo-50/70 border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs'
                    : 'bg-white border-slate-200/90 hover:border-indigo-300'
            }`;

            const isWeekend = idx >= 5;
            const dayTextColor = idx === 6 ? 'text-rose-500' : (idx === 5 ? 'text-indigo-600' : 'text-slate-500');

            card.innerHTML = `
                <div class="flex items-center justify-between pb-1 border-b ${isSelected ? 'border-indigo-200/70' : 'border-slate-100'}">
                    <div class="flex items-center gap-1">
                        <span class="text-[10.5px] font-bold ${dayTextColor}">${dayNames[idx]}</span>
                        <span class="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                            isTodayDate
                                ? 'bg-indigo-600 text-white'
                                : (isSelected ? 'bg-indigo-100 text-indigo-800' : (isWeekend ? 'text-slate-700' : 'text-slate-800'))
                        }">${d.getDate()}</span>
                    </div>
                    <button type="button" class="quick-add-cell-btn p-0.5 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors" title="이 날짜에 일정 추가">
                        <i data-lucide="plus" class="w-3 h-3"></i>
                    </button>
                </div>
                <div class="week-card-items space-y-1 flex-1 mt-1"></div>
            `;

            const itemsContainer = card.querySelector('.week-card-items');
            if (schedules.length === 0) {
                itemsContainer.className = 'flex-1 flex items-center justify-center text-[10px] text-slate-300 py-1';
                itemsContainer.textContent = '일정 없음';
            } else {
                // 주간 달력에서는 일정 1개만 표시
                const visibleItems = schedules.slice(0, 1);
                visibleItems.forEach(item => {
                    const isWork = item.category === 'work';
                    const pillClass = isWork
                        ? 'bg-indigo-50 text-indigo-900 border-indigo-200 hover:bg-indigo-100/80'
                        : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100/80';
                    const dotClass = isWork ? 'bg-indigo-500' : 'bg-emerald-500';

                    const pillEl = document.createElement('div');
                    pillEl.className = `week-schedule-pill px-1.5 py-0.5 rounded-md border text-[10px] leading-tight transition-colors ${pillClass} ${item.completed ? 'opacity-60 text-slate-500' : ''}`;
                    pillEl.innerHTML = `
                        <div class="flex items-center gap-1 font-bold text-[9px] opacity-80">
                            <span class="w-1.5 h-1.5 rounded-full ${dotClass} shrink-0"></span>
                            <span>${item.start}</span>
                        </div>
                        <div class="truncate font-semibold">${escapeHtml(item.title)}</div>
                    `;
                    bindCalendarScheduleItemEvents(pillEl, item, schedules, d, key);
                    itemsContainer.appendChild(pillEl);
                });
                if (schedules.length > 1) {
                    const moreBtn = document.createElement('button');
                    moreBtn.type = 'button';
                    moreBtn.className = 'text-[9.5px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline pl-1 text-left';
                    moreBtn.textContent = `+${schedules.length - 1}개 더보기`;
                    moreBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        showMoreSchedulesTooltip(moreBtn, schedules, d, key);
                    });
                    itemsContainer.appendChild(moreBtn);
                }
            }

            card.addEventListener('click', () => {
                hideMoreSchedulesTooltip();
                state.currentDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
                global.DayFlowApp.loadDayData(state.currentDate);
            });

            card.querySelector('.quick-add-cell-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                hideCalendarTooltip();
                hideMoreSchedulesTooltip();
                state.currentDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
                global.DayFlowApp.loadDayData(state.currentDate);
                global.DayFlowApp.openAddModal('09:00', '10:00', key);
            });

            daysGrid.appendChild(card);
        });

        weekBlock.innerHTML = headerHtml;
        weekBlock.appendChild(daysGrid);
        return weekBlock;
    }

    function renderWeeklyCalendar() {
        const weeklyCalendarGrid = document.getElementById('weekly-calendar-grid');
        if (!weeklyCalendarGrid) return;
        weeklyCalendarGrid.innerHTML = '';

        const anchor = state.currentDate;
        const currentWeekKey = getISOWeekKey(new Date());

        if (isTabletMode()) {
            const offsets = [
                { diffDays: -7, label: '지난주' },
                { diffDays: 0, label: '이번 주' },
                { diffDays: 7, label: '다음 주' }
            ];

            offsets.forEach(({ diffDays, label }) => {
                const weekAnchor = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + diffDays);
                const isThisWeek = getISOWeekKey(weekAnchor) === currentWeekKey;
                weeklyCalendarGrid.appendChild(
                    buildSingleWeekElement(weekAnchor, label, isThisWeek || diffDays === 0)
                );
            });
            return;
        }

        const isCurrentActualWeek = getISOWeekKey(anchor) === currentWeekKey;
        weeklyCalendarGrid.appendChild(
            buildSingleWeekElement(anchor, isCurrentActualWeek ? '이번 주' : '', isCurrentActualWeek)
        );
    }

    function renderMonthlyCalendar() {
        const monthlyCalendarGrid = document.getElementById('monthly-calendar-grid');
        if (!monthlyCalendarGrid) return;
        monthlyCalendarGrid.innerHTML = '';
        const year = state.currentDate.getFullYear();
        const month = state.currentDate.getMonth();
        const selectedKey = getDateKey(state.currentDate);

        const firstDay = new Date(year, month, 1);
        const lastDay = new Date(year, month + 1, 0);
        const startOffset = (firstDay.getDay() + 6) % 7;
        const totalDays = lastDay.getDate();
        const totalCells = Math.ceil((startOffset + totalDays) / 7) * 7;

        for (let cellIdx = 0; cellIdx < totalCells; cellIdx++) {
            const dayNum = cellIdx - startOffset + 1;
            const cellDate = new Date(year, month, dayNum);
            const isCurrentMonth = cellDate.getMonth() === month;
            const key = getDateKey(cellDate);
            const isSelected = key === selectedKey;
            const isTodayDate = isToday(cellDate);
            const weekday = cellIdx % 7;

            const data = readDayDataByKey(key);
            const schedules = data.schedules
                .filter(s => state.currentFilter === 'all' || s.category === state.currentFilter)
                .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

            const cell = document.createElement('div');
            cell.className = `rounded-xl border p-1.5 min-h-[78px] sm:min-h-[88px] flex flex-col cursor-pointer transition-all ${
                isSelected
                    ? 'bg-indigo-50/50 border-indigo-500 ring-2 ring-indigo-500/20'
                    : (isCurrentMonth
                        ? 'bg-white border-slate-200/90 hover:border-indigo-300'
                        : 'bg-slate-50/60 border-slate-100 text-slate-400 hover:border-slate-200')
            }`;

            const dateColor = !isCurrentMonth
                ? 'text-slate-400'
                : (weekday === 6 ? 'text-rose-500' : (weekday === 5 ? 'text-indigo-600' : 'text-slate-700'));

            cell.innerHTML = `
                <div class="flex items-center justify-between gap-1">
                    <span class="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                        isTodayDate
                            ? 'bg-indigo-600 text-white'
                            : (isSelected ? 'bg-indigo-100 text-indigo-800' : dateColor)
                    }">${cellDate.getDate()}</span>
                    <button type="button" class="quick-add-month-cell-btn p-0.5 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors shrink-0" title="이 날짜에 일정 추가" aria-label="이 날짜에 일정 추가">
                        <i data-lucide="plus" class="w-3 h-3"></i>
                    </button>
                </div>
                <div class="month-cell-items space-y-0.5 mt-1 flex-1 overflow-hidden"></div>
            `;

            const itemsContainer = cell.querySelector('.month-cell-items');
            const visibleItems = schedules.slice(0, 1);
            visibleItems.forEach(item => {
                const isWork = item.category === 'work';
                const badgeStyle = isWork
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200/80 hover:bg-indigo-100/80'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100/80';

                const pillEl = document.createElement('div');
                pillEl.className = `month-schedule-pill px-1 py-0.5 rounded border text-[9.5px] leading-tight truncate font-medium transition-colors ${badgeStyle} ${item.completed ? 'opacity-60 text-slate-500' : ''}`;
                pillEl.innerHTML = `<span class="font-bold">${item.start}</span> ${escapeHtml(item.title)}`;
                bindCalendarScheduleItemEvents(pillEl, item, schedules, cellDate, key);
                itemsContainer.appendChild(pillEl);
            });

            if (schedules.length > 1) {
                const moreBtn = document.createElement('button');
                moreBtn.type = 'button';
                moreBtn.className = 'text-[9.5px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline pl-0.5 text-left';
                moreBtn.textContent = `+${schedules.length - 1}개 더보기`;
                moreBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    showMoreSchedulesTooltip(moreBtn, schedules, cellDate, key);
                });
                itemsContainer.appendChild(moreBtn);
            }

            cell.querySelector('.quick-add-month-cell-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                hideCalendarTooltip();
                hideMoreSchedulesTooltip();
                state.currentDate = new Date(cellDate.getFullYear(), cellDate.getMonth(), cellDate.getDate());
                global.DayFlowApp.loadDayData(state.currentDate);
                global.DayFlowApp.openAddModal('09:00', '10:00', key);
            });

            cell.addEventListener('click', () => {
                hideMoreSchedulesTooltip();
                state.currentDate = new Date(cellDate.getFullYear(), cellDate.getMonth(), cellDate.getDate());
                global.DayFlowApp.loadDayData(state.currentDate);
            });

            monthlyCalendarGrid.appendChild(cell);
        }
    }

    function renderIntegratedOverview() {
        const selectedKey = getDateKey(state.currentDate);
        const weekKey = getISOWeekKey(state.currentDate);
        const weekCode = weekKey.split('-')[1];
        const monthKey = getMonthKey(state.currentDate);
        const monthNum = state.currentDate.getMonth() + 1;

        document.getElementById('overview-anchor-badge').textContent = `기준일: ${formatKoreanDate(state.currentDate)}`;
        document.getElementById('overview-day-title').textContent = `그날의 일정 (${monthNum}/${state.currentDate.getDate()})`;
        document.getElementById('overview-week-title').textContent = `그 주의 주요 목표 (${weekCode})`;
        document.getElementById('overview-month-title').textContent = `그 달의 주요 목표 (${monthNum}월)`;

        const daySchedules = state.dayData.schedules
            .filter(s => state.currentFilter === 'all' || s.category === state.currentFilter)
            .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

        document.getElementById('overview-day-count').textContent = `${daySchedules.length}건`;
        renderOverviewDayList(
            document.getElementById('overview-day-list'),
            daySchedules.map(s => ({ ...s, dateKey: selectedKey, dateObj: state.currentDate }))
        );

        const weekGoals = state.weeklyCache.has(weekKey)
            ? [...state.weeklyCache.get(weekKey)]
            : [...state.weeklyGoals];
        document.getElementById('overview-week-count').textContent = `${weekGoals.length}건`;
        renderOverviewGoalList(
            document.getElementById('overview-week-list'),
            weekGoals,
            (goal) => {
                goal.completed = !goal.completed;
                state.weeklyGoals = weekGoals;
                saveWeeklyGoals();
                global.DayFlowApp.renderAll();
                renderIntegratedOverview();
                lucide.createIcons();
            },
            '등록된 주간 주요 목표가 없습니다.'
        );

        const monthGoals = state.monthlyCache.has(monthKey)
            ? [...state.monthlyCache.get(monthKey)]
            : [...state.monthlyGoals];
        document.getElementById('overview-month-count').textContent = `${monthGoals.length}건`;
        renderOverviewGoalList(
            document.getElementById('overview-month-list'),
            monthGoals,
            (goal) => {
                goal.completed = !goal.completed;
                state.monthlyGoals = monthGoals;
                saveMonthlyGoals();
                global.DayFlowApp.renderAll();
                renderIntegratedOverview();
                lucide.createIcons();
            },
            '등록된 월간 주요 목표가 없습니다.'
        );
    }

    function renderOverviewDayList(container, items) {
        container.innerHTML = '';
        const selectedKey = getDateKey(state.currentDate);

        if (items.length === 0) {
            container.innerHTML = `<div class="py-6 text-center text-[11px] text-slate-400">등록된 일정이 없습니다.</div>`;
            return;
        }

        items.forEach(item => {
            const isWork = item.category === 'work';
            const row = document.createElement('div');
            row.className = 'p-2 rounded-lg border text-xs transition-all cursor-pointer flex items-center justify-between gap-2 bg-white border-slate-200/80 hover:border-indigo-300';

            row.innerHTML = `
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${isWork ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'}">
                            ${isWork ? '업무' : '개인'}
                        </span>
                        <span class="text-[10.5px] font-semibold text-slate-500">${item.start}~${item.end}</span>
                    </div>
                    <div class="font-semibold truncate mt-1 ${item.completed ? 'text-slate-400 font-normal' : 'text-slate-800'}">
                        ${escapeHtml(item.title)}
                    </div>
                </div>
                <i data-lucide="chevron-right" class="w-3.5 h-3.5 text-slate-300 shrink-0"></i>
            `;

            row.addEventListener('click', () => {
                if (item.dateKey !== selectedKey) {
                    state.currentDate = new Date(item.dateObj.getFullYear(), item.dateObj.getMonth(), item.dateObj.getDate());
                    global.DayFlowApp.loadDayData(state.currentDate);
                }
                global.DayFlowApp.closeOverviewModal(true);
                global.DayFlowApp.openEditModal(item, item.dateKey, true);
            });

            container.appendChild(row);
        });
    }

    function renderOverviewGoalList(container, goals, onToggle, emptyText) {
        container.innerHTML = '';

        if (!Array.isArray(goals) || goals.length === 0) {
            container.innerHTML = `<div class="py-6 text-center text-[11px] text-slate-400">${emptyText}</div>`;
            return;
        }

        goals.forEach(goal => {
            const row = document.createElement('div');
            row.className = `p-2.5 rounded-lg border text-xs transition-all cursor-pointer flex items-center gap-2 ${
                goal.completed
                    ? 'bg-slate-50/70 border-slate-100 text-slate-400'
                    : 'bg-white border-slate-200/80 hover:border-violet-300 text-slate-800'
            }`;

            row.innerHTML = `
                <input type="checkbox" ${goal.completed ? 'checked' : ''} class="overview-goal-cb w-3.5 h-3.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500 cursor-pointer shrink-0">
                <span class="font-medium truncate flex-1 ${goal.completed ? 'text-slate-400 font-normal' : 'text-slate-800'}">${escapeHtml(goal.text)}</span>
            `;

            const toggleHandler = (e) => {
                e.stopPropagation();
                onToggle(goal);
            };

            row.addEventListener('click', toggleHandler);
            row.querySelector('.overview-goal-cb').addEventListener('click', toggleHandler);

            container.appendChild(row);
        });
    }

    function updateCurrentTimeIndicator() {
        const currentTimeLine = document.getElementById('current-time-line');
        const currentTimeBadge = document.getElementById('current-time-badge');
        if (!currentTimeLine || !currentTimeBadge) return;

        if (!isToday(state.currentDate)) {
            currentTimeLine.classList.add('hidden');
            return;
        }
        const now = new Date();
        const currentMins = now.getHours() * 60 + now.getMinutes();
        const startBaseMins = CONSTANTS.START_HOUR * 60;
        const endBaseMins = CONSTANTS.END_HOUR * 60;

        if (currentMins < startBaseMins || currentMins > endBaseMins) {
            currentTimeLine.classList.add('hidden');
            return;
        }

        const topPx = ((currentMins - startBaseMins) / 60) * CONSTANTS.PIXELS_PER_HOUR;
        currentTimeLine.style.top = `${topPx}px`;
        currentTimeBadge.textContent = minutesToTime(currentMins);
        currentTimeLine.classList.remove('hidden');
    }

    global.DayFlowCalendar = {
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
