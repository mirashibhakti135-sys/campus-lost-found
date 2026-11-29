let allItems = [];
let currentTypeFilter = 'All';
let isAdmin = false;
let adminPassword = '';

const itemsGrid = document.getElementById('itemsGrid');
const searchInput = document.getElementById('searchInput');
const categoryFilter = document.getElementById('categoryFilter');
const toggleAdminBtn = document.getElementById('toggleAdminBtn');

const CATEGORY_ICONS = {
    'Electronics': 'smartphone',
    'ID Cards & Documents': 'id-card',
    'Books & Notes': 'book-open',
    'Accessories & Keys': 'key-round',
    'Bags & Wallets': 'briefcase',
    'Other': 'package'
};

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function showToast(message, isError = false) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.style.background = isError ? '#dc2626' : '#0f172a';
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3200);
}

async function fetchItems() {
    try {
        const res = await fetch('/api/items');
        if (!res.ok) throw new Error('Failed to load items');
        allItems = await res.json();
        updateStats();
        renderItems();
    } catch (err) {
        showToast('Could not load items from server.', true);
    }
}

function updateStats() {
    document.getElementById('statTotal').textContent = allItems.length;
    document.getElementById('statLost').textContent = allItems.filter(i => i.type === 'Lost').length;
    document.getElementById('statFound').textContent = allItems.filter(i => i.type === 'Found').length;
    document.getElementById('statClaimed').textContent = allItems.filter(i => i.status === 'Claimed').length;
}

function renderItems() {
    const query = searchInput.value.toLowerCase().trim();
    const category = categoryFilter.value;

    const filtered = allItems.filter(item => {
        const matchesSearch =
            item.title.toLowerCase().includes(query) ||
            item.location.toLowerCase().includes(query) ||
            (item.description || '').toLowerCase().includes(query) ||
            item.reporter_name.toLowerCase().includes(query);
        const matchesCategory = category === 'All' || item.category === category;
        const matchesType =
            currentTypeFilter === 'All' ||
            (currentTypeFilter === 'Claimed' ? item.status === 'Claimed' : item.type === currentTypeFilter);

        return matchesSearch && matchesCategory && matchesType;
    });

    if (filtered.length === 0) {
        itemsGrid.innerHTML = `
            <div class="empty-state">
                <i data-lucide="search-x"></i>
                <h3>No matching items found</h3>
                <p>Try clearing your search filters or report a new lost/found item above.</p>
            </div>
        `;
        if (window.lucide) lucide.createIcons();
        return;
    }

    itemsGrid.innerHTML = filtered.map(item => {
        const typeBadge = item.type === 'Lost' ? 'badge-lost' : 'badge-found';
        const statusBadge =
            item.status === 'Open' ? 'badge-open' :
            item.status === 'Pending' ? 'badge-pending' : 'badge-claimed';

        const iconName = CATEGORY_ICONS[item.category] || 'package';

        const mediaHtml = item.image_path
            ? `<img src="${item.image_path}" alt="${escapeHtml(item.title)}" class="card-img">`
            : `<div class="card-illustration">
                   <div class="card-illustration-icon"><i data-lucide="${iconName}"></i></div>
                   <span>${escapeHtml(item.category)}</span>
               </div>`;

        const claimsHtml = item.claims && item.claims.length > 0
            ? item.claims.map(c => `
                <div class="claim-entry">
                    <strong>${escapeHtml(c.claimant_name)}</strong> (${escapeHtml(c.roll_number)}) &bull; ${escapeHtml(c.contact)}<br>
                    <em>Proof:</em> ${escapeHtml(c.proof_description)}
                </div>
            `).join('')
            : `<p style="margin-top:4px; color:#64748b;">No claims submitted yet.</p>`;

        const adminControls = isAdmin ? `
            <div class="admin-box">
                <strong>Admin Verification Panel (${item.claims ? item.claims.length : 0} Claims):</strong>
                ${claimsHtml}
                <div style="display:flex; gap:6px; margin-top:8px; flex-wrap:wrap;">
                    <button class="btn btn-success btn-sm" onclick="updateStatus(${item.id}, 'Claimed')">Approve Claim</button>
                    <button class="btn btn-outline btn-sm" onclick="updateStatus(${item.id}, 'Open')">Reopen</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteItem(${item.id})">Delete</button>
                </div>
            </div>
        ` : '';

        return `
            <article class="card">
                <div class="card-media">
                    ${mediaHtml}
                    <div class="card-badges-overlay">
                        <span class="badge ${typeBadge}">${escapeHtml(item.type)}</span>
                        <span class="badge ${statusBadge}">${escapeHtml(item.status)}</span>
                    </div>
                </div>
                <div class="card-body">
                    <span class="card-category-tag">${escapeHtml(item.category)}</span>
                    <h3>${escapeHtml(item.title)}</h3>
                    <div class="card-meta-list">
                        <div class="meta-item"><i data-lucide="map-pin"></i> <span>${escapeHtml(item.location)}</span></div>
                        <div class="meta-item"><i data-lucide="calendar"></i> <span>${escapeHtml(item.date)} &bull; By ${escapeHtml(item.reporter_name)}</span></div>
                    </div>
                    <p class="card-desc">${escapeHtml(item.description)}</p>
                    <div class="card-footer">
                        <span class="contact-chip"><i data-lucide="phone"></i> ${escapeHtml(item.reporter_contact)}</span>
                        ${item.status !== 'Claimed'
                            ? `<button class="btn btn-primary btn-sm" data-claim-id="${item.id}" data-claim-title="${escapeHtml(item.title)}">Claim Item</button>`
                            : `<span style="font-size:0.82rem; font-weight:700; color:#16a34a;">✓ Resolved</span>`
                        }
                    </div>
                    ${adminControls}
                </div>
            </article>
        `;
    }).join('');

    // Attach click listeners safely to all Claim buttons
    document.querySelectorAll('[data-claim-id]').forEach(btn => {
        btn.addEventListener('click', () => {
            openClaimModal(btn.dataset.claimId, btn.dataset.claimTitle);
        });
    });

    if (window.lucide) lucide.createIcons();
}

