/**
 * js/config.js
 * Supabase 설정, 상수, 공휴일 데이터, 인메모리 캐시 및 전역 애플리케이션 상태
 */
(function (global) {
    'use strict';

    // =====================================================================
    // Supabase 프로젝트 설정
    // =====================================================================
    const SUPABASE_URL = 'https://ocghxynajjbkpbyljxzg.supabase.co';
    const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9jZ2h4eW5hampia3BieWxqeHpnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2OTg4MTksImV4cCI6MjA5MTI3NDgxOX0.weaiOCV0UMjsfSmEI_WU_0L4qJUOGRrtoWEwPKN26is';

    const hasSupabaseConfig =
        typeof SUPABASE_URL === 'string' &&
        SUPABASE_URL.startsWith('https://') &&
        !SUPABASE_URL.includes('YOUR_SUPABASE_PROJECT_URL') &&
        typeof SUPABASE_ANON_KEY === 'string' &&
        SUPABASE_ANON_KEY.length > 20 &&
        !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY');

    const supabaseClient = (hasSupabaseConfig && global.supabase && typeof global.supabase.createClient === 'function')
        ? global.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
        : null;

    // 타임라인 및 시간 설정 상수
    const CONSTANTS = {
        START_HOUR: 6,          // 06:00
        END_HOUR: 24,           // 24:00 (23:59까지 표시)
        PIXELS_PER_HOUR: 32,    // 1시간 = 32px
        ALL_DAY_START: '08:30',
        ALL_DAY_END: '17:30',

        // IndexedDB 및 스토어명
        DB_NAME: 'dayflow_db_v1',
        DB_VERSION: 3,
        STORE_DAILY: 'daily_entries',
        STORE_WEEKLY: 'weekly_goals',
        STORE_MONTHLY: 'monthly_goals',
        STORE_RECURRING: 'recurring_rules',
        STORE_META: 'app_meta',

        // 마이그레이션 및 메타 키
        LEGACY_STORAGE_PREFIX: 'dayflow_data_',
        LEGACY_WEEKLY_PREFIX: 'dayflow_weekly_',
        INIT_FLAG_KEY: 'dayflow_supabase_initialized_v1',
        PERSONAL_MEMO_META_KEY: 'dayflow_personal_memo_v1'
    };

    // 양력 고정 공휴일
    const FIXED_SOLAR_HOLIDAYS = new Set([
        '01-01', // 신정
        '03-01', // 삼일절
        '05-05', // 어린이날
        '06-06', // 현충일
        '08-15', // 광복절
        '10-03', // 개천절
        '10-09', // 한글날
        '12-25'  // 성탄절
    ]);

    // 명절 및 대체공휴일 목록
    const EXTRA_HOLIDAY_KEYS = new Set([
        // 2026년
        '2026-02-16', '2026-02-17', '2026-02-18',
        '2026-05-24', '2026-05-25',
        '2026-09-24', '2026-09-25', '2026-09-26',
        // 2027년
        '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09',
        '2027-05-13',
        '2027-08-16',
        '2027-09-14', '2027-09-15', '2027-09-16',
        '2027-10-04'
    ]);

    // 인메모리 캐시 및 공유 상태
    const state = {
        dailyCache: new Map(),
        weeklyCache: new Map(),
        monthlyCache: new Map(),
        recurringRules: [],
        personalMemoText: '',
        currentDate: new Date(),
        currentView: 'day',       // 'day' | 'week' | 'month'
        currentFilter: 'all',     // 'all' | 'work' | 'personal'
        mobilePane: 'manage',     // 'manage' | 'detail'
        dayData: {
            schedules: [],
            todos: [],
            priorities: [
                { text: '', todoId: null },
                { text: '', todoId: null },
                { text: '', todoId: null }
            ],
            memo: ''
        },
        weeklyGoals: [],
        monthlyGoals: [],
        returnToOverviewAfterEdit: false,
        isDateRangeMode: false,
        activeTimePickerTodoId: null
    };

    global.DayFlowConfig = {
        supabaseClient,
        CONSTANTS,
        FIXED_SOLAR_HOLIDAYS,
        EXTRA_HOLIDAY_KEYS,
        state
    };
})(window);
