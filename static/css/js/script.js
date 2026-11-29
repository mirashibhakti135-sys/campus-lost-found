let allItems = [];
let currentTypeFilter = 'All';
let isAdmin = false;

const itemsGrid = document.getElementById('itemsGrid');
const searchInput = document.getElementById('searchInput');
const categoryFilter = document.getElementById('categoryFilter');
const toggleAdminBtn = document.getElementById('toggleAdminBtn');

// Fetch items from Flask backend
async function fetchItems() {
    const res = await fetch('/api/items');
    allItems = await res.json();
    updateStats();
    renderItems();
}

// Update dashboard counters
function updateStats() {
    document.getElementById('statTotal').textContent = allItems.length;
    document.getElementById('statLost').textContent = allItems.filter(i => i.type === 'Lost').length;
    document.getElementById('statFound').textContent = allItems.filter(i => i.type === 'Found').length;
    document.getElementById('statClaimed').textContent = allItems.filter(i => i.status === 'Claimed').length;
}

// Render filtered item cards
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
        itemsGrid.innerHTML = `<p style="color:#64748b;">No matching items found.</p>`;
        return;
    }

    itemsGrid.innerHTML = filtered.map(item => {
        const typeBadge = item.type === 'Lost' ? 'badge-lost' : 'badge-found';
        const statusBadge =
            item.status === 'Open' ? 'badge-open' :
            item.status === 'Pending' ? 'badge-pending' : 'badge-claimed';

        const imageHtml = item.image_path
            ? `<img src="${item.image_path}" alt="${item.title}" class="card-img">`
            : `<div class="card-placeholder">No Image Provided</div>`;

        const claimsHtml = item.claims && item.claims.length > 0
            ? item.claims.map(c => `
                <div class="claim-entry">
                    <strong>${c.claimant_name}</strong> (${c.roll_number}) - ${c.contact}<br>
                    <em>Proof:</em> ${c.proof_description}
                </div>
            `).join('')
            : `<p>No claims submitted yet.</p>`;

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
                ${imageHtml}
                <div class="card-body">
                    <div class="badges">
                        <span class="badge ${typeBadge}">${item.type}</span>
                        <span class="badge ${statusBadge}">${item.status}</span>
                    </div>
                    <h3>${item.title}</h3>
                    <div class="card-meta">
                        📍 ${item.location} &bull; 📅 ${item.date}<br>
                        🏷️ ${item.category} &bull; By ${item.reporter_name}
                    </div>
                    <p class="card-desc">${item.description}</p>
                    <div class="card-footer">
                        <span style="font-size:0.8rem; color:#64748b;">Contact: ${item.reporter_contact}</span>
                        ${item.status !== 'Claimed'
                            ? `<button class="btn btn-primary btn-sm" onclick="openClaimModal(${item.id}, '${item.title.replace(/'/g, "\\'")}')">Claim Item</button>`
                            : `<span style="font-size:0.82rem; font-weight:600; color:#16a34a;">Resolved</span>`
                        }
                    </div>
                    ${adminControls}
                </div>
            </article>
        `;
    }).join('');
}

// Modal Open/Close Handlers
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
    document.getElementById('claimItemTitle').textContent = `Item: ${title}`;
    document.getElementById('claimModal').classList.remove('hidden');
}

// Submit New Item Report
document.getElementById('reportForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const res = await fetch('/api/items', {
        method: 'POST',
        body: formData
    });
    if (res.ok) {
        e.target.reset();
        document.getElementById('reportModal').classList.add('hidden');
        fetchItems();
    }
});

// Submit Ownership Claim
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
    fetchItems();
}

async function deleteItem(id) {
    if (!confirm('Delete this report permanently?')) return;
    await fetch(`/api/items/${id}`, { method: 'DELETE' });
    fetchItems();
}

// Filter & Admin Toggle Listeners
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
    toggleAdminBtn.textContent = `Admin Mode: ${isAdmin ? 'ON' : 'OFF'}`;
    toggleAdminBtn.classList.toggle('btn-primary', isAdmin);
    toggleAdminBtn.classList.toggle('btn-outline', !isAdmin);
    renderItems();
});

// Initial load
fetchItems();