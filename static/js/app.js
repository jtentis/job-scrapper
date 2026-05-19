/**
 * JobSpy Frontend Application
 * Handles job search, filtering, pagination, and display
 */

// State management
const state = {
    currentPage: 1,
    perPage: 20,
    searchQuery: '',
    filters: {
        location: '',
        job_type: '',
        is_remote: false,
        min_salary: '',
        max_salary: ''
    },
    sortBy: 'date_newest',
    totalJobs: 0,
    totalPages: 0
};

// DOM Elements
const elements = {
    searchInput: document.getElementById('search-input'),
    locationFilter: document.getElementById('location-filter'),
    jobTypeFilter: document.getElementById('job-type-filter'),
    remoteFilter: document.getElementById('remote-filter'),
    minSalaryFilter: document.getElementById('min-salary-filter'),
    maxSalaryFilter: document.getElementById('max-salary-filter'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    sortSelect: document.getElementById('sort-select'),
    jobsContainer: document.getElementById('jobs-container'),
    pagination: document.getElementById('pagination'),
    resultInfo: document.getElementById('result-info'),
    jobsCount: document.getElementById('jobs-count'),
    lastUpdated: document.getElementById('last-updated'),
    modal: document.getElementById('job-modal'),
    modalClose: document.getElementById('modal-close'),
    modalBody: document.getElementById('modal-body')
};

// ============================================================================
// Initialization
// ============================================================================

document.addEventListener('DOMContentLoaded', async () => {
    console.log('App initializing...');
    
    // Load metadata
    await loadMetadata();
    
    // Attach event listeners
    attachEventListeners();
    
    // Initial load
    await fetchAndRenderJobs();
});

// ============================================================================
// Event Listeners
// ============================================================================

function attachEventListeners() {
    // Search (with debounce)
    let searchTimeout;
    elements.searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            state.searchQuery = e.target.value;
            state.currentPage = 1;
            fetchAndRenderJobs();
        }, 300);
    });

    // Filters
    elements.locationFilter.addEventListener('change', (e) => {
        state.filters.location = e.target.value;
        state.currentPage = 1;
        fetchAndRenderJobs();
    });

    elements.jobTypeFilter.addEventListener('change', (e) => {
        state.filters.job_type = e.target.value;
        state.currentPage = 1;
        fetchAndRenderJobs();
    });

    elements.remoteFilter.addEventListener('change', (e) => {
        state.filters.is_remote = e.target.checked;
        state.currentPage = 1;
        fetchAndRenderJobs();
    });

    elements.minSalaryFilter.addEventListener('change', (e) => {
        state.filters.min_salary = e.target.value;
        state.currentPage = 1;
        fetchAndRenderJobs();
    });

    elements.maxSalaryFilter.addEventListener('change', (e) => {
        state.filters.max_salary = e.target.value;
        state.currentPage = 1;
        fetchAndRenderJobs();
    });

    // Sort
    elements.sortSelect.addEventListener('change', (e) => {
        state.sortBy = e.target.value;
        state.currentPage = 1;
        fetchAndRenderJobs();
    });

    // Reset filters
    elements.resetFiltersBtn.addEventListener('click', () => {
        state.searchQuery = '';
        state.filters = {
            location: '',
            job_type: '',
            is_remote: false,
            min_salary: '',
            max_salary: ''
        };
        state.sortBy = 'date_newest';
        state.currentPage = 1;
        
        elements.searchInput.value = '';
        elements.locationFilter.value = '';
        elements.jobTypeFilter.value = '';
        elements.remoteFilter.checked = false;
        elements.minSalaryFilter.value = '';
        elements.maxSalaryFilter.value = '';
        elements.sortSelect.value = 'date_newest';
        
        fetchAndRenderJobs();
    });

    // Modal close
    elements.modalClose.addEventListener('click', closeModal);
    elements.modal.addEventListener('click', (e) => {
        if (e.target === elements.modal) closeModal();
    });
}

// ============================================================================
// API Calls
// ============================================================================

