let allItems = [];
let currentTypeFilter = 'All';
let isAdmin = false;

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

function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3200);
}

async function fetchItems() {
    const res = await fetch('/api/items');
    allItems = await res.json();
    updateStats();
    renderItems();
}

function updateStats() {
    document.getElementById('statTotal').textContent = allItems.length;
    document.getElementById('statLost').textContent = allItems.filter(i => i.type === 'Lost').length;
    document.getElementById('statFound').textContent = allItems.filter(i => i.type === 'Found').length;
    document.getElementById('statClaimed').textContent = allItems.filter(i => i.status === 'Claimed').length;
}

function renderItems() {
    const query = searchInput.value.toLowerCase();
    const category = categoryFilter.value;

    const filtered = allItems.filter(item => {
        const matchesSearch =
            item.title.toLowerCase().includes(query) ||
            item.location.toLowerCase().includes(query) ||
            item.description.toLowerCase().includes(query);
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
        lucide.createIcons();
        return;
    }

    itemsGrid.innerHTML = filtered.map(item => {
        const typeBadge = item.type === 'Lost' ? 'badge-lost' : 'badge-found';
        const statusBadge =
            item.status === 'Open' ? 'badge-open' :
            item.status === 'Pending' ? 'badge-pending' : 'badge-claimed';

        const iconName = CATEGORY_ICONS[item.category] || 'package';

        const mediaHtml = item.image_path
            ? `<img src="${item.image_path}" alt="${item.title}" class="card-img">`
            : `<div class="card-illustration">
                   <div class="card-illustration-icon"><i data-lucide="${iconName}"></i></div>
                   <span>${item.category}</span>
               </div>`;

        const claimsHtml = item.claims && item.claims.length > 0
            ? item.claims.map(c => `
                <div class="claim-entry">
                    <strong>${c.claimant_name}</strong> (${c.roll_number}) &bull; ${c.contact}<br>
                    <em>Proof:</em> ${c.proof_description}
                </div>
            `).join('')
            : `<p style="margin-top:4px; color:#64748b;">No claims submitted yet.</p>`;

        const adminControls = isAdmin ? `
            <div class="admin-box">
                <strong>Admin Verification Panel:</strong>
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
                        <span class="badge ${typeBadge}">${item.type}</span>
                        <span class="badge ${statusBadge}">${item.status}</span>
                    </div>
                </div>
                <div class="card-body">
                    <span class="card-category-tag">${item.category}</span>
                    <h3>${item.title}</h3>
                    <div class="card-meta-list">
                        <div class="meta-item"><i data-lucide="map-pin"></i> <span>${item.location}</span></div>
                        <div class="meta-item"><i data-lucide="calendar"></i> <span>${item.date} &bull; Reported by ${item.reporter_name}</span></div>
                    </div>
                    <p class="card-desc">${item.description}</p>
                    <div class="card-footer">
                        <span class="contact-chip"><i data-lucide="phone"></i> ${item.reporter_contact}</span>
                        ${item.status !== 'Claimed'
                            ? `<button class="btn btn-primary btn-sm" onclick="openClaimModal(${item.id}, '${item.title.replace(/'/g, "\\'")}')">Claim Item</button>`
                            : `<span style="font-size:0.82rem; font-weight:700; color:#16a34a;">✓ Resolved</span>`
                        }
                    </div>
                    ${adminControls}
                </div>
            </article>
        `;
    }).join('');

    lucide.createIcons();
}

// Modal Handlers
document.getElementById('openReportBtn').addEventListener('click', () => {
    document.getElementById('reportModal').classList.remove('hidden');
});

document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.close).classList.add('hidden');
    });
});

function openClaimModal(id, title) {
    document.getElementById('claimItemId').value = id;
    document.getElementById('claimItemTitle').textContent = `Verifying ownership for: ${title}`;
    document.getElementById('claimModal').classList.remove('hidden');
}

// Form Submissions
document.getElementById('reportForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const res = await fetch('/api/items', { method: 'POST', body: formData });
    if (res.ok) {
        e.target.reset();
        document.getElementById('reportModal').classList.add('hidden');
        showToast('Report published successfully!');
        fetchItems();
    }
});

document.getElementById('claimForm').addEventListener('submit', async (e) => {
    e.preventDefault();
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
    if (res.ok) {
        e.target.reset();
        document.getElementById('claimModal').classList.add('hidden');
        showToast('Claim submitted for verification!');
        fetchItems();
    }
});

// Admin Actions
async function updateStatus(id, status) {
    await fetch(`/api/items/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
    });
    showToast(`Item marked as ${status}`);
    fetchItems();
}

async function deleteItem(id) {
    if (!confirm('Delete this report permanently?')) return;
    await fetch(`/api/items/${id}`, { method: 'DELETE' });
    showToast('Report deleted');
    fetchItems();
}

// Filter & Admin Listeners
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

toggleAdminBtn.addEventListener('click', () => {
    isAdmin = !isAdmin;
    toggleAdminBtn.innerHTML = `<i data-lucide="shield"></i><span>Admin Mode: ${isAdmin ? 'ON' : 'OFF'}</span>`;
    toggleAdminBtn.classList.toggle('btn-primary', isAdmin);
    toggleAdminBtn.classList.toggle('btn-outline', !isAdmin);
    renderItems();
});

// Initialize icons and load data
lucide.createIcons();
fetchItems();
