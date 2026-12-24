// منع تهنيجة التابين
window.addEventListener('storage', (e) => {
    if (e.key === 'safira_app_data') {
        console.log('البيانات اتغيرت في تاب تاني - بحدث');
        location.reload();
    }
});

try {
    window.transferredShipmentsCache = JSON.parse(localStorage.getItem('safira_transferred_cache') || '[]');
    if (!Array.isArray(window.transferredShipmentsCache)) {
        window.transferredShipmentsCache = [];
    }
} catch (e) {
    window.transferredShipmentsCache = [];
}

// 1. الإعدادات والمتغيرات العامة
// ==========================================
const API_BASE_URL = 'https://safira-logistic.vercel.app/api';
const API_BASE = API_BASE_URL;

let currentUser = null;
let selectedGovernorateFilter = null;
let activeChatCustomerId = null;
let currentSelectedCourierId = null;
let currentSelectedMerchantId = null;
let deletingShipmentId = null;
let currentTab = 'overview';
let myChartInstance = null;
let __safiraSyncPromise = null;

window.appData = window.appData || {
    users: {
        merchants: [],
        couriers: [],
        merchantRequests: []
    },
    merchants: [],
    couriers: [],
    payoutRequests: [],
    settlementRequests: [],
    merchantPricing: [],
    courierPricing: [],
    cairoMerchantPricing: [],
    cairoCourierCommission: [],
    shipments: [],
    financeTransactions: [],
    chatMessages: {},
    incomes: [],
    expenses: [],
    staffUsers: []
};
let appData = window.appData;

window.onload = async function () {
    // 1. إظهار شاشة الترحيب وجلب البيانات السحابية فوراً وقبل أي شيء
    const splash = document.getElementById('splashScreen');

    try {
        if (typeof loadCloudData === 'function') {
            await loadCloudData();
        }
    } catch (err) {
        console.error("Background initial sync error:", err);
    } finally {
        // 2. إخفاء شاشة الترحيب بسلاسة بعد انتهاء الجلب
        if (splash) {
            splash.classList.add('opacity-0', 'pointer-events-none');
            setTimeout(() => splash.remove(), 500);
        }
    }

    // 3. التحقق من حالة تسجيل الدخول (بدون إعادة جلب السحابة مرة تانية)
    checkLoginState(false);
};

async function runLockedCloudSync(fetcher) {
    if (__safiraSyncPromise) return __safiraSyncPromise;
    __safiraSyncPromise = (async () => {
        try {
            return await fetcher();
        } finally {
            __safiraSyncPromise = null;
        }
    })();
    return __safiraSyncPromise;
}




function bindSafeTreasurySubmit(form, handler) {
    if (!form || form.dataset.safeBound === '1') return;
    form.dataset.safeBound = '1';

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (form.dataset.submitting === '1') return;

        form.dataset.submitting = '1';
        const btns = Array.from(form.querySelectorAll('button[type="submit"], .save-treasury-btn'));
        btns.forEach(b => { b.disabled = true; b.style.pointerEvents = 'none'; });

        try {
            await handler(form, e);
        } finally {
            delete form.dataset.submitting;
            btns.forEach(b => { b.disabled = false; b.style.pointerEvents = ''; });
        }
    });
}


function getCurrentUserName() {
    if (typeof currentUser !== 'undefined' && currentUser) {
        return currentUser.name || currentUser.username || currentUser.email || currentUser.phone || 'الإدارة';
    }
    if (typeof currentAdmin !== 'undefined' && currentAdmin) {
        return currentAdmin.name || 'الإدارة';
    }
    try {
        const raw = sessionStorage.getItem('safira_current_user')
            || localStorage.getItem('currentUser')
            || localStorage.getItem('adminName')
            || '';
        if (!raw) return 'الإدارة';
        try {
            const parsed = JSON.parse(raw);
            return parsed.name || parsed.username || parsed.email || raw;
        } catch (e) {
            return raw;
        }
    } catch (e) {
        return 'الإدارة';
    }
}
window.getCurrentUserName = getCurrentUserName;

// دالة التأمين لبيانات التطبيق
function ensureAppDataStructure() {
    if (typeof window.appData === 'undefined' || !window.appData || typeof window.appData !== 'object') {
        window.appData = {};
    }
    appData = window.appData;
    appData.users = appData.users && typeof appData.users === 'object' ? appData.users : {};
    appData.users.merchants = Array.isArray(appData.users.merchants) ? appData.users.merchants : [];
    appData.users.couriers = Array.isArray(appData.users.couriers) ? appData.users.couriers : [];
    appData.users.merchantRequests = Array.isArray(appData.users.merchantRequests) ? appData.users.merchantRequests : [];
    appData.shipments = Array.isArray(appData.shipments) ? appData.shipments : [];
    appData.merchants = Array.isArray(appData.merchants) ? appData.merchants : [];
    appData.couriers = Array.isArray(appData.couriers) ? appData.couriers : [];
    appData.payoutRequests = Array.isArray(appData.payoutRequests) ? appData.payoutRequests : [];
    appData.settlementRequests = Array.isArray(appData.settlementRequests) ? appData.settlementRequests : [];
    appData.expenses = Array.isArray(appData.expenses) ? appData.expenses : [];
    appData.financeTransactions = Array.isArray(appData.financeTransactions) ? appData.financeTransactions : [];
    appData.incomes = Array.isArray(appData.incomes) ? appData.incomes : [];
    appData.chatMessages = appData.chatMessages && typeof appData.chatMessages === 'object' ? appData.chatMessages : {};
    appData.staffUsers = Array.isArray(appData.staffUsers) ? appData.staffUsers : [];
}

function getNestedValue(obj, path) {
    if (!obj || !path) return undefined;
    return String(path).split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
}
window.getNestedValue = getNestedValue;

// دالة الإشعارات العامة
function showNotification(msg, type = 'success') {
    const colorClass = type === 'success'
        ? 'bg-emerald-600'
        : type === 'warning'
            ? 'bg-amber-600'
            : type === 'info'
                ? 'bg-blue-600'
                : 'bg-rose-600';

    const iconClass = type === 'success'
        ? 'fa-check text-emerald-200'
        : (type === 'warning' || type === 'info')
            ? 'fa-circle-info'
            : 'fa-triangle-exclamation';

    const notif = document.createElement('div');
    notif.className = `fixed bottom-6 right-6 px-6 py-3 rounded-xl shadow-2xl z-50 text-xs font-bold text-white transition transform duration-300 ${colorClass}`;
    notif.innerHTML = `<i class="fa-solid ${iconClass} ml-2"></i>${msg}`;
    document.body.appendChild(notif);
    setTimeout(() => notif.remove(), 4000);
}

function generateId() {
    return '_' + Math.random().toString(36).slice(2, 11);
}
async function loadCloudData() {
    if (typeof ensureAppDataStructure === 'function') ensureAppDataStructure();

    try {
        if (typeof showNotification === 'function') {
            showNotification("... جاري جلب البيانات من السيرفر السحابي", "info");
        }

        // جمع معرفات الشحنات المحذوفة محلياً لتفادي عودتها للجدول النشط
        const deletedIdsSet = new Set();
        try {
            const archivedShipments = (typeof getAllSoftDeletedForCategory === 'function')
                ? getAllSoftDeletedForCategory('shipments')
                : JSON.parse(localStorage.getItem('safira_deleted_shipments') || '[]');
            if (Array.isArray(archivedShipments)) {
                archivedShipments.forEach(item => {
                    const idVal = item && (item.id || item._id || item.code || item.waybill);
                    if (idVal !== undefined && idVal !== null && String(idVal).trim() !== '') {
                        deletedIdsSet.add(String(idVal).trim());
                    }
                });
            }
        } catch (e) {}

        const getShipmentKeys = (s) => {
            if (!s) return [];
            return [s.id, s._id, s.code, s.waybill]
                .filter(v => v !== undefined && v !== null && String(v).trim() !== '')
                .map(v => String(v).trim());
        };

        // 1. جلب الشحنات
        const shipmentsRes = await fetch(`${API_BASE_URL}/shipments`, { cache: 'no-store' }).catch(() => null);
        if (shipmentsRes && shipmentsRes.ok) {
            const data = await shipmentsRes.json();
            const list = data.shipments || data.data || data || [];
            if (Array.isArray(list) && list.length > 0) {
                const previousShipments = Array.isArray(appData.shipments) ? appData.shipments.slice() : [];

                const activeShipments = list.filter(serverShipment => {
                    if (!serverShipment) return false;
                    const sKeys = getShipmentKeys(serverShipment);
                    const sId = sKeys[0] || '';
                    const isMarkedDeleted = Boolean(serverShipment.isDeleted) || sKeys.some(k => deletedIdsSet.has(k));

                    if (isMarkedDeleted && typeof recordSoftDelete === 'function') {
                        const alreadyArchived = sKeys.some(k => deletedIdsSet.has(k));
                        if (!alreadyArchived) {
                            recordSoftDelete(
                                'shipments',
                                serverShipment,
                                serverShipment.deleteReason || 'محذوفة من السيرفر',
                                serverShipment.deletedBy || null
                            );
                            sKeys.forEach(k => deletedIdsSet.add(k));
                        }
                    }

                    return !isMarkedDeleted;
                });

                appData.shipments = activeShipments.map(serverShipment => {
                    const serverKeys = new Set(getShipmentKeys(serverShipment));
                    const localMatch = previousShipments.find(loc =>
                        loc && getShipmentKeys(loc).some(k => serverKeys.has(k))
                    );

                    if (!localMatch) return serverShipment;

                    const merged = { ...serverShipment };

                    // منع عودة الشحنات التي تم إسنادها للمندوب لجدول المخزن
                    if (!merged.status && (localMatch.status === 'مع المندوب' || localMatch.courierAssigned)) {
                        return localMatch;
                    }

                    // حماية اعتماد المرتجع المحلي إذا كان أحدث من نسخة السيرفر أو السيرفر لم يسجله بعد
                    const localApproved =
                        localMatch.warehouseApproved === true ||
                        String(localMatch.warehouseReturnStatus || '').trim() === 'approved';
                    const serverApproved =
                        merged.warehouseApproved === true ||
                        String(merged.warehouseReturnStatus || '').trim() === 'approved';

                    const localTime = Date.parse(localMatch.updatedAt || localMatch.warehouseApprovedAt || 0) || 0;
                    const serverTime = Date.parse(merged.updatedAt || merged.warehouseApprovedAt || 0) || 0;

                    if (localApproved && (!serverApproved || localTime >= serverTime)) {
                        merged.warehouseApproved = true;
                        merged.warehouseReturnStatus = 'approved';
                        merged.warehouseApprovedAt = localMatch.warehouseApprovedAt || merged.warehouseApprovedAt || localMatch.updatedAt;
                        merged.warehouseReceivedAt = localMatch.warehouseReceivedAt || merged.warehouseReceivedAt || localMatch.updatedAt;
                        merged.warehouseApprovedBy = localMatch.warehouseApprovedBy || merged.warehouseApprovedBy;
                        merged.status = localMatch.status || merged.status || 'في المخزن';
                        merged.updatedAt = localMatch.updatedAt || merged.updatedAt;
                    }

                    return merged;
                });
            }
        }

        // 2. جلب المناديب
        const couriersRes = await fetch(`${API_BASE_URL}/couriers`, { cache: 'no-store' }).catch(() => null);
        if (couriersRes && couriersRes.ok) {
            const data = await couriersRes.json();
            const list = data.couriers || data.data || data || [];
            if (Array.isArray(list) && list.length > 0) {
                appData.couriers = list;
                if (!appData.users) appData.users = {};
                appData.users.couriers = list;
            }
        }

        // 3. جلب التجار (Merchants) لضمان عدم اختفاء بياناتهم
        const merchantsRes = await fetch(`${API_BASE_URL}/merchants`, { cache: 'no-store' }).catch(() => null);
        if (merchantsRes && merchantsRes.ok) {
            const data = await merchantsRes.json();
            const list = data.merchants || data.data || data || [];
            if (Array.isArray(list) && list.length > 0) {
                appData.merchants = list;
                if (!appData.users) appData.users = {};
                appData.users.merchants = list;
            }
        }

        if (typeof saveDataSafe === 'function') saveDataSafe();
        else if (typeof saveData === 'function') saveData(appData);

        // تحديث كافة واجهات العرض والصفحات تلقائياً دون استثناء
        if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
        if (typeof renderWarehouseTables === 'function') renderWarehouseTables();
        if (typeof renderMerchantsSection === 'function') renderMerchantsSection();
        if (typeof renderCouriersSection === 'function') renderCouriersSection();
        if (typeof renderFinancePage === 'function') renderFinancePage();
        if (typeof renderOverviewStats === 'function') renderOverviewStats();
        if (typeof renderSoftDeleteData === 'function') renderSoftDeleteData();

        if (typeof showNotification === 'function') {
            showNotification("تم تحديث البيانات بنجاح!", "success");
        }
    } catch (err) {
        console.error("Cloud fetch error:", err);
        if (typeof showNotification === 'function') {
            showNotification("تعذر الاتصال بالسيرفر، العرض من التخزين المحلي.", "warning");
        }
    }
}
window.loadCloudData = loadCloudData;

function checkLoginState(shouldFetchCloud = true) {
    const userStr = sessionStorage.getItem('safira_current_user');
    const loginOverlay = document.getElementById('loginOverlay');
    const mainDashboard = document.getElementById('mainDashboard');

    if (userStr) {
        try {
            currentUser = JSON.parse(userStr);
            loginOverlay?.classList.add('hidden');
            mainDashboard?.classList.remove('hidden');

            initDashboardWithRoleDetails();
            if (shouldFetchCloud && typeof loadCloudData === 'function') {
                loadCloudData();
            }
            return;
        } catch (e) {}
    }
    loginOverlay?.classList.remove('hidden');
    mainDashboard?.classList.add('hidden');
}

function initDashboardWithRoleDetails() {
    if (!currentUser) return;

    const nameEl = document.getElementById('currentLoggedInName');
    const initialEl = document.getElementById('currentLoggedInInitial');
    if (nameEl) nameEl.innerText = currentUser.name || "مستخدم النظام";
    if (initialEl) initialEl.innerText = (currentUser.name || "م").charAt(0);

    const roleBadge = document.getElementById('currentUserRoleBadge');
    const roleText = document.getElementById('currentLoggedInRoleText');

    const roleNames = {
        'owner': { badge: 'الأونر / مدير عام', text: 'صلاحيات كاملة للمنظومة' },
        'manager': { badge: 'المدير التنفيذي', text: 'جميع الصلاحيات عدا الإعدادات' },
        'accountant': { badge: 'المحاسب المالي', text: 'إدارة الخزينة والنظرة العامة' },
        'warehouse': { badge: 'مسئول المخزن', text: 'إدارة الشحنات والمخزن والمرتجعات' },
        'customer_service': { badge: 'خدمة العملاء', text: 'إدارة الشحنات والشات المباشر' }
    };

    const roleKey = (currentUser.role || 'owner').toLowerCase().trim();
    const details = roleNames[roleKey] || { badge: 'موظف تشغيل', text: 'صلاحيات مخصصة' };

    if (roleBadge) roleBadge.innerText = details.badge;
    if (roleText) roleText.innerText = details.text;

    if (typeof renderTabs === 'function') renderTabs();
    if (typeof initDashboard === 'function') initDashboard();
}

function logout() {
    sessionStorage.removeItem('safira_current_user');
    currentUser = null;
    checkLoginState(false);
    showNotification("تم تسجيل الخروج بنجاح", "success");
}

function initDashboard() {
    if (!currentUser) return;

    const nameEl = document.getElementById('currentLoggedInName');
    const initialEl = document.getElementById('currentLoggedInInitial');
    if (nameEl) nameEl.innerText = currentUser.name || "مستخدم";
    if (initialEl) initialEl.innerText = (currentUser.name || "M").charAt(0);

    if (typeof renderTabs === 'function') renderTabs();
    if (typeof renderOverviewStats === 'function') renderOverviewStats();
    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();
    if (typeof renderCustomersList === 'function') renderCustomersList();
    if (typeof renderMerchantsSection === 'function') renderMerchantsSection();
    if (typeof renderCouriersSection === 'function') renderCouriersSection();
    if (typeof renderFinancePage === 'function') renderFinancePage();
    if (typeof renderCourierFinancialTables === 'function') renderCourierFinancialTables();
    if (typeof renderChart === 'function') renderChart();
    if (typeof loadMerchantsTable === 'function') loadMerchantsTable();
    if (typeof loadCouriersTable === 'function') loadCouriersTable();
}

// ==========================================
// إدارة المستخدمين والصلاحيات الدقيقة
// ==========================================
const ALL_SYSTEM_TABS = [
    { id: 'overview', name: 'نظرة عامة', icon: 'fa-chart-pie' },
    { id: 'shipments', name: 'إدارة الشحنات', icon: 'fa-boxes-stacked' },
    { id: 'warehouse', name: 'المخزن والمرتجعات', icon: 'fa-warehouse' },
    { id: 'customers', name: 'خدمة العملاء والشات', icon: 'fa-headset' },
    { id: 'merchants', name: 'إدارة التجار', icon: 'fa-store' },
    { id: 'couriers', name: 'المناديب الميدانيون', icon: 'fa-motorcycle' },
    { id: 'finance', name: 'الخزينة والمصروفات', icon: 'fa-wallet' },
    { id: 'settings', name: 'إعدادات النظام', icon: 'fa-gear' }
];

const ROLE_PERMISSION_PRESETS = {
    manager: {
        tabs: ['overview', 'shipments', 'warehouse', 'customers', 'merchants', 'couriers', 'finance'],
        actions: { delete: false, settle: true, edit_rates: true, manage_users: false }
    },
    accountant: {
        tabs: ['overview', 'finance'],
        actions: { delete: false, settle: true, edit_rates: false, manage_users: false }
    },
    warehouse: {
        tabs: ['shipments', 'warehouse'],
        actions: { delete: false, settle: false, edit_rates: false, manage_users: false }
    },
    customer_service: {
        tabs: ['shipments', 'customers'],
        actions: { delete: false, settle: false, edit_rates: false, manage_users: false }
    },
    custom: {
        tabs: ['overview', 'shipments'],
        actions: { delete: false, settle: false, edit_rates: false, manage_users: false }
    }
};

// ==========================================
// تسجيل دخول صارم (سيرفر معتمد أو مستخدم مسجّل ومفعّل فقط)
// ==========================================
async function handleLogin(event) {
    if (event && typeof event.preventDefault === 'function') {
        event.preventDefault();
    }

    const uInputEl = document.getElementById('loginUser');
    const pInputEl = document.getElementById('loginPass');
    const u = uInputEl && typeof uInputEl.value === 'string' ? uInputEl.value.trim() : '';
    const p = pInputEl && typeof pInputEl.value === 'string' ? pInputEl.value.trim() : '';

    if (!u || !p) {
        if (typeof showNotification === 'function') {
            showNotification('يرجى إدخال اسم المستخدم وكلمة المرور', 'error');
        }
        return;
    }

    const activateSession = (userObj) => {
        if (typeof currentUser !== 'undefined') {
            currentUser = userObj;
        } else {
            window.currentUser = userObj;
        }
        sessionStorage.setItem('safira_current_user', JSON.stringify(userObj));
        document.getElementById('loginOverlay')?.classList.add('hidden');
        document.getElementById('mainDashboard')?.classList.remove('hidden');
        if (typeof initDashboardWithRoleDetails === 'function') {
            initDashboardWithRoleDetails();
        }
    };

    // 1. التحقق من مستخدم مسجّل ومفعّل في جدول الإدارة
    const staffList = (typeof getStaffUsersList === 'function') ? getStaffUsersList() : [];
    const matchedStaff = Array.isArray(staffList)
        ? staffList.find(s =>
            s &&
            String(s.username || '').trim().toLowerCase() === u.toLowerCase() &&
            String(s.password || '') === p
        )
        : null;

    if (matchedStaff) {
        if (matchedStaff.active === false) {
            if (typeof showNotification === 'function') {
                showNotification('هذا الحساب موقوف حالياً', 'error');
            }
            return;
        }

        const staffUser = {
            ...matchedStaff,
            name: matchedStaff.name || matchedStaff.username,
            username: matchedStaff.username,
            allowedTabs: Array.isArray(matchedStaff.allowedTabs) ? matchedStaff.allowedTabs : [],
            permissions: (matchedStaff.permissions && typeof matchedStaff.permissions === 'object')
                ? matchedStaff.permissions
                : {}
        };
        delete staffUser.password;

        activateSession(staffUser);
        if (typeof showNotification === 'function') {
            showNotification(`مرحباً بك ${staffUser.name}`, 'success');
        }
        return;
    }

    // 2. التحقق الحقيقي عبر السيرفر فقط
    const baseUrl = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
        ? String(API_BASE_URL).replace(/\/+$/, '')
        : '';

    try {
        const res = await fetch(`${baseUrl}/admin-login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: u, password: p })
        });

        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
            throw new Error('استجابة غير صالحة من السيرفر');
        }

        const data = await res.json();
        const serverUser = data.user || data.admin || data.staff || data.data || null;
        const isAuthenticated = Boolean(
            res.ok &&
            data &&
            data.success !== false &&
            (data.token || serverUser || data.username || data.userName || data.id || data._id)
        );

        if (!isAuthenticated) {
            if (typeof showNotification === 'function') {
                showNotification((data && data.message) || 'بيانات الدخول غير صحيحة', 'error');
            }
            return;
        }

        const mergedUser = (serverUser && typeof serverUser === 'object')
            ? { ...serverUser }
            : { ...(typeof data === 'object' ? data : {}) };

        if (mergedUser.active === false) {
            if (typeof showNotification === 'function') {
                showNotification('هذا الحساب موقوف حالياً', 'error');
            }
            return;
        }

        mergedUser.username = mergedUser.username || mergedUser.userName || u;
        mergedUser.name = mergedUser.name || mergedUser.fullName || mergedUser.username;
        if (data.token && !mergedUser.token) mergedUser.token = data.token;
        if (Array.isArray(data.allowedTabs) && !Array.isArray(mergedUser.allowedTabs)) {
            mergedUser.allowedTabs = data.allowedTabs;
        }
        if (data.permissions && typeof data.permissions === 'object' && !mergedUser.permissions) {
            mergedUser.permissions = data.permissions;
        }
        delete mergedUser.password;

        activateSession(mergedUser);
        if (typeof loadCloudData === 'function') {
            await loadCloudData();
        }
        if (typeof showNotification === 'function') {
            showNotification('تم تسجيل الدخول بنجاح', 'success');
        }
    } catch (err) {
        if (typeof showNotification === 'function') {
            showNotification('تعذر التحقق من بيانات الدخول حالياً، يرجى المحاولة لاحقاً', 'error');
        }
    }
}

// ==========================================
// 4. التبويبات والعرض والتنقل حسب الصلاحيات المحددة
// ==========================================
function getAllowedTabsForCurrentUser() {
    const activeUser = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null;
    if (!activeUser || activeUser.active === false) return [];

    const allTabs = Array.isArray(window.ALL_SYSTEM_TABS) ? window.ALL_SYSTEM_TABS : ALL_SYSTEM_TABS;

    const ownerCheck = (typeof isOwnerAccount === 'function') ? isOwnerAccount(activeUser) : false;
    if (ownerCheck) {
        return allTabs;
    }

    if (Array.isArray(activeUser.allowedTabs)) {
        return allTabs.filter(t => activeUser.allowedTabs.includes(t.id));
    }

    if (Array.isArray(activeUser.tabs)) {
        return allTabs.filter(t => activeUser.tabs.includes(t.id));
    }

    return [];
}

function renderTabs() {
    if (typeof renderStaffUsersTable === 'function') {
        renderStaffUsersTable();
    }

    const container = document.getElementById('navigationTabsContainer');
    if (!container) return;

    const tabs = getAllowedTabsForCurrentUser();
    container.textContent = '';

    if (!tabs || tabs.length === 0) {
        document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
        const msgDiv = document.createElement('div');
        msgDiv.className = 'p-4 text-rose-600 font-bold text-center';
        msgDiv.textContent = 'غير مصرح لك بالدخول أو لا توجد تبويبات مفعلة لهذا الحساب.';
        container.appendChild(msgDiv);
        return;
    }

    let activeTab = (typeof currentTab !== 'undefined' && currentTab) ? currentTab : window.currentTab;
    if (!activeTab || !tabs.some(t => t.id === activeTab)) {
        activeTab = tabs[0].id;
        if (typeof currentTab !== 'undefined') {
            currentTab = activeTab;
        }
        window.currentTab = activeTab;
    }

    const fragment = document.createDocumentFragment();
    tabs.forEach(t => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.tab = t.id;
        const isActive = activeTab === t.id;
        btn.className = `tab-btn px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            isActive
                ? 'bg-emerald-600 text-white shadow-md'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
        }`;

        const icon = document.createElement('i');
        icon.className = `fa-solid ${t.icon}`;

        btn.append(icon, document.createTextNode(` ${t.name}`));
        btn.addEventListener('click', () => {
            if (typeof switchTab === 'function') {
                switchTab(t.id, btn);
            }
        });

        fragment.appendChild(btn);
    });

    container.appendChild(fragment);

    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    const activeEl = document.getElementById(activeTab);
    if (activeEl) {
        activeEl.classList.remove('hidden');
    }
}

function switchTab(tabId, clickedButton) {
    const allowedTabs = getAllowedTabsForCurrentUser();
    if (!allowedTabs.some(t => t.id === tabId)) {
        if (typeof showNotification === 'function') {
            showNotification('ليس لديك صلاحية للوصول إلى هذا التبويب', 'error');
        }
        return;
    }

    if (typeof currentTab !== 'undefined') {
        currentTab = tabId;
    }
    window.currentTab = tabId;

    document.querySelectorAll('.tab-content').forEach(section => {
        section.classList.add('hidden');
    });

    const targetSection = document.getElementById(tabId);
    if (targetSection) {
        targetSection.classList.remove('hidden');
    }

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('bg-emerald-600', 'text-white', 'shadow-md');
        btn.classList.add('bg-white', 'text-slate-700', 'border', 'border-slate-200');
    });

    const targetBtn = clickedButton || document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
    if (targetBtn) {
        targetBtn.classList.remove('bg-white', 'text-slate-700', 'border', 'border-slate-200', 'hover:bg-slate-100');
        targetBtn.classList.add('bg-emerald-600', 'text-white', 'shadow-md');
    }
}

window.handleLogin = handleLogin;
window.renderTabs = renderTabs;
window.switchTab = switchTab;

function getStaffUsersList() {
    window.appData = window.appData || {};
    if (!Array.isArray(window.appData.staffUsers)) {
        try {
            const cached = JSON.parse(localStorage.getItem('app_shipping_data') || '{}') || {};
            window.appData.staffUsers = Array.isArray(cached.staffUsers) ? cached.staffUsers : [];
        } catch (e) {
            window.appData.staffUsers = [];
        }
    }
    return window.appData.staffUsers;
}

function saveStaffUsersStore(list) {
    window.appData = window.appData || {};
    window.appData.staffUsers = Array.isArray(list) ? list : [];
    try {
        const cached = JSON.parse(localStorage.getItem('app_shipping_data') || '{}') || {};
        localStorage.setItem('app_shipping_data', JSON.stringify({
            ...cached,
            ...window.appData,
            staffUsers: window.appData.staffUsers
        }));
    } catch (e) {}

    if (typeof saveData === 'function') {
        try { saveData(window.appData); } catch (e) {}
    }
}

function isOwnerAccount(user = currentUser) {
    if (!user) return false;
    const u = String(user.username || user.name || '').toLowerCase().trim();
    const r = String(user.role || '').toLowerCase().trim();
    return u === 'moamen' || u === 'believer' || u === 'owner' || u === 'مؤمن' || r === 'owner' || r === 'admin';
}

function hasPermission(actionKey) {
    if (!currentUser) return false;
    if (isOwnerAccount(currentUser)) return true;
    return Boolean(currentUser.permissions && currentUser.permissions[actionKey]);
}

function applyRolePreset(presetKey) {
    const preset = ROLE_PERMISSION_PRESETS[presetKey] || ROLE_PERMISSION_PRESETS.custom;
    document.querySelectorAll('input[name="staffTab"]').forEach(cb => {
        cb.checked = preset.tabs.includes(cb.value);
    });
    const pDel = document.getElementById('permDelete');
    const pSet = document.getElementById('permSettle');
    const pRat = document.getElementById('permEditRates');
    const pUsr = document.getElementById('permManageUsers');
    if (pDel) pDel.checked = Boolean(preset.actions.delete);
    if (pSet) pSet.checked = Boolean(preset.actions.settle);
    if (pRat) pRat.checked = Boolean(preset.actions.edit_rates);
    if (pUsr) pUsr.checked = Boolean(preset.actions.manage_users);
}

function resetStaffUserForm() {
    const form = document.getElementById('staffUserForm');
    if (form) form.reset();
    const editInput = document.getElementById('staffEditingUsername');
    if (editInput) editInput.value = '';
    const userInput = document.getElementById('staffUsername');
    if (userInput) userInput.disabled = false;
    const submitBtn = document.getElementById('staffSubmitBtn');
    if (submitBtn) submitBtn.innerHTML = '<i class="fa-solid fa-user-plus ml-1"></i> حفظ بيانات المستخدم';
    const activeCb = document.getElementById('staffActive');
    if (activeCb) activeCb.checked = true;
    applyRolePreset('custom');
}

function saveStaffUser(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    if (!hasPermission('manage_users')) {
        if (typeof showNotification === 'function') {
            showNotification('ليس لديك صلاحية إدارة المستخدمين', 'error');
        }
        return;
    }

    const editingUsername = (document.getElementById('staffEditingUsername')?.value || '').trim();
    const name = (document.getElementById('staffFullName')?.value || '').trim();
    const username = (document.getElementById('staffUsername')?.value || '').trim();
    const password = document.getElementById('staffPassword')?.value || '';
    const role = document.getElementById('staffRolePreset')?.value || 'custom';
    const active = Boolean(document.getElementById('staffActive')?.checked);

    const allowedTabs = Array.from(document.querySelectorAll('input[name="staffTab"]:checked')).map(cb => cb.value);
    const permissions = {
        delete: Boolean(document.getElementById('permDelete')?.checked),
        settle: Boolean(document.getElementById('permSettle')?.checked),
        edit_rates: Boolean(document.getElementById('permEditRates')?.checked),
        manage_users: Boolean(document.getElementById('permManageUsers')?.checked)
    };

    if (!name || !username) return;

    const list = [...getStaffUsersList()];
    const existingIndex = list.findIndex(u => String(u.username).toLowerCase() === String(editingUsername || username).toLowerCase());

    const record = {
        name,
        username,
        password: password || (existingIndex >= 0 ? list[existingIndex].password : '123456'),
        role,
        allowedTabs,
        permissions,
        active,
        updatedAt: new Date().toISOString().slice(0, 10)
    };

    if (existingIndex >= 0) {
        list[existingIndex] = record;
    } else {
        list.push(record);
    }

    saveStaffUsersStore(list);
    renderStaffUsersTable();
    resetStaffUserForm();

    if (typeof showNotification === 'function') {
        showNotification('تم حفظ بيانات المستخدم وصلاحياته بنجاح', 'success');
    }
}

function editStaffUser(username) {
    if (!hasPermission('manage_users')) return;
    const user = getStaffUsersList().find(u => u.username === username);
    if (!user) return;

    const editEl = document.getElementById('staffEditingUsername');
    const nameEl = document.getElementById('staffFullName');
    const userEl = document.getElementById('staffUsername');
    const passEl = document.getElementById('staffPassword');
    const roleEl = document.getElementById('staffRolePreset');
    const activeEl = document.getElementById('staffActive');
    const submitBtn = document.getElementById('staffSubmitBtn');

    if (editEl) editEl.value = user.username;
    if (nameEl) nameEl.value = user.name || '';
    if (userEl) {
        userEl.value = user.username || '';
        userEl.disabled = true;
    }
    if (passEl) passEl.value = user.password || '';
    if (roleEl) roleEl.value = user.role || 'custom';
    if (activeEl) activeEl.checked = user.active !== false;

    const tabs = Array.isArray(user.allowedTabs) ? user.allowedTabs : [];
    document.querySelectorAll('input[name="staffTab"]').forEach(cb => {
        cb.checked = tabs.includes(cb.value);
    });

    const pDel = document.getElementById('permDelete');
    const pSet = document.getElementById('permSettle');
    const pRat = document.getElementById('permEditRates');
    const pUsr = document.getElementById('permManageUsers');
    if (pDel) pDel.checked = Boolean(user.permissions?.delete);
    if (pSet) pSet.checked = Boolean(user.permissions?.settle);
    if (pRat) pRat.checked = Boolean(user.permissions?.edit_rates);
    if (pUsr) pUsr.checked = Boolean(user.permissions?.manage_users);

    if (submitBtn) submitBtn.innerHTML = '<i class="fa-solid fa-floppy-disk ml-1"></i> تحديث المستخدم';
}

function toggleStaffUserActive(username) {
    if (!hasPermission('manage_users')) return;
    const list = getStaffUsersList().map(u => u.username === username ? { ...u, active: u.active === false } : u);
    saveStaffUsersStore(list);
    renderStaffUsersTable();
}

function deleteStaffUser(username) {
    if (!hasPermission('manage_users')) return;
    if (!confirm(`هل أنت متأكد من حذف المستخدم (${username})؟`)) return;
    const list = getStaffUsersList().filter(u => u.username !== username);
    saveStaffUsersStore(list);
    renderStaffUsersTable();
}

function renderStaffUsersTable() {
    const tbody = document.getElementById('staffUsersTableBody');
    if (!tbody) return;

    const list = getStaffUsersList();
    if (!list.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-center py-6 text-slate-400 font-bold">لا يوجد مستخدمون مضافون بعد</td></tr>`;
        return;
    }

    const tabMap = Object.fromEntries(ALL_SYSTEM_TABS.map(t => [t.id, t.name]));
    const roleLabels = {
        manager: 'مدير تشغيل',
        accountant: 'محاسب مالي',
        warehouse: 'مسئول مخزن',
        customer_service: 'خدمة عملاء',
        custom: 'مخصص'
    };

    tbody.innerHTML = list.map(u => {
        const tabBadges = (u.allowedTabs || []).map(id =>
            `<span class="inline-block bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md text-[10px] font-bold m-0.5">${tabMap[id] || id}</span>`
        ).join('') || '<span class="text-slate-400">-</span>';

        const finePerms = [
            u.permissions?.delete ? `<span class="bg-rose-100 text-rose-700 px-2 py-0.5 rounded-md text-[10px] font-bold m-0.5">حذف</span>` : '',
            u.permissions?.settle ? `<span class="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-md text-[10px] font-bold m-0.5">تسويات</span>` : '',
            u.permissions?.edit_rates ? `<span class="bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-md text-[10px] font-bold m-0.5">أسعار</span>` : '',
            u.permissions?.manage_users ? `<span class="bg-amber-100 text-amber-700 px-2 py-0.5 rounded-md text-[10px] font-bold m-0.5">مستخدمين</span>` : ''
        ].filter(Boolean).join('') || '<span class="text-slate-400 text-[10px]">لا توجد صلاحيات دقيقة</span>';

        const isActive = u.active !== false;

        return `
            <tr class="hover:bg-slate-50 transition">
                <td class="py-3 px-4 font-bold text-slate-800">${u.name}</td>
                <td class="py-3 px-4 font-mono text-slate-600">${u.username}</td>
                <td class="py-3 px-4 font-bold text-slate-700">${roleLabels[u.role] || u.role}</td>
                <td class="py-3 px-4 max-w-[220px]">${tabBadges}</td>
                <td class="py-3 px-4 max-w-[180px]">${finePerms}</td>
                <td class="py-3 px-4">
                    <span class="px-2.5 py-1 rounded-full text-[10px] font-bold ${isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">
                        ${isActive ? 'نشط' : 'موقوف'}
                    </span>
                </td>
                <td class="py-3 px-4 text-center space-x-1 space-x-reverse">
                    <button type="button" onclick="editStaffUser('${u.username}')" class="bg-indigo-50 hover:bg-indigo-100 text-indigo-600 px-2.5 py-1.5 rounded-lg font-bold text-[11px]" title="تعديل"><i class="fa-solid fa-pen"></i></button>
                    <button type="button" onclick="toggleStaffUserActive('${u.username}')" class="bg-amber-50 hover:bg-amber-100 text-amber-700 px-2.5 py-1.5 rounded-lg font-bold text-[11px]" title="تفعيل/إيقاف"><i class="fa-solid fa-power-off"></i></button>
                    <button type="button" onclick="deleteStaffUser('${u.username}')" class="bg-rose-50 hover:bg-rose-100 text-rose-600 px-2.5 py-1.5 rounded-lg font-bold text-[11px]" title="حذف"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>
        `;
    }).join('');
}

function renderOverviewStats() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    let shipments = Array.isArray(store.shipments) ? store.shipments : [];
    if (currentUser && currentUser.role === 'merchant') {
        shipments = shipments.filter(s => s.merchant === currentUser.name);
    }

    const totalShipmentsEl = document.getElementById('statTotalShipments');
    if (totalShipmentsEl) totalShipmentsEl.innerText = shipments.length;

    const merchantsEl = document.getElementById('statTotalMerchants');
    if (merchantsEl) merchantsEl.innerText = (store.users?.merchants?.length || store.merchants?.length || 0) + " تاجر";

    const couriersEl = document.getElementById('statTotalCouriers');
    if (couriersEl) couriersEl.innerText = (store.users?.couriers?.length || store.couriers?.length || 0) + " مندوب";

    const netProfit = shipments.reduce((acc, s) => acc + (parseFloat(s.mShip) || 0), 0);
    const netProfitEl = document.getElementById('statNetProfit');
    if (netProfitEl) netProfitEl.innerText = netProfit + " ج.م";
}

function renderChart() {
    const ctx = document.getElementById('adminChart');
    if (!ctx || typeof Chart === 'undefined') return;
    if (myChartInstance) myChartInstance.destroy();

    myChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'],
            datasets: [{
                label: 'إجمالي الشحنات اليومية',
                data: [12, 19, 15, 22, 28, 24, 30],
                borderColor: '#16a34a',
                backgroundColor: 'rgba(22, 163, 74, 0.1)',
                fill: true,
                tension: 0.3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } }
        }
    });
}

// ==========================================
// 2. دالة عرض الجدول السريعة والديناميكية للأسعار
// ==========================================
function parseNumericAmount(val, fallback = 0) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
    if (typeof val === 'string') {
        const cleaned = val.replace(/[^\d.-]/g, '');
        const num = Number(cleaned);
        return Number.isFinite(num) ? num : fallback;
    }
    return fallback;
}

function getShipmentDisplayId(s) {
    return s.id || s._id || s.trackingNumber || s.code || '';
}

function renderShipmentsTable() {
    let tbody = document.getElementById('shipmentsTableBody');
    if (!tbody) {
        const table = document.querySelector('table');
        if (!table) return;
        tbody = document.createElement('tbody');
        tbody.id = 'shipmentsTableBody';
        table.appendChild(tbody);
    }

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    let shipments = Array.isArray(store.shipments) ? [...store.shipments] : [];

    const activeUser = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null;
    if (activeUser && activeUser.role === 'merchant') {
        shipments = shipments.filter(s => s.merchant === activeUser.name);
    }

    const activeGovFilter = (typeof selectedGovernorateFilter !== 'undefined')
        ? selectedGovernorateFilter
        : null;

    const govContainer = document.getElementById('governoratesButtonsContainer');
    if (govContainer) {
        const uniqueGovs = [...new Set(shipments.map(s => s.city).filter(Boolean))];
        govContainer.textContent = '';

        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = `px-3 py-1.5 rounded-xl text-xs font-bold transition ${
            activeGovFilter === null ? 'bg-safira-600 text-white' : 'bg-slate-200 text-slate-700'
        }`;
        allBtn.textContent = `الكل (${shipments.length})`;
        allBtn.addEventListener('click', () => {
            if (typeof filterByGovernorate === 'function') filterByGovernorate(null);
        });
        govContainer.appendChild(allBtn);

        uniqueGovs.forEach(gov => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                activeGovFilter === gov ? 'bg-safira-600 text-white' : 'bg-slate-200 text-slate-700'
            }`;
            btn.textContent = gov;
            btn.addEventListener('click', () => {
                if (typeof filterByGovernorate === 'function') filterByGovernorate(gov);
            });
            govContainer.appendChild(btn);
        });
    }

    if (activeGovFilter) {
        shipments = shipments.filter(s => s.city === activeGovFilter);
    }

    tbody.textContent = '';
    if (shipments.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 8;
        td.className = 'text-center py-8 text-slate-400 font-bold text-sm';
        td.textContent = 'لا توجد شحنات مسجلة في النظام حالياً أو مطابقة للفلتر';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
    }

    const fragment = document.createDocumentFragment();
    const canDelete = (typeof hasPermission === 'function')
        ? hasPermission('delete')
        : Boolean(activeUser && (activeUser.role === 'owner' || activeUser.role === 'admin'));

    for (let i = 0; i < shipments.length; i++) {
        const s = shipments[i];
        const shipmentId = getShipmentDisplayId(s);

        const computedRates = (typeof getRatesForLocation === 'function')
            ? getRatesForLocation(s.city, s.region || s.address)
            : { merchantPrice: 100, courierPrice: 35 };

        const statusLabel = String(s.status || 'جديدة').trim();
        const isFinalizedShipment = statusLabel === 'تم التسليم' || Boolean(s.settled || s.isSettled);
        const mShip = isFinalizedShipment
            ? parseNumericAmount(s.mShip, computedRates.merchantPrice)
            : parseNumericAmount(computedRates.merchantPrice, 100);

        const amountVal = parseNumericAmount(s.amount ?? s.cod ?? s.cost ?? s.total, 0);
        const detailedAddr = s.address || s.detailedAddress || s.newDetailedAddress || '-';

        // فصل الملاحظات الأصلية عن سبب تغيير الحالة
        const rawNotes = s.originalNotes ?? s.remarks ?? s.description ?? s.product ?? s.note ?? s.notes ?? '-';
        const statusReason =
            s.statusReason ||
            s.reason ||
            s.statusNote ||
            s.returnReason ||
            s.rejectReason ||
            s.deliveryNote ||
            s.customerFeedback ||
            s.customerOpinion ||
            '';

        const notesVal =
            statusReason && String(rawNotes).trim() === String(statusReason).trim()
                ? '-'
                : (rawNotes || '-');

        const isReturned = statusLabel.includes('مرتجع') || statusLabel.includes('رفض') || statusLabel.includes('رفض الاستلام') || statusLabel.includes('ملغي');
        const isDelivered = statusLabel.includes('تم التسليم');

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100 cursor-pointer';
        tr.title = 'انقر لعرض تفاصيل الشحنة';
        tr.addEventListener('click', () => {
            if (typeof openShipmentDetailsModal === 'function') openShipmentDetailsModal(shipmentId);
        });

        // 1. الكود والتاريخ
        const tdCode = document.createElement('td');
        tdCode.className = 'py-3 px-4 font-mono font-bold text-slate-800 text-xs';
        tdCode.textContent = s.code || shipmentId || '-';
        const dateSpan = document.createElement('span');
        dateSpan.className = 'block text-[10px] text-slate-400';
        dateSpan.textContent = s.date ? String(s.date).slice(0, 10) : '';
        tdCode.appendChild(dateSpan);

        // 2. التاجر
        const tdMerchant = document.createElement('td');
        tdMerchant.className = 'py-3 px-4 font-bold text-slate-700 text-xs';
        tdMerchant.textContent = s.merchant?.name || s.merchant?.username || s.merchant || s.merchantName || '-';

        // 3. العميل والعنوان
        const tdCustomer = document.createElement('td');
        tdCustomer.className = 'py-3 px-4';
        const custNameDiv = document.createElement('div');
        custNameDiv.className = 'font-bold text-slate-900 text-xs';
        custNameDiv.textContent = s.customer || s.recipientName || s.customerName || '-';

        const custMetaDiv = document.createElement('div');
        custMetaDiv.className = 'text-[11px] text-slate-500';
        const phoneVal = s.phone || s.customerPhone || '-';
        const cityVal = s.city || s.governorate || 'القاهرة';
        custMetaDiv.textContent = `📞 ${phoneVal} | 📍 ${cityVal}${s.region ? ' - ' + s.region : ''}`;

        const custAddrDiv = document.createElement('div');
        custAddrDiv.className = 'text-[11px] text-slate-700 font-semibold';
        custAddrDiv.textContent = detailedAddr;

        tdCustomer.append(custNameDiv, custMetaDiv, custAddrDiv);

        // 4. المبلغ
        const tdAmount = document.createElement('td');
        tdAmount.className = 'py-3 px-4 font-black text-emerald-600 text-xs';
        tdAmount.textContent = `${amountVal} ج.م`;

        // 5. سعر الشحن للتاجر
        const tdShip = document.createElement('td');
        tdShip.className = 'py-3 px-4 font-semibold text-slate-700 text-xs';
        tdShip.textContent = `${mShip} ج.م`;

        // 6. الملاحظات
        const tdNotes = document.createElement('td');
        tdNotes.className = 'py-3 px-4 max-w-[150px]';
        const noteBox = document.createElement('div');
        noteBox.className = 'text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1';
        noteBox.textContent = notesVal;
        tdNotes.appendChild(noteBox);

        // 7. الحالة والسبب
        const tdStatus = document.createElement('td');
        tdStatus.className = 'py-3 px-4';
        const badge = document.createElement('span');
        badge.className = `px-2.5 py-1 rounded-full text-[10px] font-bold ${
            isDelivered ? 'bg-emerald-100 text-emerald-700'
                : isReturned ? 'bg-rose-100 text-rose-700'
                : 'bg-amber-100 text-amber-700'
        }`;
        badge.textContent = statusLabel;
        tdStatus.appendChild(badge);

        const reasonDiv = document.createElement('div');
        if (statusReason) {
            reasonDiv.className = `text-[11px] mt-1 ${
                isReturned ? 'text-rose-600 font-bold'
                    : isDelivered ? 'text-emerald-700'
                    : 'text-slate-600'
            }`;
            const prefix = isReturned ? 'السبب: ' : isDelivered ? 'رأي العميل: ' : 'ملاحظة الحالة: ';
            reasonDiv.textContent = `${prefix}${statusReason}`;
        } else {
            reasonDiv.className = 'text-[10px] text-slate-400 mt-1';
            reasonDiv.textContent = '- لا يوجد سبب مسجل -';
        }
        tdStatus.appendChild(reasonDiv);

        // 8. الإجراءات
        const tdActions = document.createElement('td');
        tdActions.className = 'py-3 px-4 text-center space-x-1 space-x-reverse';

        const addActionBtn = (title, btnClass, iconClass, handler) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = btnClass;
            btn.title = title;
            const icon = document.createElement('i');
            icon.className = iconClass;
            btn.appendChild(icon);
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                handler();
            });
            tdActions.appendChild(btn);
        };

        addActionBtn('تعديل الشحنة', 'bg-indigo-50 hover:bg-indigo-100 text-indigo-600 px-2.5 py-1.5 rounded-lg font-bold text-[11px] transition', 'fa-solid fa-pen', () => {
            if (typeof openEditShipmentModal === 'function') openEditShipmentModal(shipmentId);
        });
        addActionBtn('طباعة البوليصة', 'bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 rounded-lg font-bold text-[11px] transition', 'fa-solid fa-print', () => {
            if (typeof openWaybillModal === 'function') openWaybillModal(shipmentId);
        });
        addActionBtn('تتبع خط سير الشحنة', 'bg-blue-50 hover:bg-blue-100 text-blue-600 px-2.5 py-1.5 rounded-lg font-bold text-[11px] transition', 'fa-solid fa-map-location-dot', () => {
            if (typeof openTrackingModal === 'function') openTrackingModal(shipmentId);
        });
        addActionBtn('خريطة المندوب', 'bg-amber-50 hover:bg-amber-100 text-amber-600 px-2.5 py-1.5 rounded-lg font-bold text-[11px] transition', 'fa-solid fa-satellite-dish', () => {
            if (typeof openCourierMapModal === 'function') openCourierMapModal();
        });

        if (canDelete) {
            addActionBtn('حذف الأوردر', 'bg-rose-50 hover:bg-rose-100 text-rose-600 px-2.5 py-1.5 rounded-lg font-bold text-[11px] transition', 'fa-solid fa-trash', () => {
                if (typeof requestDeleteShipment === 'function') requestDeleteShipment(shipmentId);
            });
        }

        tr.append(tdCode, tdMerchant, tdCustomer, tdAmount, tdShip, tdNotes, tdStatus, tdActions);
        fragment.appendChild(tr);
    }

    tbody.appendChild(fragment);
}

// رندر قائمة مفلترة جاهزة في نفس الجدول بدون إعادة بناء الهيدر أو تصفير الفلاتر
function renderShipmentsTableData(list) {
    const tbody = document.getElementById('shipmentsTableBody');
    if (!tbody) return;

    tbody.textContent = '';
    if (!Array.isArray(list) || list.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 7;
        td.className = 'py-6 text-center text-slate-400 font-bold';
        td.textContent = 'لا توجد شحنات مطابقة';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
    }

    const fragment = document.createDocumentFragment();

    list.forEach(s => {
        const shipmentId = getShipmentDisplayId(s);
        const merchantName = s.merchant?.name || s.merchant?.username || s.merchant || s.merchantName || '-';
        const customer = s.customer || s.recipientName || s.customerName || '-';
        const gov = s.city || s.governorate || '';
        const addr = s.address || '';
        const codVal = parseNumericAmount(s.cod ?? s.amount, 0);
        const shipFee = parseNumericAmount(s.shippingFee ?? s.mShip, 0);
        const rawDate = s.date || s.createdAt || '';

        const tr = document.createElement('tr');
        tr.className = 'border-b hover:bg-slate-50 transition cursor-pointer';
        tr.addEventListener('click', () => {
            if (typeof openShipmentDetailsModal === 'function') openShipmentDetailsModal(shipmentId);
        });

        const tdId = document.createElement('td');
        tdId.className = 'py-3 px-4 font-bold';
        tdId.textContent = shipmentId || '-';
        const dateSpan = document.createElement('span');
        dateSpan.className = 'block text-[11px] text-slate-400';
        dateSpan.textContent = rawDate ? String(rawDate).slice(0, 10) : '';
        tdId.appendChild(dateSpan);

        const tdMerchant = document.createElement('td');
        tdMerchant.className = 'py-3 px-4';
        tdMerchant.textContent = merchantName;

        const tdCust = document.createElement('td');
        tdCust.className = 'py-3 px-4';
        tdCust.textContent = customer;
        const addrSpan = document.createElement('span');
        addrSpan.className = 'block text-slate-400';
        addrSpan.textContent = `${gov}${gov && addr ? ' - ' : ''}${addr}`;
        tdCust.appendChild(addrSpan);

        const tdCod = document.createElement('td');
        tdCod.className = 'py-3 px-4 font-bold';
        tdCod.textContent = `${codVal} ج.م`;

        const tdFee = document.createElement('td');
        tdFee.className = 'py-3 px-4';
        tdFee.textContent = `${shipFee}`;

        const tdStatus = document.createElement('td');
        tdStatus.className = 'py-3 px-4';
        tdStatus.textContent = s.status || '-';

        const tdAction = document.createElement('td');
        tdAction.className = 'py-3 px-4 text-center';
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'text-indigo-600 font-bold text-xs';
        editBtn.textContent = 'تعديل';
        editBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof openEditShipmentModal === 'function') openEditShipmentModal(shipmentId);
        });
        tdAction.appendChild(editBtn);

        tr.append(tdId, tdMerchant, tdCust, tdCod, tdFee, tdStatus, tdAction);
        fragment.appendChild(tr);
    });

    tbody.appendChild(fragment);
}

window.renderShipmentsTable = renderShipmentsTable;
window.renderShipmentsTableData = renderShipmentsTableData;

// دالة فتح تفاصيل الشحنة والأوردر عند النقر عليه - نسخة دورة الشحنة الكاملة
window.openShipmentDetailsModal = async function (waybillId) {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const targetKey = String(waybillId ?? '').trim();

    let shipment = (store.shipments || []).find(s =>
        s && (
            String(s.waybill || '') === targetKey ||
            String(s.id || '') === targetKey ||
            String(s._id || '') === targetKey ||
            String(s.code || '') === targetKey
        )
    );

    if (!shipment && targetKey) {
        try {
            const r = await fetch(`${API_BASE_URL}/shipments?id=${encodeURIComponent(targetKey)}`);
            const d = await r.json();
            if (d && (d.waybill || d.id || d._id)) shipment = d;
        } catch (e) {}
    }

    if (!shipment) {
        if (typeof showNotification === 'function') {
            showNotification("عذراً، بيانات الشحنة غير متوفرة", "error");
        }
        return;
    }

    const modalId = 'shipmentDetailsModal';
    const existingModal = document.getElementById(modalId);
    if (existingModal) existingModal.remove();

    const esc = (v) => String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const detailedAddr = shipment.address || shipment.detailedAddress || shipment.newDetailedAddress || '-';
    const regionVal = shipment.region || shipment.area || shipment.zone || '-';
    const notesVal = shipment.notes || shipment.note || shipment.remarks || '-';
    const statusReason = shipment.statusReason || shipment.statusNote || shipment.returnReason || shipment.rejectReason || shipment.deliveryNote || shipment.customerFeedback || shipment.customerOpinion || '';
    const curStatus = String(shipment.status || 'قيد الدفع والتوصيل');
    const isReturned = curStatus.includes('مرتجع') || curStatus.includes('رفض') || curStatus.includes('ملغي');
    const isDelivered = curStatus.includes('تم التسليم');

    // ===== helpers =====
    const fmtDate = (v) => {
        if (!v) return '—';
        try { return new Date(v).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return String(v); }
    };
    const who = (v, fallback) => v || fallback || 'النظام / الإدارة';
    const money = (v) => (Number(v || 0)).toLocaleString('ar-EG') + ' ج.م';

    // ===== المحاولات =====
    let history = Array.isArray(shipment.history)
        ? [...shipment.history]
        : Array.isArray(shipment.logs)
            ? [...shipment.logs]
            : Array.isArray(shipment.timeline)
                ? [...shipment.timeline]
                : [];
    let attempts = Array.isArray(shipment.attempts) ? [...shipment.attempts] : [];

    // بانر المحذوفة
    const shipmentUniqueId = shipment.waybill || shipment.id || shipment._id || '';
    let deletedBanner = '';
    if (shipment.isDeleted) {
        deletedBanner = `<div style="background:#ffe4e6;color:#be123c;padding:10px 12px;border-radius:12px;font-weight:bold;margin:10px 0">⛔ شحنة محذوفة - حذفها: ${esc(shipment.deletedBy || '')} - بتاريخ: ${shipment.deletedAt ? esc(fmtDate(shipment.deletedAt)) : ''} - السبب: ${esc(shipment.deleteReason || '')} <button type="button" onclick="if(typeof restoreShipment==='function')restoreShipment('${esc(shipmentUniqueId)}')" style="background:#059669;color:#fff;padding:4px 10px;border-radius:8px;margin-right:8px;border:none;cursor:pointer">استرجاع</button></div>`;
    }
    if (shipment.isDeleted && !history.some(h => h && h.action === 'حذف الشحنة')) {
        history.push({ date: shipment.deletedAt, action: 'حذف الشحنة', from: shipment.status, to: 'محذوفة', by: shipment.deletedBy, note: shipment.deleteReason });
    }
    if (!attempts.length && history.length) {
        attempts = history
            .filter(h => h && (h.type === 'attempt' || (h.status && String(h.status).includes('محاولة')) || h.action === 'attempt'))
            .map((h, i) => ({
                n: i + 1,
                date: h.date || h.at || h.createdAt,
                status: h.status || h.to || h.action,
                note: h.note || h.reason || h.statusNote || ''
            }));
    }
    if (!attempts.length && shipment.attemptCount) {
        attempts = [{ n: 1, date: shipment.lastAttemptAt || shipment.deliveryDate, status: curStatus, note: statusReason }];
    }
    const attemptsCount = attempts.length || shipment.attemptCount || shipment.tries || 0;

    // ===== دورة الشحنة - Timeline =====
    const steps = [
        { label: 'إنشاء الشحنة / إسناد للتطبيق', date: shipment.date || shipment.createdAt || shipment.addedAt, who: who(shipment.addedBy || shipment.creator, 'الإدارة'), done: !!(shipment.date || shipment.createdAt), icon: 'fa-file-circle-plus', desc: 'اتعملت واتسندت للتطبيق' },
        { label: 'اعتماد الشحنة / إسناد للمندوب', date: shipment.approvedAt || shipment.assignedAt || shipment.courierAssignedAt, who: who(shipment.approvedBy || shipment.assignedBy, 'الإدارة'), done: !!(shipment.courier || shipment.approvedAt || shipment.assignedAt), icon: 'fa-user-check', desc: shipment.courier ? `اتسندت للمندوب: ${shipment.courier}` : 'لسه متسندتش لمندوب' },
        { label: 'استلام المندوب للشحنة', date: shipment.courierReceivedAt || shipment.courierPickupAt || shipment.assignedAt, who: shipment.courier || 'بدون مندوب', done: !!(shipment.courierReceivedAt || shipment.courierPickupAt || shipment.courier), icon: 'fa-truck-fast', desc: shipment.courier ? `المندوب ${shipment.courier} استلمها` : 'المندوب لسه مستلمش' },
        { label: `المحاولات (${attemptsCount})`, date: shipment.lastAttemptAt || (attempts.length ? attempts[attempts.length - 1].date : null), who: shipment.courier || 'المندوب', done: attemptsCount > 0, icon: 'fa-phone', desc: attemptsCount > 0 ? `اتحاول عليها ${attemptsCount} مرة` : 'مفيش محاولات مسجلة' },
        { label: isReturned ? 'مرتجع / رفض الاستلام' : 'تم التسليم', date: isReturned ? (shipment.returnDate || shipment.returnedAt || shipment.courierReturnedAt) : shipment.deliveryDate, who: shipment.courier || 'المندوب', done: !!(isReturned || isDelivered), icon: isReturned ? 'fa-rotate-left' : 'fa-circle-check', desc: isReturned ? (shipment.returnReason || statusReason || 'مرتجع') : (shipment.deliveryDate ? `اتسلمت - ${shipment.paymentMethod || shipment.payMethod || 'طريقة التحصيل غير مسجلة'}` : 'لسه متسلمتش') },
        { label: 'تسليم المندوب للشركة (المخزن)', date: shipment.courierReturnedAt || shipment.warehouseReceivedAt || shipment.returnToWarehouseAt, who: shipment.courier || 'المندوب', done: !!(shipment.courierReturnedAt || shipment.warehouseReceivedAt || shipment.warehouseApprovedAt), icon: 'fa-warehouse', desc: 'المندوب سلم المرتجع للمخزن' },
        { label: 'اعتماد المرتجع في المخزن', date: shipment.warehouseApprovedAt || shipment.returnApprovedAt, who: who(shipment.warehouseApprovedBy || shipment.returnApprovedBy, ''), done: !!(shipment.warehouseApprovedAt || shipment.returnApprovedAt || shipment.warehouseApproved), icon: 'fa-stamp', desc: shipment.warehouseApproved ? 'تم اعتماد المرتجع' : 'لسه متعتمدش في المخزن' },
        { label: 'تسليم المرتجع للتاجر', date: shipment.merchantHandoverAt || shipment.deliveredToMerchantAt || shipment.returnToMerchantAt, who: who(shipment.merchantHandoverBy || shipment.returnedToMerchantBy, ''), done: !!(shipment.merchantHandoverAt || shipment.deliveredToMerchantAt), icon: 'fa-store', desc: 'اتسلمت للتاجر' },
        { label: 'اعتماد استلام التاجر', date: shipment.merchantReceivedAt || shipment.merchantApprovedAt, who: who(shipment.merchantReceivedBy || shipment.merchantApprovedBy, 'التاجر'), done: !!(shipment.merchantReceivedAt || shipment.merchantApprovedAt || shipment.merchantConfirmed), icon: 'fa-handshake', desc: 'التاجر أكد استلام المرتجع' },
        ...(shipment.isDeleted ? [{ label: '⛔ حذف الشحنة', date: shipment.deletedAt, who: shipment.deletedBy || 'الإدارة', done: true, icon: 'fa-trash', desc: shipment.deleteReason || '' }] : [])
    ];

    const timelineHTML = steps.map((st, i) => `
        <div class="flex gap-3 relative">
            ${i < steps.length - 1 ? `<div class="absolute right-[13px] top-7 bottom-0 w-0.5 ${st.done ? 'bg-emerald-300' : 'bg-slate-200'}"></div>` : ''}
            <div class="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-[11px] z-10 ${st.done ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-400'}">
                <i class="fa-solid ${st.done ? 'fa-check' : st.icon}"></i>
            </div>
            <div class="flex-1 pb-4 ${st.done ? '' : 'opacity-50'}">
                <div class="flex justify-between items-start gap-2">
                    <span class="font-bold text-slate-800">${esc(st.label)}</span>
                    <span class="text-[10px] text-slate-400 whitespace-nowrap">${st.date ? esc(fmtDate(st.date)) : 'لم يحدث بعد'}</span>
                </div>
                <div class="text-slate-500 mt-0.5">${esc(st.desc)} • <b class="text-slate-700">${esc(st.who)}</b></div>
            </div>
        </div>
    `).join('');

    const attemptsHTML = attempts.length ? attempts.map(a => `
        <div class="flex justify-between items-center bg-white border rounded-xl px-3 py-2">
            <span class="font-bold">محاولة ${esc(a.n)}</span>
            <span class="text-slate-500">${esc(fmtDate(a.date))}</span>
            <span class="font-bold text-amber-700">${esc(a.status || '-')}</span>
            <span class="text-slate-600 flex-1 text-right mr-2">${esc(a.note || '')}</span>
        </div>
    `).join('') : `<div class="text-center text-slate-400 py-2">لا توجد محاولات مسجلة - هيتحسب من أول تغيير حالة بعد كده</div>`;

    // ===== الفلوس والخصم =====
    const payMethod = String(shipment.paymentMethod || shipment.payMethod || shipment.collectionMethod || (isDelivered ? 'غير مسجل' : '-'));
    const deductionAmt = Number(shipment.deduction || shipment.discount || shipment.penalty || 0);
    const hasDeduction = deductionAmt > 0;
    const deductionReason = shipment.deductionReason || shipment.deductionNote || '';
    const shipmentSaveId = shipment.id || shipment._id || shipment.waybill || '';

    const modalHTML = `
        <div id="${modalId}" class="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div class="bg-white rounded-3xl shadow-2xl max-w-2xl w-full p-6 space-y-4 border max-h-[90vh] overflow-y-auto text-xs">
                ${deletedBanner}

                <div class="flex justify-between items-center border-b pb-3">
                    <div class="font-bold text-slate-800 text-sm flex items-center gap-2">
                        <i class="fa-solid fa-file-invoice text-safira-600"></i> تفاصيل الشحنة رقم: <span class="text-safira-600">${esc(shipment.waybill || shipment.code || shipment.id || '-')}</span>
                        <span class="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full text-[10px]">${attemptsCount ? `عدد المحاولات: ${attemptsCount}` : 'بدون محاولات'}</span>
                    </div>
                    <button type="button" onclick="document.getElementById('${modalId}').remove()" class="text-slate-400 hover:text-slate-600 text-lg"><i class="fa-solid fa-xmark"></i></button>
                </div>

                <div class="grid grid-cols-2 gap-3">
                    <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">اسم العميل</span><span class="font-bold text-slate-800 text-sm">${esc(shipment.customer || shipment.clientName || 'غير محدد')}</span></div>
                    <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">رقم الهاتف</span><span class="font-bold text-slate-800 text-sm" dir="ltr">${esc(shipment.phone || shipment.clientPhone || 'غير محدد')}</span></div>
                    <div class="bg-slate-50 p-3 rounded-xl border col-span-2"><span class="text-slate-400 block mb-1">المحافظة / المنطقة</span><span class="font-bold text-slate-800">${esc(shipment.city || '-')} - ${esc(regionVal)}</span><span class="text-slate-400 block mt-1">العنوان التفصيلي</span><span class="font-bold text-slate-800">${esc(detailedAddr)}</span></div>
                </div>

                <div class="grid grid-cols-2 gap-3">
                    <div class="bg-amber-50 p-3 rounded-xl border border-amber-200"><span class="text-amber-700 block mb-1">التاجر / المتجر</span><span class="font-bold text-slate-800">${esc(shipment.customMerchant || shipment.merchant?.name || shipment.merchant || 'غير محدد')}</span></div>
                    <div class="bg-blue-50 p-3 rounded-xl border border-blue-200"><span class="text-blue-700 block mb-1">تمت الإضافة بواسطة</span><span class="font-bold text-slate-800">${esc(shipment.addedBy || shipment.creator || 'النظام / الإدارة')}</span></div>
                </div>

                <div class="bg-amber-50 p-3 rounded-xl border border-amber-200"><span class="text-amber-700 block mb-1 font-bold">📝 ملاحظات الشحنة</span><span class="font-bold text-slate-800">${esc(notesVal)}</span></div>

                <div class="grid grid-cols-3 gap-3">
                    <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">حالة الشحنة</span><span class="font-bold text-safira-600">${esc(curStatus)}</span></div>
                    <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">تاريخ ووقت الإضافة</span><span class="font-bold text-slate-800">${esc(shipment.date || shipment.createdAt || 'وقت سابق')}</span></div>
                    <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">تاريخ التسليم والمندوب</span><span class="font-bold text-slate-800">${esc(shipment.deliveryDate || 'لم تسلم بعد')} (${esc(shipment.courier || 'بدون مندوب')})</span></div>
                </div>

                <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">${isReturned ? '❌ سبب المرتجع / الرفض' : isDelivered ? '⭐ رأي العميل' : '💬 ملاحظة الحالة'}</span><span class="font-bold ${isReturned ? 'text-rose-600' : isDelivered ? 'text-emerald-700' : 'text-slate-800'}">${esc(statusReason || '- لا يوجد سبب مسجل -')}</span></div>

                <!-- ===== دورة الشحنة الكاملة ===== -->
                <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-1">
                    <div class="font-bold text-slate-800 text-sm flex justify-between"><span>🛣️ دورة الشحنة الكاملة</span><span class="text-[10px] font-normal text-slate-400">من الإنشاء حتى استلام التاجر</span></div>
                    <div class="pt-2">${timelineHTML}</div>
                </div>

                <!-- ===== المحاولات ===== -->
                <div class="bg-amber-50/50 p-3 rounded-2xl border border-amber-200 space-y-2">
                    <div class="font-bold text-amber-800 text-sm">📞 المحاولات - عدد المحاولات: ${attemptsCount} | عدد الحالات: ${history.length || 1}</div>
                    ${attemptsHTML}
                </div>

                <!-- ===== تغيير الحالة + سبب الحالة ===== -->
                <div class="bg-indigo-50 p-4 rounded-2xl border border-indigo-200 space-y-3">
                    <div class="font-bold text-indigo-800 text-sm">🔄 تغيير حالة الشحنة</div>
                    <div><label class="block text-slate-500 mb-1">الحالة الجديدة</label>
                        <select id="statusSelect-${modalId}" onchange="updateStatusReasonLabel('${modalId}')" class="w-full bg-white border border-slate-300 rounded-xl p-2.5 font-bold text-slate-800">
                            <option value="جديدة" ${curStatus==='جديدة'?'selected':''}>جديدة</option>
                            <option value="قيد الانتظار" ${curStatus==='قيد الانتظار'?'selected':''}>قيد الانتظار</option>
                            <option value="مع المندوب" ${curStatus==='مع المندوب'?'selected':''}>مع المندوب</option>
                            <option value="جاري التوصيل" ${curStatus==='جاري التوصيل'?'selected':''}>جاري التوصيل</option>
                            <option value="تم التسليم" ${curStatus==='تم التسليم'?'selected':''}>تم التسليم</option>
                            <option value="مرتجع" ${curStatus==='مرتجع'?'selected':''}>مرتجع</option>
                            <option value="رفض الاستلام" ${curStatus==='رفض الاستلام'?'selected':''}>رفض الاستلام</option>
                            <option value="ملغي" ${curStatus==='ملغي'?'selected':''}>ملغي</option>
                        </select>
                    </div>
                    <div><label id="statusReasonLabel-${modalId}" class="block text-slate-500 mb-1">${isDelivered ? 'رأي العميل (ايه رأيه في المنتج / الخدمة؟)' : isReturned ? 'سبب المرتجع / الرفض (ليه رجع؟)' : 'ملاحظة الحالة / سبب التغيير'}</label>
                        <textarea id="statusReasonInput-${modalId}" rows="2" placeholder="${isDelivered ? 'مثال: عجبه المنتج، عايز يطلب تاني...' : isReturned ? 'مثال: العميل مش بيرد، العنوان غلط، رفض يدفع...' : 'اكتب سبب تغيير الحالة...'}" class="w-full bg-white border border-slate-300 rounded-xl p-2.5 font-bold text-slate-800">${esc(statusReason)}</textarea>
                    </div>
                    ${isDelivered ? `
                    <div class="grid grid-cols-2 gap-3">
                        <div><label class="block text-slate-500 mb-1">طريقة التحصيل</label>
                            <select id="payMethod-${modalId}" class="w-full bg-white border border-slate-300 rounded-xl p-2.5 font-bold">
                                <option value="">اختر...</option>
                                <option value="نقدي" ${payMethod==='نقدي'?'selected':''}>نقدي</option>
                                <option value="انستا باي" ${payMethod.includes('انستا')?'selected':''}>انستا باي</option>
                                <option value="محفظة" ${payMethod==='محفظة'?'selected':''}>محفظة</option>
                            </select>
                        </div>
                        <div><label class="block text-slate-500 mb-1">خصم على التاجر (لو فيه)</label>
                            <input id="deduction-${modalId}" type="number" value="${deductionAmt}" class="w-full bg-white border border-slate-300 rounded-xl p-2.5 font-bold" placeholder="0" />
                        </div>
                    </div>` : ''}
                    <button type="button" onclick="saveShipmentStatusWithReason('${esc(shipmentSaveId)}', '${modalId}')" class="w-full bg-safira-600 hover:bg-safira-700 text-white font-bold py-2.5 rounded-xl transition">حفظ الحالة + السبب</button>
                    <div class="text-[10px] text-slate-400 text-center">حفظ الحالة هيسجل تلقائي في دورة الشحنة: التاريخ + مين + من ايه لـ ايه</div>
                </div>

                <!-- ===== الأسعار + التحصيل + الخصم ===== -->
                <div class="bg-emerald-50 p-3.5 rounded-2xl border border-emerald-200 grid grid-cols-3 gap-3 text-center">
                    <div><span class="text-slate-500 block text-[10px]">مبلغ الشحنة المطلوبة</span><span class="font-bold text-emerald-700 text-sm">${Number(shipment.amount || shipment.cod || shipment.total || 0)} ج.م</span><span class="block text-[10px] text-slate-500 mt-1">طريقة التحصيل: <b class="text-slate-800">${esc(payMethod)}</b></span></div>
                    <div><span class="text-slate-500 block text-[10px]">شحن التاجر</span><span class="font-bold text-blue-700 text-sm">${Number(shipment.ship || shipment.mShip || shipment.shippingFee || 0)} ج.م</span><span class="block text-[10px] mt-1 ${hasDeduction ? 'text-rose-600 font-bold' : 'text-slate-400'}">${hasDeduction ? `اتخصم: ${money(deductionAmt)}` : 'مفيش خصم'}</span></div>
                    <div><span class="text-slate-500 block text-[10px]">صافي مستحق التاجر</span><span class="font-bold text-slate-800 text-sm">${(Number(shipment.amount || shipment.cod || shipment.total || 0) - Number(shipment.ship || shipment.mShip || 0) - deductionAmt)} ج.م</span><span class="block text-[10px] text-slate-500 mt-1">${deductionReason ? `سبب الخصم: ${esc(deductionReason)}` : ''}</span></div>
                </div>

                <div class="flex justify-end pt-2"><button type="button" onclick="document.getElementById('${modalId}').remove()" class="bg-slate-800 text-white px-4 py-2 rounded-xl text-xs font-bold">إغلاق</button></div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
};

// يغير لابل خانة السبب حسب الحالة المختارة
window.updateStatusReasonLabel = function (modalId) {
    const sel = document.getElementById('statusSelect-' + modalId);
    const label = document.getElementById('statusReasonLabel-' + modalId);
    const input = document.getElementById('statusReasonInput-' + modalId);
    if (!sel || !label || !input) return;
    const v = sel.value;
    if (v === 'تم التسليم') {
        label.innerText = 'رأي العميل (ايه رأيه في المنتج / الخدمة؟)';
        input.placeholder = 'مثال: عجبه المنتج، عايز يطلب تاني...';
    } else if (v === 'مرتجع' || v === 'رفض الاستلام' || v === 'ملغي') {
        label.innerText = 'سبب المرتجع / الرفض (ليه رجع؟)';
        input.placeholder = 'مثال: العميل مش بيرد، العنوان غلط، رفض يدفع...';
    } else {
        label.innerText = 'ملاحظة الحالة / سبب التغيير';
        input.placeholder = 'اكتب سبب تغيير الحالة...';
    }
};

// حفظ الحالة + السبب + طريقة التحصيل والخصم + سجل الدورة
window.saveShipmentStatusWithReason = async function (shipmentId, modalId) {
    const sel = document.getElementById('statusSelect-' + modalId);
    const reasonInput = document.getElementById('statusReasonInput-' + modalId);
    const payMethodEl = document.getElementById('payMethod-' + modalId);
    const deductionEl = document.getElementById('deduction-' + modalId);
    if (!sel) return;

    const newStatus = sel.value;
    const reason = reasonInput ? reasonInput.value.trim() : '';
    if ((newStatus === 'مرتجع' || newStatus === 'رفض الاستلام' || newStatus === 'ملغي') && !reason) {
        if (typeof showNotification === 'function') {
            showNotification('لازم تكتب سبب المرتجع / الرفض', 'error');
        }
        return;
    }

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const targetKey = String(shipmentId ?? '').trim();
    const s = (store.shipments || []).find(x =>
        x && (
            String(x.id || '') === targetKey ||
            String(x._id || '') === targetKey ||
            String(x.waybill || '') === targetKey ||
            String(x.code || '') === targetKey
        )
    );
    if (!s) return;

    if (s.originalNotes === undefined && s.notes) {
        s.originalNotes = s.notes;
    }

    const oldStatus = s.status || '';
    const actor = (typeof getCurrentUserName === 'function') ? getCurrentUserName() : 'الإدارة';
    const nowIso = new Date().toISOString();

    s.status = newStatus;
    s.statusReason = reason;
    s.statusNote = reason;
    s.reason = reason;

    if (newStatus === 'مرتجع' || newStatus === 'رفض الاستلام') {
        s.returnReason = reason;
        s.returnDate = nowIso;
    }
    if (newStatus === 'تم التسليم') {
        s.customerFeedback = reason;
        s.customerOpinion = reason;
        s.deliveryNote = reason;
        s.deliveryDate = new Date().toLocaleString('ar-EG');
    }
    if (payMethodEl && payMethodEl.value) {
        s.paymentMethod = payMethodEl.value;
        s.payMethod = payMethodEl.value;
    }
    if (deductionEl && deductionEl.value !== '') {
        s.deduction = Number(deductionEl.value) || 0;
    }

    if (!Array.isArray(s.history)) s.history = [];
    const historyEntry = {
        date: nowIso,
        action: 'تغيير الحالة',
        from: oldStatus,
        to: newStatus,
        by: actor,
        note: reason
    };
    s.history.push(historyEntry);

    if (typeof appendShipmentLifecycleEvent === 'function') {
        appendShipmentLifecycleEvent(s, 'تغيير الحالة', actor, { from: oldStatus, to: newStatus, note: reason });
    }

    const lifecycleHistory = Array.isArray(s.lifecycleHistory) && s.lifecycleHistory.length > 0
        ? s.lifecycleHistory
        : s.history;

    // حفظ سحابي لو موجود (مع مسار احتياطي لـ shipments-status)
    let cloudSaved = false;
    let cloudMode = 'none';
    try {
        const resolvedId = typeof resolveApiEntityId === 'function'
            ? resolveApiEntityId(s, s.code || s.waybill || '')
            : String(s._id || s.id || s.code || '').trim();

        if (typeof API_BASE_URL !== 'undefined' && resolvedId) {
            const base = String(API_BASE_URL).replace(/\/+$/, '');
            const payload = {
                ...s,
                id: resolvedId,
                _id: s._id || resolvedId,
                reason,
                statusReason: reason,
                statusNote: reason,
                lifecycleHistory
            };

            try {
                const putRes = await fetch(`${base}/shipments/${encodeURIComponent(resolvedId)}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (putRes.ok) {
                    cloudSaved = true;
                    cloudMode = 'put';
                } else {
                    console.warn('Shipment PUT failed with status:', putRes.status);
                }
            } catch (putErr) {
                console.warn('Shipment PUT error:', putErr);
            }

            if (!cloudSaved) {
                const statusRes = await fetch(`${base}/shipments-status`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (statusRes.ok) {
                    cloudSaved = true;
                    cloudMode = 'status-fallback';
                } else {
                    console.warn('Shipment status sync failed:', statusRes.status);
                }
            }
        }
    } catch (e) {
        cloudSaved = false;
        console.warn('Shipment cloud sync error:', e);
    }

    try { localStorage.setItem('safira_app_data', JSON.stringify(store)); } catch (e) {}
    if (typeof saveData === 'function') {
        try { saveData(store); } catch (e) {}
    }

    document.getElementById(modalId)?.remove();
    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
    if (typeof renderLogisticDistributionTable === 'function') renderLogisticDistributionTable();
    if (typeof showNotification === 'function') {
        if (cloudSaved && cloudMode === 'put') {
            showNotification('تم تحديث الحالة + السبب بنجاح', 'success');
        } else if (cloudSaved) {
            showNotification('تم التحديث وحفظه سحابياً عبر المسار الاحتياطي', 'success');
        } else {
            showNotification('تم التحديث محلياً، لكن تعذر تأكيد الحفظ السحابي', 'warning');
        }
    }
};

function genericTableFilter(searchInputId, dateFromId, dateToId, data, fields, renderCallback) {
    const query = (document.getElementById(searchInputId)?.value || '').toLowerCase().trim();
    const dateFrom = document.getElementById(dateFromId)?.value || '';
    const dateTo = document.getElementById(dateToId)?.value || '';

    const filtered = (data || []).filter(item => {
        let matchQuery = true;
        if (query) {
            matchQuery = fields.some(field => {
                let val = getNestedValue(item, field);
                if (val === null || val === undefined) return false;
                if (typeof val === 'object') val = val.name || val.username || JSON.stringify(val);
                return String(val).toLowerCase().includes(query);
            });
        }

        let matchDate = true;
        const itemDate = (item.date || item.createdAt || '').toString().slice(0, 10);
        if (dateFrom && itemDate < dateFrom) matchDate = false;
        if (dateTo && itemDate > dateTo) matchDate = false;

        return matchQuery && matchDate;
    });

    renderCallback(filtered);
}

// ==========================================
// أدوات مساعدة للبحث، التدقيق، وسجل حركة الشحنة
// ==========================================
function getNestedFieldValue(obj, path) {
    if (!obj || typeof obj !== 'object' || !path) return '';
    const parts = path.split('.');
    let current = obj;
    for (let i = 0; i < parts.length; i++) {
        if (current === null || current === undefined) return '';
        current = current[parts[i]];
    }
    return current === null || current === undefined ? '' : current;
}

function attachAuditMetadata(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    const activeUser = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null;
    obj.addedBy = activeUser ? (activeUser.name || activeUser.username || 'مؤمن') : 'مدير النظام';
    obj.createdAt = new Date().toISOString();
    return obj;
}

function appendShipmentLifecycleEvent(shipment, eventName, actorName, extraMeta = {}) {
    if (!shipment || typeof shipment !== 'object') return;
    if (!Array.isArray(shipment.lifecycleHistory)) {
        shipment.lifecycleHistory = [];
    }
    shipment.lifecycleHistory.push({
        stage: eventName,
        status: shipment.status || '',
        actor: actorName || (typeof getCurrentUserName === 'function' ? getCurrentUserName() : 'system'),
        at: new Date().toISOString(),
        ...extraMeta
    });
}
// ==========================================
// فلترة وإعادة ضبط جدول الشحنات والمحافظات
// ==========================================
function filterShipmentsTable() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    let shipments = Array.isArray(store.shipments) ? [...store.shipments] : [];

    const activeUser = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null;
    if (activeUser && activeUser.role === 'merchant') {
        shipments = shipments.filter(s => {
            const mName = s.merchant?.name || s.merchant?.username || s.merchant || s.merchantName || '';
            return mName === activeUser.name;
        });
    }

    const searchInput = document.getElementById('shipmentSearchInput');
    const dateFromEl = document.getElementById('filterDateFrom');
    const dateToEl = document.getElementById('filterDateTo');

    const query = (searchInput && typeof searchInput.value === 'string')
        ? searchInput.value.trim().toLowerCase()
        : '';
    const dateFrom = (dateFromEl && dateFromEl.value) ? dateFromEl.value : '';
    const dateTo = (dateToEl && dateToEl.value) ? dateToEl.value : '';

    const searchFields = [
        'id',
        'code',
        'trackingNumber',
        'merchant',
        'merchant.name',
        'merchant.username',
        'merchantName',
        'city',
        'governorate',
        'region',
        'address',
        'customer',
        'recipientName',
        'customerName',
        'phone',
        'customerPhone',
        'addedBy',
        'status'
    ];

    const filtered = shipments.filter(item => {
        if (!item || typeof item !== 'object') return false;

        let matchQuery = true;
        if (query) {
            matchQuery = searchFields.some(field => {
                const val = typeof getNestedFieldValue === 'function'
                    ? getNestedFieldValue(item, field)
                    : (typeof getNestedValue === 'function' ? getNestedValue(item, field) : '');
                return String(val ?? '').toLowerCase().includes(query);
            });
        }

        let matchDate = true;
        const itemDate = String(item.date || item.createdAt || '').slice(0, 10);
        if (dateFrom && (!itemDate || itemDate < dateFrom)) matchDate = false;
        if (dateTo && (!itemDate || itemDate > dateTo)) matchDate = false;

        return matchQuery && matchDate;
    });

    if (typeof renderShipmentsTableData === 'function') {
        renderShipmentsTableData(filtered);
    }
}

function resetShipmentFilters() {
    const searchEl = document.getElementById('shipmentSearchInput');
    const dateFromEl = document.getElementById('filterDateFrom');
    const dateToEl = document.getElementById('filterDateTo');

    if (searchEl) searchEl.value = '';
    if (dateFromEl) dateFromEl.value = '';
    if (dateToEl) dateToEl.value = '';

    if (typeof selectedGovernorateFilter !== 'undefined') {
        selectedGovernorateFilter = null;
    } else {
        window.selectedGovernorateFilter = null;
    }

    if (typeof renderShipmentsTable === 'function') {
        renderShipmentsTable();
    }
}

function resetGovernorateFilter() {
    if (typeof filterByGovernorate === 'function') {
        filterByGovernorate(null);
    }
}

if (typeof getNestedFieldValue === 'function') window.getNestedFieldValue = getNestedFieldValue;
if (typeof attachAuditMetadata === 'function') window.attachAuditMetadata = attachAuditMetadata;
if (typeof appendShipmentLifecycleEvent === 'function') window.appendShipmentLifecycleEvent = appendShipmentLifecycleEvent;
if (typeof filterByGovernorate === 'function') window.filterByGovernorate = filterByGovernorate;
window.filterShipmentsTable = filterShipmentsTable;
window.resetShipmentFilters = resetShipmentFilters;
window.resetGovernorateFilter = resetGovernorateFilter;

// 1) إسناد الشحنة المرتجعة من المندوب إلى المخزن (بانتظار الاعتماد)
function markReturnAssignedToWarehouse(shipment, receiverName = '') {
    if (!shipment) return;
    shipment.returnAssignedToWarehouse = true;
    shipment.warehouseReturnStatus = 'pending';
    shipment.warehouseApproved = false;
    shipment.warehouseReceived = false;
    shipment.assignedToMerchant = false;
    shipment.returnSubmittedAt = shipment.returnSubmittedAt || new Date().toISOString();
    if (receiverName) shipment.warehouseReceiverName = receiverName;

    if (typeof appendShipmentLifecycleEvent === 'function') {
        appendShipmentLifecycleEvent(shipment, 'return_assigned_to_warehouse', receiverName);
    }
}

// 2) اعتماد المرتجع داخل المخزن
function markWarehouseReturnApproved(shipment, approvedBy = '') {
    if (!shipment) return;
    const actor = approvedBy || (typeof getCurrentUserName === 'function' ? getCurrentUserName() : 'admin');
    shipment.returnAssignedToWarehouse = true;
    shipment.warehouseApproved = true;
    shipment.warehouseReceived = true;
    shipment.warehouseReturnStatus = 'approved';
    shipment.warehouseApprovedAt = new Date().toISOString();
    shipment.warehouseApprovedBy = actor;

    if (typeof appendShipmentLifecycleEvent === 'function') {
        appendShipmentLifecycleEvent(shipment, 'warehouse_return_approved', actor);
    }
}

// 3) تسليم المرتجع للتاجر (مع الإبقاء على علامات المرتجع والاعتماد)
function markReturnAssignedToMerchant(shipment, merchantName = '', handedBy = '') {
    if (!shipment) return;
    const actor = handedBy || (typeof getCurrentUserName === 'function' ? getCurrentUserName() : 'admin');
    shipment.assignedToMerchant = true;
    shipment.assignedToMerchantAt = new Date().toISOString();
    shipment.assignedToMerchantBy = actor;
    if (merchantName) shipment.merchant = shipment.merchant || merchantName;

    if (typeof appendShipmentLifecycleEvent === 'function') {
        appendShipmentLifecycleEvent(shipment, 'return_assigned_to_merchant', actor, {
            merchant: shipment.merchant || merchantName || ''
        });
    }
}

// ==========================================
// دالة موحدة لتصحيح أسعار الشحنات النشطة تلقائياً
// ==========================================
function recalculateActiveShipmentsRates() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : null);
    if (!store || !Array.isArray(store.shipments)) return;

    let updatedCount = 0;

    store.shipments = store.shipments.map((s) => {
        if (!s || s.isDeleted) return s;

        const st = String(s.status || '').trim();
        // حماية الشحنات المسلمة أو المسوّاة مالياً من تعديل الأسعار بأثر رجعي
        const isFinalized =
            st === 'تم التسليم' ||
            st === 'delivered' ||
            s.settled === true ||
            s.isSettled === true ||
            s.merchantSettled === true ||
            s.courierSettled === true;

        if (isFinalized) return s;

        const computed =
            typeof getRatesForLocation === 'function'
                ? getRatesForLocation(s.city, s.region || s.address, s.shippingType)
                : { merchantPrice: 100, courierPrice: 35 };

        const nextMShip = Number(computed?.merchantPrice) || 100;
        const nextCShip = Number(computed?.courierPrice) || 35;

        if (Number(s.mShip) !== nextMShip || Number(s.cShip) !== nextCShip) {
            updatedCount++;
            return {
                ...s,
                mShip: nextMShip,
                shippingFee: nextMShip,
                cShip: nextCShip,
                courierCommission: nextCShip
            };
        }

        return s;
    });

    window.appData = store;

    if (updatedCount > 0) {
        try {
            const cachedLocal = JSON.parse(localStorage.getItem('app_shipping_data') || '{}') || {};
            localStorage.setItem(
                'app_shipping_data',
                JSON.stringify({
                    ...cachedLocal,
                    ...store,
                    rates: store.rates || [],
                    courierRates: store.courierRates || [],
                    shipments: store.shipments
                })
            );
        } catch (e) {
            console.warn('تعذر تحديث التخزين المحلي بعد إعادة حساب الأسعار:', e);
        }

        if (typeof saveData === 'function') {
            try {
                saveData(store);
            } catch (e) {
                console.warn('تعذر استدعاء saveData بعد إعادة حساب الأسعار:', e);
            }
        }

        if (typeof renderShipmentsTable === 'function') {
            renderShipmentsTable();
        }
        if (typeof renderWarehouseTables === 'function') {
            renderWarehouseTables();
        }
    }

    console.log(`🔄 تم تحديث أسعار ${updatedCount} شحنة نشطة تلقائياً من جدول الأسعار`);
}

window.recalculateActiveShipmentsRates = recalculateActiveShipmentsRates;

function normalizeArabicLocationText(val) {
    return (val || '')
        .toString()
        .trim()
        .toLowerCase()
        .replace(/^محافظة\s+/u, '')
        .replace(/[أإآا]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

async function loadRatesSmartly() {
    window.appData = window.appData || {};

    let cachedLocal = {};
    try {
        cachedLocal = JSON.parse(localStorage.getItem('app_shipping_data') || '{}') || {};
    } catch (e) {
        cachedLocal = {};
    }

    const fallbackRates = Array.isArray(window.appData.rates) && window.appData.rates.length
        ? window.appData.rates
        : (Array.isArray(cachedLocal.rates) && cachedLocal.rates.length
            ? cachedLocal.rates
            : (Array.isArray(window.appData.merchantPricing) ? window.appData.merchantPricing : []));

    const fallbackCourierRates = Array.isArray(window.appData.courierRates) && window.appData.courierRates.length
        ? window.appData.courierRates
        : (Array.isArray(cachedLocal.courierRates) && cachedLocal.courierRates.length
            ? cachedLocal.courierRates
            : (Array.isArray(window.appData.courierPricing) ? window.appData.courierPricing : []));

    const fallbackStatusRules = Array.isArray(window.appData.statusRules) && window.appData.statusRules.length
        ? window.appData.statusRules
        : (Array.isArray(cachedLocal.statusRules) && cachedLocal.statusRules.length
            ? cachedLocal.statusRules
            : (Array.isArray(window.adminStatusRules) ? window.adminStatusRules : []));

    let finalRates = fallbackRates;
    let finalCourierRates = fallbackCourierRates;
    let finalStatusRules = fallbackStatusRules;

    try {
        const apiBase = typeof API_BASE_URL !== 'undefined' ? String(API_BASE_URL).replace(/\/+$/, '') : '/api';
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/rates` : `${apiBase}/api/rates`;
        const response = await fetch(endpoint, { cache: 'no-store' });

        if (!response.ok) throw new Error('Failed to fetch rates');

        const data = await response.json();
        const serverRates = Array.isArray(data?.rates) ? data.rates : (Array.isArray(data?.data?.rates) ? data.data.rates : null);
        const serverCourierRates = Array.isArray(data?.courierRates) ? data.courierRates : (Array.isArray(data?.data?.courierRates) ? data.data.courierRates : null);
        const serverStatusRules = Array.isArray(data?.statusRules) ? data.statusRules : (Array.isArray(data?.data?.statusRules) ? data.data.statusRules : null);

        finalRates = (serverRates && serverRates.length > 0) ? serverRates : fallbackRates;
        finalCourierRates = (serverCourierRates && serverCourierRates.length > 0) ? serverCourierRates : fallbackCourierRates;
        finalStatusRules = (serverStatusRules && serverStatusRules.length > 0) ? serverStatusRules : fallbackStatusRules;

        console.log("تم تحميل وعرض الأسعار والعمولات بنجاح سحابياً");
    } catch (error) {
        console.error("Error loading rates smartly:", error);
    }

    window.appData.rates = finalRates;
    window.appData.courierRates = finalCourierRates;
    window.appData.statusRules = finalStatusRules;
    window.adminStatusRules = finalStatusRules;
    window._cachedShippingRates = finalRates;
    window._cachedCourierRates = finalCourierRates;

    try {
        localStorage.setItem('app_shipping_data', JSON.stringify({
            ...cachedLocal,
            ...window.appData,
            rates: finalRates,
            courierRates: finalCourierRates,
            statusRules: finalStatusRules
        }));
    } catch (lsErr) {}

    if (typeof renderMerchantPricingTable === 'function') {
        renderMerchantPricingTable(finalRates);
    }
    if (typeof renderCourierPricingTable === 'function') {
        renderCourierPricingTable(finalCourierRates);
    }
    if (typeof recalculateActiveShipmentsRates === 'function') {
        recalculateActiveShipmentsRates();
    }
    if (typeof renderShipmentsTable === 'function') {
        renderShipmentsTable();
    }
}

if (!window.__safiraCloudSyncWrapped && typeof runLockedCloudSync === 'function') {
    window.__safiraCloudSyncWrapped = true;

    const __rawLoadCloudData = typeof loadCloudData === 'function'
        ? loadCloudData
        : (typeof window.loadCloudData === 'function' ? window.loadCloudData.bind(window) : null);

    const __rawLoadRatesSmartly = typeof loadRatesSmartly === 'function'
        ? loadRatesSmartly
        : (typeof window.loadRatesSmartly === 'function' ? window.loadRatesSmartly.bind(window) : null);

    if (__rawLoadCloudData) {
        const lockedLoadCloudData = function (force = false, ...args) {
            return runLockedCloudSync(() => __rawLoadCloudData.apply(this, [force, ...args]));
        };
        window.loadCloudData = lockedLoadCloudData;
        if (typeof loadCloudData !== 'undefined') {
            loadCloudData = lockedLoadCloudData;
        }
    }

    if (__rawLoadRatesSmartly) {
        const lockedLoadRatesSmartly = function (...args) {
            return runLockedCloudSync(() => __rawLoadRatesSmartly.apply(this, args));
        };
        window.loadRatesSmartly = lockedLoadRatesSmartly;
        if (typeof loadRatesSmartly !== 'undefined') {
            loadRatesSmartly = lockedLoadRatesSmartly;
        }
    }
}


async function persistRatesToCloud(nextRates, nextCourierRates) {
    const safeRates = Array.isArray(nextRates) ? nextRates : [];
    const safeCourierRates = Array.isArray(nextCourierRates) ? nextCourierRates : [];

    window.appData = window.appData || {};
    window.appData.rates = safeRates;
    window.appData.courierRates = safeCourierRates;
    window._cachedShippingRates = safeRates;
    window._cachedCourierRates = safeCourierRates;

    try {
        const cachedLocal = JSON.parse(localStorage.getItem('app_shipping_data') || '{}') || {};
        localStorage.setItem('app_shipping_data', JSON.stringify({
            ...cachedLocal,
            ...window.appData,
            rates: safeRates,
            courierRates: safeCourierRates
        }));
    } catch (e) {}

    const apiBase = typeof API_BASE_URL !== 'undefined' ? String(API_BASE_URL).replace(/\/+$/, '') : '/api';
    const endpoint = apiBase.endsWith('/api') ? `${apiBase}/rates` : `${apiBase}/api/rates`;

    const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            rates: safeRates,
            courierRates: safeCourierRates,
            allowEmptyRates: safeRates.length === 0,
            allowEmptyCourierRates: safeCourierRates.length === 0
        })
    });

    if (!res.ok) throw new Error('فشل التحديث في السحابة');
    await loadRatesSmartly();
}

window.deleteRateByIndex = async function (index) {
    if (typeof hasPermission === 'function' && !hasPermission('edit_rates')) {
        if (typeof showNotification === 'function') showNotification('ليس لديك صلاحية تعديل الأسعار', 'error');
        return;
    }
    if (!confirm('هل أنت متأكد من حذف هذا السعر نهائياً من السحابة؟')) return;
    try {
        const dataSource = window.appData || { rates: [], courierRates: [] };
        const nextRates = [...(dataSource.rates || [])];
        nextRates.splice(index, 1);
        await persistRatesToCloud(nextRates, dataSource.courierRates || []);
    } catch (e) {
        console.error("Delete rate error:", e);
        alert('فشل التحديث في السحابة');
    }
};

window.deleteCourierRateByIndex = async function (index) {
    if (typeof hasPermission === 'function' && !hasPermission('edit_rates')) {
        if (typeof showNotification === 'function') showNotification('ليس لديك صلاحية تعديل الأسعار', 'error');
        return;
    }
    if (!confirm('هل أنت متأكد من حذف هذه العمولة نهائياً من السحابة؟')) return;
    try {
        const dataSource = window.appData || { rates: [], courierRates: [] };
        const nextCourierRates = [...(dataSource.courierRates || [])];
        nextCourierRates.splice(index, 1);
        await persistRatesToCloud(dataSource.rates || [], nextCourierRates);
    } catch (e) {
        console.error("Delete courier rate error:", e);
        alert('فشل التحديث في السحابة');
    }
};

function getRatesForLocation(city, region) {
    let merchantPrice = 100;
    let courierPrice = 35;

    try {
        let rates = [];
        let courierRates = [];

        if (Array.isArray(window.appData?.rates) && window.appData.rates.length) {
            rates = window.appData.rates;
        } else if (Array.isArray(window._cachedShippingRates) && window._cachedShippingRates.length) {
            rates = window._cachedShippingRates;
        } else if (Array.isArray(window.appData?.merchantPricing) && window.appData.merchantPricing.length) {
            rates = window.appData.merchantPricing;
        }

        if (Array.isArray(window.appData?.courierRates) && window.appData.courierRates.length) {
            courierRates = window.appData.courierRates;
        } else if (Array.isArray(window._cachedCourierRates) && window._cachedCourierRates.length) {
            courierRates = window._cachedCourierRates;
        } else if (Array.isArray(window.appData?.courierPricing) && window.appData.courierPricing.length) {
            courierRates = window.appData.courierPricing;
        }

        if (!rates.length || !courierRates.length) {
            try {
                const cached = JSON.parse(localStorage.getItem('app_shipping_data') || '{}') || {};
                if (!rates.length) {
                    rates = Array.isArray(cached.rates) && cached.rates.length
                        ? cached.rates
                        : (Array.isArray(cached.merchantPricing) ? cached.merchantPricing : []);
                }
                if (!courierRates.length) {
                    courierRates = Array.isArray(cached.courierRates) && cached.courierRates.length
                        ? cached.courierRates
                        : (Array.isArray(cached.courierPricing) ? cached.courierPricing : []);
                }
            } catch (e) {}
        }

        const normalizeFn = typeof normalizeArabicLocationText === 'function'
            ? normalizeArabicLocationText
            : (v) => String(v || '').trim().toLowerCase();

        const cNorm = normalizeFn(city);
        const rNorm = normalizeFn(region);

        const isGeneralRegion = (rr) => {
            const n = normalizeFn(rr);
            return !n || n.includes('عام') || n.includes('كل') || n === 'عام للمحافظة';
        };

        const matchRate = (list, defaultVal) => {
            if (!Array.isArray(list) || !list.length) return defaultVal;

            // 1. مطابقة تامة للمحافظة والمنطقة
            let exact = list.find(item => {
                if (!item) return false;
                const itemCity = normalizeFn(item.city || item.governorate || '');
                const itemRegion = normalizeFn(item.region || item.area || '');
                return cNorm && rNorm && itemCity === cNorm && itemRegion === rNorm;
            });

            // 2. مطابقة المنطقة داخل نص المنطقة أو العنوان الممرر
            if (!exact && cNorm && rNorm) {
                exact = list.find(item => {
                    if (!item) return false;
                    const itemCity = normalizeFn(item.city || item.governorate || '');
                    const itemRegion = normalizeFn(item.region || item.area || '');
                    return itemCity === cNorm && itemRegion && (rNorm.includes(itemRegion) || itemRegion.includes(rNorm));
                });
            }

            // 3. سعر عام للمحافظة
            if (!exact && cNorm) {
                exact = list.find(item => {
                    if (!item) return false;
                    const itemCity = normalizeFn(item.city || item.governorate || '');
                    return itemCity === cNorm && isGeneralRegion(item.region || item.area || '');
                });
            }

            if (exact) {
                const parsed = parseFloat(exact.price ?? exact.rate ?? exact.amount ?? exact.commission);
                if (!Number.isNaN(parsed) && parsed > 0) return parsed;
            }
            return defaultVal;
        };

        merchantPrice = matchRate(rates, 100);
        courierPrice = matchRate(courierRates, 35);
    } catch (err) {
        console.error("خطأ في جلب السعر للموقع:", err);
    }

    return { merchantPrice, courierPrice };
}

if (typeof loadRatesSmartly === 'function') window.loadRatesSmartly = loadRatesSmartly;
window.getRatesForLocation = getRatesForLocation;
if (typeof deleteRateByIndex === 'function') window.deleteRateByIndex = deleteRateByIndex;
if (typeof deleteCourierRateByIndex === 'function') window.deleteCourierRateByIndex = deleteCourierRateByIndex;

// ==========================================
// 4. دوال عرض الجداول (موحّدة وتقرأ من appData مباشرة أو عبر loadRatesSmartly)
// ==========================================
async function renderMerchantPricingTable(preloadedRates) {
    const tbody = document.getElementById('merchantPricingTableBody');
    if (!tbody) return;

    let rates = Array.isArray(preloadedRates) ? preloadedRates : (window.appData?.rates || null);
    if (!Array.isArray(rates)) {
        const data = (typeof getData === 'function') ? await getData() : {};
        rates = data?.rates || data?.pricingRates || [];
    }

    if (!rates.length) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center p-4 text-slate-400">لا توجد أسعار مسجلة حالياً</td></tr>`;
        return;
    }

    tbody.innerHTML = rates.map((item, index) => {
        const cityName = item.city || item.City || item.governorate || '—';
        const regionName = item.region || item.Region || item.area || 'عام للمحافظة';
        const shippingTypeName = item.shippingType || item.ShippingType || item.type || 'عادي';
        const itemPrice = item.price ?? item.Price ?? item.rate ?? 0;

        return `
            <tr class="border-b hover:bg-slate-50 transition">
                <td class="p-3 font-medium text-slate-800">${cityName}</td>
                <td class="p-3 text-slate-600">${regionName}</td>
                <td class="p-3 text-slate-600">${shippingTypeName}</td>
                <td class="p-3 font-semibold text-indigo-600">${itemPrice} ج.م</td>
                <td class="p-3 text-center">
                    <button type="button" onclick="deleteRateByIndex(${index})" class="text-red-500 hover:text-red-700 p-1"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>
        `;
    }).join('');
}
window.renderMerchantPricingTable = renderMerchantPricingTable;

async function renderCourierPricingTable(preloadedCourierRates) {
    const tbody = document.getElementById('courierPricingTableBody');
    if (!tbody) return;

    let courierRates = Array.isArray(preloadedCourierRates) ? preloadedCourierRates : (window.appData?.courierRates || null);
    if (!Array.isArray(courierRates)) {
        const data = (typeof getData === 'function') ? await getData() : {};
        courierRates = data?.courierRates || data?.couriersRates || [];
    }

    if (!courierRates.length) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center p-4 text-slate-400">لا توجد عمولات مسجلة حالياً</td></tr>`;
        return;
    }

    tbody.innerHTML = courierRates.map((item, index) => {
        const cityName = item.city || item.City || item.governorate || '—';
        const regionName = item.region || item.Region || item.area || 'عام للمحافظة';
        const shippingTypeName = item.shippingType || item.ShippingType || item.type || 'عادي';
        const itemPrice = item.price ?? item.Price ?? item.rate ?? 0;

        return `
            <tr class="border-b hover:bg-slate-50 transition">
                <td class="p-3 font-medium text-slate-800">${cityName}</td>
                <td class="p-3 text-slate-600">${regionName}</td>
                <td class="p-3 text-slate-600">${shippingTypeName}</td>
                <td class="p-3 font-semibold text-emerald-600">${itemPrice} ج.م</td>
                <td class="p-3 text-center">
                    <button type="button" onclick="deleteCourierRateByIndex(${index})" class="text-red-500 hover:text-red-700 p-1"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>
        `;
    }).join('');
}
window.renderCourierPricingTable = renderCourierPricingTable;

// ==========================================
// 5. دوال الفتح والإغلاق الخاصة بالتجار والمناديب
// ==========================================
function openAddMerchantPricingModal() {
    window.currentPricingTarget = 'merchant';
    const modal = document.getElementById('addMerchantPricingModal');
    const title = document.getElementById('pricingModalTitle');
    const label = document.getElementById('ratePriceLabel');

    if (title) title.innerHTML = `<i class="fa-solid fa-store text-indigo-600"></i> إضافة سعر شحن جديد (للتاجر)`;
    if (label) label.innerText = `سعر الشحن (ج.م)`;

    const form = document.querySelector('#addMerchantPricingModal form');
    if (form) form.reset();

    if (modal) modal.classList.remove('hidden');
}
window.openAddMerchantPricingModal = openAddMerchantPricingModal;

function openAddCourierPricingModal() {
    window.currentPricingTarget = 'courier';
    const modal = document.getElementById('addMerchantPricingModal');
    const title = document.getElementById('pricingModalTitle');
    const label = document.getElementById('ratePriceLabel');

    if (title) title.innerHTML = `<i class="fa-solid fa-motorcycle text-emerald-600"></i> إضافة عمولة جديدة (للمندوب)`;
    if (label) label.innerText = `عمولة المندوب (ج.م)`;

    const form = document.querySelector('#addMerchantPricingModal form');
    if (form) form.reset();

    if (modal) modal.classList.remove('hidden');
}
window.openAddCourierPricingModal = openAddCourierPricingModal;

function closeMerchantPricingModal() {
    const modal = document.getElementById('addMerchantPricingModal');
    if (modal) modal.classList.add('hidden');
}
window.closeMerchantPricingModal = closeMerchantPricingModal;

// ==========================================
// دالة موحدة لحفظ أسعار الشحن والعمولات (سحابياً ومحلياً)
// ==========================================
let isSavingPricingRate = false;

async function handleSavePricingRate(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    if (isSavingPricingRate) return;
    if (typeof isCloudSyncInProgress !== 'undefined' && isCloudSyncInProgress) return;

    isSavingPricingRate = true;
    if (typeof isCloudSyncInProgress !== 'undefined') isCloudSyncInProgress = true;

    const submitBtn =
        (event && event.target && typeof event.target.closest === 'function' && event.target.closest('button, input[type="submit"]')) ||
        event?.submitter ||
        document.querySelector(
            '#addMerchantPricingModal button[type="submit"], #pricingModal button[type="submit"], #rateModal button[type="submit"], [id*="pricing"] button[type="submit"]'
        );

    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.dataset.saving = '1';
    }

    const cityInput = document.getElementById('rateCity') || document.getElementById('pricingCity');
    const regionInput = document.getElementById('rateRegion') || document.getElementById('pricingRegion');
    const typeInput = document.getElementById('rateShippingType') || document.getElementById('pricingType') || document.getElementById('rateType');
    const priceInput = document.getElementById('ratePrice') || document.getElementById('pricingPrice');

    const cityVal = cityInput ? cityInput.value.trim() : '';
    const regionVal = regionInput ? (regionInput.value.trim() || 'عام للمحافظة') : 'عام للمحافظة';
    const shippingTypeVal = typeInput ? (typeInput.value.trim() || 'عادي') : 'عادي';
    const rawPrice = priceInput ? priceInput.value.trim() : '';
    const priceNum = Number(rawPrice);

    if (!cityVal || rawPrice === '' || Number.isNaN(priceNum) || priceNum < 0) {
        if (typeof showNotification === 'function') {
            showNotification("يرجى إدخال المحافظة والسعر بشكل صحيح", "error");
        } else {
            alert("يرجى إدخال المحافظة والسعر بشكل صحيح.");
        }

        isSavingPricingRate = false;
        if (typeof isCloudSyncInProgress !== 'undefined') isCloudSyncInProgress = false;
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.dataset.saving = '0';
        }
        return;
    }

    const apiBase = typeof API_BASE_URL !== 'undefined' ? String(API_BASE_URL).replace(/\/+$/, '') : '/api';
    const ratesEndpoint = apiBase.endsWith('/api') ? `${apiBase}/rates` : `${apiBase}/api/rates`;

    try {
        if (typeof ensureAppDataStructure === 'function') ensureAppDataStructure();
        window.appData = window.appData || {};

        let localSnapshot = {};
        try {
            localSnapshot = JSON.parse(localStorage.getItem('app_shipping_data') || '{}') || {};
        } catch (e) {
            localSnapshot = {};
        }

        let rates =
            Array.isArray(window.appData.rates) && window.appData.rates.length
                ? [...window.appData.rates]
                : Array.isArray(localSnapshot.rates)
                ? [...localSnapshot.rates]
                : [];

        let courierRates =
            Array.isArray(window.appData.courierRates) && window.appData.courierRates.length
                ? [...window.appData.courierRates]
                : Array.isArray(localSnapshot.courierRates)
                ? [...localSnapshot.courierRates]
                : [];

        // جلب أحدث نسخة من السيرفر قبل التعديل لتقليل احتمالية فقدان تعديلات أخرى
        try {
            const getRes = await fetch(ratesEndpoint, { cache: 'no-store' });
            if (getRes && getRes.ok) {
                const cloudData = await getRes.json().catch(() => ({}));
                const serverRates = Array.isArray(cloudData.rates)
                    ? cloudData.rates
                    : Array.isArray(cloudData.data?.rates)
                    ? cloudData.data.rates
                    : null;
                const serverCourierRates = Array.isArray(cloudData.courierRates)
                    ? cloudData.courierRates
                    : Array.isArray(cloudData.data?.courierRates)
                    ? cloudData.data.courierRates
                    : null;

                if (serverRates && serverRates.length > 0) rates = [...serverRates];
                if (serverCourierRates && serverCourierRates.length > 0) courierRates = [...serverCourierRates];
            }
        } catch (getErr) {
            console.warn("تعذر جلب الأسعار من السيرفر قبل الحفظ، سيتم الاعتماد على النسخة المحلية:", getErr);
        }

        const targetArray = window.currentPricingTarget === 'courier' ? courierRates : rates;

        const existingIndex = targetArray.findIndex(
            (r) =>
                r &&
                String(r.city || '').trim().toLowerCase() === cityVal.toLowerCase() &&
                String(r.region || '').trim().toLowerCase() === regionVal.toLowerCase() &&
                String(r.shippingType || '').trim().toLowerCase() === shippingTypeVal.toLowerCase()
        );

        const newItem = {
            ...(existingIndex >= 0 ? targetArray[existingIndex] : {}),
            city: cityVal,
            region: regionVal,
            shippingType: shippingTypeVal,
            price: priceNum,
            updatedAt: new Date().toISOString()
        };

        if (existingIndex >= 0) {
            targetArray[existingIndex] = newItem;
        } else {
            targetArray.push(newItem);
        }

        window.appData.rates = rates;
        window.appData.courierRates = courierRates;

        try {
            const mergedStorage = { ...localSnapshot, ...window.appData, rates, courierRates };
            localStorage.setItem('app_shipping_data', JSON.stringify(mergedStorage));
        } catch (lsErr) {
            console.warn("تعذر الحفظ في localStorage:", lsErr);
        }

        let syncedOk = false;
        try {
            const postRes = await fetch(ratesEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rates, courierRates })
            });
            syncedOk = Boolean(postRes && postRes.ok);
        } catch (postErr) {
            console.warn("تعذر الاتصال بالسيرفر أثناء إرسال الأسعار:", postErr);
        }

        // إغلاق المودال وتصفير النموذج
        if (typeof closeMerchantPricingModal === 'function') {
            closeMerchantPricingModal();
        }
        const modal = document.getElementById('addMerchantPricingModal');
        if (modal) modal.classList.add('hidden');
        const form = document.querySelector('#addMerchantPricingModal form, #pricingModal form, #rateModal form');
        if (form) form.reset();

        // تحديث الواجهة والجداول والطلبات النشطة إن لزم
        if (syncedOk && typeof loadRatesSmartly === 'function') {
            await loadRatesSmartly();
        } else if (typeof recalculateActiveShipmentsRates === 'function') {
            recalculateActiveShipmentsRates();
        }

        if (typeof renderMerchantPricingTable === 'function') await renderMerchantPricingTable();
        if (typeof renderCourierPricingTable === 'function') await renderCourierPricingTable();

        if (syncedOk) {
            if (typeof showNotification === 'function') {
                showNotification("تم حفظ وتحديث التسعير ومزامنته سحابياً بنجاح", "success");
            }
        } else if (typeof showNotification === 'function') {
            showNotification("تم الحفظ محلياً، يرجى مراجعة اتصال السيرفر", "warning");
        }
    } catch (err) {
        console.error("خطأ أثناء حفظ التسعير:", err);
        if (typeof showNotification === 'function') {
            showNotification("حدث خطأ أثناء حفظ التسعير", "error");
        }
    } finally {
        setTimeout(() => {
            isSavingPricingRate = false;
            if (typeof isCloudSyncInProgress !== 'undefined') isCloudSyncInProgress = false;
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.dataset.saving = '0';
            }
        }, 400);
    }
}

window.handleSavePricingRate = handleSavePricingRate;

// ==========================================
// 7. دوال الحذف السحابي المباشر
// ==========================================
function getRatesEndpointUrl() {
    const apiBase = typeof API_BASE_URL !== 'undefined' ? String(API_BASE_URL).replace(/\/+$/, '') : '/api';
    return apiBase.endsWith('/api') ? `${apiBase}/rates` : `${apiBase}/api/rates`;
}

async function deleteMerchantRate(index) {
    if (typeof hasPermission === 'function' && !hasPermission('edit_rates')) {
        if (typeof showNotification === 'function') showNotification('ليس لديك صلاحية تعديل الأسعار', 'error');
        return;
    }
    if (!confirm("هل أنت متأكد من حذف هذا السعر من السحابة؟")) return;
    try {
        const endpoint = getRatesEndpointUrl();
        const getRes = await fetch(endpoint, { cache: 'no-store' });
        const cloudData = getRes.ok ? await getRes.json().catch(() => ({})) : { rates: [], courierRates: [] };

        if (Array.isArray(cloudData.rates)) {
            cloudData.rates.splice(index, 1);
            await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rates: cloudData.rates, courierRates: cloudData.courierRates || [] })
            });
            if (typeof loadRatesSmartly === 'function') await loadRatesSmartly();
        }
    } catch (e) {
        console.error("خطأ في الحذف السحابي:", e);
    }
}
window.deleteMerchantRate = deleteMerchantRate;

async function deleteCourierRate(index) {
    if (typeof hasPermission === 'function' && !hasPermission('edit_rates')) {
        if (typeof showNotification === 'function') showNotification('ليس لديك صلاحية تعديل الأسعار', 'error');
        return;
    }
    if (!confirm("هل أنت متأكد من حذف هذه العمولة من السحابة؟")) return;
    try {
        const endpoint = getRatesEndpointUrl();
        const getRes = await fetch(endpoint, { cache: 'no-store' });
        const cloudData = getRes.ok ? await getRes.json().catch(() => ({})) : { rates: [], courierRates: [] };

        if (Array.isArray(cloudData.courierRates)) {
            cloudData.courierRates.splice(index, 1);
            await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rates: cloudData.rates || [], courierRates: cloudData.courierRates })
            });
            if (typeof loadRatesSmartly === 'function') await loadRatesSmartly();
        }
    } catch (e) {
        console.error("خطأ في الحذف السحابي:", e);
    }
}
window.deleteCourierRate = deleteCourierRate;

// ==========================================
// 8. التشغيل الفوري وربط زر "تحديث سحابي" وتجاوز التوقيت
// ==========================================
async function initAndBindRatesSync() {
    if (typeof loadRatesSmartly === 'function' && !(typeof isCloudSyncInProgress !== 'undefined' && isCloudSyncInProgress)) {
        await loadRatesSmartly();
    }

    const buttons = document.querySelectorAll('button');
    buttons.forEach(btn => {
        if (btn.innerText && btn.innerText.includes('تحديث سحابي') && !btn.dataset.ratesBound) {
            btn.dataset.ratesBound = 'true';
            btn.addEventListener('click', async () => {
                if (typeof loadRatesSmartly === 'function') {
                    await loadRatesSmartly();
                }
            });
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAndBindRatesSync);
} else {
    initAndBindRatesSync();
}

setTimeout(() => {
    if (typeof loadRatesSmartly === 'function' && !(typeof isCloudSyncInProgress !== 'undefined' && isCloudSyncInProgress)) {
        loadRatesSmartly();
    }
}, 2000);

// ==========================================
// نظام مرتجعات التاجر والخصم التلقائي (Return Logs & Wallet Deduction)
// ==========================================

let activeReturnMerchant = null;
let selectedReturnShipmentIds = new Set();

function normalizeReturnMerchantKey(val) {
    return String(val ?? '').trim().toLowerCase();
}

function getMerchantWarehouseReturns(store, merchantRef) {
    const shipments = Array.isArray(store?.shipments) ? store.shipments : [];
    const targetKey = normalizeReturnMerchantKey(merchantRef);
    const merchantObj = (typeof resolveMerchantObject === 'function')
        ? resolveMerchantObject(store, merchantRef)
        : null;

    const idSet = new Set(
        [merchantRef, merchantObj?.id, merchantObj?._id]
            .filter(Boolean)
            .map(normalizeReturnMerchantKey)
    );
    const nameSet = new Set(
        [merchantRef, merchantObj?.name, merchantObj?.storeName, merchantObj?.username]
            .filter(Boolean)
            .map(normalizeReturnMerchantKey)
    );

    return shipments.filter(s => {
        if (!s || s.isDeleted || s.assignedToMerchant) return false;

        const sId = normalizeReturnMerchantKey(
            s.merchantId || (typeof s.merchant === 'object' && s.merchant ? (s.merchant._id || s.merchant.id) : '')
        );
        const sName = normalizeReturnMerchantKey(
            typeof s.merchant === 'object' && s.merchant
                ? (s.merchant.name || s.merchant.username || s.merchant.storeName)
                : (s.merchant || s.merchantName || s.customMerchant || '')
        );

        const matchesMerchant =
            (sId && idSet.has(sId)) ||
            (sName && nameSet.has(sName)) ||
            (targetKey && sName === targetKey);

        if (!matchesMerchant) return false;

        const st = String(s.status || '').trim();
        const isReturnStatus = st === 'مرتجع' || st === 'رفض الاستلام' || st === 'ملغي';
        const isInWarehouse = Boolean(s.warehouseApproved) || st === 'في المخزن' || s.warehouseStatus === 'approved';
        return isReturnStatus && isInWarehouse;
    });
}

function _merchantTabEsc(v) {
    if (typeof escapeMerchantText === 'function') return escapeMerchantText(v);
    return String(v ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[m]));
}

function _resolveMerchantRefSets(store, merchantRef) {
    const norm = v => String(v ?? '').trim().toLowerCase();
    const merchantObj = (typeof resolveMerchantObject === 'function')
        ? resolveMerchantObject(store, merchantRef)
        : null;

    const idSet = new Set(
        [merchantRef, merchantObj?.id, merchantObj?._id]
            .filter(Boolean)
            .map(norm)
    );
    const nameSet = new Set(
        [merchantRef, merchantObj?.name, merchantObj?.storeName, merchantObj?.username]
            .filter(Boolean)
            .map(norm)
    );
    return { merchantObj, idSet, nameSet };
}

function calculateSingleMerchantAnalytics(store, merchantRef) {
    const shipments = Array.isArray(store?.shipments) ? store.shipments : [];
    const { merchantObj, idSet, nameSet } = _resolveMerchantRefSets(store, merchantRef);

    const merchantShipments = shipments.filter(s => {
        if (!s || s.isDeleted) return false;
        const sId = String(
            s.merchantId || (typeof s.merchant === 'object' && s.merchant ? (s.merchant._id || s.merchant.id) : '') || ''
        ).trim().toLowerCase();
        const sName = String(
            typeof s.merchant === 'object' && s.merchant
                ? (s.merchant.name || s.merchant.username || s.merchant.storeName)
                : (s.merchant || s.merchantName || s.customMerchant || '')
        ).trim().toLowerCase();
        return (sId && idSet.has(sId)) || (sName && nameSet.has(sName));
    });

    let total = 0;
    let returns = 0;
    let deliveredDues = 0;
    const regions = {};

    merchantShipments.forEach(s => {
        total++;
        const st = String(s.status || '').trim();
        const isReturn = st === 'مرتجع' || st === 'رفض الاستلام' || st === 'ملغي' || st.includes('مرتجع');
        if (isReturn) returns++;

        if (st === 'تم التسليم') {
            const amt = parseFloat(s.amount ?? s.cost ?? s.cod) || 0;
            const ship = parseFloat(s.mShip ?? s.merchantShipping ?? s.shippingFee) || 0;
            deliveredDues += (amt - ship);
        }

        const region = String(s.city || s.governorate || 'غير محدد').trim() || 'غير محدد';
        if (!regions[region]) regions[region] = { total: 0, returns: 0 };
        regions[region].total++;
        if (isReturn) regions[region].returns++;
    });

    const returnRate = total > 0 ? ((returns / total) * 100).toFixed(1) : '0.0';
    const regionsReport = Object.keys(regions).map(name => ({
        name,
        total: regions[name].total,
        returns: regions[name].returns,
        returnRate: regions[name].total > 0 ? ((regions[name].returns / regions[name].total) * 100).toFixed(1) : '0.0'
    }));

    const logs = Array.isArray(store?.returnLogs) ? store.returnLogs : [];
    const merchantLogs = logs.filter(l => {
        if (!l) return false;
        const ref = String(l.merchantId || l.merchant || '').trim().toLowerCase();
        return Boolean(ref && (idSet.has(ref) || nameSet.has(ref)));
    });
    const totalDeductedFromLogs = merchantLogs.reduce((sum, l) => sum + (parseFloat(l.totalDeducted) || 0), 0);
    const wallet = parseFloat(merchantObj?.wallet) || 0;

    return {
        merchantObj,
        total,
        returns,
        returnRate,
        deliveredDues,
        totalDeductedFromLogs,
        wallet,
        regionsReport
    };
}
window.calculateSingleMerchantAnalytics = calculateSingleMerchantAnalytics;

function renderMerchantFinanceTab() {
    const panel = document.getElementById('merchantTabFinancePanel');
    if (!panel) return;

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const merchantRef = window.currentSelectedMerchantId || activeReturnMerchant;
    if (!merchantRef) return;

    const stats = calculateSingleMerchantAnalytics(store, merchantRef);
    const rateNum = Number(stats.returnRate);
    const rateBadgeClass = rateNum > 20 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700';

    panel.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="bg-slate-50 border rounded-2xl p-3">
                <div class="text-[11px] text-slate-500">رصيد المحفظة الحالي</div>
                <div class="text-base font-black text-slate-800 mt-1">${_merchantTabEsc(stats.wallet.toLocaleString())} ج.م</div>
            </div>
            <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3">
                <div class="text-[11px] text-emerald-700">مستحقات التسليمات</div>
                <div class="text-base font-black text-emerald-800 mt-1">${_merchantTabEsc(stats.deliveredDues.toLocaleString())} ج.م</div>
            </div>
            <div class="bg-rose-50 border border-rose-200 rounded-2xl p-3">
                <div class="text-[11px] text-rose-700">إجمالي خصومات المرتجعات</div>
                <div class="text-base font-black text-rose-800 mt-1">${_merchantTabEsc(stats.totalDeductedFromLogs.toLocaleString())} ج.م</div>
            </div>
            <div class="bg-white border rounded-2xl p-3 flex items-center justify-between">
                <div>
                    <div class="text-[11px] text-slate-500">نسبة مرتجع التاجر</div>
                    <div class="text-[11px] text-slate-400 mt-0.5">${_merchantTabEsc(stats.returns)} من ${_merchantTabEsc(stats.total)}</div>
                </div>
                <span class="px-2.5 py-1 rounded-xl text-xs font-black ${rateBadgeClass}">${_merchantTabEsc(stats.returnRate)}%</span>
            </div>
        </div>

        <div class="bg-white border rounded-2xl p-4 space-y-2">
            <div class="font-bold text-slate-800 text-xs">نسب المرتجعات حسب المحافظة / المنطقة</div>
            ${stats.regionsReport.length ? `
                <div class="divide-y max-h-56 overflow-y-auto">
                    ${stats.regionsReport.map(r => `
                        <div class="py-2 flex items-center justify-between text-xs">
                            <div>
                                <span class="font-bold text-slate-800">${_merchantTabEsc(r.name)}</span>
                                <span class="text-[10px] text-slate-400 mr-2">(${_merchantTabEsc(r.returns)} / ${_merchantTabEsc(r.total)})</span>
                            </div>
                            <span class="px-2 py-0.5 rounded-lg font-bold ${Number(r.returnRate) > 20 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">
                                ${_merchantTabEsc(r.returnRate)}%
                            </span>
                        </div>
                    `).join('')}
                </div>
            ` : `<div class="text-slate-400 text-center py-4 text-xs">لا توجد بيانات مناطق كافية لهذا التاجر.</div>`}
        </div>
    `;
}
window.renderMerchantFinanceTab = renderMerchantFinanceTab;

function ensureMerchantProfileTabs() {
    const modal = document.getElementById('merchantProfileModal');
    if (!modal) return;

    ensureMerchantProfileReturnsTab();

    const returnsPanel = document.getElementById('merchantTabReturnsPanel');
    const tabsBar = document.getElementById('merchantTabOrdersBtn')?.parentElement;
    if (!returnsPanel || !tabsBar) return;

    if (!document.getElementById('merchantTabFinanceBtn')) {
        const financeBtn = document.createElement('button');
        financeBtn.type = 'button';
        financeBtn.id = 'merchantTabFinanceBtn';
        financeBtn.className = 'px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
        financeBtn.textContent = 'الحسابات والتقارير';
        financeBtn.onclick = () => switchMerchantProfileTab('finance');
        tabsBar.appendChild(financeBtn);
    }

    if (!document.getElementById('merchantTabFinancePanel')) {
        const financePanel = document.createElement('div');
        financePanel.id = 'merchantTabFinancePanel';
        financePanel.className = 'hidden space-y-3 text-xs';
        returnsPanel.parentElement.appendChild(financePanel);
    }
}
window.ensureMerchantProfileTabs = ensureMerchantProfileTabs;

function switchMerchantProfileTab(tabName = 'orders') {
    ensureMerchantProfileTabs();

    const ordersPanel = document.getElementById('merchantTabOrdersPanel');
    const returnsPanel = document.getElementById('merchantTabReturnsPanel');
    const financePanel = document.getElementById('merchantTabFinancePanel');

    const ordersBtn = document.getElementById('merchantTabOrdersBtn');
    const returnsBtn = document.getElementById('merchantTabReturnsBtn');
    const financeBtn = document.getElementById('merchantTabFinanceBtn');

    if (ordersPanel) ordersPanel.classList.toggle('hidden', tabName !== 'orders');
    if (returnsPanel) returnsPanel.classList.toggle('hidden', tabName !== 'returns');
    if (financePanel) financePanel.classList.toggle('hidden', tabName !== 'finance');

    const setBtnStyle = (btn, active, activeClass) => {
        if (!btn) return;
        btn.className = active
            ? `px-4 py-2 rounded-xl text-xs font-bold ${activeClass} text-white`
            : 'px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
    };

    setBtnStyle(ordersBtn, tabName === 'orders', 'bg-safira-600');
    setBtnStyle(returnsBtn, tabName === 'returns', 'bg-rose-600');
    setBtnStyle(financeBtn, tabName === 'finance', 'bg-slate-800');

    if (tabName === 'returns') {
        renderMerchantReturnsTab();
    } else if (tabName === 'finance') {
        renderMerchantFinanceTab();
    } else if (tabName === 'orders' && typeof filterSelectedMerchantData === 'function') {
        filterSelectedMerchantData();
    }
}
window.switchMerchantProfileTab = switchMerchantProfileTab;

function ensureMerchantProfileReturnsTab() {
    const modal = document.getElementById('merchantProfileModal');
    if (!modal || document.getElementById('merchantTabReturnsPanel')) return;

    const ordersBody = document.getElementById('merchantProfileOrdersTbody');
    const ordersContainer = ordersBody
        ? (ordersBody.closest('.space-y-4, .overflow-x-auto, .border')?.parentElement || ordersBody.parentElement)
        : null;
    if (!ordersContainer) return;

    const tabsBar = document.createElement('div');
    tabsBar.className = 'flex flex-wrap items-center gap-2 mb-3';
    tabsBar.innerHTML = `
        <button type="button" id="merchantTabOrdersBtn" onclick="switchMerchantProfileTab('orders')" class="px-4 py-2 rounded-xl text-xs font-bold bg-safira-600 text-white">
            الشحنات والمستحقات
        </button>
        <button type="button" id="merchantTabReturnsBtn" onclick="switchMerchantProfileTab('returns')" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700">
            المرتجعات والإسناد
        </button>
    `;

    const ordersWrapper = document.createElement('div');
    ordersWrapper.id = 'merchantTabOrdersPanel';
    while (ordersContainer.firstChild) {
        ordersWrapper.appendChild(ordersContainer.firstChild);
    }

    const returnsWrapper = document.createElement('div');
    returnsWrapper.id = 'merchantTabReturnsPanel';
    returnsWrapper.className = 'hidden space-y-3 text-xs';
    returnsWrapper.innerHTML = `
        <div class="bg-slate-50 p-3 rounded-xl border flex flex-wrap justify-between items-center gap-2">
            <div>
                <span class="text-slate-500 block">مرتجعات جاهزة للإسناد في المخزن</span>
                <span id="merchantReturnsCountBadge" class="font-bold text-slate-800 text-sm">0 شحنة</span>
            </div>
            <div class="flex gap-2">
                <button type="button" onclick="toggleAllReturnCheckboxes(true)" class="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-1.5 rounded-xl font-bold">تحديد الكل</button>
                <button type="button" onclick="toggleAllReturnCheckboxes(false)" class="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-1.5 rounded-xl font-bold">إلغاء التحديد</button>
            </div>
        </div>
        <div class="border rounded-2xl overflow-hidden">
            <table class="w-full text-right">
                <thead class="bg-slate-100 text-slate-600">
                    <tr>
                        <th class="p-2 text-center">اختيار</th>
                        <th class="p-2">البوليصة</th>
                        <th class="p-2">العميل</th>
                        <th class="p-2">السبب</th>
                        <th class="p-2">COD</th>
                        <th class="p-2">شحن</th>
                    </tr>
                </thead>
                <tbody id="merchantReturnsTableBody" class="divide-y"></tbody>
            </table>
        </div>
        <div class="bg-rose-50/70 p-3 rounded-2xl border border-rose-200 flex flex-col sm:flex-row justify-between items-center gap-3">
            <div id="returnFinancialSummary" class="text-rose-900 font-bold">لم يتم تحديد أي شحنات بعد.</div>
            <button type="button" onclick="if(typeof processMerchantReturnsHandover==='function')processMerchantReturnsHandover()" class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-4 py-2 rounded-xl flex items-center gap-2">
                <i class="fa-solid fa-wallet"></i> تسليم للتاجر وخصم COD + شحن تلقائياً
            </button>
        </div>
        <div id="merchantReturnLogsBox" class="bg-slate-50 p-3 rounded-xl border text-[11px] text-slate-600 max-h-32 overflow-y-auto space-y-1"></div>
    `;

    ordersContainer.appendChild(tabsBar);
    ordersContainer.appendChild(ordersWrapper);
    ordersContainer.appendChild(returnsWrapper);
}

function updateReturnFinancialSummary() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const merchantRef = activeReturnMerchant || window.currentSelectedMerchantId;
    const returnsList = (typeof getMerchantWarehouseReturns === 'function')
        ? getMerchantWarehouseReturns(store, merchantRef)
        : [];
    const selected = returnsList.filter(s => selectedReturnShipmentIds.has(String(s.id ?? s._id ?? s.waybill ?? '')));

    const totalCod = selected.reduce((sum, s) => sum + (parseFloat(s.amount ?? s.cod ?? s.cost) || 0), 0);
    const totalShip = selected.reduce((sum, s) => sum + (parseFloat(s.mShip ?? s.shippingFee) || 50), 0);

    const summaryEl = document.getElementById('returnFinancialSummary');
    if (summaryEl) {
        summaryEl.innerText = `أنت حددت ${selected.length} شحنات - هيتخصم ${totalCod} COD + ${totalShip} شحن = ${totalCod + totalShip} من محفظة التاجر`;
    }
}
window.updateReturnFinancialSummary = updateReturnFinancialSummary;

function handleReturnCheckboxChange(checkboxEl, sid) {
    const key = String(sid || '');
    if (!key) return;
    if (checkboxEl?.checked) selectedReturnShipmentIds.add(key);
    else selectedReturnShipmentIds.delete(key);
    updateReturnFinancialSummary();
}
window.handleReturnCheckboxChange = handleReturnCheckboxChange;

function toggleAllReturnCheckboxes(checked) {
    selectedReturnShipmentIds.clear();
    const tbody = document.getElementById('merchantReturnsTableBody');
    if (!tbody) return;
    tbody.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.checked = Boolean(checked);
        if (checked && cb.value) selectedReturnShipmentIds.add(String(cb.value));
    });
    updateReturnFinancialSummary();
}
window.toggleAllReturnCheckboxes = toggleAllReturnCheckboxes;

function renderMerchantReturnsTab() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const merchantRef = activeReturnMerchant || window.currentSelectedMerchantId;
    if (!merchantRef) return;

    const merchantReturns = (typeof getMerchantWarehouseReturns === 'function')
        ? getMerchantWarehouseReturns(store, merchantRef)
        : [];
    const countBadge = document.getElementById('merchantReturnsCountBadge');
    if (countBadge) countBadge.innerText = `${merchantReturns.length} شحنة`;

    const tbody = document.getElementById('merchantReturnsTableBody');
    if (tbody) {
        if (!merchantReturns.length) {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center py-5 text-slate-400">لا توجد مرتجعات جاهزة في المخزن لهذا التاجر</td></tr>`;
        } else {
            tbody.innerHTML = merchantReturns.map(s => {
                const sid = String(s.id ?? s._id ?? s.waybill ?? '');
                const cod = parseFloat(s.amount ?? s.cod ?? s.cost) || 0;
                const ship = parseFloat(s.mShip ?? s.shippingFee) || 50;
                const checked = selectedReturnShipmentIds.has(sid) ? 'checked' : '';
                return `
                    <tr class="hover:bg-slate-50">
                        <td class="p-2 text-center"><input type="checkbox" value="${_merchantTabEsc(sid)}" ${checked} onchange="handleReturnCheckboxChange(this, '${_merchantTabEsc(sid)}')" class="w-4 h-4 accent-rose-600 cursor-pointer"></td>
                        <td class="p-2 font-bold">${_merchantTabEsc(s.waybill || s.trackingNumber || s.id || '-')}</td>
                        <td class="p-2">${_merchantTabEsc(s.customer || s.recipientName || '-')}</td>
                        <td class="p-2 text-rose-600 font-bold">${_merchantTabEsc(s.statusReason || s.status || 'مرتجع')}</td>
                        <td class="p-2 font-bold">${_merchantTabEsc(cod)} ج.م</td>
                        <td class="p-2 font-bold text-blue-600">${_merchantTabEsc(ship)} ج.م</td>
                    </tr>
                `;
            }).join('');
        }
    }

    const logsBox = document.getElementById('merchantReturnLogsBox');
    if (logsBox) {
        logsBox.innerHTML = (typeof renderReturnLogsList === 'function')
            ? renderReturnLogsList(merchantRef)
            : 'لا توجد سجلات إسناد سابقة';
    }
    updateReturnFinancialSummary();
}
window.renderMerchantReturnsTab = renderMerchantReturnsTab;

function openMerchantReturnsHubCard(merchantName) {
    activeReturnMerchant = merchantName;
    selectedReturnShipmentIds.clear();

    if (typeof openMerchantProfile === 'function' && document.getElementById('merchantProfileModal')) {
        openMerchantProfile(merchantName);
        ensureMerchantProfileTabs();
        switchMerchantProfileTab('returns');
        return;
    }

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const merchantReturns = (typeof getMerchantWarehouseReturns === 'function')
        ? getMerchantWarehouseReturns(store, merchantName)
        : [];
    const modalId = 'merchantReturnsHubModal';
    document.getElementById(modalId)?.remove();

    const logsHtml = (typeof renderReturnLogsList === 'function')
        ? renderReturnLogsList(merchantName)
        : '<div class="text-slate-400 text-center py-2">لا توجد سجلات سابقة</div>';

    const modalHTML = `
        <div id="${modalId}" class="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div class="bg-white rounded-3xl shadow-2xl max-w-4xl w-full p-6 space-y-4 border max-h-[90vh] overflow-y-auto text-xs">
                <div class="flex justify-between items-center border-b pb-3">
                    <div class="font-bold text-slate-800 text-sm flex items-center gap-2">
                        <i class="fa-solid fa-boxes-packing text-rose-600"></i> كارت مرتجعات التاجر: <span class="text-safira-600">${_merchantTabEsc(merchantName)}</span>
                    </div>
                    <button type="button" onclick="document.getElementById('${modalId}').remove()" class="text-slate-400 hover:text-slate-600 text-lg"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div class="bg-slate-50 p-3 rounded-xl border flex justify-between items-center">
                    <div>
                        <span class="text-slate-500 block">إجمالي المرتجعات بالمخزن للتاجر</span>
                        <span class="font-bold text-slate-800 text-sm">${merchantReturns.length} شحنة</span>
                    </div>
                    <div class="space-x-2 space-x-reverse">
                        <button type="button" onclick="toggleAllReturnCheckboxes(true)" class="bg-slate-200 px-3 py-1.5 rounded-xl font-bold">تحديد الكل</button>
                        <button type="button" onclick="toggleAllReturnCheckboxes(false)" class="bg-slate-200 px-3 py-1.5 rounded-xl font-bold">إلغاء التحديد</button>
                    </div>
                </div>
                <div class="border rounded-2xl overflow-hidden">
                    <table class="w-full text-right">
                        <thead class="bg-slate-100 text-slate-600">
                            <tr><th class="p-2.5 text-center">اختيار</th><th class="p-2.5">رقم البوليصة</th><th class="p-2.5">العميل والمنطقة</th><th class="p-2.5">سبب المرتجع</th><th class="p-2.5">مبلغ الـ COD</th><th class="p-2.5">مصاريف الشحن</th></tr>
                        </thead>
                        <tbody id="merchantReturnsTableBody" class="divide-y"></tbody>
                    </table>
                </div>
                <div class="bg-rose-50/60 p-4 rounded-2xl border border-rose-200 flex flex-col md:flex-row justify-between items-center gap-4">
                    <div id="returnFinancialSummary" class="text-xs text-rose-900 font-bold">لم يتم تحديد أي شحنات بعد.</div>
                    <button type="button" onclick="if(typeof processMerchantReturnsHandover==='function')processMerchantReturnsHandover()" class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-5 py-2.5 rounded-xl transition shadow-md flex items-center gap-2">
                        <i class="fa-solid fa-wallet"></i> تسليم للتاجر وخصم COD + شحن تلقائياً
                    </button>
                </div>
                <div class="space-y-2 pt-2 border-t">
                    <h4 class="font-bold text-slate-700 text-xs">سجل عمليات تسليم المرتجعات السابقة (returnLogs):</h4>
                    <div id="merchantReturnLogsBox" class="bg-slate-50 p-3 rounded-xl border text-[11px] text-slate-600 max-h-32 overflow-y-auto space-y-1">
                        ${logsHtml}
                    </div>
                </div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    renderMerchantReturnsTab();
}
window.openMerchantReturnsHubCard = openMerchantReturnsHubCard;
// منع إعادة تحميل الصفحة وتوجيه نماذج الخزينة والإيرادات والمصروفات إلى /api/finance عبر حارس آمن موحد
document.addEventListener('submit', function (e) {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;

    const formId = (form.id || '').toLowerCase();
    const formAction = (form.action || '').toLowerCase();

    const isTreasuryForm =
        formId.includes('revenue') ||
        formId.includes('expense') ||
        formId.includes('treasury') ||
        formAction.includes('revenue') ||
        formAction.includes('expense') ||
        Boolean(form.closest('#treasury') || form.closest('.treasury-section'));

    if (!isTreasuryForm) return;

    e.preventDefault();

    if (typeof hasPermission === 'function' && !hasPermission('settle')) {
        const msg = 'ليس لديك صلاحية تنفيذ العمليات المالية في الخزينة';
        if (typeof showNotification === 'function') showNotification(msg, 'error');
        else alert(msg);
        return;
    }

    const submitHandler = async (currentForm) => {
        if (currentForm.dataset.treasurySubmitting === '1') return;
        currentForm.dataset.treasurySubmitting = '1';

        try {
            const formData = new FormData(currentForm);
            const data = Object.fromEntries(formData.entries());

            const isExpense = Boolean(
                currentForm.closest('#addExpenseModal') ||
                /expense/i.test(currentForm.id || '') ||
                data.type === 'expenses' ||
                data.type === 'expense'
            );

            const amount = parseFloat(data.amount ?? data.value ?? data.price ?? 0);
            const title = String(data.title || data.name || data.desc || data.description || '').trim();

            if (!title || Number.isNaN(amount) || amount <= 0) {
                const msg = 'من فضلك أدخل البيان والمبلغ بشكل صحيح';
                if (typeof showNotification === 'function') showNotification(msg, 'error');
                else alert(msg);
                return;
            }

            const payload = {
                ...data,
                type: isExpense ? 'expenses' : 'revenues',
                title,
                amount,
                category: data.category || data.type || (isExpense ? 'تشغيلي' : 'ارباح'),
                date: data.date || new Date().toISOString().slice(0, 10),
                createdAt: data.createdAt || new Date().toISOString()
            };

            const apiBase = typeof getBlockApiBase === 'function'
                ? getBlockApiBase()
                : (typeof resolveCourierFinanceApiBase === 'function'
                    ? resolveCourierFinanceApiBase()
                    : String(window.API_BASE_URL || window.API_URL || 'https://safira-logistic.vercel.app/api').replace(/\/+$/, ''));
            const endpoint = apiBase.endsWith('/api') ? `${apiBase}/finance` : `${apiBase}/api/finance`;

            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errText = await response.text().catch(() => '');
                console.error('Finance POST failed:', response.status, errText);
                alert('فشل حفظ البيانات في السحابة');
                return;
            }

            const savedRecord = await response.json().catch(() => payload);
            const store = window.appData || (typeof appData !== 'undefined' ? appData : null);
            if (store) {
                const record = savedRecord && typeof savedRecord === 'object' ? (savedRecord.data || savedRecord) : payload;
                const listKey = isExpense ? 'expenses' : 'incomes';
                store[listKey] = Array.isArray(store[listKey]) ? store[listKey] : [];
                store[listKey].unshift(record);
                try {
                    const cached = JSON.parse(localStorage.getItem('app_shipping_data') || '{}') || {};
                    localStorage.setItem('app_shipping_data', JSON.stringify({ ...cached, ...store }));
                } catch (lsErr) {}
                if (typeof saveData === 'function') {
                    try { saveData(store); } catch (sdErr) {}
                }
            }

            currentForm.reset();

            const modal = currentForm.closest('#addIncomeModal, #addExpenseModal, #treasuryModal, .modal, [id*="Modal"]');
            if (modal) {
                modal.classList.add('hidden');
                modal.style.display = 'none';
            }

            if (typeof showNotification === 'function') {
                showNotification(isExpense ? 'تم حفظ المصروف بنجاح' : 'تم حفظ الإيراد بنجاح', 'success');
            }

            if (typeof loadFinanceData === 'function') {
                await loadFinanceData();
            } else if (typeof renderFinancePage === 'function') {
                await renderFinancePage();
            }
        } catch (error) {
            console.error('Treasury form submit error:', error);
            alert('تعذر الاتصال بالخادم، تحقق من الشبكة أو إعدادات CORS');
        } finally {
            delete currentForm.dataset.treasurySubmitting;
        }
    };

    if (typeof bindSafeTreasurySubmit === 'function') {
        const alreadyBound = form.dataset.safeBound === '1';
        bindSafeTreasurySubmit(form, submitHandler);
        if (!alreadyBound) {
            form.dispatchEvent(new Event('submit', { cancelable: true }));
        }
    } else {
        submitHandler(form);
    }
}, true);
// ==========================================
// استيراد الإكسيل بقراءة دقيقة للمنطقة والأسعار
// ==========================================
function handleExcelUpload(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;

    if (typeof XLSX === 'undefined') {
        if (typeof showNotification === 'function') {
            showNotification("مكتبة قراءة ملفات الإكسيل غير محملة", "error");
        }
        return;
    }

    const reader = new FileReader();
    reader.onload = async function (e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const worksheet = workbook.Sheets[workbook.SheetNames[0]];
            const jsonData = XLSX.utils.sheet_to_json(worksheet);

            if (!Array.isArray(jsonData) || jsonData.length === 0) {
                if (typeof showNotification === 'function') showNotification("ملف الإكسيل فارغ", "error");
                return;
            }

            const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
            if (!Array.isArray(store.shipments)) store.shipments = [];
            window.appData = store;

            const activeUser = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null;
            const importedShipments = [];

            for (const row of jsonData) {
                if (!row || typeof row !== 'object') continue;

                let merchantVal = '';
                let nameVal = '';
                let phoneVal = '';
                let cityVal = '';
                let regionVal = '';
                let addressVal = '';
                let costVal = 0;
                let statusVal = 'جديدة';
                let dateVal = new Date().toISOString().split('T')[0];

                for (const rawKey of Object.keys(row)) {
                    const key = String(rawKey || '').trim().toLowerCase();
                    const val = row[rawKey];
                    if (val === undefined || val === null) continue;

                    const strVal = String(val).trim();

                    if (key.includes('تاجر') || key.includes('التاجر')) {
                        merchantVal = strVal;
                    } else if (key.includes('اسم العميل') || key.includes('الاسم') || key.includes('عميل')) {
                        nameVal = strVal;
                    } else if (key.includes('هاتف') || key.includes('موبايل') || key.includes('رقم')) {
                        phoneVal = strVal;
                    } else if (key.includes('محافظة') || key.includes('مدينة')) {
                        cityVal = strVal;
                    } else if (key.includes('منطقة') || key.includes('الحي') || key.includes('المنطقة')) {
                        regionVal = strVal;
                    } else if (key.includes('عنوان') || key.includes('التفصيلي')) {
                        addressVal = strVal;
                    } else if (key.includes('مبلغ') || key.includes('إجمالي') || key.includes('سعر مطلوب')) {
                        const numVal = typeof parseNumericAmount === 'function' ? parseNumericAmount(val, 0) : (parseFloat(val) || 0);
                        costVal = numVal;
                    } else if (key.includes('حالة')) {
                        statusVal = strVal || 'جديدة';
                    } else if (key.includes('تاريخ')) {
                        dateVal = strVal || dateVal;
                    }
                }

                const resolvedMerchant = merchantVal || (activeUser ? activeUser.name : 'تاجر عام');
                const resolvedRegion = regionVal || 'عام للمحافظة';

                const computedRates = (typeof getRatesForLocation === 'function')
                    ? getRatesForLocation(cityVal, resolvedRegion)
                    : { merchantPrice: 100, courierPrice: 35 };

                const mShipVal = Number(computedRates.merchantPrice) || 100;
                const courierFeeVal = Number(computedRates.courierPrice) || 35;

                const finalAmount = (typeof calculateFinalShipmentAmount === 'function')
                    ? calculateFinalShipmentAmount({
                        amount: costVal,
                        cost: costVal,
                        merchant: resolvedMerchant,
                        city: cityVal,
                        region: resolvedRegion,
                        address: addressVal,
                        mShip: mShipVal,
                        cShip: courierFeeVal
                    })
                    : costVal;

                const generatedId = `SAF-${Math.floor(100000 + Math.random() * 900000)}`;

                const newShipment = {
                    id: generatedId,
                    code: generatedId,
                    merchant: resolvedMerchant,
                    recipientName: nameVal || 'عميل بدون اسم',
                    customer: nameVal || 'عميل بدون اسم',
                    phone: phoneVal,
                    city: cityVal,
                    region: resolvedRegion,
                    address: addressVal,
                    amount: finalAmount,
                    mShip: mShipVal,
                    shippingFee: mShipVal,
                    cShip: courierFeeVal,
                    status: statusVal,
                    date: dateVal
                };

                if (typeof attachAuditMetadata === 'function') attachAuditMetadata(newShipment);
                if (typeof appendShipmentLifecycleEvent === 'function') {
                    appendShipmentLifecycleEvent(newShipment, 'excel_import', activeUser?.name || activeUser?.username || 'الإدارة');
                }

                store.shipments.unshift(newShipment);
                importedShipments.push(newShipment);
            }

            if (typeof renderOverviewStats === 'function') renderOverviewStats();
            if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
            if (typeof renderWarehouseTables === 'function') renderWarehouseTables();

            // حفظ في قاعدة البيانات سحابياً وتحديث الجدول فوراً
            try {
                const apiBase = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
                    ? String(API_BASE_URL).replace(/\/+$/, '')
                    : '/api';
                const endpoint = apiBase.endsWith('/api') ? `${apiBase}/shipments` : `${apiBase}/api/shipments`;

                await fetch(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ shipments: importedShipments })
                });
            } catch (apiErr) {
                console.error("Sync API Error:", apiErr);
            }

            try {
                if (typeof saveData === 'function') {
                    await saveData(store);
                }
                if (typeof renderShipmentsTable === 'function') {
                    await renderShipmentsTable();
                }

                if (typeof showNotification === 'function') {
                    showNotification(`تم استيراد ${importedShipments.length} شحنة بنجاح وربط الأسعار والمناديب 🚀`, "success");
                }
                if (event.target) event.target.value = '';
            } catch (err) {
                console.error("Save Data Error:", err);
                if (typeof showNotification === 'function') showNotification("حدث خطأ أثناء حفظ البيانات", "error");
            }
        } catch (err) {
            console.error("Excel Parse Error:", err);
            if (typeof showNotification === 'function') showNotification("حدث خطأ أثناء قراءة ملف الإكسيل", "error");
        }
    };
    reader.readAsArrayBuffer(file);
}
window.handleExcelUpload = handleExcelUpload;

function openExcelModal() {
    const modal = document.getElementById('excelModal');
    if (modal) {
        modal.classList.remove('hidden');
    } else {
        downloadExcelFile();
    }
}
window.openExcelModal = openExcelModal;

function closeExcelModal() {
    const modal = document.getElementById('excelModal');
    if (modal) modal.classList.add('hidden');
}
window.closeExcelModal = closeExcelModal;

function downloadExcelFile() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    if (!Array.isArray(store.shipments) || store.shipments.length === 0) {
        if (typeof showNotification === 'function') showNotification("لا توجد شحنات في السيستم لتصديرها", "error");
        return;
    }
    if (typeof XLSX === 'undefined') {
        if (typeof showNotification === 'function') showNotification("مكتبة تصدير الإكسيل غير محملة", "error");
        return;
    }

    const exportData = store.shipments.map(s => {
        const computed = (typeof getRatesForLocation === 'function')
            ? getRatesForLocation(s.city, s.region || s.address)
            : { merchantPrice: 100 };
        const mShip = s.mShip ?? computed.merchantPrice;
        const amount = s.amount ?? s.cost ?? 0;

        return {
            'رقم الشحنة': s.id || s.code || '',
            'التاجر': s.merchant?.name || s.merchant || '',
            'اسم العميل': s.recipientName || s.customer || '',
            'رقم الهاتف': s.phone || '',
            'المحافظة': s.city || '',
            'المنطقة': s.region || '',
            'العنوان التفصيلي': s.address || '',
            'المبلغ': amount,
            'سعر الشحن': mShip,
            'الحالة': s.status || '',
            'التاريخ': s.date || ''
        };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "الشحنات");
    XLSX.writeFile(workbook, "Safira_Shipments.xlsx");

    if (typeof showNotification === 'function') showNotification("تم تصدير وتحميل ملف الشحنات بنجاح 📊", "success");
    closeExcelModal();
}
window.downloadExcelFile = downloadExcelFile;

// ==========================================
// لوحة التوزيع اللوجستي وشحن المناديب (مظبوط)
// ==========================================
function renderLogisticDistributionTable() {
    const tableBody = document.getElementById('logistic-distribution-table-body')
        || document.getElementById('logisticDistributionTableBody');
    if (!tableBody) return;

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const allShipments = Array.isArray(store.shipments) ? store.shipments : [];

    // 1. التوزيع = بس الشحنات اللي لسه متوزعتش، مش المرتجع ولا الملغي ولا اللي مع المندوب
    const activeShipments = allShipments.filter(s => {
        if (!s || s.isDeleted) return false;
        const st = String(s.status || '').trim();
        if (st === 'مرتجع' || st === 'رفض الاستلام' || st === 'ملغي' || st === 'تم التسليم' || st === 'تم الاعتماد') return false;
        if (st === 'مع المندوب' || st === 'with-courier' || st === 'جاري التوصيل') return false;
        if (s.courierAssigned || s.courier || s.deliveryAgent) return false;
        return true;
    });

    if (activeShipments.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="9" class="text-center py-8">لا توجد شحنات متاحة في المخزون للتوزيع اللوجستي حالياً</td></tr>';
        const c = document.getElementById('statTotalCount');
        const a = document.getElementById('statTotalAmount');
        if (c) c.innerText = '0';
        if (a) a.innerText = '0 ج.م';
        if (typeof updateSelectionStats === 'function') updateSelectionStats();
        return;
    }

    const totalAmt = activeShipments.reduce((sum, s) => sum + (parseFloat(s.amount || s.cod || s.cost || s.total) || 0), 0);
    const c2 = document.getElementById('statTotalCount');
    const a2 = document.getElementById('statTotalAmount');
    if (c2) c2.innerText = activeShipments.length;
    if (a2) a2.innerText = totalAmt.toLocaleString() + ' ج.م';

    const couriersList = Array.isArray(store.couriers) ? store.couriers : [];
    const courierSelect = document.getElementById('bulkCourierSelect');
    if (courierSelect) {
        courierSelect.innerHTML = `<option value="">اختر المندوب للتحويل الجماعي...</option>` +
            couriersList.map(c => `<option value="${c.name}">${c.name} (${c.phone || ''})</option>`).join('');
    }

    tableBody.innerHTML = activeShipments.map(s => {
        const sid = s.id || s._id || s.waybill;
        const waybill = s.waybill || s.code || s.id || s._id || '-';
        const addedTime = s.addedAt ? new Date(s.addedAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' }) : (s.date || 'اليوم');
        const addedByWho = s.addedBy || 'التاجر / الإدارة';
        const detailedAddr = s.address || s.detailedAddress || s.newDetailedAddress || '-';
        const notesVal = s.notes || s.note || s.remarks || '-';
        const mShipVal = s.mShip ?? s.shippingFee ?? s.shippingCost ?? s.merchantShipping ?? s.shipCost ?? 50;
        const amountVal = s.amount || s.cod || s.cost || s.total || 0;
        return `
      <tr class="border-b border-slate-100 hover:bg-slate-50 transition text-xs">
        <td class="p-3 text-center"><input type="checkbox" class="shipment-row-checkbox" value="${sid}" onclick="if(typeof updateSelectionStats==='function')updateSelectionStats()"></td>
        <td class="p-3 font-mono font-bold text-slate-800">
          ${waybill}
          <br><span class="text-[10px] text-slate-400">إضافة: ${addedTime}</span>
          <br><span class="text-[10px] text-indigo-600 font-semibold">بواسطة: ${addedByWho}</span>
        </td>
        <td class="p-3 font-bold text-slate-700">${s.merchant?.name || s.merchant || s.store || '-'}</td>
        <td class="p-3">
          <div class="font-bold text-slate-900">${s.customer || s.customerName || s.recipientName || '-'} (${s.phone || '-'})</div>
          <div class="text-[11px] text-slate-500">${s.city || s.governorate || '-'} - ${s.region || '-'}</div>
          <div class="text-[11px] text-slate-700 font-semibold">${detailedAddr}</div>
        </td>
        <td class="p-3 font-black text-emerald-600">${amountVal} ج.م</td>
        <td class="p-3 font-bold text-slate-700">${mShipVal} ج.م</td>
        <td class="p-3 max-w-[160px]"><div class="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1">${notesVal}</div></td>
        <td class="p-3">
          <select id="courier-assign-${sid}" class="bg-slate-50 border border-slate-300 rounded-lg text-xs p-1.5 font-bold text-slate-700 w-full">
            <option value="">اختر مندوب...</option>
            ${couriersList.map(c => `<option value="${c.name}">${c.name}</option>`).join('')}
          </select>
        </td>
        <td class="p-3 text-center">
          <button type="button" onclick="if(typeof transferSingleShipment==='function')transferSingleShipment('${sid}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg font-bold text-[11px] transition">
            إسناد
          </button>
        </td>
      </tr>
    `;
    }).join('');

    if (typeof updateSelectionStats === 'function') updateSelectionStats();
}
window.renderLogisticDistributionTable = renderLogisticDistributionTable;

window.toggleSelectAllShipments = function (masterCheckbox) {
    const checkboxes = document.querySelectorAll('#logisticDistributionTableBody input[type="checkbox"], #logistic-distribution-table-body input[type="checkbox"]');
    checkboxes.forEach(cb => {
        if (cb.offsetParent !== null) {
            cb.checked = masterCheckbox.checked;
        }
    });

    if (typeof updateSelectionStats === 'function') {
        updateSelectionStats();
    }
};

// تحديث مؤشرات الشحنات المحددة (العدد والمبلغ) //
function updateSelectionStats() {
    const checkboxes = document.querySelectorAll('#logisticDistributionTableBody input[type="checkbox"]:checked, #logistic-distribution-table-body input[type="checkbox"]:checked');
    const selectedCount = checkboxes.length;
    let selectedAmount = 0;

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const shipmentsList = Array.isArray(store.shipments) ? store.shipments : [];

    checkboxes.forEach(cb => {
        const sId = cb.value;
        const shipment = shipmentsList.find(s => s && (s.id == sId || s._id == sId || s.waybill == sId));
        if (shipment) {
            selectedAmount += parseFloat(shipment.amount || shipment.cost || 0) || 0;
        }
    });

    const statCountEl = document.getElementById('statSelectedCount');
    const statAmountEl = document.getElementById('statSelectedAmount');

    if (statCountEl) statCountEl.innerText = selectedCount;
    if (statAmountEl) statAmountEl.innerText = selectedAmount.toLocaleString() + ' ج.م';
}
window.updateSelectionStats = updateSelectionStats;

function getResolvedApiBase() {
    const raw = (typeof window.API_URL !== 'undefined' && window.API_URL)
        ? window.API_URL
        : ((typeof API_BASE_URL !== 'undefined' && API_BASE_URL) ? API_BASE_URL : 'https://safira-logistic.vercel.app/api');
    return String(raw).replace(/\/+$/, '');
}

async function transferSingleShipment(shipmentId) {
    const select = document.getElementById(`courier-assign-${shipmentId}`) || document.querySelector(`select[data-shipment-id="${shipmentId}"]`);
    const courierName = select ? select.value : '';
    if (!courierName) {
        if (typeof showNotification === 'function') showNotification("يرجى اختيار المندوب أولاً", "error");
        return;
    }

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    if (!Array.isArray(store.shipments)) store.shipments = [];
    window.appData = store;

    const cleanId = String(shipmentId || '').trim();
    const shipment = store.shipments.find(s =>
        s && (
            String(s.id).trim() === cleanId ||
            String(s._id).trim() === cleanId ||
            String(s.waybill).trim() === cleanId
        )
    );
    if (!shipment) return;

    const oldStatus = shipment.status || '';
    const oldCourier = shipment.courierAssigned || shipment.courier || '';
    const actor = (typeof currentUser !== 'undefined' && currentUser?.name) ? currentUser.name : 'مسؤول النظام';

    shipment.courierAssigned = courierName;
    shipment.courier = courierName;
    shipment.deliveryAgent = courierName;
    shipment.status = 'مع المندوب';
    shipment.assignedAt = new Date().toISOString();
    shipment.lastModifiedBy = actor;
    shipment.lastModifiedAt = new Date().toISOString();

    if (typeof appendShipmentLifecycleEvent === 'function') {
        appendShipmentLifecycleEvent(shipment, 'assigned_to_courier', actor, {
            fromStatus: oldStatus,
            toStatus: 'مع المندوب',
            previousCourier: oldCourier,
            courier: courierName
        });
    }

    if (typeof renderLogisticDistributionTable === 'function') renderLogisticDistributionTable();
    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();

    try { localStorage.setItem('safira_app_data', JSON.stringify(store)); } catch (e) {}
    if (typeof saveData === 'function') {
        await saveData(store);
    }

    try {
        const apiBase = getResolvedApiBase();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/shipments-status` : `${apiBase}/api/shipments-status`;
        await fetch(endpoint, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                orderId: shipment.waybill || shipment.id || shipment._id,
                status: 'مع المندوب',
                location: courierName
            })
        });
    } catch (e) { console.log('status sync skip', e); }

    if (typeof showNotification === 'function') {
        showNotification(`تم إسناد الشحنة إلى المندوب ${courierName} بنجاح`, "success");
    }
}
window.transferSingleShipment = transferSingleShipment;

async function assignSingleCourier(shipmentId) {
    const selectElement = document.getElementById(`courier-assign-${shipmentId}`) || document.querySelector(`select[data-shipment-id="${shipmentId}"]`);
    const courierName = selectElement ? selectElement.value : '';

    if (!courierName) {
        if (typeof showNotification === 'function') showNotification("يرجى اختيار المندوب أولاً", "error");
        return;
    }

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    if (!Array.isArray(store.shipments)) store.shipments = [];
    window.appData = store;

    const apiBase = getResolvedApiBase();
    const cleanId = String(shipmentId || '').trim();
    const actor = (typeof currentUser !== 'undefined' && currentUser?.name) ? currentUser.name : 'مسؤول النظام';

    const shipment = store.shipments.find(s =>
        s && (
            String(s.id || '').trim() === cleanId ||
            String(s._id || '').trim() === cleanId ||
            String(s.waybill || '').trim() === cleanId
        )
    );

    if (shipment) {
        shipment.courierAssigned = courierName;
        shipment.courier = courierName;
        shipment.deliveryAgent = courierName;
        shipment.status = 'مع المندوب';
        shipment.assignedAt = new Date().toISOString();
        shipment.lastModifiedBy = actor;
        shipment.lastModifiedAt = new Date().toISOString();

        if (typeof appendShipmentLifecycleEvent === 'function') {
            appendShipmentLifecycleEvent(shipment, 'assigned_to_courier', actor, { courier: courierName });
        }
    }

    store.shipments = store.shipments.filter(s => {
        if (!s) return false;
        const sId = String(s.id || s._id || s.waybill || '').trim();
        return sId !== cleanId;
    });

    try { localStorage.setItem('safira_app_data', JSON.stringify(store)); } catch (e) {}
    if (typeof saveData === 'function') {
        try { await saveData(store); } catch (e) {}
    }

    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();
    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();

    if (typeof showNotification === 'function') {
        showNotification(`تم إسناد الشحنة إلى المندوب ${courierName} بنجاح 🚀`, "success");
    }

    try {
        const shipmentsEndpoint = apiBase.endsWith('/api') ? `${apiBase}/shipments` : `${apiBase}/api/shipments`;
        await fetch(shipmentsEndpoint, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id: cleanId,
                _id: cleanId,
                waybill: cleanId,
                courierAssigned: courierName,
                courier: courierName,
                deliveryAgent: courierName,
                status: 'مع المندوب'
            })
        });

        const statusEndpoint = apiBase.endsWith('/api') ? `${apiBase}/shipments-status` : `${apiBase}/api/shipments-status`;
        await fetch(statusEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                orderId: cleanId,
                status: 'مع المندوب',
                location: courierName
            })
        });
    } catch (e) {
        console.error("Cloud Assign Sync Error:", e);
    }
}
window.assignSingleCourier = assignSingleCourier;

async function bulkTransferToCourier() {
    const courierSelect = document.getElementById('bulkCourierSelect');
    const courierName = courierSelect ? courierSelect.value : '';

    if (!courierName) {
        if (typeof showNotification === 'function') showNotification("يرجى اختيار المندوب للتحويل الجماعي", "error");
        return;
    }

    const checkboxes = document.querySelectorAll('#logisticDistributionTableBody input[type="checkbox"]:checked, #logistic-distribution-table-body input[type="checkbox"]:checked');
    if (checkboxes.length === 0) {
        if (typeof showNotification === 'function') showNotification("يرجى تحديد شحنة واحدة على الأقل للتحويل", "error");
        return;
    }

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    if (!Array.isArray(store.shipments)) store.shipments = [];
    window.appData = store;

    let count = 0;
    const apiBase = getResolvedApiBase();
    const shipmentsEndpoint = apiBase.endsWith('/api') ? `${apiBase}/shipments` : `${apiBase}/api/shipments`;
    const token = localStorage.getItem('token') || localStorage.getItem('authToken') || '';
    const actor = (typeof currentUser !== 'undefined' && currentUser?.name) ? currentUser.name : 'مسؤول النظام';

    for (const cb of checkboxes) {
        const sId = cb.value;
        const shipment = store.shipments.find(s =>
            s && (
                String(s.id).trim() === String(sId).trim() ||
                String(s._id).trim() === String(sId).trim() ||
                String(s.waybill).trim() === String(sId).trim()
            )
        );

        if (shipment) {
            shipment.courierAssigned = courierName;
            shipment.courier = courierName;
            shipment.deliveryAgent = courierName;
            shipment.status = 'مع المندوب';
            shipment.assignedAt = new Date().toISOString();
            shipment.lastModifiedBy = actor;
            shipment.lastModifiedAt = new Date().toISOString();

            if (typeof appendShipmentLifecycleEvent === 'function') {
                appendShipmentLifecycleEvent(shipment, 'bulk_assigned_to_courier', actor, { courier: courierName });
            }

            const currentId = String(shipment.id || shipment._id || shipment.waybill || sId).trim();
            if (currentId) {
                if (!Array.isArray(window.transferredShipmentsCache)) window.transferredShipmentsCache = [];
                if (!window.transferredShipmentsCache.includes(currentId)) {
                    window.transferredShipmentsCache.push(currentId);
                    try { localStorage.setItem('safira_transferred_cache', JSON.stringify(window.transferredShipmentsCache)); } catch (e) {}
                }
            }

            count++;

            try {
                const headers = { 'Content-Type': 'application/json' };
                if (token) headers.Authorization = `Bearer ${token}`;
                await fetch(shipmentsEndpoint, {
                    method: 'PUT',
                    headers,
                    body: JSON.stringify({
                        id: shipment._id || shipment.id || sId,
                        _id: shipment._id || shipment.id || sId,
                        waybill: shipment.waybill,
                        courierAssigned: courierName,
                        courier: courierName,
                        deliveryAgent: courierName,
                        status: 'مع المندوب'
                    })
                });
            } catch (e) {
                console.error("Cloud sync auth error:", e);
            }
        }
    }

    const transferredIds = Array.from(checkboxes).map(cb => String(cb.value).trim());
    store.shipments = store.shipments.filter(s => {
        if (!s) return false;
        const sId = String(s.id || s._id || s.waybill || '').trim();
        return !transferredIds.includes(sId);
    });

    if (typeof saveData === 'function') {
        saveData(store);
    } else {
        try { localStorage.setItem('safira_app_data', JSON.stringify(store)); } catch (e) {}
    }

    if (typeof showNotification === 'function') {
        showNotification(`تم إسناد وتحويل ${count} شحنة إلى المندوب ${courierName} بنجاح 🚀`, "success");
    }

    if (typeof refreshDistributionAndWarehouseUI === 'function') {
        refreshDistributionAndWarehouseUI();
    }
}
window.bulkTransferToCourier = bulkTransferToCourier;

// تعريف دالة تنظيف البيانات لمنع بقاء الشحنات المحولة في جدول المخزن
function sanitizeShipmentsData() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : null);
    if (!store || !Array.isArray(store.shipments)) return;

    store.shipments = store.shipments.map(s => {
        if (!s) return s;
        const status = String(s.status || '').trim();
        const courier = s.courierAssigned || s.deliveryAgent || s.courier;

        if (courier && (!status || status === 'جديدة' || status === 'قيد الانتظار')) {
            s.status = 'مع المندوب';
        }
        return s;
    });
}
window.sanitizeShipmentsData = sanitizeShipmentsData;

// تصدير الشحنات المحددة إلى Excel
function exportSelectedShipmentsExcel() {
    const checkboxes = document.querySelectorAll('.shipment-checkbox:checked');
    if (checkboxes.length === 0) {
        if (typeof showNotification === 'function') showNotification("يرجى تحديد شحنات لتصديرها", "error");
        return;
    }

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const shipmentsList = Array.isArray(store.shipments) ? store.shipments : [];

    const selectedShipments = [];
    checkboxes.forEach(cb => {
        const sId = cb.value;
        const shipment = shipmentsList.find(s => s && (s.id === sId || s._id === sId || s.waybill === sId));
        if (shipment) selectedShipments.push(shipment);
    });

    let csvContent = "data:text/csv;charset=utf-8,\uFEFF";
    csvContent += "رقم البوليصة,التاجر,العميل,الهاتف,المحافظة,المنطقة,المبلغ,تاريخ الإضافة,أضيف بواسطة\n";

    selectedShipments.forEach(s => {
        const mName = s.merchant?.name || s.merchant || '-';
        const cName = s.customer || s.recipientName || '-';
        csvContent += `"${s.id || s._id || ''}","${mName}","${cName}","${s.phone || '-'}","${s.city || '-'}","${s.region || s.address || '-'}","${s.amount || s.cost || 0}","${s.date || ''}","${s.addedBy || '-'}"\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Safira_Shipments_Export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (typeof showNotification === 'function') showNotification("تم تصدير الشحنات المحددة بنجاح 📊", "success");
}
window.exportSelectedShipmentsExcel = exportSelectedShipmentsExcel;

// دالة التحقق وتصحيح العنوان وجلب الإحداثيات عبر خرائط جوجل الفعلية
async function getSmartAddressFromGoogleMaps(address, city) {
    try {
        const base = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
            ? String(API_BASE_URL).replace(/\/+$/, '')
            : getResolvedApiBase();
        const endpoint = base.endsWith('/api') ? `${base}/geocode-address` : `${base}/api/geocode-address`;

        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ address, city })
        });

        const result = await response.json();

        if (response.ok && result && result.success) {
            return {
                city: result.city || city,
                district: result.district || address,
                formattedAddress: result.formattedAddress,
                lat: result.location?.lat ?? null,
                lng: result.location?.lng ?? null,
                isValid: true
            };
        }
    } catch (err) {
        console.warn("Geocoding API Connection Warning:", err);
    }

    return { city, district: address, isValid: false };
}

async function saveNewOrder(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();

    const merchant = (typeof getSelectedMerchantName === 'function') ? getSelectedMerchantName() : '';
    if (!merchant) {
        if (typeof showNotification === 'function') showNotification("يرجى اختيار أو كتابة اسم التاجر", "error");
        return;
    }

    const customer = document.getElementById('newCustomer')?.value?.trim() || '';
    const phone = document.getElementById('newPhone')?.value?.trim() || '';
    const city = document.getElementById('newCity')?.value?.trim() || '';
    const address = document.getElementById('newDetailedAddress')?.value?.trim() || '';
    const amount = parseFloat(document.getElementById('newAmount')?.value) || 0;

    if (typeof showNotification === 'function') {
        showNotification("جاري التحقق من العنوان عبر خرائط جوجل...", "info");
    }
    const resolvedLocation = await getSmartAddressFromGoogleMaps(address, city);

    const finalCity = resolvedLocation.city || city;

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    if (!Array.isArray(store.shipments)) store.shipments = [];
    window.appData = store;

    const merchantRate = (store.rates || []).find(r => r && r.city && r.city.trim().toLowerCase() === finalCity.trim().toLowerCase());
    const courierRate = (store.courierRates || []).find(r => r && r.city && r.city.trim().toLowerCase() === finalCity.trim().toLowerCase());

    const isCairoGiza = finalCity.includes('القاهرة') || finalCity.includes('الجيزة');
    const defaultMerchantPrice = isCairoGiza ? 45 : 60;
    const defaultCourierPrice = isCairoGiza ? 30 : 40;

    const newOrder = {
        id: 'SAF-' + Math.floor(100000 + Math.random() * 900000),
        merchant,
        customer,
        recipientName: customer,
        phone,
        city: finalCity,
        address: resolvedLocation.formattedAddress || address,
        lat: resolvedLocation.lat ?? null,
        lng: resolvedLocation.lng ?? null,
        amount,
        mShip: merchantRate ? Number(merchantRate.price) : defaultMerchantPrice,
        cShip: courierRate ? Number(courierRate.price) : defaultCourierPrice,
        status: "جديدة",
        warehouseReceived: false,
        date: new Date().toISOString().split('T')[0]
    };

    if (typeof attachAuditMetadata === 'function') attachAuditMetadata(newOrder);
    if (typeof appendShipmentLifecycleEvent === 'function') {
        appendShipmentLifecycleEvent(newOrder, 'created', newOrder.addedBy || 'الإدارة');
    }

    store.shipments.unshift(newOrder);

    if (typeof recordMerchantShipmentToMemory === 'function') {
        recordMerchantShipmentToMemory(newOrder);
    }

    const modal = document.getElementById('newOrderModal');
    if (modal) {
        modal.classList.add('hidden');
        const form = document.getElementById('saveNewOrderForm') || event?.target;
        if (form && typeof form.reset === 'function') form.reset();
        const customInput = document.getElementById('customMerchantInput');
        if (customInput) customInput.classList.add('hidden');
    }

    try { localStorage.setItem('safira_app_data', JSON.stringify(store)); } catch (e) {}
    if (typeof saveData === 'function') {
        try { await saveData(store); } catch (e) {}
    }

    if (typeof renderOverviewStats === 'function') renderOverviewStats();
    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();

    if (typeof showNotification === 'function') {
        showNotification("تم تصحيح العنوان عبر الخرائط وإضافة الشحنة بنجاح 🚀", "success");
    }

    try {
        const base = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
            ? String(API_BASE_URL).replace(/\/+$/, '')
            : getResolvedApiBase();
        const endpoint = base.endsWith('/api') ? `${base}/shipments` : `${base}/api/shipments`;

        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ shipments: [newOrder] })
        });
        if (res.ok) {
            console.log("تم مزامنة الأوردر اليدوي سحابياً بنجاح ☁️");
        }
    } catch (err) {
        console.error("Sync Error:", err);
    }
}
window.saveNewOrder = saveNewOrder;

// مودال اضافة شحنة جديدة - النسخة المتعدلة
function openNewOrderModal() {
    const modal = document.getElementById('newOrderModal');
    if (!modal) return;

    const form = document.getElementById('newOrderForm');
    if (form) form.reset();

    modal.classList.remove('hidden');

    if (typeof populateMerchantDropdowns === 'function') {
        populateMerchantDropdowns();
    }
}

function closeNewOrderModal() {
    const modal = document.getElementById('newOrderModal');
    if (modal) modal.classList.add('hidden');
}

window.openNewOrderModal = openNewOrderModal;
window.closeNewOrderModal = closeNewOrderModal;

function resolveRatesEndpoint(baseUrl) {
    const cleanBase = String(baseUrl || 'https://safira-logistic.vercel.app/api').replace(/\/+$/, '');
    return cleanBase.endsWith('/api') ? `${cleanBase}/rates` : `${cleanBase}/api/rates`;
}

async function getData() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const base = window.API_URL || window.API_BASE_URL || 'https://safira-logistic.vercel.app/api';

    // 1. اقرا المحلي الاول - ده اللي فيه اخر حاجة حفظتها انت
    let localData = { rates: [], courierRates: [], shipments: [] };
    try {
        const local = localStorage.getItem('app_shipping_data');
        if (local) localData = JSON.parse(local) || localData;
    } catch (e) {}

    // 2. حاول تجيب السحابي
    try {
        const response = await fetch(resolveRatesEndpoint(base), { cache: 'no-store' });
        if (response.ok) {
            const result = await response.json().catch(() => ({}));
            const serverData = {
                rates: Array.isArray(result?.rates) ? result.rates : (Array.isArray(result?.data?.rates) ? result.data.rates : []),
                courierRates: Array.isArray(result?.courierRates) ? result.courierRates : (Array.isArray(result?.data?.courierRates) ? result.data.courierRates : []),
                shipments: Array.isArray(result?.shipments) ? result.shipments : (Array.isArray(result?.data?.shipments) ? result.data.shipments : [])
            };

            if (serverData.rates.length === 0 && Array.isArray(localData.rates) && localData.rates.length > 0) serverData.rates = localData.rates;
            if (serverData.courierRates.length === 0 && Array.isArray(localData.courierRates) && localData.courierRates.length > 0) serverData.courierRates = localData.courierRates;
            if (serverData.shipments.length === 0 && Array.isArray(localData.shipments) && localData.shipments.length > 0) serverData.shipments = localData.shipments;

            const merged = { ...store, ...localData, ...serverData };
            if ((localData.rates?.length || 0) > (serverData.rates?.length || 0)) merged.rates = localData.rates;
            if ((localData.courierRates?.length || 0) > (serverData.courierRates?.length || 0)) merged.courierRates = localData.courierRates;

            window.appData = merged;
            return merged;
        }
    } catch (err) {
        console.error("خطأ في الجلب السحابي:", err);
    }

    const fallback = { ...store, ...localData };
    window.appData = fallback;
    return fallback;
}
window.getData = getData;

async function saveData(data) {
    const baseData = (data && typeof data === 'object')
        ? data
        : (window.appData || (typeof appData !== 'undefined' ? appData : {}));

    const payload = Object.assign({}, window.appData || {}, baseData);

    if (!Array.isArray(payload.statusRules)) {
        payload.statusRules = Array.isArray(window.appData?.statusRules)
            ? window.appData.statusRules
            : [];
    }
    if (!Array.isArray(payload.shipments) && Array.isArray(window.appData?.shipments)) {
        payload.shipments = window.appData.shipments;
    }

    window.appData = payload;
    try {
        localStorage.setItem("app_shipping_data", JSON.stringify(payload));
    } catch (e) {}

    const apiBase = String(window.API_URL || window.API_BASE_URL || "https://safira-logistic.vercel.app/api").replace(/\/+$/, '');
    const syncEndpoint = apiBase.endsWith('/api') ? `${apiBase}/sync` : `${apiBase}/api/sync`;

    try {
        const res = await fetch(syncEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        if (!res.ok) console.error("SYNC FAILED:", res.status);
        else console.log("SYNC OK - اتحفظ سحابي في main_sync");
    } catch (e) {
        console.error("Sync Error:", e);
    }

    try {
        await fetch(resolveRatesEndpoint(apiBase), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                rates: payload.rates || [],
                courierRates: payload.courierRates || [],
                statusRules: payload.statusRules || []
            })
        });
    } catch (e) {}
}
window.saveData = saveData;

// التحكم في تحديد الشحنات
function handleReturnCheckboxChange(checkbox, shipmentId) {
    if (!checkbox) return;
    if (checkbox.checked) {
        selectedReturnShipmentIds.add(String(shipmentId));
    } else {
        selectedReturnShipmentIds.delete(String(shipmentId));
    }
    updateReturnFinancialSummary();
}
window.handleReturnCheckboxChange = handleReturnCheckboxChange;

function toggleAllReturnCheckboxes(selectStatus) {
    const checkboxes = document.querySelectorAll('#merchantReturnsTableBody input[type="checkbox"]');
    checkboxes.forEach(cb => {
        cb.checked = Boolean(selectStatus);
        const sId = cb.value;
        if (selectStatus) selectedReturnShipmentIds.add(String(sId));
        else selectedReturnShipmentIds.delete(String(sId));
    });
    updateReturnFinancialSummary();
}
window.toggleAllReturnCheckboxes = toggleAllReturnCheckboxes;

// حساب إجمالي الخصم (COD + شحن)
function updateReturnFinancialSummary() {
    const summaryEl = document.getElementById('returnFinancialSummary');
    if (!summaryEl) return;

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const shipmentsList = Array.isArray(store.shipments) ? store.shipments : [];

    let totalCOD = 0;
    let totalShipping = 0;
    const count = selectedReturnShipmentIds.size;

    selectedReturnShipmentIds.forEach(id => {
        const s = shipmentsList.find(x => x && String(x.id || x._id || x.waybill) === String(id));
        if (s) {
            const codVal = typeof parseNumericAmount === 'function' ? parseNumericAmount(s.amount ?? s.cod, 0) : (Number(s.amount || s.cod || 0) || 0);
            const shipVal = typeof parseNumericAmount === 'function' ? parseNumericAmount(s.mShip ?? s.shippingFee, 50) : (Number(s.mShip || s.shippingFee || 50) || 0);
            totalCOD += codVal;
            totalShipping += shipVal;
        }
    });

    const totalDeduction = totalCOD + totalShipping;

    if (count === 0) {
        summaryEl.innerHTML = `⚠️ لم يتم تحديد أي شحنات للاسترداد.`;
        return;
    }

    summaryEl.innerHTML = `
        تم تحديد <b>${count}</b> شحنة.<br>
        إجمالي الـ COD: <span class="text-emerald-700 font-bold">${totalCOD} ج.م</span> | إجمالي الشحن: <span class="text-blue-700 font-bold">${totalShipping} ج.م</span><br>
        🔻 <b>إجمالي المبلغ المخصوم من محفظة التاجر:</b> <span class="text-rose-700 text-sm font-black">${totalDeduction} ج.م</span>
    `;
}
window.updateReturnFinancialSummary = updateReturnFinancialSummary;

// ==========================================
// تنفيذ التسليم والخصم + سجل المرتجعات + التقارير
// ==========================================

function _matchMerchantRef(store, candidateRef, targetRef) {
    const norm = (v) => String(v ?? '').trim().toLowerCase();
    const target = norm(targetRef);
    const cand = norm(candidateRef);
    if (!target || !cand) return false;
    if (cand === target) return true;

    const merchantObj = (typeof resolveMerchantObject === 'function')
        ? resolveMerchantObject(store, targetRef)
        : null;
    if (!merchantObj) return false;

    const refs = [merchantObj.id, merchantObj._id, merchantObj.name, merchantObj.storeName, merchantObj.username]
        .filter(Boolean)
        .map(norm);
    return refs.includes(cand);
}

function processMerchantReturnsHandover() {
    if (typeof hasPermission === 'function' && !hasPermission('settle')) {
        if (typeof showNotification === 'function') {
            showNotification('ليس لديك صلاحية تسليم المرتجعات والتسوية المالية', 'error');
        }
        return;
    }

    if (!selectedReturnShipmentIds || selectedReturnShipmentIds.size === 0) {
        if (typeof showNotification === 'function') {
            showNotification('يرجى تحديد شحنة واحدة على الأقل', 'error');
        }
        return;
    }

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    if (!Array.isArray(store.shipments)) store.shipments = [];
    window.appData = store;

    const merchantRef = activeReturnMerchant || window.currentSelectedMerchantId || '';
    const merchantObj = (typeof resolveMerchantObject === 'function')
        ? resolveMerchantObject(store, merchantRef)
        : null;
    const merchantDisplayName = merchantObj?.name || merchantObj?.storeName || merchantRef || 'تاجر';

    if (!confirm(`هل أنت متأكد من تسليم الشحنات المحددة للتاجر (${merchantDisplayName}) وخصم المستحقات تلقائياً من محفظته؟`)) {
        return;
    }

    const actor = (typeof currentUser !== 'undefined' && currentUser?.name) ? currentUser.name : 'الإدارة';
    let totalDeductedAmount = 0;
    let processedCount = 0;
    const handedIds = [];

    store.shipments.forEach(s => {
        if (!s || s.isDeleted) return;
        const sId = String(s.id ?? s._id ?? s.waybill ?? '');
        if (sId && selectedReturnShipmentIds.has(sId)) {
            s.assignedToMerchant = true;
            s.merchantHandoverAt = new Date().toISOString();
            s.merchantHandoverBy = actor;
            s.status = 'تم التسليم للتاجر';

            if (typeof appendShipmentLifecycleEvent === 'function') {
                appendShipmentLifecycleEvent(s, 'return_handed_to_merchant', actor, { merchant: merchantDisplayName });
            }

            const cod = typeof parseNumericAmount === 'function'
                ? parseNumericAmount(s.amount ?? s.cod ?? s.cost, 0)
                : (Number(s.amount ?? s.cod ?? s.cost ?? 0) || 0);
            const ship = typeof parseNumericAmount === 'function'
                ? parseNumericAmount(s.mShip ?? s.shippingFee, 50)
                : (Number(s.mShip ?? s.shippingFee ?? 50) || 0);

            totalDeductedAmount += (cod + ship);
            processedCount++;
            handedIds.push(sId);
        }
    });

    if (processedCount === 0) {
        if (typeof showNotification === 'function') {
            showNotification('لم يتم العثور على الشحنات المحددة للتسليم', 'error');
        }
        return;
    }

    if (!Array.isArray(store.returnLogs)) store.returnLogs = [];
    store.returnLogs.unshift({
        id: 'RET-' + Date.now(),
        merchant: merchantDisplayName,
        merchantId: merchantObj?.id || merchantObj?._id || '',
        shipmentIds: handedIds,
        count: processedCount,
        totalDeducted: totalDeductedAmount,
        by: actor,
        date: new Date().toLocaleString('ar-EG')
    });

    const merchantsList = (store?.users && Array.isArray(store.users.merchants))
        ? store.users.merchants
        : (Array.isArray(store.merchants) ? store.merchants : []);
    const targetMerchant = merchantObj || merchantsList.find(m => m && _matchMerchantRef(store, m.name || m.id || m._id, merchantRef));
    if (targetMerchant) {
        const currentWallet = typeof parseNumericAmount === 'function'
            ? parseNumericAmount(targetMerchant.wallet, 0)
            : (Number(targetMerchant.wallet) || 0);
        targetMerchant.wallet = currentWallet - totalDeductedAmount;
    }

    try { localStorage.setItem('app_shipping_data', JSON.stringify(store)); } catch (e) {}
    if (typeof saveDataSafe === 'function') {
        try { saveDataSafe(); } catch (e) {}
    } else if (typeof saveData === 'function') {
        try { saveData(store); } catch (e) {}
    }

    selectedReturnShipmentIds.clear();
    document.getElementById('merchantReturnsHubModal')?.remove();

    if (typeof showNotification === 'function') {
        showNotification(`تم تسليم ${processedCount} شحنة للتاجر وخصم ${totalDeductedAmount} ج.م من محفظته بنجاح 🚀`, 'success');
    }

    if (typeof renderMerchantReturnsTab === 'function') renderMerchantReturnsTab();
    if (typeof filterSelectedMerchantData === 'function' && window.currentSelectedMerchantId) filterSelectedMerchantData();
    if (typeof renderWarehouseReturns === 'function') renderWarehouseReturns();
    if (typeof renderMerchantsSection === 'function') renderMerchantsSection();
}
window.processMerchantReturnsHandover = processMerchantReturnsHandover;

function renderReturnLogsList(merchantName) {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    if (!Array.isArray(store.returnLogs) || store.returnLogs.length === 0) {
        return 'لا توجد عمليات تسليم سابقة مسجلة.';
    }

    const esc = (typeof escapeMerchantText === 'function')
        ? escapeMerchantText
        : (v) => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

    const logs = store.returnLogs.filter(l => {
        if (!l) return false;
        const logRef = l.merchantId || l.merchant || '';
        return _matchMerchantRef(store, logRef, merchantName) || String(l.merchant || '').trim() === String(merchantName || '').trim();
    });

    if (logs.length === 0) return 'لا توجد عمليات تسليم سابقة لهذا التاجر.';

    return logs.map(l => `
        <div>• تم تسليم <b>${esc(l.count)} شحنة</b> - خصم إجمالي <b>${esc(l.totalDeducted)} ج.م</b> بواسطة (${esc(l.by || 'الإدارة')}) بتاريخ [${esc(l.date || '')}]</div>
    `).join('');
}
window.renderReturnLogsList = renderReturnLogsList;

// ==========================================
// تقارير نسبة المرتجع لكل تاجر ومنطقة
// ==========================================
function calculateReturnAnalytics() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const shipments = Array.isArray(store.shipments) ? store.shipments : [];
    if (shipments.length === 0) return { merchantsReport: [], regionsReport: [] };

    const merchantsStats = {};
    const regionsStats = {};

    shipments.forEach(s => {
        if (!s || s.isDeleted) return;
        const rawMerchant = s.merchant?.name || s.merchant?.storeName || s.merchant || s.customMerchant || 'غير محدد';
        const merchantObj = (typeof resolveMerchantObject === 'function')
            ? resolveMerchantObject(store, s.merchantId || rawMerchant)
            : null;
        const merchant = merchantObj?.name || merchantObj?.storeName || String(rawMerchant);

        const region = s.city || s.governorate || 'القاهرة';
        const st = String(s.status || '');
        const isReturn = st === 'مرتجع' || st === 'رفض الاستلام' || st === 'ملغي' || st.includes('مرتجع');

        if (!merchantsStats[merchant]) merchantsStats[merchant] = { total: 0, returns: 0 };
        merchantsStats[merchant].total++;
        if (isReturn) merchantsStats[merchant].returns++;

        if (!regionsStats[region]) regionsStats[region] = { total: 0, returns: 0 };
        regionsStats[region].total++;
        if (isReturn) regionsStats[region].returns++;
    });

    const merchantsReport = Object.keys(merchantsStats).map(m => {
        const stat = merchantsStats[m];
        const percentage = stat.total > 0 ? ((stat.returns / stat.total) * 100).toFixed(1) : '0.0';
        return { name: m, total: stat.total, returns: stat.returns, returnRate: percentage };
    });

    const regionsReport = Object.keys(regionsStats).map(r => {
        const stat = regionsStats[r];
        const percentage = stat.total > 0 ? ((stat.returns / stat.total) * 100).toFixed(1) : '0.0';
        return { name: r, total: stat.total, returns: stat.returns, returnRate: percentage };
    });

    return { merchantsReport, regionsReport };
}

function renderReturnAnalyticsUI(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const esc = (typeof escapeMerchantText === 'function')
        ? escapeMerchantText
        : (v) => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

    const { merchantsReport, regionsReport } = calculateReturnAnalytics();
    const safeMerchants = Array.isArray(merchantsReport) ? merchantsReport : [];
    const safeRegions = Array.isArray(regionsReport) ? regionsReport : [];

    container.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div class="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                <h3 class="font-black text-slate-800 text-sm flex items-center gap-2">
                    <i class="fa-solid fa-store text-safira-600"></i> نسبة المرتجعات لكل تاجر
                </h3>
                <div class="divide-y max-h-60 overflow-y-auto">
                    ${safeMerchants.map(m => `
                        <div class="py-2.5 flex justify-between items-center text-xs">
                            <div>
                                <span class="font-bold text-slate-800 block">${esc(m.name)}</span>
                                <span class="text-[10px] text-slate-400">إجمالي الشحنات: ${esc(m.total)} | المرتجعات: ${esc(m.returns)}</span>
                            </div>
                            <span class="px-2.5 py-1 rounded-lg font-bold ${Number(m.returnRate) > 20 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">
                                ${esc(m.returnRate)}%
                            </span>
                        </div>
                    `).join('')}
                </div>
            </div>

            <div class="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                <h3 class="font-black text-slate-800 text-sm flex items-center gap-2">
                    <i class="fa-solid fa-map-location-dot text-safira-600"></i> نسبة المرتجعات لكل منطقة ومحافظة
                </h3>
                <div class="divide-y max-h-60 overflow-y-auto">
                    ${safeRegions.map(r => `
                        <div class="py-2.5 flex justify-between items-center text-xs">
                            <div>
                                <span class="font-bold text-slate-800 block">${esc(r.name)}</span>
                                <span class="text-[10px] text-slate-400">إجمالي الشحنات: ${esc(r.total)} | المرتجعات: ${esc(r.returns)}</span>
                            </div>
                            <span class="px-2.5 py-1 rounded-lg font-bold ${Number(r.returnRate) > 20 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">
                                ${esc(r.returnRate)}%
                            </span>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>
    `;
}
window.calculateReturnAnalytics = calculateReturnAnalytics;
window.renderReturnAnalyticsUI = renderReturnAnalyticsUI;

// ===== جدول اعتماد المرتجع من المندوب - جديد =====
function escapeWarehouseReturnHtml(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeWarehouseReturnAttr(val) {
    return String(val ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/"/g, '&quot;');
}

if (typeof isWarehouseReturnApproved !== 'function') {
    function isWarehouseReturnApproved(s) {
        if (!s) return false;
        return Boolean(
            s.warehouseApproved ||
            s.warehouseReturnStatus === 'approved' ||
            s.status === 'في المخزن'
        );
    }
    window.isWarehouseReturnApproved = isWarehouseReturnApproved;
}

if (typeof formatDateTime !== 'function') {
    function formatDateTime(val) {
        if (!val) return '-';
        const d = new Date(val);
        if (Number.isNaN(d.getTime())) return String(val);
        return d.toLocaleString('ar-EG', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    }
}



function getWarehouseReturnApproverName() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    return (
        window.currentUser?.name ||
        store.currentUser?.name ||
        localStorage.getItem('safiraAdminUser') ||
        'الإدارة'
    );
}

function findWarehouseReturnRawItem(targetKey) {
    const key = String(targetKey ?? '').trim();
    if (!key) return null;

    const store = (typeof getwarehouseStore === 'function' ? getwarehouseStore() : null)
        || window.appData
        || (typeof appData !== 'undefined' ? appData : {});
    const rawList = Array.isArray(store?.shipments) ? store.shipments : [];

    const fromRaw = rawList.find(s =>
        s && [s._id, s.id, s.code, s.waybill].some(v => v != null && String(v).trim() === key)
    );
    if (fromRaw) return fromRaw;

    const filtered = typeof getWarehouseReturnsSourceList === 'function'
        ? getWarehouseReturnsSourceList()
        : [];
    return filtered.find(s =>
        s && [s._id, s.id, s.code, s.waybill].some(v => v != null && String(v).trim() === key)
    ) || null;
}

function syncItemToStoreShipments(targetCode, patch) {
    const key = String(targetCode ?? '').trim();
    if (!key || !patch) return;

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    if (!Array.isArray(store.shipments)) return;

    const shipmentItem = store.shipments.find(s =>
        s && [s._id, s.id, s.code, s.waybill].some(v => v != null && String(v).trim() === key)
    );
    if (shipmentItem) {
        Object.assign(shipmentItem, patch);
    }
}

function saveWarehouseReturnsChanges() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    try {
        if (typeof saveData === 'function') {
            saveData(store);
        } else if (typeof saveAppData === 'function') {
            saveAppData(store);
        } else if (typeof syncToCloud === 'function') {
            syncToCloud('shipments', store.shipments);
        }
    } catch (err) {
        console.error('Error saving warehouse returns changes:', err);
    }
}

if (typeof window.refreshWarehouseReturnsUiAfterChange !== 'function') {
    function refreshWarehouseReturnsUiAfterChange() {
        if (typeof renderWarehouseReturnsTable === 'function') {
            renderWarehouseReturnsTable();
        }
        requestAnimationFrame(() => {
            if (document.getElementById('warehouseReturnsTable') && typeof renderWarehouseReturnsTable === 'function') {
                renderWarehouseReturnsTable();
            }
            if (typeof renderOrdersTable === 'function') {
                renderOrdersTable();
            }
        });
    }
    window.refreshWarehouseReturnsUiAfterChange = refreshWarehouseReturnsUiAfterChange;
}

window.changeWarehouseReturnStatus = function (code, nextStatus) {
    if (!nextStatus) return;
    const targetCode = String(code ?? '').trim();
    if (!targetCode) return;

    const item = findWarehouseReturnRawItem(targetCode);
    if (!item) return;

    const nowIso = new Date().toISOString();
    const approverName = typeof getWarehouseReturnApproverName === 'function'
        ? getWarehouseReturnApproverName()
        : 'الإدارة';

    const matchedRule = typeof findMatchingStatusRule === 'function'
        ? findMatchingStatusRule(nextStatus)
        : null;

    const warehouseMove = String(
        matchedRule?.warehouseAction ||
        matchedRule?.warehouseMovement ||
        matchedRule?.stockMovement ||
        ''
    ).trim();

    const isWarehouse = nextStatus === 'في المخزن'
        || /مخزن|warehouse|return_to_warehouse/i.test(warehouseMove);

    const patch = {
        status: nextStatus,
        statusRuleName: matchedRule ? (matchedRule.name || matchedRule.status || nextStatus) : nextStatus,
        collectionType: matchedRule?.collectionType ?? matchedRule?.collection ?? item.collectionType,
        merchantShippingRule: matchedRule?.merchantShipping ?? item.merchantShippingRule,
        damageRule: matchedRule?.damageRule ?? item.damageRule,
        statusChangedAt: nowIso,
        warehouseApproved: isWarehouse,
        warehouseReturnStatus: isWarehouse ? 'approved' : 'pending',
        ...(isWarehouse ? {
            warehouseApprovedAt: nowIso,
            warehouseApprovedBy: approverName
        } : {})
    };

    Object.assign(item, patch);
    syncItemToStoreShipments(targetCode, patch);

    if (typeof window.applyStatusRuleToShipment === 'function') {
        try { window.applyStatusRuleToShipment(item, matchedRule); } catch (e) { console.error(e); }
    } else if (typeof window.applyStatusRulesToShipments === 'function') {
        try { window.applyStatusRulesToShipments([item]); } catch (e) { console.error(e); }
    }

    saveWarehouseReturnsChanges();
    if (typeof window.refreshWarehouseReturnsUiAfterChange === 'function') {
        window.refreshWarehouseReturnsUiAfterChange();
    }

    if (typeof showNotification === 'function') {
        showNotification(`تم تحديث حالة الشحنة ${code} إلى (${nextStatus})`, 'info');
    }
};

function getStatusRulesList() {
    const store = (typeof getwarehouseStore === 'function' ? getwarehouseStore() : null)
        || window.appData
        || (typeof appData !== 'undefined' ? appData : {});
    const candidates = [
        store?.statusRules,
        window.statusRules,
        window.appData?.statusRules
    ];
    const list = candidates.find(Array.isArray) || [];
    return list.filter(r => r && (r.name || r.status || r.label || r.title));
}

function normalizeStatusRuleName(val) {
    return String(val || '')
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/عند الوصول/g, 'بعد الوصول');
}

function findMatchingStatusRule(statusName) {
    const target = normalizeStatusRuleName(statusName).toLowerCase();
    if (!target) return null;
    const rules = getStatusRulesList();
    return rules.find(r => {
        const raw = r.name || r.status || r.label || r.title || '';
        return normalizeStatusRuleName(raw).toLowerCase() === target;
    }) || null;
}

function getWarehouseReturnSelectOptions(currentStatus) {
    const fallbackStatuses = [
        'رفض الاستلام',
        'مرتجع',
        'تهرب عند الوصول',
        'تعذر الوصول',
        'مؤجل 7 ايام',
        'تم التسليم',
        'في المخزن'
    ];
    const rules = getStatusRulesList();
    const ruleNames = rules
        .filter(r => r.showToCourier !== false)
        .map(r => String(r.name || r.status || r.label || r.title || '').trim())
        .filter(Boolean);

    const merged = [];
    const seen = new Set();
    const pushUnique = (name) => {
        const clean = String(name || '').trim();
        if (!clean) return;
        const key = normalizeStatusRuleName(clean).toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        merged.push(clean);
    };

    (ruleNames.length ? ruleNames : fallbackStatuses).forEach(pushUnique);
    if (currentStatus) pushUnique(currentStatus);

    return merged;
}


// ====== جدول اعتماد المرتجع من المندوب - جديد ======
function renderWarehouseReturnsTable() {
    const el = document.getElementById('warehouseReturnsTable');
    if (!el) return;

    const q = (document.getElementById('wrApproveSearch')?.value || '').trim().toLowerCase();
    const st = document.getElementById('wrApproveStatusFilter')?.value || '';
    const cf = document.getElementById('wrApproveCourierFilter')?.value || '';

    const list = getWarehouseReturnsSourceList();

    const cfEl = document.getElementById('wrApproveCourierFilter');
    if (cfEl && cfEl.options.length <= 1) {
        const couriers = [...new Set(list.map(s => s && (s.courier || s.courierName)).filter(Boolean))];
        couriers.forEach(c => {
            const o = document.createElement('option');
            o.value = c;
            o.textContent = c;
            cfEl.appendChild(o);
        });
    }

    const filtered = list.filter(s => {
        if (!s) return false;
        const isApproved = isWarehouseReturnApproved(s);
        if (st === 'pending' && isApproved) return false;
        if (st === 'approved' && !isApproved) return false;
        if (cf && (s.courier || s.courierName) !== cf) return false;
        if (q) {
            const matchCode = String(s.code || s.id || '').toLowerCase().includes(q);
            const matchMerchant = String(s.merchant || s.merchantName || '').toLowerCase().includes(q);
            const matchCustomer = String(s.customer || s.customerName || '').toLowerCase().includes(q);
            if (!matchCode && !matchMerchant && !matchCustomer) return false;
        }
        return true;
    });

    const pendEl = document.getElementById('wrPendingCount');
    const apprEl = document.getElementById('wrApprovedCount');
    if (pendEl) pendEl.textContent = list.filter(s => s && !isWarehouseReturnApproved(s)).length;
    if (apprEl) apprEl.textContent = list.filter(s => s && isWarehouseReturnApproved(s)).length;

    el.innerHTML = filtered.map(function (s) {
        const code = s.code || s.id || '';
        const safeCodeHtml = escapeWarehouseReturnHtml(code);
        const safeCodeAttr = escapeWarehouseReturnAttr(code);
        const isApproved = isWarehouseReturnApproved(s);

        const customerLine = [
            s.customer || s.customerName || '-',
            s.phone || s.customerPhone || '-',
            s.area || '',
            s.city || ''
        ].filter(Boolean).join(' / ');

        const reasonLine = [
            s.returnReason || s.status || '-',
            s.notes || s.note || ''
        ].filter(Boolean).join(' - ');

        const statusBadge = isApproved
            ? '<span class="inline-block whitespace-nowrap text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg text-xs font-bold">تم الاعتماد ✅</span>'
            : '<span class="inline-block whitespace-nowrap text-amber-700 bg-amber-100 px-2.5 py-1 rounded-lg text-xs font-bold">بانتظار الاعتماد</span>';

        const actionCell = isApproved
            ? '<span class="inline-block whitespace-nowrap text-emerald-700 font-bold text-[11px] leading-tight">معتمد<br>'
                + escapeWarehouseReturnHtml(formatDateTime(s.warehouseApprovedAt || s.approvedAt))
                + '<br>' + escapeWarehouseReturnHtml(s.warehouseApprovedBy || s.approvedBy || '') + '</span>'
            : '<button type="button" onclick="approveWarehouseReturn(\'' + safeCodeAttr + '\')" class="whitespace-nowrap bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition">اعتماد</button>';


const selectOptionsHtml = getWarehouseReturnSelectOptions(s.status)
            .map(function (optName) {
                const safeOpt = escapeWarehouseReturnHtml(optName);
                const selected = normalizeStatusRuleName(s.status).toLowerCase() === normalizeStatusRuleName(optName).toLowerCase()
                    ? ' selected'
                    : '';
                return '<option value="' + safeOpt + '"' + selected + '>' + safeOpt + '</option>';
            })
            .join('');
        
        return '<tr class="hover:bg-slate-50 ' + (isApproved ? 'bg-emerald-50/40' : '') + '">'
            + '<td class="p-2.5 font-bold whitespace-nowrap">' + safeCodeHtml + '</td>'
            + '<td class="p-2.5 whitespace-nowrap">' + escapeWarehouseReturnHtml(s.merchant || s.merchantName || '-') + '</td>'
            + '<td class="p-2.5">' + escapeWarehouseReturnHtml(customerLine) + '</td>'
            + '<td class="p-2.5 whitespace-nowrap">' + escapeWarehouseReturnHtml(s.courier || s.courierName || '-') + '</td>'
            + '<td class="p-2.5">' + escapeWarehouseReturnHtml(reasonLine) + '</td>'
            + '<td class="p-2.5 font-bold font-mono whitespace-nowrap">' + escapeWarehouseReturnHtml(s.cod || s.amount || 0) + '</td>'
            + '<td class="p-2.5 whitespace-nowrap">' + escapeWarehouseReturnHtml(formatDateTime(s.courierChangedAt || s.statusChangedAt || s.returnedAt)) + '</td>'
            + '<td class="p-2.5 font-bold whitespace-nowrap">' + escapeWarehouseReturnHtml(formatDateTime(s.warehouseApprovedAt || s.approvedAt)) + '</td>'
            + '<td class="p-2.5 whitespace-nowrap">' + escapeWarehouseReturnHtml(s.warehouseApprovedBy || s.approvedBy || '-') + '</td>'
            + '<td class="p-2.5 whitespace-nowrap">' + statusBadge + '</td>'
           + '<td class="p-2.5 whitespace-nowrap"><select onchange="changeWarehouseReturnStatus(\'' + safeCodeAttr + '\',this.value)" class="bg-slate-50 border rounded-lg text-xs px-2 py-1"><option value="">تغيير...</option>' + selectOptionsHtml + '</select></td>'
            + '<td class="p-2.5 text-center whitespace-nowrap">' + actionCell + '</td>'
            + '</tr>';
    }).join('') || '<tr><td colspan="12" class="p-4 text-center text-slate-400">مفيش مرتجعات بالفلتر ده</td></tr>';
}
window.renderWarehouseReturnsTable = renderWarehouseReturnsTable;



function refreshDistributionAndWarehouseUI() {
    const masterCb = document.getElementById('selectAllShipments');
    if (masterCb) masterCb.checked = false;

    if (typeof renderLogisticDistributionTable === 'function') {
        renderLogisticDistributionTable(); // ستستبعد تلقائياً الشحنات التي حالتها 'مع المندوب'
    }
    if (typeof renderWarehouseTables === 'function') {
        renderWarehouseTables();
    }
    if (typeof renderWarehouseReturnsTable === 'function') {
        renderWarehouseReturnsTable();
    }
    if (typeof renderWarehouseReturns === 'function') {
        renderWarehouseReturns();
    }
    if (typeof updateSelectionStats === 'function') {
        updateSelectionStats();
    }
}
window.refreshDistributionAndWarehouseUI = refreshDistributionAndWarehouseUI;

if (typeof bulkTransferToCourier === 'function') {
    window.bulkTransferToCourier = bulkTransferToCourier;
}

// ==========================================
// دالة جدول التوزيع والمخزن (مظبوطة 9 خانات)
// ==========================================
function getWarehouseCouriers() {
    let list = [];
    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    if (store) {
        if (Array.isArray(store.couriers)) list = list.concat(store.couriers);
        if (store.users && Array.isArray(store.users.couriers)) list = list.concat(store.users.couriers);
        if (Array.isArray(store.users)) {
            list = list.concat(store.users.filter(u => u && (u.role === 'courier' || u.type === 'courier')));
        }
    }
    const seen = new Set();
    return list.filter(c => {
        if (!c) return false;
        const key = String(c.id || c._id || c.username || c.name || '').trim();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}
window.getWarehouseCouriers = getWarehouseCouriers;

function getShipmentMerchantName(s) {
    if (!s) return '-';
    if (typeof s.merchant === 'object' && s.merchant) {
        return s.merchant.name || s.merchant.username || '-';
    }
    return s.merchant || s.store || s.merchantName || '-';
}
window.getShipmentMerchantName = getShipmentMerchantName;

function escapeHtmlText(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// دالة لتعبئة قائمة المناديب للتحويل الجماعي
function populateBulkCourierDropdown() {
    const bulkSelect = document.getElementById('bulkCourierSelect');
    if (!bulkSelect) return;

    const couriersList = getWarehouseCouriers();

    bulkSelect.innerHTML = `<option value="">اختر المندوب للتحويل الجماعي...</option>` +
        couriersList.map(c => {
            const labelName = c.name || c.username || '';
            const regionLabel = c.region || c.area || 'عام';
            const cityLabel = c.city || 'القاهرة';
            const phoneLabel = c.phone || '';
            return `<option value="${escapeHtmlText(labelName)}">${escapeHtmlText(labelName)} (${escapeHtmlText(regionLabel)} - ${escapeHtmlText(cityLabel)}) [${escapeHtmlText(phoneLabel)}]</option>`;
        }).join('');
}
window.populateBulkCourierDropdown = populateBulkCourierDropdown;

function getStatusRuleMeta(statusName, store) {
    const key = String(statusName || '').trim();
    if (!key) return null;

    if (typeof window.getStatusRule === 'function') {
        const rule = window.getStatusRule(key);
        if (rule && typeof rule === 'object') return rule;
    }

    const rulesSource =
        store?.statusRules ||
        window.appData?.statusRules ||
        (typeof statusRules !== 'undefined' ? statusRules : null);

    if (Array.isArray(rulesSource)) {
        return rulesSource.find(r => r && String(r.name || r.status || r.label || '').trim() === key) || null;
    }
    if (rulesSource && typeof rulesSource === 'object') {
        return rulesSource[key] || null;
    }
    return null;
}

function getEligibleDistributionShipments(allShipments, mode = 'distribution') {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const blockedCommon = new Set([
        'مرتجع',
        'رفض الاستلام',
        'ملغي',
        'تم التسليم',
        'مع المندوب',
        'with-courier',
        'جاري التوصيل'
    ]);

    return (Array.isArray(allShipments) ? allShipments : []).filter(s => {
        if (!s || s.isDeleted) return false;

        const st = String(s.status || '').trim();
        const rule = getStatusRuleMeta(st, store);

        // 1) لو الرول معرّفة صراحةً، احترم أعلامها أولاً
        if (rule) {
            if (rule.blockDistribution === true || rule.isFinal === true || rule.isTerminal === true) {
                return false;
            }
            if (rule.isReturn === true || rule.isCancelled === true || rule.isDelivered === true) {
                return false;
            }
            if (mode === 'distribution' && (rule.blockInDistribution === true || rule.requiresApproval === true)) {
                return false;
            }
            if (mode === 'warehouse' && rule.blockInWarehouse === true) {
                return false;
            }
        } else if (blockedCommon.has(st)) {
            // 2) fallback للحالات القديمة لو مفيش رول مسجلة لها
            return false;
        }

        if (mode === 'distribution') {
            if (!rule && st === 'تم الاعتماد') return false;
            if (s.courierAssigned || s.courier || s.deliveryAgent) return false;
        }

        return true;
    });
}

function renderShipmentsTableBody(tableBody, shipments, couriersList, mode) {
    const esc = (v) => (typeof escapeHtmlText === 'function' ? escapeHtmlText(v) : String(v ?? ''));

    if (!shipments.length) {
        const emptyText =
            mode === 'distribution'
                ? 'لا توجد شحنات متاحة في المخزون للتوزيع اللوجستي حالياً'
                : 'لا توجد شحنات متاحة في المخزن حالياً';
        tableBody.innerHTML = `<tr><td colspan="9" class="text-center py-6 text-slate-400 text-xs font-bold">${esc(emptyText)}</td></tr>`;

        const c0 = document.getElementById('statTotalCount');
        const a0 = document.getElementById('statTotalAmount');
        if (c0) c0.textContent = '0';
        if (a0) a0.textContent = '0 ج.م';

        if (typeof populateBulkCourierDropdown === 'function') populateBulkCourierDropdown();
        if (typeof updateSelectionStats === 'function') updateSelectionStats();
        return;
    }

    const checkboxClass = mode === 'warehouse'
        ? 'warehouse-checkbox shipment-row-checkbox'
        : 'shipment-row-checkbox';
    const checkboxHandler = mode === 'warehouse'
        ? 'updateSelectedWarehouseTotals()'
        : "if(typeof updateSelectionStats==='function')updateSelectionStats()";

    tableBody.innerHTML = shipments.map(s => {
        const sid = String(s.id || s._id || s.waybill || '');
        const waybill = s.waybill || s.code || s.id || s._id || '-';
        const addedTime = s.addedAt
            ? new Date(s.addedAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })
            : (s.date || 'اليوم');
        const addedByWho = s.addedBy || 'التاجر / الإدارة';
        const merchantName = typeof getShipmentMerchantName === 'function'
            ? getShipmentMerchantName(s)
            : (s.merchant?.name || s.merchant || s.store || '-');
        const detailedAddr = s.address || s.detailedAddress || s.newDetailedAddress || '-';
        const notesVal =
    s.originalNotes || s.remarks || s.description || s.product || s.note || '-';
        const mShipVal = s.mShip ?? s.shippingFee ?? s.shippingCost ?? s.merchantShipping ?? s.shipCost ?? 50;
        const amountVal = Number(s.amount ?? s.cod ?? s.cost ?? s.total ?? 0) || 0;

        const assignFn = mode === 'warehouse' && typeof assignSingleCourier === 'function'
            ? 'assignSingleCourier'
            : 'transferSingleShipment';

        return `
        <tr class="border-b border-slate-100 hover:bg-slate-50 transition text-xs">
            <td class="p-3 text-center">
                <input type="checkbox" class="${checkboxClass}" value="${esc(sid)}" onchange="${checkboxHandler}">
            </td>
            <td class="p-3 font-mono font-bold text-slate-800">
                ${esc(waybill)}
                <br><span class="text-[10px] text-slate-400">إضافة: ${esc(addedTime)}</span>
                <br><span class="text-[10px] text-indigo-600 font-semibold">بواسطة: ${esc(addedByWho)}</span>
            </td>
            <td class="p-3 font-bold text-slate-700">${esc(merchantName)}</td>
            <td class="p-3">
                <div class="font-bold text-slate-900">${esc(s.customer || s.customerName || s.recipientName || '-')}</div>
                <div class="text-[11px] text-slate-500">📞 ${esc(s.phone || s.customerPhone || '-')} | 📍 ${esc(s.city || s.governorate || 'القاهرة')}</div>
                <div class="text-[11px] text-slate-700 font-semibold">${esc(detailedAddr)}</div>
            </td>
            <td class="p-3 font-black text-emerald-600">${esc(amountVal)} ج.م</td>
            <td class="p-3 font-bold text-slate-700">${esc(mShipVal)} ج.م</td>
            <td class="p-3 max-w-[160px]">
                <div class="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1">${esc(notesVal)}</div>
            </td>
            <td class="p-3">
                <select id="courier-assign-${esc(sid)}" class="form-select courier-assign-select bg-slate-50 border border-slate-300 rounded-lg text-xs p-1.5 font-bold text-slate-700 w-full">
                    <option value="">اختر مندوب...</option>
                    ${couriersList.map(c => {
                        const cName = c.name || c.username || '';
                        const label = c.phone ? `${cName} (${c.phone})` : cName;
                        return `<option value="${esc(cName)}">${esc(label)}</option>`;
                    }).join('')}
                </select>
            </td>
            <td class="p-3 text-center">
                <button type="button" data-assign-sid="${esc(sid)}" data-assign-fn="${assignFn}" class="js-assign-courier-btn bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg font-bold text-[11px] transition shadow-sm">
                    إسناد
                </button>
            </td>
        </tr>`;
    }).join('');

    tableBody.querySelectorAll('.js-assign-courier-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const sid = btn.getAttribute('data-assign-sid');
            const fnName = btn.getAttribute('data-assign-fn');
            if (typeof window[fnName] === 'function') {
                window[fnName](sid);
            } else if (typeof transferSingleShipment === 'function') {
                transferSingleShipment(sid);
            }
        });
    });

    const totalAmt = shipments.reduce((sum, s) => sum + (Number(s.amount ?? s.cod ?? s.cost ?? s.total ?? 0) || 0), 0);
    const cEl = document.getElementById('statTotalCount');
    const aEl = document.getElementById('statTotalAmount');
    if (cEl) cEl.textContent = String(shipments.length);
    if (aEl) aEl.textContent = totalAmt.toLocaleString() + ' ج.م';

    if (typeof populateBulkCourierDropdown === 'function') {
        populateBulkCourierDropdown();
    } else {
        const bulkSelect = document.getElementById('bulkCourierSelect');
        if (bulkSelect) {
            bulkSelect.innerHTML =
                `<option value="">اختر المندوب للتحويل الجماعي...</option>` +
                couriersList.map(c => {
                    const cName = c.name || c.username || '';
                    return `<option value="${esc(cName)}">${esc(cName)} (${esc(c.phone || '')})</option>`;
                }).join('');
        }
    }

    if (typeof updateSelectionStats === 'function') updateSelectionStats();
}

function renderLogisticDistributionTable() {
    const tableBody = document.getElementById('logistic-distribution-table-body')
        || document.getElementById('logisticDistributionTableBody');
    if (!tableBody) return;

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const shipments = getEligibleDistributionShipments(store.shipments, 'distribution');
    const couriersList = typeof getWarehouseCouriers === 'function'
        ? getWarehouseCouriers()
        : (Array.isArray(store.couriers) ? store.couriers : []);

    renderShipmentsTableBody(tableBody, shipments, couriersList, 'distribution');
}

function renderWarehouseTables() {
    const tableBody = document.getElementById('logisticDistributionTableBody')
        || document.getElementById('logistic-distribution-table-body');
    if (!tableBody) return;

    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData || {});
    const rawShipments = Array.isArray(store.shipments) ? store.shipments : (window.allShipments || []);
    const shipments = getEligibleDistributionShipments(rawShipments, 'warehouse');
    const couriersList = typeof getWarehouseCouriers === 'function'
        ? getWarehouseCouriers()
        : (Array.isArray(store.couriers) ? store.couriers : []);

    renderShipmentsTableBody(tableBody, shipments, couriersList, 'warehouse');
}

window.renderLogisticDistributionTable = renderLogisticDistributionTable;
window.renderWarehouseTables = renderWarehouseTables;


// ==========================================
// دوال البحث والفلترة الذكية لشحنات المخزن
// ==========================================
function filterWarehouseShipments() {
    const searchEl = document.getElementById('warehouseSearchInput');
    const query = searchEl ? searchEl.value.toLowerCase().trim() : '';
    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    const shipments = (store && Array.isArray(store.shipments)) ? store.shipments : (window.allShipments || []);

    if (!shipments || shipments.length === 0) return;

    if (query === "") {
        renderWarehouseTables();
        return;
    }

    const filteredShipments = shipments.filter(s => {
        if (!s || s.isDeleted) return false;
        const st = String(s.status || '').trim();
        if (st === 'مع المندوب' || st === 'with-courier' || st === 'جاري التوصيل' || st === 'تم التسليم') return false;
        if (st === 'مرتجع' || st === 'رفض الاستلام' || st === 'ملغي') return false;

        const merchantName = getShipmentMerchantName(s);
        const id = String(s.id || s._id || s.waybill || '').toLowerCase();
        const merchant = String(merchantName).toLowerCase();
        const customer = String(s.customer || s.customerName || s.recipientName || '').toLowerCase();
        const city = String(s.city || '').toLowerCase();
        const phone = String(s.phone || s.customerPhone || '').toLowerCase();
        const address = String(s.address || s.region || '').toLowerCase();
        const amount = String(s.amount || s.cod || s.cost || s.total || '').toLowerCase();

        return id.includes(query) ||
            merchant.includes(query) ||
            customer.includes(query) ||
            city.includes(query) ||
            phone.includes(query) ||
            address.includes(query) ||
            amount.includes(query);
    });

    renderFilteredWarehouseTable(filteredShipments);
}
window.filterWarehouseShipments = filterWarehouseShipments;

function renderFilteredWarehouseTable(shipmentsToRender) {
    const upperTableBody = document.getElementById('logisticDistributionTableBody') ||
        document.getElementById('warehouseDistributionTableBody');

    if (!upperTableBody) return;

    const couriersList = getWarehouseCouriers();

    if (!Array.isArray(shipmentsToRender) || shipmentsToRender.length === 0) {
        upperTableBody.innerHTML = `<tr><td colspan="9" class="text-center py-6 text-slate-400 text-xs font-bold">لا توجد نتائج مطابقة للبحث</td></tr>`;
        const c0 = document.getElementById('statTotalCount'); if (c0) c0.textContent = '0';
        const a0 = document.getElementById('statTotalAmount'); if (a0) a0.textContent = '0 ج.م';
        return;
    }

    upperTableBody.innerHTML = shipmentsToRender.map((s) => {
        const sid = s.id || s._id || s.waybill;
        const waybill = s.waybill || s.code || s.id || s._id || '-';
        const addedTime = s.addedAt ? new Date(s.addedAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' }) : (s.date || 'اليوم');
        const addedByWho = s.addedBy || 'التاجر / الإدارة';
        const merchantName = getShipmentMerchantName(s);
        const detailedAddr = s.address || s.detailedAddress || s.newDetailedAddress || '-';
        const notesVal = s.notes || s.note || s.remarks || '-';
        const mShipVal = s.mShip ?? s.shippingFee ?? s.shippingCost ?? 50;
        const amountVal = s.amount || s.cod || s.cost || s.total || 0;

        return `
        <tr class="border-b border-slate-100 hover:bg-slate-50 transition text-xs">
            <td class="p-3 text-center"><input type="checkbox" class="warehouse-checkbox shipment-row-checkbox" value="${escapeHtmlText(sid)}" onchange="updateSelectedWarehouseTotals()"></td>
            <td class="p-3 font-mono font-bold text-slate-800">${escapeHtmlText(waybill)}<br><span class="text-[10px] text-slate-400">إضافة: ${escapeHtmlText(addedTime)}</span><br><span class="text-[10px] text-indigo-600 font-semibold">بواسطة: ${escapeHtmlText(addedByWho)}</span></td>
            <td class="p-3 font-bold text-slate-700">${escapeHtmlText(merchantName)}</td>
            <td class="p-3">
                <div class="font-bold text-slate-800">${escapeHtmlText(s.customer || s.customerName || s.recipientName || '-')}</div>
                <div class="text-[11px] text-slate-500">📞 ${escapeHtmlText(s.phone || s.customerPhone || '-')} | 📍 ${escapeHtmlText(s.city || 'القاهرة')}</div>
                <div class="text-[11px] text-slate-700 font-semibold">${escapeHtmlText(detailedAddr)}</div>
            </td>
            <td class="p-3 font-black text-emerald-600">${escapeHtmlText(amountVal)} ج.م</td>
            <td class="p-3 font-bold text-slate-700">${escapeHtmlText(mShipVal)} ج.م</td>
            <td class="p-3 max-w-[160px]"><div class="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1">${escapeHtmlText(notesVal)}</div></td>
            <td class="p-3">
                <select class="form-select border border-slate-300 rounded-lg p-1.5 text-xs courier-assign-select w-full" id="courier-assign-${escapeHtmlText(sid)}">
                    <option value="">اختر مندوب...</option>
                    ${couriersList.map(c => {
                        const cName = c.name || c.username || '';
                        return `<option value="${escapeHtmlText(cName)}">${escapeHtmlText(cName)} (${escapeHtmlText(c.phone || '')})</option>`;
                    }).join('')}
                </select>
            </td>
            <td class="p-3 text-center">
                <button type="button" onclick="assignSingleCourier('${escapeHtmlText(sid)}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-sm">إسناد</button>
            </td>
        </tr>
    `;
    }).join('');

    const statTotalCount = document.getElementById('statTotalCount');
    if (statTotalCount) statTotalCount.textContent = shipmentsToRender.length;

    const statTotalAmount = document.getElementById('statTotalAmount');
    if (statTotalAmount) {
        const totalAmt = shipmentsToRender.reduce((sum, s) => sum + (Number(s.amount || s.cod || s.cost || s.total) || 0), 0);
        statTotalAmount.textContent = totalAmt.toLocaleString() + ' ج.م';
    }
}
window.renderFilteredWarehouseTable = renderFilteredWarehouseTable;

// ==========================================
// دالة حساب المجاميع عند اختيار الشحنات في جدول التوزيع
// ==========================================
function updateSelectedWarehouseTotals() {
    try {
        const checkboxes = document.querySelectorAll('.warehouse-checkbox:checked');
        const totalCount = checkboxes.length;
        let totalAmount = 0;

        checkboxes.forEach(cb => {
            const row = cb.closest('tr');
            if (row) {
                const amountCell = row.querySelector('.text-emerald-600');
                if (amountCell) {
                    const val = parseFloat(amountCell.textContent.replace(/[^0-9.]/g, '')) || 0;
                    totalAmount += val;
                }
            }
        });

        const countEl = document.getElementById('selectedShipmentsCount');
        const amountEl = document.getElementById('selectedShipmentsAmount');
        if (countEl) countEl.textContent = totalCount;
        if (amountEl) amountEl.textContent = totalAmount.toLocaleString() + ' ج.م';
    } catch (e) {
        console.error("Error in updateSelectedWarehouseTotals:", e);
    }
}
window.updateSelectedWarehouseTotals = updateSelectedWarehouseTotals;

// ==========================================
// منظومة تتبع مواقع المناديب الحية (دمج كامل ومصحح)
// ==========================================
window.courierMarkers = window.courierMarkers || {};
const courierMarkers = window.courierMarkers;

let pollingInterval = null;
const POLLING_DELAY = typeof window.POLLING_DELAY === 'number' ? window.POLLING_DELAY : 10000;
window.POLLING_DELAY = POLLING_DELAY;

let isFetchingCouriersLocations = false;

function getCouriersLocationsUrl() {
    const base =
        typeof API_BASE_URL !== 'undefined' && API_BASE_URL
            ? String(API_BASE_URL).trim().replace(/\/+$/, '')
            : 'https://safira-logistic.vercel.app/api';

    return base.endsWith('/api')
        ? `${base}/couriers?action=locations`
        : `${base}/api/couriers?action=locations`;
}

// 1. دالة تهيئة الخريطة (تُستدعى عند فتح تبويب الخريطة لأول مرة)
function initLiveCouriersTrackingMap() {
    const mapContainer = document.getElementById('liveCouriersMap');
    if (!mapContainer || typeof L === 'undefined') return;

    if (!window.liveMapInstance) {
        window.liveMapInstance = L.map('liveCouriersMap').setView([30.0444, 31.2357], 11);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; Safira Logistics'
        }).addTo(window.liveMapInstance);
    } else {
        setTimeout(() => {
            try {
                window.liveMapInstance.invalidateSize();
            } catch (e) {}
        }, 150);
    }

    startSmartPolling();
}

// 2. دالة تحديث ماركرز المناديب على الخريطة دون إعادة رسمها (تمنع الوميض)
function updateCouriersMapMarkers(couriersLocations) {
    if (!window.liveMapInstance || typeof L === 'undefined') return;

    const list = Array.isArray(couriersLocations)
        ? couriersLocations
        : Array.isArray(couriersLocations?.couriers)
        ? couriersLocations.couriers
        : Array.isArray(couriersLocations?.data)
        ? couriersLocations.data
        : [];

    const activeCourierIds = new Set();

    list.forEach(c => {
        if (!c) return;

        const rawId = c._id || c.id || c.courierId;
        const lat = Number(c.lat ?? c.location?.lat);
        const lng = Number(c.lng ?? c.location?.lng);

        if (!rawId || !Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const courierId = String(rawId);
        activeCourierIds.add(courierId);

        const courierName = c.courierName || c.name || 'مندوب';
        const phone = c.phone || 'غير مسجل';
        const updatedText = c.updatedAt
            ? new Date(c.updatedAt).toLocaleTimeString('ar-EG')
            : 'الآن';

        const popupContent = `
            <div class="text-xs font-bold">
                <i class="fa-solid fa-motorcycle text-safira-600"></i> المندوب: ${escapeHtmlText(courierName)}<br>
                📞 هاتف: ${escapeHtmlText(phone)}<br>
                ⏱️ آخر تحديث: ${escapeHtmlText(updatedText)}
            </div>
        `;

        if (courierMarkers[courierId]) {
            courierMarkers[courierId].setLatLng([lat, lng]);
            courierMarkers[courierId].setPopupContent(popupContent);
        } else {
            const marker = L.marker([lat, lng]).bindPopup(popupContent);
            marker.addTo(window.liveMapInstance);
            courierMarkers[courierId] = marker;
        }
    });

    Object.keys(courierMarkers).forEach(courierId => {
        if (!activeCourierIds.has(courierId)) {
            try {
                window.liveMapInstance.removeLayer(courierMarkers[courierId]);
            } catch (e) {}
            delete courierMarkers[courierId];
        }
    });
}

// 3. دالة جلب بيانات المناديب من الـ API بذكاء
async function fetchCouriersLocationsSmart() {
    if (document.hidden || !document.getElementById('liveCouriersMap')) {
        return;
    }

    if (isFetchingCouriersLocations) {
        return;
    }
    isFetchingCouriersLocations = true;

    try {
        const response = await fetch(getCouriersLocationsUrl(), { cache: 'no-store' });
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const couriers = await response.json();
        updateCouriersMapMarkers(couriers);
    } catch (error) {
        console.error("خطأ في جلب مواقع المناديب الحية:", error);
    } finally {
        isFetchingCouriersLocations = false;
        if (!document.hidden && document.getElementById('liveCouriersMap')) {
            if (pollingInterval) clearTimeout(pollingInterval);
            pollingInterval = setTimeout(fetchCouriersLocationsSmart, POLLING_DELAY);
        }
    }
}

// 4. إدارة التحديث الذكي (بدء وإيقاف)
function startSmartPolling() {
    if (pollingInterval) clearTimeout(pollingInterval);
    fetchCouriersLocationsSmart();
}

function stopSmartPolling() {
    if (pollingInterval) {
        clearTimeout(pollingInterval);
        pollingInterval = null;
    }
}

// 5. الاستماع لتغير حالة رؤية التبويب (Page Visibility API)
if (!window.__safiraVisibilityChangeBound) {
    window.__safiraVisibilityChangeBound = true;
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            stopSmartPolling();
        } else if (document.getElementById('liveCouriersMap')) {
            startSmartPolling();
        }
    });
}

// ربط الدوال بالنافذة لضمان استدعائها من الواجهة
window.initLiveCouriersTrackingMap = initLiveCouriersTrackingMap;
window.updateCouriersMapMarkers = updateCouriersMapMarkers;
window.fetchCouriersLocationsSmart = fetchCouriersLocationsSmart;
window.startSmartPolling = startSmartPolling;
window.stopSmartPolling = stopSmartPolling;


function getSafeApiBaseUrl() {
    if (typeof API_BASE_URL !== 'undefined' && API_BASE_URL) {
        return String(API_BASE_URL).replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined' && (window.API_URL || window.API_BASE_URL)) {
        return String(window.API_URL || window.API_BASE_URL).replace(/\/+$/, '');
    }
    return 'https://safira-logistic.vercel.app/api';
}

function escapeSafeText(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function notifySafira(message, type = 'info') {
    if (typeof showNotification === 'function') {
        showNotification(message, type);
    } else if (type === 'error') {
        alert(message);
    }
}

// دالة لحساب المبلغ النهائي المطلوب تحصيله من العميل بناءً على نوع التاجر
function calculateFinalShipmentAmount(shipment, merchantData) {
    if (!shipment) return 0;

    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    const baseAmount = Number(shipment.amount ?? shipment.cod ?? shipment.cost ?? shipment.total ?? 0) || 0;

    let merchant = merchantData;
    if (!merchant && store && Array.isArray(store.merchants)) {
        const merchantName = (typeof shipment.merchant === 'object' && shipment.merchant)
            ? (shipment.merchant.name || shipment.merchant.username)
            : shipment.merchant;

        merchant = store.merchants.find(
            m => m && String(m.name || m.username || '').trim() === String(merchantName || '').trim()
        );
    }

    if (merchant && merchant.shippingType === 'exclusive') {
        const computedRates = (typeof getRatesForLocation === 'function')
            ? getRatesForLocation(shipment.city, shipment.region || shipment.address)
            : { merchantPrice: 100 };

        const shippingFee = Number(
            computedRates.merchantPrice ??
            shipment.mShip ??
            shipment.shippingFee ??
            shipment.shippingCost ??
            100
        ) || 0;

        return baseAmount + shippingFee;
    }

    return baseAmount;
}
window.calculateFinalShipmentAmount = calculateFinalShipmentAmount;

// ==========================================
// 3. دالة اعتماد واستلام الشحنة في المخزن
// ==========================================
async function approveWarehouseDelivery(id) {
    try {
        const apiBase = getSafeApiBaseUrl();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/shipments-status` : `${apiBase}/api/shipments-status`;
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: id, status: 'جاري التوصيل', warehouseReceived: true })
        });
        if (response.ok) {
            notifySafira("تم اعتماد استلام الشحنة سحابياً", "success");
            if (typeof loadCloudData === 'function') loadCloudData();
        } else {
            notifySafira("فشل تحديث حالة الشحنة", "error");
        }
    } catch (e) {
        notifySafira("حدث خطأ في الاتصال بالباك إيند", "error");
    }
}
window.approveWarehouseDelivery = approveWarehouseDelivery;

function openEditShipmentModal(shipmentId) {
    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    const shipmentsList = Array.isArray(store?.shipments) ? store.shipments : [];
    const shipment = shipmentsList.find(s => s && (String(s.id || s._id) === String(shipmentId) || String(s.code) === String(shipmentId)));
    if (!shipment) return;

    const idInput = document.getElementById('editShipmentId');
    if (idInput) idInput.value = shipment.id || shipment._id || shipmentId;
    window.currentEditingShipmentId = shipment.id || shipment._id || shipmentId;

    const nameEl = document.getElementById('editCustomerName');
    const phoneEl = document.getElementById('editPhone');
    const codEl = document.getElementById('editCOD');
    const cityEl = document.getElementById('editCity');
    const regionEl = document.getElementById('editRegion');
    const shipEl = document.getElementById('editShippingFee');
    const addrEl = document.getElementById('editAddress');
    const notesEl = document.getElementById('editNotes');

    if (nameEl) nameEl.value = shipment.customer || shipment.recipientName || '';
    if (phoneEl) phoneEl.value = shipment.phone || shipment.customerPhone || '';
    if (codEl) codEl.value = shipment.cod || shipment.amount || shipment.cost || shipment.total || 0;
    if (cityEl) cityEl.value = shipment.city || 'القاهرة';
    if (regionEl) regionEl.value = shipment.region || '';
    if (shipEl) shipEl.value = shipment.shippingFee || shipment.mShip || 0;
    if (addrEl) addrEl.value = shipment.address || '';
    if (notesEl) notesEl.value = shipment.notes || shipment.note || shipment.remarks || '';

    const modal = document.getElementById('editShipmentModal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}
window.openEditShipmentModal = openEditShipmentModal;

function closeEditShipmentModal() {
    const m = document.getElementById('editShipmentModal');
    if (m) {
        m.classList.add('hidden');
        m.style.display = 'none';
    }
}
window.closeEditShipmentModal = closeEditShipmentModal;

let isSavingShipment = false;

async function handleSaveShipment(event) {
    if (event && typeof event.preventDefault === 'function') {
        event.preventDefault();
    }

    if (isSavingShipment) return;
    isSavingShipment = true;

    try {
        const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
        if (store && !Array.isArray(store.shipments)) store.shipments = [];

        const id = document.getElementById('editShipmentId')?.value || window.currentEditingShipmentId;
        if (!id) {
            alert("مش لاقي رقم الشحنة");
            return;
        }

        const old = (store?.shipments || []).find(s => s && (String(s.id || s._id) === String(id) || String(s.code) === String(id))) || {};

        const name = document.getElementById('editCustomerName')?.value.trim() || '';
        const phone = document.getElementById('editPhone')?.value.trim() || '';
        const cod = Number(document.getElementById('editCOD')?.value || 0);
        const shippingFee = Number(document.getElementById('editShippingFee')?.value || 0);
        const notes = document.getElementById('editNotes')?.value.trim() || '';
        const city = document.getElementById('editCity')?.value.trim() || '';
        const region = document.getElementById('editRegion')?.value.trim() || '';
        const address = document.getElementById('editAddress')?.value.trim() || '';
        const actor = (typeof currentUser !== 'undefined' && currentUser?.name) ? currentUser.name : 'الإدارة';

        const updatedData = {
            customer: name,
            customerName: name,
            recipientName: name,
            phone: phone,
            customerPhone: phone,
            amount: cod,
            cod: cod,
            cost: cod,
            total: cod,
            price: cod,
            city: city,
            region: region,
            address: address,
            shippingFee: shippingFee,
            mShip: shippingFee,
            cShip: old.cShip ?? 0,
            notes: notes,
            note: notes,
            remarks: notes,
            courier: old.courier || '',
            status: old.status || '',
            merchant: old.merchant || '',
            waybill: old.waybill || '',
            lastModifiedBy: actor,
            lastModifiedAt: new Date().toISOString()
        };

        const apiBase = getSafeApiBaseUrl();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/shipments` : `${apiBase}/api/shipments`;

        const response = await fetch(`${endpoint}?id=` + encodeURIComponent(id), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: id, _id: id, code: id, ...updatedData })
        });
        const rawText = await response.text().catch(() => '');
        let result = {};
        try {
            result = rawText ? JSON.parse(rawText) : {};
        } catch (e) {
            result = { message: rawText };
        }

        if (response.ok) {
            const s = (store?.shipments || []).find(x => x && (String(x.id || x._id) === String(id) || String(x.code) === String(id)));
            if (s) {
                Object.assign(s, updatedData);
                if (typeof appendShipmentLifecycleEvent === 'function') {
                    appendShipmentLifecycleEvent(s, 'edited', actor);
                }
            }
            if (store && typeof saveData === 'function') await saveData(store);
            alert("تم تعديل بيانات الشحنة بنجاح");
            closeEditShipmentModal();
            window.currentEditingShipmentId = null;
            if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
            if (typeof renderWarehouseTables === 'function') renderWarehouseTables();
        } else {
            alert("حدث خطأ أثناء التعديل: " + (result.message || ""));
        }
    } catch (err) {
        console.error(err);
        alert("فشل الاتصال بالسيرفر أثناء تعديل الشحنة");
    } finally {
        isSavingShipment = false;
    }
}
window.handleSaveShipment = handleSaveShipment;

function renderPendingApproval() {
    const tbody = document.getElementById('warehouseDeliveryTable');
    if (!tbody) return;
    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    const all = Array.isArray(store?.shipments) ? store.shipments : [];
    const pending = all.filter(s => {
        if (!s || s.isDeleted) return false;
        const st = String(s.status || '').trim();
        if (s.courierAssigned || s.courier || s.deliveryAgent) return false;
        if (st === 'مع المندوب' || st === 'جاري التوصيل' || st === 'تم التسليم' || st === 'تم الاعتماد' || st === 'بانتظار التوزيع') return false;
        if (st === 'مرتجع' || st === 'رفض الاستلام' || st === 'ملغي') return false;
        return true;
    });
    if (pending.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center py-6 text-slate-400 text-xs font-bold">لا توجد شحنات بانتظار الاعتماد</td></tr>`;
        return;
    }
    tbody.innerHTML = pending.map(s => {
        const sid = s.id || s._id || s.waybill;
        return `<tr class="border-b"><td class="p-2.5 font-bold">${escapeSafeText(s.waybill || sid)}</td><td class="p-2.5">${escapeSafeText(s.customer || '-')} - ${escapeSafeText(s.city || s.governorate || '')}</td><td class="p-2.5 font-black text-emerald-600">${escapeSafeText(s.amount || s.cod || 0)} ج.م</td><td class="p-2.5 text-center"><button type="button" onclick="approveWarehouseShipment('${escapeSafeText(sid)}')" class="bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold">اعتماد الاستلام</button></td></tr>`;
    }).join('');
}
window.renderPendingApproval = renderPendingApproval;

async function approveWarehouseShipment(id) {
    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    const s = (store?.shipments || []).find(x => x && String(x.id || x._id || x.waybill) === String(id));
    if (!s) return;
    const actor = (typeof currentUser !== 'undefined' && currentUser?.name) ? currentUser.name : 'الإدارة';
    s.status = 'بانتظار التوزيع';
    s.warehouseReceived = true;
    s.warehouseApproved = true;
    s.warehouseApprovedAt = new Date().toISOString();
    s.warehouseApprovedBy = actor;

    if (typeof appendShipmentLifecycleEvent === 'function') {
        appendShipmentLifecycleEvent(s, 'warehouse_approved', actor);
    }

    renderPendingApproval();
    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();
    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
    notifySafira("تم اعتماد استلام الشحنة", "success");

    try {
        const apiBase = getSafeApiBaseUrl();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/shipments` : `${apiBase}/api/shipments`;
        const token = localStorage.getItem('token') || localStorage.getItem('authToken') || '';
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;

        await fetch(endpoint, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ id: id, _id: id, status: 'بانتظار التوزيع' })
        });
        if (store && typeof saveData === 'function') {
            await saveData(store);
        }
    } catch (e) {
        console.error("Approve error:", e);
    }
}
window.approveWarehouseShipment = approveWarehouseShipment;

async function approveReturn(id) {
    try {
        const apiBase = getSafeApiBaseUrl();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/order-status` : `${apiBase}/api/order-status`;
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: id, status: 'مرتجع', returnRequested: false })
        });
        if (res.ok) {
            notifySafira("تم اعتماد مرتجع الشحنة بنجاح", "success");
            if (typeof loadCloudData === 'function') loadCloudData();
        } else {
            notifySafira("فشل اعتماد المرتجع", "error");
        }
    } catch (e) {
        notifySafira("حدث خطأ في الاتصال", "error");
    }
}
window.approveReturn = approveReturn;

function normalizePhoneKey(phone) {
    let digits = String(phone || '').replace(/\D+/g, '');
    if (digits.startsWith('20') && digits.length > 10) {
        digits = digits.slice(2);
    } else if (digits.startsWith('0') && digits.length === 11) {
        digits = digits.slice(1);
    }
    return digits;
}
window.normalizePhoneKey = normalizePhoneKey;

function getShipmentCustomerName(s) {
    return s?.customer || s?.recipientName || s?.customerName || 'عميل بدون اسم';
}

function getShipmentPhone(s) {
    return s?.phone || s?.customerPhone || s?.recipientPhone || '';
}

function getShipmentKey(s, idx = 0) {
    return String(s?.id || s?._id || `shipment-${idx}`);
}

function renderCustomersList() {
    const container = document.getElementById('customersListContainer');
    if (!container) return;

    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    const shipments = Array.isArray(store?.shipments) ? store.shipments : [];

    const customers = shipments.map((s, idx) => {
        const rawPhone = getShipmentPhone(s);
        const shipmentKey = getShipmentKey(s, idx);
        return {
            shipmentKey,
            name: getShipmentCustomerName(s),
            phone: rawPhone || 'غير مسجل',
            city: s?.city || 'غير محدد',
            status: s?.status || ''
        };
    });

    const badge = document.getElementById('customerCountBadge');
    if (badge) badge.innerText = customers.length;

    if (customers.length === 0) {
        container.innerHTML = `<p class="text-slate-400 text-center py-4">لا يوجد عملاء متاحين حالياً</p>`;
        return;
    }

    container.innerHTML = customers.map(c => `
        <div onclick="selectCustomerForChat('${escapeSafeText(c.shipmentKey)}')" class="p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 transition cursor-pointer flex justify-between items-center">
            <div>
                <div class="font-bold text-slate-800 text-xs flex items-center gap-2">
                    <span>${escapeSafeText(c.name)}</span>
                    <span class="px-1.5 py-0.5 text-[10px] rounded-md bg-slate-100 text-slate-600 font-mono">#${escapeSafeText(c.shipmentKey)}</span>
                </div>
                <p class="text-[10px] text-slate-500 font-mono">${escapeSafeText(c.phone)} | ${escapeSafeText(c.city)}</p>
            </div>
            <i class="fa-solid fa-chevron-left text-xs text-slate-400"></i>
        </div>
    `).join('');
}
window.renderCustomersList = renderCustomersList;

function selectCustomerForChat(shipmentOrPhoneKey) {
    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    if (!store) return;
    const shipments = Array.isArray(store.shipments) ? store.shipments : [];
    const keyStr = String(shipmentOrPhoneKey || '');
    const targetPhoneKey = normalizePhoneKey(keyStr);

    let s = shipments.find((x, idx) => getShipmentKey(x, idx) === keyStr);
    if (!s) {
        const matchingByPhone = shipments.filter(x => {
            const p = getShipmentPhone(x);
            return p === keyStr || (targetPhoneKey && normalizePhoneKey(p) === targetPhoneKey);
        });
        s = matchingByPhone[matchingByPhone.length - 1];
    }
    if (!s) return;

    const sIdx = shipments.indexOf(s);
    const shipmentCode = getShipmentKey(s, sIdx >= 0 ? sIdx : 0);
    const displayPhone = getShipmentPhone(s) || 'غير مسجل';
    const customerName = getShipmentCustomerName(s);
    const shipmentAmount = s.amount ?? s.cost ?? 0;

    window.activeChatCustomerId = shipmentCode;
    if (typeof activeChatCustomerId !== 'undefined') {
        activeChatCustomerId = shipmentCode;
    }

    const initialEl = document.getElementById('activeCustomerInitial');
    const nameEl = document.getElementById('activeCustomerName');
    const phoneEl = document.getElementById('activeCustomerPhone');
    const waContainer = document.getElementById('whatsappActionContainer');
    const msgInput = document.getElementById('chatMessageInput');
    const sendBtn = document.getElementById('sendChatBtn');
    const chatArea = document.getElementById('chatMessagesArea');

    if (initialEl) initialEl.innerText = customerName.charAt(0) || "C";
    if (nameEl) nameEl.innerText = `${customerName} (#${shipmentCode})`;
    if (phoneEl) phoneEl.innerText = "رقم الهاتف: " + displayPhone + " | محافظة: " + (s.city || "-");
    if (waContainer) waContainer.classList.remove('hidden');
    if (msgInput) msgInput.disabled = false;
    if (sendBtn) sendBtn.disabled = false;

    if (!chatArea) return;
    chatArea.className = "flex-grow overflow-y-auto p-4 space-y-3 flex flex-col items-start text-xs bg-white rounded-xl border";

    store.chatMessages = store.chatMessages || {};
    const msgs = store.chatMessages[shipmentCode] || [
        {
            sender: 'system',
            text: `مرحباً بك أ/ ${customerName}، شحنتك رقم #${shipmentCode} بمبلغ ${shipmentAmount} ج.م جاري توصيلها إليك بواسطة سفيرة للخدمات اللوجستية.`
        }
    ];

    chatArea.innerHTML = msgs.map(m => `
        <div class="p-3 rounded-2xl max-w-[80%] ${m.sender === 'owner' ? 'bg-safira-600 text-white mr-auto rounded-bl-none' : 'bg-slate-100 text-slate-800 ml-auto rounded-br-none'}">
            ${escapeSafeText(m.text)}
        </div>
    `).join('');
    chatArea.scrollTop = chatArea.scrollHeight;
}
window.selectCustomerForChat = selectCustomerForChat;

function sendChatMessage() {
    const input = document.getElementById('chatMessageInput');
    const txt = input ? input.value.trim() : '';
    const currentId = (typeof activeChatCustomerId !== 'undefined' && activeChatCustomerId) ? activeChatCustomerId : window.activeChatCustomerId;
    if (!txt || !currentId) return;

    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    if (!store) return;

    store.chatMessages = store.chatMessages || {};
    if (!store.chatMessages[currentId]) {
        store.chatMessages[currentId] = [];
    }
    store.chatMessages[currentId].push({ sender: 'owner', text: txt });
    input.value = "";
    selectCustomerForChat(currentId);
}
window.sendChatMessage = sendChatMessage;

function sendWhatsAppMessage() {
    const currentId = (typeof activeChatCustomerId !== 'undefined' && activeChatCustomerId) ? activeChatCustomerId : window.activeChatCustomerId;
    if (!currentId) return;
    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    const shipments = Array.isArray(store?.shipments) ? store.shipments : [];
    const keyStr = String(currentId);
    const s = shipments.find((x, idx) => getShipmentKey(x, idx) === keyStr);
    if (!s) return;

    const sIdx = shipments.indexOf(s);
    const customerName = getShipmentCustomerName(s);
    const shipmentCode = getShipmentKey(s, sIdx >= 0 ? sIdx : 0);
    const shipmentAmount = s.amount ?? s.cost ?? 0;
    const rawPhone = getShipmentPhone(s).replace(/\D+/g, '');
    const waPhone = rawPhone.startsWith('20') ? rawPhone : `2${rawPhone.replace(/^0/, '')}`;

    const msg = `مرحباً أ/ ${customerName}، معك شركة سفيرة للشحن. تفاصيل شحنتك رقم #${shipmentCode}: المبلغ المطلوب ${shipmentAmount} ج.م، العنوان: ${s.city || ''} - ${s.address || s.region || ''}. شكرا لتعاملكم معنا!`;
    const url = `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
}
window.sendWhatsAppMessage = sendWhatsAppMessage;

// دالة شاملة لتعديل وحفظ بيانات الشحنة
async function saveEditedShipment(shipmentId) {
    const customerInput = document.getElementById('editCustomerName') || document.getElementById('editCustomer');
    const phoneInput = document.getElementById('editCustomerPhone') || document.getElementById('editPhone');
    const cityInput = document.getElementById('editCity');
    const regionInput = document.getElementById('editRegion') || document.getElementById('editAddress');
    const amountInput = document.getElementById('editAmount') || document.getElementById('editCost');
    const actor = (typeof currentUser !== 'undefined' && currentUser?.name) ? currentUser.name : 'الإدارة';

    const updatedData = {
        customer: customerInput ? customerInput.value : '',
        phone: phoneInput ? phoneInput.value : '',
        customerPhone: phoneInput ? phoneInput.value : '',
        city: cityInput ? cityInput.value : 'القاهرة',
        region: regionInput ? regionInput.value : '',
        address: regionInput ? regionInput.value : '',
        amount: amountInput ? amountInput.value : 0,
        cost: amountInput ? amountInput.value : 0,
        lastModifiedBy: actor,
        lastModifiedAt: new Date().toISOString()
    };

    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    if (store && Array.isArray(store.shipments)) {
        const shipment = store.shipments.find(s => s && String(s.id || s._id) === String(shipmentId));
        if (shipment) {
            Object.assign(shipment, updatedData);
            if (typeof appendShipmentLifecycleEvent === 'function') {
                appendShipmentLifecycleEvent(shipment, 'edited', actor);
            }
        }
        if (typeof saveData === 'function') {
            try { await saveData(store); } catch (e) {}
        }
    }

    const apiBase = getSafeApiBaseUrl();
    const endpoint = apiBase.endsWith('/api') ? `${apiBase}/shipments/${encodeURIComponent(shipmentId)}` : `${apiBase}/api/shipments/${encodeURIComponent(shipmentId)}`;
    fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedData)
    }).catch(err => console.log("Cloud sync note:", err));

    const modal = document.getElementById('editShipmentModal') || document.querySelector('.edit-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }

    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();
    if (typeof filterWarehouseShipments === 'function') filterWarehouseShipments();

    alert('تم تعديل بيانات الشحنة بنجاح');
}
window.saveEditedShipment = saveEditedShipment;

// ==========================================
// 8. إدارة التجار (Merchants) وجداولهم وسحبهم من MongoDB
// ==========================================
async function loadMerchantsTable() {
    try {
        const apiBase = getSafeApiBaseUrl();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/merchants` : `${apiBase}/api/merchants`;
        const response = await fetch(endpoint, { cache: 'no-store' });
        if (!response.ok) return;
        const merchants = await response.json();
        const list = Array.isArray(merchants) ? merchants : (Array.isArray(merchants?.data) ? merchants.data : []);

        const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
        if (store) {
            store.merchants = list;
            if (store.users && typeof store.users === 'object') store.users.merchants = list;
        }

        const tbody = document.querySelector('#merchantsTableBody') || document.querySelector('#merchants-table');
        if (!tbody) return;

        tbody.innerHTML = list.map((m, index) => `
            <tr>
                <td class="p-3">${index + 1}</td>
                <td class="p-3 font-bold">${escapeSafeText(m.name || m.merchantName || m.storeName || 'غير محدد')}</td>
                <td class="p-3">${escapeSafeText(m.phone || '')}</td>
                <td class="p-3">${escapeSafeText(m.address || m.username || '')}</td>
                <td class="p-3 text-center">
                    <button type="button" class="text-rose-600 hover:text-rose-800 font-bold" onclick="deleteMerchant('${escapeSafeText(m._id || m.id)}')"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>
        `).join('') || `<tr><td colspan="5" class="text-center py-4 text-slate-400">لا توجد تجار مسجلين</td></tr>`;

        console.log("تم تحديث وعرض جدول التجار بنجاح 🚀");
    } catch (err) {
        console.error("Error loading merchants table:", err);
    }
}
window.loadMerchantsTable = loadMerchantsTable;

function getReturnsStore() {
    if (typeof window !== 'undefined' && window.appData) return window.appData;
    if (typeof appData !== 'undefined' && appData) return appData;
    return { shipments: [], merchants: [], returnLogs: [] };
}

function escapeReturnHtml(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeJsSingleArg(val) {
    return String(val ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n');
}

function notifyReturnAction(msg, type = 'info') {
    if (typeof showNotification === 'function') {
        showNotification(msg, type);
    }
}

function renderMerchantsSection() {
    const store = getReturnsStore();
    const gridContainer = document.getElementById('merchantsGridContainer');
    if (!gridContainer) return;

    const registeredMerchants = Array.isArray(store.merchants) ? store.merchants : [];
    const shipments = Array.isArray(store.shipments) ? store.shipments : [];
    const externalMerchantsMap = {};

    shipments.forEach(s => {
        if (!s || s.isDeleted) return;
        const rawMerchant = typeof s.merchant === 'object' && s.merchant
            ? (s.merchant.name || s.merchant.username)
            : s.merchant;
        const mName = s.customMerchant || rawMerchant;

        if (mName && !registeredMerchants.some(m => m && m.name === mName)) {
            if (!externalMerchantsMap[mName]) {
                externalMerchantsMap[mName] = {
                    name: mName,
                    isUnregistered: true,
                    totalShipments: 0
                };
            }
            externalMerchantsMap[mName].totalShipments++;
        }
    });

    const externalMerchants = Object.values(externalMerchantsMap);
    const allMerchants = [
        ...registeredMerchants.filter(Boolean).map(m => ({ ...m, isUnregistered: false })),
        ...externalMerchants
    ];

    const searchInput = document.querySelector('input[placeholder*="ابحث باسم التاجر"]');
    const searchQuery = searchInput ? searchInput.value.toLowerCase().trim() : '';

    const filteredMerchants = searchQuery
        ? allMerchants.filter(m => m.name && String(m.name).toLowerCase().includes(searchQuery))
        : allMerchants;

    gridContainer.innerHTML = filteredMerchants.length ? filteredMerchants.map(m => {
        const safeNameJs = escapeJsSingleArg(m.name);
        const safeNameHtml = escapeReturnHtml(m.name);
        return `
        <div onclick="openMerchantCardDetails('${safeNameJs}', ${Boolean(m.isUnregistered)})" class="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 space-y-2 cursor-pointer hover:shadow-md transition">
            <div class="flex justify-between items-center">
                <span class="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                    <i class="fa-solid fa-store ${m.isUnregistered ? 'text-amber-500' : 'text-safira-600'}"></i> ${safeNameHtml}
                </span>
                <span class="text-[10px] px-2 py-0.5 rounded-full font-bold ${m.isUnregistered ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}">
                    ${m.isUnregistered ? 'تاجر خارجي / غير مسجل' : 'نشط سحابياً'}
                </span>
            </div>
            <div class="text-xs text-slate-500 flex justify-between items-center">
                <span>${m.isUnregistered ? `إجمالي الشحنات: ${m.totalShipments}` : `وزر: ${escapeReturnHtml(m.username || 'غير محدد')}`}</span>
                ${m.isUnregistered ? `<span class="text-safira-600 font-bold text-[11px] underline">عرض الشحنات</span>` : ''}
            </div>
        </div>
    `;
    }).join('') : '<p class="text-xs text-slate-400 col-span-full text-center py-4">لا توجد نتائج مطابقة للبحث</p>';

    if (searchInput && !searchInput.dataset.listenerAdded) {
        searchInput.dataset.listenerAdded = "true";
        searchInput.addEventListener('input', () => {
            renderMerchantsSection();
        });
    }
}
window.renderMerchantsSection = renderMerchantsSection;

window.openMerchantCardDetails = function (merchantName, isUnregistered) {
    const store = getReturnsStore();
    const targetName = String(merchantName || '').trim();

    if (isUnregistered) {
        const externalShipments = (Array.isArray(store.shipments) ? store.shipments : []).filter(s => {
            if (!s || s.isDeleted) return false;
            const mVal = typeof s.merchant === 'object' && s.merchant
                ? (s.merchant.name || s.merchant.username)
                : s.merchant;
            return (s.customMerchant && String(s.customMerchant).trim() === targetName)
                || (mVal && String(mVal).trim() === targetName);
        });

        let totalAmount = 0;
        let totalShip = 0;
        externalShipments.forEach(s => {
            totalAmount += Number(s.amount || s.total || s.cod || 0) || 0;
            totalShip += Number(s.ship || s.mShip || s.shippingFee || 0) || 0;
        });

        const savedPhone = localStorage.getItem(`ext_merchant_phone_${targetName}`)
            || externalShipments.find(s => s && (s.phone || s.merchantPhone))?.phone
            || '';

        const modalId = 'externalMerchantModal';
        document.getElementById(modalId)?.remove();

        const safeMerchantJs = escapeJsSingleArg(targetName);
        const safeMerchantHtml = escapeReturnHtml(targetName);

        const modalHTML = `
            <div id="${modalId}" class="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                <div class="bg-white rounded-3xl shadow-2xl max-w-3xl w-full p-6 space-y-4 border max-h-[90vh] overflow-y-auto text-xs">

                    <!-- الهيدر -->
                    <div class="flex justify-between items-center border-b pb-3">
                        <div class="font-bold text-slate-800 text-sm flex items-center gap-2">
                            <i class="fa-solid fa-store text-amber-500"></i> تفاصيل التاجر الخارجي: <span class="text-safira-600">${safeMerchantHtml}</span>
                        </div>
                        <button type="button" onclick="document.getElementById('${modalId}').remove()" class="text-slate-400 hover:text-slate-600 text-lg">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    </div>

                    <!-- إحصائيات سريعة -->
                    <div class="grid grid-cols-3 gap-3">
                        <div class="bg-amber-50 p-3 rounded-xl border border-amber-200">
                            <span class="text-slate-500 block">إجمالي الشحنات</span>
                            <span class="font-bold text-slate-800 text-sm">${externalShipments.length} شحنة</span>
                        </div>
                        <div class="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                            <span class="text-slate-500 block">إجمالي المبالغ</span>
                            <span class="font-bold text-emerald-700 text-sm">${totalAmount} ج.م</span>
                        </div>
                        <div class="bg-blue-50 p-3 rounded-xl border border-blue-200">
                            <span class="text-slate-500 block">إجمالي الشحن</span>
                            <span class="font-bold text-blue-700 text-sm">${totalShip} ج.م</span>
                        </div>
                    </div>

                    <!-- إضافة أو تحديث رقم هاتف التاجر الخارجي -->
                    <div class="bg-slate-50 p-3 rounded-2xl border flex items-center gap-3">
                        <div class="flex-grow">
                            <label class="block font-bold text-slate-700 mb-1">رقم هاتف التاجر الخارجي</label>
                            <input type="text" id="extMerchantPhoneInput" value="${escapeReturnHtml(savedPhone)}" placeholder="اكتب رقم الهاتف هنا..." class="w-full border rounded-xl px-3 py-2 outline-none bg-white">
                        </div>
                        <div class="pt-5">
                            <button type="button" onclick="saveExternalMerchantPhone('${safeMerchantJs}')" class="bg-slate-800 hover:bg-slate-900 text-white font-bold px-4 py-2 rounded-xl transition">
                                <i class="fa-solid fa-save ml-1"></i> حفظ الرقم
                            </button>
                        </div>
                    </div>

                    <!-- سجل الشحنات بالتواريخ والأوقات -->
                    <div class="space-y-2">
                        <h4 class="font-bold text-slate-700 text-xs">سجل الأوردرات والشحنات الكامل:</h4>
                        <div class="border rounded-xl overflow-hidden">
                            <table class="w-full text-right">
                                <thead class="bg-slate-100 text-slate-600">
                                    <tr>
                                        <th class="p-2">رقم البوليصة</th>
                                        <th class="p-2">التاريخ والوقت</th>
                                        <th class="p-2">المستلم والمحافظة</th>
                                        <th class="p-2">المبلغ المطلوب</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y">
                                    ${externalShipments.length ? externalShipments.map(s => {
                                        const sRef = escapeJsSingleArg(s.waybill || s.id || s._id || '');
                                        return `
                                        <tr onclick="if(typeof openShipmentDetailsModal==='function')openShipmentDetailsModal('${sRef}')" class="hover:bg-slate-50 transition cursor-pointer">
                                            <td class="p-2 font-bold">${escapeReturnHtml(s.waybill || s.id || '-')}</td>
                                            <td class="p-2 text-slate-500">${escapeReturnHtml(s.date || s.createdAt || 'وقت سابق')}</td>
                                            <td class="p-2">${escapeReturnHtml(s.customer || s.clientName || '-')} (${escapeReturnHtml(s.city || '-')})</td>
                                            <td class="p-2 text-emerald-600 font-bold">${escapeReturnHtml(s.amount || s.total || s.cod || 0)} ج.م</td>
                                        </tr>
                                    `;
                                    }).join('') : `<tr><td colspan="4" class="text-center py-4 text-slate-400">لا توجد شحنات مسجلة</td></tr>`}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <!-- أزرار الإجراءات (تسجيل التاجر رسمياً أو الإغلاق) -->
                    <div class="flex justify-between items-center pt-3 border-t">
                        <button type="button" onclick="convertExternalMerchantToRegistered('${safeMerchantJs}')" class="bg-safira-600 hover:bg-safira-700 text-white font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-2 shadow-md">
                            <i class="fa-solid fa-user-plus"></i> تسجيل هذا التاجر في المنظومة رسمياً
                        </button>
                        <button type="button" onclick="document.getElementById('${modalId}').remove()" class="bg-slate-200 text-slate-700 font-bold px-4 py-2.5 rounded-xl transition">إغلاق</button>
                    </div>

                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        return;
    }

    const merchants = Array.isArray(store.merchants) ? store.merchants : [];
    const merchantObj = merchants.find(m => m && (
        String(m.name || '').trim() === targetName ||
        String(m.username || '').trim() === targetName ||
        String(m.id || '') === targetName ||
        String(m._id || '') === targetName
    ));

    if (!merchantObj) {
        if (typeof notifyReturnAction === 'function') {
            notifyReturnAction('تعذر العثور على بيانات التاجر المسجل', 'error');
        }
        return;
    }

    const merchantKey = merchantObj.id || merchantObj._id;
    if (typeof openMerchantProfile === 'function') {
        openMerchantProfile(merchantKey);
    } else if (typeof openMerchantDetailsModal === 'function') {
        openMerchantDetailsModal(merchantKey);
    }
};

// حفظ رقم هاتف التاجر الخارجي
window.saveExternalMerchantPhone = function (merchantName) {
    const phoneInput = document.getElementById('extMerchantPhoneInput');
    if (!phoneInput) return;
    const targetName = String(merchantName || '').trim();
    const phoneVal = phoneInput.value.trim();
    try {
        localStorage.setItem(`ext_merchant_phone_${targetName}`, phoneVal);
    } catch (e) {}
    if (typeof notifyReturnAction === 'function') {
        notifyReturnAction(`تم حفظ رقم هاتف التاجر (${targetName}) بنجاح`, 'success');
    }
};

// فتح فورم تسجيل/استكمال بيانات التاجر الخارجي وتجهيز ربط شحناته
window.convertExternalMerchantToRegistered = function (merchantName) {
    const store = getReturnsStore();
    const targetName = String(merchantName || '').trim();
    const phoneInput = document.getElementById('extMerchantPhoneInput');
    const phoneVal = phoneInput ? phoneInput.value.trim() : '';

    const merchants = Array.isArray(store.merchants) ? store.merchants : [];
    const existing = merchants.find(m => m && String(m.name || '').trim() === targetName);
    if (existing) {
        document.getElementById('externalMerchantModal')?.remove();
        if (typeof notifyReturnAction === 'function') {
            notifyReturnAction('هذا التاجر مسجل بالفعل في المنظومة!', 'error');
        }
        const key = existing.id || existing._id;
        if (typeof openMerchantProfile === 'function') openMerchantProfile(key);
        return;
    }

    document.getElementById('externalMerchantModal')?.remove();

    window.__pendingExternalMerchantConversion = {
        externalName: targetName,
        phone: phoneVal
    };

    if (typeof openAddMerchantModal === 'function') {
        openAddMerchantModal();
    }

    const nameEl = document.getElementById('merchantNameInput') || document.getElementById('newMerchantName');
    const phoneEl = document.getElementById('merchantPhoneInput') || document.getElementById('newMerchantPhone');
    const userEl = document.getElementById('merchantUsernameInput') || document.getElementById('newMerchantUsername');
    const extSourceEl = document.getElementById('convertingExternalMerchantName');

    if (nameEl) nameEl.value = targetName;
    if (phoneEl) phoneEl.value = phoneVal;
    if (userEl && !userEl.value) {
        userEl.value = targetName.replace(/\s+/g, '').toLowerCase();
    }
    if (extSourceEl) extSourceEl.value = targetName;
};

// إتمام تسجيل التاجر سحابياً وربط شحناته القديمة بدون فقدانها
window.finalizeMerchantConversion = async function (merchantPayload = {}) {
    const store = getReturnsStore();
    if (!Array.isArray(store.merchants)) store.merchants = [];

    const pending = window.__pendingExternalMerchantConversion || null;
    const cleanName = String(merchantPayload.name || pending?.externalName || '').trim();
    if (!cleanName) return null;

    const externalName = String(merchantPayload.externalName || pending?.externalName || cleanName).trim();

    let savedMerchant = {
        id: merchantPayload.id || merchantPayload._id || Date.now(),
        name: cleanName,
        phone: String(merchantPayload.phone || pending?.phone || '').trim() || 'غير محدد',
        username: String(merchantPayload.username || cleanName.replace(/\s+/g, '').toLowerCase()),
        commercialRegister: merchantPayload.commercialRegister || '',
        activityType: merchantPayload.activityType || '',
        status: 'active'
    };

    let cloudOk = false;
    if (typeof API_BASE_URL !== 'undefined' && API_BASE_URL) {
        try {
            const base = String(API_BASE_URL).replace(/\/+$/, '');
            const res = await fetch(`${base}/merchants`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(savedMerchant)
            });
            if (res.ok) {
                const data = await res.json().catch(() => null);
                const serverMerchant = data?.merchant || data?.data || data;
                if (serverMerchant && (serverMerchant._id || serverMerchant.id)) {
                    const resolvedId = serverMerchant._id || serverMerchant.id;
                    savedMerchant = { ...savedMerchant, ...serverMerchant, id: resolvedId, _id: resolvedId };
                }
                cloudOk = true;
            }
        } catch (e) {
            console.warn('Merchant cloud save failed:', e);
        }
    }

    if (Array.isArray(store.shipments)) {
        store.shipments.forEach(s => {
            if (!s || s.isDeleted) return;
            const mVal = typeof s.merchant === 'object' && s.merchant
                ? (s.merchant.name || s.merchant.username)
                : s.merchant;
            const matches = (s.customMerchant && String(s.customMerchant).trim() === externalName)
                || (mVal && String(mVal).trim() === externalName);
            if (matches) {
                s.merchantId = savedMerchant.id;
                s.merchant = savedMerchant.name;
                delete s.customMerchant;
            }
        });
    }

    const existingIdx = store.merchants.findIndex(m => m && (
        String(m.name || '').trim() === cleanName ||
        (m.id && String(m.id) === String(savedMerchant.id)) ||
        (m._id && String(m._id) === String(savedMerchant.id))
    ));

    if (existingIdx >= 0) {
        store.merchants[existingIdx] = { ...store.merchants[existingIdx], ...savedMerchant };
    } else {
        store.merchants.unshift(savedMerchant);
    }

    window.__pendingExternalMerchantConversion = null;
    if (typeof saveDataSafe === 'function') saveDataSafe();

    if (typeof renderMerchantsSection === 'function') {
        renderMerchantsSection();
    }

    if (typeof notifyReturnAction === 'function') {
        notifyReturnAction(
            cloudOk
                ? `تم تسجيل التاجر (${savedMerchant.name}) وحفظه سحابياً بنجاح!`
                : `تم تسجيل التاجر محلياً؛ تأكد من اتصال السيرفر لعدم ضياعه بعد التحديث`,
            cloudOk ? 'success' : 'warning'
        );
    }

    return savedMerchant;
};

// ===== نظام مرتجعات المخزن - كامل وجاهز =====
if (typeof window.appData === 'undefined') window.appData = { shipments: [], merchants: [], returnLogs: [] };
if (!Array.isArray(window.appData.shipments)) window.appData.shipments = [];
if (!Array.isArray(window.appData.returnLogs)) window.appData.returnLogs = [];
if (!Array.isArray(window.appData.merchants)) window.appData.merchants = [];

var RETURN_STATUSES = window.RETURN_STATUSES || ['رفض الاستلام', 'مرتجع', 'تهرب عند الوصول', 'تعذر الوصول'];
window.RETURN_STATUSES = RETURN_STATUSES;
var _currentReturnMerchant = null;
var _selectedReturnIds = new Set();

function getCurrentRole() {
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.role) return currentUser.role;
    return localStorage.getItem('role') || 'owner';
}
window.getCurrentRole = getCurrentRole;

function resolveReturnActorName() {
    if (typeof getCurrentUserName === 'function') return getCurrentUserName();
    if (typeof currentUser !== 'undefined' && currentUser && (currentUser.name || currentUser.username)) {
        return currentUser.name || currentUser.username;
    }
    return 'الإدارة';
}

function saveDataSafe() {
    const store = getReturnsStore();
    if (typeof saveData === 'function') return saveData(store);
    if (typeof save === 'function') return save(store);
    if (typeof persist === 'function') return persist(store);
    try { localStorage.setItem('appData', JSON.stringify(store)); } catch (e) {}
}
window.saveDataSafe = saveDataSafe;

function isReturnStatus(s) {
    if (!s) return false;
    const st = String(s.status || '').trim();
    if (RETURN_STATUSES.includes(st)) return true;
    if (st.includes('مؤجل') || st.includes('اجل')) {
        const d = new Date(s.postponedAt || s.postponedDate || s.updatedAt || s.date || s.createdAt);
        if (!Number.isNaN(d.getTime()) && ((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24)) >= 7) return true;
    }
    return false;
}
window.isReturnStatus = isReturnStatus;

function daysInWarehouse(s) {
    if (!s) return 0;
    const d = new Date(s.warehouseReceivedAt || s.warehouseApprovedAt || s.updatedAt || s.date || s.createdAt);
    if (Number.isNaN(d.getTime())) return 0;
    return Math.max(0, Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24)));
}
window.daysInWarehouse = daysInWarehouse;

function _wrResolveMerchant(store, ref) {
    const norm = v => String(v ?? '').trim().toLowerCase();
    const target = norm(ref);
    if (!target) return null;

    if (typeof resolveMerchantObject === 'function') {
        const m = resolveMerchantObject(store, ref);
        if (m) return m;
    }

    const list = (store?.users && Array.isArray(store.users.merchants))
        ? store.users.merchants
        : (Array.isArray(store?.merchants) ? store.merchants : []);

    return list.find(m => m && [m.id, m._id, m.name, m.storeName, m.username].some(v => v && norm(v) === target)) || null;
}

function _wrMatchMerchant(store, candidate, targetRef) {
    const norm = v => String(v ?? '').trim().toLowerCase();
    const c = norm(candidate);
    const t = norm(targetRef);
    if (!c || !t) return false;
    if (c === t) return true;

    const m = _wrResolveMerchant(store, targetRef);
    if (!m) return false;
    const refs = [m.id, m._id, m.name, m.storeName, m.username].filter(Boolean).map(norm);
    return refs.includes(c);
}

function renderWarehouseReturns() {
    const store = getReturnsStore();
    const shipmentsList = Array.isArray(store.shipments) ? store.shipments : [];

    const mf = document.getElementById('wrMerchantFilter');
    const cf = document.getElementById('wrCourierFilter');
    if (mf && mf.options.length <= 1) {
        [...new Set(shipmentsList.map(s => s && (s.merchant?.name || s.merchant || s.customMerchant)).filter(Boolean))].forEach(m => {
            const opt = document.createElement('option');
            opt.value = m;
            opt.textContent = m;
            mf.appendChild(opt);
        });
    }
    if (cf && cf.options.length <= 1) {
        [...new Set(shipmentsList.map(s => s && (s.courier || s.courierName)).filter(Boolean))].forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.textContent = c;
            cf.appendChild(opt);
        });
    }

    const list = typeof getWarehouseReturns === 'function' ? getWarehouseReturns() : [];
    const el = document.getElementById('warehouseReturnsBody');
    if (!el) return;

    const tot = document.getElementById('wrTotal');
    if (tot) tot.textContent = list.length;

    const codEl = document.getElementById('wrCod');
    if (codEl) {
        codEl.textContent = list.reduce((a, s) => a + (Number(s.cod ?? s.amount ?? 0) || 0), 0);
    }

    el.innerHTML = list.map(s => {
        const sid = String(s.code || s.id || s._id || s.waybill || '');
        const days = typeof daysInWarehouse === 'function' ? daysInWarehouse(s) : 0;
        const red = days >= 3 ? 'text-red-600 font-bold bg-red-50 px-2 py-1 rounded' : 'text-slate-600';
        const mName = s.merchant?.name || s.merchant || s.customMerchant || '-';
        return '<tr class="border-b border-slate-100 hover:bg-slate-50">'
            + '<td class="p-3 font-bold">' + escapeReturnHtml(sid) + '</td>'
            + '<td class="p-3"><button type="button" class="text-blue-600 underline font-bold" onclick="openMerchantReturnsCard(\'' + escapeJsSingleArg(mName) + '\')">' + escapeReturnHtml(mName) + '</button></td>'
            + '<td class="p-3">' + escapeReturnHtml(s.customer || s.customerName || s.recipientName || '-') + ' / ' + escapeReturnHtml(s.phone || s.customerPhone || s.recipientPhone || '-') + ' / ' + escapeReturnHtml(s.area || '') + ' / ' + escapeReturnHtml(s.city || s.governorate || '') + '</td>'
            + '<td class="p-3">' + escapeReturnHtml(s.courier || s.courierName || '-') + '</td>'
            + '<td class="p-3">' + escapeReturnHtml(s.status || '-') + ' - ' + escapeReturnHtml(s.notes || s.note || s.statusReason || '-') + '</td>'
            + '<td class="p-3 font-bold">' + escapeReturnHtml(s.cod ?? s.amount ?? 0) + '</td>'
            + '<td class="p-3"><span class="' + red + '">' + days + ' يوم ' + (days >= 3 ? '⚠️' : '') + '</span></td>'
            + '<td class="p-3">محاولة ' + escapeReturnHtml(s.attempt || 1) + '</td>'
            + '<td class="p-3">' + (s.assignedToMerchant ? 'تم الاسناد ✅' : 'في المخزن') + '</td>'
            + '<td class="p-3 flex gap-1"><button type="button" onclick="openMerchantReturnsCard(\'' + escapeJsSingleArg(mName) + '\')" class="bg-blue-600 text-white px-2 py-1 rounded-lg text-xs">كارت التاجر</button>'
            + (canRenew(s) ? '<button type="button" onclick="renewShipment(\'' + escapeJsSingleArg(sid) + '\')" class="bg-green-600 text-white px-2 py-1 rounded-lg text-xs">اعادة تجديد</button>' : '<span class="text-[10px]">تجديد اونر فقط</span>')
            + '</td></tr>';
    }).join('') || '<tr><td colspan="10" class="p-4 text-center text-slate-400">مفيش مرتجعات في المخزن</td></tr>';
}
window.renderWarehouseReturns = renderWarehouseReturns;

function _getMrmReturnKey(s) {
    return String(s?.code ?? s?.id ?? s?._id ?? s?.waybill ?? '').trim();
}

function _syncMrmSelectedSet(nextSet) {
    const clean = new Set(Array.from(nextSet || []).map(v => String(v || '').trim()).filter(Boolean));
    _selectedReturnIds = clean;
    window._selectedReturnIds = new Set(clean);
}

function openMerchantReturnsCard(merchant) {
    const store = typeof getReturnsStore === 'function'
        ? getReturnsStore()
        : (window.appData || (typeof appData !== 'undefined' ? appData : {}));

    const merchantLabel = typeof merchant === 'object'
        ? (merchant?.name || merchant?.storeName || merchant?.merchantName || merchant?.id || '')
        : String(merchant || '').trim();

    _currentReturnMerchant = merchantLabel || merchant;
    window.activeReturnMerchant = _currentReturnMerchant;
    _syncMrmSelectedSet(new Set());

    const isReturnShipment = (s) => {
        if (typeof isReturnStatus === 'function' && isReturnStatus(s)) return true;
        const text = [
            s.status,
            s.statusReason,
            s.returnReason,
            s.notes,
            s.note
        ].map(v => String(v || '').trim()).join(' ');
        return /مرتجع|رفض|ملغي|مؤجل/i.test(text);
    };

    const rawReturns = (Array.isArray(store.shipments) ? store.shipments : []).filter(s => {
        if (!s || s.isDeleted || s.assignedToMerchant || s.merchantReturned || s.returnSettled) return false;

        const mRef = s.merchantId || (
            typeof s.merchant === 'object'
                ? (s.merchant?._id || s.merchant?.id || s.merchant?.name || s.merchant?.storeName)
                : (s.merchant || s.merchantName || s.customMerchant || '')
        );

        const whOk = Boolean(
            s.warehouseApproved ||
            s.warehouseReceived ||
            s.returnAssignedToWarehouse ||
            ['approved', 'pending', 'pending_admin_approval'].includes(String(s.warehouseReturnStatus || '').trim()) ||
            ['في المخزن', 'مرتجع'].includes(String(s.status || '').trim())
        );

        const matchMerchant = typeof _wrMatchMerchant === 'function'
            ? _wrMatchMerchant(store, mRef, merchant)
            : (typeof _matchesMerchantLoose === 'function'
                ? _matchesMerchantLoose(store, mRef, merchant)
                : String(mRef || '').trim().toLowerCase() === merchantLabel.toLowerCase());

        return matchMerchant && whOk && isReturnShipment(s);
    });

    const modalEl = document.getElementById('merchantReturnsModal');
    if (modalEl && merchantLabel) {
        modalEl.dataset.merchantRef = merchantLabel;
    }

    const titleEl = document.getElementById('mrmTitle');
    if (titleEl) {
        titleEl.textContent = 'ذاكرة وإسناد مرتجعات التاجر - ' + merchantLabel + ' (' + rawReturns.length + ' مرتجع)';
    }

    const nextSelected = new Set();
    const bodyEl = document.getElementById('mrmBody');
    if (bodyEl) {
        bodyEl.innerHTML = rawReturns.length ? rawReturns.map(s => {
            const sid = _getMrmReturnKey(s);
            if (sid) nextSelected.add(sid);
            const cod = Number(s.cod ?? s.amount ?? 0) || 0;
            const ship = Number(s.shippingFee ?? s.mShip ?? 50) || 0;
            const days = typeof daysInWarehouse === 'function' ? daysInWarehouse(s) : 0;
            const reason = s.statusReason || s.returnReason || s.notes || s.status || 'مرتجع';
            return '<tr data-return-key="' + escapeReturnHtml(sid) + '">'
                + '<td><input type="checkbox" checked onchange="toggleReturnSelect(\'' + escapeJsSingleArg(sid) + '\',this.checked)"></td>'
                + '<td>' + escapeReturnHtml(sid) + '</td>'
                + '<td>' + escapeReturnHtml(s.customer || s.customerName || s.recipientName || '-') + '</td>'
                + '<td>' + escapeReturnHtml(reason) + '</td>'
                + '<td>' + escapeReturnHtml(cod) + '</td>'
                + '<td>' + escapeReturnHtml(ship) + '</td>'
                + '<td>' + days + ' يوم</td>'
                + '<td>محاولة ' + escapeReturnHtml(s.attempt || 1) + '</td>'
                + '</tr>';
        }).join('') : '<tr><td colspan="8" class="text-center text-slate-400 py-3">لا توجد مرتجعات جاهزة للإسناد لهذا التاجر</td></tr>';

        // إخفاء الجدول القديم الفارغ فقط إذا كان شريط الإسناد الجديد سيظهر وفيه مرتجعات
        const legacyTable = bodyEl.closest('table');
        if (legacyTable && rawReturns.length > 0) {
            legacyTable.classList.add('hidden');
        } else if (legacyTable) {
            legacyTable.classList.remove('hidden');
        }
    }

    _syncMrmSelectedSet(nextSelected);

    // ضمان وجود حاويات الحقن داخل جسم المودال (وليس عائمة خارجه)
    let pickerHost = document.getElementById('mrmPickerHost') || modalEl?.querySelector('#merchantReturnsHandoverHost');
    let logHost = document.getElementById('mrmMemoryHost') || document.getElementById('mrmLog') || modalEl?.querySelector('#merchantReturnsMemoryHost');

    if (modalEl) {
        const modalBody =
            bodyEl?.closest('.space-y-3, .space-y-4, .modal-body, .p-4, .p-5') ||
            bodyEl?.parentElement ||
            modalEl;

        if (!pickerHost) {
            pickerHost = document.createElement('div');
            pickerHost.id = 'mrmPickerHost';
            pickerHost.className = 'mb-3';
            if (bodyEl?.closest('table')) {
                bodyEl.closest('table').insertAdjacentElement('beforebegin', pickerHost);
            } else {
                modalBody.prepend(pickerHost);
            }
        } else {
            pickerHost.id = 'mrmPickerHost';
            pickerHost.classList.remove('hidden');
        }

        if (!logHost) {
            logHost = document.createElement('div');
            logHost.id = 'mrmMemoryHost';
            logHost.className = 'mt-3';
            modalBody.appendChild(logHost);
        } else {
            logHost.id = 'mrmMemoryHost';
            logHost.classList.remove('hidden');
        }
    }

    const renderHosts = () => {
        if (typeof renderReturnsHandoverActionBar === 'function' && document.getElementById('mrmPickerHost')) {
            renderReturnsHandoverActionBar('mrmPickerHost', merchant);
        }
        if (logHost) {
            if (typeof renderReturnMemorySection === 'function') {
                renderReturnMemorySection('mrmMemoryHost', { merchantFilter: merchant });
            } else {
                const logs = (Array.isArray(store.returnLogs) ? store.returnLogs : [])
                    .filter(l => l && (typeof _wrMatchMerchant === 'function'
                        ? _wrMatchMerchant(store, l.merchantId || l.merchant, merchant)
                        : true))
                    .slice(-5).reverse();
                logHost.innerHTML = logs.map(l => 'تم الاسناد بواسطة ' + escapeReturnHtml(l.by || 'الإدارة') + ' - بتاريخ ' + escapeReturnHtml(l.date || l.at || '') + ' - ' + escapeReturnHtml(l.count || 0) + ' شحنات - خصم ' + escapeReturnHtml(l.totalDeducted ?? l.total ?? 0) + ' ج').join('<br>') || 'مفيش اسناد سابق';
            }
        }
    };

    renderHosts();

    if (typeof updateReturnSummary === 'function') updateReturnSummary();

    if (modalEl) {
        modalEl.classList.remove('hidden');
    } else if (typeof openReturnHandoverMemoryModal === 'function') {
        openReturnHandoverMemoryModal(merchant);
    }

    // إعادة رسم احتياطية بعد المزامنة السحابية لتفادي أي تصفير متأخر
    setTimeout(renderHosts, 180);
}

function closeMerchantReturnsModal() {
    const modalEl = document.getElementById('merchantReturnsModal');
    if (modalEl) modalEl.classList.add('hidden');
}
window.closeMerchantReturnsModal = closeMerchantReturnsModal;

function toggleReturnSelect(id, checked) {
    const key = String(id ?? '').trim();
    const next = new Set(_selectedReturnIds);
    if (checked && key) next.add(key);
    else next.delete(key);
    _syncMrmSelectedSet(next);

    if (typeof updateReturnSummary === 'function') updateReturnSummary();
    if (typeof renderReturnsHandoverActionBar === 'function' && document.getElementById('mrmPickerHost')) {
        renderReturnsHandoverActionBar('mrmPickerHost', _currentReturnMerchant);
    }
}
window.toggleReturnSelect = toggleReturnSelect;

function selectAllMerchantReturns(v) {
    const next = new Set();
    document.querySelectorAll('#mrmBody input[type=checkbox]').forEach(cb => {
        cb.checked = Boolean(v);
        const row = cb.closest('tr');
        const key = String(row?.getAttribute('data-return-key') || row?.children?.[1]?.textContent || '').trim();
        if (v && key) next.add(key);
    });
    _syncMrmSelectedSet(next);

    if (typeof updateReturnSummary === 'function') updateReturnSummary();
    if (typeof renderReturnsHandoverActionBar === 'function' && document.getElementById('mrmPickerHost')) {
        renderReturnsHandoverActionBar('mrmPickerHost', _currentReturnMerchant);
    }
}
window.selectAllMerchantReturns = selectAllMerchantReturns;

function updateReturnSummary() {
    const store = getReturnsStore();
    const shipmentsList = Array.isArray(store.shipments) ? store.shipments : [];
    const list = shipmentsList.filter(s => s && _selectedReturnIds.has(String(s.code || s.id || s._id || s.waybill || '')));
    const cod = list.reduce((a, s) => a + (Number(s.cod ?? s.amount ?? 0) || 0), 0);
    const ship = list.reduce((a, s) => a + (Number(s.shippingFee ?? s.mShip ?? 50) || 0), 0);

    const summaryEl = document.getElementById('mrmSummary');
    if (summaryEl) {
        summaryEl.textContent = 'انت حددت ' + list.length + ' شحنات - هيتخصم ' + cod + ' COD + ' + ship + ' شحن = ' + (cod + ship) + ' من محفظة ' + (_currentReturnMerchant || '') + ' - متأكد؟';
    }
}
window.updateReturnSummary = updateReturnSummary;

function assignSelectedReturns() {
    if (typeof hasPermission === 'function' && !hasPermission('settle')) {
        alert('ليس لديك صلاحية تسليم المرتجعات والتسوية المالية');
        return;
    }

    if (_selectedReturnIds.size === 0) {
        alert('حدد شحنة الاول');
        return;
    }

    const summaryText = document.getElementById('mrmSummary')?.textContent || 'تأكيد تسليم المرتجعات وخصم المستحقات؟';
    if (!confirm(summaryText)) return;

    const store = getReturnsStore();
    if (!Array.isArray(store.shipments)) store.shipments = [];
    if (!Array.isArray(store.merchants)) store.merchants = [];
    if (!Array.isArray(store.returnLogs)) store.returnLogs = [];

    const by = typeof resolveReturnActorName === 'function' ? resolveReturnActorName() : 'الإدارة';
    const nowIso = new Date().toISOString();
    let total = 0;
    let count = 0;
    const shipmentIds = [];
    const items = [];

    store.shipments.forEach(s => {
        if (!s || s.isDeleted || s.assignedToMerchant) return;
        const sid = String(s.code || s.id || s._id || s.waybill || '').trim();
        if (_selectedReturnIds.has(sid)) {
            const codVal = typeof parseNumericAmount === 'function' ? parseNumericAmount(s.cod ?? s.amount, 0) : (Number(s.cod ?? s.amount ?? 0) || 0);
            const shipVal = typeof parseNumericAmount === 'function' ? parseNumericAmount(s.shippingFee ?? s.mShip, 50) : (Number(s.shippingFee ?? s.mShip ?? 50) || 0);
            const deduct = codVal + shipVal;
            total += deduct;
            count++;
            shipmentIds.push(sid);

            items.push({
                id: sid,
                waybill: s.waybill || s.trackingNumber || sid,
                customer: s.recipientName || s.customer || s.customerName || '',
                phone: s.recipientPhone || s.phone || s.customerPhone || '',
                city: s.city || s.governorate || '',
                courier: s.courier || s.courierName || '',
                reason: s.statusReason || s.returnReason || s.status || 'مرتجع',
                cod: codVal,
                shipping: shipVal
            });

            s.assignedToMerchant = true;
            s.assignedAt = nowIso.slice(0, 10);
            s.assignedBy = by;
            s.status = 'تم التسليم للتاجر';
            s.returnId = s.returnId || ('RET-' + sid + '-' + (s.attempt || 1));

            if (typeof appendShipmentLifecycleEvent === 'function') {
                appendShipmentLifecycleEvent(s, 'return_assigned_to_merchant', by, { deduction: deduct });
            }
        }
    });

    if (count === 0) {
        alert('لم يتم العثور على شحنات صالحة للإسناد');
        return;
    }

    const merchantObj = _wrResolveMerchant(store, _currentReturnMerchant);
    if (merchantObj) {
        const currentWallet = typeof parseNumericAmount === 'function' ? parseNumericAmount(merchantObj.wallet, 0) : (Number(merchantObj.wallet) || 0);
        merchantObj.wallet = currentWallet - total;
    }

    store.returnLogs.unshift({
        id: 'RET-' + Date.now(),
        merchant: merchantObj?.name || _currentReturnMerchant,
        merchantId: merchantObj?.id || merchantObj?._id || '',
        by,
        isoDate: nowIso,
        time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        date: new Date().toLocaleString('ar-EG'),
        count,
        totalDeducted: total,
        shipmentIds,
        items
    });

    saveDataSafe();
    renderWarehouseReturns();
    if (typeof renderReturnMemorySection === 'function' && document.getElementById('mrmMemoryHost')) {
        renderReturnMemorySection('mrmMemoryHost', { merchantFilter: _currentReturnMerchant });
    }
    closeMerchantReturnsModal();
    alert('تم اسناد ' + count + ' شحنة - اتخصم ' + total + ' من ' + _currentReturnMerchant);
}
window.assignSelectedReturns = assignSelectedReturns;

function canRenew(s) {
    const role = getCurrentRole();
    if ((s?.attempt || 1) >= 2 && role !== 'owner') return false;
    return true;
}
window.canRenew = canRenew;

function renewShipment(id) {
    const store = getReturnsStore();
    const shipmentsList = Array.isArray(store.shipments) ? store.shipments : [];
    const targetId = String(id || '').trim();
    const s = shipmentsList.find(x =>
        x && String(x.code || x.id || x._id || x.waybill || '').trim() === targetId
    );
    if (!s) return;
    if (!canRenew(s)) {
        alert('التجديد بعد المحاولة التانية بصلاحية الاونر بس');
        return;
    }
    if (!confirm('تجديد ' + (s.code || s.id) + ' - هتطلع تاني محاولة ' + ((s.attempt || 1) + 1) + ' ؟')) return;

    const actor = typeof resolveReturnActorName === 'function' ? resolveReturnActorName() : 'الإدارة';
    s.attempt = (s.attempt || 1) + 1;
    s.status = 'جديد';
    s.warehouseApproved = false;
    s.assignedToMerchant = false;
    s.renewedAt = new Date().toISOString();
    s.renewedBy = actor;
    s.notes = (s.notes || '') + ' | تم التجديد محاولة ' + s.attempt;

    if (typeof appendShipmentLifecycleEvent === 'function') {
        appendShipmentLifecycleEvent(s, 'renewed_attempt', actor, { attempt: s.attempt });
    }

    saveDataSafe();
    if (typeof renderWarehouseReturns === 'function') renderWarehouseReturns();
    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();
    alert('تم التجديد - ' + (s.code || s.id) + ' بقت محاولة ' + s.attempt + ' وحالتها جديد');
}
window.renewShipment = renewShipment;

function openWarehouseShipmentsModal() {
    const list = typeof getWarehouseReturns === 'function' ? getWarehouseReturns() : [];
    const wsBody = document.getElementById('wsBody');
    const wsModal = document.getElementById('warehouseShipmentsModal');
    if (wsBody) {
        wsBody.innerHTML = '<table class="w-full text-sm"><thead><tr><th>كود</th><th>تاجر</th><th>عميل / رقم / منطقة / محافظة</th><th>مندوب</th><th>سبب</th><th>مبلغ</th><th>اكشن</th></tr></thead><tbody>'
            + list.map(s => {
                const sid = String(s.code || s.id || '');
                return '<tr class="border-b"><td>' + escapeReturnHtml(sid) + '</td><td>' + escapeReturnHtml(s.merchant || '-') + '</td><td>' + escapeReturnHtml(s.customer || s.customerName || '-') + ' / ' + escapeReturnHtml(s.phone || s.customerPhone || '-') + ' / ' + escapeReturnHtml(s.area || '') + ' / ' + escapeReturnHtml(s.city || '') + '</td><td>' + escapeReturnHtml(s.courier || s.courierName || '-') + '</td><td>' + escapeReturnHtml(s.status || '-') + ' - ' + escapeReturnHtml(s.notes || s.note || '') + '</td><td>' + escapeReturnHtml(s.cod || s.amount || 0) + '</td><td><button type="button" onclick="renewShipment(\'' + escapeJsSingleArg(sid) + '\')" class="bg-green-600 text-white px-2 rounded">اعادة تجديد</button></td></tr>';
            }).join('')
            + '</tbody></table>';
    }
    if (wsModal) wsModal.classList.remove('hidden');
}
window.openWarehouseShipmentsModal = openWarehouseShipmentsModal;

function closeWarehouseShipmentsModal() {
    const wsModal = document.getElementById('warehouseShipmentsModal');
    if (wsModal) wsModal.classList.add('hidden');
}
window.closeWarehouseShipmentsModal = closeWarehouseShipmentsModal;

function getWarehouseReturnRuleStatuses() {
    const store = getReturnsStore();
    const rules = Array.isArray(store?.statusRules) ? store.statusRules : [];
    const matchedStatuses = new Set();

    rules.forEach(rule => {
        if (!rule || typeof rule !== 'object') return;
        if (rule.enabled === false) return;

        const actionVal = String(rule.warehouseAction || '').trim();
        const isReturnToWarehouse =
            actionVal === 'return_to_warehouse' ||
            actionVal.includes('إدخال مرتجع للمخزن');

        if (isReturnToWarehouse) {
            const statusName = String(rule.statusName || rule.status || rule.name || '').trim();
            if (statusName) matchedStatuses.add(statusName);
        }
    });

    return matchedStatuses;
}
window.getWarehouseReturnRuleStatuses = getWarehouseReturnRuleStatuses;

function getWarehouseStore() {
    if (typeof window !== 'undefined' && window.appData) return window.appData;
    if (typeof appData !== 'undefined' && appData) return appData;
    return { shipments: [], merchants: [], returnLogs: [] };
}

function escapeWarehouseHtml(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getWarehouseReturns() {
    const store = getWarehouseStore();
    const allowedStatuses = getWarehouseReturnRuleStatuses();

    let list = (Array.isArray(store?.shipments) ? store.shipments : []).filter(function (s) {
        if (!s || s.isDeleted) return false;

        const currentStatus = String(s.status || '').trim();
        const isApproved = Boolean(
            s.warehouseApproved ||
            s.warehouseReturnStatus === 'approved' ||
            currentStatus === 'في المخزن'
        );

        const matchesRuleStatus = allowedStatuses.has(currentStatus) || isApproved;

        const hasReturnFlag = Boolean(
            s.warehouseApproved ||
            s.returnAssignedToWarehouse ||
            s.warehouseReturnStatus === 'pending' ||
            s.warehouseReturnStatus === 'pending_admin_approval' ||
            s.warehouseReturnStatus === 'approved' ||
            s.warehouseReceived === true
        );

        return matchesRuleStatus && hasReturnFlag && !s.assignedToMerchant;
    });

    const q = ((document.getElementById('wrSearch')?.value || '')).toLowerCase().trim();
    const mf = document.getElementById('wrMerchantFilter')?.value || '';
    const cf = document.getElementById('wrCourierFilter')?.value || '';
    const rf = document.getElementById('wrReasonFilter')?.value || '';

    if (mf) list = list.filter(function (s) { return _wrMatchMerchant(store, s.merchantId || s.merchant || s.customMerchant, mf); });
    if (cf) list = list.filter(function (s) { return (s.courier || s.courierName || '') === cf; });
    if (rf) list = list.filter(function (s) { return String(s.status || '').includes(rf.replace('مؤجل', 'مؤجل 7 ايام')); });
    if (q) {
        list = list.filter(function (s) {
            return (((s.code || s.id || '') + ' ' + (s.customer || s.customerName || '') + ' ' + (s.phone || s.customerPhone || '') + ' ' + (s.merchant || '')).toLowerCase().includes(q));
        });
    }
    return list;
}

function getWarehouseReturnsRawList() {
    const store = getWarehouseStore();
    const list = Array.isArray(store?.shipments) ? store.shipments : [];
    return list.filter(s => s && !s.isDeleted);
}

function getWarehouseReturnsSourceList() {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    if (typeof getWarehouseReturns === 'function') {
        const res = getWarehouseReturns();
        if (Array.isArray(res)) return res;
    }
    return Array.isArray(store.shipments) ? store.shipments : [];
}


// ==========================================
// ذاكرة عمليات المرتجعات (Return Handover Memory)
// ==========================================

function _retMemEsc(v) {
    if (typeof escapeMerchantText === 'function') return escapeMerchantText(v);
    return String(v ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[m]));
}

function _normalizeLogDateKey(log) {
    const rawIso = log?.isoDate || log?.handoverAt || log?.createdAt || '';
    if (rawIso) {
        const d = new Date(rawIso);
        if (!Number.isNaN(d.getTime())) {
            return d.toISOString().slice(0, 10);
        }
    }
    const rawDate = String(log?.date || '').trim();
    const matchIso = rawDate.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (matchIso) {
        return `${matchIso[1]}-${matchIso[2].padStart(2, '0')}-${matchIso[3].padStart(2, '0')}`;
    }
    return 'غير محدد';
}

function _formatLogTime(log) {
    if (log?.time) return String(log.time);
    const rawIso = log?.isoDate || log?.handoverAt || log?.createdAt || '';
    if (rawIso) {
        const d = new Date(rawIso);
        if (!Number.isNaN(d.getTime())) {
            return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
        }
    }
    const rawDate = String(log?.date || '');
    const parts = rawDate.split(',');
    return parts.length > 1 ? parts.slice(1).join(',').trim() : '';
}

function buildReturnMemoryEntries(store) {
    const logs = Array.isArray(store?.returnLogs) ? store.returnLogs : [];
    const shipments = Array.isArray(store?.shipments) ? store.shipments : [];

    const shipmentMap = new Map();
    shipments.forEach(s => {
        if (!s || s.isDeleted) return;
        const keys = [s.id, s._id, s.waybill, s.trackingNumber].filter(Boolean).map(String);
        keys.forEach(k => shipmentMap.set(k, s));
    });

    return logs.map((log, idx) => {
        const ids = Array.isArray(log?.shipmentIds) ? log.shipmentIds.map(String) : [];
        const items = Array.isArray(log?.items) && log.items.length
            ? log.items
            : ids.map(id => {
                const s = shipmentMap.get(id);
                if (!s) return { id, waybill: id };
                return {
                    id,
                    waybill: s.waybill || s.trackingNumber || s.id || id,
                    customer: s.recipientName || s.customer || '',
                    phone: s.recipientPhone || s.phone || s.customerPhone || '',
                    city: s.city || s.governorate || '',
                    courier: s.courier || s.driverName || s.agent || '',
                    reason: s.statusReason || s.returnReason || s.status || 'مرتجع',
                    cod: parseFloat(s.amount ?? s.cod ?? s.cost) || 0,
                    shipping: parseFloat(s.mShip ?? s.shippingFee) || 0
                };
            });

        const dateKey = _normalizeLogDateKey(log);
        const timeText = _formatLogTime(log);
        const merchantName = log?.merchant || log?.merchantName || 'غير محدد';
        const actor = log?.by || log?.handoverBy || 'الإدارة';
        const totalDeducted = parseFloat(log?.totalDeducted) || 0;
        const count = Number(log?.count ?? items.length) || 0;

        const searchBlob = [
            log?.id,
            merchantName,
            actor,
            dateKey,
            timeText,
            totalDeducted,
            ...items.flatMap(it => [it.waybill, it.id, it.customer, it.phone, it.city, it.courier, it.reason, it.cod, it.shipping])
        ]
            .filter(v => v !== undefined && v !== null)
            .join(' ')
            .toLowerCase();

        return {
            index: idx,
            id: log?.id || `RET-${idx + 1}`,
            merchant: merchantName,
            merchantId: log?.merchantId || '',
            actor,
            dateKey,
            timeText,
            rawDate: log?.date || dateKey,
            count,
            totalDeducted,
            items,
            searchBlob
        };
    });
}

// ==========================================
// ذاكرة عمليات المرتجعات + التحديد والإسناد المباشر
// ==========================================

function _retNormAr(v) {
    return String(v ?? '')
        .trim()
        .toLowerCase()
        .replace(/[أإآ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/\s+/g, ' ');
}

function _retEsc(v) {
    if (typeof _retMemEsc === 'function') return _retMemEsc(v);
    if (typeof escapeMerchantText === 'function') return escapeMerchantText(v);
    return String(v ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[m]));
}

function _getReturnShipmentKey(s) {
    return String(s?.code ?? s?.id ?? s?._id ?? s?.waybill ?? '').trim();
}

function _extractReturnMerchantRef(s) {
    if (!s) return '';
    if (typeof s.merchant === 'object' && s.merchant) {
        return s.merchant._id || s.merchant.id || s.merchant.name || s.merchant.storeName || '';
    }
    return s.merchantId || s.merchant || s.merchantName || s.customMerchant || '';
}

function _matchesMerchantLoose(store, candidateRef, targetRef) {
    const t = _retNormAr(targetRef);
    if (!t) return true;
    const c = _retNormAr(candidateRef);
    if (!c) return false;
    if (c === t || c.includes(t) || t.includes(c)) return true;

    if (typeof _wrMatchMerchant === 'function' && _wrMatchMerchant(store, candidateRef, targetRef)) {
        return true;
    }

    const merchants = (store?.users && Array.isArray(store.users.merchants))
        ? store.users.merchants
        : (Array.isArray(store?.merchants) ? store.merchants : []);

    const mObj = merchants.find(m => m && [m.id, m._id, m.name, m.storeName, m.username].some(v => _retNormAr(v) === t));
    if (!mObj) return false;

    const refs = [mObj.id, mObj._id, mObj.name, mObj.storeName, mObj.username]
        .filter(Boolean)
        .map(_retNormAr);
    return refs.includes(c);
}

function _getAssignableReturnsForMerchant(store, merchantRef) {
    const shipments = Array.isArray(store?.shipments) ? store.shipments : [];
    const norm = (v) => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    const target = norm(
        typeof merchantRef === 'object'
            ? (merchantRef?.id || merchantRef?.name || '')
            : merchantRef
    );

    return shipments.filter((s) => {
        if (!s || s.isDeleted || s.assignedToMerchant || s.merchantReturned || s.returnSettled) {
            return false;
        }

        const mRef = typeof _extractReturnMerchantRef === 'function' ? _extractReturnMerchantRef(s) : '';
        const looseOk = typeof _matchesMerchantLoose === 'function'
            ? _matchesMerchantLoose(store, mRef, merchantRef)
            : false;

        const candidates = [
            s.merchantId,
            s.merchantCode,
            typeof s.merchant === 'object' ? s.merchant?.id : s.merchant,
            s.merchantName,
            mRef
        ].map(norm).filter(Boolean);

        const merchantOk = looseOk || (!target ? true : candidates.includes(target));
        if (!merchantOk) return false;

        const st = norm(s.status);
        const whOk = Boolean(
            s.warehouseApproved ||
            s.warehouseReturnStatus === 'approved' ||
            s.warehouseReceived ||
            st === 'في المخزن'
        );
        const text = [s.status, s.statusReason, s.returnReason, s.notes, s.note].join(' ');
        const retOk = (typeof isReturnStatus === 'function' && isReturnStatus(s)) ||
            /مرتجع|رفض|ملغي|مؤجل|مخزن/i.test(text);

        return whOk || retOk;
    });
}

function _syncExternalSelectedReturns(sourceSet) {
    const cleanSet = new Set(Array.from(sourceSet || []).map(v => String(v || '').trim()).filter(Boolean));
    window._selectedReturnIds = cleanSet;
    if (typeof _selectedReturnIds !== 'undefined' && _selectedReturnIds instanceof Set) {
        _selectedReturnIds.clear();
        cleanSet.forEach(id => _selectedReturnIds.add(id));
    }
    if (typeof selectedReturnShipmentIds !== 'undefined' && selectedReturnShipmentIds instanceof Set) {
        selectedReturnShipmentIds.clear();
        cleanSet.forEach(id => selectedReturnShipmentIds.add(id));
    }
}

function _getCurrentSelectedReturnsSet() {
    if (window._selectedReturnIds instanceof Set) return window._selectedReturnIds;
    if (typeof _selectedReturnIds !== 'undefined' && _selectedReturnIds instanceof Set) return _selectedReturnIds;
    if (typeof selectedReturnShipmentIds !== 'undefined' && selectedReturnShipmentIds instanceof Set) return selectedReturnShipmentIds;
    return new Set();
}

function _fallbackHandoverAndLog(store, merchantRef, selectedSet) {
    const actor =
        (typeof resolveReturnActorName === 'function' && resolveReturnActorName()) ||
        (typeof currentUser !== 'undefined' && currentUser?.name) ||
        'الإدارة';
    const nowIso = new Date().toISOString();
    let total = 0;
    let count = 0;
    const shipmentIds = [];
    const items = [];

    (store.shipments || []).forEach(s => {
        if (!s || s.isDeleted || s.assignedToMerchant) return;
        const key = _getReturnShipmentKey(s);
        if (!selectedSet.has(key)) return;

        const codVal = typeof parseNumericAmount === 'function'
            ? parseNumericAmount(s.cod ?? s.amount, 0)
            : (Number(s.cod ?? s.amount ?? 0) || 0);
        const shipVal = typeof parseNumericAmount === 'function'
            ? parseNumericAmount(s.shippingFee ?? s.mShip, 50)
            : (Number(s.shippingFee ?? s.mShip ?? 50) || 0);
        const deduct = codVal + shipVal;

        s.assignedToMerchant = true;
        s.assignedAt = nowIso.slice(0, 10);
        s.assignedBy = actor;
        s.status = 'تم التسليم للتاجر';

        if (typeof appendShipmentLifecycleEvent === 'function') {
            appendShipmentLifecycleEvent(s, 'return_assigned_to_merchant', actor, { deduction: deduct });
        }

        total += deduct;
        count++;
        shipmentIds.push(key);
        items.push({
            id: key,
            waybill: s.waybill || s.trackingNumber || key,
            customer: s.recipientName || s.customer || s.customerName || '',
            phone: s.recipientPhone || s.phone || s.customerPhone || '',
            city: s.city || s.governorate || '',
            courier: s.courier || s.courierName || '',
            reason: s.statusReason || s.returnReason || s.status || 'مرتجع',
            cod: codVal,
            shipping: shipVal
        });
    });

    if (count === 0) return false;

    const merchantsList = (store?.users && Array.isArray(store.users.merchants))
        ? store.users.merchants
        : (Array.isArray(store?.merchants) ? store.merchants : []);
    const mObj = merchantsList.find(m => m && _matchesMerchantLoose(store, m.name || m.id || m._id, merchantRef));
    if (mObj) {
        const curWallet = typeof parseNumericAmount === 'function'
            ? parseNumericAmount(mObj.wallet, 0)
            : (Number(mObj.wallet) || 0);
        mObj.wallet = curWallet - total;
    }

    if (!Array.isArray(store.returnLogs)) store.returnLogs = [];
    store.returnLogs.unshift({
        id: 'RET-' + Date.now(),
        merchant: mObj?.name || merchantRef || 'غير محدد',
        merchantId: mObj?.id || mObj?._id || '',
        by: actor,
        isoDate: nowIso,
        time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        date: new Date().toLocaleString('ar-EG'),
        count,
        totalDeducted: total,
        shipmentIds,
        items
    });

    if (typeof saveDataSafe === 'function') saveDataSafe();
    else if (typeof saveData === 'function') saveData(store);
    return true;
}

function renderReturnsHandoverActionBar(hostId, merchantRef) {
    const host = document.getElementById(hostId);
    if (!host) return;

    const store = (typeof getReturnsStore === 'function')
        ? getReturnsStore()
        : (window.appData || (typeof appData !== 'undefined' ? appData : {}));

    const currentSet = _getCurrentSelectedReturnsSet();
    _syncExternalSelectedReturns(currentSet);

    const list = _getAssignableReturnsForMerchant(store, merchantRef);
    const selectedItems = list.filter(s => window._selectedReturnIds.has(_getReturnShipmentKey(s)));
    const codSum = selectedItems.reduce((a, s) => a + (Number(s.cod ?? s.amount ?? 0) || 0), 0);
    const shipSum = selectedItems.reduce((a, s) => a + (Number(s.shippingFee ?? s.mShip ?? 50) || 0), 0);
    const totalSum = codSum + shipSum;

    host.innerHTML = `
        <div class="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 space-y-3 text-xs" dir="rtl">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="font-bold text-rose-950">
                    محدد: <span id="${hostId}_selCount">${selectedItems.length}</span> / ${list.length} مرتجع
                    <span class="mx-2 text-slate-400">|</span>
                    خصم متوقع: <span class="font-black text-rose-700">${totalSum.toLocaleString()} ج.م</span>
                    <span class="text-[11px] text-slate-600">(${codSum} COD + ${shipSum} شحن)</span>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <button type="button" id="${hostId}_selAll" class="px-3 py-1.5 rounded-xl bg-white border border-slate-300 font-bold text-slate-800">
                        تحديد الكل
                    </button>
                    <button type="button" id="${hostId}_clearAll" class="px-3 py-1.5 rounded-xl bg-white border border-slate-300 font-bold text-slate-700">
                        إلغاء التحديد
                    </button>
                    <button type="button" id="${hostId}_assignBtn" class="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black shadow">
                        إسناد المحدد + خصم
                    </button>
                </div>
            </div>

            <div class="border rounded-xl overflow-x-auto bg-white max-h-56 overflow-y-auto">
                <table class="w-full text-right text-[11px]">
                    <thead class="bg-slate-100 text-slate-700 sticky top-0">
                        <tr>
                            <th class="p-2 text-center w-10">✓</th>
                            <th class="p-2">الكود</th>
                            <th class="p-2">التاجر</th>
                            <th class="p-2">العميل</th>
                            <th class="p-2">السبب</th>
                            <th class="p-2">COD</th>
                            <th class="p-2">شحن</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y">
                        ${list.length ? list.map(s => {
                            const key = _getReturnShipmentKey(s);
                            const checked = window._selectedReturnIds.has(key) ? 'checked' : '';
                            const mName = s.merchantName || (typeof s.merchant === 'object' ? s.merchant?.name : s.merchant) || _extractReturnMerchantRef(s) || '-';
                            const cod = Number(s.cod ?? s.amount ?? 0) || 0;
                            const ship = Number(s.shippingFee ?? s.mShip ?? 50) || 0;
                            return `
                                <tr class="hover:bg-slate-50">
                                    <td class="p-2 text-center">
                                        <input type="checkbox" class="ret-pick-cb w-4 h-4 accent-rose-600 cursor-pointer" data-ret-key="${_retEsc(key)}" ${checked}>
                                    </td>
                                    <td class="p-2 font-bold">${_retEsc(key)}</td>
                                    <td class="p-2">${_retEsc(mName)}</td>
                                    <td class="p-2">${_retEsc(s.customer || s.customerName || s.recipientName || '-')}</td>
                                    <td class="p-2 text-rose-600 font-bold">${_retEsc(s.statusReason || s.returnReason || s.status || 'مرتجع')}</td>
                                    <td class="p-2 font-bold">${_retEsc(cod)}</td>
                                    <td class="p-2 text-blue-600 font-bold">${_retEsc(ship)}</td>
                                </tr>
                            `;
                        }).join('') : `
                            <tr><td colspan="7" class="p-4 text-center text-slate-400">لا توجد مرتجعات جاهزة للإسناد</td></tr>
                        `}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    host.querySelectorAll('.ret-pick-cb').forEach(cb => {
        cb.addEventListener('change', () => {
            const key = String(cb.getAttribute('data-ret-key') || '').trim();
            if (!key) return;
            const nextSet = new Set(window._selectedReturnIds);
            if (cb.checked) nextSet.add(key);
            else nextSet.delete(key);
            _syncExternalSelectedReturns(nextSet);
            renderReturnsHandoverActionBar(hostId, merchantRef);
        });
    });

    document.getElementById(`${hostId}_selAll`)?.addEventListener('click', () => {
        const nextSet = new Set(list.map(_getReturnShipmentKey).filter(Boolean));
        _syncExternalSelectedReturns(nextSet);
        renderReturnsHandoverActionBar(hostId, merchantRef);
    });

    document.getElementById(`${hostId}_clearAll`)?.addEventListener('click', () => {
        _syncExternalSelectedReturns(new Set());
        renderReturnsHandoverActionBar(hostId, merchantRef);
    });

    document.getElementById(`${hostId}_assignBtn`)?.addEventListener('click', () => {
        const selectedSet = new Set(window._selectedReturnIds);
        if (selectedSet.size === 0) {
            alert('حدد شحنة واحدة على الأقل الأول');
            return;
        }
        if (typeof _currentReturnMerchant !== 'undefined' && merchantRef) {
            _currentReturnMerchant = merchantRef;
        }

        let handled = false;
        if (typeof assignSelectedReturns === 'function') {
            assignSelectedReturns();
            handled = true;
        } else if (typeof processMerchantReturnsHandover === 'function') {
            activeReturnMerchant = merchantRef;
            selectedReturnShipmentIds = new Set(selectedSet);
            processMerchantReturnsHandover();
            handled = true;
        }

        const latestStore = (typeof getReturnsStore === 'function')
            ? getReturnsStore()
            : (window.appData || (typeof appData !== 'undefined' ? appData : {}));
        const stillUnassigned = selectedItems.some(s => !s.assignedToMerchant);
        if (!handled || stillUnassigned) {
            _fallbackHandoverAndLog(latestStore, merchantRef, selectedSet);
        }

        _syncExternalSelectedReturns(new Set());
        renderReturnsHandoverActionBar(hostId, merchantRef);
        if (typeof renderWarehouseReturns === 'function') renderWarehouseReturns();
        if (typeof renderReturnMemorySection === 'function' && document.getElementById('returnMemoryModalHost')) {
            renderReturnMemorySection('returnMemoryModalHost', { merchantFilter: merchantRef });
        }
    });
}
window.renderReturnsHandoverActionBar = renderReturnsHandoverActionBar;

function renderReturnMemorySection(containerId, options = {}) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const activeEl = document.activeElement;
    const isSearchFocused = activeEl?.id === `${containerId}_search`;
    const selStart = isSearchFocused ? activeEl.selectionStart : null;
    const selEnd = isSearchFocused ? activeEl.selectionEnd : null;

    const store = window.appData || (typeof appData !== 'undefined' ? appData : {});
    const entries = typeof buildReturnMemoryEntries === 'function' ? buildReturnMemoryEntries(store) : [];

    const baseMerchantFilter = String(options.merchantFilter || '').trim();
    const stateKey = `__retMemState_${containerId}`;
    window[stateKey] = window[stateKey] || {
        query: '',
        date: '',
        useLatestByDefault: true,
        showAllMerchants: !baseMerchantFilter,
        lastBaseMerchant: baseMerchantFilter
    };
    const state = window[stateKey];

    if (state.lastBaseMerchant !== baseMerchantFilter) {
        state.lastBaseMerchant = baseMerchantFilter;
        state.showAllMerchants = !baseMerchantFilter;
    }

    const effectiveMerchantFilter = state.showAllMerchants ? '' : baseMerchantFilter;
    const scopedEntries = effectiveMerchantFilter
        ? entries.filter(e => _matchesMerchantLoose(store, e.merchantId || e.merchant, effectiveMerchantFilter))
        : entries;

    const datedKeys = scopedEntries
        .map(e => e.dateKey)
        .filter(k => k && k !== 'غير محدد')
        .sort((a, b) => b.localeCompare(a));

    const latestDateKey = datedKeys[0] || '';
    const activeDate = state.date || (state.useLatestByDefault ? latestDateKey : '');
    const query = _retNormAr(state.query);

    const filtered = scopedEntries.filter(entry => {
        if (activeDate && entry.dateKey !== activeDate) return false;
        if (query) {
            const blob = _retNormAr(entry.searchBlob);
            const tokens = query.split(/\s+/).filter(Boolean);
            return tokens.every(t => blob.includes(t));
        }
        return true;
    });

    const groupedByDay = new Map();
    filtered.forEach(entry => {
        if (!groupedByDay.has(entry.dateKey)) groupedByDay.set(entry.dateKey, []);
        groupedByDay.get(entry.dateKey).push(entry);
    });

    const dayKeys = Array.from(groupedByDay.keys()).sort((a, b) => b.localeCompare(a));
    const scopeLabel = effectiveMerchantFilter ? `تاجر: ${baseMerchantFilter}` : 'جميع التجار';
    const dateLabel = activeDate ? `آخر/محدد يوم (${activeDate})` : 'جميع الأيام';

    container.innerHTML = `
        <div class="bg-white border border-slate-200 rounded-2xl p-4 space-y-4 text-xs" dir="rtl">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                <div>
                    <h3 class="font-black text-slate-800 text-sm flex items-center gap-2">
                        <i class="fa-solid fa-clock-rotate-left text-rose-600"></i>
                        ذاكرة عمليات المرتجعات
                    </h3>
                    <p class="text-[11px] text-slate-500 mt-0.5">
                        المعروض حالياً: ${_retEsc(scopeLabel)} • ${_retEsc(dateLabel)}
                    </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <span class="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 font-bold">
                        ${filtered.length} عملية
                    </span>
                    ${baseMerchantFilter ? `
                        <button type="button" id="${containerId}_toggleMerchantsBtn" class="px-3 py-1.5 rounded-xl font-bold text-[11px] ${state.showAllMerchants ? 'bg-rose-600 text-white' : 'bg-slate-200 text-slate-800'}">
                            ${state.showAllMerchants ? 'التاجر الحالي فقط' : 'كل التجار'}
                        </button>
                    ` : ''}
                    <button type="button" id="${containerId}_showAllBtn" class="px-3 py-1.5 rounded-xl bg-slate-800 text-white font-bold text-[11px]">
                        كل الأيام
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div class="md:col-span-2">
                    <input type="text" id="${containerId}_search" value="${_retEsc(state.query)}"
                        placeholder="بحث بكود، اسم تاجر، اسم عميل، رقم عميل، محافظة، مندوب، سبب، أو مبلغ..."
                        class="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-rose-500" />
                </div>
                <div>
                    <input type="date" id="${containerId}_date" dir="ltr" value="${_retEsc(activeDate)}"
                        class="w-full px-3 py-2 rounded-xl border border-slate-200 text-left focus:outline-none focus:border-rose-500" />
                </div>
            </div>

            <div class="space-y-4">
                ${dayKeys.length ? dayKeys.map(day => {
                    const dayEntries = groupedByDay.get(day) || [];
                    const dayTotalDeducted = dayEntries.reduce((s, e) => s + e.totalDeducted, 0);
                    const dayTotalCount = dayEntries.reduce((s, e) => s + e.count, 0);

                    return `
                        <div class="border border-slate-200 rounded-2xl overflow-hidden">
                            <div class="bg-slate-100 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 font-bold text-slate-800">
                                <span>يوم: ${_retEsc(day)}</span>
                                <span class="text-[11px] text-rose-700">
                                    ${dayTotalCount} مرتجع | إجمالي الخصم: ${dayTotalDeducted.toLocaleString()} ج.م
                                </span>
                            </div>
                            <div class="divide-y bg-white">
                                ${dayEntries.map(entry => `
                                    <div class="p-3.5 space-y-2.5">
                                        <div class="flex flex-wrap items-center justify-between gap-2">
                                            <div class="flex flex-wrap items-center gap-2">
                                                <span class="font-black text-slate-900">${_retEsc(entry.merchant)}</span>
                                                <span class="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-[11px]">#${_retEsc(entry.id)}</span>
                                                <span class="text-[11px] text-slate-500">بواسطة: <b>${_retEsc(entry.actor)}</b></span>
                                            </div>
                                            <div class="text-[11px] text-slate-500">
                                                ${_retEsc(entry.dateKey)}${entry.timeText ? ` • ${_retEsc(entry.timeText)}` : ''}
                                                <span class="mr-2 font-black text-rose-700">خصم: ${entry.totalDeducted.toLocaleString()} ج.م</span>
                                            </div>
                                        </div>
                                        <div class="border rounded-xl overflow-x-auto">
                                            <table class="w-full text-right text-[11px]">
                                                <thead class="bg-slate-50 text-slate-600">
                                                    <tr>
                                                        <th class="p-2">الكود</th><th class="p-2">العميل</th><th class="p-2">الهاتف</th>
                                                        <th class="p-2">المحافظة</th><th class="p-2">المندوب</th><th class="p-2">السبب</th>
                                                        <th class="p-2">COD</th><th class="p-2">شحن</th>
                                                    </tr>
                                                </thead>
                                                <tbody class="divide-y">
                                                    ${entry.items.length ? entry.items.map(it => `
                                                        <tr>
                                                            <td class="p-2 font-bold">${_retEsc(it.waybill || it.id || '-')}</td>
                                                            <td class="p-2">${_retEsc(it.customer || '-')}</td>
                                                            <td class="p-2">${_retEsc(it.phone || '-')}</td>
                                                            <td class="p-2">${_retEsc(it.city || '-')}</td>
                                                            <td class="p-2">${_retEsc(it.courier || '-')}</td>
                                                            <td class="p-2 text-rose-600 font-bold">${_retEsc(it.reason || '-')}</td>
                                                            <td class="p-2 font-bold">${_retEsc(it.cod ?? 0)}</td>
                                                            <td class="p-2 text-blue-600 font-bold">${_retEsc(it.shipping ?? 0)}</td>
                                                        </tr>
                                                    `).join('') : `
                                                        <tr><td colspan="8" class="p-2.5 text-center text-slate-400">لا توجد تفاصيل شحنات محفوظة في هذا السجل (${entry.count} شحنة)</td></tr>
                                                    `}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    `;
                }).join('') : `
                    <div class="text-center py-8 text-slate-400 border border-dashed rounded-2xl">
                        لا توجد عمليات مرتجعات مطابقة للبحث أو التاريخ المحدد.
                    </div>
                `}
            </div>
        </div>
    `;

    const searchInput = document.getElementById(`${containerId}_search`);
    searchInput?.addEventListener('input', (e) => {
        state.query = e.target.value || '';
        renderReturnMemorySection(containerId, options);
    });
    if (isSearchFocused && searchInput) {
        searchInput.focus();
        if (typeof selStart === 'number' && typeof selEnd === 'number') {
            try { searchInput.setSelectionRange(selStart, selEnd); } catch (_) {}
        }
    }

    document.getElementById(`${containerId}_date`)?.addEventListener('change', (e) => {
        state.date = e.target.value || '';
        state.useLatestByDefault = !state.date;
        renderReturnMemorySection(containerId, options);
    });
    document.getElementById(`${containerId}_showAllBtn`)?.addEventListener('click', () => {
        state.date = '';
        state.useLatestByDefault = false;
        renderReturnMemorySection(containerId, options);
    });
    document.getElementById(`${containerId}_toggleMerchantsBtn`)?.addEventListener('click', () => {
        state.showAllMerchants = !state.showAllMerchants;
        renderReturnMemorySection(containerId, options);
    });
}
window.renderReturnMemorySection = renderReturnMemorySection;

function openReturnHandoverMemoryModal(merchantFilter = '') {
    const modalId = 'returnHandoverMemoryModal';
    document.getElementById(modalId)?.remove();

    const html = `
        <div id="${modalId}" class="fixed inset-0 bg-slate-900/70 z-[999999] flex items-center justify-center p-4 backdrop-blur-sm">
            <div class="bg-white rounded-3xl shadow-2xl max-w-5xl w-full p-5 max-h-[90vh] overflow-y-auto space-y-3">
                <div class="flex items-center justify-between border-b pb-3">
                    <div class="font-black text-slate-800 text-sm">ذاكرة عمليات المرتجعات والإسناد</div>
                    <button type="button" onclick="document.getElementById('${modalId}').remove()" class="text-slate-400 hover:text-slate-700 text-lg">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
                <div id="returnHandoverPickerHost" class="mb-3"></div>
                <div id="returnMemoryModalHost"></div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', html);
    renderReturnsHandoverActionBar('returnHandoverPickerHost', merchantFilter);
    renderReturnMemorySection('returnMemoryModalHost', { merchantFilter });
}
window.openReturnHandoverMemoryModal = openReturnHandoverMemoryModal;


function resolveSafiraApiBase() {
    const direct = [
        window.API_BASE_URL,
        window.API_URL,
        window.BACKEND_URL,
        localStorage.getItem('safira_api_base'),
        localStorage.getItem('API_BASE_URL')
    ]
        .map((v) => String(v || '').trim().replace(/\/+$/, ''))
        .find(Boolean);
    if (direct) return direct;

    try {
        const entries = performance.getEntriesByType('resource') || [];
        const apiMarkers = ['/api/shipments', '/api/merchants', '/api/couriers', '/api/finance', '/api/sync'];
        for (let i = entries.length - 1; i >= 0; i--) {
            const name = String(entries[i]?.name || '');
            for (const marker of apiMarkers) {
                const idx = name.indexOf(marker);
                if (idx !== -1) return name.slice(0, idx + 4);
            }
        }
    } catch (_) {}

    return 'https://safira-logistic.vercel.app/api';
}

async function pushReturnApprovalToCloud(item, patch) {
    if (!item) return false;

    const baseUrl = resolveSafiraApiBase().replace(/\/+$/, '');
    const rawId = String(item.id || item._id || item.code || item.waybill || '').trim();
    const id = encodeURIComponent(rawId);
    if (!id) return false;

    const headers = { 'Content-Type': 'application/json' };
    const token =
        window.authToken ||
        localStorage.getItem('safira_token') ||
        localStorage.getItem('token');
    if (token) headers.Authorization = `Bearer ${token}`;

    const payload = JSON.stringify({
        id: rawId,
        code: item.code,
        waybill: item.waybill,
        ...patch,
        lifecycleHistory: item.lifecycleHistory,
        history: item.history
    });

    const endpoints = [
        `${baseUrl}/shipments-status?id=${id}`,
        `${baseUrl}/shipments?id=${id}`
    ];

    for (const url of endpoints) {
        try {
            const res = await fetch(url, {
                method: 'PATCH',
                headers,
                cache: 'no-store',
                body: payload
            });
            if (res.ok) {
                const data = await res.json().catch(() => null);
                return Boolean(data?.success !== false);
            }
            if (res.status !== 404 && res.status !== 405) {
                return false;
            }
        } catch (_) {}
    }

    return false;
}
window.pushReturnApprovalToCloud = pushReturnApprovalToCloud;


// ==========================================
// دالة موحدة لاعتماد استلام المرتجع في المخزن + حفظ سحابي
// ==========================================
window.approveWarehouseReturn = async function (codeOrId) {
    const targetKey = String(codeOrId ?? '').trim();
    if (!targetKey) return;

    const currentUser =
        window.currentUser ||
        window.appData?.currentUser ||
        JSON.parse(localStorage.getItem('safira_current_user') || 'null') ||
        {};
    const role = String(currentUser.role || currentUser.userRole || '').toLowerCase();
    const perms = Array.isArray(currentUser.permissions) ? currentUser.permissions : [];

    const canApprove =
        typeof window.hasWarehouseApprovePermission === 'function'
            ? Boolean(window.hasWarehouseApprovePermission(currentUser))
            : typeof hasPermission === 'function'
                ? Boolean(hasPermission('warehouse_approve')) ||
                  ['owner', 'admin', 'manager', 'warehouse', 'warehouse_manager'].includes(role) ||
                  perms.includes('*')
                : !role ||
                  ['owner', 'admin', 'manager', 'warehouse', 'warehouse_manager'].includes(role) ||
                  perms.includes('warehouse_approve') ||
                  perms.includes('*');

    if (!canApprove) {
        if (typeof showNotification === 'function') {
            showNotification('لا تملك صلاحية اعتماد مرتجعات المخزن', 'error');
        }
        return;
    }

    const store = typeof getWarehouseStore === 'function' ? getWarehouseStore() : window.appData;
    const sourceList = typeof getWarehouseReturnsSourceList === 'function' ? getWarehouseReturnsSourceList() : [];
    const fallbackList = Array.isArray(store?.shipments)
        ? store.shipments
        : Array.isArray(window.appData?.shipments)
            ? window.appData.shipments
            : [];

    const matchFn = (s) =>
        s &&
        !s.isDeleted &&
        [s.code, s.id, s._id, s.waybill]
            .filter((v) => v !== undefined && v !== null)
            .some((v) => String(v).trim() === targetKey);

    const item = sourceList.find(matchFn) || fallbackList.find(matchFn);
    if (!item) {
        if (typeof showNotification === 'function') {
            showNotification('تعذر العثور على المرتجع ' + targetKey, 'warning');
        }
        return;
    }

    if (item.warehouseApproved === true && item.warehouseReturnStatus === 'approved') {
        if (typeof showNotification === 'function') {
            showNotification('المرتجع ' + targetKey + ' معتمد مسبقاً', 'info');
        }
        return;
    }

    const nowIso = new Date().toISOString();
    const actor =
        typeof getWarehouseReturnApproverName === 'function'
            ? getWarehouseReturnApproverName()
            : typeof getCurrentUserName === 'function'
                ? getCurrentUserName()
                : currentUser.name || currentUser.username || 'المخزن';

    const patch = {
        warehouseApproved: true,
        warehouseReturnStatus: 'approved',
        warehouseApprovedAt: nowIso,
        warehouseReceivedAt: nowIso,
        warehouseApprovedBy: actor,
        status: 'في المخزن',
        updatedAt: nowIso
    };

    Object.assign(item, patch);

    if (typeof syncItemToStoreShipments === 'function') {
        syncItemToStoreShipments(targetKey, patch);
    }

    if (typeof appendShipmentLifecycleEvent === 'function') {
        appendShipmentLifecycleEvent(item, 'warehouse_return_approved', actor, { status: 'في المخزن' });
    }

    let savedLocal = false;
    if (typeof saveWarehouseReturnsChanges === 'function') {
        await saveWarehouseReturnsChanges();
        savedLocal = true;
    } else if (typeof saveDataSafe === 'function') {
        saveDataSafe();
        savedLocal = true;
    } else if (typeof saveData === 'function') {
        saveData(store);
        savedLocal = true;
    }

    // دفع التحديث للسحابة باستخدام الدوال الفعلية المتاحة في المشروع
    const realPushers = [
        { name: 'saveWarehouseReturnsChanges', fn: window.saveWarehouseReturnsChanges, arg: item },
        { name: 'runLockedCloudSync', fn: window.runLockedCloudSync, arg: 'warehouse_return_approved' }
    ].filter((entry) => typeof entry.fn === 'function');

  let pushed = savedLocal;
    for (const entry of realPushers) {
        try {
            if (entry.name === 'saveWarehouseReturnsChanges') {
                if (!savedLocal) {
                    await entry.fn();
                    pushed = true;
                }
                continue;
            }
            if (entry.name === 'runLockedCloudSync') {
                // لا تستدعِ runLockedCloudSync بتمرير string لأنها تتوقع fetcher function
                continue;
            }
            await entry.fn(entry.arg);
            pushed = true;
        } catch (err) {
            console.warn('Warehouse return sync warning:', err);
        }
    }

    if (typeof refreshWarehouseReturnsUiAfterChange === 'function') {
        refreshWarehouseReturnsUiAfterChange();
    } else {
        if (typeof renderWarehouseReturns === 'function') renderWarehouseReturns();
        if (typeof renderWarehouseReturnsTable === 'function') renderWarehouseReturnsTable();
    }

    if (typeof showNotification === 'function') {
        if (pushed) {
            showNotification('تم اعتماد المرتجع ' + targetKey + ' وحفظه بنجاح', 'success');
        } else {
            showNotification(
                'تم اعتماد المرتجع ' + targetKey + ' محلياً؛ تأكد من ربط المزامنة السحابية حتى لا يُستبدل',
                'warning'
            );
        }
    }
};

// ==========================================
// نظام سجل المحذوفات الناعمة (الأرشيف الشامل)
// ==========================================
let currentDeleteCategory = 'shipments'; // القسم الافتراضي

function getSoftDeleteStorageKey(category) {
    return `safira_deleted_${category}`;
}

function getAllSoftDeletedForCategory(category) {
    const primaryKey = getSoftDeleteStorageKey(category);
    let items = [];

    try {
        const raw = JSON.parse(localStorage.getItem(primaryKey));
        if (Array.isArray(raw)) items = items.concat(raw);
    } catch (e) {}

    // دمج أي مفاتيح قديمة أو بديلة خاصة بالمالية أو الأقسام الأخرى إن وُجدت
    const fallbackKeysByCategory = {
        finance: ['safira_deleted_incomes', 'safira_deleted_expenses', 'deleted_finance', 'deletedFinance'],
        shipments: ['deleted_shipments', 'deletedShipments'],
        merchants: ['deleted_merchants', 'deletedMerchants'],
        couriers: ['deleted_couriers', 'deletedCouriers']
    };

    const extraKeys = fallbackKeysByCategory[category] || [];
    extraKeys.forEach(k => {
        try {
            const extra = JSON.parse(localStorage.getItem(k));
            if (Array.isArray(extra)) {
                extra.forEach(entry => {
                    const id = entry?.id || entry?._id || entry?.code;
                    const exists = items.some(x => String(x?.id || x?._id || x?.code) === String(id));
                    if (!exists) items.push(entry);
                });
            }
        } catch (e) {}
    });

    return items;
}

function recordSoftDelete(category, item, reason = 'لم يتم ذكر السبب', deletedBy = null) {
    if (!category || !item) return;
    const key = getSoftDeleteStorageKey(category);
    let list = [];
    try {
        const parsed = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(parsed)) list = parsed;
    } catch (e) {}

    const actor =
        deletedBy ||
        (typeof currentUser !== 'undefined' && (currentUser?.name || currentUser?.username)) ||
        'النظام';

    const archivedItem = {
        ...item,
        _archiveCategory: category,
        deletedAt: item.deletedAt || new Date().toLocaleString('ar-EG'),
        deletedBy: item.deletedBy || actor,
        deleteReason: item.deleteReason || reason
    };

    list.unshift(archivedItem);
    try {
        localStorage.setItem(key, JSON.stringify(list));
    } catch (e) {}

    if (currentDeleteCategory === category) {
        renderSoftDeleteData();
    }
}

function switchDeleteTab(category) {
    currentDeleteCategory = category;

    ['shipments', 'merchants', 'couriers', 'finance'].forEach(cat => {
        const btn = document.getElementById(`delTab-${cat}`);
        if (btn) {
            if (cat === category) {
                btn.className = "px-3 py-1.5 rounded-lg text-xs font-bold transition bg-safira-600 text-white shadow";
            } else {
                btn.className = "px-3 py-1.5 rounded-lg text-xs font-bold transition bg-white text-slate-700 border border-slate-200 hover:bg-slate-50";
            }
        }
    });

    renderSoftDeleteData();
}

function filterSoftDeletes() {
    renderSoftDeleteData();
}

function getCategoryArabicLabel(category) {
    const labels = {
        shipments: 'شحنات',
        merchants: 'تجار',
        couriers: 'مناديب',
        finance: 'مالية'
    };
    return labels[category] || category;
}

function renderSoftDeleteData() {
    const container = document.getElementById('softDeleteCardsContainer');
    if (!container) return;

    let deletedItems = getAllSoftDeletedForCategory(currentDeleteCategory);

    const searchInput = document.getElementById('softDeleteSearchInput');
    const searchQuery = searchInput ? searchInput.value.toLowerCase().trim() : '';

    if (searchQuery) {
        deletedItems = deletedItems.filter(item => {
            try {
                return JSON.stringify(item).toLowerCase().includes(searchQuery);
            } catch (e) {
                return false;
            }
        });
    }

    if (deletedItems.length === 0) {
        container.innerHTML = `<div class="col-span-full py-12 text-center text-slate-400 text-xs font-bold">لا توجد عناصر محذوفة في هذا القسم حالياً</div>`;
        return;
    }

    const catLabel = escapeWarehouseHtml(getCategoryArabicLabel(currentDeleteCategory));
    const safeCatJs = escapeWarehouseHtml(currentDeleteCategory);

    container.innerHTML = deletedItems.map((item, index) => {
        if (!item || typeof item !== 'object') return '';
        const safeId = escapeWarehouseHtml(String(item._id || item.id || item.code || index));
        const displayTitle = escapeWarehouseHtml(item.name || item.title || item.clientName || item.customer || item.desc || '---');
        const rawVal = item.amount ?? item.totalAmount ?? item.cost ?? item.type ?? '---';
        const displayValue = escapeWarehouseHtml(rawVal);
        const displayAmountSuffix = (typeof item.amount !== 'undefined' || typeof item.totalAmount !== 'undefined') ? ' ج.م' : '';
        const itemCode = escapeWarehouseHtml(item.code || item.id || item._id || '---');
        const createdText = escapeWarehouseHtml(item.createdAt || item.date || 'غير محدد');
        const createdActor = escapeWarehouseHtml(item.createdBy || item.addedBy || 'النظام');
        const lastStatusText = escapeWarehouseHtml(item.status || item.lastStatus || 'مسجل طبيعي');
        const deletedAtText = escapeWarehouseHtml(item.deletedAt || '---');
        const deletedByText = escapeWarehouseHtml(item.deletedBy || '---');
        const deleteReasonText = escapeWarehouseHtml(item.deleteReason || 'لم يتم ذكر السبب');

        return `
        <div class="bg-white rounded-2xl p-4 border border-rose-200 shadow-sm space-y-3 relative overflow-hidden">
            <!-- شريط علوي يوضح نوع العنصر وكوده -->
            <div class="flex justify-between items-center border-b border-slate-100 pb-2">
                <span class="bg-rose-50 text-rose-700 px-2.5 py-1 rounded-lg text-[10px] font-black">
                    <i class="fa-solid fa-ban ml-1"></i> محذوف (${catLabel})
                </span>
                <span class="text-xs font-mono font-bold text-slate-600">الكود: ${itemCode}</span>
            </div>

            <!-- تفاصيل البيانات الأساسية -->
            <div class="grid grid-cols-2 gap-2 text-xs">
                <div><span class="text-slate-400">الاسم / البيان:</span> <span class="font-bold text-slate-800">${displayTitle}</span></div>
                <div><span class="text-slate-400">القيمة / النوع:</span> <span class="font-bold text-slate-800">${displayValue}${displayAmountSuffix}</span></div>
            </div>

            <!-- تفاصيل الدورة الكاملة (متى أُضيف ومَنْ أضافه) -->
            <div class="bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-[11px] space-y-1">
                <div class="font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <i class="fa-solid fa-history text-safira-600"></i> دورة حياة العنصر داخل الشركة:
                </div>
                <div class="text-slate-600">➕ <strong>تاريخ الإضافة:</strong> ${createdText} | <strong>بواسطة:</strong> ${createdActor}</div>
                <div class="text-slate-600">🔄 <strong>آخر حالة / مسار:</strong> ${lastStatusText}</div>
            </div>

            <!-- تفاصيل الحذف (متى، ومَنْ، والسبب) -->
            <div class="bg-rose-50/50 p-2.5 rounded-xl border border-rose-100 text-[11px] space-y-1">
                <div class="font-bold text-rose-800 mb-1 flex items-center gap-1">
                    <i class="fa-solid fa-triangle-exclamation text-rose-600"></i> تفاصيل عملية الحذف:
                </div>
                <div class="text-rose-900">🗑️ <strong>تاريخ الحذف:</strong> ${deletedAtText} | <strong>المسؤول:</strong> ${deletedByText}</div>
                <div class="text-rose-900">💬 <strong>سبب الحذف:</strong> <span class="italic font-bold">${deleteReasonText}</span></div>
            </div>

            <!-- أزرار الاسترجاع والحذف النهائي -->
            <div class="flex justify-end items-center gap-2 pt-2 border-t border-slate-100">
                <button type="button" onclick="restoreDeletedItem('${safeCatJs}', '${safeId}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-sm">
                    <i class="fa-solid fa-rotate-left"></i> استعادة العنصر
                </button>
                <button type="button" onclick="permanentDeleteItem('${safeCatJs}', '${safeId}')" class="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-sm">
                    <i class="fa-solid fa-trash-can"></i> حذف نهائي
                </button>
            </div>
        </div>
    `;
    }).join('');
}

async function permanentDeleteItem(category, itemId) {
    const primaryKey = getSoftDeleteStorageKey(category);
    let deletedList = [];
    try {
        const parsed = JSON.parse(localStorage.getItem(primaryKey));
        if (Array.isArray(parsed)) deletedList = parsed;
    } catch (e) {}

    const itemIndex = deletedList.findIndex(
        x => x && String(x._id || x.id || x.code) === String(itemId)
    );
    if (itemIndex === -1) return;

    const item = deletedList[itemIndex];
    const store = getWarehouseStore();

    const expectedPass = (store && store.ownerPassword) || localStorage.getItem('safira_owner_password');
    if (expectedPass) {
        const entered = prompt(`تحذير: سيتم حذف السجل (${itemId}) نهائياً من قاعدة البيانات MongoDB ولا يمكن استعادته.\nأدخل كلمة مرور الأونر للتأكيد:`);
        if (entered === null) return;
        if (entered !== expectedPass) {
            if (typeof showNotification === 'function') {
                showNotification('كلمة مرور الأونر غير صحيحة، تم إلغاء الحذف النهائي', 'error');
            }
            return;
        }
    } else if (!confirm(`هل أنت متأكد من الحذف النهائي للسجل (${itemId}) من قاعدة البيانات؟ لا يمكن التراجع عن هذا الإجراء.`)) {
        return;
    }

    const rawBase = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
        ? API_BASE_URL
        : ((typeof window !== 'undefined' && (window.API_URL || window.API_BASE_URL)) || 'https://safira-logistic.vercel.app/api');
    const apiBase = String(rawBase).replace(/\/+$/, '');
    const financeEndpoint = apiBase.endsWith('/api') ? `${apiBase}/finance` : `${apiBase}/api/finance`;
    const targetId = item._id || item.id;

    try {
        if (category === 'finance' && targetId) {
            const isExpense =
                item.type === 'expenses' ||
                item.type === 'expense' ||
                String(item.id || '').startsWith('EXP');
            const colType = isExpense ? 'expenses' : 'revenues';

            const res = await fetch(`${financeEndpoint}?id=${encodeURIComponent(targetId)}&type=${encodeURIComponent(colType)}`, {
                method: 'DELETE'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || data.success === false) {
                throw new Error(data.message || 'فشل الحذف النهائي من قاعدة البيانات');
            }
        }

        deletedList.splice(itemIndex, 1);
        try {
            localStorage.setItem(primaryKey, JSON.stringify(deletedList));
        } catch (e) {}

        if (typeof saveData === 'function' && store) {
            saveData(store);
        }
        renderSoftDeleteData();

        if (typeof showNotification === 'function') {
            showNotification('تم الحذف النهائي من قاعدة البيانات بنجاح 🗑️', 'success');
        }
    } catch (error) {
        console.error('Permanent Delete Error:', error);
        if (typeof showNotification === 'function') {
            showNotification(error.message || 'حدث خطأ أثناء الحذف النهائي من السيرفر', 'error');
        }
    }
}
window.permanentDeleteItem = permanentDeleteItem;

// دالة استعادة العنصر المحذوف وإعادته للنظام الأساسي
function restoreDeletedItem(category, itemId) {
    if (!confirm(`هل أنت متأكد من رغبتك في استعادة هذا العنصر (${itemId}) إلى النظام؟`)) return;

    const primaryKey = getSoftDeleteStorageKey(category);
    let deletedList = [];
    try {
        const parsed = JSON.parse(localStorage.getItem(primaryKey));
        if (Array.isArray(parsed)) deletedList = parsed;
    } catch (e) {}

    const itemIndex = deletedList.findIndex(
        x => x && String(x._id || x.id || x.code) === String(itemId)
    );

    if (itemIndex > -1) {
        const restoredItem = deletedList.splice(itemIndex, 1)[0];
        delete restoredItem.deletedAt;
        delete restoredItem.deletedBy;
        delete restoredItem.deleteReason;
        delete restoredItem._archiveCategory;

        try {
            localStorage.setItem(primaryKey, JSON.stringify(deletedList));
        } catch (e) {}

        const store = getWarehouseStore();
        window.appData = store;

        if (category === 'shipments') {
            if (!Array.isArray(store.shipments)) store.shipments = [];
            restoredItem.isDeleted = false;
            store.shipments.unshift(restoredItem);
            if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
        } else if (category === 'merchants') {
            if (!Array.isArray(store.merchants)) store.merchants = [];
            store.merchants.unshift(restoredItem);
            if (typeof renderMerchantsSection === 'function') renderMerchantsSection();
        } else if (category === 'couriers') {
            if (!Array.isArray(store.couriers)) store.couriers = [];
            store.couriers.unshift(restoredItem);
            if (typeof renderCouriersSection === 'function') renderCouriersSection();
        } else if (category === 'finance') {
            const isExpense =
                restoredItem.type === 'expenses' ||
                restoredItem.type === 'expense' ||
                String(restoredItem.id || '').startsWith('EXP');

            const targetArray = isExpense
                ? (Array.isArray(store.expenses) ? store.expenses : (store.expenses = []))
                : (Array.isArray(store.incomes) ? store.incomes : (store.incomes = []));

            const existsAlready = targetArray.some(
                x => String((x && (x._id || x.id)) || '') === String((restoredItem && (restoredItem._id || restoredItem.id)) || '')
            );
            if (!existsAlready) {
                targetArray.unshift(restoredItem);
            }

            if (typeof renderFinancePage === 'function') renderFinancePage();
        }

        if (typeof saveData === 'function') saveData(store);
        renderSoftDeleteData();
        if (typeof showNotification === 'function') {
            showNotification("تم استعادة العنصر بنجاح إلى النظام 🚀", "success");
        }
    }
}

// ربط الدوال بالواجهة العامة
window.switchDeleteTab = switchDeleteTab;
window.filterSoftDeletes = filterSoftDeletes;
window.renderSoftDeleteData = renderSoftDeleteData;
window.restoreDeletedItem = restoreDeletedItem;
window.recordSoftDelete = recordSoftDelete;

// استدعاء أولي لتعبئة كروت المحذوفات عند فتح الصفحة
document.addEventListener("DOMContentLoaded", () => {
    setTimeout(renderSoftDeleteData, 500);
});

function resolveMerchantApiBase() {
    if (typeof API_BASE_URL !== 'undefined' && API_BASE_URL) {
        return String(API_BASE_URL).replace(/\/+$/, '');
    }
    if (typeof API_BASE !== 'undefined' && API_BASE) {
        return String(API_BASE).replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined' && (window.API_URL || window.API_BASE_URL)) {
        return String(window.API_URL || window.API_BASE_URL).replace(/\/+$/, '');
    }
    return 'https://safira-logistic.vercel.app/api';
}

function escapeMerchantText(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeMerchantJsArg(val) {
    return String(val ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n');
}

function notifyMerchantAction(msg, type = 'info') {
    if (typeof showNotification === 'function') {
        showNotification(msg, type);
    }
}

async function approveMerchantRequest(id, merchantName, merchantPhone) {
    try {
        const shippingTypeSelect = document.getElementById(`shippingType-${id}`) || document.getElementById('merchantShippingType');
        const shippingType = shippingTypeSelect ? shippingTypeSelect.value : 'inclusive';
        const apiBase = resolveMerchantApiBase();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/merchant-requests` : `${apiBase}/api/merchant-requests`;

        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                requestId: id,
                action: 'approve',
                shippingType: shippingType
            })
        });

        if (res.ok) {
            notifyMerchantAction("تم قبول التاجر بنجاح ☁️", "success");

            if (merchantPhone) {
                const cleanPhone = String(merchantPhone).replace(/\D+/g, '');
                const formattedPhone = cleanPhone.startsWith('20')
                    ? cleanPhone
                    : (cleanPhone.startsWith('0') ? '2' + cleanPhone : '20' + cleanPhone.replace(/^0+/, ''));
                const welcomeMsg = `مرحباً بك يا ${merchantName || 'عزيزنا التاجر'} في سفيرة للشحن 🎉 تم قبول واعتماد حسابك بنجاح.`;
                window.open(`https://wa.me/${formattedPhone}?text=${encodeURIComponent(welcomeMsg)}`, '_blank');
            }

            if (typeof loadCloudData === 'function') loadCloudData();
        } else {
            notifyMerchantAction("فشل التنفيذ", "error");
        }
    } catch (e) {
        console.error("Approval error:", e);
        notifyMerchantAction("خطأ في الاتصال بالسيرفر", "error");
    }
}
window.approveMerchantRequest = approveMerchantRequest;

async function rejectMerchantRequest(id, merchantName) {
    if (!confirm(`هل أنت متأكد من رغبتك في رفض طلب التاجر (${merchantName || 'بدون اسم'})؟`)) return;

    try {
        const apiBase = resolveMerchantApiBase();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/merchant-requests` : `${apiBase}/api/merchant-requests`;

        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ requestId: id, action: 'reject' })
        });

        if (res.ok) {
            notifyMerchantAction("تم رفض طلب التاجر بنجاح ❌", "success");
            if (typeof loadCloudData === 'function') loadCloudData();
        } else {
            notifyMerchantAction("فشل تنفيذ عملية الرفض", "error");
        }
    } catch (e) {
        console.error("Rejection error:", e);
        notifyMerchantAction("خطأ في الاتصال بالسيرفر", "error");
    }
}
window.rejectMerchantRequest = rejectMerchantRequest;

function openRejectMerchantModal(id) {
    const input = document.getElementById('rejectMerchantId');
    if (input) input.value = id;
    document.getElementById('rejectMerchantModal')?.classList.remove('hidden');
}
window.openRejectMerchantModal = openRejectMerchantModal;

function closeRejectMerchantModal() {
    document.getElementById('rejectMerchantModal')?.classList.add('hidden');
}
window.closeRejectMerchantModal = closeRejectMerchantModal;

async function handleMerchantSubmit(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();

    const nameInput = document.getElementById('merchantName');
    const phoneInput = document.getElementById('merchantPhone');
    const usernameInput = document.getElementById('merchantUsername');
    const passwordInput = document.getElementById('merchantPassword');
    const shippingTypeSelect = document.getElementById('merchantShippingType');
    const extInputEl = document.getElementById('convertingExternalMerchantName');

    const name = nameInput ? nameInput.value.trim() : '';
    const phone = phoneInput ? phoneInput.value.trim() : '';
    const username = (usernameInput && usernameInput.value.trim()) ? usernameInput.value.trim() : name;
    const pass = passwordInput ? passwordInput.value : '';
    const shippingType = shippingTypeSelect ? shippingTypeSelect.value : 'inclusive';

    if (!name) {
        if (typeof notifyMerchantAction === 'function') {
            notifyMerchantAction('يرجى إدخال اسم التاجر', 'error');
        }
        return;
    }

    const pendingExt = window.__pendingExternalMerchantConversion || null;
    const extInputName = extInputEl ? extInputEl.value.trim() : '';
    const pendingExtName = String(pendingExt?.externalName || extInputName || '').trim();

    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    let merchantRecord = {
        id: Date.now(),
        name,
        phone,
        username,
        shippingType,
        status: 'active'
    };

    const normalizeKey = v => String(v ?? '').trim().toLowerCase();

    const relinkShipmentsToMerchant = (targetStore, merchantIdVal, merchantNameVal, externalNameVal) => {
        if (!targetStore || !Array.isArray(targetStore.shipments) || !externalNameVal) return;
        const extKey = normalizeKey(externalNameVal);
        const idStr = merchantIdVal ? String(merchantIdVal) : '';

        targetStore.shipments.forEach(s => {
            if (!s || s.isDeleted) return;
            const mVal = typeof s.merchant === 'object' && s.merchant
                ? (s.merchant.name || s.merchant.username || s.merchant.storeName)
                : s.merchant;
            const matches =
                (s.customMerchant && normalizeKey(s.customMerchant) === extKey) ||
                (mVal && normalizeKey(mVal) === extKey) ||
                (s.merchantName && normalizeKey(s.merchantName) === extKey);

            if (matches) {
                if (idStr) s.merchantId = idStr;
                s.merchant = merchantNameVal || externalNameVal;
                delete s.customMerchant;
            }
        });
    };

    if (store && typeof store === 'object') {
        if (!Array.isArray(store.merchants)) store.merchants = [];

        const existingIndex = store.merchants.findIndex(
            m => m && (
                normalizeKey(m.name) === normalizeKey(name) ||
                (username && normalizeKey(m.username) === normalizeKey(username))
            )
        );

        if (existingIndex >= 0) {
            merchantRecord = {
                ...store.merchants[existingIndex],
                ...merchantRecord,
                id: store.merchants[existingIndex].id || store.merchants[existingIndex]._id || merchantRecord.id
            };
            store.merchants[existingIndex] = merchantRecord;
        } else {
            store.merchants.unshift(merchantRecord);
        }

        if (pendingExtName) {
            relinkShipmentsToMerchant(store, merchantRecord.id, name, pendingExtName);
        }

        if (typeof saveDataSafe === 'function') {
            try { saveDataSafe(); } catch (e) {}
        } else if (typeof saveData === 'function') {
            try { saveData(store); } catch (e) {}
        }
    }

    if (typeof closeAddMerchantModal === 'function') {
        closeAddMerchantModal();
    } else {
        const modal = document.getElementById('addMerchantModal');
        if (modal) {
            modal.classList.add('hidden');
            modal.style.display = 'none';
        }
    }

    if (typeof renderMerchantTable === 'function') renderMerchantTable();
    if (typeof renderMerchantsSection === 'function') renderMerchantsSection();
    if (typeof notifyMerchantAction === 'function') {
        notifyMerchantAction('تم حفظ بيانات التاجر محلياً، جاري المزامنة...', 'success');
    }

    try {
        const apiBase = typeof resolveMerchantApiBase === 'function'
            ? resolveMerchantApiBase()
            : (typeof API_BASE_URL !== 'undefined' ? String(API_BASE_URL).replace(/\/+$/, '') : '');

        if (!apiBase) {
            if (typeof notifyMerchantAction === 'function') {
                notifyMerchantAction('تم الحفظ محلياً (لم يتم العثور على رابط API)', 'warning');
            }
            return merchantRecord;
        }

        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/merchants` : `${apiBase}/api/merchants`;
        const payload = { name, phone, username, shippingType };
        if (pass) payload.pass = pass;
        if (pendingExtName) {
            payload.externalMerchantName = pendingExtName;
            payload.oldMerchantName = pendingExtName;
        }

        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res.ok) {
            const data = await res.json().catch(() => null);
            const serverMerchant = data?.merchant || data?.data || data;
            const resolvedId = String(serverMerchant?._id || serverMerchant?.id || data?.id || merchantRecord.id);

            merchantRecord = {
                ...merchantRecord,
                ...(serverMerchant && typeof serverMerchant === 'object' ? serverMerchant : {}),
                id: resolvedId,
                _id: resolvedId,
                shippingType: serverMerchant?.shippingType || shippingType
            };

            const activeStore = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
            if (activeStore && typeof activeStore === 'object') {
                if (!Array.isArray(activeStore.merchants)) activeStore.merchants = [];
                const idx = activeStore.merchants.findIndex(
                    m => m && (
                        normalizeKey(m.name) === normalizeKey(name) ||
                        (username && normalizeKey(m.username) === normalizeKey(username)) ||
                        String(m.id || m._id || '') === resolvedId
                    )
                );
                if (idx >= 0) activeStore.merchants[idx] = merchantRecord;
                else activeStore.merchants.unshift(merchantRecord);

                if (pendingExtName) {
                    relinkShipmentsToMerchant(activeStore, resolvedId, name, pendingExtName);
                }

                if (typeof saveDataSafe === 'function') {
                    try { saveDataSafe(); } catch (e) {}
                } else if (typeof saveData === 'function') {
                    try { saveData(activeStore); } catch (e) {}
                }
            }

            if (typeof notifyMerchantAction === 'function') {
                notifyMerchantAction('تم الحفظ السحابي للتاجر ونوع الشحن بنجاح ☁️🚀', 'success');
            }

            if (typeof loadCloudData === 'function') {
                await loadCloudData();
            }

            // إعادة تأكيد الربط بعد المزامنة السحابية ثم تصفير مرجع التحويل
            const syncedStore = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
            if (syncedStore && pendingExtName) {
                relinkShipmentsToMerchant(syncedStore, resolvedId, name, pendingExtName);
                if (typeof saveDataSafe === 'function') {
                    try { saveDataSafe(); } catch (e) {}
                } else if (typeof saveData === 'function') {
                    try { saveData(syncedStore); } catch (e) {}
                }
            }

            window.__pendingExternalMerchantConversion = null;
            if (extInputEl) extInputEl.value = '';

            if (typeof renderMerchantTable === 'function') renderMerchantTable();
            if (typeof renderMerchantsSection === 'function') renderMerchantsSection();
        } else {
            if (typeof notifyMerchantAction === 'function') {
                notifyMerchantAction('فشل الحفظ على السيرفر', 'error');
            }
        }
    } catch (err) {
        console.warn('Merchant sync error:', err);
        if (typeof notifyMerchantAction === 'function') {
            notifyMerchantAction('خطأ في الاتصال بالباك إند', 'error');
        }
    }

    return merchantRecord;
}

window.handleMerchantSubmit = handleMerchantSubmit;
window.handleMerchantsSubmit = handleMerchantSubmit;

function normalizeMerchantKey(val) {
    return String(val ?? '').trim().toLowerCase();
}

function resolveMerchantObject(store, merchantKey) {
    const merchants = (store?.users && Array.isArray(store.users.merchants))
        ? store.users.merchants
        : (Array.isArray(store?.merchants) ? store.merchants : []);

    const target = normalizeMerchantKey(merchantKey);
    if (!target) return null;

    return merchants.find(m => {
        if (!m) return false;
        return [m.id, m._id, m.username, m.storeName, m.name]
            .some(v => v && normalizeMerchantKey(v) === target);
    }) || null;
}

function openMerchantProfile(merchantId) {
    window.currentSelectedMerchantId = merchantId;
    if (typeof currentSelectedMerchantId !== 'undefined') {
        currentSelectedMerchantId = merchantId;
    }

    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});
    const merchant = resolveMerchantObject(store, merchantId);

    // حفظ المرجع الكامل للتاجر عشان الفلترة تستخدم id و _id و name و username معاً
    window.currentSelectedMerchant = merchant || null;

    const storeName = merchant?.storeName || merchant?.name || merchant?.username || 'تاجر غير معروف';
    const ownerName = merchant?.name || merchant?.storeName || merchant?.username || 'غير محدد';
    const phone = merchant?.phone
        || merchant?.mobile
        || localStorage.getItem(`ext_merchant_phone_${storeName}`)
        || 'غير مسجل';

    const nameEl = document.getElementById('modalMerchantName');
    const subEl = document.getElementById('modalMerchantSubDetails');
    if (nameEl) nameEl.innerText = `متجر / ${storeName}`;
    if (subEl) subEl.innerText = `صاحب المتجر: ${ownerName} | هاتف: ${phone}`;

    const modal = document.getElementById('merchantProfileModal');
    if (modal) {
        document.body.appendChild(modal);
        modal.classList.remove('hidden');
        modal.style.setProperty('display', 'flex', 'important');
        modal.style.setProperty('z-index', '999999', 'important');
    }
  filterSelectedMerchantData();
    if (typeof ensureMerchantProfileTabs === 'function') ensureMerchantProfileTabs();
    if (typeof switchMerchantProfileTab === 'function') switchMerchantProfileTab('orders');
}
window.openMerchantProfile = openMerchantProfile;


function closeMerchantProfileModal() {
    const modal = document.getElementById('merchantProfileModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
    window.currentSelectedMerchantId = null;
    window.currentSelectedMerchant = null;
    if (typeof currentSelectedMerchantId !== 'undefined') {
        currentSelectedMerchantId = null;
    }
}
window.closeMerchantProfileModal = closeMerchantProfileModal;

function filterSelectedMerchantData() {
    const selectedId = (typeof currentSelectedMerchantId !== 'undefined' && currentSelectedMerchantId)
        ? currentSelectedMerchantId
        : window.currentSelectedMerchantId;
    if (!selectedId) return;

    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});
    const merchant = window.currentSelectedMerchant || resolveMerchantObject(store, selectedId);

    const allowedIds = new Set(
        [selectedId, merchant?.id, merchant?._id]
            .filter(Boolean)
            .map(normalizeMerchantKey)
    );
    const allowedNames = new Set(
        [merchant?.name, merchant?.storeName, merchant?.username, !merchant ? selectedId : null]
            .filter(Boolean)
            .map(normalizeMerchantKey)
    );

    const dateFrom = document.getElementById('merchantFilterDateFrom')?.value || '';
    const dateTo = document.getElementById('merchantFilterDateTo')?.value || '';
    const statusFilter = document.getElementById('merchantFilterStatus')?.value || '';

    const allShipments = Array.isArray(store?.shipments) ? store.shipments : [];
    let merchantShipments = allShipments.filter(sh => {
        if (!sh || sh.isDeleted) return false;

        const shMerchantId = normalizeMerchantKey(
            sh.merchantId || (typeof sh.merchant === 'object' && sh.merchant ? (sh.merchant._id || sh.merchant.id) : '')
        );
        if (shMerchantId && allowedIds.has(shMerchantId)) return true;

        const mName = typeof sh.merchant === 'object' && sh.merchant
            ? (sh.merchant.name || sh.merchant.username || sh.merchant.storeName)
            : sh.merchant;
        const candidates = [mName, sh.merchantName, sh.customMerchant]
            .filter(Boolean)
            .map(normalizeMerchantKey);

        return candidates.some(c => allowedNames.has(c));
    });

    merchantShipments = merchantShipments.filter(sh => {
        let matchDate = true;
        const itemDate = String(sh.createdAt || sh.date || '').split('T')[0];
        if (dateFrom && itemDate < dateFrom) matchDate = false;
        if (dateTo && itemDate > dateTo) matchDate = false;
        const matchStatus = !statusFilter || sh.status === statusFilter;
        return matchDate && matchStatus;
    });

    const totalCount = merchantShipments.length;
    const totalDues = merchantShipments
        .filter(s => s && s.status === 'تم التسليم')
        .reduce((sum, s) => sum + ((parseFloat(s.amount ?? s.cost) || 0) - (parseFloat(s.merchantShipping ?? s.mShip) || 0)), 0);

    const mStatTotal = document.getElementById('mStatTotalOrders');
    const mStatDues = document.getElementById('mStatTotalDues');
    const mCount = document.getElementById('merchantOrdersCount');
    if (mStatTotal) mStatTotal.innerText = totalCount;
    if (mStatDues) mStatDues.innerText = totalDues.toLocaleString() + ' ج.م';
    if (mCount) mCount.innerText = `${totalCount} شحنة`;

    const tbody = document.getElementById('merchantProfileOrdersTbody');
    if (!tbody) return;
    if (merchantShipments.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">لا توجد أوردرات مسجلة لهذا التاجر.</td></tr>`;
        return;
    }

    tbody.innerHTML = merchantShipments.map(sh => {
        const amt = parseFloat(sh.amount ?? sh.cost) || 0;
        const ship = parseFloat(sh.mShip ?? sh.merchantShipping) || 0;
        return `
        <tr class="hover:bg-slate-50">
            <td class="p-3 font-bold text-slate-800">#${escapeMerchantText(sh.trackingNumber || sh.id || sh.waybill || '')}</td>
            <td class="p-3">${escapeMerchantText(sh.recipientName || sh.customer || 'عميل')}</td>
            <td class="p-3 font-bold text-slate-800">${escapeMerchantText(amt)} ج.م</td>
            <td class="p-3 text-slate-500">${escapeMerchantText(ship)} ج.م</td>
            <td class="p-3 font-black text-emerald-600">${escapeMerchantText(amt - ship)} ج.م</td>
            <td class="p-3"><span class="px-2 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">${escapeMerchantText(sh.status || 'قيد التسليم')}</span></td>
            <td class="p-3 text-slate-500 text-[11px]">${escapeMerchantText(sh.addedBy || 'الأونر')}</td>
        </tr>
    `;
    }).join('');
}
window.filterSelectedMerchantData = filterSelectedMerchantData;

// 2. إظهار أو إخفاء خانة كتابة اسم التاجر الخارجي لو اختار "تاجر غير مسجل"
function toggleUnregisteredMerchantInput() {
    const select = document.getElementById('newMerchantSelect');
    const customInput = document.getElementById('customMerchantInput');
    if (!select || !customInput) return;

    if (select.value === 'unregistered_other') {
        customInput.classList.remove('hidden');
        customInput.required = true;
    } else {
        customInput.classList.add('hidden');
        customInput.required = false;
        customInput.value = '';
    }
}
window.toggleUnregisteredMerchantInput = toggleUnregisteredMerchantInput;

// 3. دالة استخراج اسم التاجر الصحيح (سواء من القائمة أو من خانة التاجر الخارجي) وحفظه مع الـ shipments
function getSelectedMerchantName() {
    const select = document.getElementById('newMerchantSelect');
    if (!select) return '';

    if (select.value === 'unregistered_other') {
        const customInput = document.getElementById('customMerchantInput');
        return customInput ? customInput.value.trim() : 'تاجر خارجي';
    }
    return select.value;
}
window.getSelectedMerchantName = getSelectedMerchantName;

// 4. ربط الشحنة بكارت الذاكرة الخاص بالتاجر وتتبعها داخل مصفوفة shipments
function recordMerchantShipmentToMemory(shipmentData) {
    if (!shipmentData || typeof shipmentData !== 'object') return;
    const merchantName = shipmentData.merchant || shipmentData.merchantName || getSelectedMerchantName() || 'تاجر غير مسجل';

    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});
    if (!store.virtualMerchantsCards || typeof store.virtualMerchantsCards !== 'object') {
        store.virtualMerchantsCards = {};
    }

    if (!store.virtualMerchantsCards[merchantName]) {
        store.virtualMerchantsCards[merchantName] = {
            name: merchantName,
            createdAt: new Date().toISOString(),
            shipments: []
        };
    }

    store.virtualMerchantsCards[merchantName].shipments.push({
        ...shipmentData,
        dateAdded: new Date().toLocaleString()
    });

    if (!Array.isArray(store.shipments)) store.shipments = [];
}
window.recordMerchantShipmentToMemory = recordMerchantShipmentToMemory;

// ==========================================
// دالة جلب وعرض المناديب وتعبئة قوائم التوزيع
// ==========================================
async function loadCouriersTable() {
    try {
        const apiBase = resolveMerchantApiBase();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/couriers` : `${apiBase}/api/couriers`;
        const response = await fetch(endpoint, { cache: 'no-store' });
        if (!response.ok) return;
        const rawCouriers = await response.json();
        const couriers = Array.isArray(rawCouriers) ? rawCouriers : (Array.isArray(rawCouriers?.data) ? rawCouriers.data : []);

        const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
        if (store) {
            store.couriers = couriers;
            if (store.users && typeof store.users === 'object') store.users.couriers = couriers;
        }

        const tbody = document.querySelector('#couriersTableBody') || document.querySelector('#couriers-table');
        if (tbody) {
            tbody.innerHTML = couriers.map((c, index) => `
                <tr class="border-b hover:bg-slate-50">
                    <td class="p-3">${index + 1}</td>
                    <td class="p-3 font-bold">${escapeMerchantText(c.name || 'مندوب')}</td>
                    <td class="p-3">${escapeMerchantText(c.phone || '')}</td>
                    <td class="p-3">${escapeMerchantText(c.zone || c.city || 'عام')}</td>
                    <td class="p-3 text-center">
                        <button type="button" class="text-rose-600 hover:text-rose-800 font-bold" onclick="deleteCourier('${escapeMerchantJsArg(c._id || c.id || '')}')"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `).join('') || `<tr><td colspan="5" class="text-center py-4 text-slate-400">لا توجد مناديب مسجلين</td></tr>`;
        }

        const courierSelects = document.querySelectorAll('#courierSelectBox, select[name="courier"], .courier-dropdown-select');
        courierSelects.forEach(selectBox => {
            const currentValue = selectBox.value;
            selectBox.innerHTML = '<option value="">اختر المندوب للتحويل الجماعي...</option>';
            couriers.forEach(c => {
                const courierName = c.name || c.username || 'مندوب';
                selectBox.innerHTML += `<option value="${escapeMerchantText(courierName)}">${escapeMerchantText(courierName)} (${escapeMerchantText(c.phone || '')})</option>`;
            });
            selectBox.value = currentValue;
        });

        console.log("تم تحديث جدول المناديب وقوائم التوزيع بنجاح 🚀");
    } catch (err) {
        console.error("Error loading couriers table:", err);
    }
}
window.loadCouriersTable = loadCouriersTable;

async function renderCouriersSection() {
    const container = document.getElementById('couriersGridContainer');
    if (!container) return;

    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;

    try {
        const apiBase = resolveMerchantApiBase();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/couriers` : `${apiBase}/api/couriers`;
        const res = await fetch(endpoint, { cache: 'no-store' });
        let couriers = [];
        if (res.ok) {
            const raw = await res.json();
            couriers = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : []);
        } else {
            couriers = (store?.users && Array.isArray(store.users.couriers))
                ? store.users.couriers
                : (Array.isArray(store?.couriers) ? store.couriers : []);
        }

        if (couriers.length === 0) {
            container.innerHTML = `<div class="col-span-full p-6 text-center text-slate-400">لا توجد مناديب مسجلين حالياً</div>`;
            return;
        }

        container.innerHTML = couriers.map(c => {
            const isCairo = c.type === 'cairo' || !c.city;
            const badgeText = isCairo ? 'مندوب القاهرة الكبرى' : `مندوب محافظة: ${c.city || c.zone || 'محدد'}`;
            const badgeColor = isCairo ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700';
            const cKey = escapeMerchantJsArg(c.id || c.username || c.name || '');

            return `
                <div onclick="if(typeof openCourierProfile==='function')openCourierProfile('${cKey}')" class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3 cursor-pointer hover:shadow-md transition">
                    <div class="flex justify-between items-start">
                        <div class="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-lg"><i class="fa-solid fa-motorcycle"></i></div>
                        <span class="${badgeColor} text-[10px] font-bold px-2 py-0.5 rounded-full">${escapeMerchantText(badgeText)}</span>
                    </div>
                    <div>
                        <div class="font-bold text-slate-900 text-sm">${escapeMerchantText(c.name || '')}</div>
                        <p class="text-xs text-slate-500 font-mono mt-0.5">الهاتف: ${escapeMerchantText(c.phone || '')} | المنطقة: ${escapeMerchantText(c.zone || c.area || 'عام')}</p>
                    </div>
                </div>
            `;
        }).join('');
    } catch (err) {
        container.innerHTML = `<div class="col-span-full p-6 text-center text-red-400">حدث خطأ أثناء تحميل المناديب</div>`;
    }
}
window.renderCouriersSection = renderCouriersSection;

function resolveCourierFinanceApiBase() {
    if (typeof API_BASE_URL !== 'undefined' && API_BASE_URL) {
        return String(API_BASE_URL).replace(/\/+$/, '');
    }
    if (typeof API_BASE !== 'undefined' && API_BASE) {
        return String(API_BASE).replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined' && (window.API_URL || window.API_BASE_URL)) {
        return String(window.API_URL || window.API_BASE_URL).replace(/\/+$/, '');
    }
    return 'https://safira-logistic.vercel.app/api';
}

function escapeCourierFinanceHtml(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function notifyCourierFinance(msg, type = 'info') {
    if (typeof showNotification === 'function') {
        showNotification(msg, type);
    }
}

async function handleSaveCourier(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    const nameInput = document.getElementById('courierNameInput');
    const phoneInput = document.getElementById('courierPhoneInput');
    const passwordInput = document.getElementById('courierPassInput');
    const typeSelect = document.getElementById('courierTypeSelect');
    const citySelect = document.getElementById('courierCitySelect');
    const cairoZoneInput = document.getElementById('courierCairoZoneInput');

    const name = nameInput ? nameInput.value.trim() : '';
    const phone = phoneInput ? phoneInput.value.trim() : '';
    const password = passwordInput ? passwordInput.value.trim() : '';
    const type = typeSelect ? typeSelect.value : 'cairo';

    let selectedZone = '';
    if (type === 'governorate') {
        selectedZone = citySelect ? citySelect.value : 'محافظة';
    } else {
        selectedZone = cairoZoneInput ? cairoZoneInput.value.trim() : 'القاهرة الكبرى';
    }

    if (!name || !phone) {
        notifyCourierFinance("يرجى إدخال اسم المندوب ورقم الهاتف على الأقل", "error");
        return;
    }

    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});
    const newCourier = { id: Date.now(), name, phone, password, type, zone: selectedZone, status: 'متاح' };
    if (!Array.isArray(store.couriers)) store.couriers = [];
    store.couriers.unshift(newCourier);

    if (typeof closeAddCourierModal === 'function') closeAddCourierModal();
    if (typeof renderCouriersSection === 'function') renderCouriersSection();

    notifyCourierFinance("تم إضافة المندوب محلياً، جاري فتح رسالة الواتساب...", "info");

    const cleanPhone = String(phone).replace(/\D+/g, '');
    const formattedPhone = cleanPhone.startsWith('20')
        ? cleanPhone
        : (cleanPhone.startsWith('0') ? '2' + cleanPhone : '20' + cleanPhone.replace(/^0+/, ''));
    const resetPassLink = `https://moamen0996.github.io/safira-courier-frontend/reset-password.html?phone=${encodeURIComponent(phone)}`;
    const courierMsg = `أهلاً بك يا ${name} كمندوب ميداني في شركة سفيرة للخدمات اللوجستية والشحن 🛵\nرابط تفعيل حسابك:\n${resetPassLink}`;
    window.open(`https://wa.me/${formattedPhone}?text=${encodeURIComponent(courierMsg)}`, '_blank');

    try {
        const apiBase = resolveCourierFinanceApiBase();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/couriers` : `${apiBase}/api/couriers`;
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, phone, password, type, zone: selectedZone, status: 'متاح' })
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && result.success) {
            notifyCourierFinance("تم مزامنة المندوب سحابياً بنجاح ☁️🚀", "success");
            if (typeof loadCloudData === 'function') loadCloudData();
        } else {
            notifyCourierFinance(result.message || "فشل الحفظ على السيرفر", "error");
        }
    } catch (err) {
        notifyCourierFinance("خطأ في الاتصال بالباك إند أثناء المزامنة", "error");
    }
}
window.handleSaveCourier = handleSaveCourier;

function openCourierProfile(courierId) {
    window.currentSelectedCourierId = courierId;
    if (typeof currentSelectedCourierId !== 'undefined') {
        currentSelectedCourierId = courierId;
    }

    const modal = document.getElementById('courierProfileModal');
    if (modal) {
        document.body.appendChild(modal);
        modal.classList.remove('hidden');
        modal.style.setProperty('display', 'flex', 'important');
        modal.style.setProperty('z-index', '999999', 'important');
    }

    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    const couriers = (store?.users && Array.isArray(store.users.couriers))
        ? store.users.couriers
        : (Array.isArray(store?.couriers) ? store.couriers : []);
    const courier = couriers.find(c =>
        c && (
            String(c.id) === String(courierId) ||
            String(c._id) === String(courierId) ||
            String(c.username) === String(courierId) ||
            String(c.name) === String(courierId)
        )
    );

    if (courier) {
        const nameEl = document.getElementById('modalCourierName');
        const detailsEl = document.getElementById('modalCouriersSubDetails');
        if (nameEl) nameEl.innerText = courier.name || '';
        if (detailsEl) detailsEl.innerText = `هاتف: ${courier.phone || ''} | المنطقة: ${courier.zone || courier.area || 'عام'}`;
        filterSelectedCourierData();
    }
}
window.openCourierProfile = openCourierProfile;

function closeCourierProfileModal() {
    const modal = document.getElementById('courierProfileModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
    window.currentSelectedCourierId = null;
    if (typeof currentSelectedCourierId !== 'undefined') {
        currentSelectedCourierId = null;
    }
}
window.closeCourierProfileModal = closeCourierProfileModal;

function filterSelectedCourierData() {
    const selectedId = (typeof currentSelectedCourierId !== 'undefined' && currentSelectedCourierId)
        ? currentSelectedCourierId
        : window.currentSelectedCourierId;
    if (!selectedId) return;

    const store = (typeof appData !== 'undefined' && appData) ? appData : window.appData;
    const dateFrom = document.getElementById('courierFilterDateFrom')?.value || '';
    const dateTo = document.getElementById('courierFilterDateTo')?.value || '';
    const statusFilter = document.getElementById('courierFilterStatus')?.value || '';

    const allShipments = Array.isArray(store?.shipments) ? store.shipments : [];
    let courierShipments = allShipments.filter(sh => sh && (sh.courierId === selectedId || sh.courier === selectedId));

    courierShipments = courierShipments.filter(sh => {
        let matchDate = true;
        const itemDate = String(sh.createdAt || sh.date || '').split('T')[0];
        if (dateFrom && itemDate < dateFrom) matchDate = false;
        if (dateTo && itemDate > dateTo) matchDate = false;
        const matchStatus = !statusFilter || sh.status === statusFilter;
        return matchDate && matchStatus;
    });

    const totalCount = courierShipments.length;
    const deliveredCount = courierShipments.filter(s => s && s.status === 'تم التسليم').length;
    const returnedCount = courierShipments.filter(s => s && s.status === 'مرتجع').length;
    const collectedMoney = courierShipments
        .filter(s => s && s.status === 'تم التسليم')
        .reduce((sum, s) => sum + (parseFloat(s.amount ?? s.cost) || 0), 0);

    if (document.getElementById('cStatTotalOrders')) document.getElementById('cStatTotalOrders').innerText = totalCount;
    if (document.getElementById('cStatDelivered')) document.getElementById('cStatDelivered').innerText = deliveredCount;
    if (document.getElementById('cStatReturned')) document.getElementById('cStatReturned').innerText = returnedCount;
    if (document.getElementById('cStatCollectedMoney')) document.getElementById('cStatCollectedMoney').innerText = collectedMoney.toLocaleString() + ' ج.م';
    if (document.getElementById('courierOrdersCount')) document.getElementById('courierOrdersCount').innerText = `${totalCount} شحنة`;

    const tbody = document.getElementById('courierProfileOrdersTbody');
    if (!tbody) return;
    if (courierShipments.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">لا توجد أوردرات مسجلة لهذا المندوب.</td></tr>`;
        return;
    }

    tbody.innerHTML = courierShipments.map(sh => {
        const mName = typeof sh.merchant === 'object' && sh.merchant ? (sh.merchant.name || sh.merchant.username) : sh.merchant;
        return `
        <tr class="hover:bg-slate-50">
            <td class="p-3 font-bold text-slate-800">#${escapeCourierFinanceHtml(sh.trackingNumber || sh.id || '')}</td>
            <td class="p-3">${escapeCourierFinanceHtml(mName || 'غير محدد')}</td>
            <td class="p-3">${escapeCourierFinanceHtml(sh.recipientName || sh.customer || 'عميل')}</td>
            <td class="p-3 font-black text-slate-800">${escapeCourierFinanceHtml(sh.amount ?? sh.cost ?? 0)} ج.م</td>
            <td class="p-3"><span class="px-2 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">${escapeCourierFinanceHtml(sh.status || 'قيد التسليم')}</span></td>
            <td class="p-3 text-slate-500 text-[11px]">${escapeCourierFinanceHtml(sh.addedBy || 'الأنور')}</td>
        </tr>
    `;
    }).join('');
}
window.filterSelectedCourierData = filterSelectedCourierData;

// --- دالة موحدة لفتح الخرائط وتتبع المواقع بدقة ---
window.openOrderLocationOnMap = window.openOrderLocationOnMap || function (lat, lng, address, governorate, city, mapType) {
    const query = encodeURIComponent(address || city || governorate || "Egypt");
    const url = mapType === 'apple'
        ? `https://maps.apple.com/?q=${query}`
        : `https://www.google.com/maps/search/?api=1&query=${query}`;
    window.open(url, '_blank');
};

window.openCourierMap = window.openCourierMap || function (lat, lng, name, mapType) {
    const query = encodeURIComponent(name || "Courier Location");
    const url = mapType === 'apple' ? `https://maps.apple.com/?q=${query}` : `https://www.google.com/maps/search/?api=1&query=${query}`;
    window.open(url, '_blank');
};

window.openCourierMapModal = window.openCourierMapModal || function () {
    document.getElementById('courierMapModal')?.classList.remove('hidden');
};

// ==========================================
// 10. الإدارة المالية والخزينة والمصروفات
// ==========================================
function getCustodyReturnList(store) {
    if (!store || typeof store !== 'object') return [];
    const candidates = [
        store.custodyReturnRequests,
        store.custodyReturns,
        store.returnCustodyRequests
    ];
    const found = candidates.find(arr => Array.isArray(arr));
    if (found) {
        store.custodyReturnRequests = found;
        return found;
    }
    store.custodyReturnRequests = [];
    return store.custodyReturnRequests;
}

function getCustodyReturnAmount(item) {
    const raw = item?.amount ?? item?.custodyAmount ?? item?.cashAmount ?? item?.collectedAmount ?? 0;
    const num = Number(raw);
    return Number.isFinite(num) ? num : 0;
}

function getCustodyReturnStatus(item) {
    return String(item?.status || item?.returnStatus || 'معلق').trim() || 'معلق';
}

function isFinalCustodyReturnStatus(statusText) {
    const s = String(statusText || '').trim();
    return s === 'معتمد' || s === 'تم الاعتماد' || s === 'تم الاستلام' || s === 'مرفوض';
}

function formatCustodyReturnDate(item) {
    const rawDate = item?.createdAt || item?.requestedAt || item?.submittedAt || item?.date || '';
    if (!rawDate) return '-';
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) return String(rawDate);
    return parsed.toLocaleString('ar-EG', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function renderCourierFinancialTables() {
    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});
    if (!Array.isArray(store.payoutRequests)) store.payoutRequests = [];
    if (!Array.isArray(store.settlementRequests)) store.settlementRequests = [];
    const custodyList = getCustodyReturnList(store);

    const custodyBody = document.getElementById('courierCustodyReturnRequestsBody');
    if (custodyBody) {
        custodyBody.innerHTML = custodyList.map(item => {
            const id = String(item?.id || '');
            const amount = getCustodyReturnAmount(item);
            const status = getCustodyReturnStatus(item);
            const isFinal = isFinalCustodyReturnStatus(status);
            const badgeClass =
                status === 'مرفوض'
                    ? 'bg-rose-100 text-rose-700'
                    : isFinal
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700';

            const actionsHtml = isFinal
                ? `<span class="text-[11px] font-bold text-slate-400">مغلق</span>`
                : `<div class="inline-flex items-center gap-1.5">
                       <button type="button" onclick="approveCustodyReturn('${escapeCourierFinanceHtml(id)}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold">اعتماد الاستلام</button>
                       <button type="button" onclick="rejectCustodyReturn('${escapeCourierFinanceHtml(id)}')" class="bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold">رفض</button>
                   </div>`;

            return `
                <tr class="border-b hover:bg-slate-50">
                    <td class="p-3.5 font-mono font-bold text-slate-700">${escapeCourierFinanceHtml(item?.requestNumber || item?.code || id || '-')}</td>
                    <td class="p-3.5 font-bold text-slate-800">${escapeCourierFinanceHtml(item?.courierName || item?.name || 'مندوب')}</td>
                    <td class="p-3.5 font-bold font-mono text-emerald-700">${amount.toLocaleString()} ج.م</td>
                    <td class="p-3.5 text-slate-500">${escapeCourierFinanceHtml(formatCustodyReturnDate(item))}</td>
                    <td class="p-3.5"><span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${badgeClass}">${escapeCourierFinanceHtml(status)}</span></td>
                    <td class="p-3.5 text-center">${actionsHtml}</td>
                </tr>
            `;
        }).join('') || `<tr><td colspan="6" class="p-4 text-center text-slate-400">لا توجد طلبات رد عهدة حالياً</td></tr>`;
    }

    const payoutBody = document.getElementById('courierPayoutRequestsBody');
    if (payoutBody) {
        payoutBody.innerHTML = store.payoutRequests.map(item => `
            <tr class="border-b hover:bg-slate-50">
                <td class="p-2.5 font-bold text-slate-800">${escapeCourierFinanceHtml(item.courierName || '')}</td>
                <td class="p-2.5 font-bold font-mono text-amber-600">${escapeCourierFinanceHtml(item.amount || 0)} ج.م</td>
                <td class="p-2.5"><span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-700">${escapeCourierFinanceHtml(item.status || 'معلق')}</span></td>
                <td class="p-2.5"><button type="button" onclick="approvePayout('${escapeCourierFinanceHtml(item.id || '')}')" class="bg-emerald-600 text-white px-2.5 py-1 rounded-lg text-[10px]">اعتماد</button></td>
            </tr>
        `).join('') || `<tr><td colspan="4" class="p-3 text-center text-slate-400">لا توجد طلبات مستحقات</td></tr>`;
    }

    const settlementBody = document.getElementById('courierSettlementRequestsBody');
    if (settlementBody) {
        settlementBody.innerHTML = store.settlementRequests.map(item => `
            <tr class="border-b hover:bg-slate-50">
                <td class="p-2.5 font-bold text-slate-800">${escapeCourierFinanceHtml(item.courierName || '')} (${escapeCourierFinanceHtml(item.city || '')})</td>
                <td class="p-2.5 font-bold font-mono text-indigo-600">${escapeCourierFinanceHtml(item.netAmount || 0)} ج.م</td>
                <td class="p-2.5"><span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 text-indigo-700">${escapeCourierFinanceHtml(item.status || 'معلق')}</span></td>
                <td class="p-2.5"><button type="button" onclick="approveSettlement('${escapeCourierFinanceHtml(item.id || '')}')" class="bg-indigo-600 text-white px-2.5 py-1 rounded-lg text-[10px]">اعتماد</button></td>
            </tr>
        `).join('') || `<tr><td colspan="4" class="p-3 text-center text-slate-400">لا توجد طلبات تسوية</td></tr>`;
    }
}
window.renderCourierFinancialTables = renderCourierFinancialTables;

window.approveCustodyReturn = async function (id) {
    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});
    const list = getCustodyReturnList(store);
    const req = list.find(r => r && String(r.id) === String(id));
    if (!req) return;

    const amount = getCustodyReturnAmount(req);
    const courierName = req.courierName || req.name || 'مندوب';

    req.status = 'معتمد';
    req.returnStatus = 'معتمد';
    req.custodyApproved = true;
    req.approvedAt = new Date().toISOString();

    if (!Array.isArray(store.incomes)) store.incomes = [];
    const newIncome = {
        id: `REV-${Date.now()}`,
        title: `توريد ورد عهدة - ${courierName}`,
        amount,
        category: 'رد عهدة مندوب',
        date: new Date().toISOString().split('T')[0]
    };
    store.incomes.unshift(newIncome);

    try {
        const apiBase = resolveCourierFinanceApiBase();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/finance` : `${apiBase}/api/finance`;
        await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'revenues',
                ...newIncome,
                custodyReturnId: req.id,
                courierId: req.courierId || '',
                courierName
            })
        });
    } catch (e) {
        console.error("Cloud sync error:", e);
    }

    if (typeof renderCourierFinancialTables === 'function') renderCourierFinancialTables();
    if (typeof renderFinancePage === 'function') renderFinancePage();
    if (typeof notifyCourierFinance === 'function') {
        notifyCourierFinance("تم اعتماد استلام العهدة وإضافتها للإيرادات", "success");
    }
};

window.rejectCustodyReturn = function (id) {
    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});
    const list = getCustodyReturnList(store);
    const req = list.find(r => r && String(r.id) === String(id));
    if (!req) return;

    req.status = 'مرفوض';
    req.returnStatus = 'مرفوض';
    req.custodyApproved = false;
    req.rejectedAt = new Date().toISOString();

    if (typeof renderCourierFinancialTables === 'function') renderCourierFinancialTables();
    if (typeof notifyCourierFinance === 'function') {
        notifyCourierFinance("تم رفض طلب رد العهدة", "warning");
    }
};

window.approvePayout = async function (id) {
    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});
    const req = (Array.isArray(store.payoutRequests) ? store.payoutRequests : []).find(r => r && r.id === id);
    if (req) {
        req.status = 'تم الصرف';
        if (!Array.isArray(store.expenses)) store.expenses = [];

        const newExpense = {
            id: `EXP-${Date.now()}`,
            title: `صرف مستحقات المندوب (${req.courierName})`,
            amount: req.amount,
            person: req.courierName,
            date: new Date().toISOString().split('T')[0],
            type: 'تشغيلي'
        };

        store.expenses.unshift(newExpense);

        try {
            const apiBase = resolveCourierFinanceApiBase();
            const endpoint = apiBase.endsWith('/api') ? `${apiBase}/finance` : `${apiBase}/api/finance`;
            await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'expenses', ...newExpense })
            });
        } catch (e) {
            console.error("Cloud sync error:", e);
        }

        renderCourierFinancialTables();
        renderFinancePage();
        notifyCourierFinance("تم اعتماد الصرف بنجاح", "success");
    }
};

window.approveSettlement = async function (id) {
    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});
    const req = (Array.isArray(store.settlementRequests) ? store.settlementRequests : []).find(r => r && r.id === id);
    if (req) {
        req.status = 'تم التسوية';
        if (!Array.isArray(store.incomes)) store.incomes = [];

        const newIncome = {
            id: `REV-${Date.now()}`,
            title: `تسوية حساب توريد - ${req.city} - ${req.courierName}`,
            amount: req.netAmount,
            category: 'تسوية قادِم',
            date: new Date().toISOString().split('T')[0]
        };

        store.incomes.unshift(newIncome);

        try {
            const apiBase = resolveCourierFinanceApiBase();
            const endpoint = apiBase.endsWith('/api') ? `${apiBase}/finance` : `${apiBase}/api/finance`;
            await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'revenues', ...newIncome })
            });
        } catch (e) {
            console.error("Cloud sync error:", e);
        }

        renderCourierFinancialTables();
        renderFinancePage();
        notifyCourierFinance("تم اعتماد التسوية وإيداع المبلغ", "success");
    }
};

function getSettlementsScopeUrl(apiBase, id = '') {
    const base = String(apiBase || '').replace(/\/+$/, '');
    const financeUrl = base.endsWith('/api') ? `${base}/finance` : `${base}/api/finance`;
    const params = new URLSearchParams({ scope: 'settlements' });
    if (id) params.set('id', String(id));
    return `${financeUrl}?${params.toString()}`;
}

function resolveApiEntityId(recordOrId, fallbackCode = '') {
    if (recordOrId && typeof recordOrId === 'object') {
        const candidates = [recordOrId._id, recordOrId.id, recordOrId.financeId, recordOrId.recordId];
        const found = candidates.find(v => v !== undefined && v !== null && String(v).trim() !== '');
        if (found !== undefined) return String(found).trim();
        return fallbackCode ? String(fallbackCode).trim() : '';
    }
    const clean = String(recordOrId ?? '').trim();
    return clean || (fallbackCode ? String(fallbackCode).trim() : '');
}

async function renderFinancePage() {
    if (typeof ensureAppDataStructure === 'function') {
        ensureAppDataStructure();
    }

    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});

    const filterSoftDeletedFinance = () => {
        if (typeof getSoftDeletedFinanceIds !== 'function') return;
        const deletedIds = getSoftDeletedFinanceIds();
        store.incomes = (Array.isArray(store.incomes) ? store.incomes : []).filter(
            item => !deletedIds.has(String((item && item._id) || '')) && !deletedIds.has(String((item && item.id) || ''))
        );
        store.revenues = (Array.isArray(store.revenues) ? store.revenues : []).filter(
    item => !deletedIds.has(String((item && item._id) || '')) && !deletedIds.has(String((item && item.id) || ''))
);
        store.expenses = (Array.isArray(store.expenses) ? store.expenses : []).filter(
            item => !deletedIds.has(String((item && item._id) || '')) && !deletedIds.has(String((item && item.id) || ''))
        );
    };

    filterSoftDeletedFinance();

    const apiBase = resolveCourierFinanceApiBase();
    const financeEndpoint = apiBase.endsWith('/api') ? `${apiBase}/finance` : `${apiBase}/api/finance`;
    const settlementsScopeEndpoint = getSettlementsScopeUrl(apiBase);

    try {
        const res = await fetch(financeEndpoint, {
            method: 'GET',
            cache: 'no-store'
        });

        if (res.ok) {
            const payload = await res.json().catch(() => ({}));
            const list = Array.isArray(payload)
                ? payload
                : (Array.isArray(payload?.items) ? payload.items : (Array.isArray(payload?.data) ? payload.data : null));

            if (list) {
                store.incomes = list.filter(i => i && (i.type === 'revenues' || i.type === 'income'));
                store.expenses = list.filter(i => i && (i.type === 'expenses' || i.type === 'expense'));
            } else if (payload && typeof payload === 'object') {
                if (Array.isArray(payload.incomes)) store.incomes = payload.incomes;
                else if (Array.isArray(payload.revenues)) store.revenues = payload.revenues;

                if (Array.isArray(payload.expenses)) store.expenses = payload.expenses;

                const custodyFromApi = payload.custodyReturnRequests || payload.custodyReturns || payload.returnCustodyRequests;
                if (Array.isArray(custodyFromApi)) {
                    store.custodyReturnRequests = custodyFromApi;
                }
            }
            filterSoftDeletedFinance();
        }
    } catch (err) {
        console.error('Failed to load finance data:', err);
    }

    try {
        const sRes = await fetch(settlementsScopeEndpoint, {
            method: 'GET',
            cache: 'no-store'
        });

        if (sRes.ok) {
            const sPayload = await sRes.json().catch(() => ({}));
            const rawSettlements = Array.isArray(sPayload)
                ? sPayload
                : (Array.isArray(sPayload?.settlements)
                    ? sPayload.settlements
                    : (Array.isArray(sPayload?.requests)
                        ? sPayload.requests
                        : (Array.isArray(sPayload?.data) ? sPayload.data : [])));

         const custodyItems = rawSettlements.filter(
                item => item && (
                    item.requestType === 'custody_return' ||
                    item.type === 'custody_return' ||
                    String(item.requestType || '').toLowerCase() === 'custody_return'
                )
            );

            const existing = Array.isArray(store.custodyReturnRequests) ? store.custodyReturnRequests : [];
            const mergedMap = new Map();
            existing.forEach((item, idx) => {
                const key = String(item?.id || item?._id || `local-${idx}`);
                mergedMap.set(key, item);
            });
            custodyItems.forEach((item, idx) => {
                const key = String(item?.id || item?._id || `remote-${idx}`);
                const prev = mergedMap.get(key) || {};
                const prevStatus = typeof getCustodyReturnStatus === 'function'
                    ? getCustodyReturnStatus(prev)
                    : String(prev?.status || prev?.returnStatus || 'معلق').trim();
                const remoteStatus = typeof getCustodyReturnStatus === 'function'
                    ? getCustodyReturnStatus(item)
                    : String(item?.status || item?.returnStatus || 'معلق').trim();
                const prevIsFinal = typeof isFinalCustodyReturnStatus === 'function'
                    ? isFinalCustodyReturnStatus(prevStatus)
                    : (prevStatus === 'معتمد' || prevStatus === 'تم الاعتماد' || prevStatus === 'تم الاستلام' || prevStatus === 'مرفوض');
                const remoteIsFinal = typeof isFinalCustodyReturnStatus === 'function'
                    ? isFinalCustodyReturnStatus(remoteStatus)
                    : (remoteStatus === 'معتمد' || remoteStatus === 'تم الاعتماد' || remoteStatus === 'تم الاستلام' || remoteStatus === 'مرفوض');
                const keepLocalFinal = prevIsFinal && !remoteIsFinal;

                mergedMap.set(key, {
                    ...prev,
                    ...item,
                    status: keepLocalFinal ? prev.status : (item.status ?? prev.status),
                    returnStatus: keepLocalFinal ? prev.returnStatus : (item.returnStatus ?? prev.returnStatus),
                    custodyApproved: keepLocalFinal ? (prevStatus !== 'مرفوض') : (item.custodyApproved ?? prev.custodyApproved)
                });
            });
            store.custodyReturnRequests = Array.from(mergedMap.values());
        }
    } catch (err) {
        console.error('Failed to load custody return settlements:', err);
    }
    const incomeBody = document.getElementById('incomeTableBody');
    let totalIn = 0;
    const incomesList = Array.isArray(store.incomes) ? store.incomes : (Array.isArray(store.revenues) ? store.revenues : []);
    if (incomeBody) {
        incomeBody.innerHTML = incomesList.map(item => {
            if (!item) return '';
            const amt = parseFloat(item.amount) || 0;
            totalIn += amt;
            const itemId = item._id || item.id || '';
            const itemDate = item.date || (item.createdAt ? new Date(item.createdAt).toLocaleDateString('ar-EG') : '-');
            return `
                <tr class="border-b hover:bg-slate-50 transition">
                    <td class="p-3 font-bold text-slate-900">${escapeCourierFinanceHtml(item.title || '-')}</td>
                    <td class="p-3 font-mono font-bold text-emerald-600">+${escapeCourierFinanceHtml(amt)} ج.م</td>
                    <td class="p-3"><span class="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md">${escapeCourierFinanceHtml(item.category || 'إيراد')}</span></td>
                    <td class="p-3 text-slate-500">${escapeCourierFinanceHtml(itemDate)}</td>
                    <td class="p-3"><button type="button" onclick="deleteIncome('${escapeCourierFinanceHtml(itemId)}')" class="text-rose-500 hover:text-rose-700"><i class="fa-solid fa-trash"></i></button></td>
                </tr>
            `;
        }).join('') || `<tr><td colspan="5" class="p-4 text-center text-slate-400">لا توجد إيرادات مسجلة</td></tr>`;
    }

    const expenseBody = document.getElementById('expenseTableBody');
    let totalOut = 0;
    const expensesList = Array.isArray(store.expenses) ? store.expenses : [];
    if (expenseBody) {
        expenseBody.innerHTML = expensesList.map(item => {
            if (!item) return '';
            const amt = parseFloat(item.amount) || 0;
            totalOut += amt;
            const itemId = item._id || item.id || '';
            const itemDate = item.date || (item.createdAt ? new Date(item.createdAt).toLocaleDateString('ar-EG') : '-');
            return `
                <tr class="border-b hover:bg-slate-50 transition">
                    <td class="p-3 font-bold text-slate-900">${escapeCourierFinanceHtml(item.title || item.desc || '-')}</td>
                    <td class="p-3 font-mono font-bold text-rose-600">-${escapeCourierFinanceHtml(amt)} ج.م</td>
                    <td class="p-3 text-slate-600">${escapeCourierFinanceHtml(item.person || item.type || 'تشغيلي')}</td>
                    <td class="p-3 text-slate-500">${escapeCourierFinanceHtml(itemDate)}</td>
                    <td class="p-3"><button type="button" onclick="deleteExpense('${escapeCourierFinanceHtml(itemId)}')" class="text-rose-500 hover:text-rose-700"><i class="fa-solid fa-trash"></i></button></td>
                </tr>
            `;
        }).join('') || `<tr><td colspan="5" class="p-4 text-center text-slate-400">لا توجد مصروفات مسجلة</td></tr>`;
    }

    if (document.getElementById('financeTotalIn')) document.getElementById('financeTotalIn').innerText = totalIn + " ج.م";
    if (document.getElementById('financeTotalOut')) document.getElementById('financeTotalOut').innerText = totalOut + " ج.م";

    const netBalance = totalIn - totalOut;
    const netBalanceEl = document.getElementById('financeNetBalance');
    if (netBalanceEl) {
        netBalanceEl.innerText = netBalance + " ج.م";
        netBalanceEl.className = `text-xl font-black mt-1 ${netBalance >= 0 ? 'text-safira-600' : 'text-rose-600'}`;
    }

    if (typeof renderCourierFinancialTables === 'function') {
        renderCourierFinancialTables();
    }
}
window.renderFinancePage = renderFinancePage;

async function syncCustodyReturnStatusToServer(req, newStatus) {
    const apiBase = resolveCourierFinanceApiBase();
    const recordId = req?._id || req?.id;

    try {
        if (recordId) {
            const patchUrl = getSettlementsScopeUrl(apiBase, recordId);
            const patchRes = await fetch(patchUrl, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    scope: 'settlements',
                    id: recordId,
                    status: newStatus,
                    returnStatus: newStatus,
                    custodyApproved: newStatus === 'معتمد',
                    reviewedAt: new Date().toISOString()
                })
            });
            if (patchRes.ok) return;
        }
    } catch (e) {
        console.error('Custody return status sync error:', e);
    }
}



function openAddIncomeModal() {
    const modal = document.getElementById('addIncomeModal');
    if (modal) {
        document.body.appendChild(modal);
        modal.classList.remove('hidden');
        modal.style.setProperty('display', 'flex', 'important');
    }
}
window.openAddIncomeModal = openAddIncomeModal;

function closeAddIncomeModal() {
    const modal = document.getElementById('addIncomeModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
}
window.closeAddIncomeModal = closeAddIncomeModal;

function openAddExpenseModal() {
    const modal = document.getElementById('addExpenseModal');
    if (modal) {
        document.body.appendChild(modal);
        modal.classList.remove('hidden');
        modal.style.setProperty('display', 'flex', 'important');
    }
}
window.openAddExpenseModal = openAddExpenseModal;

function closeAddExpenseModal() {
    const modal = document.getElementById('addExpenseModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
}
window.closeAddExpenseModal = closeAddExpenseModal;

async function deleteIncome(id, reason = 'تم حذف الإيراد من سجل الخزينة') {
    if (!id) return;
    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});
    store.incomes = Array.isArray(store.incomes) ? store.incomes : [];

    const targetIndex = store.incomes.findIndex(
        i => i && String(i._id || i.id) === String(id)
    );
    if (targetIndex === -1) return;

    const removedItem = {
        ...store.incomes[targetIndex],
        type: store.incomes[targetIndex].type || 'revenues'
    };

    if (typeof recordSoftDelete === 'function') {
        recordSoftDelete('finance', removedItem, reason);
    }

    store.incomes.splice(targetIndex, 1);

    if (typeof saveData === 'function') {
        saveData(store);
    }

    if (typeof renderFinancePage === 'function') {
        renderFinancePage();
    }

    if (typeof renderSoftDeleteData === 'function') {
        renderSoftDeleteData();
    }

    notifyCourierFinance("تم نقل الإيراد إلى سجل المحذوفات الناعمة", "success");

    try {
        const apiBase = resolveCourierFinanceApiBase();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/finance` : `${apiBase}/api/finance`;
        const targetId = removedItem._id || removedItem.id;
        if (targetId) {
            await fetch(`${endpoint}?id=${encodeURIComponent(targetId)}&type=revenues`, {
                method: 'DELETE'
            }).catch(() => null);
        }
    } catch (e) {
        console.log('Cloud finance delete note:', e);
    }
}

async function deleteExpense(id, reason = 'تم حذف المصروف من سجل الخزينة') {
    const targetId = typeof resolveApiEntityId === 'function'
        ? resolveApiEntityId(id)
        : String(id ?? '').trim();
    if (!targetId) return;

    const store = (typeof appData !== 'undefined' && appData) ? appData : (window.appData = {});
    store.expenses = Array.isArray(store.expenses) ? store.expenses : [];

    const targetIndex = store.expenses.findIndex(e => {
        if (!e) return false;
        const resolved = typeof resolveApiEntityId === 'function'
            ? resolveApiEntityId(e)
            : String(e._id || e.id || '').trim();
        return resolved === targetId || String(e._id || '') === targetId || String(e.id || '') === targetId;
    });
    if (targetIndex === -1) return;

    const removedItem = {
        ...store.expenses[targetIndex],
        type: store.expenses[targetIndex].type || 'expenses'
    };

    if (typeof recordSoftDelete === 'function') {
        recordSoftDelete('finance', removedItem, reason);
    }

    store.expenses.splice(targetIndex, 1);

    try {
        if (typeof saveData === 'function') saveData(store);
        else if (typeof saveAppData === 'function') saveAppData(store);
    } catch (e) {
        console.error('Local finance delete save error:', e);
    }

    if (typeof renderFinancePage === 'function') {
        renderFinancePage();
    }

    try {
        const apiBase = typeof resolveCourierFinanceApiBase === 'function'
            ? resolveCourierFinanceApiBase()
            : '';
        if (apiBase) {
            const endpoint = apiBase.endsWith('/api') ? `${apiBase}/finance` : `${apiBase}/api/finance`;
            const typeParam = encodeURIComponent(removedItem.type || 'expenses');
            await fetch(`${endpoint}?id=${encodeURIComponent(targetId)}&type=${typeParam}`, {
                method: 'DELETE'
            }).catch(() => null);
        }
    } catch (e) {
        console.log('Cloud finance delete note:', e);
    }
}
window.deleteIncome = deleteIncome;
window.deleteExpense = deleteExpense;

function getSoftDeletedFinanceIds() {
    const ids = new Set();
    const addEntry = (entry) => {
        if (!entry) return;
        if (typeof entry === 'string' || typeof entry === 'number') {
            const clean = String(entry).trim();
            if (clean) ids.add(clean);
            return;
        }
        [entry._id, entry.id, entry.financeId, entry.recordId].forEach((val) => {
            if (val === undefined || val === null) return;
            const clean = String(val).trim();
            if (clean) ids.add(clean);
        });
    };

    try {
        if (typeof getAllSoftDeletedForCategory === 'function') {
            const archived = getAllSoftDeletedForCategory('finance');
            if (Array.isArray(archived)) archived.forEach(addEntry);
        }
    } catch (err) {
        console.error('Error reading archived finance items:', err);
    }

    const legacyKeys = [
        'safira_deleted_finance',
        'safira_deleted_incomes',
        'safira_deleted_expenses',
        'deleted_finance',
        'deletedFinance'
    ];

    legacyKeys.forEach((key) => {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                parsed.forEach(addEntry);
            } else if (parsed && typeof parsed === 'object') {
                Object.entries(parsed).forEach(([k, v]) => {
                    if (v) addEntry(k);
                });
            }
        } catch (err) {
            console.error('Error reading finance delete key:', key, err);
        }
    });

    return ids;
}
window.getSoftDeletedFinanceIds = getSoftDeletedFinanceIds;
function getBlockStore() {
    if (typeof window !== 'undefined' && window.appData) return window.appData;
    if (typeof appData !== 'undefined' && appData) return appData;
    return {};
}

function getBlockApiBase() {
    const raw = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
        ? API_BASE_URL
        : ((typeof window !== 'undefined' && (window.API_URL || window.API_BASE_URL)) || 'https://safira-logistic.vercel.app/api');
    return String(raw).replace(/\/+$/, '');
}

function escapeBlockHtml(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function notifyBlock(msg, type = 'info') {
    if (typeof showNotification === 'function') {
        showNotification(msg, type);
    }
}

// ==========================================
// 2. دالة حفظ الإيرادات والمصروفات الموحدة بدون Refresh
// ==========================================
async function handleSaveTransaction(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();

    const typeInput = document.getElementById('transactionType') || document.getElementById('incomeType') || document.getElementById('expenseType');
    const amountInput = document.getElementById('transactionAmount') || document.getElementById('incomeAmount') || document.getElementById('expenseAmount');
    const descInput = document.getElementById('transactionDesc') || document.getElementById('incomeDesc') || document.getElementById('expenseDesc') || document.getElementById('expenseNote');
    const dateInput = document.getElementById('transactionDate') || document.getElementById('incomeDate') || document.getElementById('expenseDate');

    const type = typeInput ? typeInput.value : 'مقبوضات';
    const amount = parseFloat(amountInput ? amountInput.value : 0) || 0;
    const description = descInput ? descInput.value : '';
    const date = dateInput ? dateInput.value : new Date().toISOString().split('T')[0];

    if (amount <= 0) {
        notifyBlock("يرجى إدخال مبلغ صحيح", "error");
        return;
    }

    const store = getBlockStore();
    window.appData = store;
    if (!Array.isArray(store.transactions)) store.transactions = [];

    const newTx = {
        id: 'TX-' + Date.now(),
        type,
        amount,
        description,
        date
    };

    store.transactions.unshift(newTx);

    ['transactionModal', 'incomeModal', 'expenseModal', 'addIncomeModal', 'addExpenseModal'].forEach(id => {
        const m = document.getElementById(id);
        if (m) m.classList.add('hidden');
    });

    notifyBlock("تم حفظ المعاملة المالية وتحديث الخزينة بنجاح 🚀", "success");

    if (typeof saveData === 'function') saveData(store);
    if (typeof renderFinancePage === 'function') renderFinancePage();
    if (typeof renderOverviewStats === 'function') renderOverviewStats();

    try {
        const apiBase = getBlockApiBase();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/transactions` : `${apiBase}/api/transactions`;
        await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transactions: store.transactions })
        });
    } catch (e) {
        console.warn("Background Sync Error:", e);
    }
}
window.handleSaveTransaction = handleSaveTransaction;

let isDeletingShipment = false;

async function requestDeleteShipment(shipmentId) {
    if (isDeletingShipment) return;

    const cleanId = shipmentId ? String(shipmentId).replace('#', '').trim() : null;
    if (!cleanId) {
        notifyBlock("رقم الشحنة غير متوفر للحذف", "error");
        return;
    }

    if (!confirm(`هل أنت متأكد من حذف الشحنة رقم ${cleanId} ؟`)) return;

    const reasonInput = prompt('ليه هتحذف الشحنة دي؟ اكتب السبب عشان يفضل في الأرشيف:');
    if (reasonInput === null) return;
    const reason = reasonInput.trim() || 'بدون سبب';

    isDeletingShipment = true;
    try {
        const actor = (typeof getCurrentUserName === 'function' && getCurrentUserName())
            || (typeof currentUser !== 'undefined' && (currentUser?.name || currentUser?.username))
            || 'النظام';
        const deletedAtIso = new Date().toISOString();
        const store = getBlockStore();

        const shipmentObj = Array.isArray(store.shipments)
            ? store.shipments.find(s => s && String(s.id || s._id || s.code) === cleanId)
            : null;

        const apiBase = getBlockApiBase();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/shipments` : `${apiBase}/api/shipments`;

        const res = await fetch(`${endpoint}?id=${encodeURIComponent(cleanId)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                isDeleted: true,
                deleteReason: reason,
                deletedBy: actor,
                deletedAt: deletedAtIso
            })
        });

        const d = await res.json().catch(() => ({}));
        if (res.ok && (d.success !== false)) {
            const archivePayload = {
                ...(shipmentObj || { id: cleanId, code: cleanId }),
                isDeleted: true,
                deleteReason: reason,
                deletedBy: actor,
                deletedAt: new Date(deletedAtIso).toLocaleString('ar-EG')
            };

            if (typeof recordSoftDelete === 'function') {
                recordSoftDelete('shipments', archivePayload, reason, actor);
            }

            if (Array.isArray(store.shipments)) {
                store.shipments = store.shipments.filter(
                    s => s && String(s.id || s._id || s.code) !== cleanId
                );
                if (typeof saveData === 'function') saveData(store);
            }

            if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
            if (typeof renderSoftDeleteData === 'function') renderSoftDeleteData();
            if (typeof loadCloudData === 'function') loadCloudData();

            notifyBlock("تم نقل الشحنة إلى سجل المحذوفات الناعمة بنجاح", "success");
        } else {
            notifyBlock(d.message || "فشل حذف الشحنة", "error");
        }
    } catch (e) {
        console.error('Delete shipment error:', e);
        notifyBlock("حدث خطأ في الاتصال بالسيرفر", "error");
    } finally {
        isDeletingShipment = false;
    }
}
window.requestDeleteShipment = requestDeleteShipment;

async function restoreShipment(shipmentId) {
    const cleanId = String(shipmentId || '').replace('#', '').trim();
    if (!cleanId) return;
    if (!confirm(`ترجع الشحنة رقم ${cleanId} تاني؟`)) return;

    const apiBase = getBlockApiBase();
    const endpoint = apiBase.endsWith('/api') ? `${apiBase}/shipments` : `${apiBase}/api/shipments`;

    const res = await fetch(`${endpoint}?id=${encodeURIComponent(cleanId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDeleted: false })
    });

    const d = await res.json().catch(() => ({}));
    if (res.ok && (d.success !== false)) {
        if (typeof loadCloudData === 'function') loadCloudData();
        if (typeof renderSoftDeleteData === 'function') renderSoftDeleteData();
        notifyBlock('رجعت الشحنة', 'success');
    }
}
window.restoreShipment = restoreShipment;

function findShipmentByAnyId(shipments, id) {
    const target = String(id ?? '').trim();
    if (!target || !Array.isArray(shipments)) return null;
    const cleanTarget = target.replace(/^#/, '');
    return shipments.find(x => x && (
        String(x.id || '').trim() === target ||
        String(x._id || '').trim() === target ||
        String(x.code || '').trim() === target ||
        String(x.waybill || '').trim() === target ||
        String(x.id || '').replace(/^#/, '').trim() === cleanTarget ||
        String(x._id || '').replace(/^#/, '').trim() === cleanTarget ||
        String(x.code || '').replace(/^#/, '').trim() === cleanTarget ||
        String(x.waybill || '').replace(/^#/, '').trim() === cleanTarget
    )) || null;
}

function openWaybillModal(id) {
    const store = getBlockStore();
    const s = findShipmentByAnyId(store.shipments, id);
    if (!s) return;

    const wbIdEl = document.getElementById('wbId');
    const wbDateEl = document.getElementById('wbDateTime');
    const wbMerchantEl = document.getElementById('wbMerchant');
    const wbCustomerEl = document.getElementById('wbCustomer');
    const wbPhoneEl = document.getElementById('wbPhone');
    const wbCityEl = document.getElementById('wbCity');
    const wbAddressEl = document.getElementById('wbAddress');
    const wbAmountEl = document.getElementById('wbAmount');
    const wbNotesEl = document.getElementById('wbNotes');
    const wbReasonEl = document.getElementById('wbReason');

    const merchantName = s.merchant?.name || s.merchant?.username || s.merchant || s.merchantName || '-';
    const displayRef = s.code || s.waybill || s.id || s._id || '-';
    const originalNote = s.originalNotes ?? s.remarks ?? s.description ?? s.product ?? s.note ?? s.notes ?? '-';
    const statusReason = s.statusReason || s.reason || s.statusNote || s.returnReason || s.rejectReason || '';

    if (wbIdEl) wbIdEl.innerText = "#" + String(displayRef).replace(/^#/, '');
    if (wbDateEl) wbDateEl.innerText = s.date || '-';
    if (wbMerchantEl) wbMerchantEl.innerText = merchantName;
    if (wbCustomerEl) wbCustomerEl.innerText = s.customer || s.recipientName || '-';
    if (wbPhoneEl) wbPhoneEl.innerText = s.phone || s.customerPhone || '-';
    if (wbCityEl) wbCityEl.innerText = s.city || s.governorate || '-';
    if (wbAddressEl) wbAddressEl.innerText = s.address || s.detailedAddress || '-';
    if (wbAmountEl) wbAmountEl.innerText = (s.amount ?? s.cod ?? s.cost ?? 0) + " ج.م";
    if (wbNotesEl) wbNotesEl.innerText = statusReason && String(originalNote).trim() === String(statusReason).trim() ? '-' : originalNote;
    if (wbReasonEl) wbReasonEl.innerText = statusReason || '-';

    document.getElementById('waybillModal')?.classList.remove('hidden');
}
window.openWaybillModal = openWaybillModal;

function closeWaybillModal() {
    document.getElementById('waybillModal')?.classList.add('hidden');
}
window.closeWaybillModal = closeWaybillModal;

function openTrackingModal(id) {
    const store = getBlockStore();
    const s = findShipmentByAnyId(store.shipments, id);
    if (!s) return;

    const titleEl = document.getElementById('trackWaybillTitle');
    const infoEl = document.getElementById('trackCustomerInfo');
    const displayRef = s.code || s.waybill || s.id || s._id || '-';
    const statusReason = s.statusReason || s.reason || s.statusNote || s.returnReason || s.rejectReason || '';

    if (titleEl) titleEl.innerText = "رقم البوليصة: #" + String(displayRef).replace(/^#/, '');
    if (infoEl) infoEl.innerText = `العميل: ${s.customer || s.recipientName || '-'} | الهاتف: ${s.phone || s.customerPhone || '-'}`;

    const container = document.getElementById('adminTimelineContainer');
    if (container) {
        container.innerHTML = `
            <div class="relative"><span class="absolute -right-6 top-1 w-3 h-3 rounded-full bg-emerald-500 ring-4 ring-emerald-100"></span><div class="font-bold text-slate-800">تم تسجيل الأوردر</div><p class="text-[10px] text-slate-500">${escapeBlockHtml(s.date || '')}</p></div>
            <div class="relative"><span class="absolute -right-6 top-1 w-3 h-3 rounded-full ${s.warehouseReceived ? 'bg-emerald-500 ring-4 ring-emerald-100' : 'bg-amber-400'}"></span><div class="font-bold text-slate-800">استلام المخزن وتجهيز خط السير</div></div>
            <div class="relative"><span class="absolute -right-6 top-1 w-3 h-3 rounded-full ${s.status === 'تم التسليم' ? 'bg-emerald-500 ring-4 ring-emerald-100' : 'bg-blue-500 animate-pulse'}"></span><div class="font-bold text-slate-800">حالة الشحنة الحالية: ${escapeBlockHtml(s.status || 'قيد الانتظار')}</div>${statusReason ? `<p class="text-[11px] text-rose-600 font-semibold mt-0.5">السبب: ${escapeBlockHtml(statusReason)}</p>` : ''}</div>
        `;
    }
    document.getElementById('trackingModal')?.classList.remove('hidden');
}
window.openTrackingModal = openTrackingModal;

function closeTrackingModal() {
    document.getElementById('trackingModal')?.classList.add('hidden');
}
window.closeTrackingModal = closeTrackingModal;

function openCourierMapModal() {
    document.getElementById('courierMapModal')?.classList.remove('hidden');
}
window.openCourierMapModal = openCourierMapModal;

function closeCourierMapModal() {
    document.getElementById('courierMapModal')?.classList.add('hidden');
}
window.closeCourierMapModal = closeCourierMapModal;

function openAddMerchantModal() {
    document.getElementById('addMerchantModal')?.classList.remove('hidden');
}
window.openAddMerchantModal = openAddMerchantModal;

function closeAddMerchantModal() {
    document.getElementById('addMerchantModal')?.classList.add('hidden');
    window.__pendingExternalMerchantConversion = null;
    const extEl = document.getElementById('convertingExternalMerchantName');
    if (extEl) extEl.value = '';
}
window.closeAddMerchantModal = closeAddMerchantModal;

function openAddCourierModal() {
    const modal = document.getElementById('addCourierModal');
    if (modal) {
        document.body.appendChild(modal);
        modal.classList.remove('hidden');
        modal.style.setProperty('display', 'flex', 'important');
        modal.style.setProperty('z-index', '999999', 'important');
    }
}
window.openAddCourierModal = openAddCourierModal;

function closeAddCourierModal() {
    const modal = document.getElementById('addCourierModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
}
window.closeAddCourierModal = closeAddCourierModal;
async function saveSystemSettings(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    const ownerName = document.getElementById('settingsOwnerName')?.value;
    const ownerPass = document.getElementById('settingsOwnerPass')?.value;

    try {
        const apiBase = getBlockApiBase();
        const endpoint = apiBase.endsWith('/api') ? `${apiBase}/admin-login` : `${apiBase}/api/admin-login`;
        const res = await fetch(endpoint, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: ownerName, pass: ownerPass })
        });
        if (res.ok) {
            notifyBlock("تم حفظ إعدادات النظام سحابياً", "success");
        } else {
            notifyBlock("تعذر حفظ الإعدادات", "error");
        }
    } catch (e) {
        notifyBlock("خطأ في الاتصال", "error");
    }
}
window.saveSystemSettings = saveSystemSettings;

window.openAddMerchantPricingModal = window.openAddMerchantPricingModal || function () {};
window.openAddCourierPricingModal = window.openAddCourierPricingModal || function () {};
window.openAddCairoMerchantPriceModal = window.openAddCairoMerchantPriceModal || function () {};
window.openAddCairoCourierCommissionModal = window.openAddCairoCourierCommissionModal || function () {};

document.addEventListener("DOMContentLoaded", async () => {
    try {
        if (typeof ensureAppDataStructure === 'function') ensureAppDataStructure();

        if (typeof checkLoginState === 'function') checkLoginState();

        document.getElementById('newOrderModal')?.classList.add('hidden');
        document.getElementById('editShipmentModal')?.classList.add('hidden');

        if (typeof populateMerchantDropdowns === 'function') {
            populateMerchantDropdowns();
        }

        if (typeof loadRatesSmartly === 'function') {
            await loadRatesSmartly();
        }
    } catch (e) {
        console.error("DOMContentLoaded error:", e);
    }
});

let rawUsername = (typeof currentUser !== 'undefined' && currentUser && currentUser.username)
    ? String(currentUser.username).toLowerCase().trim()
    : 'moamen';
let role = (typeof currentUser !== 'undefined' && currentUser && currentUser.role)
    ? String(currentUser.role).toLowerCase().trim()
    : 'owner';

document.addEventListener("DOMContentLoaded", function () {
    if (typeof renderTabs === 'function') {
        renderTabs();
    }
});

let isSavingFinance = false;



// الاستماع لأي ضغطة على أزرار التبويبات العلوية ديناميكياً
document.addEventListener('click', (event) => {
    const tabButton = event.target.closest('[data-tab]');
    if (tabButton) {
        const tabId = tabButton.getAttribute('data-tab');
        if (typeof switchTab === 'function') {
            switchTab(tabId, tabButton);
        }
    }
});

function showLoadingScreen(isLoading) {
    const loader = document.getElementById('appLoader');
    if (loader) {
        if (isLoading) {
            loader.classList.remove('hidden');
        } else {
            loader.classList.add('hidden');
        }
    }
}
window.showLoadingScreen = showLoadingScreen;

(() => {
    if (window.__safiraSingleClickGuardInstalled) return;
    window.__safiraSingleClickGuardInstalled = true;

    const busyElements = new WeakSet();
    const lastClickByKey = new Map();
    const DEFAULT_COOLDOWN_MS = 800;

    function getActionTarget(eventTarget) {
        if (!eventTarget || typeof eventTarget.closest !== 'function') return null;
        return eventTarget.closest(
            'button, [role="button"], a[onclick], [data-single-click], [onclick]'
        );
    }
})();

 function escapeRuleHtml(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

(() => {
    if (window.__safiraSingleClickGuardInstalled) return;
    window.__safiraSingleClickGuardInstalled = true;

    const busyElements = new WeakSet();
    const lastClickByKey = new Map();
    const DEFAULT_COOLDOWN_MS = 800; // مهلة منع التكرار السريع (بالملي ثانية)

    function getActionTarget(eventTarget) {
        if (!eventTarget || typeof eventTarget.closest !== 'function') return null;
        return eventTarget.closest(
            'button, [role="button"], a[onclick], [data-single-click], [onclick]'
        );
    }

    function getTargetKey(el) {
        const inlineCmd = el.getAttribute('onclick') || '';
        const idPart = el.id ? `#${el.id}` : '';
        const textPart = (el.textContent || '').trim().slice(0, 40);
        return `${el.tagName}|${idPart}|${inlineCmd}|${textPart}`;
    }

    function releaseLock(el, delay = DEFAULT_COOLDOWN_MS) {
        setTimeout(() => {
            busyElements.delete(el);
            el.removeAttribute('data-busy');
            el.style.pointerEvents = '';
        }, delay);
    }

    window.runOnce = async function runOnce(keyOrEl, asyncFn, cooldownMs = DEFAULT_COOLDOWN_MS) {
        const isElement = keyOrEl && typeof keyOrEl === 'object' && 'nodeType' in keyOrEl;
        const key = isElement ? getTargetKey(keyOrEl) : String(keyOrEl || 'global_action');
        const now = Date.now();

        if (isElement && busyElements.has(keyOrEl)) return;
        const prevTime = lastClickByKey.get(key) || 0;
        if (now - prevTime < cooldownMs) return;

        lastClickByKey.set(key, now);
        if (isElement) {
            busyElements.add(keyOrEl);
            keyOrEl.setAttribute('data-busy', '1');
            keyOrEl.style.pointerEvents = 'none';
        }

        try {
            return await asyncFn();
        } finally {
            if (isElement) {
                releaseLock(keyOrEl, cooldownMs);
            }
        }
    };

    document.addEventListener('click', (event) => {
        if (!event.isTrusted) return;

        const target = getActionTarget(event.target);
        if (!target) return;

        if (target.dataset && target.dataset.allowRapid === 'true') return;

        if (target.disabled || busyElements.has(target)) {
            event.preventDefault();
            event.stopPropagation();
            if (typeof event.stopImmediatePropagation === 'function') {
                event.stopImmediatePropagation();
            }
            return;
        }

        const key = getTargetKey(target);
        const customCooldown = Number(target.dataset?.cooldownMs) || DEFAULT_COOLDOWN_MS;
        const now = Date.now();
        const lastTime = lastClickByKey.get(key) || 0;

        if (now - lastTime < customCooldown) {
            event.preventDefault();
            event.stopPropagation();
            if (typeof event.stopImmediatePropagation === 'function') {
                event.stopImmediatePropagation();
            }
            return;
        }

        lastClickByKey.set(key, now);
        busyElements.add(target);
        target.setAttribute('data-busy', '1');
        target.style.pointerEvents = 'none';

        releaseLock(target, customCooldown);
    }, true);
})();

window.adminStatusRules = Array.isArray(window.adminStatusRules) ? window.adminStatusRules : [];

function openStatusRulesModal() {
    document.getElementById("statusRulesModal")?.classList.remove("hidden");
    toggleStatusRuleDynamicFields();
    renderStatusRulesCards();
}
window.openStatusRulesModal = openStatusRulesModal;

function closeStatusRulesModal() {
    document.getElementById("statusRulesModal")?.classList.add("hidden");
}
window.closeStatusRulesModal = closeStatusRulesModal;

function refreshStatusRulesCardSummary() {
    const rules = Array.isArray(window.adminStatusRules) ? window.adminStatusRules : [];
    const badge = document.getElementById("statusRulesCountBadge");
    const summary = document.getElementById("statusRulesSummaryText");

    if (badge) {
        badge.textContent = `${rules.length} قاعدة`;
    }

    if (summary) {
        summary.textContent = rules.length
            ? `الحالات: ${rules.map((r) => r && r.statusName).filter(Boolean).join(" • ")}`
            : "تحكم في التحصيل، عمولة المندوب، شحن التاجر، المخزن، والتوالف لكل حالة";
    }
}
window.refreshStatusRulesCardSummary = refreshStatusRulesCardSummary;

function toggleStatusRuleDynamicFields() {
    const cType = document.getElementById("ruleCollectionType")?.value;
    document.getElementById("ruleFixedAmountBox")?.classList.toggle("hidden", cType !== "fixed");
    document.getElementById("rulePercentageBox")?.classList.toggle("hidden", cType !== "percentage");

    const dTarget = document.getElementById("ruleDamageTarget")?.value;
    const dAmountType = document.getElementById("ruleDamageAmountType")?.value;
    document.getElementById("ruleDamageValueBox")?.classList.toggle("hidden", dTarget === "none");
    document.getElementById("ruleDamageFixedBox")?.classList.toggle(
        "hidden",
        dTarget === "none" || dAmountType !== "fixed"
    );
}
window.toggleStatusRuleDynamicFields = toggleStatusRuleDynamicFields;

function resetStatusRuleForm() {
    const editIndexEl = document.getElementById("ruleEditIndex");
    if (editIndexEl) editIndexEl.value = "-1";
    document.getElementById("statusRuleForm")?.reset();
    const allowSelectEl = document.getElementById("ruleAllowCourierSelect");
    if (allowSelectEl) allowSelectEl.checked = true;
    toggleStatusRuleDynamicFields();
}
window.resetStatusRuleForm = resetStatusRuleForm;

function saveStatusRuleFromForm(e) {
    if (e && typeof e.preventDefault === "function") e.preventDefault();

    const idx = Number(document.getElementById("ruleEditIndex")?.value ?? -1);
    const statusName = String(document.getElementById("ruleStatusName")?.value || "").trim();
    if (!statusName) return;

    const pctRaw = Number(document.getElementById("ruleCollectionPercentage")?.value || 0);
    const clampedPct = Math.min(100, Math.max(1, pctRaw || 1));

    const ruleObj = {
        statusName,
        allowCourierSelect: Boolean(document.getElementById("ruleAllowCourierSelect")?.checked ?? true),
        enabled: true,
        collectionType: document.getElementById("ruleCollectionType")?.value || "zero",
        collectionFixedAmount: Number(document.getElementById("ruleCollectionFixedAmount")?.value || 0),
        collectionPercentage: clampedPct,
        collectionBasis: document.getElementById("ruleCollectionBasis")?.value || "order",
        courierCommissionType: document.getElementById("ruleCourierCommissionType")?.value || "zero",
        merchantShippingType: document.getElementById("ruleMerchantShippingType")?.value || "none",
        warehouseAction: document.getElementById("ruleWarehouseAction")?.value || "none",
        damageTarget: document.getElementById("ruleDamageTarget")?.value || "none",
        damageAmountType: document.getElementById("ruleDamageAmountType")?.value || "order_amount",
        damageFixedAmount: Number(document.getElementById("ruleDamageFixedAmount")?.value || 0)
    };

    if (idx >= 0 && window.adminStatusRules[idx]) {
        window.adminStatusRules[idx] = ruleObj;
    } else {
        window.adminStatusRules.push(ruleObj);
    }

    renderStatusRulesCards();
    persistStatusRulesToCloud(window.adminStatusRules);
    resetStatusRuleForm();
}
window.saveStatusRuleFromForm = saveStatusRuleFromForm;

function editStatusRule(idx) {
    const r = window.adminStatusRules[idx];
    if (!r) return;

    openStatusRulesModal();

    const editIndexEl = document.getElementById("ruleEditIndex");
    const statusNameEl = document.getElementById("ruleStatusName");
    const allowSelectEl = document.getElementById("ruleAllowCourierSelect");
    const collTypeEl = document.getElementById("ruleCollectionType");
    const collFixedEl = document.getElementById("ruleCollectionFixedAmount");
    const collPctEl = document.getElementById("ruleCollectionPercentage");
    const collBasisEl = document.getElementById("ruleCollectionBasis");
    const commTypeEl = document.getElementById("ruleCourierCommissionType");
    const merchShipEl = document.getElementById("ruleMerchantShippingType");
    const whActionEl = document.getElementById("ruleWarehouseAction");
    const dmgTargetEl = document.getElementById("ruleDamageTarget");
    const dmgAmtTypeEl = document.getElementById("ruleDamageAmountType");
    const dmgFixedEl = document.getElementById("ruleDamageFixedAmount");

    if (editIndexEl) editIndexEl.value = String(idx);
    if (statusNameEl) statusNameEl.value = r.statusName || "";
    if (allowSelectEl) allowSelectEl.checked = r.allowCourierSelect !== false;
    if (collTypeEl) collTypeEl.value = r.collectionType || "zero";
    if (collFixedEl) collFixedEl.value = r.collectionFixedAmount ?? 0;
    if (collPctEl) collPctEl.value = r.collectionPercentage ?? 10;
    if (collBasisEl) collBasisEl.value = r.collectionBasis || "order";
    if (commTypeEl) commTypeEl.value = r.courierCommissionType || "zero";
    if (merchShipEl) merchShipEl.value = r.merchantShippingType || "none";
    if (whActionEl) whActionEl.value = r.warehouseAction || "none";
    if (dmgTargetEl) dmgTargetEl.value = r.damageTarget || "none";
    if (dmgAmtTypeEl) dmgAmtTypeEl.value = r.damageAmountType || "order_amount";
    if (dmgFixedEl) dmgFixedEl.value = r.damageFixedAmount ?? 0;

    toggleStatusRuleDynamicFields();
}
window.editStatusRule = editStatusRule;

function deleteStatusRule(idx) {
    if (!Array.isArray(window.adminStatusRules) || !window.adminStatusRules[idx]) return;
    window.adminStatusRules.splice(idx, 1);
    renderStatusRulesCards();
    persistStatusRulesToCloud(window.adminStatusRules);
}
window.deleteStatusRule = deleteStatusRule;

function formatCollectionLabel(r) {
    if (!r) return "0 تحصيل";
    if (r.collectionType === "order_amount") return "مبلغ الأوردر";
    if (r.collectionType === "shipping_table") return "حسب جدول الشحن";
    if (r.collectionType === "fixed") return `ثابت (${r.collectionFixedAmount || 0} ج.م)`;
    if (r.collectionType === "percentage") {
        const basisTxt = r.collectionBasis === "shipping" ? "الشحن" : "الأوردر";
        return `${r.collectionPercentage || 1}% من ${basisTxt}`;
    }
    return "0 تحصيل";
}

function formatDamageLabel(r) {
    if (!r || !r.damageTarget || r.damageTarget === "none") return "بدون توالف";
    const who =
        r.damageTarget === "courier" ? "المندوب" : r.damageTarget === "merchant" ? "التاجر" : "الشركة";
    const valTxt =
        r.damageAmountType === "fixed" ? `${r.damageFixedAmount || 0} ج.م` : "قيمة الأوردر";
    return `${who} (${valTxt})`;
}

function renderStatusRulesCards() {
    const container = document.getElementById("statusRulesCardsList");
    const rules = Array.isArray(window.adminStatusRules) ? window.adminStatusRules : [];

    refreshStatusRulesCardSummary();

    if (!container) return;

    if (!rules.length) {
        container.innerHTML = `
      <div class="col-span-full p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
        لا توجد قواعد مضافة بعد — أضف أول قاعدة من النموذج بالأعلى
      </div>
    `;
        return;
    }

    container.innerHTML = rules
        .map((r, i) => {
            if (!r) return "";
            const collectionText = escapeRuleHtml(formatCollectionLabel(r));
            const damageText = escapeRuleHtml(formatDamageLabel(r));
            const commissionText = escapeRuleHtml(
                r.courierCommissionType === "table" ? "حسب جدول العمولات" : "0 عمولة"
            );
            const merchantShippingText = escapeRuleHtml(
                r.merchantShippingType === "full" ? "خصم الشحن على التاجر" : "إعفاء (0)"
            );
            const warehouseText = escapeRuleHtml(
                r.warehouseAction === "return_to_warehouse" ? "مرتجع للمخزن" : "بدون حركة مخزن"
            );
            const courierVisBadge =
                r.allowCourierSelect === false
                    ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">مخفية عن المندوب</span>`
                    : `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">تظهر للمندوب</span>`;

            return `
        <div class="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-sm font-black text-slate-900">${escapeRuleHtml(r.statusName || "حالة بدون اسم")}</span>
              ${courierVisBadge}
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" onclick="editStatusRule(${i})"
                class="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold">
                تعديل
              </button>
              <button type="button" onclick="deleteStatusRule(${i})"
                class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold">
                حذف
              </button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-1.5 text-xs text-slate-600">
            <div><span class="font-bold text-slate-800">التحصيل:</span> ${collectionText}</div>
            <div><span class="font-bold text-slate-800">عمولة المندوب:</span> ${commissionText}</div>
            <div><span class="font-bold text-slate-800">شحن التاجر:</span> ${merchantShippingText}</div>
            <div><span class="font-bold text-slate-800">المخزن:</span> ${warehouseText}</div>
            <div class="col-span-2"><span class="font-bold text-slate-800">التوالف:</span> ${damageText}</div>
          </div>
        </div>
      `;
        })
        .join("");
}
window.renderStatusRulesCards = renderStatusRulesCards;

async function persistStatusRulesToCloud(rules) {
    const safeRules = Array.isArray(rules) ? rules : [];
    window.appData = Object.assign({}, window.appData || {}, { statusRules: safeRules });
    window.adminStatusRules = safeRules;

    try {
        localStorage.setItem("safira_status_rules", JSON.stringify(safeRules));
    } catch (e) {}

    try {
        const cachedLocal = JSON.parse(localStorage.getItem("app_shipping_data") || "{}") || {};
        localStorage.setItem("app_shipping_data", JSON.stringify({
            ...cachedLocal,
            ...window.appData,
            statusRules: safeRules
        }));
    } catch (e) {}

    try {
        const apiBase = typeof API_BASE_URL !== "undefined"
            ? String(API_BASE_URL).replace(/\/+$/, "")
            : (window.API_BASE || window.BACKEND_URL || "/api");
        const cleanBase = String(apiBase).replace(/\/+$/, "");
        const endpoint = cleanBase.endsWith("/api") ? `${cleanBase}/rates` : `${cleanBase}/api/rates`;

        const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                statusRules: safeRules,
                allowEmptyStatusRules: safeRules.length === 0
            })
        });

        if (!res.ok) {
            console.warn("تعذر حفظ قواعد الحالات سحابياً - حالة الاستجابة:", res.status);
        }
    } catch (err) {
        console.warn("تعذر حفظ قواعد الحالات سحابياً:", err);
    }
}
window.persistStatusRulesToCloud = persistStatusRulesToCloud;

function loadSavedStatusRules() {
    try {
        let resolvedRules = null;

        if (Array.isArray(window.appData?.statusRules) && window.appData.statusRules.length > 0) {
            resolvedRules = window.appData.statusRules;
        } else {
            const saved = JSON.parse(localStorage.getItem("safira_status_rules") || "null");
            if (Array.isArray(saved) && saved.length > 0) {
                resolvedRules = saved;
            } else {
                const cachedApp = JSON.parse(localStorage.getItem("app_shipping_data") || "{}") || {};
                if (Array.isArray(cachedApp.statusRules) && cachedApp.statusRules.length > 0) {
                    resolvedRules = cachedApp.statusRules;
                }
            }
        }

        if (Array.isArray(resolvedRules)) {
            window.adminStatusRules = resolvedRules;
            window.appData = Object.assign({}, window.appData || {}, { statusRules: resolvedRules });
        }
    } catch (err) {
        console.warn("تعذر قراءة قواعد الحالات المحفوظة:", err);
    }

    if (typeof refreshStatusRulesCardSummary === "function") {
        refreshStatusRulesCardSummary();
    }
    if (typeof renderStatusRulesCards === "function") {
        renderStatusRulesCards();
    }
}
window.loadSavedStatusRules = loadSavedStatusRules;

(function attachGlobalAppSyncAndRenderEngine() {
    if (window.__safiraGlobalSyncEngineInstalled) return;
    window.__safiraGlobalSyncEngineInstalled = true;

    let isRenderingAll = false;
    let pendingRenderTimer = null;
    let queuedAfterRender = false;

    const GLOBAL_REFRESH_CANDIDATES = [
        "renderTabs",
        "renderStaffUsersTable",
        "renderOverviewStats",
        "renderChart",
        "renderShipmentsTable",
        "renderLogisticDistributionTable",
        "renderWarehouseTables",
        "renderPendingApproval",
        "renderWarehouseReturnsTable",
        "renderWarehouseReturns",
        "updateSelectionStats",
        "updateSelectedWarehouseTotals",
        "renderReturnAnalyticsUI",
        "updateReturnSummary",
        "renderMerchantsSection",
        "loadMerchantsTable",
        "renderCouriersSection",
        "loadCouriersTable",
        "renderCustomersList",
        "renderCourierFinancialTables",
        "renderFinancePage",
        "refreshStatusRulesCardSummary",
        "renderStatusRulesCards",
        "renderSoftDeleteData"
    ];

    function runSpecialUIHelpers() {
        if (typeof window.filterShipmentsTable === "function") {
            try {
                const hasSearch = Boolean(document.getElementById("shipmentSearchInput")?.value?.trim());
                const hasFrom = Boolean(document.getElementById("filterDateFrom")?.value);
                const hasTo = Boolean(document.getElementById("filterDateTo")?.value);
                if (hasSearch || hasFrom || hasTo) {
                    window.filterShipmentsTable();
                }
            } catch (err) {
                console.warn("[GlobalSync] Skipped filterShipmentsTable:", err?.message || err);
            }
        }

        if (typeof window.filterWarehouseShipments === "function") {
            try {
                const hasWhSearch = Boolean(document.getElementById("warehouseSearchInput")?.value?.trim());
                if (hasWhSearch) {
                    window.filterWarehouseShipments();
                }
            } catch (err) {
                console.warn("[GlobalSync] Skipped filterWarehouseShipments:", err?.message || err);
            }
        }

        if (typeof window.filterSelectedMerchantData === "function" && window.currentSelectedMerchantId) {
            try {
                window.filterSelectedMerchantData();
            } catch (err) {
                console.warn("[GlobalSync] Skipped filterSelectedMerchantData:", err?.message || err);
            }
        }

        if (typeof window.filterSelectedCourierData === "function" && window.currentSelectedCourierId) {
            try {
                window.filterSelectedCourierData();
            } catch (err) {
                console.warn("[GlobalSync] Skipped filterSelectedCourierData:", err?.message || err);
            }
        }

        if (typeof window.renderReturnAnalyticsUI === "function") {
            try {
                const analyticsContainer = document.getElementById("returnAnalyticsContainer") || document.getElementById("returnAnalyticsUI");
                if (analyticsContainer) {
                    window.renderReturnAnalyticsUI(analyticsContainer.id);
                }
            } catch (err) {
                console.warn("[GlobalSync] Skipped renderReturnAnalyticsUI:", err?.message || err);
            }
        }
    }

    function executeGlobalUIUpdate() {
        if (isRenderingAll) {
            queuedAfterRender = true;
            return;
        }
        isRenderingAll = true;
        queuedAfterRender = false;

        const runBatch = () => {
            try {
                const executed = new Set();

                for (const fnName of GLOBAL_REFRESH_CANDIDATES) {
                    const fn = window[fnName];
                    if (typeof fn === "function" && !fn.__isGlobalSyncWrapper && !executed.has(fnName)) {
                        executed.add(fnName);
                        try {
                            fn();
                        } catch (err) {
                            console.warn(`[GlobalSync] Skipped error in ${fnName}:`, err?.message || err);
                        }
                    }
                }

                runSpecialUIHelpers();
            } finally {
                isRenderingAll = false;
                if (queuedAfterRender) {
                    queuedAfterRender = false;
                    scheduleGlobalUIUpdate(80);
                }
            }
        };

        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(runBatch);
        } else {
            runBatch();
        }
    }

    // ==========================================
    // 1. أدوات الـ API والحسابات والحفظ الآمن
    // ==========================================
    function toSafeNumber(value, fallback = 0) {
        if (typeof value === 'number') {
            return Number.isFinite(value) ? value : fallback;
        }
        if (typeof value === 'string') {
            const normalized = value
                .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632))
                .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776))
                .replace(/[^\d.-]/g, '');
            if (!normalized || normalized === '-' || normalized === '.') return fallback;
            const parsed = Number(normalized);
            return Number.isFinite(parsed) ? parsed : fallback;
        }
        return fallback;
    }

    function getResolvedApiBaseUrl() {
        const rawBase =
            (typeof API_BASE_URL !== 'undefined' && API_BASE_URL) ||
            (typeof window !== 'undefined' && window.API_BASE_URL) ||
            '';
        const cleaned = String(rawBase).trim().replace(/\/+$/, '');
        if (cleaned) return cleaned;
        if (typeof window !== 'undefined' && window.location && window.location.origin) {
            return String(window.location.origin).replace(/\/+$/, '');
        }
        return '';
    }

    function buildApiUrl(endpoint) {
        const rawEndpoint = String(endpoint || '').trim();
        if (!rawEndpoint) return getResolvedApiBaseUrl();
        if (/^https?:\/\//i.test(rawEndpoint)) {
            return rawEndpoint;
        }

        const base = getResolvedApiBaseUrl();
        const path = rawEndpoint.startsWith('/') ? rawEndpoint : `/${rawEndpoint}`;

        if (base.endsWith('/api') && path.startsWith('/api/')) {
            return `${base}${path.slice(4)}`;
        }
        return `${base}${path}`;
    }

    async function apiFetchJson(endpoint, options = {}) {
        const url = buildApiUrl(endpoint);
        const mergedOptions = {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(options.headers || {})
            }
        };

        const res = await fetch(url, mergedOptions);
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
            const text = await res.text().catch(() => '');
            throw new Error(text || `استجابة غير JSON من ${url}`);
        }

        const data = await res.json();
        if (!res.ok) {
            const errMsg = (data && (data.message || data.error)) || `فشل الطلب (${res.status})`;
            const error = new Error(errMsg);
            error.status = res.status;
            error.data = data;
            throw error;
        }
        return data;
    }

    function mergeCloudArraySafely(serverItems, currentItems = [], opts = {}) {
        const safeCurrent = Array.isArray(currentItems) ? currentItems : [];
        const allowEmpty = Boolean(opts.allowEmptyServerArray);

        if (!Array.isArray(serverItems)) {
            return safeCurrent;
        }
        if (serverItems.length === 0 && !allowEmpty && safeCurrent.length > 0) {
            return safeCurrent;
        }

        const getKey = (item) => {
            if (!item || typeof item !== 'object') return null;
            return item.id ?? item._id ?? item.code ?? item.trackingNumber ?? null;
        };

        const serverMap = new Map();
        const withoutKey = [];

        serverItems.forEach(item => {
            if (!item || typeof item !== 'object') return;
            const key = getKey(item);
            if (key !== null && key !== undefined && String(key) !== '') {
                serverMap.set(String(key), item);
            } else {
                withoutKey.push(item);
            }
        });

        const result = [];
        const seenKeys = new Set();

        safeCurrent.forEach(localItem => {
            if (!localItem || typeof localItem !== 'object') return;
            const key = getKey(localItem);
            if (key !== null && key !== undefined && String(key) !== '') {
                const keyStr = String(key);
                seenKeys.add(keyStr);
                if (serverMap.has(keyStr)) {
                    result.push({ ...localItem, ...serverMap.get(keyStr) });
                } else {
                    result.push(localItem);
                }
            } else {
                result.push(localItem);
            }
        });

        serverMap.forEach((srvItem, keyStr) => {
            if (!seenKeys.has(keyStr)) {
                result.push(srvItem);
            }
        });

        return result.concat(withoutKey);
    }

    function createGuardedSave(saveFn, minIntervalMs = 350) {
        let queue = Promise.resolve();
        let lastRunAt = 0;

        return function guardedSave(...args) {
            queue = queue.then(async () => {
                const now = Date.now();
                const elapsed = now - lastRunAt;
                if (elapsed < minIntervalMs) {
                    await new Promise(resolve => setTimeout(resolve, minIntervalMs - elapsed));
                }
                lastRunAt = Date.now();
                return await saveFn.apply(this, args);
            }).catch(err => {
                console.error('خطأ أثناء الحفظ:', err);
            });
            return queue;
        };
    }

    window.toSafeNumber = toSafeNumber;
    window.getResolvedApiBaseUrl = getResolvedApiBaseUrl;
    window.buildApiUrl = buildApiUrl;
    window.apiFetchJson = apiFetchJson;
    window.mergeCloudArraySafely = mergeCloudArraySafely;
    window.createGuardedSave = createGuardedSave;

    function bindSafeFinanceForm(formOrId, onSubmitHandler) {
        const formEl = typeof formOrId === 'string'
            ? document.getElementById(formOrId)
            : formOrId;

        if (!formEl || formEl.dataset.safiraFinanceBound === 'true') return;
        formEl.dataset.safiraFinanceBound = 'true';

        formEl.querySelectorAll('button[type="submit"], button:not([type])').forEach(btn => {
            btn.setAttribute('data-allow-rapid-click', 'true');
        });

        let isSubmitting = false;

        formEl.addEventListener('submit', async (event) => {
            event.preventDefault();
            event.stopPropagation();

            if (isSubmitting) return;
            isSubmitting = true;

            const submitButtons = Array.from(formEl.querySelectorAll('button[type="submit"]'));
            submitButtons.forEach(btn => {
                btn.disabled = true;
            });

            try {
                const rawData = Object.fromEntries(new FormData(formEl).entries());
                ['amount', 'value', 'total', 'paid', 'remaining', 'discount', 'fee', 'commission'].forEach(key => {
                    if (key in rawData) {
                        rawData[key] = toSafeNumber(rawData[key], 0);
                    }
                });

                if (typeof onSubmitHandler === 'function') {
                    await onSubmitHandler(rawData, event, formEl);
                }
            } finally {
                isSubmitting = false;
                submitButtons.forEach(btn => {
                    btn.disabled = false;
                });
            }
        });
    }

    window.bindSafeFinanceForm = bindSafeFinanceForm;

    function scheduleGlobalUIUpdate(delay = 60) {
        if (pendingRenderTimer) {
            clearTimeout(pendingRenderTimer);
        }
        pendingRenderTimer = setTimeout(() => {
            pendingRenderTimer = null;
            executeGlobalUIUpdate();
        }, delay);
    }

    window.scheduleGlobalUIUpdate = scheduleGlobalUIUpdate;
    window.executeGlobalUIUpdate = executeGlobalUIUpdate;

    if (typeof window.refreshDistributionAndWarehouseUI === "function" && !window.refreshDistributionAndWarehouseUI.__globalWrapped) {
        const origRefresh = window.refreshDistributionAndWarehouseUI;
        const wrappedRefresh = function (...args) {
            const res = origRefresh.apply(this, args);
            scheduleGlobalUIUpdate(40);
            return res;
        };
        wrappedRefresh.__globalWrapped = true;
        wrappedRefresh.__isGlobalSyncWrapper = true;
        window.refreshDistributionAndWarehouseUI = wrappedRefresh;
    }

    if (typeof window.switchTab === "function" && !window.switchTab.__globalWrapped) {
        const origSwitchTab = window.switchTab;
        const wrappedSwitchTab = function (...args) {
            const result = origSwitchTab.apply(this, args);
            scheduleGlobalUIUpdate(40);
            return result;
        };
        wrappedSwitchTab.__globalWrapped = true;
        wrappedSwitchTab.__isGlobalSyncWrapper = true;
        window.switchTab = wrappedSwitchTab;
    }

    if (!console.log.__globalSyncWrapped) {
        const origConsoleLog = console.log;
        const wrappedConsoleLog = function (...args) {
            origConsoleLog.apply(this, args);
            if (!isRenderingAll) {
                const text = args.map(a => String(a ?? "")).join(" ");
                if (text.includes("SYNC OK")) {
                    scheduleGlobalUIUpdate(70);
                }
            }
        };
        wrappedConsoleLog.__globalSyncWrapped = true;
        wrappedConsoleLog.__isGlobalSyncWrapper = true;
        console.log = wrappedConsoleLog;
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => scheduleGlobalUIUpdate(120), { once: true });
    } else {
        scheduleGlobalUIUpdate(120);
    }
})();

// ==========================================
// تطبيق الخيار الأول: مصدر مخزن منضبط + إشارة بانتظار الاعتماد
// ==========================================

(function applyWarehouseReturnsOptionOne() {
    if (typeof window.getWarehouseReturnsSourceList === 'function' && !window.getWarehouseReturnsSourceList.__optOnePatched) {
        const origSourceList = window.getWarehouseReturnsSourceList;

        window.getWarehouseReturnsSourceList = function (...args) {
            const base = origSourceList.apply(this, args);
            const list = Array.isArray(base) ? base.slice() : [];
            const store = typeof getWarehouseStore === 'function' ? getWarehouseStore() : window.appData;
            const shipments = Array.isArray(store?.shipments) ? store.shipments : [];

            const keyOf = (s) => String(s?.code ?? s?.id ?? s?._id ?? s?.waybill ?? '').trim();
            const seen = new Set(list.map(keyOf).filter(Boolean));

            shipments.forEach((s) => {
                if (!s || s.isDeleted || s.assignedToMerchant) return;
                const k = keyOf(s);
                if (!k || seen.has(k)) return;

                const text = [s.status, s.statusReason, s.returnReason, s.notes, s.note].join(' ');
                const isRet = (typeof isReturnStatus === 'function' && isReturnStatus(s)) || /مرتجع|رفض|ملغي|مؤجل/i.test(text);
                const whStatus = String(s.warehouseReturnStatus || '').trim();
                const inWarehouseFlow = Boolean(
                    s.warehouseApproved ||
                    s.warehouseReceived ||
                    s.returnAssignedToWarehouse ||
                    ['approved', 'pending', 'pending_admin_approval'].includes(whStatus) ||
                    String(s.status || '').trim() === 'في المخزن'
                );

                if (isRet && inWarehouseFlow) {
                    seen.add(k);
                    list.push(s);
                }
            });

            return list;
        };
        window.getWarehouseReturnsSourceList.__optOnePatched = true;
    }

    // ربط التحديد والإسناد في الكارت بالمعتمد/المستلم فقط ومنع إسناد غير المعتمد
    if (typeof window.openMerchantReturnsCard === 'function' && !window.openMerchantReturnsCard.__optOneGuard) {
        const origOpen = window.openMerchantReturnsCard;

        window.openMerchantReturnsCard = function (merchant, ...rest) {
            const res = origOpen.apply(this, [merchant, ...rest]);

            const store = typeof getReturnsStore === 'function' ? getReturnsStore() : window.appData;
            const shipments = Array.isArray(store?.shipments) ? store.shipments : [];
            const bodyEl = document.getElementById('mrmBody');

            if (bodyEl) {
                const blockedKeys = new Set();

                bodyEl.querySelectorAll('tr').forEach((tr) => {
                    const key = String(tr.getAttribute('data-return-key') || tr.children?.[1]?.textContent || '').trim();
                    if (!key) return;

                    const s = shipments.find(item =>
                        item && !item.isDeleted &&
                        [item.code, item.id, item._id, item.waybill].some(v => String(v ?? '').trim() === key)
                    );
                    if (!s) return;

                    const isApproved = Boolean(s.warehouseApproved || s.warehouseReturnStatus === 'approved');
                    if (!isApproved) {
                        blockedKeys.add(key);
                        const cb = tr.querySelector('input[type="checkbox"]');
                        if (cb) {
                            cb.checked = false;
                            cb.disabled = true;
                            cb.title = 'يلزم اعتماد استلام المخزن أولاً';
                        }
                        tr.classList.add('opacity-70', 'bg-amber-50/50');
                        const reasonCell = tr.children?.[3];
                        if (reasonCell && !reasonCell.dataset.optOneTagged) {
                            reasonCell.dataset.optOneTagged = '1';
                            reasonCell.innerHTML += ' <span class="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">بانتظار اعتماد المخزن</span>';
                        }
                    }
                });

                if (typeof _selectedReturnIds !== 'undefined' && _selectedReturnIds instanceof Set) {
                    blockedKeys.forEach(k => _selectedReturnIds.delete(k));
                }
                if (window._selectedReturnIds instanceof Set) {
                    blockedKeys.forEach(k => window._selectedReturnIds.delete(k));
                }
                if (typeof updateReturnSummary === 'function') updateReturnSummary();
                if (typeof renderReturnsHandoverActionBar === 'function' && document.getElementById('mrmPickerHost')) {
                    renderReturnsHandoverActionBar('mrmPickerHost', merchant);
                }
            }

            return res;
        };
        window.openMerchantReturnsCard.__optOneGuard = true;
    }
})();

// ==========================================
// فصل دورة المرتجعات عن التوزيع + ضمان ظهور المعتمد في كارت التاجر
// ==========================================
(function fixReturnsAndLogisticsSeparation() {
    const isReturnInApprovalOrHandoverFlow = (s) => {
        if (!s || s.isDeleted) return false;
        const st = String(s.status || '').trim();
        const whSt = String(s.warehouseReturnStatus || '').trim();
        const text = [s.statusReason, s.returnReason, s.notes, s.note].join(' ');
        const isRet =
            (typeof isReturnStatus === 'function' && isReturnStatus(s)) ||
            /مرتجع|رفض|ملغي|مؤجل/i.test(text);

        return Boolean(
            s.warehouseApproved === true ||
            whSt === 'approved' ||
            whSt === 'pending' ||
            whSt === 'pending_admin_approval' ||
            (isRet && st === 'في المخزن')
        );
    };

    // 1) استبعاد المرتجعات المعتمدة/قيد الاعتماد من قائمة أهلية التوزيع
    if (typeof window.getEligibleDistributionShipments === 'function' && !window.getEligibleDistributionShipments.__retExcl) {
        const origEligible = window.getEligibleDistributionShipments;
        window.getEligibleDistributionShipments = function (...args) {
            const list = origEligible.apply(this, args);
            return Array.isArray(list)
                ? list.filter((s) => !isReturnInApprovalOrHandoverFlow(s))
                : list;
        };
        window.getEligibleDistributionShipments.__retExcl = true;
    }

    // 2) تغليف جدول التوزيع اللوجستي لمنع تسريب المرتجعات إليه
    if (typeof window.renderLogisticDistributionTable === 'function' && !window.renderLogisticDistributionTable.__retExcl) {
        const origRenderDist = window.renderLogisticDistributionTable;
        window.renderLogisticDistributionTable = function (...args) {
            const store = typeof getWarehouseStore === 'function' ? getWarehouseStore() : window.appData;
            const shipments = Array.isArray(store?.shipments) ? store.shipments : null;
            const backup = shipments ? shipments.slice() : null;

            try {
                if (shipments) {
                    store.shipments = shipments.filter((s) => !isReturnInApprovalOrHandoverFlow(s));
                }
                return origRenderDist.apply(this, args);
            } finally {
                if (store && backup) {
                    const current = Array.isArray(store.shipments) ? store.shipments : [];
                    const keyOf = (x) => String(x?.code ?? x?.id ?? x?._id ?? x?.waybill ?? '').trim();
                    const curMap = new Map(current.map((x) => [keyOf(x), x]).filter(([k]) => k));
                    store.shipments = backup.map((orig) => {
                        const k = keyOf(orig);
                        return k && curMap.has(k) ? curMap.get(k) : orig;
                    });
                }
            }
        };
        window.renderLogisticDistributionTable.__retExcl = true;
    }

    // 3) ضمان أن getMerchantWarehouseReturns لا تسقط الشحنة المعتمدة لمجرد warehouseReceived === false
    if (typeof window.getMerchantWarehouseReturns === 'function' && !window.getMerchantWarehouseReturns.__retIncludeApproved) {
        const origGetMerchantReturns = window.getMerchantWarehouseReturns;
        window.getMerchantWarehouseReturns = function (merchant, ...args) {
            const base = origGetMerchantReturns.apply(this, [merchant, ...args]);
            const list = Array.isArray(base) ? base.slice() : [];
            const store = typeof getWarehouseStore === 'function' ? getWarehouseStore() : window.appData;
            const shipments = Array.isArray(store?.shipments) ? store.shipments : [];

            const targetMerchant = typeof merchant === 'object' ? merchant?.name : merchant;
            const norm = (v) =>
                typeof _retNormAr === 'function'
                    ? _retNormAr(v)
                    : String(v || '').trim().toLowerCase();

            const matchMerchant = (s) => {
                if (!targetMerchant) return true;
                if (typeof _matchesMerchantLoose === 'function') {
                    return _matchesMerchantLoose(s, targetMerchant);
                }
                const mName = typeof s?.merchant === 'object' ? s?.merchant?.name : s?.merchant;
                return norm(mName) === norm(targetMerchant);
            };

            const keyOf = (s) => String(s?.code ?? s?.id ?? s?._id ?? s?.waybill ?? '').trim();
            const seen = new Set(list.map(keyOf).filter(Boolean));

            shipments.forEach((s) => {
                if (!s || s.isDeleted || s.assignedToMerchant) return;
                if (!matchMerchant(s)) return;
                const k = keyOf(s);
                if (!k || seen.has(k)) return;

                const isApprovedReturn =
                    s.warehouseApproved === true ||
                    String(s.warehouseReturnStatus || '').trim() === 'approved';

                if (isApprovedReturn) {
                    seen.add(k);
                    list.push(s);
                }
            });

            return list;
        };
        window.getMerchantWarehouseReturns.__retIncludeApproved = true;
    }

    // 4) إعادة رسم التوزيع والمرتجعات عند التحديث المجمع
    if (typeof window.refreshDistributionAndWarehouseUI === 'function' && !window.refreshDistributionAndWarehouseUI.__retHooked) {
        const origRefresh = window.refreshDistributionAndWarehouseUI;
        window.refreshDistributionAndWarehouseUI = function (...args) {
            const res = origRefresh.apply(this, args);
            if (typeof window.renderWarehouseReturnsTable === 'function') {
                window.renderWarehouseReturnsTable();
            }
            return res;
        };
        window.refreshDistributionAndWarehouseUI.__retHooked = true;
    }
})();

// ==========================================
// إصلاح نداء المزامنة داخل approveWarehouseReturn + حماية السحابة (نسخة واحدة)
// ==========================================
(function fixWarehouseReturnCloudPush() {
    const currentFn = window.approveWarehouseReturn;
    if (typeof currentFn !== 'function' || currentFn.__safePush) return;
    const origApprove = currentFn;

    const wrappedApprove = async function (codeOrId) {
        const key = String(codeOrId ?? '').trim();
        const res = await origApprove.apply(this, arguments);

        const store = typeof getWarehouseStore === 'function' ? getWarehouseStore() : window.appData;
        const shipments = Array.isArray(store?.shipments) ? store.shipments : [];
        const item = shipments.find(
            (s) =>
                s &&
                !s.isDeleted &&
                [s.code, s.id, s._id, s.waybill].some((v) => String(v ?? '').trim() === key)
        );

        const targetId = key || String(item?.id || item?.code || '').trim();
        const isApproved =
            item?.warehouseApproved === true ||
            item?.warehouseReturnStatus === 'approved' ||
            res === true;

        if (targetId && isApproved) {
            const nowIso = new Date().toISOString();
            const actor =
                item?.warehouseApprovedBy ||
                (typeof getCurrentUserName === 'function' ? getCurrentUserName() : 'المخزن');

            const patch = {
                warehouseApproved: true,
                warehouseReceived: true,
                returnAssignedToWarehouse: true,
                warehouseReturnStatus: 'approved',
                warehouseApprovedAt: item?.warehouseApprovedAt || nowIso,
                warehouseReceivedAt: item?.warehouseReceivedAt || nowIso,
                warehouseApprovedBy: actor,
                status: 'في المخزن',
                updatedAt: nowIso
            };

            if (item) Object.assign(item, patch);

            let cloudSaved = false;
            try {
                const pushFn =
                    typeof window.pushReturnApprovalToCloud === 'function'
                        ? window.pushReturnApprovalToCloud
                        : (typeof pushReturnApprovalToCloud === 'function' ? pushReturnApprovalToCloud : null);

                if (pushFn) {
                    cloudSaved = Boolean(await pushFn(item || { id: targetId, code: targetId }, patch));
                }
            } catch (err) {
                console.warn('Return cloud push error:', err);
            }

            try {
                if (typeof window.syncItemToStoreShipments === 'function') {
                    window.syncItemToStoreShipments(targetId, patch);
                }
            } catch (_) {}

            try {
                if (typeof window.saveDataSafe === 'function') {
                    window.saveDataSafe();
                } else if (typeof window.saveData === 'function' && store) {
                    window.saveData(store);
                }
            } catch (_) {}

            if (!cloudSaved && typeof showNotification === 'function') {
                showNotification('تم الاعتماد محلياً لكن فشل الحفظ السحابي على السيرفر', 'warning');
            } else if (cloudSaved && typeof window.renderWarehouseSection === 'function') {
                try {
                    window.renderWarehouseSection();
                } catch (_) {}
            }
        }

        return res;
    };

    wrappedApprove.__safePush = true;
    window.approveWarehouseReturn = wrappedApprove;
})();


// ==========================================
// تشغيل التحديث السحابي تلقائياً عند فتح التطبيق قبل الدخول
// ==========================================
(function autoSyncCloudOnBoot() {
    if (window.__safiraAutoCloudSyncBound) return;
    window.__safiraAutoCloudSyncBound = true;

    let running = false;
    let done = false;

    const triggerInitialCloudLoad = async (reason) => {
        if (running || done) return;
        if (typeof window.loadCloudData !== 'function') return;

        running = true;
        try {
            await window.loadCloudData({ reason, preLogin: true });
            done = true;
        } catch (err) {
            console.warn('Initial cloud sync skipped/failed:', err);
        } finally {
            running = false;
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => triggerInitialCloudLoad('dom_ready'), { once: true });
    } else {
        triggerInitialCloudLoad('immediate');
    }

    window.addEventListener('load', () => triggerInitialCloudLoad('window_load'), { once: true });
})();

// ==========================================
// تثبيت حالة تحديد مرتجعات التاجر ومنع إلغاء الـ checkbox بعد change
// ==========================================
(function lockMerchantReturnsCheckboxSelection() {
    if (window.__mrmSelectionLockBound) return;
    window.__mrmSelectionLockBound = true;

    const getSelectionSet = () => {
        if (!(window._selectedReturnIds instanceof Set)) {
            window._selectedReturnIds = new Set(
                Array.isArray(window._selectedReturnIds) ? window._selectedReturnIds : []
            );
        }
        return window._selectedReturnIds;
    };

    const syncAllSelectionStores = (set) => {
        window._selectedReturnIds = set;
        if (typeof window._syncExternalSelectedReturns === 'function') {
            try { window._syncExternalSelectedReturns(set); } catch (_) {}
        }
        if (typeof window._syncMrmSelectedSet === 'function') {
            try { window._syncMrmSelectedSet(set); } catch (_) {}
        }
    };

    document.addEventListener('change', (e) => {
        const cb = e.target instanceof HTMLInputElement && e.target.type === 'checkbox'
            ? e.target
            : null;
        if (!cb || !cb.classList.contains('ret-pick-cb')) return;
        if (!cb.closest('#merchantReturnsModal')) return;

        const key = String(cb.dataset.retKey || '').trim();
        if (!key) return;

        // منع مستمعي change المتأخرين من تصفير الاختيار بعد هذه اللحظة
        e.stopImmediatePropagation();

        const set = new Set(getSelectionSet());
        if (cb.checked) set.add(key);
        else set.delete(key);

        syncAllSelectionStores(set);

        // تحديث عداد شريط الإسناد مباشرة دون مسح الصفوف
        const host = cb.closest('#mrmPickerHost, #merchantReturnsHandoverHost, #returnHandoverPickerHost');
        if (host) {
            const totalRows = host.querySelectorAll('.ret-pick-cb').length;
            const checkedCount = [...host.querySelectorAll('.ret-pick-cb')].filter(el => set.has(String(el.dataset.retKey || '').trim())).length;
            host.querySelectorAll('*').forEach((el) => {
                if (el.children.length === 0 && /محدد:\s*\d+\s*\/\s*\d+/.test(el.textContent || '')) {
                    el.textContent = el.textContent.replace(/محدد:\s*\d+\s*\/\s*\d+/, `محدد: ${checkedCount} / ${totalRows}`);
                }
            });
        }

        if (typeof window.updateReturnSummary === 'function') {
            try { window.updateReturnSummary(); } catch (_) {}
        }

        // تأكيد بقاء الـ checkbox على حالته بعد أي إعادة مزامنة فورية
        requestAnimationFrame(() => {
            const currentCb = document.querySelector(`#merchantReturnsModal .ret-pick-cb[data-ret-key="${CSS.escape(key)}"]`);
            if (currentCb) currentCb.checked = set.has(key);
        });
    }, true);
})();
