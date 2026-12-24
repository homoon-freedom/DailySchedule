/**
 * js/storage.js
 * IndexedDB 로컬 캐시, Supabase 클라우드 동기화 및 주기/이월 데이터 엔진
 */
(function (global) {
    'use strict';

    const { supabaseClient, CONSTANTS, state } = global.DayFlowConfig;
    const {
        normalizePrioritySlot,
        normalizeDayData,
        mapRecurringRowToRule,
        mapRuleToRecurringRow,
        getDateKey,
        getMonthKey,
        getNextDateKey,
        getISOWeekKey,
        isHolidayDate,
        isNonWorkingDay,
        resolveMonthlyTargetDate
    } = global.DayFlowUtils;

    const POSTPONED_OVERRIDES_META_KEY = 'dayflow_recurring_postponed_v1';

    // 로컬 IndexedDB 캐시 객체
    const LocalCacheDB = {
        db: null,

        open() {
            return new Promise((resolve, reject) => {
                const request = indexedDB.open(CONSTANTS.DB_NAME, CONSTANTS.DB_VERSION);

                request.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(CONSTANTS.STORE_DAILY)) {
                        db.createObjectStore(CONSTANTS.STORE_DAILY, { keyPath: 'dateKey' });
                    }
                    if (!db.objectStoreNames.contains(CONSTANTS.STORE_WEEKLY)) {
                        db.createObjectStore(CONSTANTS.STORE_WEEKLY, { keyPath: 'weekKey' });
                    }
                    if (!db.objectStoreNames.contains(CONSTANTS.STORE_MONTHLY)) {
                        db.createObjectStore(CONSTANTS.STORE_MONTHLY, { keyPath: 'monthKey' });
                    }
                    if (!db.objectStoreNames.contains(CONSTANTS.STORE_RECURRING)) {
                        db.createObjectStore(CONSTANTS.STORE_RECURRING, { keyPath: 'id' });
                    }
                    if (!db.objectStoreNames.contains(CONSTANTS.STORE_META)) {
                        db.createObjectStore(CONSTANTS.STORE_META, { keyPath: 'key' });
                    }
                };

                request.onsuccess = (e) => {
                    this.db = e.target.result;
                    resolve(this.db);
                };

                request.onerror = (e) => {
                    console.error('IndexedDB open error:', e.target.error);
                    reject(e.target.error);
                };
            });
        },

        getAllFromStore(storeName) {
            return new Promise((resolve, reject) => {
                if (!this.db) return resolve([]);
                const tx = this.db.transaction(storeName, 'readonly');
                const store = tx.objectStore(storeName);
                const req = store.getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => reject(req.error);
            });
        },

        getMeta(key) {
            return new Promise((resolve) => {
                if (!this.db) return resolve(null);
                const tx = this.db.transaction(CONSTANTS.STORE_META, 'readonly');
                const store = tx.objectStore(CONSTANTS.STORE_META);
                const req = store.get(key);
                req.onsuccess = () => resolve(req.result ? req.result.value : null);
                req.onerror = () => resolve(null);
            });
        },

        setMeta(key, value) {
            return new Promise((resolve, reject) => {
                if (!this.db) return resolve();
                const tx = this.db.transaction(CONSTANTS.STORE_META, 'readwrite');
                const store = tx.objectStore(CONSTANTS.STORE_META);
                const req = store.put({ key, value });
                req.onsuccess = () => resolve();
                req.onerror = () => reject(req.error);
            });
        },

        putDaily(dateKey, data) {
            const normalized = normalizeDayData(data);
            state.dailyCache.set(dateKey, normalized);
            return new Promise((resolve, reject) => {
                if (!this.db) return resolve();
                const tx = this.db.transaction(CONSTANTS.STORE_DAILY, 'readwrite');
                const store = tx.objectStore(CONSTANTS.STORE_DAILY);
                const req = store.put({ dateKey, ...normalized });
                req.onsuccess = () => resolve();
                req.onerror = () => reject(req.error);
            });
        },

        putWeekly(weekKey, goals) {
            const normalized = Array.isArray(goals) ? goals : [];
            state.weeklyCache.set(weekKey, normalized);
            return new Promise((resolve, reject) => {
                if (!this.db) return resolve();
                const tx = this.db.transaction(CONSTANTS.STORE_WEEKLY, 'readwrite');
                const store = tx.objectStore(CONSTANTS.STORE_WEEKLY);
                const req = store.put({ weekKey, goals: normalized });
                req.onsuccess = () => resolve();
                req.onerror = () => reject(req.error);
            });
        },

        putMonthly(monthKey, goals) {
            const normalized = Array.isArray(goals) ? goals : [];
            state.monthlyCache.set(monthKey, normalized);
            return new Promise((resolve, reject) => {
                if (!this.db) return resolve();
                const tx = this.db.transaction(CONSTANTS.STORE_MONTHLY, 'readwrite');
                const store = tx.objectStore(CONSTANTS.STORE_MONTHLY);
                const req = store.put({ monthKey, goals: normalized });
                req.onsuccess = () => resolve();
                req.onerror = () => reject(req.error);
            });
        },

        saveRecurringRules(rules) {
            state.recurringRules = Array.isArray(rules) ? [...rules] : [];
            return new Promise((resolve, reject) => {
                if (!this.db) return resolve();
                const tx = this.db.transaction(CONSTANTS.STORE_RECURRING, 'readwrite');
                const store = tx.objectStore(CONSTANTS.STORE_RECURRING);
                store.clear();
                state.recurringRules.forEach(rule => store.put(rule));
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
        },

        async hydrateCaches() {
            const [allDaily, allWeekly, allMonthly, allRecurring] = await Promise.all([
                this.getAllFromStore(CONSTANTS.STORE_DAILY),
                this.getAllFromStore(CONSTANTS.STORE_WEEKLY),
                this.getAllFromStore(CONSTANTS.STORE_MONTHLY),
                this.getAllFromStore(CONSTANTS.STORE_RECURRING)
            ]);
            state.dailyCache.clear();
            state.weeklyCache.clear();
            state.monthlyCache.clear();

            allDaily.forEach(item => {
                const { dateKey, ...rest } = item;
                state.dailyCache.set(dateKey, normalizeDayData(rest));
            });

            allWeekly.forEach(item => {
                state.weeklyCache.set(item.weekKey, Array.isArray(item.goals) ? item.goals : []);
            });

            allMonthly.forEach(item => {
                state.monthlyCache.set(item.monthKey, Array.isArray(item.goals) ? item.goals : []);
            });

            state.recurringRules = Array.isArray(allRecurring) ? allRecurring.map(mapRecurringRowToRule) : [];
        }
    };

    // Supabase + 로컬 캐시 통합 데이터 저장소 객체
    const DayFlowDB = {
        async getMeta(key) {
            if (supabaseClient) {
                try {
                    const { data, error } = await supabaseClient
                        .from(CONSTANTS.STORE_META)
                        .select('value')
                        .eq('key', key)
                        .maybeSingle();
                    if (!error && data) {
                        await LocalCacheDB.setMeta(key, data.value);
                        return data.value;
                    }
                } catch (err) {
                    console.warn('Supabase getMeta fallback:', err);
                }
            }
            return LocalCacheDB.getMeta(key);
        },

        async setMeta(key, value) {
            await LocalCacheDB.setMeta(key, value);
            if (supabaseClient) {
                try {
                    const { error } = await supabaseClient
                        .from(CONSTANTS.STORE_META)
                        .upsert({ key, value }, { onConflict: 'key' });
                    if (error) console.error('Supabase setMeta error:', error);
                } catch (err) {
                    console.error('Supabase setMeta exception:', err);
                }
            }
        },

        async putDaily(dateKey, data) {
            const normalized = normalizeDayData(data);
            await LocalCacheDB.putDaily(dateKey, normalized);

            if (supabaseClient) {
                try {
                    const { error } = await supabaseClient
                        .from(CONSTANTS.STORE_DAILY)
                        .upsert({
                            date_key: dateKey,
                            schedules: normalized.schedules,
                            todos: normalized.todos,
                            priorities: normalized.priorities,
                            memo: normalized.memo,
                            updated_at: new Date().toISOString()
                        }, { onConflict: 'date_key' });
                    if (error) console.error('Supabase putDaily error:', error);
                } catch (err) {
                    console.error('Supabase putDaily exception:', err);
                }
            }
        },

        async putWeekly(weekKey, goals) {
            const normalized = Array.isArray(goals) ? goals : [];
            await LocalCacheDB.putWeekly(weekKey, normalized);

            if (supabaseClient) {
                try {
                    const { error } = await supabaseClient
                        .from(CONSTANTS.STORE_WEEKLY)
                        .upsert({
                            week_key: weekKey,
                            goals: normalized,
                            updated_at: new Date().toISOString()
                        }, { onConflict: 'week_key' });
                    if (error) console.error('Supabase putWeekly error:', error);
                } catch (err) {
                    console.error('Supabase putWeekly exception:', err);
                }
            }
        },

        async putMonthly(monthKey, goals) {
            const normalized = Array.isArray(goals) ? goals : [];
            await LocalCacheDB.putMonthly(monthKey, normalized);

            if (supabaseClient) {
                try {
                    const { error } = await supabaseClient
                        .from(CONSTANTS.STORE_MONTHLY)
                        .upsert({
                            month_key: monthKey,
                            goals: normalized,
                            updated_at: new Date().toISOString()
                        }, { onConflict: 'month_key' });
                    if (error) console.error('Supabase putMonthly error:', error);
                } catch (err) {
                    console.error('Supabase putMonthly exception:', err);
                }
            }
        },

        async saveRecurringRules(rules) {
            const cleanRules = Array.isArray(rules) ? rules.map(mapRecurringRowToRule) : [];
            await LocalCacheDB.saveRecurringRules(cleanRules);

            if (supabaseClient) {
                try {
                    const { data: existingRows, error: fetchErr } = await supabaseClient
                        .from(CONSTANTS.STORE_RECURRING)
                        .select('id');
                    if (!fetchErr && Array.isArray(existingRows)) {
                        const nextIds = new Set(cleanRules.map(r => r.id));
                        const idsToDelete = existingRows.map(r => r.id).filter(id => !nextIds.has(id));
                        if (idsToDelete.length > 0) {
                            await supabaseClient.from(CONSTANTS.STORE_RECURRING).delete().in('id', idsToDelete);
                        }
                    }
                    if (cleanRules.length > 0) {
                        const rows = cleanRules.map(mapRuleToRecurringRow);
                        const { error: upsertErr } = await supabaseClient
                            .from(CONSTANTS.STORE_RECURRING)
                            .upsert(rows, { onConflict: 'id' });
                        if (upsertErr) console.error('Supabase saveRecurringRules error:', upsertErr);
                    }
                } catch (err) {
                    console.error('Supabase saveRecurringRules exception:', err);
                }
            }
        },

        async bulkImport(dailyObj = {}, weeklyObj = {}, monthlyObj = {}, recurringArr = null) {
            const dailyEntries = Object.entries(dailyObj);
            for (const [dateKey, val] of dailyEntries) {
                await LocalCacheDB.putDaily(dateKey, val);
            }

            const weeklyEntries = Object.entries(weeklyObj);
            for (const [weekKey, val] of weeklyEntries) {
                await LocalCacheDB.putWeekly(weekKey, val);
            }

            const monthlyEntries = Object.entries(monthlyObj);
            for (const [monthKey, val] of monthlyEntries) {
                await LocalCacheDB.putMonthly(monthKey, val);
            }

            if (Array.isArray(recurringArr)) {
                await LocalCacheDB.saveRecurringRules(recurringArr.map(mapRecurringRowToRule));
            }

            if (supabaseClient) {
                try {
                    if (dailyEntries.length > 0) {
                        const rows = dailyEntries.map(([dateKey, val]) => {
                            const norm = normalizeDayData(val);
                            return {
                                date_key: dateKey,
                                schedules: norm.schedules,
                                todos: norm.todos,
                                priorities: norm.priorities,
                                memo: norm.memo,
                                updated_at: new Date().toISOString()
                            };
                        });
                        const { error } = await supabaseClient
                            .from(CONSTANTS.STORE_DAILY)
                            .upsert(rows, { onConflict: 'date_key' });
                        if (error) console.error('Supabase bulkImport daily error:', error);
                    }

                    if (weeklyEntries.length > 0) {
                        const rows = weeklyEntries.map(([weekKey, val]) => ({
                            week_key: weekKey,
                            goals: Array.isArray(val) ? val : [],
                            updated_at: new Date().toISOString()
                        }));
                        const { error } = await supabaseClient
                            .from(CONSTANTS.STORE_WEEKLY)
                            .upsert(rows, { onConflict: 'week_key' });
                        if (error) console.error('Supabase bulkImport weekly error:', error);
                    }

                    if (monthlyEntries.length > 0) {
                        const rows = monthlyEntries.map(([monthKey, val]) => ({
                            month_key: monthKey,
                            goals: Array.isArray(val) ? val : [],
                            updated_at: new Date().toISOString()
                        }));
                        const { error } = await supabaseClient
                            .from(CONSTANTS.STORE_MONTHLY)
                            .upsert(rows, { onConflict: 'month_key' });
                        if (error) console.error('Supabase bulkImport monthly error:', error);
                    }

                    if (Array.isArray(recurringArr)) {
                        await this.saveRecurringRules(recurringArr);
                    }
                } catch (err) {
                    console.error('Supabase bulkImport exception:', err);
                }
            }
        },

        async hydrateCaches() {
            await LocalCacheDB.hydrateCaches();

            if (!supabaseClient) return;

            try {
                const [dailyRes, weeklyRes, monthlyRes, recurringRes] = await Promise.all([
                    supabaseClient.from(CONSTANTS.STORE_DAILY).select('*'),
                    supabaseClient.from(CONSTANTS.STORE_WEEKLY).select('*'),
                    supabaseClient.from(CONSTANTS.STORE_MONTHLY).select('*'),
                    supabaseClient.from(CONSTANTS.STORE_RECURRING).select('*')
                ]);

                if (!dailyRes.error && Array.isArray(dailyRes.data)) {
                    state.dailyCache.clear();
                    for (const row of dailyRes.data) {
                        const norm = normalizeDayData(row);
                        state.dailyCache.set(row.date_key, norm);
                        await LocalCacheDB.putDaily(row.date_key, norm);
                    }
                }

                if (!weeklyRes.error && Array.isArray(weeklyRes.data)) {
                    state.weeklyCache.clear();
                    for (const row of weeklyRes.data) {
                        const goals = Array.isArray(row.goals) ? row.goals : [];
                        state.weeklyCache.set(row.week_key, goals);
                        await LocalCacheDB.putWeekly(row.week_key, goals);
                    }
                }

                if (!monthlyRes.error && Array.isArray(monthlyRes.data)) {
                    state.monthlyCache.clear();
                    for (const row of monthlyRes.data) {
                        const goals = Array.isArray(row.goals) ? row.goals : [];
                        state.monthlyCache.set(row.month_key, goals);
                        await LocalCacheDB.putMonthly(row.month_key, goals);
                    }
                }

                if (!recurringRes.error && Array.isArray(recurringRes.data)) {
                    state.recurringRules = recurringRes.data.map(mapRecurringRowToRule);
                    await LocalCacheDB.saveRecurringRules(state.recurringRules);
                }
            } catch (err) {
                console.warn('Supabase hydrateCaches fallback to local cache:', err);
            }
        }
    };

    function readDayDataByKey(dateKey) {
        if (state.dailyCache.has(dateKey)) {
            return state.dailyCache.get(dateKey);
        }
        return normalizeDayData({});
    }

    function findGroupDateKeys(groupId) {
        if (!groupId) return [];
        const matched = [];
        state.dailyCache.forEach((data, dateKey) => {
            if (Array.isArray(data.schedules) && data.schedules.some(s => s.groupId === groupId)) {
                matched.push(dateKey);
            }
        });
        return matched.sort();
    }

    function saveDayData() {
        const key = getDateKey(state.currentDate);
        DayFlowDB.putDaily(key, state.dayData);
    }

    function saveWeeklyGoals() {
        const weekKey = getISOWeekKey(state.currentDate);
        DayFlowDB.putWeekly(weekKey, state.weeklyGoals);
    }

    function saveMonthlyGoals() {
        const monthKey = getMonthKey(state.currentDate);
        DayFlowDB.putMonthly(monthKey, state.monthlyGoals);
    }

    // 주기적 일정 강제 미루기 실행 (원래 날짜에서 제거하고 지정된 날짜에 일정·할 일 반영)
    async function postponeRecurringOccurrence(rule, sourceDateKey, targetDateKey) {
        if (!rule || !sourceDateKey || !targetDateKey || sourceDateKey === targetDateKey) return;

        const rawOverrides = await DayFlowDB.getMeta(POSTPONED_OVERRIDES_META_KEY);
        const overridesObj = (rawOverrides && typeof rawOverrides === 'object') ? { ...rawOverrides } : {};
        const overrideKey = `${rule.id}|${sourceDateKey}`;

        let existingSchedule = null;
        let existingTodo = null;

        const srcDay = normalizeDayData(readDayDataByKey(sourceDateKey));
        existingSchedule = srcDay.schedules.find(
            s => s.recurringRuleId === rule.id || s.id === `rec-${rule.id}-${sourceDateKey}`
        ) || null;
        existingTodo = srcDay.todos.find(
            t => t.recurringRuleId === rule.id || t.id === `rec-todo-${rule.id}-${sourceDateKey}`
        ) || null;

        const filteredSrcSchedules = srcDay.schedules.filter(
            s => s.recurringRuleId !== rule.id && s.id !== `rec-${rule.id}-${sourceDateKey}`
        );
        const filteredSrcTodos = srcDay.todos.filter(
            t => t.recurringRuleId !== rule.id && t.id !== `rec-todo-${rule.id}-${sourceDateKey}`
        );

        if (filteredSrcSchedules.length !== srcDay.schedules.length || filteredSrcTodos.length !== srcDay.todos.length) {
            srcDay.schedules = filteredSrcSchedules;
            srcDay.todos = filteredSrcTodos;
            await DayFlowDB.putDaily(sourceDateKey, srcDay);
        }

        const dstDay = normalizeDayData(readDayDataByKey(targetDateKey));
        const movedScheduleId = `rec-${rule.id}-${targetDateKey}-moved-${sourceDateKey}`;
        const movedTodoId = `rec-todo-${rule.id}-${targetDateKey}-moved-${sourceDateKey}`;

        const hasDstSchedule = dstDay.schedules.some(
            s => s.id === movedScheduleId || (s.recurringRuleId === rule.id && s.postponedFrom === sourceDateKey)
        );
        if (!hasDstSchedule) {
            dstDay.schedules.push({
                id: movedScheduleId,
                recurringRuleId: rule.id,
                postponedFrom: sourceDateKey,
                title: existingSchedule?.title || rule.title,
                category: existingSchedule?.category || rule.category || 'work',
                start: existingSchedule?.start || rule.start,
                end: existingSchedule?.end || rule.end,
                note: existingSchedule?.note || rule.note || '',
                completed: Boolean(existingSchedule?.completed)
            });
        }

        const hasDstTodo = dstDay.todos.some(
            t => t.id === movedTodoId || (t.recurringRuleId === rule.id && t.postponedFrom === sourceDateKey)
        );
        if (!hasDstTodo) {
            dstDay.todos.push({
                id: movedTodoId,
                recurringRuleId: rule.id,
                postponedFrom: sourceDateKey,
                text: existingTodo?.text || rule.title,
                category: existingTodo?.category || rule.category || 'work',
                completed: Boolean(existingTodo?.completed),
                scheduleId: movedScheduleId,
                start: existingTodo?.start || rule.start,
                end: existingTodo?.end || rule.end
            });
        }

        await DayFlowDB.putDaily(targetDateKey, dstDay);

        overridesObj[overrideKey] = targetDateKey;
        await DayFlowDB.setMeta(POSTPONED_OVERRIDES_META_KEY, overridesObj);
    }

    // 과거 미완료 할 일 다음 날로 자동 이월
    async function carryOverUncompletedTodos(referenceToday = new Date()) {
        const todayKey = getDateKey(referenceToday);
        const sortedKeys = Array.from(state.dailyCache.keys())
            .filter(k => k < todayKey)
            .sort();

        let movedCount = 0;

        for (const dateKey of sortedKeys) {
            const srcData = normalizeDayData(state.dailyCache.get(dateKey));
            const uncompleted = srcData.todos.filter(t => !t.completed);
            if (uncompleted.length === 0) continue;

            const completedOnly = srcData.todos.filter(t => t.completed);
            const movedIds = new Set(uncompleted.map(t => t.id));
            const movedTexts = new Set(uncompleted.map(t => (t.text || '').trim()));

            srcData.todos = completedOnly;
            srcData.priorities = srcData.priorities.map(slot => {
                const norm = normalizePrioritySlot(slot);
                if ((norm.todoId && movedIds.has(norm.todoId)) || (!norm.todoId && movedTexts.has((norm.text || '').trim()))) {
                    return { text: '', todoId: null };
                }
                return norm;
            });
            await DayFlowDB.putDaily(dateKey, srcData);

            const nextKey = getNextDateKey(dateKey);
            const nextData = normalizeDayData(state.dailyCache.get(nextKey) || {});
            const existingIds = new Set(nextData.todos.map(t => t.id));

            uncompleted.forEach(todo => {
                if (!existingIds.has(todo.id)) {
                    nextData.todos.push({ ...todo, completed: false, scheduleId: null, start: '', end: '' });
                    existingIds.add(todo.id);
                    movedCount++;
                }
            });

            await DayFlowDB.putDaily(nextKey, nextData);
        }

        return movedCount;
    }

    // 기준일 주변 기간에 주기 규칙 반영 (강제 미루기 지정 날짜 존중 및 할 일 목록 함께 추가)
    async function applyRecurringRulesToDates(anchorDate = new Date()) {
        if (!Array.isArray(state.recurringRules) || state.recurringRules.length === 0) return;

        const rawOverrides = await DayFlowDB.getMeta(POSTPONED_OVERRIDES_META_KEY);
        const overridesObj = (rawOverrides && typeof rawOverrides === 'object') ? rawOverrides : {};
        const suppressedOriginalKeys = new Set(Object.keys(overridesObj));
        const forcedTargetEntries = Object.entries(overridesObj).map(([k, targetKey]) => {
            const [ruleId, origDateKey] = k.split('|');
            return { ruleId, origDateKey, targetKey };
        });

        const startCursor = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate() - 14);
        const endCursor = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate() + 90);

        const monthlyResolvedDateKeys = new Set();
        const yearMonthPairs = [];
        const ymSeen = new Set();

        const ymCursor = new Date(startCursor.getFullYear(), startCursor.getMonth(), 1);
        const ymEnd = new Date(endCursor.getFullYear(), endCursor.getMonth(), 1);
        while (ymCursor <= ymEnd) {
            const ymKey = `${ymCursor.getFullYear()}-${ymCursor.getMonth()}`;
            if (!ymSeen.has(ymKey)) {
                ymSeen.add(ymKey);
                yearMonthPairs.push({ year: ymCursor.getFullYear(), month: ymCursor.getMonth() });
            }
            ymCursor.setMonth(ymCursor.getMonth() + 1);
        }

        state.recurringRules.forEach(rule => {
            if (rule.frequency === 'monthly') {
                yearMonthPairs.forEach(({ year, month }) => {
                    const resolved = resolveMonthlyTargetDate(
                        year,
                        month,
                        rule.dayOfMonth,
                        rule.monthlyFallback || 'prev_workday'
                    );
                    monthlyResolvedDateKeys.add(`${rule.id}|${getDateKey(resolved)}`);
                });
            }
        });

        const cursor = new Date(startCursor);
        while (cursor <= endCursor) {
            const dateKey = getDateKey(cursor);
            const existingDay = normalizeDayData(state.dailyCache.get(dateKey) || {});
            let changed = false;

            state.recurringRules.forEach(rule => {
                if (suppressedOriginalKeys.has(`${rule.id}|${dateKey}`)) return;

                let matched = false;

                if (rule.frequency === 'daily') {
                    matched = !isNonWorkingDay(cursor);
                } else if (rule.frequency === 'weekly') {
                    matched = cursor.getDay() === Number(rule.weekday) && !isHolidayDate(cursor);
                } else if (rule.frequency === 'monthly') {
                    matched = monthlyResolvedDateKeys.has(`${rule.id}|${dateKey}`);
                }

                if (!matched) return;

                const scheduleId = `rec-${rule.id}-${dateKey}`;
                const alreadyScheduleExists = existingDay.schedules.some(
                    s => s.recurringRuleId === rule.id || s.id === scheduleId
                );
                if (!alreadyScheduleExists) {
                    existingDay.schedules.push({
                        id: scheduleId,
                        recurringRuleId: rule.id,
                        title: rule.title,
                        category: rule.category || 'work',
                        start: rule.start,
                        end: rule.end,
                        note: rule.note || '',
                        completed: false
                    });
                    changed = true;
                }

                const todoId = `rec-todo-${rule.id}-${dateKey}`;
                const alreadyTodoExists = existingDay.todos.some(
                    t => t.recurringRuleId === rule.id || t.id === todoId
                );
                if (!alreadyTodoExists) {
                    existingDay.todos.push({
                        id: todoId,
                        recurringRuleId: rule.id,
                        text: rule.title,
                        category: rule.category || 'work',
                        completed: false,
                        scheduleId,
                        start: rule.start,
                        end: rule.end
                    });
                    changed = true;
                }
            });

            forcedTargetEntries.forEach(({ ruleId, origDateKey, targetKey }) => {
                if (targetKey !== dateKey) return;
                const rule = state.recurringRules.find(r => r.id === ruleId);
                if (!rule) return;

                const movedScheduleId = `rec-${rule.id}-${dateKey}-moved-${origDateKey}`;
                const alreadyScheduleExists = existingDay.schedules.some(
                    s => s.id === movedScheduleId || (s.recurringRuleId === rule.id && s.postponedFrom === origDateKey)
                );
                if (!alreadyScheduleExists) {
                    existingDay.schedules.push({
                        id: movedScheduleId,
                        recurringRuleId: rule.id,
                        postponedFrom: origDateKey,
                        title: rule.title,
                        category: rule.category || 'work',
                        start: rule.start,
                        end: rule.end,
                        note: rule.note || '',
                        completed: false
                    });
                    changed = true;
                }

                const movedTodoId = `rec-todo-${rule.id}-${dateKey}-moved-${origDateKey}`;
                const alreadyTodoExists = existingDay.todos.some(
                    t => t.id === movedTodoId || (t.recurringRuleId === rule.id && t.postponedFrom === origDateKey)
                );
                if (!alreadyTodoExists) {
                    existingDay.todos.push({
                        id: movedTodoId,
                        recurringRuleId: rule.id,
                        postponedFrom: origDateKey,
                        text: rule.title,
                        category: rule.category || 'work',
                        completed: false,
                        scheduleId: movedScheduleId,
                        start: rule.start,
                        end: rule.end
                    });
                    changed = true;
                }
            });

            if (changed) {
                await DayFlowDB.putDaily(dateKey, existingDay);
            }

            cursor.setDate(cursor.getDate() + 1);
        }
    }

    // 구 localStorage 마이그레이션 및 초기 샘플 데이터 세팅
    async function initializeDatabaseAndSampleData() {
        await LocalCacheDB.open();
        await DayFlowDB.hydrateCaches();

        const savedPersonalMemo = await DayFlowDB.getMeta(CONSTANTS.PERSONAL_MEMO_META_KEY);
        state.personalMemoText = typeof savedPersonalMemo === 'string' ? savedPersonalMemo : '';

        const initialized = await DayFlowDB.getMeta(CONSTANTS.INIT_FLAG_KEY);
        if (initialized) return;

        const migratedDaily = {};
        const migratedWeekly = {};
        let hasLegacyData = false;

        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith(CONSTANTS.LEGACY_STORAGE_PREFIX)) {
                try {
                    const dateKey = key.replace(CONSTANTS.LEGACY_STORAGE_PREFIX, '');
                    migratedDaily[dateKey] = JSON.parse(localStorage.getItem(key));
                    hasLegacyData = true;
                } catch (e) {}
            } else if (key && key.startsWith(CONSTANTS.LEGACY_WEEKLY_PREFIX)) {
                try {
                    const weekKey = key.replace(CONSTANTS.LEGACY_WEEKLY_PREFIX, '');
                    migratedWeekly[weekKey] = JSON.parse(localStorage.getItem(key));
                    hasLegacyData = true;
                } catch (e) {}
            }
        }

        if (hasLegacyData) {
            await DayFlowDB.bulkImport(migratedDaily, migratedWeekly, {}, []);
            await DayFlowDB.setMeta(CONSTANTS.INIT_FLAG_KEY, true);
            return;
        }

        const today = new Date();
        const todayKey = getDateKey(today);
        const weekKey = getISOWeekKey(today);
        const monthKey = getMonthKey(today);

        const sampleWeeklyGoals = [
            { id: 'wg-1', text: '신규 프로젝트 1단계 기획 및 와이어프레임 완료', completed: false },
            { id: 'wg-2', text: '주 3회 이상 유산소 및 근력 운동 실천하기', completed: true },
            { id: 'wg-3', text: '주말 전까지 독서 1권 완독하기', completed: false }
        ];

        const sampleMonthlyGoals = [
            { id: 'mg-1', text: '12월 핵심 마일스톤 납품 및 검수 완료', completed: false },
            { id: 'mg-2', text: '연말 회고 및 내년 1분기 실행 계획 수립', completed: false }
        ];

        const sampleTodayData = {
            schedules: [
                {
                    id: 'sample-1',
                    title: '모닝 루틴 & 커피 타임',
                    category: 'personal',
                    start: '07:30',
                    end: '08:30',
                    note: '가벼운 스트레칭 및 오늘의 뉴스 브리핑 읽기',
                    completed: true
                },
                {
                    id: 'sample-2',
                    title: '오전 팀 스탠드업 미팅',
                    category: 'work',
                    start: '09:30',
                    end: '10:30',
                    note: '주간 스프린트 진행 상황 공유 및 이슈 체크',
                    completed: true
                },
                {
                    id: 'sample-3',
                    title: '핵심 프로젝트 기획안 작성 (딥워크)',
                    category: 'work',
                    start: '10:30',
                    end: '12:00',
                    note: '슬랙 알림 끄고 집중하기',
                    completed: false
                },
                {
                    id: 'sample-4',
                    title: '점심 식사 및 산책',
                    category: 'personal',
                    start: '12:00',
                    end: '13:00',
                    note: '근처 공원 15분 걷기',
                    completed: false
                },
                {
                    id: 'sample-5',
                    title: '클라이언트 미팅 및 피드백 정리',
                    category: 'work',
                    start: '14:30',
                    end: '16:00',
                    note: '회의록 노션에 업데이트',
                    completed: false
                },
                {
                    id: 'sample-6',
                    title: '퇴근 후 헬스장 유산소 & 근력 운동',
                    category: 'personal',
                    start: '19:00',
                    end: '20:30',
                    note: '운동복 챙기기',
                    completed: false
                }
            ],
            todos: [
                { id: 'todo-1', text: '이메일 답장 및 견적서 발송', category: 'work', completed: true },
                { id: 'todo-2', text: '디자인 시안 최종 검토하기', category: 'work', completed: false },
                { id: 'todo-3', text: '영양제 주문 및 택배 확인', category: 'personal', completed: false },
                { id: 'todo-4', text: '주말 독서 모임 책 2챕터 읽기', category: 'personal', completed: false }
            ],
            priorities: [
                { text: '신규 프로젝트 1차 기획서 초안 완성하기', todoId: null },
                { text: '클라이언트 미팅 핵심 요구사항 확정', todoId: null },
                { text: '퇴근 후 1시간 이상 운동하기', todoId: null }
            ],
            memo: '오전 집중력이 가장 좋으니 중요한 기획 업무는 오전에 배치하자. 물 자주 마시기!'
        };

        const initialDailyMap = { [todayKey]: sampleTodayData };

        const extraSamples = [
            { offset: -2, title: '주간 스프린트 킥오프', category: 'work', start: '10:00', end: '11:30', note: '이번 주 목표 배분' },
            { offset: -1, title: '디자인 시스템 리뷰', category: 'work', start: '15:00', end: '16:30', note: 'UI 컴포넌트 점검' },
            { offset: 1, title: '주말 브런치 & 가족 모임', category: 'personal', start: '11:30', end: '13:30', note: '예약 확인 필요' },
            { offset: 3, title: '월간 성과 지표 보고', category: 'work', start: '14:00', end: '15:30', note: 'KPI 대시보드 공유' },
            { offset: 6, title: '치과 정기 검진', category: 'personal', start: '10:30', end: '11:30', note: '스케일링 예약' }
        ];

        extraSamples.forEach((ex, idx) => {
            const d = new Date(today);
            d.setDate(today.getDate() + ex.offset);
            const k = getDateKey(d);
            if (k !== todayKey && !state.dailyCache.has(k)) {
                initialDailyMap[k] = {
                    schedules: [{
                        id: `sample-extra-${idx}`,
                        title: ex.title,
                        category: ex.category,
                        start: ex.start,
                        end: ex.end,
                        note: ex.note,
                        completed: ex.offset < 0
                    }],
                    todos: [],
                    priorities: [],
                    memo: ''
                };
            }
        });

        await DayFlowDB.bulkImport(initialDailyMap, { [weekKey]: sampleWeeklyGoals }, { [monthKey]: sampleMonthlyGoals }, []);
        await DayFlowDB.setMeta(CONSTANTS.INIT_FLAG_KEY, true);
    }

    global.DayFlowStorage = {
        LocalCacheDB,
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
    };
})(window);