// Open Report Modal & set today's date automatically
document.getElementById('openReportBtn').addEventListener('click', () => {
    const dateInput = document.querySelector('#reportForm input[name="date"]');
    if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toISOString().split('T')[0];
    }
    document.getElementById('reportModal').classList.remove('hidden');
});

// Close Modals via close buttons or clicking backdrop
document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.close).classList.add('hidden');
    });
});

document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
    });
});

function openClaimModal(id, title) {
    document.getElementById('claimItemId').value = id;
    document.getElementById('claimItemTitle').textContent = `Verifying ownership for: ${title}`;
    document.getElementById('claimModal').classList.remove('hidden');
}

// Submit New Item Report
document.getElementById('reportForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';

    try {
        const formData = new FormData(e.target);
        const res = await fetch('/api/items', { method: 'POST', body: formData });
        const result = await res.json();
        if (!res.ok) throw new Error(result.error || 'Failed to submit report');

        e.target.reset();
        document.getElementById('reportModal').classList.add('hidden');
        showToast('Report published successfully!');
        await fetchItems();
    } catch (err) {
        showToast(err.message, true);
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Report';
    }
});

// Submit Ownership Claim
document.getElementById('claimForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';

    try {
        const payload = {
            item_id: document.getElementById('claimItemId').value,
            claimant_name: document.getElementById('claimantName').value,
            roll_number: document.getElementById('claimantRoll').value,
            contact: document.getElementById('claimantContact').value,
            proof_description: document.getElementById('claimProof').value
        };
        const res = await fetch('/api/claim', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (!res.ok) throw new Error(result.error || 'Failed to submit claim');

        e.target.reset();
        document.getElementById('claimModal').classList.add('hidden');
        showToast('Claim submitted for verification!');
        await fetchItems();
    } catch (err) {
        showToast(err.message, true);
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Claim';
    }
});

// Admin Actions
async function updateStatus(id, status) {
    try {
        const res = await fetch(`/api/items/${id}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status, password: adminPassword })
        });
        if (!res.ok) throw new Error('Action failed');
        showToast(`Item marked as ${status}`);
        await fetchItems();
    } catch (err) {
        showToast(err.message, true);
    }
}

async function deleteItem(id) {
    if (!confirm('Delete this report permanently?')) return;
    try {
        const res = await fetch(`/api/items/${id}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: adminPassword })
        });
        if (!res.ok) throw new Error('Delete failed');
        showToast('Report deleted');
        await fetchItems();
    } catch (err) {
        showToast(err.message, true);
    }
}

// Search & Filter Listeners
searchInput.addEventListener('input', renderItems);
categoryFilter.addEventListener('change', renderItems);

document.querySelectorAll('#typeTabs .tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('#typeTabs .tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentTypeFilter = tab.dataset.type;
        renderItems();
    });
});

// Password-Protected Admin Mode Toggle (Default password: admin123)
toggleAdminBtn.addEventListener('click', async () => {
    if (!isAdmin) {
        const entered = prompt('Enter Admin Password (default: admin123):');
        if (!entered) return;

        const res = await fetch('/api/verify-admin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: entered })
        });

        if (!res.ok) {
            showToast('Incorrect admin password!', true);
            return;
        }
        adminPassword = entered;
        isAdmin = true;
        showToast('Admin Mode Enabled');
    } else {
        isAdmin = false;
        adminPassword = '';
        showToast('Admin Mode Disabled');
    }

    toggleAdminBtn.innerHTML = `<i data-lucide="shield"></i><span>Admin Mode: ${isAdmin ? 'ON' : 'OFF'}</span>`;
    toggleAdminBtn.classList.toggle('btn-primary', isAdmin);
    toggleAdminBtn.classList.toggle('btn-outline', !isAdmin);
    renderItems();
});

// Initialize icons and load data
if (window.lucide) lucide.createIcons();
fetchItems();
