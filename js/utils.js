/**
 * js/utils.js
 * 날짜 계산, 공휴일 판별, 시간 포맷 변환, 데이터 정규화 및 토스트/XSS 유틸리티
 */
(function (global) {
    'use strict';

    const { CONSTANTS, FIXED_SOLAR_HOLIDAYS, EXTRA_HOLIDAY_KEYS } = global.DayFlowConfig;

    function normalizePrioritySlot(item) {
        if (typeof item === 'string') {
            return { text: item, todoId: null };
        }
        if (item && typeof item === 'object') {
            return {
                text: typeof item.text === 'string' ? item.text : '',
                todoId: item.todoId || null
            };
        }
        return { text: '', todoId: null };
    }

    function normalizeDayData(raw) {
        const rawPriorities = Array.isArray(raw?.priorities) ? raw.priorities : [];
        return {
            schedules: Array.isArray(raw?.schedules) ? raw.schedules : [],
            todos: Array.isArray(raw?.todos) ? raw.todos : [],
            priorities: [
                normalizePrioritySlot(rawPriorities[0]),
                normalizePrioritySlot(rawPriorities[1]),
                normalizePrioritySlot(rawPriorities[2])
            ],
            memo: raw?.memo || ''
        };
    }

    function mapRecurringRowToRule(row) {
        return {
            id: row.id,
            title: row.title,
            frequency: row.frequency,
            weekday: Number(row.weekday ?? 1),
            dayOfMonth: Number(row.day_of_month ?? row.dayOfMonth ?? 1),
            monthlyFallback: row.monthly_fallback || row.monthlyFallback || 'prev_workday',
            category: row.category || 'work',
            start: row.start_time || row.start || '09:00',
            end: row.end_time || row.end || '10:00',
            note: row.note || '',
            createdAt: row.created_at || row.createdAt || new Date().toISOString()
        };
    }

    function mapRuleToRecurringRow(rule) {
        return {
            id: rule.id,
            title: rule.title,
            frequency: rule.frequency,
            weekday: Number(rule.weekday ?? 1),
            day_of_month: Number(rule.dayOfMonth ?? 1),
            monthly_fallback: rule.monthlyFallback || 'prev_workday',
            category: rule.category || 'work',
            start_time: rule.start,
            end_time: rule.end,
            note: rule.note || '',
            created_at: rule.createdAt || new Date().toISOString()
        };
    }

    function getDateKey(date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function getMonthKey(date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        return `${y}-${m}`;
    }

    function parseDateKey(dateKey) {
        const [y, m, d] = dateKey.split('-').map(Number);
        return new Date(y, m - 1, d);
    }

    function getNextDateKey(dateKey) {
        const d = parseDateKey(dateKey);
        d.setDate(d.getDate() + 1);
        return getDateKey(d);
    }

    function enumerateDateKeys(startKey, endKey) {
        const start = parseDateKey(startKey);
        const end = parseDateKey(endKey);
        const keys = [];
        const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
        const target = new Date(end.getFullYear(), end.getMonth(), end.getDate());
        while (cursor <= target) {
            keys.push(getDateKey(cursor));
            cursor.setDate(cursor.getDate() + 1);
        }
        return keys;
    }

    function isWeekendDate(dateObj) {
        const day = dateObj.getDay();
        return day === 0 || day === 6;
    }

    function isHolidayDate(dateObj) {
        const dateKey = getDateKey(dateObj);
        if (EXTRA_HOLIDAY_KEYS.has(dateKey)) return true;
        const mmdd = `${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
        return FIXED_SOLAR_HOLIDAYS.has(mmdd);
    }

    function isNonWorkingDay(dateObj) {
        return isWeekendDate(dateObj) || isHolidayDate(dateObj);
    }

    function resolveMonthlyTargetDate(year, month, desiredDay, fallbackMode = 'prev_workday') {
        const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
        const clampedDay = Math.min(Math.max(1, Number(desiredDay) || 1), lastDayOfMonth);
        let candidate = new Date(year, month, clampedDay);

        if (!isNonWorkingDay(candidate)) {
            return candidate;
        }

        if (fallbackMode === 'prev_friday') {
            const dayOfWeek = candidate.getDay();
            let diffToFriday = 5 - dayOfWeek;
            if (diffToFriday > 0) {
                diffToFriday -= 7;
            }
            candidate.setDate(candidate.getDate() + diffToFriday);
            while (isNonWorkingDay(candidate)) {
                candidate.setDate(candidate.getDate() - 1);
            }
            return candidate;
        }

        while (isNonWorkingDay(candidate)) {
            candidate.setDate(candidate.getDate() - 1);
        }
        return candidate;
    }

    function formatRecurringRuleLabel(rule) {
        const weekdayNames = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
        if (rule.frequency === 'daily') return '매일 · 주말·공휴일 제외';
        if (rule.frequency === 'weekly') return `매주 ${weekdayNames[Number(rule.weekday)] || '월요일'} · 공휴일 제외`;
        if (rule.frequency === 'monthly') {
            const modeText = rule.monthlyFallback === 'prev_friday' ? '전주 금요일 지정' : '전날 지정';
            return `매달 ${Number(rule.dayOfMonth) || 1}일 · 주말/공휴일 시 ${modeText}`;
        }
        return '주기 반복';
    }

    function getWeekDays(date) {
        const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const day = d.getDay();
        const diffToMonday = day === 0 ? -6 : 1 - day;
        const monday = new Date(d);
        monday.setDate(d.getDate() + diffToMonday);

        const days = [];
        for (let i = 0; i < 7; i++) {
            const item = new Date(monday);
            item.setDate(monday.getDate() + i);
            days.push(item);
        }
        return days;
    }

    function getISOWeekKey(date) {
        const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
        const dayNum = d.getUTCDay() || 7;
        d.setUTCDate(d.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
        const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
        return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    }

    function getWeekDisplayLabel(date) {
        const isoKey = getISOWeekKey(date);
        const weekCode = isoKey.split('-')[1];
        const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const day = d.getDay() || 7;
        d.setDate(d.getDate() + 4 - day);
        const month = d.getMonth() + 1;
        const firstDayOfMonth = new Date(d.getFullYear(), d.getMonth(), 1);
        const firstDayWeekday = firstDayOfMonth.getDay() || 7;
        const weekOfMonth = Math.ceil((d.getDate() + firstDayWeekday - 1) / 7);
        return `${month}월 ${weekOfMonth}주차 (${weekCode})`;
    }

    function getMonthDisplayLabel(date) {
        return `${date.getFullYear()}년 ${date.getMonth() + 1}월`;
    }

    function formatKoreanDate(date) {
        const days = ['일', '월', '화', '수', '목', '금', '토'];
        const y = date.getFullYear();
        const m = date.getMonth() + 1;
        const d = date.getDate();
        const dayName = days[date.getDay()];
        return `${y}년 ${m}월 ${d}일 (${dayName})`;
    }

    function formatShortDate(date) {
        const days = ['일', '월', '화', '수', '목', '금', '토'];
        return `${date.getMonth() + 1}/${date.getDate()} (${days[date.getDay()]})`;
    }

    function isToday(date) {
        return getDateKey(date) === getDateKey(new Date());
    }

    function timeToMinutes(timeStr) {
        if (!timeStr) return 0;
        const [h, m] = timeStr.split(':').map(Number);
        return h * 60 + m;
    }

    function minutesToTime(mins) {
        const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
        const h = Math.floor(clamped / 60);
        const m = clamped % 60;
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }

    function buildTimeOptionsHtml(selectedVal) {
        let html = '';
        for (let h = CONSTANTS.START_HOUR; h <= 23; h++) {
            for (const m of [0, 30]) {
                const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
                html += `<option value="${timeStr}" ${timeStr === selectedVal ? 'selected' : ''}>${timeStr}</option>`;
            }
        }
        html += `<option value="23:59" ${selectedVal === '23:59' ? 'selected' : ''}>23:59</option>`;
        return html;
    }

    let toastTimer;
    function showToast(msg) {
        const toast = document.getElementById('toast-notification');
        const toastMsg = document.getElementById('toast-message');
        if (!toast || !toastMsg) return;
        toastMsg.textContent = msg;
        toast.classList.remove('translate-y-20', 'opacity-0');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toast.classList.add('translate-y-20', 'opacity-0');
        }, 2400);
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    global.DayFlowUtils = {
        normalizePrioritySlot,
        normalizeDayData,
        mapRecurringRowToRule,
        mapRuleToRecurringRow,
        getDateKey,
        getMonthKey,
        parseDateKey,
        getNextDateKey,
        enumerateDateKeys,
        isWeekendDate,
        isHolidayDate,
        isNonWorkingDay,
        resolveMonthlyTargetDate,
        formatRecurringRuleLabel,
        getWeekDays,
        getISOWeekKey,
        getWeekDisplayLabel,
        getMonthDisplayLabel,
        formatKoreanDate,
        formatShortDate,
        isToday,
        timeToMinutes,
        minutesToTime,
        buildTimeOptionsHtml,
        showToast,
        escapeHtml
    };
})(window);