async function loadMetadata() {
    try {
        const response = await fetch('/api/metadata');
        const data = await response.json();
        
        elements.jobsCount.textContent = `${data.total_jobs} jobs`;
        
        if (data.timestamp) {
            const date = new Date(data.timestamp);
            const formatted = date.toLocaleString('en-US', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
            elements.lastUpdated.textContent = `Last updated: ${formatted}`;
        }
    } catch (error) {
        console.error('Error loading metadata:', error);
    }
}

async function fetchAndRenderJobs() {
    try {
        const jobs = await fetchJobs();
        renderJobs(jobs.jobs);
        updateResultInfo(jobs.total);
        renderPagination(jobs);
    } catch (error) {
        console.error('Error fetching jobs:', error);
        renderError('Failed to load jobs. Please try again.');
    }
}

async function fetchJobs() {
    const params = new URLSearchParams();
    
    if (state.searchQuery) params.append('search', state.searchQuery);
    if (state.filters.location) params.append('location', state.filters.location);
    if (state.filters.job_type) params.append('job_type', state.filters.job_type);
    if (state.filters.is_remote) params.append('is_remote', 'true');
    if (state.filters.min_salary) params.append('min_salary', state.filters.min_salary);
    if (state.filters.max_salary) params.append('max_salary', state.filters.max_salary);
    params.append('sort', state.sortBy);
    params.append('page', state.currentPage);
    params.append('per_page', state.perPage);
    
    const response = await fetch(`/api/jobs?${params.toString()}`);
    if (!response.ok) throw new Error('API error');
    
    const data = await response.json();
    state.totalJobs = data.total;
    state.totalPages = data.total_pages;
    
    return data;
}

async function fetchJobDetail(jobId) {
    const response = await fetch(`/api/jobs/${jobId}`);
    if (!response.ok) throw new Error('Failed to load job details');
    
    const data = await response.json();
    return data.job;
}

// ============================================================================
// Rendering Functions
// ============================================================================

function renderJobs(jobs) {
    if (jobs.length === 0) {
        elements.jobsContainer.innerHTML = `
            <div class="no-results">
                <div class="no-results-icon">🔍</div>
                <div class="no-results-title">No jobs found</div>
                <div>Try adjusting your search or filters</div>
            </div>
        `;
        return;
    }

    elements.jobsContainer.innerHTML = jobs.map(job => createJobCard(job)).join('');
    
    // Attach click handlers
    document.querySelectorAll('.job-card').forEach(card => {
        card.addEventListener('click', () => {
            const jobId = card.dataset.jobId;
            openJobModal(jobId);
        });
    });
}

function createJobCard(job) {
    const salaryRange = formatSalary(job.min_amount, job.max_amount, job.currency, job.interval);
    const date = formatDate(job.date_posted);
    
    const badges = [];
    if (job.job_type) badges.push(`<span class="badge">${capitalize(job.job_type)}</span>`);
    if (job.is_remote) badges.push(`<span class="badge remote">Remote</span>`);
    
    return `
        <div class="job-card" data-job-id="${job.id}">
            <div class="job-header">
                <div class="job-title">${escapeHtml(job.title)}</div>
                <div class="job-badges">${badges.join('')}</div>
            </div>
            <div class="job-company">${escapeHtml(job.company)}</div>
            <div class="job-meta">
                <span class="meta-item"><strong>📍 Location:</strong> ${escapeHtml(job.location || 'N/A')}</span>
                ${salaryRange ? `<span class="meta-item"><strong>💰 Salary:</strong> ${salaryRange}</span>` : ''}
            </div>
            <div class="job-description">${escapeHtml(job.description_preview)}</div>
            <div class="job-footer">
                <span class="job-date">${date}</span>
                <span class="job-salary">${salaryRange || 'Not specified'}</span>
            </div>
        </div>
    `;
}

function updateResultInfo(total) {
    const start = (state.currentPage - 1) * state.perPage + 1;
    const end = Math.min(state.currentPage * state.perPage, total);
    elements.resultInfo.textContent = 
        total === 0 ? '0 jobs found' : `Showing ${start}-${end} of ${total} jobs`;
}

function renderPagination(data) {
    const { page, total_pages } = data;
    let html = '';
    
    // Previous button
    html += `
        <button class="pagination-btn" ${page === 1 ? 'disabled' : ''} 
                onclick="changePage(${page - 1})">
            ← Previous
        </button>
    `;
    
    // Page info
    html += `<span class="pagination-info">Page ${page} of ${total_pages}</span>`;
    
    // Next button
    html += `
        <button class="pagination-btn" ${page === total_pages ? 'disabled' : ''} 
                onclick="changePage(${page + 1})">
            Next →
        </button>
    `;
    
    elements.pagination.innerHTML = html;
}

function renderError(message) {
    elements.jobsContainer.innerHTML = `
        <div class="no-results">
            <div class="no-results-icon">⚠️</div>
            <div class="no-results-title">Error</div>
            <div>${escapeHtml(message)}</div>
        </div>
    `;
}

// ============================================================================
// Modal Functions
// ============================================================================

async function openJobModal(jobId) {
    try {
        const job = await fetchJobDetail(jobId);
        renderJobDetail(job);
        elements.modal.classList.add('active');
    } catch (error) {
        console.error('Error loading job details:', error);
        alert('Failed to load job details');
    }
}

function closeModal() {
    elements.modal.classList.remove('active');
    elements.modalBody.innerHTML = '';
}

function renderJobDetail(job) {
    const salaryRange = formatSalary(job.min_amount, job.max_amount, job.currency, job.interval);
    const postedDate = formatDate(job.date_posted);
    
    const skills = job.skills ? (Array.isArray(job.skills) ? job.skills.join(', ') : job.skills) : 'N/A';
    const emails = job.emails ? (Array.isArray(job.emails) ? job.emails.join(', ') : job.emails) : 'N/A';
    
    elements.modalBody.innerHTML = `
        <div class="job-detail-header">
            <div class="job-detail-title">${escapeHtml(job.title)}</div>
            <div class="job-detail-company">${escapeHtml(job.company)}</div>
            <div class="job-detail-meta">
                <div class="job-detail-meta-item">
                    <div class="job-detail-meta-label">Location</div>
                    <div class="job-detail-meta-value">${escapeHtml(job.location || 'N/A')}</div>
                </div>
                <div class="job-detail-meta-item">
                    <div class="job-detail-meta-label">Salary</div>
                    <div class="job-detail-meta-value">${salaryRange || 'Not specified'}</div>
                </div>
                <div class="job-detail-meta-item">
                    <div class="job-detail-meta-label">Job Type</div>
                    <div class="job-detail-meta-value">${capitalize(job.job_type || 'N/A')}</div>
                </div>
                <div class="job-detail-meta-item">
                    <div class="job-detail-meta-label">Posted</div>
                    <div class="job-detail-meta-value">${postedDate}</div>
                </div>
                <div class="job-detail-meta-item">
                    <div class="job-detail-meta-label">Remote</div>
                    <div class="job-detail-meta-value">${job.is_remote ? 'Yes' : 'No'}</div>
                </div>
                <div class="job-detail-meta-item">
                    <div class="job-detail-meta-label">Job Level</div>
                    <div class="job-detail-meta-value">${job.job_level ? capitalize(job.job_level) : 'N/A'}</div>
                </div>
            </div>
        </div>

        ${job.company_url ? `
            <div class="job-detail-section">
                <div class="job-detail-section-title">Company</div>
                <div>
                    ${job.company_logo ? `<img src="${escapeHtml(job.company_logo)}" alt="${escapeHtml(job.company)}" style="max-width: 100px; margin-bottom: 10px;">` : ''}
                    ${job.company_description ? `<p style="margin-bottom: 8px;">${escapeHtml(job.company_description.substring(0, 300))}</p>` : ''}
                    ${job.company_industry ? `<p><strong>Industry:</strong> ${escapeHtml(job.company_industry)}</p>` : ''}
                </div>
            </div>
        ` : ''}

        <div class="job-detail-section">
            <div class="job-detail-section-title">Job Description</div>
            <div class="job-description-full">${renderMarkdown(job.description || 'No description available')}</div>
        </div>

        ${job.skills ? `
            <div class="job-detail-section">
                <div class="job-detail-section-title">Required Skills</div>
                <div>${escapeHtml(skills)}</div>
            </div>
        ` : ''}

        ${job.emails ? `
            <div class="job-detail-section">
                <div class="job-detail-section-title">Contact Emails</div>
                <div>${escapeHtml(emails)}</div>
            </div>
        ` : ''}

        <div class="job-detail-actions">
            ${job.job_url ? `
                <a href="${escapeHtml(job.job_url)}" target="_blank" class="btn-link">
                    Open Job Posting →
                </a>
            ` : ''}
            <button class="btn-copy" onclick="copyToClipboard('${escapeJsString(job.job_url || '')}')">
                Copy Job URL
            </button>
        </div>
    `;
}

// ============================================================================
// Utility Functions
// ============================================================================

function changePage(page) {
    state.currentPage = page;
    fetchAndRenderJobs();
    window.scrollTo(0, 0);
}

function formatSalary(min, max, currency = 'USD', interval = 'yearly') {
    if (!min && !max) return null;
    
    const curr = currency ? `${currency} ` : '';
    const period = interval === 'yearly' ? '/year' : 
                   interval === 'hourly' ? '/hr' : 
                   interval === 'monthly' ? '/month' : '';
    
    if (min && max) {
        return `${curr}${formatNumber(min)} - ${formatNumber(max)}${period}`;
    } else if (min) {
        return `${curr}${formatNumber(min)}${period}`;
    } else if (max) {
        return `${curr}${formatNumber(max)}${period}`;
    }
    return null;
}

function formatNumber(num) {
    return new Intl.NumberFormat('en-US').format(Math.round(num));
}

function formatDate(dateString) {
    if (!dateString) return 'Unknown';
    
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1).replace(/_/g, ' ');
}

