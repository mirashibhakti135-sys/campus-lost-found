document.addEventListener('DOMContentLoaded', () => {
    let allItems = [];
    let currentTypeFilter = 'All';
    let isAdmin = false;
    let adminPassword = '';

    const itemsGrid = document.getElementById('itemsGrid');
    const searchInput = document.getElementById('searchInput');
    const categoryFilter = document.getElementById('categoryFilter');
    const toggleAdminBtn = document.getElementById('toggleAdminBtn');
    const adminBtnLabel = document.getElementById('adminBtnLabel');

    const CATEGORY_SVGS = {
        'Electronics': `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect><line x1="12" y1="18" x2="12.01" y2="18"></line></svg>`,
        'ID Cards & Documents': `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"></rect><circle cx="9" cy="10" r="2"></circle><line x1="15" y1="8" x2="17" y2="8"></line><line x1="15" y1="12" x2="17" y2="12"></line><line x1="7" y1="16" x2="17" y2="16"></line></svg>`,
        'Books & Notes': `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path></svg>`,
        'Accessories & Keys': `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"></path></svg>`,
        'Bags & Wallets': `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>`,
        'Other': `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path></svg>`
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

    function openReportModal() {
        const dateInput = document.querySelector('#reportForm input[name="date"]');
        if (dateInput && !dateInput.value) {
            dateInput.value = new Date().toISOString().split('T')[0];
        }
        document.getElementById('reportModal').classList.remove('hidden');
    }

    function openClaimModal(id, title) {
        document.getElementById('claimItemId').value = id;
        document.getElementById('claimItemTitle').textContent = `Verifying ownership for: ${title}`;
        document.getElementById('claimModal').classList.remove('hidden');
    }

    async function fetchItems() {
        try {
            const res = await fetch('/api/items');
            if (!res.ok) throw new Error('Failed to load items');
            allItems = await res.json();
            updateStats();
            renderItems();
        } catch (err) {
            itemsGrid.innerHTML = `
                <div class="empty-state">
                    <h3>Unable to connect to server</h3>
                    <p>Please refresh the page in a few seconds.</p>
                </div>
            `;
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
                    <h3>No matching items found</h3>
                    <p>Try clearing your search filters or click "Report Item" above to add a listing.</p>
                </div>
            `;
            return;
        }

        itemsGrid.innerHTML = filtered.map(item => {
            const typeBadge = item.type === 'Lost' ? 'badge-lost' : 'badge-found';
            const statusBadge =
                item.status === 'Open' ? 'badge-open' :
                item.status === 'Pending' ? 'badge-pending' : 'badge-claimed';

            const svgIcon = CATEGORY_SVGS[item.category] || CATEGORY_SVGS['Other'];

            const mediaHtml = item.image_path
                ? `<img src="${item.image_path}" alt="${escapeHtml(item.title)}" class="card-img">`
                : `<div class="card-illustration">
                       <div class="card-illustration-icon">${svgIcon}</div>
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
                        <button type="button" class="btn btn-success btn-sm" data-action="approve" data-id="${item.id}">Approve Claim</button>
                        <button type="button" class="btn btn-outline btn-sm" data-action="reopen" data-id="${item.id}">Reopen</button>
                        <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${item.id}">Delete</button>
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
                            <div class="meta-item">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                                <span>${escapeHtml(item.location)}</span>
                            </div>
                            <div class="meta-item">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                                <span>${escapeHtml(item.date)} &bull; By ${escapeHtml(item.reporter_name)}</span>
                            </div>
                        </div>
                        <p class="card-desc">${escapeHtml(item.description)}</p>
                        <div class="card-footer">
                            <span class="contact-chip">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                                ${escapeHtml(item.reporter_contact)}
                            </span>
                            ${item.status !== 'Claimed'
                                ? `<button type="button" class="btn btn-primary btn-sm" data-action="claim" data-id="${item.id}" data-title="${escapeHtml(item.title)}">Claim Item</button>`
                                : `<span style="font-size:0.82rem; font-weight:700; color:#16a34a;">✓ Resolved</span>`
                            }
                        </div>
                        ${adminControls}
                    </div>
                </article>
            `;
        }).join('');
    }

    // Event Delegation for all dynamic card buttons (Claim, Approve, Reopen, Delete)
    itemsGrid.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;

        const action = btn.dataset.action;
        const id = btn.dataset.id;

        if (action === 'claim') {
            openClaimModal(id, btn.dataset.title);
        } else if (action === 'approve') {
            await updateStatus(id, 'Claimed');
        } else if (action === 'reopen') {
            await updateStatus(id, 'Open');
        } else if (action === 'delete') {
            await deleteItem(id);
        }
    });

    // Header & Hero Report Buttons
    document.getElementById('openReportBtn').addEventListener('click', openReportModal);
    document.getElementById('heroReportBtn').addEventListener('click', openReportModal);

    // Close Modal Buttons & Backdrop Click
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

    // Admin Mode Modal Toggle
    toggleAdminBtn.addEventListener('click', () => {
        if (!isAdmin) {
            document.getElementById('adminPasswordInput').value = '';
            document.getElementById('adminModal').classList.remove('hidden');
            setTimeout(() => document.getElementById('adminPasswordInput').focus(), 50);
        } else {
            isAdmin = false;
            adminPassword = '';
            adminBtnLabel.textContent = 'Admin Mode: OFF';
            toggleAdminBtn.classList.remove('btn-primary');
            toggleAdminBtn.classList.add('btn-outline');
            showToast('Admin Mode Disabled');
            renderItems();
        }
    });

    document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const entered = document.getElementById('adminPasswordInput').value;
        try {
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
            adminBtnLabel.textContent = 'Admin Mode: ON';
            toggleAdminBtn.classList.remove('btn-outline');
            toggleAdminBtn.classList.add('btn-primary');
            document.getElementById('adminModal').classList.add('hidden');
            showToast('Admin Mode Enabled');
            renderItems();
        } catch (err) {
            showToast('Could not verify password.', true);
        }
    });

    // Load items on startup
    fetchItems();
});
