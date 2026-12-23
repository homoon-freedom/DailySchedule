/**
 * js/management.js
 * 오늘의 핵심 목표 Top 3, 할 일(To-Do) 목록 및 일간 회고 메모 관리
 */
(function (global) {
    'use strict';

    const { CONSTANTS, state } = global.DayFlowConfig;
    const {
        normalizePrioritySlot,
        getDateKey,
        timeToMinutes,
        showToast,
        escapeHtml
    } = global.DayFlowUtils;
    const { saveDayData } = global.DayFlowStorage;

    let hideCompletedTodos = true;
    let showCompletedOnly = false;

    function getPrioritySlotText(slot) {
        return normalizePrioritySlot(slot).text;
    }

    function findLinkedTodoForSlot(slot) {
        const norm = normalizePrioritySlot(slot);
        if (!Array.isArray(state.dayData.todos)) return null;
        if (norm.todoId) {
            const byId = state.dayData.todos.find(t => t.id === norm.todoId);
            if (byId) return byId;
        }
        const cleanText = (norm.text || '').trim();
        if (!cleanText) return null;
        return state.dayData.todos.find(t => (t.text || '').trim() === cleanText) || null;
    }

    function isTodoInTopPriorities(todo) {
        if (!todo || !Array.isArray(state.dayData.priorities)) return false;
        const cleanText = (todo.text || '').trim();
        return state.dayData.priorities.some(slot => {
            const norm = normalizePrioritySlot(slot);
            if (norm.todoId && norm.todoId === todo.id) return true;
            return Boolean(cleanText) && (norm.text || '').trim() === cleanText;
        });
    }

    function addTodoToTopPriorities(todo) {
        if (!todo) return;
        const cleanText = (todo.text || '').trim();
        if (!cleanText) return;

        if (!Array.isArray(state.dayData.priorities)) {
            state.dayData.priorities = [];
        }

        const normalizedSlots = [0, 1, 2].map(i => normalizePrioritySlot(state.dayData.priorities[i]));

        if (normalizedSlots.some(s => (s.todoId && s.todoId === todo.id) || ((s.text || '').trim() === cleanText))) {
            showToast('이미 오늘의 핵심 목표에 등록된 할 일입니다.');
            return;
        }

        const emptyIdx = normalizedSlots.findIndex(s => !s.text);
        if (emptyIdx === -1) {
            showToast('오늘의 핵심 목표는 최대 3개까지 지정할 수 있습니다.');
            return;
        }

        normalizedSlots[emptyIdx] = { text: cleanText, todoId: todo.id };
        state.dayData.priorities = normalizedSlots;
        saveDayData();
        global.DayFlowApp.renderAll();
        showToast(`오늘의 핵심 목표 ${emptyIdx + 1}번으로 지정되었습니다.`);
    }

    function syncLinkedScheduleForTodo(todo) {
        if (!Array.isArray(state.dayData.schedules)) state.dayData.schedules = [];
        const hasTime = Boolean(todo.start && todo.end);

        if (!hasTime) {
            if (todo.scheduleId) {
                state.dayData.schedules = state.dayData.schedules.filter(s => s.id !== todo.scheduleId);
                todo.scheduleId = null;
            }
            return;
        }

        let linkedSchedule = todo.scheduleId
            ? state.dayData.schedules.find(s => s.id === todo.scheduleId)
            : null;

        if (!linkedSchedule) {
            const newSchId = 'sch-todo-' + todo.id;
            todo.scheduleId = newSchId;
            linkedSchedule = {
                id: newSchId,
                todoId: todo.id,
                title: todo.text,
                category: todo.category || 'work',
                start: todo.start,
                end: todo.end,
                note: '할 일 목록에서 시간 지정됨',
                completed: Boolean(todo.completed)
            };
            state.dayData.schedules.push(linkedSchedule);
        } else {
            linkedSchedule.todoId = todo.id;
            linkedSchedule.title = todo.text;
            linkedSchedule.category = todo.category || linkedSchedule.category || 'work';
            linkedSchedule.start = todo.start;
            linkedSchedule.end = todo.end;
            linkedSchedule.completed = Boolean(todo.completed);
        }
    }

    function buildTimeSelectOptions(selectedValue, fallbackValue) {
        const currentVal = selectedValue || fallbackValue;
        const options = [];
        for (let h = CONSTANTS.START_HOUR; h <= 23; h++) {
            for (const m of [0, 30]) {
                const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
                const selectedAttr = timeStr === currentVal ? ' selected' : '';
                options.push(`<option value="${timeStr}"${selectedAttr}>${timeStr}</option>`);
            }
        }
        const endOfDayAttr = currentVal === '23:59' ? ' selected' : '';
        options.push(`<option value="23:59"${endOfDayAttr}>23:59</option>`);
        return options.join('');
    }

    function syncHideCompletedCheckboxUi() {
        const checkbox = document.getElementById('hide-completed-todos-checkbox');
        if (!checkbox) return;
        checkbox.checked = Boolean(hideCompletedTodos);
    }

    function syncCompletedToggleButtonUi() {
        const btn = document.getElementById('toggle-completed-todos-btn');
        if (!btn) return;
        btn.setAttribute('aria-pressed', String(showCompletedOnly));
        if (showCompletedOnly) {
            btn.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 text-white shadow-2xs transition-colors shrink-0';
            btn.innerHTML = `<i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i><span>전체 보기</span>`;
        } else {
            btn.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200/80 text-slate-600 transition-colors shrink-0';
            btn.innerHTML = `<i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i><span>완료 목록</span>`;
        }
    }

    function syncTruncatedTodoTooltips() {
        document.querySelectorAll('#todo-list .todo-text').forEach(span => {
            const fullText = (span.textContent || '').trim();
            if (fullText && span.scrollWidth > span.clientWidth + 1) {
                span.setAttribute('data-trunc-tooltip', fullText);
            } else {
                span.removeAttribute('data-trunc-tooltip');
            }
        });
    }

    // 투두 리스트 렌더링 (체크박스 켜짐 시 미완료 항목만 표시, 완료 목록 버튼으로 완료 항목 조회 가능)
    function renderTodos() {
        const todoListEl = document.getElementById('todo-list');
        const todoEmptyState = document.getElementById('todo-empty-state');
        const todoEmptyText = document.getElementById('todo-empty-text');
        if (!todoListEl || !todoEmptyState) return;
        todoListEl.innerHTML = '';

        syncHideCompletedCheckboxUi();
        syncCompletedToggleButtonUi();

        const categoryFiltered = state.dayData.todos.filter(t => {
            if (state.currentFilter === 'all') return true;
            return t.category === state.currentFilter;
        });

        let visibleTodos;
        if (showCompletedOnly) {
            visibleTodos = categoryFiltered.filter(t => Boolean(t.completed));
        } else if (hideCompletedTodos) {
            visibleTodos = categoryFiltered.filter(t => !t.completed);
        } else {
            visibleTodos = [
                ...categoryFiltered.filter(t => !t.completed),
                ...categoryFiltered.filter(t => Boolean(t.completed))
            ];
        }

        if (visibleTodos.length === 0) {
            if (todoEmptyText) {
                if (showCompletedOnly) {
                    todoEmptyText.textContent = '완료된 할 일이 없습니다.';
                } else if (hideCompletedTodos) {
                    todoEmptyText.textContent = '남아 있는 미완료 할 일이 없습니다.';
                } else {
                    todoEmptyText.textContent = '등록된 할 일이 없습니다.';
                }
            }
            todoEmptyState.classList.remove('hidden');
            return;
        }
        todoEmptyState.classList.add('hidden');

        visibleTodos.forEach(todo => {
            const li = document.createElement('li');
            li.className = `flex flex-col gap-2 p-2 rounded-xl border transition-all group ${
                todo.completed
                    ? 'bg-slate-50/70 border-slate-100 text-slate-400'
                    : 'bg-white border-slate-200/80 hover:border-slate-300 shadow-2xs'
            }`;

            const isWork = todo.category === 'work';
            const badgeClass = isWork
                ? 'bg-indigo-50 text-indigo-700 border-indigo-100'
                : 'bg-emerald-50 text-emerald-700 border-emerald-100';

            const isTimePickerOpen = state.activeTimePickerTodoId === todo.id;
            const hasAssignedTime = Boolean(todo.start && todo.end);
            const alreadyInTop = isTodoInTopPriorities(todo);

            const topRow = document.createElement('div');
            topRow.className = 'flex items-center justify-between gap-2 min-w-0';

            topRow.innerHTML = `
                <div class="flex items-center gap-2 min-w-0 flex-1">
                    <input type="checkbox" ${todo.completed ? 'checked' : ''} class="todo-checkbox w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0">
                    <span class="todo-category-badge text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${badgeClass}">
                        ${isWork ? '업무' : '개인'}
                    </span>
                    <span class="todo-text text-xs truncate cursor-pointer ${todo.completed ? 'text-slate-400 font-normal' : 'text-slate-700 font-medium'}">
                        ${escapeHtml(todo.text)}
                    </span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    ${hasAssignedTime ? `
                        <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-100 shrink-0">
                            ${escapeHtml(todo.start)}~${escapeHtml(todo.end)}
                        </span>
                    ` : ''}
                    <div class="flex items-center gap-0.5 shrink-0">
                        <button type="button" class="time-todo-btn p-1 rounded-md transition-colors ${
                            hasAssignedTime || isTimePickerOpen
                                ? 'text-violet-600 bg-violet-50 hover:bg-violet-100'
                                : 'text-slate-300 hover:text-violet-600 hover:bg-violet-50 opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
                        }" data-tooltip="시작·종료 시간 지정">
                            <i data-lucide="clock" class="w-3 h-3"></i>
                        </button>
                        <button type="button" class="edit-todo-btn p-1 rounded-md text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 transition-colors opacity-100 sm:opacity-0 sm:group-hover:opacity-100" data-tooltip="할 일 및 업무/개인 수정">
                            <i data-lucide="pencil" class="w-3 h-3"></i>
                        </button>
                        <button type="button" class="promote-todo-btn p-1 rounded-md transition-colors ${
                            alreadyInTop
                                ? 'text-amber-500 bg-amber-50/80 cursor-default'
                                : 'text-slate-300 hover:text-amber-600 hover:bg-amber-50 opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
                        }" data-tooltip="${alreadyInTop ? '오늘의 핵심 목표에 등록됨' : '오늘의 핵심 목표로 추가'}">
                            <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" class="delete-todo-btn p-1 rounded-md text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors opacity-100 sm:opacity-0 sm:group-hover:opacity-100" data-tooltip="삭제">
                            <i data-lucide="trash-2" class="w-3 h-3"></i>
                        </button>
                    </div>
                </div>
            `;

            topRow.querySelector('.todo-checkbox').addEventListener('change', () => {
                todo.completed = !todo.completed;
                if (todo.scheduleId) {
                    const linkedSch = state.dayData.schedules.find(s => s.id === todo.scheduleId);
                    if (linkedSch) linkedSch.completed = todo.completed;
                }
                saveDayData();
                global.DayFlowApp.renderAll();
            });

            const startInlineEdit = () => {
                const badgeEl = topRow.querySelector('.todo-category-badge');
                const textSpan = topRow.querySelector('.todo-text');
                if (!badgeEl || !textSpan || topRow.querySelector('.todo-inline-edit-wrap')) return;

                const editWrap = document.createElement('div');
                editWrap.className = 'todo-inline-edit-wrap flex items-center gap-1.5 flex-1 min-w-0';

                const catSelect = document.createElement('select');
                catSelect.className = 'bg-slate-50 border border-indigo-300 rounded-lg px-1.5 py-0.5 text-[10.5px] font-bold text-slate-700 focus:outline-none shrink-0 cursor-pointer';
                catSelect.add(new Option('업무', 'work'));
                catSelect.add(new Option('개인', 'personal'));
                catSelect.value = todo.category === 'personal' ? 'personal' : 'work';

                const input = document.createElement('input');
                input.type = 'text';
                input.value = todo.text;
                input.className = 'flex-1 min-w-0 bg-indigo-50/60 border border-indigo-300 rounded-lg px-2 py-0.5 text-xs font-medium text-slate-800 focus:outline-none';

                editWrap.appendChild(catSelect);
                editWrap.appendChild(input);

                badgeEl.remove();
                textSpan.replaceWith(editWrap);
                input.focus();
                input.select();

                let finished = false;
                const commitEdit = () => {
                    if (finished) return;
                    finished = true;
                    const updatedText = input.value.trim();
                    const updatedCategory = catSelect.value === 'personal' ? 'personal' : 'work';
                    const textChanged = Boolean(updatedText && updatedText !== todo.text);
                    const catChanged = updatedCategory !== (todo.category || 'work');

                    if (updatedText && (textChanged || catChanged)) {
                        const prevText = todo.text;
                        todo.text = updatedText;
                        todo.category = updatedCategory;

                        if (Array.isArray(state.dayData.priorities)) {
                            state.dayData.priorities = state.dayData.priorities.map(slot => {
                                const norm = normalizePrioritySlot(slot);
                                if (norm.todoId === todo.id || (!norm.todoId && norm.text === prevText)) {
                                    return { text: updatedText, todoId: todo.id };
                                }
                                return norm;
                            });
                        }
                        if (todo.scheduleId) {
                            const linkedSch = state.dayData.schedules.find(s => s.id === todo.scheduleId);
                            if (linkedSch) {
                                linkedSch.title = updatedText;
                                linkedSch.category = updatedCategory;
                            }
                        }
                        saveDayData();
                        global.DayFlowApp.renderAll();
                        showToast('할 일이 수정되었습니다.');
                    } else {
                        global.DayFlowApp.renderAll();
                    }
                };

                const handleBlur = (e) => {
                    const nextTarget = e.relatedTarget;
                    if (nextTarget && (nextTarget === catSelect || nextTarget === input)) {
                        return;
                    }
                    commitEdit();
                };

                input.addEventListener('blur', handleBlur);
                catSelect.addEventListener('blur', handleBlur);
                catSelect.addEventListener('change', () => {
                    input.focus();
                });

                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        commitEdit();
                    } else if (e.key === 'Escape') {
                        finished = true;
                        global.DayFlowApp.renderAll();
                    }
                });
            };

            topRow.querySelector('.todo-text').addEventListener('click', startInlineEdit);
            topRow.querySelector('.edit-todo-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                startInlineEdit();
            });

            topRow.querySelector('.time-todo-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                state.activeTimePickerTodoId = state.activeTimePickerTodoId === todo.id ? null : todo.id;
                renderTodos();
                lucide.createIcons();
            });

            topRow.querySelector('.promote-todo-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                if (alreadyInTop) return;
                addTodoToTopPriorities(todo);
            });

            topRow.querySelector('.delete-todo-btn').addEventListener('click', () => {
                const prevText = (todo.text || '').trim();
                if (todo.scheduleId) {
                    state.dayData.schedules = state.dayData.schedules.filter(s => s.id !== todo.scheduleId);
                }
                state.dayData.todos = state.dayData.todos.filter(item => item.id !== todo.id);
                if (Array.isArray(state.dayData.priorities)) {
                    state.dayData.priorities = state.dayData.priorities.map(slot => {
                        const norm = normalizePrioritySlot(slot);
                        if (norm.todoId === todo.id || (!norm.todoId && (norm.text || '').trim() === prevText)) {
                            return { text: '', todoId: null };
                        }
                        return norm;
                    });
                }
                if (state.activeTimePickerTodoId === todo.id) {
                    state.activeTimePickerTodoId = null;
                }
                saveDayData();
                global.DayFlowApp.renderAll();
                showToast('할 일이 삭제되었습니다.');
            });

            li.appendChild(topRow);

            if (isTimePickerOpen) {
                const pickerRow = document.createElement('div');
                pickerRow.className = 'pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2';
                pickerRow.innerHTML = `
                    <div class="flex items-center gap-1.5 min-w-0">
                        <select class="todo-start-select bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-700 focus:outline-none focus:border-violet-500">
                            ${buildTimeSelectOptions(todo.start, '09:00')}
                        </select>
                        <span class="text-[11px] font-bold text-slate-400">~</span>
                        <select class="todo-end-select bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-700 focus:outline-none focus:border-violet-500">
                            ${buildTimeSelectOptions(todo.end, '10:00')}
                        </select>
                    </div>
                    <div class="flex items-center gap-1 ml-auto">
                        <button type="button" class="todo-allday-btn px-2 py-1 rounded-lg text-[10.5px] font-bold border border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 hover:text-indigo-600 transition-colors">
                            All Day
                        </button>
                        ${hasAssignedTime ? `
                            <button type="button" class="todo-clear-time-btn px-2 py-1 rounded-lg text-[10.5px] font-bold text-rose-600 hover:bg-rose-50 transition-colors">
                                해제
                            </button>
                        ` : ''}
                        <button type="button" class="todo-cancel-time-btn px-2 py-1 rounded-lg text-[10.5px] font-semibold text-slate-500 hover:bg-slate-100 transition-colors">
                            취소
                        </button>
                        <button type="button" class="todo-apply-time-btn px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-violet-600 hover:bg-violet-700 text-white transition-colors">
                            반영
                        </button>
                    </div>
                `;

                const startSel = pickerRow.querySelector('.todo-start-select');
                const endSel = pickerRow.querySelector('.todo-end-select');

                pickerRow.querySelector('.todo-allday-btn').addEventListener('click', (e) => {
                    e.stopPropagation();
                    startSel.value = CONSTANTS.ALL_DAY_START;
                    endSel.value = CONSTANTS.ALL_DAY_END;
                });

                pickerRow.querySelector('.todo-cancel-time-btn').addEventListener('click', (e) => {
                    e.stopPropagation();
                    state.activeTimePickerTodoId = null;
                    renderTodos();
                    lucide.createIcons();
                });

                const clearBtn = pickerRow.querySelector('.todo-clear-time-btn');
                if (clearBtn) {
                    clearBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        todo.start = '';
                        todo.end = '';
                        syncLinkedScheduleForTodo(todo);
                        state.activeTimePickerTodoId = null;
                        saveDayData();
                        global.DayFlowApp.renderAll();
                        showToast('할 일 시간 지정이 해제되었습니다.');
                    });
                }

                pickerRow.querySelector('.todo-apply-time-btn').addEventListener('click', (e) => {
                    e.stopPropagation();
                    const nextStart = startSel.value;
                    const nextEnd = endSel.value;
                    if (timeToMinutes(nextEnd) <= timeToMinutes(nextStart)) {
                        showToast('종료 시간은 시작 시간보다 늦어야 합니다.');
                        return;
                    }
                    todo.start = nextStart;
                    todo.end = nextEnd;
                    syncLinkedScheduleForTodo(todo);
                    state.activeTimePickerTodoId = null;
                    saveDayData();
                    global.DayFlowApp.renderAll();
                    showToast(`할 일 시간(${nextStart}~${nextEnd})이 반영되었습니다.`);
                });

                li.appendChild(pickerRow);
            }

            todoListEl.appendChild(li);
        });

        requestAnimationFrame(syncTruncatedTodoTooltips);
    }

    // 핵심 목표 Top 3 및 회고 메모 렌더링
    function renderPrioritiesAndMemo() {
        const priorityDisplays = document.querySelectorAll('.priority-display');
        const priorityBadges = document.querySelectorAll('.priority-badge');
        const priorityRows = document.querySelectorAll('.priority-slot-row');
        const clearPriorityBtns = document.querySelectorAll('.clear-priority-btn');
        const dailyMemo = document.getElementById('daily-memo');
        const personalMemo = document.getElementById('personal-memo');

        if (!Array.isArray(state.dayData.priorities)) {
            state.dayData.priorities = [];
        }

        for (let i = 0; i < 3; i++) {
            const slot = normalizePrioritySlot(state.dayData.priorities[i]);
            state.dayData.priorities[i] = slot;
            const text = getPrioritySlotText(slot);
            const linkedTodo = findLinkedTodoForSlot(slot);
            const isDone = Boolean(linkedTodo && linkedTodo.completed);

            const displayEl = priorityDisplays[i];
            const badgeEl = priorityBadges[i];
            const rowEl = priorityRows[i];
            const clearBtn = clearPriorityBtns[i];

            if (!displayEl || !badgeEl || !rowEl) continue;

            if (text) {
                displayEl.textContent = text;
                displayEl.classList.remove('text-slate-400', 'font-normal');
                if (isDone) {
                    displayEl.classList.add('text-slate-400', 'font-normal');
                    displayEl.classList.remove('text-slate-700', 'font-medium');
                } else {
                    displayEl.classList.add('text-slate-700', 'font-medium');
                    displayEl.classList.remove('text-slate-400', 'font-normal');
                }
                badgeEl.classList.remove('bg-slate-100', 'text-slate-400');
                badgeEl.classList.add('bg-indigo-100', 'text-indigo-700');
                rowEl.classList.toggle('cursor-pointer', Boolean(linkedTodo));
                rowEl.classList.toggle('hover:border-indigo-300', Boolean(linkedTodo));
                if (clearBtn) clearBtn.classList.remove('hidden');
            } else {
                displayEl.textContent = '할 일 목록에서 + 버튼으로 추가하세요';
                displayEl.classList.remove('text-slate-700', 'font-medium');
                displayEl.classList.add('text-slate-400', 'font-normal');
                badgeEl.classList.remove('bg-indigo-100', 'text-indigo-700');
                badgeEl.classList.add('bg-slate-100', 'text-slate-400');
                rowEl.classList.remove('cursor-pointer', 'hover:border-indigo-300');
                if (clearBtn) clearBtn.classList.add('hidden');
            }
        }

        if (dailyMemo) {
            dailyMemo.value = state.dayData.memo || '';
            dailyMemo.placeholder = `${getDateKey(state.currentDate)} 하루 회고 및 자유 메모...`;
        }
        if (personalMemo) {
            personalMemo.value = state.personalMemoText || '';
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const hideCompletedCheckbox = document.getElementById('hide-completed-todos-checkbox');
        if (hideCompletedCheckbox) {
            hideCompletedCheckbox.checked = hideCompletedTodos;
            hideCompletedCheckbox.addEventListener('change', () => {
                hideCompletedTodos = Boolean(hideCompletedCheckbox.checked);
                if (hideCompletedTodos) {
                    showCompletedOnly = false;
                }
                renderTodos();
                lucide.createIcons();
            });
        }

        const toggleCompletedBtn = document.getElementById('toggle-completed-todos-btn');
        toggleCompletedBtn?.addEventListener('click', () => {
            showCompletedOnly = !showCompletedOnly;
            renderTodos();
            lucide.createIcons();
        });

        window.addEventListener('resize', () => {
            requestAnimationFrame(syncTruncatedTodoTooltips);
        });
    });

    global.DayFlowManagement = {
        findLinkedTodoForSlot,
        renderTodos,
        renderPrioritiesAndMemo
    };
})(window);