function escapeHtml(text) {
    if (!text) return '';
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}

function renderMarkdown(markdownText) {
    if (!markdownText) return 'No description available';
    
    try {
        // Configure marked options
        marked.setOptions({
            breaks: true,
            gfm: true,
            pedantic: false,
        });
        
        // Parse markdown to HTML
        const html = marked.parse(markdownText);
        
        // Sanitize HTML to prevent XSS - only allow safe tags
        const container = document.createElement('div');
        container.innerHTML = html;
        
        // Remove potentially dangerous attributes and tags
        const sanitize = (node) => {
            if (node.nodeType === Node.TEXT_NODE) return;
            
            // Remove script, style, iframe tags
            if (['SCRIPT', 'STYLE', 'IFRAME'].includes(node.tagName)) {
                node.remove();
                return;
            }
            
            // Remove dangerous attributes
            const dangerousAttrs = ['onclick', 'onerror', 'onload', 'onmouseover'];
            dangerousAttrs.forEach(attr => {
                if (node.hasAttribute(attr)) {
                    node.removeAttribute(attr);
                }
            });
            
            // Make links open in new tab
            if (node.tagName === 'A') {
                node.setAttribute('target', '_blank');
                node.setAttribute('rel', 'noopener noreferrer');
            }
            
            // Process children
            Array.from(node.childNodes).forEach(child => sanitize(child));
        };
        
        sanitize(container);
        return container.innerHTML;
    } catch (error) {
        console.error('Error rendering markdown:', error);
        return escapeHtml(markdownText);
    }
}

function escapeJsString(str) {
    return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"');
}

function copyToClipboard(text) {
    if (!text) {
        alert('No URL to copy');
        return;
    }
    
    navigator.clipboard.writeText(text).then(() => {
        alert('Job URL copied to clipboard!');
    }).catch(err => {
        console.error('Failed to copy:', err);
        alert('Failed to copy URL');
    });
}
