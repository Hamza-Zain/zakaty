const DB_KEY = 'zakat_calculator_v4';

//initialize flatpickr
document.addEventListener('DOMContentLoaded', () => {
    flatpickr("#paymentDate", {
        dateFormat: "Y/m/d", // Forces YYYY/MM/DD format
    });
});

const DEFAULT_CATEGORIES = [
    "Cash", "Bank Deposit", "Saving certificate", 
    "Gold", "Silver", "Stock short-term", "Stock long-term", "Cryptocurrency"
];

const DEFAULT_RULES = [
    { id: "rule_standard", name: "Standard Zakat (Full Principal)", rate: 2.5, basis: "full", desc: "Standard 2.5% zakat rate on principal amount." },
    { id: "rule_profits", name: "Profits Only (2.5%)", rate: 2.5, basis: "profits_only", desc: "Zakat applied strictly to generated profits." },
    { id: "rule_principal_profits", name: "Principal + Profits (2.5%)", rate: 2.5, basis: "principal_plus_profits", desc: "Zakat on total sum of principal and earnings." },
    { id: "rule_exempt", name: "Exempt Rate", rate: 0, basis: "exempt", desc: "Completely exempt from zakat." }
];

let appData = {
    activeRange: "",
    categories: [...DEFAULT_CATEGORIES],
    customRules: [...DEFAULT_RULES],
    categoryRuleMap: {
        "Cash": "rule_standard",
        "Bank Deposit": "rule_standard",
        "Saving certificate": "rule_standard",
        "Gold": "rule_standard",
        "Silver": "rule_standard",
        "Stock short-term": "rule_standard",
        "Stock long-term": "rule_profits",
        "Cryptocurrency": "rule_standard"
    },
    files: {}
};

function formatCurrency(val, currency = 'EGP') {
    const num = val || 0;
    const formatted = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    }).format(num);
    return `${currency} ${formatted}`;
}

function getCurrencyRate(currency, file) {
    if (!currency || currency === 'EGP') return 1;
    return (file && file.rates && file.rates[currency]) ? file.rates[currency] : 0;
}

function loadData() {
    const stored = localStorage.getItem(DB_KEY);
    if (stored) {
        const parsed = JSON.parse(stored);
        appData = { ...appData, ...parsed };
        if (!appData.categories) appData.categories = [...DEFAULT_CATEGORIES];
        if (!appData.customRules) appData.customRules = [...DEFAULT_RULES];
        if (!appData.categoryRuleMap) appData.categoryRuleMap = {};
    }
    updateRangeSelectors();
    populateCategoryDropdowns();
    renderRulesList();
    renderCategoryRuleMappings();
    if (appData.activeRange && appData.files[appData.activeRange]) {
        selectRange(appData.activeRange);
    }
}

function saveData() {
    localStorage.setItem(DB_KEY, JSON.stringify(appData));
}

function switchTab(event, tabName) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.getElementById(tabName).classList.add('active');
    event.target.classList.add('active');
}

