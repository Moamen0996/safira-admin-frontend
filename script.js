// منع تهنيجة التابين
window.addEventListener('storage', (e) => {
    if (e.key === 'safira_app_data') {
        console.log('البيانات اتغيرت في تاب تاني - بحدث');
        location.reload();
    }
});
 
window.transferredShipmentsCache = JSON.parse(localStorage.getItem('safira_transferred_cache') || '[]');  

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

let appData = {
    users: {
        owner: { name: "مؤمن", pass: "admin123", role: "owner" },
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
    expenses: []
};

window.onload = async function() {
    // 1. إظهار شاشة الترحيب وجلب البيانات السحابية فوراً وقبل أي شيء
    const splash = document.getElementById('splashScreen');
    
    try {
        // تنفيذ التحديث السحابي التلقائي للجداول والبيانات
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

    // 3. التحقق من حالة تسجيل الدخول بعد اكتمال المزامنة
    checkLoginState();
};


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
    if (typeof window.appData === 'undefined' || !window.appData) {
        window.appData = {};
    }
    appData.shipments = appData.shipments || [];
    appData.merchants = appData.merchants || [];
    appData.couriers = appData.couriers || [];
    appData.payoutRequests = appData.payoutRequests || [];
    appData.settlementRequests = appData.settlementRequests || [];
    appData.expenses = appData.expenses || [];
    appData.financeTransactions = appData.financeTransactions || [];
    appData.incomes = appData.incomes || [];
}

function getNestedValue(obj, path) {
  return path.split('.').reduce((acc, part) => acc && acc[part], obj);
}
window.getNestedValue = getNestedValue;


// دالة الإشعارات العامة
function showNotification(msg, type = 'success') {
    const notif = document.createElement('div');
    notif.className = `fixed bottom-6 right-6 px-6 py-3 rounded-xl shadow-2xl z-50 text-xs font-bold text-white transition transform duration-300 ${type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'}`;
    notif.innerHTML = `<i class="fa-solid ${type === 'success' ? 'fa-check text-emerald-200' : 'fa-triangle-exclamation'} ml-2"></i>${msg}`;
    document.body.appendChild(notif);
    setTimeout(() => notif.remove(), 4000);
}

function generateId() {
    return '_' + Math.random().toString(36).substr(2, 9);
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

        // 1. جلب الشحنات
        const shipmentsRes = await fetch(`${API_BASE_URL}/shipments`).catch(() => null);
        if (shipmentsRes && shipmentsRes.ok) {
            const data = await shipmentsRes.json();
            const list = data.shipments || data.data || data || [];
            if (Array.isArray(list) && list.length > 0) {
                const activeShipments = list.filter(serverShipment => {
                    const sId = String(serverShipment.id || serverShipment._id || serverShipment.code || serverShipment.waybill || '').trim();
                    const isMarkedDeleted = Boolean(serverShipment.isDeleted) || (sId && deletedIdsSet.has(sId));

                    if (isMarkedDeleted && typeof recordSoftDelete === 'function') {
                        const alreadyArchived = sId && deletedIdsSet.has(sId);
                        if (!alreadyArchived) {
                            recordSoftDelete(
                                'shipments',
                                serverShipment,
                                serverShipment.deleteReason || 'محذوفة من السيرفر',
                                serverShipment.deletedBy || null
                            );
                            if (sId) deletedIdsSet.add(sId);
                        }
                    }

                    return !isMarkedDeleted;
                });

                // منع عودة الشحنات التي تم إسنادها للمندوب لجدول المخزن
                appData.shipments = activeShipments.map(serverShipment => {
                    const localMatch = (appData.shipments || []).find(loc =>
                        String(loc.id || loc._id || loc.waybill) === String(serverShipment.id || serverShipment._id || serverShipment.waybill)
                    );
                    // لو الشحنة محلية وتم إسنادها بالفعل، نحتفظ بحالتها المحلية لكي لا تعود للمخزن
                    if (localMatch && !serverShipment.status && (localMatch.status === 'مع المندوب' || localMatch.courierAssigned)) {
    return localMatch;
}
                    return serverShipment;
                });
            }
        }

        // 2. جلب المناديب
        const couriersRes = await fetch(`${API_BASE_URL}/couriers`).catch(() => null);
        if (couriersRes && couriersRes.ok) {
            const data = await couriersRes.json();
            const list = data.couriers || data.data || data || [];
            if (list.length > 0) {
                appData.couriers = list;
                if (!appData.users) appData.users = {};
                appData.users.couriers = list;
            }
        }

        // 3. جلب التجار (Merchants) لضمان عدم اختفاء بياناتهم
        const merchantsRes = await fetch(`${API_BASE_URL}/merchants`).catch(() => null);
        if (merchantsRes && merchantsRes.ok) {
            const data = await merchantsRes.json();
            const list = data.merchants || data.data || data || [];
            if (list.length > 0) {
                appData.merchants = list;
            }
        }

        if (typeof saveData === 'function') saveData(appData);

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


function checkLoginState() {
    const userStr = sessionStorage.getItem('safira_current_user');
    if (userStr) {
        try {
            currentUser = JSON.parse(userStr);
            document.getElementById('loginOverlay').classList.add('hidden');
            document.getElementById('mainDashboard').classList.remove('hidden');
            
            // استدعاء رندر التبويبات والبيانات فوراً لضمان ظهور كافة الصفحات
            initDashboardWithRoleDetails();
            loadCloudData();
            return;
        } catch(e){}
    }
    document.getElementById('loginOverlay').classList.remove('hidden');
    document.getElementById('mainDashboard').classList.add('hidden');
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

    // استدعاء رندر التبويبات الأساسية لظهور كل الصفحات (التجار، الخزينة، خدمة العملاء، إلخ)
    if (typeof renderTabs === 'function') renderTabs();
    if (typeof initDashboard === 'function') initDashboard();
}

function logout() {
    sessionStorage.removeItem('safira_current_user');
    currentUser = null;
    checkLoginState();
    showNotification("تم تسجيل الخروج بنجاح", "success");
}

function initDashboard() {
    if (!currentUser) return;
    
    document.getElementById('currentLoggedInName').innerText = currentUser.name || "مستخدم";
    document.getElementById('currentLoggedInInitial').innerText = (currentUser.name || "M").charAt(0);
    
    renderTabs();
    renderOverviewStats();
    renderShipmentsTable();
    renderWarehouseTables();
    renderCustomersList();
    renderMerchantsSection();
    renderCouriersSection();
    renderFinancePage();
    renderCourierFinancialTables();
    renderChart();
    loadMerchantsTable();
    loadCouriersTable();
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

    if (clickedButton) {
        clickedButton.classList.remove('bg-white', 'text-slate-700', 'border', 'border-slate-200', 'hover:bg-slate-100');
        clickedButton.classList.add('bg-emerald-600', 'text-white', 'shadow-md');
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
    window.appData.staffUsers = list;
    try {
        const cached = JSON.parse(localStorage.getItem('app_shipping_data') || '{}') || {};
        localStorage.setItem('app_shipping_data', JSON.stringify({
            ...cached,
            ...window.appData,
            staffUsers: list
        }));
    } catch (e) {}

    if (typeof saveData === 'function') {
        try { saveData(); } catch (e) {}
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
    event.preventDefault();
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

    document.getElementById('staffEditingUsername').value = user.username;
    document.getElementById('staffFullName').value = user.name || '';
    const userEl = document.getElementById('staffUsername');
    userEl.value = user.username || '';
    userEl.disabled = true;
    document.getElementById('staffPassword').value = user.password || '';
    document.getElementById('staffRolePreset').value = user.role || 'custom';
    document.getElementById('staffActive').checked = user.active !== false;

    const tabs = Array.isArray(user.allowedTabs) ? user.allowedTabs : [];
    document.querySelectorAll('input[name="staffTab"]').forEach(cb => {
        cb.checked = tabs.includes(cb.value);
    });

    document.getElementById('permDelete').checked = Boolean(user.permissions?.delete);
    document.getElementById('permSettle').checked = Boolean(user.permissions?.settle);
    document.getElementById('permEditRates').checked = Boolean(user.permissions?.edit_rates);
    document.getElementById('permManageUsers').checked = Boolean(user.permissions?.manage_users);

    document.getElementById('staffSubmitBtn').innerHTML = '<i class="fa-solid fa-floppy-disk ml-1"></i> تحديث المستخدم';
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
    let shipments = appData.shipments || [];
    if (currentUser && currentUser.role === 'merchant') {
        shipments = shipments.filter(s => s.merchant === currentUser.name);
    }

    document.getElementById('statTotalShipments').innerText = shipments.length;
    
    const merchantsEl = document.getElementById('statTotalMerchants');
    if (merchantsEl) merchantsEl.innerText = (appData.users?.merchants?.length || 0) + " تاجر";
    
    const couriersEl = document.getElementById('statTotalCouriers');
    if (couriersEl) couriersEl.innerText = (appData.users?.couriers?.length || 0) + " مندوب";

    let netProfit = shipments.reduce((acc, s) => acc + (parseFloat(s.mShip) || 0), 0);
    const netProfitEl = document.getElementById('statNetProfit');
    if (netProfitEl) netProfitEl.innerText = netProfit + " ج.م";
}

function renderChart() {
    const ctx = document.getElementById('adminChart');
    if (!ctx) return;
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
    const canDelete = Boolean(activeUser && (activeUser.role === 'owner' || activeUser.role === 'admin'));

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
        const notesVal = s.notes || s.note || s.remarks || '-';
        const statusReason = s.statusReason || s.statusNote || s.returnReason || s.rejectReason || s.deliveryNote || s.customerFeedback || s.customerOpinion || '';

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
window.openShipmentDetailsModal = async function(waybillId) {
    let shipment = (appData.shipments || []).find(s => (s.waybill === waybillId || s.id == waybillId));
    if (!shipment) {
        try {
            const r = await fetch(`${API_BASE_URL}/shipments?id=${waybillId}`);
            const d = await r.json();
            if (d && (d.waybill || d.id)) shipment = d;
        } catch(e) {}
    }
    if (!shipment) {
        showNotification("عذراً، بيانات الشحنة غير متوفرة", "error");
        return;
    }

    let modalId = 'shipmentDetailsModal';
    let existingModal = document.getElementById(modalId);
    if (existingModal) existingModal.remove();

    let detailedAddr = shipment.address || shipment.detailedAddress || shipment.newDetailedAddress || '-';
    let regionVal = shipment.region || shipment.area || shipment.zone || '-';
    let notesVal = shipment.notes || shipment.note || shipment.remarks || '-';
    let statusReason = shipment.statusReason || shipment.statusNote || shipment.returnReason || shipment.rejectReason || shipment.deliveryNote || shipment.customerFeedback || shipment.customerOpinion || '';
    let curStatus = shipment.status || 'قيد الدفع والتوصيل';
    let isReturned = curStatus.includes('مرتجع') || curStatus.includes('رفض') || curStatus.includes('ملغي');
    let isDelivered = curStatus.includes('تم التسليم');

    // ===== helpers =====
    const fmt = (v) => v ? v : '—';
    const fmtDate = (v) => {
        if (!v) return '—';
        try { return new Date(v).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' }); } catch(e){ return v; }
    };
    const who = (v, fallback) => v || fallback || 'النظام / الإدارة';
    const money = (v) => (Number(v || 0)).toLocaleString('ar-EG') + ' ج.م';

    // ===== المحاولات =====
    // لو عندك history هنطلع المحاولات منه، لو لا هنبنيها من الحقول القديمة
    let history = shipment.history || shipment.logs || shipment.timeline || [];
    let attempts = shipment.attempts || [];
    // بانر المحذوفة
let deletedBanner = '';
if (shipment.isDeleted) {
    deletedBanner = `<div style="background:#ffe4e6;color:#be123c;padding:10px 12px;border-radius:12px;font-weight:bold;margin:10px 0">⛔ شحنة محذوفة - حذفها: ${shipment.deletedBy || ''} - بتاريخ: ${shipment.deletedAt ? new Date(shipment.deletedAt).toLocaleString('ar-EG') : ''} - السبب: ${shipment.deleteReason || ''} <button onclick="restoreShipment('${shipment.waybill || shipment.id}')" style="background:#059669;color:#fff;padding:4px 10px;border-radius:8px;margin-right:8px;border:none;cursor:pointer">استرجاع</button></div>`;
}
if (shipment.isDeleted && !history.some(h => h.action === 'حذف الشحنة')) {
    history.push({ date: shipment.deletedAt, action: 'حذف الشحنة', from: shipment.status, to: 'محذوفة', by: shipment.deletedBy, note: shipment.deleteReason });
}
    if (!attempts.length && history.length) {
        attempts = history.filter(h => (h.type === 'attempt' || (h.status && h.status.includes('محاولة')) || h.action === 'attempt')).map((h,i)=>({
            n: i+1, date: h.date || h.at || h.createdAt, status: h.status || h.to || h.action, note: h.note || h.reason || h.statusNote || ''
        }));
    }
    // fallback: لو مفيش attempts بس فيه محاولة واحدة مسجلة في الحالة
    if (!attempts.length && shipment.attemptCount) {
        attempts = [{ n: 1, date: shipment.lastAttemptAt || shipment.deliveryDate, status: curStatus, note: statusReason }];
    }
    const attemptsCount = attempts.length || shipment.attemptCount || shipment.tries || 0;

    // ===== دورة الشحنة - Timeline =====
    // بنبنيها من الحقول اللي عندك، ولو history موجود بنكمله بيه
    const steps = [
        { label: 'إنشاء الشحنة / إسناد للتطبيق', date: shipment.date || shipment.createdAt || shipment.addedAt, who: who(shipment.addedBy || shipment.creator, 'الإدارة'), done: !!(shipment.date || shipment.createdAt), icon: 'fa-file-circle-plus', desc: 'اتعملت واتسندت للتطبيق' },
        { label: 'اعتماد الشحنة / إسناد للمندوب', date: shipment.approvedAt || shipment.assignedAt || shipment.courierAssignedAt, who: who(shipment.approvedBy || shipment.assignedBy, 'الإدارة'), done: !!(shipment.courier || shipment.approvedAt || shipment.assignedAt), icon: 'fa-user-check', desc: shipment.courier ? `اتسندت للمندوب: ${shipment.courier}` : 'لسه متسندتش لمندوب' },
        { label: 'استلام المندوب للشحنة', date: shipment.courierReceivedAt || shipment.courierPickupAt || shipment.assignedAt, who: shipment.courier || 'بدون مندوب', done: !!(shipment.courierReceivedAt || shipment.courierPickupAt || shipment.courier), icon: 'fa-truck-fast', desc: shipment.courier ? `المندوب ${shipment.courier} استلمها` : 'المندوب لسه مستلمش' },
        { label: `المحاولات (${attemptsCount})`, date: shipment.lastAttemptAt || (attempts.length ? attempts[attempts.length-1].date : null), who: shipment.courier || 'المندوب', done: attemptsCount > 0, icon: 'fa-phone', desc: attemptsCount > 0 ? `اتحاول عليها ${attemptsCount} مرة` : 'مفيش محاولات مسجلة' },
        { label: isReturned ? 'مرتجع / رفض الاستلام' : 'تم التسليم', date: isReturned ? (shipment.returnDate || shipment.returnedAt || shipment.courierReturnedAt) : shipment.deliveryDate, who: shipment.courier || 'المندوب', done: !!(isReturned || isDelivered), icon: isReturned ? 'fa-rotate-left' : 'fa-circle-check', desc: isReturned ? (shipment.returnReason || statusReason || 'مرتجع') : (shipment.deliveryDate ? `اتسلمت - ${shipment.paymentMethod || shipment.payMethod || 'طريقة التحصيل غير مسجلة'}` : 'لسه متسلمتش') },
        { label: 'تسليم المندوب للشركة (المخزن)', date: shipment.courierReturnedAt || shipment.warehouseReceivedAt || shipment.returnToWarehouseAt, who: shipment.courier || 'المندوب', done: !!(shipment.courierReturnedAt || shipment.warehouseReceivedAt || shipment.warehouseApprovedAt), icon: 'fa-warehouse', desc: 'المندوب سلم المرتجع للمخزن' },
        { label: 'اعتماد المرتجع في المخزن', date: shipment.warehouseApprovedAt || shipment.returnApprovedAt, who: who(shipment.warehouseApprovedBy || shipment.returnApprovedBy, ''), done: !!(shipment.warehouseApprovedAt || shipment.returnApprovedAt || shipment.warehouseApproved), icon: 'fa-stamp', desc: shipment.warehouseApproved ? 'تم اعتماد المرتجع' : 'لسه متعتمدش في المخزن' },
        { label: 'تسليم المرتجع للتاجر', date: shipment.merchantHandoverAt || shipment.deliveredToMerchantAt || shipment.returnToMerchantAt, who: who(shipment.merchantHandoverBy || shipment.returnedToMerchantBy, ''), done: !!(shipment.merchantHandoverAt || shipment.deliveredToMerchantAt), icon: 'fa-store', desc: 'اتسلمت للتاجر' },
        { label: 'اعتماد استلام التاجر', date: shipment.merchantReceivedAt || shipment.merchantApprovedAt, who: who(shipment.merchantReceivedBy || shipment.merchantApprovedBy, 'التاجر'), done: !!(shipment.merchantReceivedAt || shipment.merchantApprovedAt || shipment.merchantConfirmed), icon: 'fa-handshake', desc: 'التاجر أكد استلام المرتجع' },
   ...(shipment.isDeleted ? [{label: '⛔ حذف الشحنة', date: shipment.deletedAt, who: shipment.deletedBy || 'الإدارة', done: true, note: shipment.deleteReason || ''}] : []),
    
    ];

    const timelineHTML = steps.map((st, i) => `
        <div class="flex gap-3 relative">
            ${i < steps.length-1 ? `<div class="absolute right-[13px] top-7 bottom-0 w-0.5 ${st.done ? 'bg-emerald-300' : 'bg-slate-200'}"></div>` : ''}
            <div class="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-[11px] z-10 ${st.done ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-400'}">
                <i class="fa-solid ${st.done ? 'fa-check' : st.icon}"></i>
            </div>
            <div class="flex-1 pb-4 ${st.done ? '' : 'opacity-50'}">
                <div class="flex justify-between items-start gap-2">
                    <span class="font-bold text-slate-800">${st.label}</span>
                    <span class="text-[10px] text-slate-400 whitespace-nowrap">${st.date ? fmtDate(st.date) : 'لم يحدث بعد'}</span>
                </div>
                <div class="text-slate-500 mt-0.5">${st.desc} • <b class="text-slate-700">${st.who}</b></div>
            </div>
        </div>
    `).join('');

    const attemptsHTML = attempts.length ? attempts.map(a => `
        <div class="flex justify-between items-center bg-white border rounded-xl px-3 py-2">
            <span class="font-bold">محاولة ${a.n}</span>
            <span class="text-slate-500">${fmtDate(a.date)}</span>
            <span class="font-bold text-amber-700">${a.status || '-'}</span>
            <span class="text-slate-600 flex-1 text-right mr-2">${a.note || ''}</span>
        </div>
    `).join('') : `<div class="text-center text-slate-400 py-2">لا توجد محاولات مسجلة - هيتحسب من أول تغيير حالة بعد كده</div>`;

    // ===== الفلوس والخصم =====
    const payMethod = shipment.paymentMethod || shipment.payMethod || shipment.collectionMethod || (isDelivered ? 'غير مسجل' : '-');
    const hasDeduction = Number(shipment.deduction || shipment.discount || shipment.penalty || 0) > 0;
    const deductionAmt = Number(shipment.deduction || shipment.discount || shipment.penalty || 0);
    const deductionReason = shipment.deductionReason || shipment.deductionNote || '';

    const modalHTML = `
        <div id="${modalId}" class="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div class="bg-white rounded-3xl shadow-2xl max-w-2xl w-full p-6 space-y-4 border max-h-[90vh] overflow-y-auto text-xs">
${deletedBanner}
                
                <div class="flex justify-between items-center border-b pb-3">
                    <div class="font-bold text-slate-800 text-sm flex items-center gap-2">
                        <i class="fa-solid fa-file-invoice text-safira-600"></i> تفاصيل الشحنة رقم: <span class="text-safira-600">${shipment.waybill || shipment.code || shipment.id || '-'}</span>
                        <span class="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full text-[10px]">${attemptsCount ? `عدد المحاولات: ${attemptsCount}` : 'بدون محاولات'}</span>
                    </div>
                    <button onclick="document.getElementById('${modalId}').remove()" class="text-slate-400 hover:text-slate-600 text-lg"><i class="fa-solid fa-xmark"></i></button>
                </div>

                <div class="grid grid-cols-2 gap-3">
                    <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">اسم العميل</span><span class="font-bold text-slate-800 text-sm">${shipment.customer || shipment.clientName || 'غير محدد'}</span></div>
                    <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">رقم الهاتف</span><span class="font-bold text-slate-800 text-sm" dir="ltr">${shipment.phone || shipment.clientPhone || 'غير محدد'}</span></div>
                    <div class="bg-slate-50 p-3 rounded-xl border col-span-2"><span class="text-slate-400 block mb-1">المحافظة / المنطقة</span><span class="font-bold text-slate-800">${shipment.city || '-'} - ${regionVal}</span><span class="text-slate-400 block mt-1">العنوان التفصيلي</span><span class="font-bold text-slate-800">${detailedAddr}</span></div>
                </div>

                <div class="grid grid-cols-2 gap-3">
                    <div class="bg-amber-50 p-3 rounded-xl border border-amber-200"><span class="text-amber-700 block mb-1">التاجر / المتجر</span><span class="font-bold text-slate-800">${shipment.customMerchant || shipment.merchant || 'غير محدد'}</span></div>
                    <div class="bg-blue-50 p-3 rounded-xl border border-blue-200"><span class="text-blue-700 block mb-1">تمت الإضافة بواسطة</span><span class="font-bold text-slate-800">${shipment.addedBy || shipment.creator || 'النظام / الإدارة'}</span></div>
                </div>

                <div class="bg-amber-50 p-3 rounded-xl border border-amber-200"><span class="text-amber-700 block mb-1 font-bold">📝 ملاحظات الشحنة</span><span class="font-bold text-slate-800">${notesVal}</span></div>

                <div class="grid grid-cols-3 gap-3">
                    <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">حالة الشحنة</span><span class="font-bold text-safira-600">${curStatus}</span></div>
                    <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">تاريخ ووقت الإضافة</span><span class="font-bold text-slate-800">${shipment.date || shipment.createdAt || 'وقت سابق'}</span></div>
                    <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">تاريخ التسليم والمندوب</span><span class="font-bold text-slate-800">${shipment.deliveryDate || 'لم تسلم بعد'} (${shipment.courier || 'بدون مندوب'})</span></div>
                </div>

                <div class="bg-slate-50 p-3 rounded-xl border"><span class="text-slate-400 block mb-1">${isReturned ? '❌ سبب المرتجع / الرفض' : isDelivered ? '⭐ رأي العميل' : '💬 ملاحظة الحالة'}</span><span class="font-bold ${isReturned ? 'text-rose-600' : isDelivered ? 'text-emerald-700' : 'text-slate-800'}">${statusReason || '- لا يوجد سبب مسجل -'}</span></div>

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
                        <textarea id="statusReasonInput-${modalId}" rows="2" placeholder="${isDelivered ? 'مثال: عجبه المنتج، عايز يطلب تاني...' : isReturned ? 'مثال: العميل مش بيرد، العنوان غلط، رفض يدفع...' : 'اكتب سبب تغيير الحالة...'}" class="w-full bg-white border border-slate-300 rounded-xl p-2.5 font-bold text-slate-800">${statusReason}</textarea>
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
                    <button onclick="saveShipmentStatusWithReason('${shipment.id || shipment._id}', '${modalId}')" class="w-full bg-safira-600 hover:bg-safira-700 text-white font-bold py-2.5 rounded-xl transition">حفظ الحالة + السبب</button>
                    <div class="text-[10px] text-slate-400 text-center">حفظ الحالة هيسجل تلقائي في دورة الشحنة: التاريخ + مين + من ايه لـ ايه</div>
                </div>

                <!-- ===== الأسعار + التحصيل + الخصم ===== -->
                <div class="bg-emerald-50 p-3.5 rounded-2xl border border-emerald-200 grid grid-cols-3 gap-3 text-center">
                    <div><span class="text-slate-500 block text-[10px]">مبلغ الشحنة المطلوبة</span><span class="font-bold text-emerald-700 text-sm">${shipment.amount || shipment.cod || shipment.total || 0} ج.م</span><span class="block text-[10px] text-slate-500 mt-1">طريقة التحصيل: <b class="text-slate-800">${payMethod}</b></span></div>
                    <div><span class="text-slate-500 block text-[10px]">شحن التاجر</span><span class="font-bold text-blue-700 text-sm">${shipment.ship || shipment.mShip || shipment.shippingFee || 0} ج.م</span><span class="block text-[10px] mt-1 ${hasDeduction ? 'text-rose-600 font-bold' : 'text-slate-400'}">${hasDeduction ? `اتخصم: ${money(deductionAmt)}` : 'مفيش خصم'}</span></div>
                    <div><span class="text-slate-500 block text-[10px]">صافي مستحق التاجر</span><span class="font-bold text-slate-800 text-sm">${(Number(shipment.amount || shipment.cod || shipment.total || 0) - Number(shipment.ship || shipment.mShip || 0) - deductionAmt)} ج.م</span><span class="block text-[10px] text-slate-500 mt-1">${deductionReason ? `سبب الخصم: ${deductionReason}` : ''}</span></div>
                </div>

                <div class="flex justify-end pt-2"><button onclick="document.getElementById('${modalId}').remove()" class="bg-slate-800 text-white px-4 py-2 rounded-xl text-xs font-bold">إغلاق</button></div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
};

// يغير لابل خانة السبب حسب الحالة المختارة
window.updateStatusReasonLabel = function(modalId) {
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

// حفظ الحالة + السبب
window.saveShipmentStatusWithReason = async function(shipmentId, modalId) {
    const sel = document.getElementById('statusSelect-' + modalId);
    const reasonInput = document.getElementById('statusReasonInput-' + modalId);
    if (!sel) return;
    const newStatus = sel.value;
    const reason = reasonInput ? reasonInput.value.trim() : '';
    if ((newStatus === 'مرتجع' || newStatus === 'رفض الاستلام' || newStatus === 'ملغي') && !reason) {
        showNotification('لازم تكتب سبب المرتجع / الرفض', 'error');
        return;
    }
    const s = (appData.shipments || []).find(x => (x.id == shipmentId || x._id == shipmentId));
    if (!s) return;
    s.status = newStatus;
    s.statusReason = reason;
    s.statusNote = reason;
    if (newStatus === 'مرتجع' || newStatus === 'رفض الاستلام') s.returnReason = reason;
    if (newStatus === 'تم التسليم') { s.customerFeedback = reason; s.customerOpinion = reason; s.deliveryNote = reason; s.deliveryDate = new Date().toLocaleString('ar-EG'); }
    // حفظ سحابي لو موجود
    try {
        if (typeof API_BASE_URL !== 'undefined') {
            await fetch(`${API_BASE_URL}/shipments/${s._id || s.id}`, { method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(s) });
        }
    } catch(e) {}
    try { localStorage.setItem('safira_app_data', JSON.stringify(appData)); } catch(e) {}
    document.getElementById(modalId).remove();
    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
    if (typeof renderLogisticDistributionTable === 'function') renderLogisticDistributionTable();
    showNotification('تم تحديث الحالة + السبب بنجاح', 'success');
};



function genericTableFilter(searchInputId, dateFromId, dateToId, data, fields, renderCallback) {
  const query = (document.getElementById(searchInputId)?.value || '').toLowerCase().trim();
  const dateFrom = document.getElementById(dateFromId)?.value || '';
  const dateTo = document.getElementById(dateToId)?.value || '';

  const filtered = (data || []).filter(item => {
    // البحث - بيحول اي قيمة لنص الاول عشان لو merchant object ميضربش
    let matchQuery = true;
    if (query) {
      matchQuery = fields.some(field => {
        let val = getNestedValue(item, field);
        if (val === null || val === undefined) return false;
        if (typeof val === 'object') val = val.name || val.username || JSON.stringify(val);
        return String(val).toLowerCase().includes(query);
      });
    }

    // التاريخ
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
                const val = getNestedFieldValue(item, field);
                return String(val).toLowerCase().includes(query);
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

function filterByGovernorate(gov) {
    if (typeof selectedGovernorateFilter !== 'undefined') {
        selectedGovernorateFilter = gov || null;
    } else {
        window.selectedGovernorateFilter = gov || null;
    }

    if (typeof renderShipmentsTable === 'function') {
        renderShipmentsTable();
    }
}

function resetGovernorateFilter() {
    filterByGovernorate(null);
}

window.getNestedFieldValue = getNestedFieldValue;
window.attachAuditMetadata = attachAuditMetadata;
window.appendShipmentLifecycleEvent = appendShipmentLifecycleEvent;
window.filterShipmentsTable = filterShipmentsTable;
window.resetShipmentFilters = resetShipmentFilters;
window.filterByGovernorate = filterByGovernorate;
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

  appendShipmentLifecycleEvent(shipment, 'return_assigned_to_warehouse', receiverName);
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

  appendShipmentLifecycleEvent(shipment, 'warehouse_return_approved', actor);
}

// 3) تسليم المرتجع للتاجر (مع الإبقاء على علامات المرتجع والاعتماد)
function markReturnAssignedToMerchant(shipment, merchantName = '', handedBy = '') {
  if (!shipment) return;
  const actor = handedBy || (typeof getCurrentUserName === 'function' ? getCurrentUserName() : 'admin');
  shipment.assignedToMerchant = true;
  shipment.assignedToMerchantAt = new Date().toISOString();
  shipment.assignedToMerchantBy = actor;
  if (merchantName) shipment.merchant = shipment.merchant || merchantName;

  appendShipmentLifecycleEvent(shipment, 'return_assigned_to_merchant', actor, {
    merchant: shipment.merchant || merchantName || ''
  });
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

window.deleteRateByIndex = async function(index) {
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

window.deleteCourierRateByIndex = async function(index) {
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

        const cNorm = normalizeArabicLocationText(city);
        const rNorm = normalizeArabicLocationText(region);

        const isGeneralRegion = (rr) => {
            const n = normalizeArabicLocationText(rr);
            return !n || n.includes('عام') || n.includes('كل') || n === 'عام للمحافظة';
        };

        const matchRate = (list, defaultVal) => {
            if (!Array.isArray(list) || !list.length) return defaultVal;

            // 1. مطابقة تامة للمحافظة والمنطقة
            let exact = list.find(item => {
                const itemCity = normalizeArabicLocationText(item.city || item.governorate || '');
                const itemRegion = normalizeArabicLocationText(item.region || item.area || '');
                return cNorm && rNorm && itemCity === cNorm && itemRegion === rNorm;
            });

            // 2. مطابقة المنطقة داخل نص المنطقة أو العنوان الممرر
            if (!exact && cNorm && rNorm) {
                exact = list.find(item => {
                    const itemCity = normalizeArabicLocationText(item.city || item.governorate || '');
                    const itemRegion = normalizeArabicLocationText(item.region || item.area || '');
                    return itemCity === cNorm && itemRegion && (rNorm.includes(itemRegion) || itemRegion.includes(rNorm));
                });
            }

            // 3. سعر عام للمحافظة
            if (!exact && cNorm) {
                exact = list.find(item => {
                    const itemCity = normalizeArabicLocationText(item.city || item.governorate || '');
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

window.loadRatesSmartly = loadRatesSmartly;
window.getRatesForLocation = getRatesForLocation;
window.deleteRateByIndex = deleteRateByIndex;
window.deleteCourierRateByIndex = deleteCourierRateByIndex;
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
        (event && event.target && event.target.closest('button, input[type="submit"]')) ||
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
async function deleteMerchantRate(index) {
    if (!confirm("هل أنت متأكد من حذف هذا السعر من السحابة؟")) return;
    try {
        const getRes = await fetch('/api/rates');
        const cloudData = getRes.ok ? await getRes.json() : { rates: [], courierRates: [] };
        
        if (cloudData.rates) {
            cloudData.rates.splice(index, 1);
            await fetch('/api/rates', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rates: cloudData.rates, courierRates: cloudData.courierRates || [] })
            });
            await loadRatesSmartly();
        }
    } catch(e) { console.error("خطأ في الحذف السحابي:", e); }
}
window.deleteMerchantRate = deleteMerchantRate;

async function deleteCourierRate(index) {
    if (!confirm("هل أنت متأكد من حذف هذه العمولة من السحابة؟")) return;
    try {
        const getRes = await fetch('/api/rates');
        const cloudData = getRes.ok ? await getRes.json() : { rates: [], courierRates: [] };
        
        if (cloudData.courierRates) {
            cloudData.courierRates.splice(index, 1);
            await fetch('/api/rates', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rates: cloudData.rates || [], courierRates: cloudData.courierRates })
            });
            await loadRatesSmartly();
        }
    } catch(e) { console.error("خطأ في الحذف السحابي:", e); }
}
window.deleteCourierRate = deleteCourierRate;

// ==========================================
// 8. التشغيل الفوري وربط زر "تحديث سحابي" وتجاوز التوقيت
// ==========================================

// دالة موحدة لتحديث الجداول وربط الزر
async function initAndBindRatesSync() {
    // 1. جلب البيانات فوراً بغض النظر عن حالة تحميل الصفحة
    await loadRatesSmartly();

    // 2. البحث عن زر "تحديث سحابي" وربطه ليجلب الأسعار مع كل ضغطة
    const buttons = document.querySelectorAll('button');
    buttons.forEach(btn => {
        if (btn.innerText && btn.innerText.includes('تحديث سحابي') && !btn.dataset.ratesBound) {
            btn.dataset.ratesBound = 'true'; // لمنع تكرار الربط
            btn.addEventListener('click', async () => {
                await loadRatesSmartly();
            });
        }
    });
}

// التشغيل الفوري سواء اكتمل تحميل الـ DOM أم لا
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAndBindRatesSync);
} else {
    initAndBindRatesSync();
}

// تأكيد إضافي بعد ثانيتين لضمان عدم مسح الجدول من دوال تهيئة لوحة التحكم (initDashboard)
setTimeout(loadRatesSmartly, 2000);



// ==========================================
// نظام مرتجعات التاجر والخصم التلقائي (Return Logs & Wallet Deduction)
// ==========================================

let activeReturnMerchant = null;
let selectedReturnShipmentIds = new Set();

// فتح كارت مرتجعات التاجر المجمع في المخزن
function openMerchantReturnsHubCard(merchantName) {
    activeReturnMerchant = merchantName;
    selectedReturnShipmentIds.clear();

    // جلب الشحنات المرتجعة التي وصلت المخزن ولم تُسْلَم للتاجر بعد
    const merchantReturns = (appData.shipments || []).filter(s => 
        (s.merchant === merchantName || s.customMerchant === merchantName) && 
        (s.status === 'مرتجع' || s.status === 'رفض الاستلام' || s.status === 'ملغي') && 
        s.warehouseApproved && 
        !s.assignedToMerchant
    );

    let modalId = 'merchantReturnsHubModal';
    let existingModal = document.getElementById(modalId);
    if (existingModal) existingModal.remove();

    const modalHTML = `
        <div id="${modalId}" class="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div class="bg-white rounded-3xl shadow-2xl max-w-4xl w-full p-6 space-y-4 border max-h-[90vh] overflow-y-auto text-xs">
                
                <div class="flex justify-between items-center border-b pb-3">
                    <div class="font-bold text-slate-800 text-sm flex items-center gap-2">
                        <i class="fa-solid fa-boxes-packing text-rose-600"></i> كارت مرتجعات التاجر: <span class="text-safira-600">${merchantName}</span>
                    </div>
                    <button onclick="document.getElementById('${modalId}').remove()" class="text-slate-400 hover:text-slate-600 text-lg">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>

                <div class="bg-slate-50 p-3 rounded-xl border flex justify-between items-center">
                    <div>
                        <span class="text-slate-500 block">إجمالي المرتجعات بالمخزن للتاجر</span>
                        <span class="font-bold text-slate-800 text-sm">${merchantReturns.length} شحنة</span>
                    </div>
                    <div class="space-x-2 space-x-reverse">
                        <button onclick="toggleAllReturnCheckboxes(true)" class="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-1.5 rounded-xl font-bold">تحديد الكل</button>
                        <button onclick="toggleAllReturnCheckboxes(false)" class="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 py-1.5 rounded-xl font-bold">إلغاء التحديد</button>
                    </div>
                </div>

                <!-- جدول الشحنات المراد تسليمها للتاجر -->
                <div class="border rounded-2xl overflow-hidden">
                    <table class="w-full text-right">
                        <thead class="bg-slate-100 text-slate-600">
                            <tr>
                                <th class="p-2.5 text-center">اختيار</th>
                                <th class="p-2.5">رقم البوليصة</th>
                                <th class="p-2.5">العميل والمنطقة</th>
                                <th class="p-2.5">سبب المرتجع</th>
                                <th class="p-2.5">مبلغ الـ COD</th>
                                <th class="p-2.5">مصاريف الشحن</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y" id="merchantReturnsTableBody">
                            ${merchantReturns.length ? merchantReturns.map(s => `
                                <tr class="hover:bg-slate-50">
                                    <td class="p-2.5 text-center">
                                        <input type="checkbox" value="${s.id || s._id || s.waybill}" onchange="handleReturnCheckboxChange(this, '${s.id || s._id || s.waybill}')" class="w-4 h-4 accent-safira-600 cursor-pointer">
                                    </td>
                                    <td class="p-2.5 font-bold">${s.waybill || s.id || '-'}</td>
                                    <td class="p-2.5">${s.customer || s.recipientName || '-'} (${s.city || '-'})</td>
                                    <td class="p-2.5 text-rose-600 font-bold">${s.statusReason || s.status || 'مرتجع'}</td>
                                    <td class="p-2.5 font-bold">${s.amount || s.cod || 0} ج.م</td>
                                    <td class="p-2.5 font-bold text-blue-600">${s.mShip || s.shippingFee || 50} ج.م</td>
                                </tr>
                            `).join('') : `<tr><td colspan="6" class="text-center py-6 text-slate-400">لا توجد مرتجعات جاهزة في المخزن لهذا التاجر</td></tr>`}
                        </tbody>
                    </table>
                </div>

                <!-- شريط الملخص المالي والخصم التلقائي -->
                <div class="bg-rose-50/60 p-4 rounded-2xl border border-rose-200 flex flex-col md:flex-row justify-between items-center gap-4">
                    <div id="returnFinancialSummary" class="text-xs text-rose-900 font-bold">
                        لم يتم تحديد أي شحنات بعد.
                    </div>
                    <button onclick="processMerchantReturnsHandover()" class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-5 py-2.5 rounded-xl transition shadow-md flex items-center gap-2">
                        <i class="fa-solid fa-wallet"></i> تسليم للتاجر وخصم COD + شحن تلقائياً
                    </button>
                </div>

                <!-- سجل عمليات التسليم السابقة (returnLogs) -->
                <div class="space-y-2 pt-2 border-t">
                    <h4 class="font-bold text-slate-700 text-xs">سجل عمليات تسليم المرتجعات السابقة (returnLogs):</h4>
                    <div class="bg-slate-50 p-3 rounded-xl border text-[11px] text-slate-600 max-h-32 overflow-y-auto space-y-1">
                        ${renderReturnLogsList(merchantName)}
                    </div>
                </div>

            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
}


// منع إعادة تحميل الصفحة وتوجيه نماذج الخزينة والإيرادات والمصروفات إلى /api/finance
document.addEventListener("submit", async function (e) {
    const form = e.target;
    if (!form || !(form instanceof HTMLFormElement)) return;

    const formId = (form.id || '').toLowerCase();
    const formAction = (form.action || '').toLowerCase();

    const isTreasuryForm =
        formId.includes('revenue') ||
        formId.includes('expense') ||
        formId.includes('treasury') ||
        formAction.includes('revenue') ||
        formAction.includes('expense') ||
        form.closest('#treasury') ||
        form.closest('.treasury-section');

    if (!isTreasuryForm) return;

    e.preventDefault();

    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    const isExpense = formId.includes('expense') || formAction.includes('expense') || data.type === 'expenses';
    const financeType = isExpense ? 'expenses' : 'revenues';

    const payload = {
        ...data,
        type: financeType,
        createdAt: data.createdAt || new Date().toISOString()
    };

    const rawBase = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
        ? API_BASE_URL
        : 'https://safira-logistic.vercel.app/api';
    const apiBase = rawBase.replace(/\/+$/, '');

    try {
        const response = await fetch(`${apiBase}/finance`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            form.reset();

            // إغلاق المودال إن وُجد (سواء بكلاس .modal أو حاوية fixed inset-0)
            const modal = form.closest('.modal') || form.closest('[id*="Modal"]') || document.querySelector('.modal:not(.hidden)');
            if (modal) {
                if (modal.classList.contains('modal')) {
                    modal.classList.add('hidden');
                } else {
                    modal.remove();
                }
            }

            // إعادة تحميل البيانات سحابياً إذا وُجدت دالة الجلب، وإلا تحديث الصفحة
            if (typeof loadFinanceData === 'function') {
                await loadFinanceData();
            } else {
                location.reload();
            }
        } else {
            const errText = await response.text().catch(() => '');
            console.error('Finance POST failed:', response.status, errText);
            alert('فشل حفظ البيانات في السحابة');
        }
    } catch (error) {
        console.error("Treasury form submit error:", error);
        alert('تعذر الاتصال بالخادم، تحقق من الشبكة أو إعدادات CORS');
    }
});


// ==========================================
// استيراد الإكسيل بقراءة دقيقة للمنطقة والأسعار
// ==========================================
function handleExcelUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const worksheet = workbook.Sheets[workbook.SheetNames[0]];
            const jsonData = XLSX.utils.sheet_to_json(worksheet);

            if (!jsonData || jsonData.length === 0) {
                showNotification("ملف الإكسيل فارغ", "error");
                return;
            }

            const importedShipments = [];

            for (const row of jsonData) {
                let merchantVal = '';
                let nameVal = '';
                let phoneVal = '';
                let cityVal = '';
                let regionVal = '';
                let addressVal = '';
                let costVal = 0;
                let statusVal = 'جديدة';
                let dateVal = new Date().toISOString().split('T')[0];

                // فحص كل عمود في الإكسيل بمرونة تامة
                for (const rawKey of Object.keys(row)) {
                    const key = rawKey.trim().toLowerCase();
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
                        costVal = parseFloat(val) || 0;
                    } else if (key.includes('حالة')) {
                        statusVal = strVal;
                    } else if (key.includes('تاريخ')) {
                        dateVal = strVal;
                    }
                }

                const resolvedMerchant = merchantVal || (currentUser ? currentUser.name : 'تاجر عام');
                const resolvedRegion = regionVal || 'عام للمحافظة';

                // سحب السعر والعمولة أوتوماتيك بناءً على المحافظة والمنطقة معاً
                const computedRates = (typeof getRatesForLocation === 'function')
                    ? getRatesForLocation(cityVal, resolvedRegion)
                    : { merchantPrice: 100, courierPrice: 35 };

                const mShipVal = Number(computedRates.merchantPrice) || 100;
                const courierFeeVal = Number(computedRates.courierPrice) || 35;

                // حساب المبلغ النهائي بناءً على نوع التاجر (exclusive يضيف سعر الشحن، inclusive يبقي المبلغ كما هو)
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
                    cShip: courierFeeVal,
                    status: statusVal,
                    date: dateVal
                };

                if (!appData.shipments) appData.shipments = [];
                appData.shipments.unshift(newShipment);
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
                    await saveData(appData);
                }
                if (typeof renderShipmentsTable === 'function') {
                    await renderShipmentsTable();
                }

                showNotification(`تم استيراد ${importedShipments.length} شحنة بنجاح وربط الأسعار والمناديب 🚀`, "success");
                event.target.value = '';
            } catch (err) {
                console.error("Save Data Error:", err);
                showNotification("حدث خطأ أثناء حفظ البيانات", "error");
            }

        } catch (err) {
            console.error("Excel Parse Error:", err);
            showNotification("حدث خطأ أثناء قراءة ملف الإكسيل", "error");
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
    if (!appData.shipments || appData.shipments.length === 0) {
        showNotification("لا توجد شحنات في السيستم لتصديرها", "error");
        return;
    }

    const exportData = appData.shipments.map(s => {
        const computed = (typeof getRatesForLocation === 'function')
            ? getRatesForLocation(s.city, s.region || s.address)
            : { merchantPrice: 100 };
        const mShip = s.mShip ?? computed.merchantPrice;
        const amount = s.amount ?? s.cost ?? 0;

        return {
            'رقم الشحنة': s.id || s.code,
            'التاجر': s.merchant,
            'اسم العميل': s.recipientName || s.customer,
            'رقم الهاتف': s.phone,
            'المحافظة': s.city,
            'المنطقة': s.region || '',
            'العنوان التفصيلي': s.address,
            'المبلغ': amount,
            'سعر الشحن': mShip,
            'الحالة': s.status,
            'التاريخ': s.date
        };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "الشحنات");
    XLSX.writeFile(workbook, "Safira_Shipments.xlsx");

    showNotification("تم تصدير وتحميل ملف الشحنات بنجاح 📊", "success");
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

  // 1. التوزيع = بس الشحنات اللي لسه متوزعتش، مش المرتجع ولا الملغي ولا اللي مع المندوب
  const activeShipments = (appData.shipments || []).filter(s => {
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

  let totalAmt = activeShipments.reduce((sum, s) => sum + (parseFloat(s.amount || s.cod || s.cost || s.total) || 0), 0);
  const c2 = document.getElementById('statTotalCount');
  const a2 = document.getElementById('statTotalAmount');
  if (c2) c2.innerText = activeShipments.length;
  if (a2) a2.innerText = totalAmt.toLocaleString() + ' ج.م';
    
  const courierSelect = document.getElementById('bulkCourierSelect');
  if (courierSelect && appData.couriers) {
    courierSelect.innerHTML = `<option value="">اختر المندوب للتحويل الجماعي...</option>` + 
      appData.couriers.map(c => `<option value="${c.name}">${c.name} (${c.phone || ''})</option>`).join('');
  }

  tableBody.innerHTML = activeShipments.map(s => {
    const sid = s.id || s._id || s.waybill;
    const waybill = s.waybill || s.code || s.id || s._id || '-';
    const addedTime = s.addedAt ? new Date(s.addedAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' }) : (s.date || 'اليوم');
    const addedByWho = s.addedBy || 'التاجر / الإدارة';
    const detailedAddr = s.address || s.detailedAddress || s.newDetailedAddress || '-';
    const notesVal = s.notes || s.note || s.remarks || '-';
    // شحن التاجر: جرب كل الاسماء المحتملة عشان ميطلعش فاضي
    const mShipVal = s.mShip ?? s.shippingFee ?? s.shippingCost ?? s.merchantShipping ?? s.shipCost ?? 50;
    const amountVal = s.amount || s.cod || s.cost || s.total || 0;
    return `
      <tr class="border-b border-slate-100 hover:bg-slate-50 transition text-xs">
        <td class="p-3 text-center"><input type="checkbox" class="shipment-row-checkbox" value="${sid}" onclick="updateSelectionStats()"></td>
        <td class="p-3 font-mono font-bold text-slate-800">
          ${waybill}
          <br><span class="text-[10px] text-slate-400">إضافة: ${addedTime}</span>
          <br><span class="text-[10px] text-indigo-600 font-semibold">بواسطة: ${addedByWho}</span>
        </td>
        <td class="p-3 font-bold text-slate-700">${s.merchant || s.store || '-'}</td>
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
            ${(appData.couriers || []).map(c => `<option value="${c.name}">${c.name}</option>`).join('')}
          </select>
        </td>
        <td class="p-3 text-center">
          <button onclick="transferSingleShipment('${sid}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg font-bold text-[11px] transition">
            إسناد
          </button>
        </td>
      </tr>
    `;
  }).join('');

  updateSelectionStats();
}
window.renderLogisticDistributionTable = renderLogisticDistributionTable;

window.toggleSelectAllShipments = function(masterCheckbox) {
    const checkboxes = document.querySelectorAll('#logisticDistributionTableBody input[type="checkbox"]');
    checkboxes.forEach(cb => {
        if (cb.offsetParent !== null) {
            cb.checked = masterCheckbox.checked;
        }
    });
    
    // استدعاء دالة تحديث الإحصائيات فوراً لتحديث العدادات والمبلغ
    if (typeof updateSelectionStats === 'function') {
        updateSelectionStats();
    }
};
window.toggleSelectAllShipments = toggleSelectAllShipments;

// تحديث مؤشرات الشحنات المحددة (العدد والمبلغ) //
function updateSelectionStats() {
    const checkboxes = document.querySelectorAll('#logisticDistributionTableBody input[type="checkbox"]:checked');
    let selectedCount = checkboxes.length;
    let selectedAmount = 0;

    checkboxes.forEach(cb => {
        const sId = cb.value;
        const shipment = (appData.shipments || []).find(s => (s.id == sId || s._id == sId || s.waybill == sId));
        if (shipment) {
            selectedAmount += parseFloat(shipment.amount || shipment.cost || 0);
        }
    });

    const statCountEl = document.getElementById('statSelectedCount');
    const statAmountEl = document.getElementById('statSelectedAmount');

    if (statCountEl) statCountEl.innerText = selectedCount;
    if (statAmountEl) statAmountEl.innerText = selectedAmount.toLocaleString() + ' ج.م';
}
window.updateSelectionStats = updateSelectionStats;

async function transferSingleShipment(shipmentId) {
    const select = document.getElementById(`courier-assign-${shipmentId}`) || document.querySelector(`select[data-shipment-id="${shipmentId}"]`);
    const courierName = select ? select.value : '';
    if (!courierName) {
        showNotification("يرجى اختيار المندوب أولاً", "error");
        return;
    }

    const cleanId = String(shipmentId || '').trim();
    let shipment = (appData.shipments || []).find(s =>
        String(s.id).trim() === cleanId ||
        String(s._id).trim() === cleanId ||
        String(s.waybill).trim() === cleanId
    );
    if (!shipment) return;

    const oldStatus = shipment.status;
    const oldCourier = shipment.courierAssigned;

    shipment.courierAssigned = courierName;
    shipment.courier = courierName;
    shipment.deliveryAgent = courierName;
    shipment.status = 'مع المندوب';

    if (typeof renderLogisticDistributionTable === 'function') renderLogisticDistributionTable();
    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();

    // ده هو الحفظ السحابي الحقيقي - بيحفظ appData كله في main_sync عن طريق saveData الجديدة
    await saveData(appData);

    // تحديث زيادة لجدول shipments لوحده، بالاسم الصح اللي السيرفر مستنيه orderId
    try {
        const apiBase = window.API_URL || 'https://safira-logistic.vercel.app/api';
        await fetch(`${apiBase}/shipments-status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                orderId: shipment.waybill || shipment.id || shipment._id,
                status: 'مع المندوب',
                location: courierName
            })
        });
    } catch (e) { console.log('status sync skip', e); }

    showNotification(`تم إسناد الشحنة إلى المندوب ${courierName} بنجاح`, "success");
}
window.transferSingleShipment = transferSingleShipment;


async function assignSingleCourier(shipmentId) {
    const selectElement = document.getElementById(`courier-assign-${shipmentId}`) || document.querySelector(`select[data-shipment-id="${shipmentId}"]`);
    const courierName = selectElement ? selectElement.value : '';

    if (!courierName) {
        showNotification("يرجى اختيار المندوب أولاً", "error");
        return;
    }

    const apiBase = window.API_URL || 'https://safira-logistic.vercel.app/api';
    const cleanId = String(shipmentId || '').trim();

    // 1. تحديث الحالة محلياً في الذاكرة وتصفية الجدول فوراً
    let shipment = (appData.shipments || []).find(s => 
        String(s.id || '').trim() === cleanId || 
        String(s._id || '').trim() === cleanId || 
        String(s.waybill || '').trim() === cleanId
    );

    if (shipment) {
        shipment.courierAssigned = courierName;
        shipment.courier = courierName;
        shipment.deliveryAgent = courierName;
        shipment.status = 'مع المندوب';
    }

    // إزالة الشحنة من مصفوفة المخزن المعروضة
    appData.shipments = (appData.shipments || []).filter(s => {
        const sId = String(s.id || s._id || s.waybill || '').trim();
        return sId !== cleanId;
    });

    // إعادة رسم الجداول فوراً
    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();
    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();

    showNotification(`تم إسناد الشحنة إلى المندوب ${courierName} بنجاح 🚀`, "success");

    // 2. إرسال التحديث للسيرفر سحابياً بمسارين لضمان الاستجابة
    try {
        await fetch(`${apiBase}/shipments`, {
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

        // مسار بديل للتوافق مع status endpoint
        await fetch(`${apiBase}/shipments-status`, {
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
        showNotification("يرجى اختيار المندوب للتحويل الجماعي", "error");
        return;
    }

    const checkboxes = document.querySelectorAll('#logisticDistributionTableBody input[type="checkbox"]:checked');
    if (checkboxes.length === 0) {
        showNotification("يرجى تحديد شحنة واحدة على الأقل للتحويل", "error");
        return;
    }

    let count = 0;
    const apiBase = window.API_URL || 'https://safira-logistic.vercel.app/api';
    const token = localStorage.getItem('token') || localStorage.getItem('authToken') || '';

    for (let cb of checkboxes) {
        const sId = cb.value;
        let shipment = (appData.shipments || []).find(s => 
            String(s.id).trim() === String(sId).trim() || 
            String(s._id).trim() === String(sId).trim() || 
            String(s.waybill).trim() === String(sId).trim()
        );
        
        if (shipment) {
            shipment.courierAssigned = courierName;
            shipment.courier = courierName;
            shipment.deliveryAgent = courierName;
            shipment.status = 'مع المندوب';
            shipment.lastModifiedBy = (currentUser && currentUser.name) ? currentUser.name : 'مسؤول النظام';
            shipment.lastModifiedAt = new Date().toISOString();

            // إضافة الشحنة للقائمة السوداء والكاش المحلي
            const currentId = String(shipment.id || shipment._id || shipment.waybill || sId).trim();
            if (currentId) {
                if (!window.transferredShipmentsCache) window.transferredShipmentsCache = [];
                if (!window.transferredShipmentsCache.includes(currentId)) {
                    window.transferredShipmentsCache.push(currentId);
                    localStorage.setItem('safira_transferred_cache', JSON.stringify(window.transferredShipmentsCache));
                }
            }

            count++;

            try {
                await fetch(`${apiBase}/shipments`, {
                    method: 'PUT',
                    headers: { 
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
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

    // تصفية وإزالة الشحنات المحولة من المصفوفة المحلية فوراً لتختفي من الجدول تماماً
    const transferredIds = Array.from(checkboxes).map(cb => String(cb.value).trim());
    if (appData && appData.shipments) {
        appData.shipments = appData.shipments.filter(s => {
            const sId = String(s.id || s._id || s.waybill || '').trim();
            return !transferredIds.includes(sId);
        });
    }

    // حفظ محلي وتحديث واجهة المخزن لتختفي الشحنات فوراً
    if (typeof saveData === 'function') {
        saveData(appData);
    } else {
        localStorage.setItem('safira_app_data', JSON.stringify(appData));
    }

    showNotification(`تم إسناد وتحويل ${count} شحنة إلى المندوب ${courierName} بنجاح 🚀`, "success");

    if (typeof refreshDistributionAndWarehouseUI === 'function') {
        refreshDistributionAndWarehouseUI();
    }
}
window.bulkTransferToCourier = bulkTransferToCourier;


// تعريف دالة تنظيف البيانات لمنع بقاء الشحنات المحولة في جدول المخزن
function sanitizeShipmentsData() {
    if (!appData || !appData.shipments) return;
    
    appData.shipments = appData.shipments.map(s => {
        const status = (s.status || '').trim();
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
        showNotification("يرجى تحديد شحنات لتصديرها", "error");
        return;
    }

    let selectedShipments = [];
    checkboxes.forEach(cb => {
        const sId = cb.value;
        const shipment = (appData.shipments || []).find(s => (s.id === sId || s._id === sId));
        if (shipment) selectedShipments.push(shipment);
    });

    // تحويل البيانات لملف CSV / Excel بسيط ومباشر
    let csvContent = "data:text/csv;charset=utf-8,\uFEFF";
    csvContent += "رقم البوليصة,التاجر,العميل,الهاتف,المحافظة,المنطقة,المبلغ,تاريخ الإضافة,أضيف بواسطة\n";

    selectedShipments.forEach(s => {
        csvContent += `"${s.id || s._id}","${s.merchant || '-'}","${s.customer || s.recipientName || '-'}","${s.phone || '-'}","${s.city || '-'}","${s.region || s.address || '-'}","${s.amount || s.cost || 0}","${s.date || ''}","${s.addedBy || '-'}"\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Safira_Shipments_Export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showNotification("تم تصدير الشحنات المحددة بنجاح 📊", "success");
}
window.exportSelectedShipmentsExcel = exportSelectedShipmentsExcel;


// دالة التحقق وتصحيح العنوان وجلب الإحداثيات عبر خرائط جوجل الفعلية
async function getSmartAddressFromGoogleMaps(address, city) {
    try {
        const response = await fetch(`${API_BASE_URL}/geocode-address`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ address, city })
        });
        
        const result = await response.json();
        
        if (response.ok && result.success) {
            return {
                city: result.city || city,
                district: result.district || address,
                formattedAddress: result.formattedAddress,
                lat: result.location.lat,
                lng: result.location.lng,
                isValid: true
            };
        }
    } catch (err) {
        console.warn("Geocoding API Connection Warning:", err);
    }
    
    // في حال حصل أي عطل، بنرجع للبيانات الأساسية عشان السيستم ميوقفش
    return { city, district: address, isValid: false };
}

async function saveNewOrder(event) {
    event.preventDefault();
    
    // سحب اسم التاجر بطريقة ذكية (سواء من القائمة المسجلة أو خانة التاجر الخارجي)
    const merchant = getSelectedMerchantName();
    if (!merchant) {
        showNotification("يرجى اختيار أو كتابة اسم التاجر", "error");
        return;
    }

    const customer = document.getElementById('newCustomer').value;
    const phone = document.getElementById('newPhone').value;
    const city = document.getElementById('newCity').value;
    const address = document.getElementById('newDetailedAddress').value;
    const amount = parseFloat(document.getElementById('newAmount').value) || 0;

    // 🧠 1. استدعاء خرائط جوجل الفعلية لتصحيح العنوان والمحافظة وجلب الإحداثيات
    showNotification("جاري التحقق من العنوان عبر خرائط جوجل...", "info");
    let resolvedLocation = await getSmartAddressFromGoogleMaps(address, city);

    // استخراج المحافظة بدقة للبحث في جدول الأسعار
    const finalCity = resolvedLocation.city || city;

    // جلب سعر شحن التاجر وعمولة المندوب من الجداول السحابية مع بحث مرن
    const merchantRate = (appData.rates || []).find(r => r.city && r.city.trim().toLowerCase() === finalCity.trim().toLowerCase());
    const courierRate = (appData.courierRates || []).find(r => r.city && r.city.trim().toLowerCase() === finalCity.trim().toLowerCase());

    // أسعار افتراضية ذكية حسب المحافظة في حال عدم وجود تسعير مخصص في الإعدادات
    const isCairoGiza = finalCity.includes('القاهرة') || finalCity.includes('الجيزة');
    const defaultMerchantPrice = isCairoGiza ? 45 : 60;
    const defaultCourierPrice = isCairoGiza ? 30 : 40;

    // 2. بناء كائن الشحنة الجديد بالبيانات الدقيقة
    const newOrder = { 
        id: 'SAF-' + Math.floor(100000 + Math.random() * 900000), 
        merchant, 
        customer, 
        recipientName: customer,
        phone, 
        city: finalCity, 
        address: resolvedLocation.formattedAddress || address, 
        lat: resolvedLocation.lat || null, 
        lng: resolvedLocation.lng || null, 
        amount, 
        mShip: merchantRate ? Number(merchantRate.price) : defaultMerchantPrice, 
        cShip: courierRate ? Number(courierRate.price) : defaultCourierPrice,     
        status: "جديدة",
        warehouseReceived: false, 
        date: new Date().toISOString().split('T')[0]
    };

    if (!appData.shipments) appData.shipments = [];
    appData.shipments.unshift(newOrder);

    // 3. تخزين الأوردر في كارت الذاكرة الخاص بالتاجر لتتبع تاريخه وبياناته
    if (typeof recordMerchantShipmentToMemory === 'function') {
        recordMerchantShipmentToMemory(newOrder);
    }

    // إغلاق المودال وتحديث الواجهة بالكامل
    const modal = document.getElementById('newOrderModal');
    if (modal) {
        modal.classList.add('hidden');
        // تفريغ الحقول بعد الإغلاق
        const form = document.getElementById('saveNewOrderForm') || event.target;
        if (form) form.reset();
        const customInput = document.getElementById('customMerchantInput');
        if (customInput) customInput.classList.add('hidden');
    }
    
    if (typeof renderOverviewStats === 'function') renderOverviewStats();
    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();

    showNotification("تم تصحيح العنوان عبر الخرائط وإضافة الشحنة بنجاح 🚀", "success");

    // 4. إرسال الأوردر للسيرفر سحابياً في الخلفية
    try {
        const res = await fetch(`${API_BASE_URL}/shipments`, {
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

// مودال اضافة شحنة جديدة - النسخة المتعدلة
function openNewOrderModal() {
  const modal = document.getElementById('newOrderModal');
  if (!modal) return;

  // تصفير الفورم عشان بيانات الشحنة القديمة متفضلش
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

// سطر واحد بس - امسح التكرار اللي كان عندك سطرين
window.openNewOrderModal = openNewOrderModal;
window.closeNewOrderModal = closeNewOrderModal;


async function getData() {
    const base = window.API_URL || window.API_BASE_URL || 'https://safira-logistic.vercel.app/api';
    // 1. اقرا المحلي الاول - ده اللي فيه اخر حاجة حفظتها انت
    let localData = { rates: [], courierRates: [], shipments: [] };
    try {
        const local = localStorage.getItem('app_shipping_data');
        if (local) localData = JSON.parse(local);
    } catch(e){}

    // 2. حاول تجيب السحابي
    try {
        const response = await fetch(`${base}/rates`);
        if (response.ok) {
            const result = await response.json();
            const serverData = {
                rates: result.rates || result.data?.rates || [],
                courierRates: result.courierRates || result.data?.courierRates || [],
                shipments: result.shipments || result.data?.shipments || []
            };
            // لو السيرفر فاضي والمحلي فيه بيانات - خد المحلي، متاخدش الفاضي
            if (serverData.rates.length === 0 && localData.rates?.length > 0) serverData.rates = localData.rates;
            if (serverData.courierRates.length === 0 && localData.courierRates?.length > 0) serverData.courierRates = localData.courierRates;
            if (serverData.shipments.length === 0 && localData.shipments?.length > 0) serverData.shipments = localData.shipments;

            // ادمج باقي الحقول من المحلي عشان getData كانت بتمسح كل حاجة تانية زي المناديب
            const merged = { ...localData, ...serverData };
            // لو السيرفر فيه شحنات اكتر خدها، لو المحلي فيه اسعار اكتر خدها
            if ((localData.rates?.length || 0) > (serverData.rates?.length || 0)) merged.rates = localData.rates;
            if ((localData.courierRates?.length || 0) > (serverData.courierRates?.length || 0)) merged.courierRates = localData.courierRates;

            window.appData = merged;
            return merged;
        }
    } catch (err) {
        console.error("خطأ في الجلب السحابي:", err);
    }
    
    // لو السيرفر مردش خالص - ارجع للمحلي
    window.appData = localData;
    return localData;
}
window.getData = getData;

async function saveData(data) {
  const payload = Object.assign({}, data || {});
  if (!Array.isArray(payload.statusRules)) {
    payload.statusRules = Array.isArray(window.appData?.statusRules)
      ? window.appData.statusRules
      : [];
  }

  window.appData = payload;
  try {
    localStorage.setItem("app_shipping_data", JSON.stringify(payload));
  } catch (e) {}

  const apiBase = window.API_URL || window.API_BASE_URL || "https://safira-logistic.vercel.app/api";
  try {
    const res = await fetch(`${apiBase}/sync`, {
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
    await fetch(`${apiBase}/rates`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rates: payload.rates || [],
        courierRates: payload.courierRates || [],
        statusRules: payload.statusRules || []
      })
    });
  } catch (e) {}

  window.saveData = saveData;
}

// التحكم في تحديد الشحنات
function handleReturnCheckboxChange(checkbox, shipmentId) {
    if (checkbox.checked) {
        selectedReturnShipmentIds.add(String(shipmentId));
    } else {
        selectedReturnShipmentIds.delete(String(shipmentId));
    }
    updateReturnFinancialSummary();
}

function toggleAllReturnCheckboxes(selectStatus) {
    const checkboxes = document.querySelectorAll('#merchantReturnsTableBody input[type="checkbox"]');
    checkboxes.forEach(cb => {
        cb.checked = selectStatus;
        const sId = cb.value;
        if (selectStatus) selectedReturnShipmentIds.add(String(sId));
        else selectedReturnShipmentIds.delete(String(sId));
    });
    updateReturnFinancialSummary();
}

// حساب إجمالي الخصم (COD + شحن)
function updateReturnFinancialSummary() {
    const summaryEl = document.getElementById('returnFinancialSummary');
    if (!summaryEl) return;

    let totalCOD = 0;
    let totalShipping = 0;
    let count = selectedReturnShipmentIds.size;

    selectedReturnShipmentIds.forEach(id => {
        const s = (appData.shipments || []).find(x => String(x.id || x._id || x.waybill) === String(id));
        if (s) {
            totalCOD += Number(s.amount || s.cod || 0);
            totalShipping += Number(s.mShip || s.shippingFee || 50);
        }
    });

    let totalDeduction = totalCOD + totalShipping;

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

// تنفيذ عملية التسليم والخصم وتحديث returnLogs
function processMerchantReturnsHandover() {
    if (selectedReturnShipmentIds.size === 0) {
        showNotification("يرجى تحديد شحنة واحدة على الأقل", "error");
        return;
    }

    if (!confirm(`هل أنت متأكد من تسليم الشحنات المحددة للتاجر (${activeReturnMerchant}) وخصم المستحقات تلقائياً من محفظته؟`)) return;

    let totalDeductedAmount = 0;
    let processedCount = 0;

    (appData.shipments || []).forEach(s => {
        const sId = String(s.id || s._id || s.waybill);
        if (selectedReturnShipmentIds.has(sId)) {
            s.assignedToMerchant = true;
            s.merchantHandoverAt = new Date().toISOString();
            s.merchantHandoverBy = (currentUser && currentUser.name) ? currentUser.name : 'الإدارة';
            s.status = 'تم التسليم للتاجر';

            let cod = Number(s.amount || s.cod || 0);
            let ship = Number(s.mShip || s.shippingFee || 50);
            totalDeductedAmount += (cod + ship);
            processedCount++;
        }
    });

    // تسجيل العملية في returnLogs
    if (!appData.returnLogs) appData.returnLogs = [];
    appData.returnLogs.push({
        id: 'RET-' + Date.now(),
        merchant: activeReturnMerchant,
        count: processedCount,
        totalDeducted: totalDeductedAmount,
        by: (currentUser && currentUser.name) ? currentUser.name : 'الإدارة',
        date: new Date().toLocaleString('ar-EG')
    });

    // خصم المبلغ من محفظة التاجر لو مسجل في appData.merchants
    if (appData.merchants) {
        const merchantObj = appData.merchants.find(m => m.name === activeReturnMerchant);
        if (merchantObj) {
            merchantObj.wallet = (Number(merchantObj.wallet) || 0) - totalDeductedAmount;
        }
    }

    // حفظ وتحديث الواجهة
    if (typeof saveData === 'function') saveData(appData);
    
    document.getElementById('merchantReturnsHubModal')?.remove();
    showNotification(`تم تسليم ${processedCount} شحنة للتاجر وخصم ${totalDeductedAmount} ج.م من محفظته بنجاح 🚀`, "success");
    
    if (typeof renderWarehouseReturns === 'function') renderWarehouseReturns();
}

// عرض سجل الـ returnLogs للتاجر
function renderReturnLogsList(merchantName) {
    if (!appData.returnLogs || appData.returnLogs.length === 0) return 'لا توجد عمليات تسليم سابقة مسجلة.';
    
    const logs = appData.returnLogs.filter(l => l.merchant === merchantName);
    if (logs.length === 0) return 'لا توجد عمليات تسليم سابقة لهذا التاجر.';

    return logs.map(l => `
        <div>• تم تسليم <b>${l.count} شحنة</b> - خصم إجمالي <b>${l.totalDeducted} ج.م</b> بواسطة (${l.by}) بتاريخ [${l.date}]</div>
    `).join('');
}
window.openMerchantReturnsHubCard = openMerchantReturnsHubCard;

// ==========================================
// تقارير نسبة المرتجع لكل تاجر ومنطقة
// ==========================================
function calculateReturnAnalytics() {
    const shipments = appData.shipments || [];
    if (shipments.length === 0) return { merchantsReport: {}, regionsReport: {} };

    let merchantsStats = {};
    let regionsStats = {};

    shipments.forEach(s => {
        let merchant = s.merchant || s.customMerchant || 'غير محدد';
        let region = s.city || s.governorate || 'القاهرة';
        let isReturn = (s.status === 'مرتجع' || s.status === 'رفض الاستلام' || s.status === 'ملغي' || (s.status || '').includes('مرتجع'));

        // إحصائيات التجار
        if (!merchantsStats[merchant]) {
            merchantsStats[merchant] = { total: 0, returns: 0 };
        }
        merchantsStats[merchant].total++;
        if (isReturn) merchantsStats[merchant].returns++;

        // إحصائيات المناطق والمحافظات
        if (!regionsStats[region]) {
            regionsStats[region] = { total: 0, returns: 0 };
        }
        regionsStats[region].total++;
        if (isReturn) regionsStats[region].returns++;
    });

    // حساب النسب المئوية للمرتجعات لكل تاجر
    let merchantsReport = Object.keys(merchantsStats).map(m => {
        let stat = merchantsStats[m];
        let percentage = ((stat.returns / stat.total) * 100).toFixed(1);
        return { name: m, total: stat.total, returns: stat.returns, returnRate: percentage };
    });

    // حساب النسب المئوية للمرتجعات لكل منطقة
    let regionsReport = Object.keys(regionsStats).map(r => {
        let stat = regionsStats[r];
        let percentage = ((stat.returns / stat.total) * 100).toFixed(1);
        return { name: r, total: stat.total, returns: stat.returns, returnRate: percentage };
    });

    return { merchantsReport, regionsReport };
}

// دالة لعرض تقارير المرتجعات في واجهة الإحصائيات أو التقارير
function renderReturnAnalyticsUI(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const { merchantsReport, regionsReport } = calculateReturnAnalytics();

    container.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <!-- تقرير نسبة المرتجعات لكل تاجر -->
            <div class="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                <h3 class="font-black text-slate-800 text-sm flex items-center gap-2">
                    <i class="fa-solid fa-store text-safira-600"></i> نسبة المرتجعات لكل تاجر
                </h3>
                <div class="divide-y max-h-60 overflow-y-auto">
                    ${merchantsReport.map(m => `
                        <div class="py-2.5 flex justify-between items-center text-xs">
                            <div>
                                <span class="font-bold text-slate-800 block">${m.name}</span>
                                <span class="text-[10px] text-slate-400">إجمالي الشحنات: ${m.total} | المرتجعات: ${m.returns}</span>
                            </div>
                            <span class="px-2.5 py-1 rounded-lg font-bold ${Number(m.returnRate) > 20 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">
                                ${m.returnRate}%
                            </span>
                        </div>
                    `).join('')}
                </div>
            </div>

            <!-- تقرير نسبة المرتجعات لكل منطقة / محافظة -->
            <div class="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                <h3 class="font-black text-slate-800 text-sm flex items-center gap-2">
                    <i class="fa-solid fa-map-location-dot text-safira-600"></i> نسبة المرتجعات لكل منطقة ومحافظة
                </h3>
                <div class="divide-y max-h-60 overflow-y-auto">
                    ${regionsReport.map(r => `
                        <div class="py-2.5 flex justify-between items-center text-xs">
                            <div>
                                <span class="font-bold text-slate-800 block">${r.name}</span>
                                <span class="text-[10px] text-slate-400">إجمالي الشحنات: ${r.total} | المرتجعات: ${r.returns}</span>
                            </div>
                            <span class="px-2.5 py-1 rounded-lg font-bold ${Number(r.returnRate) > 20 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">
                                ${r.returnRate}%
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
function isWarehouseReturnApproved(s) {
  if (!s) return false;
  return Boolean(
    s.warehouseApproved ||
    s.warehouseReturnStatus === 'approved' ||
    s.status === 'في المخزن'
  );
}

// ====== جدول اعتماد المرتجع من المندوب - جديد ======
function renderWarehouseReturnsTable(){
  var el = document.getElementById('warehouseReturnsTable');
  if(!el) return;
  var q = (document.getElementById('wrApproveSearch')?.value||'').trim();
  var st = document.getElementById('wrApproveStatusFilter')?.value||'';
  var cf = document.getElementById('wrApproveCourierFilter')?.value||'';

  var list = typeof getWarehouseReturns==='function' ? getWarehouseReturns() : (appData.shipments||[]);

  // فلتر المناديب
  var cfEl = document.getElementById('wrApproveCourierFilter');
  if(cfEl && cfEl.options.length<=1){
    var couriers = [...new Set(list.map(s=>s.courier||s.courierName).filter(Boolean))];
    couriers.forEach(c=>{ var o=document.createElement('option'); o.value=c; o.textContent=c; cfEl.appendChild(o); });
  }

 var filtered = list.filter(s => {
    var isApproved = isWarehouseReturnApproved(s);
    if (st === 'pending' && isApproved) return false;
    if (st === 'approved' && !isApproved) return false;
    if (cf && (s.courier || s.courierName) !== cf) return false;
    if (q && !((s.code || s.id || '').toString().includes(q))) return false;
    return true;
  });

  var pendEl = document.getElementById('wrPendingCount');
  var apprEl = document.getElementById('wrApprovedCount');
  if (pendEl) pendEl.textContent = list.filter(s => !isWarehouseReturnApproved(s)).length;
  if (apprEl) apprEl.textContent = list.filter(s => isWarehouseReturnApproved(s)).length;

  el.innerHTML = filtered.map(function (s) {
    var code = s.code || s.id;
    var isApproved = isWarehouseReturnApproved(s);
    return '<tr class="hover:bg-slate-50 ' + (isApproved ? 'bg-green-50/40' : '') + '">'
        + '<td class="p-2.5 font-bold">'+code+'</td>'
      + '<td class="p-2.5">'+(s.merchant||s.merchantName||'-')+'</td>'
      + '<td class="p-2.5">'+(s.customer||s.customerName||'-')+' / '+(s.phone||s.customerPhone||'-')+' / '+(s.area||'')+' / '+(s.city||'')+'</td>'
      + '<td class="p-2.5">'+(s.courier||s.courierName||'-')+'</td>'
      + '<td class="p-2.5">'+(s.returnReason||s.status)+' - '+(s.notes||s.note||'')+'</td>'
      + '<td class="p-2.5 font-bold">'+(s.cod||s.amount||0)+'</td>'
      + '<td class="p-2.5">'+formatDateTime(s.courierChangedAt||s.statusChangedAt||s.returnedAt)+'</td>'
      + '<td class="p-2.5 font-bold">'+formatDateTime(s.warehouseApprovedAt||s.approvedAt)+'</td>'
      + '<td class="p-2.5">'+(s.warehouseApprovedBy||s.approvedBy||'-')+'</td>'
      + '<td class="p-2.5"><span class="'+(isApproved?'text-green-700 bg-green-100 px-2 py-1 rounded':'text-amber-700 bg-amber-100 px-2 py-1 rounded')+'">'+(isApproved?'تم الاعتماد ✅':'بانتظار الاعتماد')+'</span></td>'
      + '<td class="p-2.5"><select onchange="changeWarehouseReturnStatus(\''+code+'\',this.value)" class="bg-slate-50 border rounded-lg text-xs px-2 py-1"><option value="">تغيير...</option><option>رفض الاستلام</option><option>مرتجع</option><option>تهرب عند الوصول</option><option>تعذر الوصول</option><option>مؤجل 7 ايام</option><option>تم التسليم</option></select></td>'
      + '<td class="p-2.5 text-center">'+(isApproved ? '<span class="text-green-600 font-bold text-[11px]">معتمد<br>'+formatDateTime(s.warehouseApprovedAt)+'<br>'+(s.warehouseApprovedBy||'')+'</span>' : '<button onclick="approveWarehouseReturn(\''+code+'\')" class="bg-green-600 text-white px-3 py-1.5 rounded-lg font-bold">اعتماد</button>')+'</td>'
      + '</tr>';
  }).join('') || '<tr><td colspan="12" class="p-4 text-center text-slate-400">مفيش مرتجعات بالفلتر ده</td></tr>';
}


if (typeof formatDateTime !== "function") {
  function formatDateTime(val) {
    if (!val) return "-";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString("ar-EG", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }
}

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

if (typeof bulkTransferToCourier === 'function') {
    window.bulkTransferToCourier = bulkTransferToCourier;
}

// ==========================================
// دالة جدول التوزيع والمخزن (مظبوطة 9 خانات)
// ==========================================
function getWarehouseCouriers() {
    let list = [];
    if (typeof appData !== 'undefined' && appData) {
        if (Array.isArray(appData.couriers)) list = list.concat(appData.couriers);
        if (appData.users && Array.isArray(appData.users.couriers)) list = list.concat(appData.users.couriers);
        if (Array.isArray(appData.users)) {
            list = list.concat(appData.users.filter(u => u && (u.role === 'courier' || u.type === 'courier')));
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

function getShipmentMerchantName(s) {
    if (!s) return '-';
    if (typeof s.merchant === 'object' && s.merchant) {
        return s.merchant.name || s.merchant.username || '-';
    }
    return s.merchant || s.store || s.merchantName || '-';
}

function renderWarehouseTables() {
    const upperTableBody = document.getElementById('logisticDistributionTableBody') || document.getElementById('logistic-distribution-table-body');
    if (!upperTableBody) return;

    let shipments = (typeof appData !== 'undefined' && Array.isArray(appData.shipments)) ? appData.shipments : (window.allShipments || []);

    // 🚀 الفلتر القاطع: استبعاد الشحنات المحذوفة أو الخارجة مع المندوب أو المنتهية أو المرتجعة فقط
    shipments = shipments.filter(s => {
        if (!s || s.isDeleted) return false;
        const st = String(s.status || '').trim();
        if (st === 'مع المندوب' || st === 'with-courier' || st === 'جاري التوصيل' || st === 'تم التسليم') return false;
        if (st === 'مرتجع' || st === 'رفض الاستلام' || st === 'ملغي') return false;
        return true;
    });

    const couriersList = getWarehouseCouriers();

    if (!shipments || shipments.length === 0) {
        upperTableBody.innerHTML = `<tr><td colspan="9" class="text-center py-6 text-slate-400 text-xs font-bold">لا توجد شحنات متاحة في المخزن حالياً</td></tr>`;
        const c0 = document.getElementById('statTotalCount'); if (c0) c0.textContent = '0';
        const a0 = document.getElementById('statTotalAmount'); if (a0) a0.textContent = '0 ج.م';
        return;
    }

    upperTableBody.innerHTML = shipments.map((s) => {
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
            <td class="p-3 text-center"><input type="checkbox" class="warehouse-checkbox shipment-row-checkbox" value="${sid}" onchange="updateSelectedWarehouseTotals()"></td>
            <td class="p-3 font-mono font-bold text-slate-800">${waybill}<br><span class="text-[10px] text-slate-400">إضافة: ${addedTime}</span><br><span class="text-[10px] text-indigo-600 font-semibold">بواسطة: ${addedByWho}</span></td>
            <td class="p-3 font-bold text-slate-700">${merchantName}</td>
            <td class="p-3">
                <div class="font-bold text-slate-800">${s.customer || s.customerName || s.recipientName || '-'}</div>
                <div class="text-[11px] text-slate-500">📞 ${s.phone || s.customerPhone || '-'} | 📍 ${s.city || 'القاهرة'}</div>
                <div class="text-[11px] text-slate-700 font-semibold">${detailedAddr}</div>
            </td>
            <td class="p-3 font-black text-emerald-600">${amountVal} ج.م</td>
            <td class="p-3 font-bold text-slate-700">${mShipVal} ج.م</td>
            <td class="p-3 max-w-[160px]"><div class="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1">${notesVal}</div></td>
            <td class="p-3">
                <select class="form-select border border-slate-300 rounded-lg p-1.5 text-xs courier-assign-select w-full" id="courier-assign-${sid}">
                    <option value="">اختر مندوب...</option>
                    ${couriersList.map(c => `<option value="${c.name || c.username}">${c.name || c.username} (${c.phone || ''})</option>`).join('')}
                </select>
            </td>
            <td class="p-3 text-center">
                <button onclick="assignSingleCourier('${sid}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-sm">إسناد</button>
            </td>
        </tr>
    `;
    }).join('');

    const statTotalCount = document.getElementById('statTotalCount');
    if (statTotalCount) statTotalCount.textContent = shipments.length;

    const statTotalAmount = document.getElementById('statTotalAmount');
    if (statTotalAmount) {
        const totalAmt = shipments.reduce((sum, s) => sum + (Number(s.amount || s.cod || s.cost || s.total) || 0), 0);
        statTotalAmount.textContent = totalAmt.toLocaleString() + ' ج.م';
    }
}
window.renderWarehouseTables = renderWarehouseTables;
window.renderLogisticDistributionTable = renderWarehouseTables;


// ==========================================
// دوال البحث والفلترة الذكية لشحنات المخزن
// ==========================================
function filterWarehouseShipments() {
    const searchEl = document.getElementById('warehouseSearchInput');
    const query = searchEl ? searchEl.value.toLowerCase().trim() : '';
    const shipments = (typeof appData !== 'undefined' && Array.isArray(appData.shipments)) ? appData.shipments : (window.allShipments || []);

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

function renderFilteredWarehouseTable(shipmentsToRender) {
    const upperTableBody = document.getElementById('logisticDistributionTableBody') ||
                           document.getElementById('warehouseDistributionTableBody');

    if (!upperTableBody) return;

    const couriersList = getWarehouseCouriers();

    if (shipmentsToRender.length === 0) {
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
            <td class="p-3 text-center"><input type="checkbox" class="warehouse-checkbox shipment-row-checkbox" value="${sid}" onchange="updateSelectedWarehouseTotals()"></td>
            <td class="p-3 font-mono font-bold text-slate-800">${waybill}<br><span class="text-[10px] text-slate-400">إضافة: ${addedTime}</span><br><span class="text-[10px] text-indigo-600 font-semibold">بواسطة: ${addedByWho}</span></td>
            <td class="p-3 font-bold text-slate-700">${merchantName}</td>
            <td class="p-3">
                <div class="font-bold text-slate-800">${s.customer || s.customerName || s.recipientName || '-'}</div>
                <div class="text-[11px] text-slate-500">📞 ${s.phone || s.customerPhone || '-'} | 📍 ${s.city || 'القاهرة'}</div>
                <div class="text-[11px] text-slate-700 font-semibold">${detailedAddr}</div>
            </td>
            <td class="p-3 font-black text-emerald-600">${amountVal} ج.م</td>
            <td class="p-3 font-bold text-slate-700">${mShipVal} ج.م</td>
            <td class="p-3 max-w-[160px]"><div class="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1">${notesVal}</div></td>
            <td class="p-3">
                <select class="form-select border border-slate-300 rounded-lg p-1.5 text-xs courier-assign-select w-full" id="courier-assign-${sid}">
                    <option value="">اختر مندوب...</option>
                    ${couriersList.map(c => `<option value="${c.name || c.username}">${c.name || c.username} (${c.phone || ''})</option>`).join('')}
                </select>
            </td>
            <td class="p-3 text-center">
                <button onclick="assignSingleCourier('${sid}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-sm">إسناد</button>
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
window.filterWarehouseShipments = filterWarehouseShipments;


// دالة لتعبئة قائمة المناديب للتحويل الجماعي
function populateBulkCourierDropdown() {
    const bulkSelect = document.getElementById('bulkCourierSelect');
    if (!bulkSelect) return;

    const couriersList = getWarehouseCouriers();

    bulkSelect.innerHTML = `<option value="">اختر المندوب للتحويل الجماعي...</option>` +
        couriersList.map(c => `<option value="${c.name || c.username}">${c.name || c.username} (${c.region || c.area || 'عام'} - ${c.city || 'القاهرة'}) [${c.phone || ''}]</option>`).join('');
}

// استدعاء الدالة تلقائياً عند تحديث جداول المخزن
const originalRenderWarehouseTables = window.renderWarehouseTables;
window.renderWarehouseTables = function() {
    if (typeof originalRenderWarehouseTables === 'function') originalRenderWarehouseTables();
    populateBulkCourierDropdown();
};


// ==========================================
// دالة حساب المجاميع عند اختيار الشحنات في جدول التوزيع
// ==========================================
function updateSelectedWarehouseTotals() {
    try {
        const checkboxes = document.querySelectorAll('.warehouse-checkbox:checked');
        let totalCount = checkboxes.length;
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
const POLLING_DELAY = typeof window.POLLING_DELAY === 'number' ? window.POLLING_DELAY : 10000; // تحديث كل 10 ثوانٍ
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
                <i class="fa-solid fa-motorcycle text-safira-600"></i> المندوب: ${courierName}<br>
                📞 هاتف: ${phone}<br>
                ⏱️ آخر تحديث: ${updatedText}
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

    // إزالة المناديب غير النشطين من الخريطة لتنظيف الذاكرة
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
        // جدولة الطلب القادم فقط إذا كانت الصفحة نشطة والصفحة/الخريطة ظاهرة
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



// دالة لحساب المبلغ النهائي المطلوب تحصيله من العميل بناءً على نوع التاجر
function calculateFinalShipmentAmount(shipment, merchantData) {
    if (!shipment) return 0;

    const baseAmount = Number(shipment.amount ?? shipment.cod ?? shipment.cost ?? shipment.total ?? 0) || 0;

    // البحث عن بيانات التاجر المرتبط بالشحنة لمعرفة نوع الشحن الخاص به
    let merchant = merchantData;
    if (!merchant && typeof appData !== 'undefined' && Array.isArray(appData.merchants)) {
        const merchantName = (typeof shipment.merchant === 'object' && shipment.merchant)
            ? (shipment.merchant.name || shipment.merchant.username)
            : shipment.merchant;

        merchant = appData.merchants.find(
            m => m && String(m.name || m.username || '').trim() === String(merchantName || '').trim()
        );
    }

    // إذا كان التاجر غير شامل الشحن (exclusive)، يتم إضافة سعر شحن التاجر للمبلغ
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

    // إذا كان التاجر شامل الشحن (inclusive)، يظل المبلغ كما هو تماماً
    return baseAmount;
}
window.calculateFinalShipmentAmount = calculateFinalShipmentAmount;

// ==========================================
// 3. دالة اعتماد واستلام الشحنة في المخزن
// ==========================================
async function approveWarehouseDelivery(id) {
    try {
        const response = await fetch(`${API_BASE_URL}/shipments-status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: id, status: 'جاري التوصيل', warehouseReceived: true })
        });
        if (response.ok) {
            showNotification("تم اعتماد استلام الشحنة سحابياً", "success");
            if (typeof loadCloudData === 'function') loadCloudData();
        } else {
            showNotification("فشل تحديث حالة الشحنة", "error");
        }
    } catch (e) {
        showNotification("حدث خطأ في الاتصال بالباك إيند", "error");
    }
}
window.approveWarehouseDelivery = approveWarehouseDelivery;


function openEditShipmentModal(shipmentId) {
    const shipment = appData.shipments.find(s => String(s.id || s._id) === String(shipmentId) || String(s.code) === String(shipmentId));
    if (!shipment) return;

    const idInput = document.getElementById('editShipmentId');
    if (idInput) idInput.value = shipment.id || shipment._id || shipmentId;
    window.currentEditingShipmentId = shipment.id || shipment._id || shipmentId;

    document.getElementById('editCustomerName').value = shipment.customer || shipment.recipientName || '';
    document.getElementById('editPhone').value = shipment.phone || shipment.customerPhone || '';
    // السعر: الباك اند بيخزنه بأكتر من اسم، بنجربهم كلهم
   document.getElementById('editCOD').value = shipment.cod || shipment.amount || shipment.cost || shipment.total || 0;
    document.getElementById('editCity').value = shipment.city || 'القاهرة';
    document.getElementById('editRegion').value = shipment.region || '';
    // الشحن: لو عندك 50/35 متفرقين، هنعرض مجموعهم، وهنحافظ عليهم في الحفظ
    document.getElementById('editShippingFee').value = shipment.shippingFee || shipment.mShip || 0;
    document.getElementById('editAddress').value = shipment.address || '';
    document.getElementById('editNotes').value = shipment.notes || shipment.note || shipment.remarks || '';

    const modal = document.getElementById('editShipmentModal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}
window.openEditShipmentModal = openEditShipmentModal;

function closeEditShipmentModal() {
    const m = document.getElementById('editShipmentModal');
    if (m) { m.classList.add('hidden'); m.style.display = 'none'; }
}

let isSavingShipment = false;

async function handleSaveShipment(event) {
    event.preventDefault();

    if (isSavingShipment) return;
    isSavingShipment = true;

    try {
        const id = document.getElementById('editShipmentId')?.value || window.currentEditingShipmentId;
        if (!id) { alert("مش لاقي رقم الشحنة"); return; }
        const old = appData.shipments.find(s => String(s.id || s._id) === String(id) || String(s.code) === String(id)) || {};

        const name = document.getElementById('editCustomerName')?.value.trim() || '';
        const phone = document.getElementById('editPhone')?.value.trim() || '';
        const cod = Number(document.getElementById('editCOD')?.value || 0);
        const shippingFee = Number(document.getElementById('editShippingFee')?.value || 0);
        const notes = document.getElementById('editNotes')?.value.trim() || '';
        const city = document.getElementById('editCity')?.value.trim() || '';
        const region = document.getElementById('editRegion')?.value.trim() || '';
        const address = document.getElementById('editAddress')?.value.trim() || '';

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
            cShip: 0,
            notes: notes,
            note: notes,
            remarks: notes,
            courier: old.courier || '',
            status: old.status || '',
            merchant: old.merchant || '',
            waybill: old.waybill || ''
        };

        const response = await fetch(`${API_BASE_URL}/shipments?id=` + encodeURIComponent(id), {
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
            // حدث اللي في الذاكرة فورا بنفس القيم
            const s = appData.shipments.find(x => String(x.id || x._id) === String(id) || String(x.code) === String(id));
            if (s) Object.assign(s, updatedData);
            if (typeof saveData === 'function') saveData(appData);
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

function renderPendingApproval() {
    const tbody = document.getElementById('warehouseDeliveryTable');
    if (!tbody) return;
    let all = appData.shipments || [];
    let pending = all.filter(s => {
        let st = String(s.status || '').trim();
        if (s.courierAssigned || s.courier || s.deliveryAgent) return false;
        if (st === 'مع المندوب' || st === 'جاري التوصيل' || st === 'تم التسليم' || st === 'تم الاعتماد' || st === 'بانتظار التوزيع') return false;
        if (st === 'مرتجع' || st === 'رفض الاستلام' || st === 'ملغي') return false;
        // اي حاجة تانية = جديدة ولسه متعمدتش
        return true;
    });
    if (pending.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center py-6 text-slate-400 text-xs font-bold">لا توجد شحنات بانتظار الاعتماد</td></tr>`;
        return;
    }
    tbody.innerHTML = pending.map(s => {
        let sid = s.id || s._id || s.waybill;
        return `<tr class="border-b"><td class="p-2.5 font-bold">${s.waybill || sid}</td><td class="p-2.5">${s.customer || '-'} - ${s.city || s.governorate || ''}</td><td class="p-2.5 font-black text-emerald-600">${s.amount || s.cod || 0} ج.م</td><td class="p-2.5 text-center"><button onclick="approveWarehouseShipment('${sid}')" class="bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold">اعتماد الاستلام</button></td></tr>`;
    }).join('');
}

async function approveWarehouseShipment(id) {
    let s = (appData.shipments || []).find(x => String(x.id || x._id || x.waybill) === String(id));
    if (!s) return;
    // تحديث فوري في الواجهة
    s.status = 'بانتظار التوزيع';
    renderPendingApproval();
    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();
    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
    showNotification("تم اعتماد استلام الشحنة", "success");
    // تحديث السيرفر في الخلفية بنفس طريقة assignSingleCourier
    try {
        const apiBase = window.API_URL || window.API_BASE_URL || 'https://safira-logistic.vercel.app/api';
        const token = localStorage.getItem('token') || localStorage.getItem('authToken') || '';
        await fetch(`${apiBase}/shipments`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ id: id, _id: id, status: 'بانتظار التوزيع' })
        });
    } catch(e){ console.error("Approve error:", e); }
}
window.renderPendingApproval = renderPendingApproval;
window.approveWarehouseShipment = approveWarehouseShipment;

async function approveReturn(id) {
    try {
        const res = await fetch(`${API_BASE_URL}/order-status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: id, status: 'مرتجع', returnRequested: false })
        });
        if (res.ok) {
            showNotification("تم اعتماد مرتجع الشحنة بنجاح", "success");
            loadCloudData();
        } else {
            showNotification("فشل اعتماد المرتجع", "error");
        }
    } catch (e) {
        showNotification("حدث خطأ في الاتصال", "error");
    }
}

function normalizePhoneKey(phone) {
    let digits = String(phone || '').replace(/\D+/g, '');
    if (digits.startsWith('20') && digits.length > 10) {
        digits = digits.slice(2);
    } else if (digits.startsWith('0') && digits.length === 11) {
        digits = digits.slice(1);
    }
    return digits;
}

function getShipmentCustomerName(s) {
    return s.customer || s.recipientName || s.customerName || 'عميل بدون اسم';
}

function getShipmentPhone(s) {
    return s.phone || s.customerPhone || s.recipientPhone || '';
}

function getShipmentKey(s, idx = 0) {
    return String(s.id || s._id || `shipment-${idx}`);
}

function renderCustomersList() {
    const container = document.getElementById('customersListContainer');
    if (!container) return;

    const shipments = Array.isArray(appData?.shipments) ? appData.shipments : [];

    const customers = shipments.map((s, idx) => {
        const rawPhone = getShipmentPhone(s);
        const shipmentKey = getShipmentKey(s, idx);
        return {
            shipmentKey,
            name: getShipmentCustomerName(s),
            phone: rawPhone || 'غير مسجل',
            city: s.city || 'غير محدد',
            status: s.status || ''
        };
    });

    const badge = document.getElementById('customerCountBadge');
    if (badge) badge.innerText = customers.length;

    if (customers.length === 0) {
        container.innerHTML = `<p class="text-slate-400 text-center py-4">لا يوجد عملاء متاحين حالياً</p>`;
        return;
    }

    container.innerHTML = customers.map(c => `
        <div onclick="selectCustomerForChat('${c.shipmentKey}')" class="p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 transition cursor-pointer flex justify-between items-center">
            <div>
                <div class="font-bold text-slate-800 text-xs flex items-center gap-2">
                    <span>${c.name}</span>
                    <span class="px-1.5 py-0.5 text-[10px] rounded-md bg-slate-100 text-slate-600 font-mono">#${c.shipmentKey}</span>
                </div>
                <p class="text-[10px] text-slate-500 font-mono">${c.phone} | ${c.city}</p>
            </div>
            <i class="fa-solid fa-chevron-left text-xs text-slate-400"></i>
        </div>
    `).join('');
}

function selectCustomerForChat(shipmentOrPhoneKey) {
    const shipments = Array.isArray(appData?.shipments) ? appData.shipments : [];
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

    activeChatCustomerId = shipmentCode;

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

    appData.chatMessages = appData.chatMessages || {};
    let msgs = appData.chatMessages[shipmentCode] || [
        {
            sender: 'system',
            text: `مرحباً بك أ/ ${customerName}، شحنتك رقم #${shipmentCode} بمبلغ ${shipmentAmount} ج.م جاري توصيلها إليك بواسطة سفيرة للخدمات اللوجستية.`
        }
    ];

    chatArea.innerHTML = msgs.map(m => `
        <div class="p-3 rounded-2xl max-w-[80%] ${m.sender === 'owner' ? 'bg-safira-600 text-white mr-auto rounded-bl-none' : 'bg-slate-100 text-slate-800 ml-auto rounded-br-none'}">
            ${m.text}
        </div>
    `).join('');
    chatArea.scrollTop = chatArea.scrollHeight;
}

function sendChatMessage() {
    const input = document.getElementById('chatMessageInput');
    const txt = input ? input.value.trim() : '';
    if (!txt || !activeChatCustomerId) return;

    appData.chatMessages = appData.chatMessages || {};
    if (!appData.chatMessages[activeChatCustomerId]) {
        appData.chatMessages[activeChatCustomerId] = [];
    }
    appData.chatMessages[activeChatCustomerId].push({ sender: 'owner', text: txt });
    input.value = "";
    selectCustomerForChat(activeChatCustomerId);
}

function sendWhatsAppMessage() {
    if (!activeChatCustomerId) return;
    const shipments = Array.isArray(appData?.shipments) ? appData.shipments : [];
    const keyStr = String(activeChatCustomerId);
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
// دالة شاملة لتعديل وحفظ بيانات الشحنة
function saveEditedShipment(shipmentId) {
    // 1. جلب البيانات المدخلة من الـ Modal
    const customerInput = document.getElementById('editCustomerName') || document.getElementById('editCustomer');
    const phoneInput = document.getElementById('editCustomerPhone') || document.getElementById('editPhone');
    const cityInput = document.getElementById('editCity');
    const regionInput = document.getElementById('editRegion') || document.getElementById('editAddress');
    const amountInput = document.getElementById('editAmount') || document.getElementById('editCost');

    const updatedData = {
        customer: customerInput ? customerInput.value : '',
        phone: phoneInput ? phoneInput.value : '',
        customerPhone: phoneInput ? phoneInput.value : '',
        city: cityInput ? cityInput.value : 'القاهرة',
        region: regionInput ? regionInput.value : '',
        address: regionInput ? regionInput.value : '',
        amount: amountInput ? amountInput.value : 0,
        cost: amountInput ? amountInput.value : 0
    };

    // 2. تحديث الشحنة محلياً في appData.shipments
    if (typeof appData !== 'undefined' && appData.shipments) {
        let shipment = appData.shipments.find(s => String(s.id || s._id) === String(shipmentId));
        if (shipment) {
            shipment.customer = updatedData.customer;
            shipment.phone = updatedData.phone;
            shipment.customerPhone = updatedData.customerPhone;
            shipment.city = updatedData.city;
            shipment.region = updatedData.region;
            shipment.address = updatedData.address;
            shipment.amount = updatedData.amount;
            shipment.cost = updatedData.cost;
        }
    }

    // 3. إرسال التحديث للسيرفر (اختياري حسب الـ API لديك)
    if (typeof API_BASE !== 'undefined') {
        fetch(`${API_BASE}/shipments/${shipmentId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedData)
        }).catch(err => console.log("Cloud sync note:", err));
    }

    // 4. إغلاق الـ Modal الخاص بالتعديل
    const modal = document.getElementById('editShipmentModal') || document.querySelector('.edit-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }

    // 5. إعادة رسم الجداول فوراً لتظهر التعديلات وتسمع في الحال
    if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
    if (typeof renderWarehouseTables === 'function') renderWarehouseTables();
    if (typeof filterWarehouseShipments === 'function') filterWarehouseShipments();

    alert('تم تعديل بيانات الشحنة بنجاح');
}

// ربط الدالة بالنافذة العامة لضمان عملها مع أي زر حفظ
window.saveEditedShipment = saveEditedShipment;

// ==========================================
// 8. إدارة التجار (Merchants) وجداولهم وسحبهم من MongoDB
// ==========================================
async function loadMerchantsTable() {
    try {
        const response = await fetch(`${API_BASE_URL}/merchants`);
        if (!response.ok) return;
        const merchants = await response.json();

        appData.merchants = merchants;
        if (appData.users) appData.users.merchants = merchants;

        const tbody = document.querySelector('#merchantsTableBody') || document.querySelector('#merchants-table');
        if (!tbody) return;

        tbody.innerHTML = merchants.map((m, index) => `
            <tr>
                <td class="p-3">${index + 1}</td>
                <td class="p-3 font-bold">${m.name || m.merchantName || m.storeName || 'غير محدد'}</td>
                <td class="p-3">${m.phone || ''}</td>
                <td class="p-3">${m.address || m.username || ''}</td>
                <td class="p-3 text-center">
                    <button class="text-rose-600 hover:text-rose-800 font-bold" onclick="deleteMerchant('${m._id || m.id}')"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>
        `).join('') || `<tr><td colspan="5" class="text-center py-4 text-slate-400">لا توجد تجار مسجلين</td></tr>`;
        
        console.log("تم تحديث وعرض جدول التجار بنجاح 🚀");
    } catch (err) {
        console.error("Error loading merchants table:", err);
    }
}

function renderMerchantsSection() {
    const reqTbody = document.getElementById('merchant-requests-tbody');
    const payoutTbody = document.getElementById('payout-requests-tbody');
    const gridContainer = document.getElementById('merchantsGridContainer');
    if (!gridContainer) return;

    // 1. التجار المسجلين الأساسيين
    let registeredMerchants = appData.merchants || [];

    // 2. استخراج التجار الخارجيين من الشحنات لضمان ظهورهم
    let shipments = appData.shipments || [];
    let externalMerchantsMap = {};

    shipments.forEach(s => {
        if (s.customMerchant || (s.merchant && !registeredMerchants.some(m => m.name === s.merchant))) {
            let mName = s.customMerchant || s.merchant;
            if (mName && !externalMerchantsMap[mName]) {
                externalMerchantsMap[mName] = {
                    name: mName,
                    isUnregistered: true,
                    totalShipments: 0
                };
            }
            if (mName && externalMerchantsMap[mName]) {
                externalMerchantsMap[mName].totalShipments++;
            }
        }
    });

    let externalMerchants = Object.values(externalMerchantsMap);
    let allMerchants = [
        ...registeredMerchants.map(m => ({ ...m, isUnregistered: false })),
        ...externalMerchants
    ];

    // جلب قيمة البحث (لو موجودة)
    const searchInput = document.querySelector('input[placeholder*="ابحث باسم التاجر"]');
    const searchQuery = searchInput ? searchInput.value.toLowerCase().trim() : '';
    
    let filteredMerchants = allMerchants;
    if (searchQuery) {
        filteredMerchants = allMerchants.filter(m => m.name && m.name.toLowerCase().includes(searchQuery));
    }

    // عرض جميع الكروت فوراً في الشبكة
    gridContainer.innerHTML = filteredMerchants.length ? filteredMerchants.map(m => `
        <div onclick="openMerchantCardDetails('${m.name.replace(/'/g, "\\'")}', ${m.isUnregistered})" class="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 space-y-2 cursor-pointer hover:shadow-md transition">
            <div class="flex justify-between items-center">
                <span class="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                    <i class="fa-solid fa-store ${m.isUnregistered ? 'text-amber-500' : 'text-safira-600'}"></i> ${m.name}
                </span>
                <span class="text-[10px] px-2 py-0.5 rounded-full font-bold ${m.isUnregistered ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}">
                    ${m.isUnregistered ? 'تاجر خارجي / غير مسجل' : 'نشط سحابياً'}
                </span>
            </div>
            <div class="text-xs text-slate-500 flex justify-between items-center">
                <span>${m.isUnregistered ? `إجمالي الشحنات: ${m.totalShipments}` : `وزر: ${m.username || 'غير محدد'}`}</span>
                ${m.isUnregistered ? `<span class="text-safira-600 font-bold text-[11px] underline">عرض الشحنات</span>` : ''}
            </div>
        </div>
    `).join('') : '<p class="text-xs text-slate-400 col-span-full text-center py-4">لا توجد نتائج مطابقة للبحث</p>';

    // ربط خانة البحث لتحديث الكروت فوراً عند الكتابة
    if (searchInput && !searchInput.dataset.listenerAdded) {
        searchInput.dataset.listenerAdded = "true";
        searchInput.addEventListener('input', () => {
            renderMerchantsSection();
        });
    }
}


window.openMerchantCardDetails = function(merchantName, isUnregistered) {
    if (isUnregistered) {
        // فلترة شحنات هذا التاجر الخارجي
        const externalShipments = (appData.shipments || []).filter(s => 
            (s.customMerchant && s.customMerchant === merchantName) || 
            (s.merchant && s.merchant === merchantName)
        );

        let totalAmount = 0;
        let totalShip = 0;
        externalShipments.forEach(s => {
            totalAmount += Number(s.amount || s.total || 0);
            totalShip += Number(s.ship || s.mShip || 0);
        });

        // جلب الهاتف المخزن مسبقاً لو موجود في الذاكرة المؤقتة أو الشحنات
        let savedPhone = localStorage.getItem(`ext_merchant_phone_${merchantName}`) || externalShipments.find(s => s.phone || s.merchantPhone)?.phone || '';

        let modalId = 'externalMerchantModal';
        let existingModal = document.getElementById(modalId);
        if (existingModal) existingModal.remove();

        const modalHTML = `
            <div id="${modalId}" class="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                <div class="bg-white rounded-3xl shadow-2xl max-w-3xl w-full p-6 space-y-4 border max-h-[90vh] overflow-y-auto text-xs">
                    
                    <!-- الهيدر -->
                    <div class="flex justify-between items-center border-b pb-3">
                        <div class="font-bold text-slate-800 text-sm flex items-center gap-2">
                            <i class="fa-solid fa-store text-amber-500"></i> تفاصيل التاجر الخارجي: <span class="text-safira-600">${merchantName}</span>
                        </div>
                        <button onclick="document.getElementById('${modalId}').remove()" class="text-slate-400 hover:text-slate-600 text-lg">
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
                            <input type="text" id="extMerchantPhoneInput" value="${savedPhone}" placeholder="اكتب رقم الهاتف هنا..." class="w-full border rounded-xl px-3 py-2 outline-none bg-white">
                        </div>
                        <div class="pt-5">
                            <button onclick="saveExternalMerchantPhone('${merchantName.replace(/'/g, "\\'")}')" class="bg-slate-800 hover:bg-slate-900 text-white font-bold px-4 py-2 rounded-xl transition">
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
                                    ${externalShipments.length ? externalShipments.map(s => `
              <tr onclick="openShipmentDetailsModal('${s.waybill || s.id || s._id}')" class="hover:bg-slate-50 transition cursor-pointer">
                                            <td class="p-2 font-bold">${s.waybill || s.id || '-'}</td>
                                            <td class="p-2 text-slate-500">${s.date || s.createdAt || 'وقت سابق'}</td>
                                            <td class="p-2">${s.customer || s.clientName || '-'} (${s.city || '-'})</td>
                                            <td class="p-2 text-emerald-600 font-bold">${s.amount || s.total || 0} ج.م</td>
                                        </tr>
                                    `).join('') : `<tr><td colspan="4" class="text-center py-4 text-slate-400">لا توجد شحنات مسجلة</td></tr>`}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <!-- أزرار الإجراءات (تسجيل التاجر رسمياً أو الإغلاق) -->
                    <div class="flex justify-between items-center pt-3 border-t">
                        <button onclick="convertExternalMerchantToRegistered('${merchantName.replace(/'/g, "\\'")}')" class="bg-safira-600 hover:bg-safira-700 text-white font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-2 shadow-md">
                            <i class="fa-solid fa-user-plus"></i> تسجيل هذا التاجر في المنظومة رسمياً
                        </button>
                        <button onclick="document.getElementById('${modalId}').remove()" class="bg-slate-200 text-slate-700 font-bold px-4 py-2.5 rounded-xl transition">إغلاق</button>
                    </div>

                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);

    } else {
        const merchantObj = (appData.merchants || []).find(m => m.name === merchantName);
        if (merchantObj && typeof openMerchantProfile === 'function') {
            openMerchantProfile(merchantObj.id);
        }
    }
};

// دالة حفظ رقم هاتف التاجر الخارجي
window.saveExternalMerchantPhone = function(merchantName) {
    const phoneInput = document.getElementById('extMerchantPhoneInput');
    if (!phoneInput) return;
    const phoneVal = phoneInput.value.trim();
    localStorage.setItem(`ext_merchant_phone_${merchantName}`, phoneVal);
    showNotification(`تم حفظ رقم هاتف التاجر (${merchantName}) بنجاح`, "success");
};

// دالة تحويل التاجر الخارجي إلى تاجر مسجل رسمي في المنظومة
window.convertExternalMerchantToRegistered = function(merchantName) {
    const phoneInput = document.getElementById('extMerchantPhoneInput');
    const phoneVal = phoneInput ? phoneInput.value.trim() : '';

    if (!appData.merchants) appData.merchants = [];
    
    // التأكد إنه مش مسجل قبل كده
    if (appData.merchants.some(m => m.name === merchantName)) {
        showNotification("هذا التاجر مسجل بالفعل في المنظومة!", "error");
        return;
    }

    const newMerchant = {
        id: Date.now(),
        name: merchantName,
        phone: phoneVal || 'غير محدد',
        username: merchantName.replace(/\s+/g, '').toLowerCase()
    };

    appData.merchants.unshift(newMerchant);
    showNotification(`تم تحويل وتسجيل التاجر (${merchantName}) بنجاح!`, "success");

    // إغلاق المودال وتحديث الواجهة
    const modal = document.getElementById('externalMerchantModal');
    if (modal) modal.remove();
    
    if (typeof renderMerchantsSection === 'function') {
        renderMerchantsSection();
    }
};


// ===== نظام مرتجعات المخزن - كامل وجاهز =====
if (typeof window.appData === 'undefined') window.appData = { shipments: [], merchants: [], returnLogs: [] };
if (!appData.shipments) appData.shipments = [];
if (!appData.returnLogs) appData.returnLogs = [];
if (!appData.merchants) appData.merchants = [];

var RETURN_STATUSES = window.RETURN_STATUSES || ['رفض الاستلام','مرتجع','تهرب عند الوصول','تعذر الوصول'];
window.RETURN_STATUSES = RETURN_STATUSES;
var _currentReturnMerchant = null;
var _selectedReturnIds = new Set();


function getCurrentRole(){
  if (typeof currentUser !== 'undefined' && currentUser && currentUser.role) return currentUser.role;
  return localStorage.getItem('role') || 'owner';
}
function saveDataSafe(){
  if (typeof saveData === 'function') return saveData();
  if (typeof save === 'function') return save();
  if (typeof persist === 'function') return persist();
  try{ localStorage.setItem('appData', JSON.stringify(appData)); }catch(e){}
}

function isReturnStatus(s){
  if(RETURN_STATUSES.includes((s.status||'').trim())) return true;
  if((s.status||'').includes('مؤجل') || (s.status||'').includes('اجل')){
    var d = new Date(s.postponedAt || s.postponedDate || s.updatedAt || s.date || s.createdAt);
    if((Date.now() - d.getTime())/(1000*60*60*24) >= 7) return true;
  }
  return false;
}



function daysInWarehouse(s){
  var d = new Date(s.warehouseReceivedAt || s.warehouseApprovedAt || s.updatedAt || s.date || s.createdAt);
  return Math.max(0, Math.floor((Date.now()-d.getTime())/(1000*60*60*24)));
}
function renderWarehouseReturns(){
  var mf = document.getElementById('wrMerchantFilter');
  var cf = document.getElementById('wrCourierFilter');
  if(mf && mf.options.length<=1){ [...new Set((appData.shipments||[]).map(function(s){return s.merchant;}).filter(Boolean))].forEach(function(m){ mf.innerHTML += '<option>'+m+'</option>'; }); }
  if(cf && cf.options.length<=1){ [...new Set((appData.shipments||[]).map(function(s){return s.courier||s.courierName;}).filter(Boolean))].forEach(function(c){ cf.innerHTML += '<option>'+c+'</option>'; }); }
  var list = getWarehouseReturns();
  var el = document.getElementById('warehouseReturnsBody');
  if(!el) return;
  var tot = document.getElementById('wrTotal'); if(tot) tot.textContent = list.length;
  var codEl = document.getElementById('wrCod'); if(codEl) codEl.textContent = list.reduce(function(a,s){ return a+Number(s.cod||s.amount||0); },0);
el.innerHTML = list.map(function(s){
  var days = daysInWarehouse(s);
  var red = days>=3 ? 'text-red-600 font-bold bg-red-50 px-2 py-1 rounded' : 'text-slate-600';
  return '<tr class="border-b border-slate-100 hover:bg-slate-50">'
    + '<td class="p-3 font-bold">'+(s.code||s.id)+'</td>'
    + '<td class="p-3"><button class="text-blue-600 underline font-bold" onclick="openMerchantReturnsCard(\''+s.merchant+'\')">'+(s.merchant||'-')+'</button></td>'
    + '<td class="p-3">'+(s.customer||s.customerName)+' / '+(s.phone||s.customerPhone||'-')+' / '+(s.area||'')+' / '+(s.city||'')+'</td>'
    + '<td class="p-3">'+(s.courier||s.courierName||'-')+'</td>'
    + '<td class="p-3">'+s.status+' - '+(s.notes||s.note||'-')+'</td>'
    + '<td class="p-3 font-bold">'+(s.cod||s.amount||0)+'</td>'
    + '<td class="p-3"><span class="'+red+'">'+days+' يوم '+(days>=3?'⚠️':'')+'</span></td>'
    + '<td class="p-3">محاولة '+(s.attempt||1)+'</td>'
    + '<td class="p-3">'+(s.assignedToMerchant?'تم الاسناد ✅':'في المخزن')+'</td>'
    + '<td class="p-3 flex gap-1"><button onclick="openMerchantReturnsCard(\''+s.merchant+'\')" class="bg-blue-600 text-white px-2 py-1 rounded-lg text-xs">كارت التاجر</button>'
    + (canRenew(s) ? '<button onclick="renewShipment(\''+(s.code||s.id)+'\')" class="bg-green-600 text-white px-2 py-1 rounded-lg text-xs">اعادة تجديد</button>' : '<span class="text-[10px]">تجديد اونر فقط</span>')
    + '</td></tr>';
}).join('') || '<tr><td colspan="10" class="p-4 text-center text-slate-400">مفيش مرتجعات في المخزن</td></tr>';
    }

function openMerchantReturnsCard(merchant){
  _currentReturnMerchant = merchant;
  _selectedReturnIds = new Set();
  var list = (appData.shipments||[]).filter(function(s){ return s.merchant===merchant && isReturnStatus(s) && s.warehouseApproved && !s.assignedToMerchant; });
  document.getElementById('mrmTitle').textContent = 'كارت التاجر - '+merchant+' ('+list.length+' مرتجع)';
  document.getElementById('mrmBody').innerHTML = list.map(function(s){
    return '<tr><td><input type="checkbox" onchange="toggleReturnSelect(\''+(s.code||s.id)+'\',this.checked)"></td>'
    + '<td>'+(s.code||s.id)+'</td><td>'+(s.customer||s.customerName)+'</td><td>'+s.status+'</td>'
    + '<td>'+(s.cod||s.amount||0)+'</td><td>'+(s.shippingFee||s.mShip||0)+'</td>'
    + '<td>'+daysInWarehouse(s)+' يوم</td><td>محاولة '+(s.attempt||1)+'</td></tr>';
  }).join('');
  var logs = (appData.returnLogs||[]).filter(function(l){ return l.merchant===merchant; }).slice(-5).reverse();
  document.getElementById('mrmLog').innerHTML = logs.map(function(l){ return 'تم الاسناد بواسطة '+l.by+' - بتاريخ '+l.at+' - '+l.count+' شحنات - خصم '+l.total+' ج'; }).join('<br>') || 'مفيش اسناد سابق';
  updateReturnSummary();
  document.getElementById('merchantReturnsModal').classList.remove('hidden');
}
function closeMerchantReturnsModal(){ document.getElementById('merchantReturnsModal').classList.add('hidden'); }
function toggleReturnSelect(id,checked){ if(checked) _selectedReturnIds.add(id); else _selectedReturnIds.delete(id); updateReturnSummary(); }
function selectAllMerchantReturns(v){
  document.querySelectorAll('#mrmBody input[type=checkbox]').forEach(function(cb){ cb.checked=v; toggleReturnSelect(cb.closest('tr').children[1].textContent.trim(),v); });
}
function updateReturnSummary(){
  var list = (appData.shipments||[]).filter(function(s){ return _selectedReturnIds.has(s.code||s.id); });
  var cod = list.reduce(function(a,s){ return a+Number(s.cod||s.amount||0); },0);
  var ship = list.reduce(function(a,s){ return a+Number(s.shippingFee||s.mShip||0); },0);
  document.getElementById('mrmSummary').textContent = 'انت حددت '+list.length+' شحنات - هيتخصم '+cod+' COD + '+ship+' شحن = '+(cod+ship)+' من محفظة '+_currentReturnMerchant+' - متأكد؟';
}
function assignSelectedReturns(){
  if(_selectedReturnIds.size===0) return alert('حدد شحنة الاول');
  if(!confirm(document.getElementById('mrmSummary').textContent)) return;
  var by = getCurrentUserName();
  var total=0, count=0;
  (appData.shipments||[]).forEach(function(s){
    const sid = String(s.code || s.id || s._id || s.waybill || '').trim();
      if(_selectedReturnIds.has(sid)){
      if(s.assignedToMerchant) return;
      var deduct = Number(s.cod||s.amount||0) + Number(s.shippingFee||s.mShip||0);
      total+=deduct; count++;
      s.assignedToMerchant = true;
      s.assignedAt = new Date().toISOString().slice(0,10);
      s.assignedBy = by;
      s.returnId = s.returnId || ('RET-'+(s.code||s.id)+'-'+(s.attempt||1));
      var m = (appData.merchants||[]).find(function(x){ return x.name===s.merchant; });
      if(m) m.wallet = Number(m.wallet||0) - deduct;
    }
  });
  appData.returnLogs = appData.returnLogs||[];
  appData.returnLogs.push({merchant:_currentReturnMerchant, by:by, at:new Date().toLocaleString('ar-EG'), count:count, total:total});
  saveDataSafe(); renderWarehouseReturns(); closeMerchantReturnsModal();
  alert('تم اسناد '+count+' شحنة - اتخصم '+total+' من '+_currentReturnMerchant);
}
function canRenew(s){
  var role = getCurrentRole();
  if((s.attempt||1) >= 2 && role!=='owner') return false;
  return true;
}
function renewShipment(id){
const targetId = String(id || '').trim();
  var s = (appData.shipments||[]).find(function(x){
    return String(x.code || x.id || x._id || x.waybill || '').trim() === targetId;
  });
  if(!s) return;
  if(!canRenew(s)) return alert('التجديد بعد المحاولة التانية بصلاحية الاونر بس');
  if(!confirm('تجديد '+s.code+' - هتطلع تاني محاولة '+((s.attempt||1)+1)+' ؟')) return;
  s.attempt = (s.attempt||1)+1;
  s.status = 'جديد';
  s.warehouseApproved = false;
  s.assignedToMerchant = false;
  s.renewedAt = new Date().toISOString();
  s.renewedBy = getCurrentUserName();
  s.notes = (s.notes||'') + ' | تم التجديد محاولة '+s.attempt;
  saveDataSafe();
  if (typeof renderWarehouseReturns === 'function') renderWarehouseReturns();
  if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
  if (typeof renderWarehouseTables === 'function') renderWarehouseTables();
  alert('تم التجديد - '+s.code+' بقت محاولة '+s.attempt+' وحالتها جديد');
}
function openWarehouseShipmentsModal(){
 var list = typeof getWarehouseReturns === 'function' ? getWarehouseReturns() : [];
  var wsBody = document.getElementById('wsBody');
  var wsModal = document.getElementById('warehouseShipmentsModal');
  if (wsBody) {
    wsBody.innerHTML = '<table class="w-full text-sm"><thead><tr><th>كود</th><th>تاجر</th><th>عميل / رقم / منطقة / محافظة</th><th>مندوب</th><th>سبب</th><th>مبلغ</th><th>اكشن</th></tr></thead><tbody>'+list.map(function(s){ var sid = s.code || s.id || ''; return '<tr class="border-b"><td>'+sid+'</td><td>'+(s.merchant||'-')+'</td><td>'+(s.customer||s.customerName||'-')+' / '+(s.phone||s.customerPhone||'-')+' / '+(s.area||'')+' / '+(s.city||'')+'</td><td>'+(s.courier||s.courierName||'-')+'</td><td>'+(s.status||'-')+' - '+(s.notes||s.note||'')+'</td><td>'+(s.cod||s.amount||0)+'</td><td><button onclick="renewShipment(\''+sid+'\')" class="bg-green-600 text-white px-2 rounded">اعادة تجديد</button></td></tr>'; }).join('')+'</tbody></table>';
  }
  if (wsModal) wsModal.classList.remove('hidden');
}
function closeWarehouseShipmentsModal(){ document.getElementById('warehouseShipmentsModal').classList.add('hidden'); }





function getWarehouseReturnRuleStatuses() {
  const store = window.appData || (typeof appData !== 'undefined' ? appData : null);
  const rules = Array.isArray(store?.statusRules) ? store.statusRules : [];
  const matchedStatuses = new Set();

  rules.forEach(function (rule) {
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

function getWarehouseReturns() {
  const store = window.appData || (typeof appData !== 'undefined' ? appData : null);
  const allowedStatuses = typeof getWarehouseReturnRuleStatuses === 'function'
    ? getWarehouseReturnRuleStatuses()
    : new Set();

  var list = (store?.shipments || []).filter(function (s) {
    if (!s || s.isDeleted) return false;

    var currentStatus = String(s.status || '').trim();
    var matchesRuleStatus = allowedStatuses.has(currentStatus);

    var hasReturnFlag = Boolean(
      s.warehouseApproved ||
      s.returnAssignedToWarehouse ||
      s.warehouseReturnStatus === 'pending' ||
      s.warehouseReturnStatus === 'pending_admin_approval' ||
      s.warehouseReturnStatus === 'approved' ||
      s.warehouseReceived === true
    );

    return matchesRuleStatus && hasReturnFlag && !s.assignedToMerchant;
  });

  var q = ((document.getElementById('wrSearch')?.value || '')).toLowerCase();
  var mf = document.getElementById('wrMerchantFilter')?.value || '';
  var cf = document.getElementById('wrCourierFilter')?.value || '';
  var rf = document.getElementById('wrReasonFilter')?.value || '';

  if (mf) list = list.filter(function (s) { return s.merchant === mf; });
  if (cf) list = list.filter(function (s) { return (s.courier || s.courierName || '') === cf; });
  if (rf) list = list.filter(function (s) { return (s.status || '').includes(rf.replace('مؤجل 7 ايام', 'مؤجل')); });
  if (q) {
    list = list.filter(function (s) {
      return (((s.code || s.id || '') + ' ' + (s.customer || s.customerName || '') + ' ' + (s.phone || s.customerPhone || '') + ' ' + (s.merchant || '')).toLowerCase().includes(q));
    });
  }
  return list;
}


// ==========================================
// دالة موحدة لاعتماد استلام المرتجع في المخزن
// ==========================================
function approveWarehouseReturn(codeOrId) {
    const store = window.appData || (typeof appData !== 'undefined' ? appData : null);
    if (!store || !Array.isArray(store.shipments)) return;

    const targetKey = String(codeOrId ?? '').trim();
    if (!targetKey) return;

    const s = store.shipments.find(function (x) {
        return x && !x.isDeleted && String(x.code || x.id || '').trim() === targetKey;
    });
    if (!s) return;

    const nowIso = new Date().toISOString();

s.warehouseApproved = true;
s.warehouseReturnStatus = 'approved';
s.warehouseApprovedAt = nowIso;
s.warehouseReceivedAt = nowIso;
s.warehouseApprovedBy =
  typeof getCurrentUserName === 'function' ? getCurrentUserName() : 'المخزن';
s.status = 'في المخزن';

    if (typeof saveDataSafe === 'function') {
        saveDataSafe();
    } else if (typeof saveData === 'function') {
        saveData(store);
    }

    if (typeof renderWarehouseReturns === 'function') {
        renderWarehouseReturns();
    }
    if (typeof renderWarehouseReturnsTable === 'function') {
        renderWarehouseReturnsTable();
    }
}

window.approveWarehouseReturn = approveWarehouseReturn;

if (!window.__safiraWarehouseReturnsDomReady) {
    window.__safiraWarehouseReturnsDomReady = true;
    document.addEventListener('DOMContentLoaded', function () {
        if (typeof renderWarehouseReturns === 'function') {
            renderWarehouseReturns();
        }
    });
}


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
    localStorage.setItem(key, JSON.stringify(list));

    if (currentDeleteCategory === category) {
        renderSoftDeleteData();
    }
}

function switchDeleteTab(category) {
    currentDeleteCategory = category;

    // تحديث شكل الأزرار النشطة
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

    // تطبيق فلتر البحث المرن
    const searchInput = document.getElementById('softDeleteSearchInput');
    const searchQuery = searchInput ? searchInput.value.toLowerCase().trim() : '';

    if (searchQuery) {
        deletedItems = deletedItems.filter(item =>
            JSON.stringify(item).toLowerCase().includes(searchQuery)
        );
    }

    if (deletedItems.length === 0) {
        container.innerHTML = `<div class="col-span-full py-12 text-center text-slate-400 text-xs font-bold">لا توجد عناصر محذوفة في هذا القسم حالياً</div>`;
        return;
    }

    const catLabel = getCategoryArabicLabel(currentDeleteCategory);

    container.innerHTML = deletedItems.map((item, index) => {
        const safeId = String(item._id || item.id || item.code || index);
        const displayTitle = item.name || item.title || item.clientName || item.customer || item.desc || '---';
        const displayValue = item.amount ?? item.totalAmount ?? item.cost ?? item.type ?? '---';
        const displayAmountSuffix = (typeof item.amount !== 'undefined' || typeof item.totalAmount !== 'undefined') ? ' ج.م' : '';

        return `
        <div class="bg-white rounded-2xl p-4 border border-rose-200 shadow-sm space-y-3 relative overflow-hidden">
            <!-- شريط علوي يوضح نوع العنصر وكوده -->
            <div class="flex justify-between items-center border-b border-slate-100 pb-2">
                <span class="bg-rose-50 text-rose-700 px-2.5 py-1 rounded-lg text-[10px] font-black">
                    <i class="fa-solid fa-ban ml-1"></i> محذوف (${catLabel})
                </span>
                <span class="text-xs font-mono font-bold text-slate-600">الكود: ${item.code || item.id || item._id || '---'}</span>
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
                <div class="text-slate-600">➕ <strong>تاريخ الإضافة:</strong> ${item.createdAt || item.date || 'غير محدد'} | <strong>بواسطة:</strong> ${item.createdBy || item.addedBy || 'النظام'}</div>
                <div class="text-slate-600">🔄 <strong>آخر حالة / مسار:</strong> ${item.status || item.lastStatus || 'مسجل طبيعي'}</div>
            </div>

            <!-- تفاصيل الحذف (متى، ومَنْ، والسبب) -->
            <div class="bg-rose-50/50 p-2.5 rounded-xl border border-rose-100 text-[11px] space-y-1">
                <div class="font-bold text-rose-800 mb-1 flex items-center gap-1">
                    <i class="fa-solid fa-triangle-exclamation text-rose-600"></i> تفاصيل عملية الحذف:
                </div>
                <div class="text-rose-900">🗑️ <strong>تاريخ الحذف:</strong> ${item.deletedAt || '---'} | <strong>المسؤول:</strong> ${item.deletedBy || '---'}</div>
                <div class="text-rose-900">💬 <strong>سبب الحذف:</strong> <span class="italic font-bold">${item.deleteReason || 'لم يتم ذكر السبب'}</span></div>
            </div>

            <!-- أزرار الاسترجاع والحذف النهائي -->
            <div class="flex justify-end items-center gap-2 pt-2 border-t border-slate-100">
                <button type="button" onclick="restoreDeletedItem('${currentDeleteCategory}', '${safeId}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-sm">
                    <i class="fa-solid fa-rotate-left"></i> استعادة العنصر
                </button>
                <button type="button" onclick="permanentDeleteItem('${currentDeleteCategory}', '${safeId}')" class="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-sm">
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
        x => String(x._id || x.id || x.code) === String(itemId)
    );
    if (itemIndex === -1) return;

    const item = deletedList[itemIndex];

    // حماية الحذف النهائي بكلمة مرور الأونر إن وجدت
    const expectedPass = (window.appData && appData.ownerPassword) || localStorage.getItem('safira_owner_password');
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
        : 'https://safira-logistic.vercel.app/api';
    const apiBase = rawBase.replace(/\/+$/, '');
    const targetId = item._id || item.id;

    try {
        if (category === 'finance' && targetId) {
            const isExpense =
                item.type === 'expenses' ||
                item.type === 'expense' ||
                String(item.id || '').startsWith('EXP');
            const colType = isExpense ? 'expenses' : 'revenues';

            const res = await fetch(`${apiBase}/finance?id=${encodeURIComponent(targetId)}&type=${encodeURIComponent(colType)}`, {
                method: 'DELETE'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || data.success === false) {
                throw new Error(data.message || 'فشل الحذف النهائي من قاعدة البيانات');
            }
        }

        deletedList.splice(itemIndex, 1);
        localStorage.setItem(primaryKey, JSON.stringify(deletedList));

        if (typeof saveData === 'function' && window.appData) {
            saveData(appData);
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
        x => String(x._id || x.id || x.code) === String(itemId)
    );

    if (itemIndex > -1) {
        const restoredItem = deletedList.splice(itemIndex, 1)[0];
        delete restoredItem.deletedAt;
        delete restoredItem.deletedBy;
        delete restoredItem.deleteReason;
        delete restoredItem._archiveCategory;

        localStorage.setItem(primaryKey, JSON.stringify(deletedList));

        if (typeof appData === 'undefined' || !appData) {
            window.appData = {};
        }

        if (category === 'shipments') {
            if (!Array.isArray(appData.shipments)) appData.shipments = [];
            restoredItem.isDeleted = false;
            appData.shipments.unshift(restoredItem);
            if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
        } else if (category === 'merchants') {
            if (!Array.isArray(appData.merchants)) appData.merchants = [];
            appData.merchants.unshift(restoredItem);
            if (typeof renderMerchantsSection === 'function') renderMerchantsSection();
        } else if (category === 'couriers') {
            if (!Array.isArray(appData.couriers)) appData.couriers = [];
            appData.couriers.unshift(restoredItem);
            if (typeof renderCouriersSection === 'function') renderCouriersSection();
        } else if (category === 'finance') {
            const isExpense =
                restoredItem.type === 'expenses' ||
                restoredItem.type === 'expense' ||
                String(restoredItem.id || '').startsWith('EXP');

            const targetArray = isExpense
                ? (Array.isArray(appData.expenses) ? appData.expenses : (appData.expenses = []))
                : (Array.isArray(appData.incomes) ? appData.incomes : (appData.incomes = []));

            const existsAlready = targetArray.some(
                x => String((x && (x._id || x.id)) || '') === String((restoredItem && (restoredItem._id || restoredItem.id)) || '')
            );
            if (!existsAlready) {
                targetArray.unshift(restoredItem);
            }

            if (typeof renderFinancePage === 'function') renderFinancePage();
        }

        if (typeof saveData === 'function') saveData(appData);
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

async function approveMerchantRequest(id, merchantName, merchantPhone) {
    try {
        // 1. جلب اختيار نوع الشحن من الواجهة (لو موجود في صفحة الاعتماد)
        const shippingTypeSelect = document.getElementById(`shippingType-${id}`) || document.getElementById('merchantShippingType');
        const shippingType = shippingTypeSelect ? shippingTypeSelect.value : 'inclusive';

        const res = await fetch(`${API_BASE_URL}/merchant-requests`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                requestId: id, 
                action: 'approve',
                shippingType: shippingType // إرسال نوع الشحن المختار مع طلب الاعتماد
            })
        });

        if (res.ok) {
            showNotification("تم قبول التاجر بنجاح ☁️", "success");
            
            if (merchantPhone) {
                const formattedPhone = merchantPhone.startsWith('0') ? '2' + merchantPhone : '20' + merchantPhone.replace(/^0+/, '');
                const welcomeMsg = `مرحباً بك يا ${merchantName || 'عزيزنا التاجر'} في سفيرة للشحن 🎉 تم قبول واعتماد حسابك بنجاح.`;
                window.open(`https://wa.me/${formattedPhone}?text=${encodeURIComponent(welcomeMsg)}`, '_blank');
            }
            
            // تحديث البيانات من السحاب فوراً
            loadCloudData();
        } else {
            showNotification("فشل التنفيذ", "error");
        }
    } catch (e) {
        console.error("Approval error:", e);
        showNotification("خطأ في الاتصال بالسيرفر", "error");
    }
}




async function rejectMerchantRequest(id, merchantName) {
    if (!confirm(`هل أنت متأكد من رغبتك في رفض طلب التاجر (${merchantName || 'بدون اسم'})؟`)) return;

    try {
        const res = await fetch(`${API_BASE_URL}/merchant-requests`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ requestId: id, action: 'reject' })
        });

        if (res.ok) {
            showNotification("تم رفض طلب التاجر بنجاح ❌", "success");
            loadCloudData(); // تحديث الجدول
        } else {
            showNotification("فشل تنفيذ عملية الرفض", "error");
        }
    } catch (e) {
        console.error("Rejection error:", e);
        showNotification("خطأ في الاتصال بالسيرفر", "error");
    }
}

// ربط الدالة بالنافذة العامة
window.rejectMerchantRequest = rejectMerchantRequest;


function openRejectMerchantModal(id) {
    const input = document.getElementById('rejectMerchantId');
    if (input) input.value = id;
    document.getElementById('rejectMerchantModal')?.classList.remove('hidden');
}

function closeRejectMerchantModal() {
    document.getElementById('rejectMerchantModal')?.classList.add('hidden');
}

// دالة شاملة لحفظ أو تحديث بيانات التاجر مع نوع الشحن
function handleMerchantsSubmit(event) {
    if (event) event.preventDefault();

    const nameInput = document.getElementById('merchantName');
    const phoneInput = document.getElementById('merchantPhone');
    const usernameInput = document.getElementById('merchantUsername');
    const shippingTypeSelect = document.getElementById('merchantShippingType');

    if (!nameInput || !phoneInput) return;

    const merchantData = {
        name: nameInput.value.trim(),
        phone: phoneInput.value.trim(),
        username: usernameInput ? usernameInput.value.trim() : nameInput.value.trim(),
        shippingType: shippingTypeSelect ? shippingTypeSelect.value : 'inclusive' // شامل أو غير شامل الشحن
    };

    // التحقق من وجود مصفوفة التجار وإضافة أو تحديث التاجر
    if (typeof appData !== 'undefined') {
        if (!appData.merchants) appData.merchants = [];
        
        // لو التاجر موجود مسبقاً بنحدثه، لو مش موجود بنضيفه
        const existingIndex = appData.merchants.findIndex(m => m.name === merchantData.name || m.username === merchantData.username);
        if (existingIndex >= 0) {
            appData.merchants[existingIndex] = { ...appData.merchants[existingIndex], ...merchantData };
        } else {
            appData.merchants.push(merchantData);
        }
    }

    // إغلاق النافذة المنسدلة بعد الحفظ
    const modal = document.getElementById('addMerchantModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }

    // إرسال البيانات للسيرفر لو متوفر
    if (typeof API_BASE !== 'undefined') {
        fetch(`${API_BASE}/merchants`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(merchantData)
        }).catch(err => console.log("Merchant sync note:", err));
    }

    alert('تم حفظ بيانات التاجر ونوع الشحن بنجاح');
    
    // إعادة رسم الجداول لتطبيق التغييرات
    if (typeof renderMerchantTable === 'function') renderMerchantTable();
}

// ربط الدالة بالحدث العام
window.handleMerchantsSubmit = handleMerchantsSubmit;



async function handleMerchantSubmit(event) {
    event.preventDefault();
    const name = document.getElementById('merchantName').value;
    const phone = document.getElementById('merchantPhone').value;
    const username = document.getElementById('merchantUsername').value;
    const pass = document.getElementById('merchantPassword').value;

    const newMerchant = { id: Date.now(), name, phone, username };
    if (!appData.merchants) appData.merchants = [];
    appData.merchants.unshift(newMerchant);

    closeAddMerchantModal();
    renderMerchantsSection();
    showNotification("تم إضافة التاجر محلياً، جاري المزامنة...", "success");

    try {
        const res = await fetch(`${API_BASE_URL}/merchants`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, phone, username, pass })
        });
        if (res.ok) {
            showNotification("تم الحفظ السحابي للتاجر بنجاح ☁️🚀", "success");
            loadCloudData();
        } else {
            showNotification("فشل الحفظ على السيرفر", "error");
        }
    } catch (err) {
        showNotification("خطأ في الاتصال بالباك إند", "error");
    }
}

function openMerchantProfile(merchantId) {
    currentSelectedMerchantId = merchantId;
    const merchants = (appData.users && appData.users.merchants) ? appData.users.merchants : (appData.merchants || []);
    const merchant = merchants.find(m => String(m.id) === String(merchantId) || String(m.username) === String(merchantId) || String(m.storeName) === String(merchantId) || String(m.name) === String(merchantId));

    const storeName = merchant?.storeName || merchant?.name || merchantId;
    const phone = merchant?.phone || 'غير مسجل';
    
    const nameEl = document.getElementById('modalMerchantName');
    const subEl = document.getElementById('modalMerchantSubDetails');
    if (nameEl) nameEl.innerText = `متجر / ${storeName}`;
    if (subEl) subEl.innerText = `صاحب المتجر: ${merchant?.name || storeName} | هاتف: ${phone}`;

    const modal = document.getElementById('merchantProfileModal');
    if (modal) {
        document.body.appendChild(modal);
        modal.classList.remove('hidden');
        modal.style.setProperty('display', 'flex', 'important');
        modal.style.setProperty('z-index', '999999', 'important');
    }
    filterSelectedMerchantData();
}

function closeMerchantProfileModal() {
    const modal = document.getElementById('merchantProfileModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
    currentSelectedMerchantId = null;
}

function filterSelectedMerchantData() {
    if (!currentSelectedMerchantId) return;

    const dateFrom = document.getElementById('merchantFilterDateFrom')?.value || '';
    const dateTo = document.getElementById('merchantFilterDateTo')?.value || '';
    const statusFilter = document.getElementById('merchantFilterStatus')?.value || '';

    const allShipments = appData.shipments || [];
    let merchantShipments = allShipments.filter(sh => sh.merchantId === currentSelectedMerchantId || sh.merchant === currentSelectedMerchantId);

    merchantShipments = merchantShipments.filter(sh => {
        let matchDate = true;
        const itemDate = (sh.createdAt || sh.date || '').split('T')[0];
        if (dateFrom && itemDate < dateFrom) matchDate = false;
        if (dateTo && itemDate > dateTo) matchDate = false;
        let matchStatus = !statusFilter || sh.status === statusFilter;
        return matchDate && matchStatus;
    });

    const totalCount = merchantShipments.length;
    const totalDues = merchantShipments.filter(s => s.status === 'تم التسليم').reduce((sum, s) => sum + (parseFloat(s.amount || s.cost) - (parseFloat(s.merchantShipping || s.mShip) || 0)), 0);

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

    tbody.innerHTML = merchantShipments.map(sh => `
        <tr class="hover:bg-slate-50">
            <td class="p-3 font-bold text-slate-800">#${sh.trackingNumber || sh.id}</td>
            <td class="p-3">${sh.recipientName || sh.customer || 'عميل'}</td>
            <td class="p-3 font-bold text-slate-800">${sh.amount || sh.cost} ج.م</td>
            <td class="p-3 text-slate-500">${sh.mShip || 0} ج.م</td>
            <td class="p-3 font-black text-emerald-600">${(sh.amount || sh.cost) - (sh.mShip || 0)} ج.م</td>
            <td class="p-3"><span class="px-2 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">${sh.status || 'قيد التسليم'}</span></td>
            <td class="p-3 text-slate-500 text-[11px]">${sh.addedBy || 'الأنور'}</td>
        </tr>
    `).join('');
}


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

// 4. ربط الشحنة بكارت الذاكرة الخاص بالتاجر وتتبعها داخل مصفوفة shipments
function recordMerchantShipmentToMemory(shipmentData) {
    const merchantName = shipmentData.merchant || shipmentData.merchantName || getSelectedMerchantName() || "تاجر غير مسجل";

    if (typeof appData === 'undefined') window.appData = {};
    if (!appData.virtualMerchantsCards) {
        appData.virtualMerchantsCards = {};
    }

    // إنشاء كارت التاجر في الذاكرة لو مش موجود
    if (!appData.virtualMerchantsCards[merchantName]) {
        appData.virtualMerchantsCards[merchantName] = {
            name: merchantName,
            createdAt: new Date().toISOString(),
            shipments: [] // مصفوفة الشحنات الخاصة بالتاجر
        };
    }

    // إضافة الشحنة لكارت التاجر بالتاريخ والبيانات
    appData.virtualMerchantsCards[merchantName].shipments.push({
        ...shipmentData,
        dateAdded: new Date().toLocaleString()
    });

    // التأكد من وجود مصفوفة shipments العامة في النظام وتحديثها
    if (!appData.shipments) appData.shipments = [];
}

// ==========================================
// دالة جلب وعرض المناديب وتعبئة قوائم التوزيع
// ==========================================
async function loadCouriersTable() {
    try {
        const response = await fetch(`${API_BASE_URL}/couriers`);
        if (!response.ok) return;
        const couriers = await response.json();

        appData.couriers = couriers;
        if (appData.users) appData.users.couriers = couriers;

        // 1. تحديث جدول المناديب (في صفحة إدارة المناديب)
        const tbody = document.querySelector('#couriersTableBody') || document.querySelector('#couriers-table');
        if (tbody) {
            tbody.innerHTML = couriers.map((c, index) => `
                <tr class="border-b hover:bg-slate-50">
                    <td class="p-3">${index + 1}</td>
                    <td class="p-3 font-bold">${c.name || 'مندوب'}</td>
                    <td class="p-3">${c.phone || ''}</td>
                    <td class="p-3">${c.zone || c.city || 'عام'}</td>
                    <td class="p-3 text-center">
                        <button class="text-rose-600 hover:text-rose-800 font-bold" onclick="deleteCourier('${c._id || c.id}')"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `).join('') || `<tr><td colspan="5" class="text-center py-4 text-slate-400">لا توجد مناديب مسجلين</td></tr>`;
        }

        // 2. تحديث قائمة اختيار المناديب في لوحة التوزيع اللوجستي (Dropdown)
        const courierSelects = document.querySelectorAll('#courierSelectBox, select[name="courier"], .courier-dropdown-select');
        courierSelects.forEach(selectBox => {
            const currentValue = selectBox.value;
            selectBox.innerHTML = '<option value="">اختر المندوب للتحويل الجماعي...</option>';
            couriers.forEach(c => {
                const courierName = c.name || c.username || 'مندوب';
                selectBox.innerHTML += `<option value="${courierName}">${courierName} (${c.phone || ''})</option>`;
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

    try {
        const res = await fetch(`${API_BASE}/couriers`);
        let couriers = [];
        if (res.ok) {
            couriers = await res.json();
        } else {
            couriers = (appData.users && appData.users.couriers) ? appData.users.couriers : (appData.couriers || []);
        }

        if (couriers.length === 0) {
            container.innerHTML = `<div class="col-span-full p-6 text-center text-slate-400">لا توجد مناديب مسجلين حالياً</div>`;
            return;
        }

        container.innerHTML = couriers.map(c => {
            const isCairo = c.type === 'cairo' || !c.city;
            const badgeText = isCairo ? 'مندوب القاهرة الكبرى' : `مندوب محافظة: ${c.city || c.zone || 'محدد'}`;
            const badgeColor = isCairo ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700';

            return `
                <div onclick="openCourierProfile('${c.id || c.username || c.name}')" class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3 cursor-pointer hover:shadow-md transition">
                    <div class="flex justify-between items-start">
                        <div class="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-lg"><i class="fa-solid fa-motorcycle"></i></div>
                        <span class="${badgeColor} text-[10px] font-bold px-2 py-0.5 rounded-full">${badgeText}</span>
                    </div>
                    <div>
                        <div class="font-bold text-slate-900 text-sm">${c.name}</div>
                        <p class="text-xs text-slate-500 font-mono mt-0.5">الهاتف: ${c.phone} | المنطقة: ${c.zone || c.area || 'عام'}</p>
                    </div>
                </div>
            `;
        }).join('');
    } catch (err) {
        container.innerHTML = `<div class="col-span-full p-6 text-center text-red-400">حدث خطأ أثناء تحميل المناديب</div>`;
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
        showNotification("يرجى إدخال اسم المندوب ورقم الهاتف على الأقل", "error");
        return;
    }

    const newCourier = { id: Date.now(), name, phone, password, type, zone: selectedZone, status: 'متاح' };
    if (!appData.couriers) appData.couriers = [];
    appData.couriers.unshift(newCourier);

    closeAddCourierModal();
    if (typeof renderCouriersSection === 'function') renderCouriersSection();

    showNotification("تم إضافة المندوب محلياً، جاري فتح رسالة الواتساب...", "info");

    const formattedPhone = phone.startsWith('0') ? '2' + phone : '20' + phone.replace(/^0+/, '');
    const resetPassLink = `https://moamen0996.github.io/safira-courier-frontend/reset-password.html?phone=${phone}`;
    const courierMsg = `أهلاً بك يا ${name} كمندوب ميداني في شركة سفيرة للخدمات اللوجستية والشحن 🛵\nرابط تفعيل حسابك:\n${resetPassLink}`;
    window.open(`https://wa.me/${formattedPhone}?text=${encodeURIComponent(courierMsg)}`, '_blank');

    try {
        const response = await fetch(`${API_BASE}/couriers`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, phone, password, type, zone: selectedZone, status: 'متاح' })
        });
        const result = await response.json();
        if (response.ok && result.success) {
            showNotification("تم مزامنة المندوب سحابياً بنجاح ☁️🚀", "success");
            loadCloudData();
        } else {
            showNotification(result.message || "فشل الحفظ على السيرفر", "error");
        }
    } catch (err) {
        showNotification("خطأ في الاتصال بالباك إند أثناء المزامنة", "error");
    }
}

function openCourierProfile(courierId) {
    currentSelectedCourierId = courierId;
    const modal = document.getElementById('courierProfileModal');
    if (modal) {
        document.body.appendChild(modal);
        modal.classList.remove('hidden');
        modal.style.setProperty('display', 'flex', 'important');
        modal.style.setProperty('z-index', '999999', 'important');
    }

    const couriers = (appData.users && appData.users.couriers) ? appData.users.couriers : (appData.couriers || []);
    let courier = couriers.find(c => String(c.id) === String(courierId) || String(c._id) === String(courierId) || String(c.username) === String(courierId) || String(c.name) === String(courierId));

    if (courier) {
        const nameEl = document.getElementById('modalCourierName');
        const detailsEl = document.getElementById('modalCouriersSubDetails');
        if (nameEl) nameEl.innerText = courier.name;
        if (detailsEl) detailsEl.innerText = `هاتف: ${courier.phone} | المنطقة: ${courier.zone || courier.area || 'عام'}`;
        filterSelectedCourierData();
    }
}

function closeCourierProfileModal() {
    const modal = document.getElementById('courierProfileModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
    currentSelectedCourierId = null;
}

function filterSelectedCourierData() {
    if (!currentSelectedCourierId) return;

    const dateFrom = document.getElementById('courierFilterDateFrom')?.value || '';
    const dateTo = document.getElementById('courierFilterDateTo')?.value || '';
    const statusFilter = document.getElementById('courierFilterStatus')?.value || '';

    const allShipments = appData.shipments || [];
    let courierShipments = allShipments.filter(sh => sh.courierId === currentSelectedCourierId || sh.courier === currentSelectedCourierId);

    courierShipments = courierShipments.filter(sh => {
        let matchDate = true;
        const itemDate = (sh.createdAt || sh.date || '').split('T')[0];
        if (dateFrom && itemDate < dateFrom) matchDate = false;
        if (dateTo && itemDate > dateTo) matchDate = false;
        let matchStatus = !statusFilter || sh.status === statusFilter;
        return matchDate && matchStatus;
    });

    const totalCount = courierShipments.length;
    const deliveredCount = courierShipments.filter(s => s.status === 'تم التسليم').length;
    const returnedCount = courierShipments.filter(s => s.status === 'مرتجع').length;
    const collectedMoney = courierShipments.filter(s => s.status === 'تم التسليم').reduce((sum, s) => sum + (parseFloat(s.amount || s.cost) || 0), 0);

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

    tbody.innerHTML = courierShipments.map(sh => `
        <tr class="hover:bg-slate-50">
            <td class="p-3 font-bold text-slate-800">#${sh.trackingNumber || sh.id}</td>
            <td class="p-3">${sh.merchant || 'غير محدد'}</td>
            <td class="p-3">${sh.recipientName || sh.customer || 'عميل'}</td>
            <td class="p-3 font-black text-slate-800">${sh.amount || sh.cost} ج.م</td>
            <td class="p-3"><span class="px-2 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">${sh.status || 'قيد التسليم'}</span></td>
            <td class="p-3 text-slate-500 text-[11px]">${sh.addedBy || 'الأنور'}</td>
        </tr>
    `).join('');
}

// --- دالة موحدة لفتح الخرائط وتتبع المواقع بدقة ---
window.openOrderLocationOnMap = window.openOrderLocationOnMap || function(lat, lng, address, governorate, city, mapType) {
    const query = encodeURIComponent(address || city || governorate || "Egypt");
    let url = "";
    if (mapType === 'apple') {
        url = `https://maps.apple.com/?q=${query}`;
    } else {
        url = `https://www.google.com/maps/search/?api=1&query=${query}`;
    }
    window.open(url, '_blank');
};

window.openCourierMap = window.openCourierMap || function(lat, lng, name, mapType) {
    const query = encodeURIComponent(name || "Courier Location");
    let url = mapType === 'apple' ? `https://maps.apple.com/?q=${query}` : `https://www.google.com/maps/search/?api=1&query=${query}`;
    window.open(url, '_blank');
};

window.openCourierMapModal = window.openCourierMapModal || function() {
    document.getElementById('courierMapModal')?.classList.remove('hidden');
};

// ==========================================
// 10. الإدارة المالية والخزينة والمصروفات
// ==========================================
function renderCourierFinancialTables() {
    if (typeof appData === 'undefined') window.appData = {};
    if (!appData.payoutRequests) appData.payoutRequests = [];
    if (!appData.settlementRequests) appData.settlementRequests = [];

    const payoutBody = document.getElementById('courierPayoutRequestsBody');
    if (payoutBody) {
        payoutBody.innerHTML = appData.payoutRequests.map(item => `
            <tr class="border-b hover:bg-slate-50">
                <td class="p-2.5 font-bold text-slate-800">${item.courierName || ''}</td>
                <td class="p-2.5 font-bold font-mono text-amber-600">${item.amount || 0} ج.م</td>
                <td class="p-2.5"><span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-700">${item.status || 'معلق'}</span></td>
                <td class="p-2.5"><button onclick="approvePayout('${item.id}')" class="bg-emerald-600 text-white px-2.5 py-1 rounded-lg text-[10px]">اعتماد</button></td>
            </tr>
        `).join('') || `<tr><td colspan="4" class="p-3 text-center text-slate-400">لا توجد طلبات مستحقات</td></tr>`;
    }

    const settlementBody = document.getElementById('courierSettlementRequestsBody');
    if (settlementBody) {
        settlementBody.innerHTML = appData.settlementRequests.map(item => `
            <tr class="border-b hover:bg-slate-50">
                <td class="p-2.5 font-bold text-slate-800">${item.courierName || ''} (${item.city || ''})</td>
                <td class="p-2.5 font-bold font-mono text-indigo-600">${item.netAmount || 0} ج.م</td>
                <td class="p-2.5"><span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 text-indigo-700">${item.status || 'معلق'}</span></td>
                <td class="p-2.5"><button onclick="approveSettlement('${item.id}')" class="bg-indigo-600 text-white px-2.5 py-1 rounded-lg text-[10px]">اعتماد</button></td>
            </tr>
        `).join('') || `<tr><td colspan="4" class="p-3 text-center text-slate-400">لا توجد طلبات تسوية</td></tr>`;
    }
}

window.approvePayout = async function(id) {
    const req = appData.payoutRequests.find(r => r.id === id);
    if (req) {
        req.status = 'تم الصرف';
        if (!appData.expenses) appData.expenses = [];
        
        const newExpense = {
            id: `EXP-${Date.now()}`,
            title: `صرف مستحقات المندوب (${req.courierName})`,
            amount: req.amount,
            person: req.courierName,
            date: new Date().toISOString().split('T')[0],
            type: 'تشغيلي'
        };
        
        appData.expenses.unshift(newExpense);
        
        // ☁️ الحفظ الفوري في سحابة MongoDB عبر الـ API المركزي
        try {
            const apiBase = typeof API_BASE_URL !== 'undefined' ? API_BASE_URL : '/api';
            await fetch(`${apiBase}/finance`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'expenses', ...newExpense })
            });
        } catch (e) {
            console.error("Cloud sync error:", e);
        }

        renderCourierFinancialTables();
        renderFinancePage();
        showNotification("تم اعتماد الصرف بنجاح", "success");
    }
};

window.approveSettlement = async function(id) {
    const req = appData.settlementRequests.find(r => r.id === id);
    if (req) {
        req.status = 'تم التسوية';
        if (!appData.incomes) appData.incomes = [];
        
        const newIncome = {
            id: `REV-${Date.now()}`,
            title: `تسوية حساب توريد - ${req.city} - ${req.courierName}`,
            amount: req.netAmount,
            category: 'تسوية قادِم',
            date: new Date().toISOString().split('T')[0]
        };
        
        appData.incomes.unshift(newIncome);
        
        // ☁️ الحفظ الفوري في سحابة MongoDB عبر الـ API المركزي
        try {
            const apiBase = typeof API_BASE_URL !== 'undefined' ? API_BASE_URL : '/api';
            await fetch(`${apiBase}/finance`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'revenues', ...newIncome })
            });
        } catch (e) {
            console.error("Cloud sync error:", e);
        }

        renderCourierFinancialTables();
        renderFinancePage();
        showNotification("تم اعتماد التسوية وإيداع المبلغ", "success");
    }
};


async function renderFinancePage() {
    if (typeof ensureAppDataStructure === 'function') {
        ensureAppDataStructure();
    }

const filterSoftDeletedFinance = () => {
        if (typeof getSoftDeletedFinanceIds !== 'function') return;
        const deletedIds = getSoftDeletedFinanceIds();
        appData.incomes = (Array.isArray(appData.incomes) ? appData.incomes : []).filter(
            item => !deletedIds.has(String((item && item._id) || '')) && !deletedIds.has(String((item && item.id) || ''))
        );
        appData.expenses = (Array.isArray(appData.expenses) ? appData.expenses : []).filter(
            item => !deletedIds.has(String((item && item._id) || '')) && !deletedIds.has(String((item && item.id) || ''))
        );
    };

    filterSoftDeletedFinance();
    
    const rawBase = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
        ? API_BASE_URL
        : 'https://safira-logistic.vercel.app/api';
    const apiBase = rawBase.replace(/\/+$/, '');

    try {
        const res = await fetch(`${apiBase}/finance`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store'
        });

        if (res.ok) {
            const payload = await res.json();
            // دعم أكثر من شكل محتمل لرد الـ API (مصفوفة مباشرة أو كائن بداخله incomes/expenses أو items/data)
            const list = Array.isArray(payload)
                ? payload
                : (Array.isArray(payload.items) ? payload.items : (Array.isArray(payload.data) ? payload.data : null));

            if (list) {
                appData.incomes = list.filter(i => i.type === 'revenues' || i.type === 'income');
                appData.expenses = list.filter(i => i.type === 'expenses' || i.type === 'expense');
            } else {
                if (Array.isArray(payload.incomes)) appData.incomes = payload.incomes;
                else if (Array.isArray(payload.revenues)) appData.incomes = payload.revenues;

                if (Array.isArray(payload.expenses)) appData.expenses = payload.expenses;
            }
        }
    } catch (err) {
        console.error('Failed to load finance data:', err);
    }

    const incomeBody = document.getElementById('incomeTableBody');
    let totalIn = 0;
    if (incomeBody) {
        incomeBody.innerHTML = (appData.incomes || []).map(item => {
            const amt = parseFloat(item.amount) || 0;
            totalIn += amt;
            const itemId = item._id || item.id || '';
            const itemDate = item.date || (item.createdAt ? new Date(item.createdAt).toLocaleDateString('ar-EG') : '-');
            return `
                <tr class="border-b hover:bg-slate-50 transition">
                    <td class="p-3 font-bold text-slate-900">${item.title || '-'}</td>
                    <td class="p-3 font-mono font-bold text-emerald-600">+${amt} ج.م</td>
                    <td class="p-3"><span class="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md">${item.category || 'إيراد'}</span></td>
                    <td class="p-3 text-slate-500">${itemDate}</td>
                    <td class="p-3"><button onclick="deleteIncome('${itemId}')" class="text-rose-500 hover:text-rose-700"><i class="fa-solid fa-trash"></i></button></td>
                </tr>
            `;
        }).join('') || `<tr><td colspan="5" class="p-4 text-center text-slate-400">لا توجد إيرادات مسجلة</td></tr>`;
    }

    const expenseBody = document.getElementById('expenseTableBody');
    let totalOut = 0;
    if (expenseBody) {
        expenseBody.innerHTML = (appData.expenses || []).map(item => {
            const amt = parseFloat(item.amount) || 0;
            totalOut += amt;
            const itemId = item._id || item.id || '';
            const itemDate = item.date || (item.createdAt ? new Date(item.createdAt).toLocaleDateString('ar-EG') : '-');
            return `
                <tr class="border-b hover:bg-slate-50 transition">
                    <td class="p-3 font-bold text-slate-900">${item.title || item.desc || '-'}</td>
                    <td class="p-3 font-mono font-bold text-rose-600">-${amt} ج.م</td>
                    <td class="p-3 text-slate-600">${item.person || item.type || 'تشغيلي'}</td>
                    <td class="p-3 text-slate-500">${itemDate}</td>
                    <td class="p-3"><button onclick="deleteExpense('${itemId}')" class="text-rose-500 hover:text-rose-700"><i class="fa-solid fa-trash"></i></button></td>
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
}
function openAddIncomeModal() {
    const modal = document.getElementById('addIncomeModal');
    if (modal) {
        document.body.appendChild(modal);
        modal.classList.remove('hidden');
        modal.style.setProperty('display', 'flex', 'important');
    }
}
function closeAddIncomeModal() {
    const modal = document.getElementById('addIncomeModal');
    if (modal) { modal.classList.add('hidden'); modal.style.display = 'none'; }
}

function openAddExpenseModal() {
    const modal = document.getElementById('addExpenseModal');
    if (modal) {
        document.body.appendChild(modal);
        modal.classList.remove('hidden');
        modal.style.setProperty('display', 'flex', 'important');
    }
}
function closeAddExpenseModal() {
    const modal = document.getElementById('addExpenseModal');
    if (modal) { modal.classList.add('hidden'); modal.style.display = 'none'; }
}

async function deleteIncome(id, reason = 'تم حذف الإيراد من سجل الخزينة') {
    if (!id) return;
    window.appData = window.appData || {};
    appData.incomes = Array.isArray(appData.incomes) ? appData.incomes : [];

    const targetIndex = appData.incomes.findIndex(
        i => String(i._id || i.id) === String(id)
    );
    if (targetIndex === -1) return;

    const removedItem = {
        ...appData.incomes[targetIndex],
        type: appData.incomes[targetIndex].type || 'revenues'
    };

    if (typeof recordSoftDelete === 'function') {
        recordSoftDelete('finance', removedItem, reason);
    }

    appData.incomes.splice(targetIndex, 1);

    if (typeof saveData === 'function') {
        saveData(appData);
    }

    if (typeof renderFinancePage === 'function') {
        renderFinancePage();
    }

    if (typeof renderSoftDeleteData === 'function') {
        renderSoftDeleteData();
    }

    if (typeof showNotification === 'function') {
        showNotification("تم نقل الإيراد إلى سجل المحذوفات الناعمة", "success");
    }

    try {
        const rawBase = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
            ? API_BASE_URL
            : 'https://safira-logistic.vercel.app/api';
        const apiBase = rawBase.replace(/\/+$/, '');
        const targetId = removedItem._id || removedItem.id;
        if (targetId) {
            await fetch(`${apiBase}/finance?id=${encodeURIComponent(targetId)}&type=revenues`, {
                method: 'DELETE'
            }).catch(() => null);
        }
    } catch (e) {
        console.log('Cloud finance delete note:', e);
    }
}

async function deleteExpense(id, reason = 'تم حذف المصروف من سجل الخزينة') {
    if (!id) return;
    window.appData = window.appData || {};
    appData.expenses = Array.isArray(appData.expenses) ? appData.expenses : [];

    const targetIndex = appData.expenses.findIndex(
        e => String(e._id || e.id) === String(id)
    );
    if (targetIndex === -1) return;

    const removedItem = {
        ...appData.expenses[targetIndex],
        type: appData.expenses[targetIndex].type || 'expenses'
    };

    if (typeof recordSoftDelete === 'function') {
        recordSoftDelete('finance', removedItem, reason);
    }

    appData.expenses.splice(targetIndex, 1);

    if (typeof saveData === 'function') {
        saveData(appData);
    }

    if (typeof renderFinancePage === 'function') {
        renderFinancePage();
    }

    if (typeof renderSoftDeleteData === 'function') {
        renderSoftDeleteData();
    }

    if (typeof showNotification === 'function') {
        showNotification("تم نقل المصروف إلى سجل المحذوفات الناعمة", "success");
    }

    try {
        const rawBase = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
            ? API_BASE_URL
            : 'https://safira-logistic.vercel.app/api';
        const apiBase = rawBase.replace(/\/+$/, '');
        const targetId = removedItem._id || removedItem.id;
        if (targetId) {
            await fetch(`${apiBase}/finance?id=${encodeURIComponent(targetId)}&type=expenses`, {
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
    try {
        const raw = localStorage.getItem('safira_deleted_finance') || '[]';
        const list = JSON.parse(raw);
        if (!Array.isArray(list)) return new Set();
        return new Set(
            list.flatMap(item => [item && item._id, item && item.id].filter(Boolean).map(String))
        );
    } catch {
        return new Set();
    }
}

// ==========================================
// 2. دالة حفظ الإيرادات والمصروفات الموحدة بدون Refresh
// ==========================================
async function handleSaveTransaction(event) {
    if (event) event.preventDefault(); // منع إعادة تحميل الصفحة نهائياً

    // محاولة جلب الحقول بتسميات مختلفة لضمان العمل مع أي نموذج
    const typeInput = document.getElementById('transactionType') || document.getElementById('incomeType') || document.getElementById('expenseType');
    const amountInput = document.getElementById('transactionAmount') || document.getElementById('incomeAmount') || document.getElementById('expenseAmount');
    const descInput = document.getElementById('transactionDesc') || document.getElementById('incomeDesc') || document.getElementById('expenseDesc') || document.getElementById('expenseNote');
    const dateInput = document.getElementById('transactionDate') || document.getElementById('incomeDate') || document.getElementById('expenseDate');

    const type = typeInput ? typeInput.value : 'مقبوضات';
    const amount = parseFloat(amountInput ? amountInput.value : 0) || 0;
    const description = descInput ? descInput.value : '';
    const date = dateInput ? dateInput.value : new Date().toISOString().split('T')[0];

    if (amount <= 0) {
        showNotification("يرجى إدخال مبلغ صحيح", "error");
        return;
    }

    if (!appData.transactions) appData.transactions = [];

    const newTx = {
        id: 'TX-' + Date.now(),
        type,
        amount,
        description,
        date
    };

    appData.transactions.unshift(newTx);

    // إغلاق كافة النوافذ المنبثقة الخاصة بالإيرادات أو المصروفات فوراً
    ['transactionModal', 'incomeModal', 'expenseModal', 'addIncomeModal', 'addExpenseModal'].forEach(id => {
        const m = document.getElementById(id);
        if (m) m.classList.add('hidden');
    });

    showNotification("تم حفظ المعاملة المالية وتحديث الخزينة بنجاح 🚀", "success");

   saveData(appData);
if (typeof renderFinancePage === 'function') renderFinancePage();
if (typeof renderOverviewStats === 'function') renderOverviewStats();
    // إرسال البيانات سحابياً في الخلفية
    try {
        await fetch(`${API_BASE_URL}/transactions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transactions: appData.transactions })
        });
    } catch (e) {
        console.warn("Background Sync Error:", e);
    }
}
window.handleSaveTransaction = handleSaveTransaction;


let isDeletingShipment = false;

async function requestDeleteShipment(shipmentId) {
    if (isDeletingShipment) return;

    let cleanId = shipmentId ? String(shipmentId).replace('#', '').trim() : null;
    if (!cleanId) {
        if (typeof showNotification === 'function') showNotification("رقم الشحنة غير متوفر للحذف", "error");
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

        const shipmentObj = (window.appData && Array.isArray(appData.shipments))
            ? appData.shipments.find(s => String(s.id || s._id || s.code) === cleanId)
            : null;

        const rawBase = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
            ? API_BASE_URL
            : 'https://safira-logistic.vercel.app/api';
        const apiBase = rawBase.replace(/\/+$/, '');

        const res = await fetch(`${apiBase}/shipments?id=${encodeURIComponent(cleanId)}`, {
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

            if (window.appData && Array.isArray(appData.shipments)) {
                appData.shipments = appData.shipments.filter(
                    s => String(s.id || s._id || s.code) !== cleanId
                );
                if (typeof saveData === 'function') saveData(appData);
            }

            if (typeof renderShipmentsTable === 'function') renderShipmentsTable();
            if (typeof renderSoftDeleteData === 'function') renderSoftDeleteData();
            if (typeof loadCloudData === 'function') loadCloudData();

            if (typeof showNotification === 'function') {
                showNotification("تم نقل الشحنة إلى سجل المحذوفات الناعمة بنجاح", "success");
            }
        } else {
            if (typeof showNotification === 'function') {
                showNotification(d.message || "فشل حذف الشحنة", "error");
            }
        }
    } catch (e) {
        console.error('Delete shipment error:', e);
        if (typeof showNotification === 'function') {
            showNotification("حدث خطأ في الاتصال بالسيرفر", "error");
        }
    } finally {
        isDeletingShipment = false;
    }
}

async function restoreShipment(shipmentId) {
    let cleanId = String(shipmentId).replace('#', '').trim();
    if (!confirm(`ترجع الشحنة رقم ${cleanId} تاني؟`)) return;

    const rawBase = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
        ? API_BASE_URL
        : 'https://safira-logistic.vercel.app/api';
    const apiBase = rawBase.replace(/\/+$/, '');

    const res = await fetch(`${apiBase}/shipments?id=${encodeURIComponent(cleanId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDeleted: false })
    });

    const d = await res.json().catch(() => ({}));
    if (res.ok && (d.success !== false)) {
        if (typeof loadCloudData === 'function') loadCloudData();
        if (typeof renderSoftDeleteData === 'function') renderSoftDeleteData();
        if (typeof showNotification === 'function') showNotification('رجعت الشحنة', 'success');
    }
}
function openWaybillModal(id) {
    const s = appData.shipments.find(x => (x.id || x._id) === id);
    if (!s) return;

    document.getElementById('wbId').innerText = "#" + (s.id || s._id);
    document.getElementById('wbDateTime').innerText = s.date || '-';
    document.getElementById('wbMerchant').innerText = s.merchant || '-';
    document.getElementById('wbCustomer').innerText = s.customer || s.recipientName || '-';
    document.getElementById('wbPhone').innerText = s.phone || '-';
    document.getElementById('wbCity').innerText = s.city || '-';
    document.getElementById('wbAddress').innerText = s.address || '-';
    document.getElementById('wbAmount').innerText = (s.amount || s.cost) + " ج.م";

    document.getElementById('waybillModal')?.classList.remove('hidden');
}
function closeWaybillModal() { document.getElementById('waybillModal')?.classList.add('hidden'); }

function openTrackingModal(id) {
    const s = appData.shipments.find(x => (x.id || x._id) === id);
    if (!s) return;

    document.getElementById('trackWaybillTitle').innerText = "رقم البوليصة: #" + (s.id || s._id);
    document.getElementById('trackCustomerInfo').innerText = `العميل: ${s.customer || s.recipientName} | الهاتف: ${s.phone}`;

    const container = document.getElementById('adminTimelineContainer');
    if (container) {
        container.innerHTML = `
            <div class="relative"><span class="absolute -right-6 top-1 w-3 h-3 rounded-full bg-emerald-500 ring-4 ring-emerald-100"></span><div class="font-bold text-slate-800">تم تسجيل الأوردر</div><p class="text-[10px] text-slate-500">${s.date || ''}</p></div>
            <div class="relative"><span class="absolute -right-6 top-1 w-3 h-3 rounded-full ${s.warehouseReceived ? 'bg-emerald-500 ring-4 ring-emerald-100' : 'bg-amber-400'}"></span><div class="font-bold text-slate-800">استلام المخزن وتجهيز خط السير</div></div>
            <div class="relative"><span class="absolute -right-6 top-1 w-3 h-3 rounded-full ${s.status === 'تم التسليم' ? 'bg-emerald-500 ring-4 ring-emerald-100' : 'bg-blue-500 animate-pulse'}"></span><div class="font-bold text-slate-800">حالة الشحنة الحالية: ${s.status || 'قيد الانتظار'}</div></div>
        `;
    }
    document.getElementById('trackingModal')?.classList.remove('hidden');
}
function closeTrackingModal() { document.getElementById('trackingModal')?.classList.add('hidden'); }

function openCourierMapModal() { document.getElementById('courierMapModal')?.classList.remove('hidden'); }
function closeCourierMapModal() { document.getElementById('courierMapModal')?.classList.add('hidden'); }

function openAddMerchantModal() { document.getElementById('addMerchantModal')?.classList.remove('hidden'); }
function closeAddMerchantModal() { document.getElementById('addMerchantModal')?.classList.add('hidden'); }

function openAddCourierModal() {
    const modal = document.getElementById('addCourierModal');
    if (modal) {
        document.body.appendChild(modal);
        modal.classList.remove('hidden');
        modal.style.setProperty('display', 'flex', 'important');
        modal.style.setProperty('z-index', '999999', 'important');
    }
}
function closeAddCourierModal() {
    const modal = document.getElementById('addCourierModal');
    if (modal) { modal.classList.add('hidden'); modal.style.display = 'none'; }
}

async function saveSystemSettings(event) {
    event.preventDefault();
    const ownerName = document.getElementById('settingsOwnerName')?.value;
    const ownerPass = document.getElementById('settingsOwnerPass')?.value;

    try {
        const res = await fetch(`${API_BASE_URL}/admin-login`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: ownerName, pass: ownerPass })
        });
        if (res.ok) {
            showNotification("تم حفظ إعدادات النظام سحابياً", "success");
        } else {
            showNotification("تعذر حفظ الإعدادات", "error");
        }
    } catch (e) {
        showNotification("خطأ في الاتصال", "error");
    }
}


// ربط الدوال بالـ Global Scope للواجهة
window.openAddCourierModal = openAddCourierModal;
window.closeAddCourierModal = closeAddCourierModal;
window.handleSaveCourier = handleSaveCourier;
window.openExcelModal = openExcelModal;
window.closeExcelModal = closeExcelModal;
window.downloadExcelFile = downloadExcelFile;
window.openAddMerchantModal = openAddMerchantModal;
window.closeAddMerchantModal = closeAddMerchantModal;
window.handleMerchantSubmit = handleMerchantSubmit;

// --- الربط السليم لجميع الدوال بالأحرف الحقيقية بدون أخطاء ---
window.openEditShipmentModal = openEditShipmentModal;
window.openWaybillModal = openWaybillModal;       
window.openTrackingModal = openTrackingModal;     
window.openCourierMapModal = openCourierMapModal; 
window.requestDeleteShipment = requestDeleteShipment; 

window.closewaybillModal = closeWaybillModal;
window.closeTrackingModal = closeTrackingModal;
window.closeCourierMapModal = closeCourierMapModal;
window.closeEditShipmentModal = closeEditShipmentModal;


window.openAddMerchantPricingModal = window.openAddMerchantPricingModal || function() {};
window.openAddCourierPricingModal = window.openAddCourierPricingModal || function() {};
window.openAddCairoMerchantPriceModal = window.openAddCairoMerchantPriceModal || function() {};
window.openAddCairoCourierCommissionModal = window.openAddCairoCourierCommissionModal || function() {};


document.addEventListener("DOMContentLoaded", async () => {
    try {
        if (typeof ensureAppDataStructure === 'function') ensureAppDataStructure();
        
        // التحقق من حالة تسجيل الدخول واستدعاء التحديث السحابي التلقائي //
        checkLoginState();
        
        // إخفاء المودالات الافتراضية لمنع تغطية الشاشة //
        document.getElementById('newOrderModal')?.classList.add('hidden');
        document.getElementById('editShipmentModal')?.classList.add('hidden');
        
        // تفعيل القوائم المنسدلة للجار لو وجدت //
        if (typeof populateMerchantDropdowns === 'function') {
            populateMerchantDropdowns();
        }

        // 🌟 جلب وعرض الأسعار والعمولات سحابياً فور فتح الصفحة
        if (typeof loadRatesSmartly === 'function') {
            await loadRatesSmartly();
        }

    } catch(e){
        console.error("DOMContentLoaded error:", e);
    }
});

let rawUsername = (currentUser && currentUser.username) ? String(currentUser.username).toLowerCase().trim() : 'moamen';
let role = (currentUser && currentUser.role) ? String(currentUser.role).toLowerCase().trim() : 'owner';

document.addEventListener("DOMContentLoaded", function() {
    if (typeof renderTabs === 'function') {
        renderTabs();
    }
});

let isSavingFinance = false;

// اعتراض أزرار الحفظ والإضافة الخاصة بالخزينة والإيرادات والمصروفات فقط
document.addEventListener("click", async function (e) {
    const target = e.target.closest('button, input[type="submit"]');
    if (!target) return;

    const btnText = (target.innerText || target.value || '').trim();
    const parentForm = target.closest('form');
    const modalOrSection = target.closest('#addIncomeModal, #addExpenseModal, #treasuryModal, #treasury, .treasury-section, [id*="income"], [id*="expense"], [id*="revenue"], [id*="treasury"]');

    const isTreasuryAction = Boolean(
        modalOrSection ||
        (parentForm && (
            (parentForm.id && /revenue|income|expense|treasury/i.test(parentForm.id)) ||
            (parentForm.action && /revenue|income|expense|treasury|finance/i.test(parentForm.action))
        ))
    );

    if (!isTreasuryAction) return;
    if (!/حفظ|إضافة|تسجيل|تأكيد/i.test(btnText)) return;

    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
    }

    // منع تكرار الحفظ في نفس اللحظة أو أثناء تنفيذ طلب سابق
    if (isSavingFinance || target.dataset.saving === '1') return;
    isSavingFinance = true;
    target.dataset.saving = '1';
    target.disabled = true;

    try {
        const container = parentForm || modalOrSection || document;
        let data = {};

        if (parentForm) {
            data = Object.fromEntries(new FormData(parentForm).entries());
        }

        // قراءة الحقول سواء كانت داخل form أو inputs عادية داخل المودال
        const getVal = (selectors) => {
            for (const sel of selectors) {
                const el = container.querySelector(sel) || document.querySelector(sel);
                if (el && String(el.value || '').trim() !== '') return String(el.value).trim();
            }
            return '';
        };

        const title = data.title || data.name || data.desc || data.description ||
            getVal(['input[name="title"]', '#incomeTitle', '#expenseTitle', '#revenueTitle', 'input[placeholder*="بيان"]', 'input[placeholder*="عنوان"]', 'input[placeholder*="بند"]', 'input[type="text"]']);

        const amountRaw = data.amount || data.value || data.price ||
            getVal(['input[name="amount"]', '#incomeAmount', '#expenseAmount', '#revenueAmount', 'input[placeholder*="مبلغ"]', 'input[type="number"]']);

        const category = data.category || data.type || data.person ||
            getVal(['select[name="category"]', 'input[name="category"]', '#incomeCategory', '#expenseCategory', '#revenueCategory', 'input[placeholder*="تصنيف"]', 'select']);

        const amount = parseFloat(amountRaw);
        if (!title || isNaN(amount) || amount <= 0) {
            alert('من فضلك أدخل البيان والمبلغ بشكل صحيح');
            return;
        }

        const isExpense = Boolean(
            target.closest('#addExpenseModal') ||
            (parentForm && parentForm.id && /expense/i.test(parentForm.id)) ||
            /مصروف/i.test(btnText) ||
            data.type === 'expenses'
        );

        const financeType = isExpense ? 'expenses' : 'revenues';
        const payload = {
            ...data,
            type: financeType,
            title,
            amount,
            category: category || (isExpense ? 'تشغيلي' : 'ارباح'),
            date: data.date || new Date().toISOString().slice(0, 10),
            createdAt: data.createdAt || new Date().toISOString()
        };

        const rawBase = (typeof API_BASE_URL !== 'undefined' && API_BASE_URL)
            ? API_BASE_URL
            : 'https://safira-logistic.vercel.app/api';
        const apiBase = rawBase.replace(/\/+$/, '');

        const response = await fetch(`${apiBase}/finance`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const resJson = await response.json().catch(() => null);
        console.log('Finance POST result:', response.status, resJson);

        if (response.ok) {
            if (parentForm) parentForm.reset();
            container.querySelectorAll('input, textarea').forEach(inp => {
                if (inp.type !== 'button' && inp.type !== 'submit') inp.value = '';
            });

            if (modalOrSection) {
                modalOrSection.classList.add('hidden');
                modalOrSection.style.display = 'none';
            }

            if (typeof showNotification === 'function') {
                showNotification(isExpense ? 'تم حفظ المصروف بنجاح' : 'تم حفظ الإيراد بنجاح', 'success');
            }

            // تحديث الجدول والأرصدة فوراً دون إعادة تحميل الصفحة كاملة
            if (typeof renderFinancePage === 'function') {
                await renderFinancePage();
            }
        } else {
            alert('فشل حفظ البيانات في السحابة');
        }
    } catch (error) {
        console.error('Treasury click save error:', error);
        alert('حدث خطأ أثناء الاتصال بالخادم');
    } finally {
        isSavingFinance = false;
        target.dataset.saving = '0';
        target.disabled = false;
    }
}, true);



// الاستماع لأي ضغطة على أزرار التبويبات العلوية ديناميكياً
document.addEventListener('click', (event) => {
    const tabButton = event.target.closest('[data-tab]'); // أو بناءً على الكلاس أو الـ attribute المستخدم في التوليد
    if (tabButton) {
        const tabId = tabButton.getAttribute('data-tab');
        if (typeof switchTab === 'function') {
            switchTab(tabId, tabButton);
        }
    }
});

function showLoadingScreen(isLoading) {
    const loader = document.getElementById('appLoader'); // تأكد من وجود عنصر التحميل المؤقت
    if (loader) {
        if (isLoading) {
            loader.classList.remove('hidden');
        } else {
            loader.classList.add('hidden');
        }
    }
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

    // دالة مساعدة لو حبيت تقفل/تفتح عنصر يدوياً من أي دالة async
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
        // السماح بالنقرات البرمجية (event.isTrusted === false) إن وُجدت
        if (!event.isTrusted) return;

        const target = getActionTarget(event.target);
        if (!target) return;

        // استثناء اختياري لأزرار البحث أو التبويب العادية لو أردت عبر إضافة data-allow-rapid="true"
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
    }, true); // true = Capture phase ليسبق أي onclick آخر
})();



window.adminStatusRules = Array.isArray(window.adminStatusRules) ? window.adminStatusRules : [];


function openStatusRulesModal() {
  document.getElementById("statusRulesModal")?.classList.remove("hidden");
  toggleStatusRuleDynamicFields();
  renderStatusRulesCards();
}

function closeStatusRulesModal() {
  document.getElementById("statusRulesModal")?.classList.add("hidden");
}

function refreshStatusRulesCardSummary() {
  const rules = Array.isArray(window.adminStatusRules) ? window.adminStatusRules : [];
  const badge = document.getElementById("statusRulesCountBadge");
  const summary = document.getElementById("statusRulesSummaryText");

  if (badge) {
    badge.textContent = `${rules.length} قاعدة`;
  }

  if (summary) {
    summary.textContent = rules.length
      ? `الحالات: ${rules.map((r) => r.statusName).filter(Boolean).join(" • ")}`
      : "تحكم في التحصيل، عمولة المندوب، شحن التاجر، المخزن، والتوالف لكل حالة";
  }
}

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

function resetStatusRuleForm() {
  const editIndexEl = document.getElementById("ruleEditIndex");
  if (editIndexEl) editIndexEl.value = "-1";
  document.getElementById("statusRuleForm")?.reset();
  const allowSelectEl = document.getElementById("ruleAllowCourierSelect");
  if (allowSelectEl) allowSelectEl.checked = true;
  toggleStatusRuleDynamicFields();
}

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

function editStatusRule(idx) {
  const r = window.adminStatusRules[idx];
  if (!r) return;

  openStatusRulesModal();

  document.getElementById("ruleEditIndex").value = String(idx);
  document.getElementById("ruleStatusName").value = r.statusName || "";
  document.getElementById("ruleAllowCourierSelect").checked = r.allowCourierSelect !== false;
  document.getElementById("ruleCollectionType").value = r.collectionType || "zero";
  document.getElementById("ruleCollectionFixedAmount").value = r.collectionFixedAmount ?? 0;
  document.getElementById("ruleCollectionPercentage").value = r.collectionPercentage ?? 10;
  document.getElementById("ruleCollectionBasis").value = r.collectionBasis || "order";
  document.getElementById("ruleCourierCommissionType").value = r.courierCommissionType || "zero";
  document.getElementById("ruleMerchantShippingType").value = r.merchantShippingType || "none";
  document.getElementById("ruleWarehouseAction").value = r.warehouseAction || "none";
  document.getElementById("ruleDamageTarget").value = r.damageTarget || "none";
  document.getElementById("ruleDamageAmountType").value = r.damageAmountType || "order_amount";
  document.getElementById("ruleDamageFixedAmount").value = r.damageFixedAmount ?? 0;

  toggleStatusRuleDynamicFields();
}

function deleteStatusRule(idx) {
  if (!Array.isArray(window.adminStatusRules) || !window.adminStatusRules[idx]) return;
  window.adminStatusRules.splice(idx, 1);
  renderStatusRulesCards();
  persistStatusRulesToCloud(window.adminStatusRules);
}

function formatCollectionLabel(r) {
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
  if (!r.damageTarget || r.damageTarget === "none") return "بدون توالف";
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
      const collectionText = formatCollectionLabel(r);
      const damageText = formatDamageLabel(r);
      const commissionText =
        r.courierCommissionType === "table" ? "حسب جدول العمولات" : "0 عمولة";
      const merchantShippingText =
        r.merchantShippingType === "full" ? "خصم الشحن على التاجر" : "إعفاء (0)";
      const warehouseText =
        r.warehouseAction === "return_to_warehouse" ? "مرتجع للمخزن" : "بدون حركة مخزن";
      const courierVisBadge =
        r.allowCourierSelect === false
          ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">مخفية عن المندوب</span>`
          : `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">تظهر للمندوب</span>`;

      return `
        <div class="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-sm font-black text-slate-900">${r.statusName || "حالة بدون اسم"}</span>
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



(function attachGlobalAppSyncAndRenderEngine() {
  if (window.__safiraGlobalSyncEngineInstalled) return;
  window.__safiraGlobalSyncEngineInstalled = true;

  let isRenderingAll = false;
  let pendingRenderTimer = null;
  let queuedAfterRender = false;

  // كل دوال العرض والواجهة المستخرجة من script.js (تُنفّذ بأمان حسب وجودها وحالة التبويب/العناصر)
  const GLOBAL_REFRESH_CANDIDATES = [
    // التبويبات والصلاحيات والنظرة العامة
    "renderTabs",
    "renderStaffUsersTable",
    "renderOverviewStats",
    "renderChart",

    // الشحنات والتوزيع والمخزن والمرتجعات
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

    // التجار والمناديب والعملاء
    "renderMerchantsSection",
    "loadMerchantsTable",
    "renderCouriersSection",
    "loadCouriersTable",
    "renderCustomersList",

    // المالية والخزينة وقواعد الحالات والأرشيف
    "renderCourierFinancialTables",
    "renderFinancePage",
    "refreshStatusRulesCardSummary",
    "renderStatusRulesCards",
    "renderSoftDeleteData"
  ];

  // دوال تحتاج تمرير اسم الحاوية أو معاملات افتراضية عند الاستدعاء العام
  function runSpecialUIHelpers() {
    if (typeof window.filterShipmentsTable === "function") {
      try {
        // يُنفّذ فقط إذا كان هناك نص بحث أو تاريخ مفلتر نشط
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

    // إذا كان base ينتهي بـ /api والمسار يبدأ بـ /api، نزيل التكرار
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

/**
 * يدمج مصفوفة قادمة من السيرفر بأمان دون تصفير البيانات الحالية عند فشل السيرفر
 * @param {Array|null|undefined} serverItems
 * @param {Array} currentItems
 * @param {Object} opts { allowEmptyServerArray: boolean }
 */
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

    // نبدأ بالعناصر الموجودة محلياً لتحديث المطابق منها والاحتفاظ بالعناصر المحلية غير المزامنة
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

    // نضيف أي عناصر جديدة من السيرفر لم تكن موجودة محلياً
    serverMap.forEach((srvItem, keyStr) => {
        if (!seenKeys.has(keyStr)) {
            result.push(srvItem);
        }
    });

    return result.concat(withoutKey);
}

/**
 * يمنع تكرار استدعاء نفس دالة الحفظ في وقت متقارب جداً ويُرتّب التنفيذ بالتتابع
 */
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


    // ==========================================
// 2. مستمعات عامة آمنة (بدون تعارض مع المودالات أو فورم الخزينة)
// ==========================================
(function initSafeGlobalListeners() {
    if (window.__safiraSafeGlobalListenersBound) return;
    window.__safiraSafeGlobalListenersBound = true;

    const recentButtonClicks = new WeakMap();
    const DOUBLE_CLICK_GUARD_MS = 400;

    document.addEventListener('click', (event) => {
        const target = event.target;
        if (!target || !(target instanceof Element)) return;

        // نتحقق فقط على الأزرار أو عناصر التحكم التفاعلية
        const interactiveEl = target.closest('button, [role="button"], a[data-action]');
        if (!interactiveEl) return;

        // استثناءات صريحة حتى لا يتعطل أي مودال أو تبويب أو زر سريع
        if (
            interactiveEl.hasAttribute('data-allow-rapid-click') ||
            interactiveEl.closest('[data-modal], .modal, .modal-backdrop, [role="dialog"]') ||
            interactiveEl.classList.contains('tab-btn') ||
            interactiveEl.type === 'submit'
        ) {
            return;
        }

        const now = Date.now();
        const lastClick = recentButtonClicks.get(interactiveEl) || 0;

        if (now - lastClick < DOUBLE_CLICK_GUARD_MS) {
            event.preventDefault();
            event.stopImmediatePropagation();
            return;
        }

        recentButtonClicks.set(interactiveEl, now);
    }, true); // Capture phase قبل مستمعات الأزرار الحساسة
})();

/**
 * ربط آمن لنموذج الخزينة (إيرادات/مصروفات/تسويات) يمنع الإرسال المزدوج ولا يتعارض مع زر الحفظ
 * @param {string|HTMLFormElement} formOrId
 * @param {Function} onSubmitHandler async (formDataObj, event, formEl) => {}
 */
function bindSafeFinanceForm(formOrId, onSubmitHandler) {
    const formEl = typeof formOrId === 'string'
        ? document.getElementById(formOrId)
        : formOrId;

    if (!formEl || formEl.dataset.safiraFinanceBound === 'true') return;
    formEl.dataset.safiraFinanceBound = 'true';

    // التأكد أن زر الحفظ داخل الفورم لا يُمنع بالـ click guard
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
            // تحويل أي حقول مالية معروفة لأرقام آمنة تلقائياً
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

  // إتاحة التحديث العام من أي مكان في التطبيق
  window.scheduleGlobalUIUpdate = scheduleGlobalUIUpdate;
  window.executeGlobalUIUpdate = executeGlobalUIUpdate;

  // ربط refreshDistributionAndWarehouseUI لتمرّ عبر الجدولة العامة الموحّدة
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

  // ربط تبديل التبويبات لتحديث واجهة التبويب النشط بسلاسة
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

  // التقاط إتمام المزامنة السحابية لتحديث واجهة التطبيق بالكامل مرة واحدة مجمّعة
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

  // تشغيل أولي بعد اكتمال تحميل الصفحة
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => scheduleGlobalUIUpdate(120), { once: true });
  } else {
    scheduleGlobalUIUpdate(120);
  }
})();


