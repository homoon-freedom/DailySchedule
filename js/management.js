/**
 * js/management.js
 * 오늘의 핵심 목표 Top 3, 할 일 목록 (타임 설정 연동 포함), 하루 회고 & 개인 메모
 */
(function (global) {
    'use strict';

    const { state } = global.DayFlowConfig;
    const {
        normalizePrioritySlot,
        timeToMinutes,
        buildTimeOptionsHtml,
        showToast,
        escapeHtml
    } = global.DayFlowUtils;
    const { saveDayData } = global.DayFlowStorage;

    function findLinkedTodoForSlot(slot) {
        if (!slot) return null;
        if (slot.todoId) {
            const byId = state.dayData.todos.find(t => t.id === slot.todoId);
            if (byId) return byId;
        }
        const trimmed = (slot.text || '').trim();
        if (!trimmed) return null;
        return state.dayData.todos.find(t => (t.text || '').trim() === trimmed) || null;
    }

    function addTodoToTop3(todo) {
        const trimmed = (todo?.text || '').trim();
        if (!trimmed) return;

        state.dayData.priorities = [
            normalizePrioritySlot(state.dayData.priorities?.[0]),
            normalizePrioritySlot(state.dayData.priorities?.[1]),
            normalizePrioritySlot(state.dayData.priorities?.[2])
        ];

        const existingIdx = state.dayData.priorities.findIndex(
            p => (todo.id && p.todoId === todo.id) || (p.text || '').trim() === trimmed
        );
        if (existingIdx !== -1) {
            if (todo.id && !state.dayData.priorities[existingIdx].todoId) {
                state.dayData.priorities[existingIdx].todoId = todo.id;
                saveDayData();
            }
            showToast(`이미 핵심 목표 ${existingIdx + 1}번에 등록되어 있습니다.`);
            return;
        }

        const emptyIdx = state.dayData.priorities.findIndex(p => !(p.text || '').trim());
        if (emptyIdx === -1) {
            showToast('핵심 목표 Top 3가 모두 채워져 있습니다.');
            return;
        }

        state.dayData.priorities[emptyIdx] = {
            text: trimmed,
            todoId: todo.id || null
        };
        saveDayData();
        renderPrioritiesAndMemo();
        showToast(`오늘의 핵심 목표 ${emptyIdx + 1}번에 추가되었습니다.`);
    }

    function syncTop3WithEditedTodo(todoId, oldText, newText) {
        let updated = false;
        state.dayData.priorities = state.dayData.priorities.map(slot => {
            const normalized = normalizePrioritySlot(slot);
            if ((todoId && normalized.todoId === todoId) || (!normalized.todoId && (normalized.text || '').trim() === (oldText || '').trim())) {
                updated = true;
                return {
                    text: newText,
                    todoId: todoId || normalized.todoId
                };
            }
            return normalized;
        });
        if (updated) {
            renderPrioritiesAndMemo();
        }
    }

    function syncTop3WithDeletedTodo(todoId, deletedText) {
        let updated = false;
        state.dayData.priorities = state.dayData.priorities.map(slot => {
            const normalized = normalizePrioritySlot(slot);
            if ((todoId && normalized.todoId === todoId) || (!normalized.todoId && (normalized.text || '').trim() === (deletedText || '').trim())) {
                updated = true;
                return { text: '', todoId: null };
            }
            return normalized;
        });
        if (updated) {
            renderPrioritiesAndMemo();
        }
    }

    function assignTimeToTodoSchedule(todo, start, end) {
        const targetScheduleId = todo.scheduleId || `todo-sch-${todo.id}`;
        const existingIdx = state.dayData.schedules.findIndex(s => s.id === targetScheduleId);

        const schedulePayload = {
            id: targetScheduleId,
            todoId: todo.id,
            title: todo.text,
            category: todo.category || 'work',
            start,
            end,
            note: existingIdx !== -1 ? (state.dayData.schedules[existingIdx].note || '') : '',
            completed: Boolean(todo.completed)
        };

        if (existingIdx !== -1) {
            state.dayData.schedules[existingIdx] = schedulePayload;
        } else {
            state.dayData.schedules.push(schedulePayload);
        }

        todo.scheduleId = targetScheduleId;
        todo.start = start;
        todo.end = end;
    }

    function renderTodos() {
        const todoList = document.getElementById('todo-list');
        const todoEmptyState = document.getElementById('todo-empty-state');
        if (!todoList || !todoEmptyState) return;
        todoList.innerHTML = '';

        const filteredTodos = state.dayData.todos.filter(t => {
            if (state.currentFilter === 'all') return true;
            return t.category === state.currentFilter;
        });

        const sortedTodos = [...filteredTodos].sort((a, b) => {
            if (a.completed !== b.completed) return a.completed ? 1 : -1;
            return 0;
        });

        if (sortedTodos.length === 0) {
            todoEmptyState.classList.remove('hidden');
            return;
        } else {
            todoEmptyState.classList.add('hidden');
        }

        sortedTodos.forEach(todo => {
            const isWork = todo.category === 'work';
            const linkedSchedule = todo.scheduleId
                ? state.dayData.schedules.find(s => s.id === todo.scheduleId)
                : null;
            const hasTime = Boolean(linkedSchedule || (todo.start && todo.end));
            const displayStart = linkedSchedule ? linkedSchedule.start : (todo.start || '09:00');
            const displayEnd = linkedSchedule ? linkedSchedule.end : (todo.end || '10:00');
            const isPickerOpen = state.activeTimePickerTodoId === todo.id;

            const li = document.createElement('li');
            li.className = `flex flex-col p-2 rounded-xl border transition-all group ${
                todo.completed
                    ? 'bg-slate-50/70 border-slate-100 text-slate-400'
                    : 'bg-white border-slate-200/80 hover:border-slate-300 shadow-2xs'
            }`;

            li.innerHTML = `
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0 flex-1">
                        <input type="checkbox" ${todo.completed ? 'checked' : ''} class="todo-checkbox w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0">
                        <span class="px-1.5 py-0.5 text-[10px] font-bold rounded-md shrink-0 ${
                            isWork ? 'bg-indigo-50 text-indigo-600' : 'bg-emerald-50 text-emerald-600'
                        }">
                            ${isWork ? '업무' : '개인'}
                        </span>
                        <span class="todo-text text-xs truncate ${todo.completed ? 'text-slate-400 font-normal' : 'text-slate-700 font-medium'}">
                            ${escapeHtml(todo.text)}
                        </span>
                        ${hasTime ? `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-100 shrink-0">${displayStart}~${displayEnd}</span>` : ''}
                    </div>
                    <div class="flex items-center gap-0.5 shrink-0">
                        <button type="button" class="set-todo-time-btn p-1 rounded-lg transition-colors ${
                            hasTime || isPickerOpen
                                ? 'text-violet-600 bg-violet-50 hover:bg-violet-100'
                                : 'text-slate-300 hover:text-violet-600 hover:bg-violet-50'
                        }" title="타임 설정 (일간·주간·월간 일정 반영)">
                            <i data-lucide="clock" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" class="edit-todo-btn p-1 rounded-lg text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 transition-colors" title="할 일 수정">
                            <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" class="add-top3-btn p-1 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors" title="오늘의 핵심 목표 Top 3에 추가">
                            <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" class="delete-todo-btn p-1 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors opacity-100 sm:opacity-0 sm:group-hover:opacity-100" title="삭제">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                    </div>
                </div>
                ${isPickerOpen ? `
                    <div class="todo-time-panel mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1.5">
                        <div class="flex items-center gap-1.5">
                            <select class="todo-start-select px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 focus:outline-none focus:border-violet-500">
                                ${buildTimeOptionsHtml(displayStart)}
                            </select>
                            <span class="text-[11px] font-bold text-slate-400">~</span>
                            <select class="todo-end-select px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 focus:outline-none focus:border-violet-500">
                                ${buildTimeOptionsHtml(displayEnd)}
                            </select>
                        </div>
                        <div class="flex items-center gap-1">
                            ${hasTime ? `<button type="button" class="remove-todo-time-btn px-2 py-1 text-[10.5px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition-colors">해제</button>` : ''}
                            <button type="button" class="cancel-todo-time-btn px-2 py-1 text-[10.5px] font-semibold text-slate-500 hover:bg-slate-100 rounded-lg transition-colors">취소</button>
                            <button type="button" class="apply-todo-time-btn px-2.5 py-1 text-[10.5px] font-semibold bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors">반영</button>
                        </div>
                    </div>
                ` : ''}
            `;

            li.querySelector('.todo-checkbox').addEventListener('change', () => {
                todo.completed = !todo.completed;
                if (todo.scheduleId) {
                    const sch = state.dayData.schedules.find(s => s.id === todo.scheduleId);
                    if (sch) sch.completed = todo.completed;
                }
                saveDayData();
                global.DayFlowApp.renderAll();
            });

            li.querySelector('.set-todo-time-btn').addEventListener('click', () => {
                state.activeTimePickerTodoId = isPickerOpen ? null : todo.id;
                renderTodos();
                lucide.createIcons();
            });

            if (isPickerOpen) {
                const startSel = li.querySelector('.todo-start-select');
                const endSel = li.querySelector('.todo-end-select');

                li.querySelector('.apply-todo-time-btn').addEventListener('click', () => {
                    const startVal = startSel.value;
                    const endVal = endSel.value;
                    if (timeToMinutes(endVal) <= timeToMinutes(startVal)) {
                        showToast('종료 시간은 시작 시간보다 늦어야 합니다.');
                        return;
                    }
                    assignTimeToTodoSchedule(todo, startVal, endVal);
                    state.activeTimePickerTodoId = null;
                    saveDayData();
                    global.DayFlowApp.renderAll();
                    showToast(`일정(${startVal} ~ ${endVal})이 일간·주간·월간에 반영되었습니다.`);
                });

                li.querySelector('.cancel-todo-time-btn').addEventListener('click', () => {
                    state.activeTimePickerTodoId = null;
                    renderTodos();
                    lucide.createIcons();
                });

                const removeTimeBtn = li.querySelector('.remove-todo-time-btn');
                if (removeTimeBtn) {
                    removeTimeBtn.addEventListener('click', () => {
                        if (todo.scheduleId) {
                            state.dayData.schedules = state.dayData.schedules.filter(s => s.id !== todo.scheduleId);
                        }
                        todo.scheduleId = null;
                        todo.start = '';
                        todo.end = '';
                        state.activeTimePickerTodoId = null;
                        saveDayData();
                        global.DayFlowApp.renderAll();
                        showToast('할 일의 시간 일정이 해제되었습니다.');
                    });
                }
            }

            li.querySelector('.edit-todo-btn').addEventListener('click', () => {
                const textEl = li.querySelector('.todo-text');
                if (!textEl) return;
                const input = document.createElement('input');
                input.type = 'text';
                input.value = todo.text;
                input.className = 'w-full bg-indigo-50/60 border border-indigo-300 rounded-lg px-2 py-0.5 text-xs text-slate-800 focus:outline-none';
                textEl.replaceWith(input);
                input.focus();
                input.select();

                let committed = false;
                const commitEdit = () => {
                    if (committed) return;
                    committed = true;
                    const updated = input.value.trim();
                    const prevText = todo.text;
                    if (updated && updated !== prevText) {
                        todo.text = updated;
                        if (todo.scheduleId) {
                            const sch = state.dayData.schedules.find(s => s.id === todo.scheduleId);
                            if (sch) sch.title = updated;
                        }
                        syncTop3WithEditedTodo(todo.id, prevText, updated);
                        saveDayData();
                        global.DayFlowApp.renderAll();
                        showToast('할 일이 수정되었습니다.');
                        return;
                    }
                    renderTodos();
                    lucide.createIcons();
                };

                input.addEventListener('blur', commitEdit);
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        commitEdit();
                    } else if (e.key === 'Escape') {
                        committed = true;
                        renderTodos();
                        lucide.createIcons();
                    }
                });
            });

            li.querySelector('.add-top3-btn').addEventListener('click', () => {
                addTodoToTop3(todo);
            });

            li.querySelector('.delete-todo-btn').addEventListener('click', () => {
                const prevText = todo.text;
                if (todo.scheduleId) {
                    state.dayData.schedules = state.dayData.schedules.filter(s => s.id !== todo.scheduleId);
                }
                state.dayData.todos = state.dayData.todos.filter(t => t.id !== todo.id);
                if (state.activeTimePickerTodoId === todo.id) {
                    state.activeTimePickerTodoId = null;
                }
                syncTop3WithDeletedTodo(todo.id, prevText);
                saveDayData();
                global.DayFlowApp.renderAll();
                showToast('할 일이 삭제되었습니다.');
            });

            todoList.appendChild(li);
        });
    }

    function renderPrioritiesAndMemo() {
        const priorityRows = document.querySelectorAll('.priority-slot-row');
        const priorityBadges = document.querySelectorAll('.priority-badge');
        const priorityDisplays = document.querySelectorAll('.priority-display');
        const clearPriorityBtns = document.querySelectorAll('.clear-priority-btn');
        const dailyMemo = document.getElementById('daily-memo');
        const personalMemo = document.getElementById('personal-memo');

        priorityDisplays.forEach((el, idx) => {
            const slot = normalizePrioritySlot(state.dayData.priorities?.[idx]);
            const val = (slot.text || '').trim();
            const clearBtn = clearPriorityBtns[idx];
            const rowEl = priorityRows[idx];
            const badgeEl = priorityBadges[idx];
            const linkedTodo = val ? findLinkedTodoForSlot(slot) : null;
            const isLinkedCompleted = Boolean(linkedTodo && linkedTodo.completed);

            if (rowEl) {
                rowEl.classList.remove('bg-slate-50/90', 'border-slate-200/90', 'bg-slate-100/70', 'border-slate-200/70');
                if (isLinkedCompleted) {
                    rowEl.classList.add('bg-slate-100/70', 'border-slate-200/70');
                } else {
                    rowEl.classList.add('bg-slate-50/90', 'border-slate-200/90');
                }
                rowEl.classList.toggle('cursor-pointer', Boolean(linkedTodo));
                rowEl.title = linkedTodo
                    ? (isLinkedCompleted ? '연결된 할 일 완료됨 (클릭하여 완료 해제)' : '클릭하여 연결된 할 일 완료 처리')
                    : '';
            }

            if (badgeEl) {
                badgeEl.classList.remove('bg-indigo-100', 'text-indigo-700', 'bg-emerald-100', 'text-emerald-700');
                if (isLinkedCompleted) {
                    badgeEl.classList.add('bg-emerald-100', 'text-emerald-700');
                } else {
                    badgeEl.classList.add('bg-indigo-100', 'text-indigo-700');
                }
            }

            el.classList.remove('text-slate-400', 'text-slate-700', 'font-normal', 'font-medium');
            if (val) {
                el.textContent = val;
                if (isLinkedCompleted) {
                    el.classList.add('text-slate-400', 'font-normal');
                } else {
                    el.classList.add('text-slate-700', 'font-medium');
                }
            } else {
                el.textContent = '할 일 목록에서 + 버튼으로 추가하세요';
                el.classList.add('text-slate-400', 'font-normal');
            }

            if (clearBtn) {
                clearBtn.classList.toggle('hidden', !val);
            }
        });

        if (dailyMemo) dailyMemo.value = state.dayData.memo || '';
        if (personalMemo) personalMemo.value = state.personalMemoText || '';
    }

    global.DayFlowManagement = {
        findLinkedTodoForSlot,
        renderTodos,
        renderPrioritiesAndMemo
    };
})(window);