function triggerEditAnimation(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.classList.remove('editing-mode');
    void el.offsetWidth;
    el.classList.add('editing-mode');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function clearEditAnimation(containerId) {
    const el = document.getElementById(containerId);
    if (el) el.classList.remove('editing-mode');
}

function updateRangeSelectors() {
    const selectors = [document.getElementById('dashRangeSelector'), document.getElementById('filesRangeSelector')];
    
    // Sort keys in descending order (e.g. 2025-2026 before 2024-2025)
    const sortedRanges = Object.keys(appData.files).sort((a, b) => b.localeCompare(a));

    selectors.forEach(selector => {
        if (!selector) return;
        selector.innerHTML = '<option value="">Select Date Range</option>';
        sortedRanges.forEach(range => {
            const opt = document.createElement('option');
            opt.value = range;
            opt.textContent = range;
            if (range === appData.activeRange) opt.selected = true;
            selector.appendChild(opt);
        });
    });

    const badge = document.getElementById('activeRangeBadge');
    if (badge) {
        badge.innerHTML = `<span class="badge-arrow">➔</span> Selected Range: ${appData.activeRange || 'None'}`;
    }
}

function createZakatFile() {
    const name = document.getElementById('newRangeName').value.trim();
    const note = document.getElementById('newRangeNote') ? document.getElementById('newRangeNote').value.trim() : '';
    const rangePattern = /^(\d{4})-(\d{4})$/;
    const match = name.match(rangePattern);

    if (!match) {
        return showToast('Range must follow YYYY-YYYY format (e.g. 2025-2026)', 'error');
    }

    const y1 = parseInt(match[1], 10);
    const y2 = parseInt(match[2], 10);

    if (y2 <= y1 || y2 - y1 !== 1) {
        return showToast('Date range duration must be exactly one year (e.g., 2025-2026)', 'error');
    }

    if (appData.files[name]) {
        return showToast('A range with this label already exists', 'error');
    }

    appData.files[name] = {
        note: note,
        goldPrice: 0,
        rates: { EGP: 1, USD: 0, EUR: 0, TND: 0, SAR: 0 },
        paramsSaved: false,
        assets: [],
        debts: [],
        payments: []
    };

    document.getElementById('newRangeName').value = '';
    if (document.getElementById('newRangeNote')) document.getElementById('newRangeNote').value = '';
    
    saveData();
    updateRangeSelectors();
    selectRange(name);
    showToast(`Created Zakat File: ${name}`);
}

function deleteCurrentRange() {
    if (!appData.activeRange) return;
    if (confirm(`Are you sure you want to delete range ${appData.activeRange}?`)) {
        delete appData.files[appData.activeRange];
        appData.activeRange = "";
        saveData();
        updateRangeSelectors();
        renderFileData();
        updateDashboard();
        showToast('Zakat File deleted');
    }
}

function selectRange(range) {
    appData.activeRange = range;
    saveData();
    updateRangeSelectors();
    renderFileData();
    updateDashboard();
}

function changeActiveRange(range) {
    if (range) selectRange(range);
}

function saveFileParameters(isUpdate = false) {
    if (!appData.activeRange) return;
    const file = appData.files[appData.activeRange];
    file.goldPrice = parseFloat(document.getElementById('fileGoldPrice').value) || 0;
    file.rates.USD = parseFloat(document.getElementById('rateUSD').value) || 0;
    file.rates.EUR = parseFloat(document.getElementById('rateEUR').value) || 0;
    file.rates.TND = parseFloat(document.getElementById('rateTND').value) || 0;
    file.rates.SAR = parseFloat(document.getElementById('rateSAR').value) || 0;
    
    const noteEl = document.getElementById('fileNote');
    if (noteEl) file.note = noteEl.value.trim();

    file.paramsSaved = true;

    saveData();
    renderFileData();
    updateDashboard();
    showToast(isUpdate ? 'Parameters updated' : 'Parameters saved');
}


function renderFileData() {
    const fileSection = document.getElementById('fileDataSection');
    if (!appData.activeRange || !appData.files[appData.activeRange]) {
        fileSection.style.display = 'none';
        return;
    }
    fileSection.style.display = 'block';
    document.getElementById('currentFileTitle').textContent = `Zakat File: ${appData.activeRange}`;
    
    const file = appData.files[appData.activeRange];
    document.getElementById('fileGoldPrice').value = file.goldPrice || '';
    document.getElementById('rateUSD').value = file.rates.USD || '';
    document.getElementById('rateEUR').value = file.rates.EUR || '';
    document.getElementById('rateTND').value = file.rates.TND || '';
    document.getElementById('rateSAR').value = file.rates.SAR || '';
    
    const noteEl = document.getElementById('fileNote');
    if (noteEl) noteEl.value = file.note || '';

    const btnContainer = document.getElementById('paramsBtnContainer');
    if (file.paramsSaved) {
        btnContainer.innerHTML = `<button class="btn btn-secondary" onclick="saveFileParameters(true)">Update Parameters</button>`;
    } else {
        btnContainer.innerHTML = `<button class="btn btn-primary" onclick="saveFileParameters(false)">Save Parameters</button>`;
    }

    renderAssetsTable();
    renderDebtsTable();
    renderPaymentsTable();
}

function populateCategoryDropdowns() {
    const sel = document.getElementById('assetCategory');
    sel.innerHTML = appData.categories.map(c => `<option value="${c}">${c}</option>`).join('');
    toggleSpecialAssetFields();
}

function toggleSpecialAssetFields() {
    const cat = document.getElementById('assetCategory').value;
    const fields = document.getElementById('specialAssetFields');
    if (cat === 'Bank Deposit' || cat === 'Saving certificate') {
        fields.style.display = 'grid';
    } else {
        fields.style.display = 'none';
    }
}

function calculateInterestProfit() {
    const amt = parseFloat(document.getElementById('assetAmount').value) || 0;
    const rate = parseFloat(document.getElementById('assetInterestRate').value) || 0;
    const dur = parseFloat(document.getElementById('assetDuration').value) || 0;
    const profit = (amt * (rate / 100) / 12) * dur;
    document.getElementById('assetCalculatedProfit').value = profit ? profit.toFixed(2) : '0';
}

function saveAsset() {
    if (!appData.activeRange) return;
    const category = document.getElementById('assetCategory').value;
    const currency = document.getElementById('assetCurrency').value;
    const amount = parseFloat(document.getElementById('assetAmount').value);
    const desc = document.getElementById('assetDesc').value;
    const editId = document.getElementById('editAssetId').value;

    if (!amount) return showToast('Please enter asset amount', 'error');

    let specialData = {};
    if (category === 'Bank Deposit' || category === 'Saving certificate') {
        specialData = {
            interestRate: parseFloat(document.getElementById('assetInterestRate').value) || 0,
            duration: parseFloat(document.getElementById('assetDuration').value) || 0,
            profit: parseFloat(document.getElementById('assetCalculatedProfit').value) || 0
        };
    }

    const file = appData.files[appData.activeRange];

    if (editId) {
        const idx = file.assets.findIndex(a => a.id == editId);
        if (idx !== -1) {
            file.assets[idx] = { id: Number(editId), category, currency, amount, desc, ...specialData };
        }
    } else {
        file.assets.push({ id: Date.now(), category, currency, amount, desc, ...specialData });
    }

    saveData();
    renderFileData();
    updateDashboard();
    resetAssetForm();
    showToast('Asset saved successfully');
}

function editAsset(id) {
    const file = appData.files[appData.activeRange];
    const asset = file.assets.find(a => a.id === id);
    if (!asset) return;

    document.getElementById('editAssetId').value = asset.id;
    document.getElementById('assetCategory').value = asset.category;
    document.getElementById('assetCurrency').value = asset.currency;
    document.getElementById('assetAmount').value = asset.amount;
    document.getElementById('assetDesc').value = asset.desc || '';

    toggleSpecialAssetFields();
    if (asset.interestRate !== undefined) {
        document.getElementById('assetInterestRate').value = asset.interestRate;
        document.getElementById('assetDuration').value = asset.duration;
        document.getElementById('assetCalculatedProfit').value = asset.profit;
    }

    document.getElementById('assetFormTitle').textContent = 'Edit Asset';
    document.getElementById('saveAssetBtn').textContent = 'Update Asset';
    document.getElementById('cancelAssetBtn').style.display = 'inline-block';

    triggerEditAnimation('assetFormContainer');
}

function resetAssetForm() {
    document.getElementById('editAssetId').value = '';
    document.getElementById('assetAmount').value = '';
    document.getElementById('assetDesc').value = '';
    document.getElementById('assetInterestRate').value = '';
    document.getElementById('assetDuration').value = '';
    document.getElementById('assetCalculatedProfit').value = '';
    document.getElementById('assetFormTitle').textContent = 'Add Asset';
    document.getElementById('saveAssetBtn').textContent = 'Add Asset';
    document.getElementById('cancelAssetBtn').style.display = 'none';
    clearEditAnimation('assetFormContainer');
    toggleSpecialAssetFields();
}

function renderAssetsTable() {
    const file = appData.files[appData.activeRange];
    const div = document.getElementById('fileAssetsTable');
    if (!file.assets.length) { div.innerHTML = '<p style="color:#888;">No assets added</p>'; return; }

    div.innerHTML = `<table>
        <thead><tr><th>Category</th><th>Description</th><th>Amount</th><th>Currency</th><th>Profit (EGP)</th><th>Value (EGP)</th><th>Action</th></tr></thead>
        <tbody>
            ${file.assets.map(a => {
                const rate = getCurrencyRate(a.currency, file);
                const valEGP = a.amount * rate;
                const profitEGP = (a.profit || 0) * rate;
                return `<tr>
                    <td>${a.category}</td>
                    <td>${a.desc || '-'}</td>
                    <td>${formatCurrency(a.amount, '')}</td>
                    <td>${a.currency}</td>
                    <td>${a.profit ? formatCurrency(profitEGP) : '-'}</td>
                    <td>${formatCurrency(valEGP)}</td>
                    <td>
                        <div class="action-btns">
                            <button class="btn btn-secondary" onclick="editAsset(${a.id})">Edit</button>
                            <button class="btn btn-danger" onclick="deleteAsset(${a.id})">Delete</button>
                        </div>
                    </td>
                </tr>`;
            }).join('')}
        </tbody>
    </table>`;
}

function deleteAsset(id) {
    const file = appData.files[appData.activeRange];
    file.assets = file.assets.filter(a => a.id !== id);
    saveData(); renderFileData(); updateDashboard();
}

function saveDebt() {
    if (!appData.activeRange) return;
    const amount = parseFloat(document.getElementById('debtAmount').value);
    const currency = document.getElementById('debtCurrency').value || 'EGP';
    const desc = document.getElementById('debtDesc').value;
    const editId = document.getElementById('editDebtId').value;

    if (!amount) return showToast('Provide debt amount', 'error');

    const file = appData.files[appData.activeRange];
    if (editId) {
        const idx = file.debts.findIndex(d => d.id == editId);
        if (idx !== -1) file.debts[idx] = { id: Number(editId), amount, currency, desc };
    } else {
        file.debts.push({ id: Date.now(), amount, currency, desc });
    }

    saveData(); renderFileData(); updateDashboard(); resetDebtForm();
    showToast('Debt saved');
}

function editDebt(id) {
    const file = appData.files[appData.activeRange];
    const d = file.debts.find(item => item.id === id);
    if (!d) return;

    document.getElementById('editDebtId').value = d.id;
    document.getElementById('debtAmount').value = d.amount;
    document.getElementById('debtCurrency').value = d.currency || 'EGP';
    document.getElementById('debtDesc').value = d.desc || '';
    document.getElementById('debtFormTitle').textContent = 'Edit Debt';
    document.getElementById('saveDebtBtn').textContent = 'Update Debt';
    document.getElementById('cancelDebtBtn').style.display = 'inline-block';

    triggerEditAnimation('debtFormContainer');
}

function resetDebtForm() {
    document.getElementById('editDebtId').value = '';
    document.getElementById('debtAmount').value = '';
    document.getElementById('debtCurrency').value = 'EGP';
    document.getElementById('debtDesc').value = '';
    document.getElementById('debtFormTitle').textContent = 'Add Debt';
    document.getElementById('saveDebtBtn').textContent = 'Add Debt';
    document.getElementById('cancelDebtBtn').style.display = 'none';
    clearEditAnimation('debtFormContainer');
}

function renderDebtsTable() {
    const file = appData.files[appData.activeRange];
    const div = document.getElementById('fileDebtsTable');
    if (!file.debts.length) { div.innerHTML = '<p style="color:#888;">No debts added</p>'; return; }

    div.innerHTML = `<table>
        <thead><tr><th>Description</th><th>Amount</th><th>Currency</th><th>Value (EGP)</th><th>Action</th></tr></thead>
        <tbody>
            ${file.debts.map(d => {
                const curr = d.currency || 'EGP';
                const rate = getCurrencyRate(curr, file);
                const egpVal = d.amount * rate;
                return `<tr>
                    <td>${d.desc || '-'}</td>
                    <td>${formatCurrency(d.amount, '')}</td>
                    <td>${curr}</td>
                    <td>${formatCurrency(egpVal)}</td>
                    <td>
                        <div class="action-btns">
                            <button class="btn btn-secondary" onclick="editDebt(${d.id})">Edit</button>
                            <button class="btn btn-danger" onclick="deleteDebt(${d.id})">Delete</button>
                        </div>
                    </td>
                </tr>`;
            }).join('')}
        </tbody>
    </table>`;
}

function deleteDebt(id) {
    const file = appData.files[appData.activeRange];
    file.debts = file.debts.filter(d => d.id !== id);
    saveData(); renderFileData(); updateDashboard();
}

function savePayment() {
    if (!appData.activeRange) return;
    const amount = parseFloat(document.getElementById('paymentAmount').value);
    const currency = document.getElementById('paymentCurrency').value || 'EGP';
    const date = document.getElementById('paymentDate').value;
    const desc = document.getElementById('paymentDesc').value;
    const editId = document.getElementById('editPaymentId').value;

    if (!amount || !date) return showToast('Provide payment date and amount', 'error');

    const file = appData.files[appData.activeRange];
    if (editId) {
        const idx = file.payments.findIndex(p => p.id == editId);
        if (idx !== -1) file.payments[idx] = { id: Number(editId), amount, currency, date, desc };
    } else {
        file.payments.push({ id: Date.now(), amount, currency, date, desc });
    }

    saveData(); renderFileData(); updateDashboard(); resetPaymentForm();
    showToast('Payment recorded');
}

function editPayment(id) {
    const file = appData.files[appData.activeRange];
    const p = file.payments.find(item => item.id === id);
    if (!p) return;

    document.getElementById('editPaymentId').value = p.id;
    document.getElementById('paymentAmount').value = p.amount;
    document.getElementById('paymentCurrency').value = p.currency || 'EGP';
    document.getElementById('paymentDate').value = p.date;
    document.getElementById('paymentDesc').value = p.desc || '';
    document.getElementById('paymentFormTitle').textContent = 'Edit Zakat Payment';
    document.getElementById('savePaymentBtn').textContent = 'Update Payment';
    document.getElementById('cancelPaymentBtn').style.display = 'inline-block';

    triggerEditAnimation('paymentFormContainer');
}

function resetPaymentForm() {
    document.getElementById('editPaymentId').value = '';
    document.getElementById('paymentAmount').value = '';
    document.getElementById('paymentCurrency').value = 'EGP';
    document.getElementById('paymentDate').value = '';
    document.getElementById('paymentDesc').value = '';
    document.getElementById('paymentFormTitle').textContent = 'Record Payment';
    document.getElementById('savePaymentBtn').textContent = 'Record Payment';
    document.getElementById('cancelPaymentBtn').style.display = 'none';
    clearEditAnimation('paymentFormContainer');
}

function renderPaymentsTable() {
    const file = appData.files[appData.activeRange];
    const div = document.getElementById('filePaymentsTable');
    if (!file.payments.length) { div.innerHTML = '<p style="color:#888;">No payments recorded</p>'; return; }

    div.innerHTML = `<table>
        <thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Currency</th><th>Value (EGP)</th><th>Action</th></tr></thead>
        <tbody>
            ${file.payments.map(p => {
                const curr = p.currency || 'EGP';
                const rate = getCurrencyRate(curr, file);
                const egpVal = p.amount * rate;
                // Format YYYY-MM-DD to YYYY/MM/DD
                const formattedDate = p.date ? p.date.replace(/-/g, '/') : '-';
                return `<tr>
                    <td>${formattedDate}</td>
                    <td>${p.desc || '-'}</td>
                    <td>${formatCurrency(p.amount, '')}</td>
                    <td>${curr}</td>
                    <td>${formatCurrency(egpVal)}</td>
                    <td>
                        <div class="action-btns">
                            <button class="btn btn-secondary" onclick="editPayment(${p.id})">Edit</button>
                            <button class="btn btn-danger" onclick="deletePayment(${p.id})">Delete</button>
                        </div>
                    </td>
                </tr>`;
            }).join('')}
        </tbody>
    </table>`;
}

function deletePayment(id) {
    const file = appData.files[appData.activeRange];
    file.payments = file.payments.filter(p => p.id !== id);
    saveData(); renderFileData(); updateDashboard();
}

function saveCustomRule() {
    const name = document.getElementById('ruleName').value.trim();
    const rate = parseFloat(document.getElementById('ruleRate').value);
    const basis = document.getElementById('ruleBasis').value;
    const desc = document.getElementById('ruleDesc').value.trim();
    const editId = document.getElementById('editRuleId').value;

    if (!name || isNaN(rate)) return showToast('Enter valid rule name and rate percentage', 'error');

    if (editId) {
        const idx = appData.customRules.findIndex(r => r.id === editId);
        if (idx !== -1) {
            appData.customRules[idx] = { id: editId, name, rate, basis, desc };
        }
    } else {
        const newId = 'rule_' + Date.now();
        appData.customRules.push({ id: newId, name, rate, basis, desc });
    }

    saveData();
    renderRulesList();
    renderCategoryRuleMappings();
    updateDashboard();
    resetRuleForm();
    showToast('Rule saved successfully');
}

function editRule(id) {
    const rule = appData.customRules.find(r => r.id === id);
    if (!rule) return;

    document.getElementById('editRuleId').value = rule.id;
    document.getElementById('ruleName').value = rule.name;
    document.getElementById('ruleRate').value = rule.rate;
    document.getElementById('ruleBasis').value = rule.basis;
    document.getElementById('ruleDesc').value = rule.desc || '';

    document.getElementById('ruleFormTitle').textContent = 'Edit Rule';
    document.getElementById('saveRuleBtn').textContent = 'Update Rule';
    document.getElementById('cancelRuleBtn').style.display = 'inline-block';

    triggerEditAnimation('ruleEditContainer');
}

function resetRuleForm() {
    document.getElementById('editRuleId').value = '';
    document.getElementById('ruleName').value = '';
    document.getElementById('ruleRate').value = '';
    document.getElementById('ruleBasis').value = 'full';
    document.getElementById('ruleDesc').value = '';

    document.getElementById('ruleFormTitle').textContent = 'Create / Edit Rule';
    document.getElementById('saveRuleBtn').textContent = 'Save Rule';
    document.getElementById('cancelRuleBtn').style.display = 'none';
    clearEditAnimation('ruleEditContainer');
}

function deleteRule(id) {
    if (confirm('Delete this rule?')) {
        appData.customRules = appData.customRules.filter(r => r.id !== id);
        saveData();
        renderRulesList();
        renderCategoryRuleMappings();
        updateDashboard();
        showToast('Rule deleted');
    }
}

function renderRulesList() {
    const container = document.getElementById('rulesListContainer');
    if (!appData.customRules.length) {
        container.innerHTML = '<p style="color:#888;">No custom rules available</p>';
        return;
    }

    container.innerHTML = appData.customRules.map(r => `
        <div class="rule-card">
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong>${r.name} (${r.rate}%)</strong>
                <div class="action-btns">
                    <button class="btn btn-secondary" onclick="editRule('${r.id}')">Edit</button>
                    <button class="btn btn-danger" onclick="deleteRule('${r.id}')">Delete</button>
                </div>
            </div>
            <p style="color:#64748b; font-size:0.85em; margin-top:4px;">${r.desc || 'No description provided.'}</p>
            <p style="color:#2563eb; font-size:0.8em; margin-top:2px;">Basis: ${r.basis.replace('_', ' ').toUpperCase()}</p>
        </div>
    `).join('');
}

function renderCategoryRuleMappings() {
    const container = document.getElementById('categoryRuleMappings');
    container.innerHTML = appData.categories.map(cat => {
        const currentRuleId = appData.categoryRuleMap[cat] || (appData.customRules[0] ? appData.customRules[0].id : '');
        return `
            <div class="form-group" style="margin-bottom:12px;">
                <label><strong>${cat}</strong></label>
                <select id="catMap_${cat}">
                    ${appData.customRules.map(r => `
                        <option value="${r.id}" ${r.id === currentRuleId ? 'selected' : ''}>
                            ${r.name} (${r.rate}%)
                        </option>
                    `).join('')}
                </select>
            </div>
        `;
    }).join('');
}

function saveCategoryRuleMappings() {
    appData.categories.forEach(cat => {
        const sel = document.getElementById(`catMap_${cat}`);
        if (sel) appData.categoryRuleMap[cat] = sel.value;
    });
    saveData();
    updateDashboard();
    showToast('Category rule mappings updated');
}

function calculateAssetZakatDue(asset, rate) {
    const ruleId = appData.categoryRuleMap[asset.category];
    const rule = appData.customRules.find(r => r.id === ruleId) || { rate: 2.5, basis: 'full' };

    const principalEGP = asset.amount * rate;
    const profitEGP = (asset.profit || 0) * rate;
    const rulePct = (rule.rate || 0) / 100;

    if (rule.basis === 'exempt') return 0;
    if (rule.basis === 'profits_only') return profitEGP * rulePct;
    if (rule.basis === 'principal_plus_profits') return (principalEGP + profitEGP) * rulePct;
    return principalEGP * rulePct;
}

function calculateAssetZakatableAmount(asset, rate) {
    const ruleId = appData.categoryRuleMap[asset.category];
    const rule = appData.customRules.find(r => r.id === ruleId) || { rate: 2.5, basis: 'full' };

    const principalEGP = asset.amount * rate;
    const profitEGP = (asset.profit || 0) * rate;

    if (rule.basis === 'exempt') return 0;
    if (rule.basis === 'profits_only') return profitEGP;
    if (rule.basis === 'principal_plus_profits') return principalEGP + profitEGP;
    return principalEGP;
}


function updateDashboard() {
    const container = document.getElementById('dashboardSummary');
    const breakdownsContainer = document.getElementById('dashboardBreakdowns');
    if (!appData.activeRange || !appData.files[appData.activeRange]) {
        container.innerHTML = '<p style="color:#888;">Please select or create a Zakat File (Date Range)</p>';
        breakdownsContainer.innerHTML = '';
        return;
    }

    const file = appData.files[appData.activeRange];
    const goldPrice = file.goldPrice || 0;
    const nisabThreshold = 85 * goldPrice; 

    let totalAssetsEGP = 0;
    let totalZakatableWealth = 0;
    let totalCalculatedZakat = 0;
    const catTotals = {};
    const catZakatTotals = {};

    file.assets.forEach(a => {
        const rate = getCurrencyRate(a.currency, file);
        const egpValue = a.amount * rate;
        const zakatableEGP = calculateAssetZakatableAmount(a, rate);
        const zakatDueForAsset = calculateAssetZakatDue(a, rate);

        totalAssetsEGP += egpValue;
        totalZakatableWealth += zakatableEGP;
        totalCalculatedZakat += zakatDueForAsset;

        catTotals[a.category] = (catTotals[a.category] || 0) + egpValue;
        catZakatTotals[a.category] = (catZakatTotals[a.category] || 0) + zakatDueForAsset;
    });

    let totalDebtsEGP = file.debts.reduce((sum, d) => {
        const rate = getCurrencyRate(d.currency || 'EGP', file);
        return sum + (d.amount * rate);
    }, 0);

    const netZakatable = Math.max(0, totalZakatableWealth - totalDebtsEGP);
    const isNisabMet = netZakatable >= nisabThreshold && nisabThreshold > 0;
    
    // Calculate final Zakat Due based on Net Zakatable Wealth (after deducting debts)
    let finalZakatDue = 0;
    if (isNisabMet && totalZakatableWealth > 0) {
        const netRatio = netZakatable / totalZakatableWealth;
        finalZakatDue = totalCalculatedZakat * netRatio;
    }
    
    let totalPaid = file.payments.reduce((sum, p) => {
        const rate = getCurrencyRate(p.currency || 'EGP', file);
        return sum + (p.amount * rate);
    }, 0);

    const remainingBalance = finalZakatDue - totalPaid;

    container.innerHTML = `
        <div class="summary-card">
            <div class="summary-stats">
                <div class="stat-group">
                    <div class="stat-label">Nisab Threshold (85g 21K)</div>
                    <div class="stat-value">${formatCurrency(nisabThreshold)}</div>
                </div>
                <div class="stat-group">
                    <div class="stat-label">Total Asset Value</div>
                    <div class="stat-value">${formatCurrency(totalAssetsEGP)}</div>
                </div>
                <div class="stat-group">
                    <div class="stat-label">Zakatable Wealth</div>
                    <div class="stat-value">${formatCurrency(netZakatable)}</div>
                </div>
                <div class="stat-group">
                    <div class="stat-label">Nisab Status</div>
                    <div class="stat-value ${isNisabMet ? 'badge-positive' : 'badge-negative'}">
                        ${isNisabMet ? 'Met' : 'Not Met'}
                    </div>
                </div>
            </div>
        </div>

        <div class="summary-card" style="background:#0f172a;">
            <div class="summary-stats">
                <div class="stat-group">
                    <div class="stat-label">Zakat Due</div>
                    <div class="stat-value" style="color:#60a5fa">${formatCurrency(finalZakatDue)}</div>
                </div>
                <div class="stat-group">
                    <div class="stat-label">Zakat Paid</div>
                    <div class="stat-value" style="color:#34d399">${formatCurrency(totalPaid)}</div>
                </div>
                <div class="stat-group">
                    <div class="stat-label">Remaining Balance</div>
                    <div class="stat-value" style="color:${remainingBalance > 0 ? '#f87171' : '#34d399'}">
                        ${formatCurrency(remainingBalance)}
                    </div>
                </div>
            </div>
        </div>
    `;

    let html = '';

    // 1. Asset Categories Breakdown
    html += `
        <div class="bordered-section border-blue">
            <h2 style="font-weight: 700; color: #1e293b; margin-bottom: 15px;">Asset Categories Breakdown</h2>
            ${appData.categories.map(cat => {
                const catAssets = file.assets.filter(a => a.category === cat);
                const totalVal = catTotals[cat] || 0;
                
                // Scale category zakat proportionally to net zakatable wealth
                const rawCatZakat = catZakatTotals[cat] || 0;
                const netRatio = totalZakatableWealth > 0 ? (netZakatable / totalZakatableWealth) : 0;
                const totalZakatVal = isNisabMet ? (rawCatZakat * netRatio) : 0;
                
                const ruleId = appData.categoryRuleMap[cat];
                const ruleObj = appData.customRules.find(r => r.id === ruleId);
                const ruleText = ruleObj ? `${ruleObj.name} (${ruleObj.rate}%)` : 'Default Standard (2.5%)';

                return `
                    <div class="category-card" onclick="this.classList.toggle('open')">
                        <div class="category-header">
                            <span>${cat} <small style="color:#64748b; margin-left:8px;">[Rule: ${ruleText}]</small></span>
                            <span>
                                <span class="category-header-value">Value: ${formatCurrency(totalVal)}</span>
                                | <span class="category-header-zakat">Zakat: ${formatCurrency(totalZakatVal)}</span>
                            </span>
                        </div>
                        <div class="category-content" onclick="event.stopPropagation()">
                            ${catAssets.length ? `
                                <table>
                                    <thead><tr><th>Description</th><th>Amount</th><th>Currency</th><th>Value (EGP)</th><th>Zakat Contribution (EGP)</th></tr></thead>
                                    <tbody>
                                        ${catAssets.map(a => {
                                            const r = getCurrencyRate(a.currency, file);
                                            const rawAssetZakat = calculateAssetZakatDue(a, r);
                                            const zContrib = isNisabMet ? (rawAssetZakat * netRatio) : 0;
                                            return `<tr>
                                                <td>${a.desc || '-'}</td>
                                                <td>${formatCurrency(a.amount, '')}</td>
                                                <td>${a.currency}</td>
                                                <td>${formatCurrency(a.amount * r)}</td>
                                                <td><strong>${formatCurrency(zContrib)}</strong></td>
                                            </tr>`;
                                        }).join('')}
                                    </tbody>
                                </table>
                            ` : '<p style="color:#888;">No entries under this category.</p>'}
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;

    // 2. Debts Breakdown
    html += `
        <div class="bordered-section border-pink">
            <h2 style="font-weight: 700; color: #1e293b; margin-bottom: 15px;">Debts & Deductions Breakdown</h2>
            ${file.debts.length ? `
                <table>
                    <thead><tr><th>Description</th><th>Amount</th><th>Currency</th><th>Value (EGP)</th></tr></thead>
                    <tbody>
                        ${file.debts.map(d => {
                            const curr = d.currency || 'EGP';
                            const r = getCurrencyRate(curr, file);
                            return `
                            <tr>
                                <td>${d.desc || '-'}</td>
                                <td>${formatCurrency(d.amount, '')}</td>
                                <td>${curr}</td>
                                <td>${formatCurrency(d.amount * r)}</td>
                            </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            ` : '<p style="color:#888;">No debts recorded for this range.</p>'}
        </div>
    `;

    // 3. Payments Breakdown
    html += `
        <div class="bordered-section border-green">
            <h2 style="font-weight: 700; color: #1e293b; margin-bottom: 15px;">Zakat Payments Breakdown</h2>
            ${file.payments.length ? `
                <table>
                    <thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Currency</th><th>Value (EGP)</th></tr></thead>
                    <tbody>
                        ${file.payments.map(p => {
                            const curr = p.currency || 'EGP';
                            const r = getCurrencyRate(curr, file);
                            const formattedDate = p.date ? p.date.replace(/-/g, '/') : '-';
                            return `
                            <tr>
                                <td>${formattedDate}</td>
                                <td>${p.desc || '-'}</td>
                                <td>${formatCurrency(p.amount, '')}</td>
                                <td>${curr}</td>
                                <td>${formatCurrency(p.amount * r)}</td>
                            </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            ` : '<p style="color:#888;">No payments recorded for this range.</p>'}
        </div>
    `;

    // 4. Range Specific Parameters (Single line view)
    html += `
        <div class="bordered-section border-gray">
            <h2 style="font-weight: 700; color: #1e293b; margin-bottom: 15px;">Range Specific Parameters</h2>
            <div class="params-single-line">
                <div><strong>21K Gold Price:</strong> ${formatCurrency(file.goldPrice)}/g</div>
                <div><strong>USD Rate:</strong> ${file.rates.USD || 0} EGP</div>
                <div><strong>EUR Rate:</strong> ${file.rates.EUR || 0} EGP</div>
                <div><strong>TND Rate:</strong> ${file.rates.TND || 0} EGP</div>
                <div><strong>SAR Rate:</strong> ${file.rates.SAR || 0} EGP</div>
            </div>
        </div>
    `;

    breakdownsContainer.innerHTML = html;
}


function addNewCategory() {
    const input = document.getElementById('newCategoryInput');
    const name = input.value.trim();
    if (!name) return showToast('Please enter category name', 'error');
    if (appData.categories.includes(name)) return showToast('Category already exists', 'error');

    appData.categories.push(name);
    appData.categoryRuleMap[name] = appData.customRules[0] ? appData.customRules[0].id : 'rule_standard';
    saveData();
    input.value = '';
    populateCategoryDropdowns();
    renderCategoryRuleMappings();
    showToast('Category added');
}

function exportData() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');

    const timestamp = `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
    const filename = `zakat_data_${timestamp}.json`;

    const blob = new Blob([JSON.stringify(appData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    showToast('Export successful');
}

function importData(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(evt) {
        try {
            appData = JSON.parse(evt.target.result);
            saveData();
            loadData();
            showToast('Data imported successfully');
        } catch (err) {
            showToast('Invalid JSON file', 'error');
        }
    };
    reader.readAsText(file);
}

function clearAllData() {
    if (confirm('Delete all stored data permanently?')) {
        localStorage.removeItem(DB_KEY);
        appData = { activeRange: "", categories: [...DEFAULT_CATEGORIES], customRules: [...DEFAULT_RULES], categoryRuleMap: {}, files: {} };
        loadData();
        renderFileData();
        updateDashboard();
        showToast('All data cleared');
    }
}

function showToast(msg, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.className = `toast show ${type}`;
    setTimeout(() => { toast.className = 'toast'; }, 3000);
}

document.addEventListener('DOMContentLoaded', loadData);