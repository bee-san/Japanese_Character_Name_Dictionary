// === Dictionary Settings State ===
const settings = {
    honorifics: true,
    image: true,
    tag: true,
    description: true,
    traits: true,
    spoilers: true,
    seiyuu: true,
};

const DEFAULT_VNDB_STATUSES = ['playing'];
const DEFAULT_ANILIST_STATUSES = ['current'];
const STATUS_LABELS = {
    playing: 'Current',
    current: 'Current',
    finished: 'Completed',
    completed: 'Completed',
    wishlist: 'Wishlist',
    planning: 'Planning',
    paused: 'Paused',
    dropped: 'Dropped',
};

function toggleSetting(key) {
    settings[key] = !settings[key];

    // If description is disabled, spoilers implicitly off
    if (key === 'description' && !settings.description) {
        settings.spoilers = true; // reset so re-enabling description shows spoilers
    }

    saveSettings();
    updatePreviewCard();
}

function saveSettings() {
    try {
        localStorage.setItem('beeCharDict_settings', JSON.stringify(settings));
    } catch (e) {}
}

function loadSettings() {
    try {
        const saved = localStorage.getItem('beeCharDict_settings');
        if (saved) {
            const parsed = JSON.parse(saved);
            Object.assign(settings, parsed);
        }
    } catch (e) {}
}

function updatePreviewCard() {
    const sections = {
        honorifics: document.getElementById('preview-honorifics'),
        image: document.getElementById('preview-image'),
        tag: document.getElementById('preview-tag'),
        description: document.getElementById('preview-description'),
        traits: document.getElementById('preview-traits'),
        seiyuu: document.getElementById('preview-seiyuu'),
    };

    for (const [key, el] of Object.entries(sections)) {
        if (!el) continue;
        const enabled = settings[key];
        el.classList.toggle('disabled', !enabled);
        const btn = el.querySelector('.toggle-btn');
        if (btn) {
            btn.textContent = enabled ? '\u274c' : '\u2705';
            btn.title = enabled ? 'Click to disable' : 'Click to re-enable';
        }
    }

    // Grey out the ちゃん suffix in the header when honorifics are off
    const honorificSuffix = document.getElementById('header-honorific-suffix');
    if (honorificSuffix) {
        honorificSuffix.style.color = settings.honorifics ? '' : '#ccc';
    }

    // Dim the "primary" tag in the header when role badge (tag) is off
    const primaryTag = document.getElementById('header-primary-tag');
    if (primaryTag) {
        primaryTag.style.opacity = settings.tag ? '' : '0.2';
        primaryTag.style.filter = settings.tag ? '' : 'grayscale(1)';
    }

    // Spoiler toggle (nested under description)
    const spoilerEl = document.getElementById('preview-spoilers');
    const spoilerWrapper = document.getElementById('spoiler-wrapper');
    if (spoilerWrapper) {
        // Hide the whole spoiler block when description is off
        spoilerWrapper.style.display = settings.description ? '' : 'none';
    }
    if (spoilerEl) {
        const enabled = settings.spoilers;
        spoilerEl.classList.toggle('disabled', !enabled);
        const btn = spoilerEl.querySelector('.toggle-btn');
        if (btn) {
            btn.textContent = enabled ? '\u274c' : '\u2705';
            btn.title = enabled ? 'Click to disable (hide spoilers)' : 'Click to re-enable (show spoilers)';
        }
    }

}

// Build query param string from non-default settings
function settingsParams() {
    const parts = [];
    if (!settings.honorifics) parts.push('honorifics=false');
    if (!settings.image) parts.push('image=false');
    if (!settings.tag) parts.push('tag=false');
    if (!settings.description) parts.push('description=false');
    if (!settings.traits) parts.push('traits=false');
    if (!settings.spoilers) parts.push('spoilers=false');
    if (!settings.seiyuu) parts.push('seiyuu=false');
    return parts.join('&');
}

function selectedShelfStatuses(source) {
    return Array.from(document.querySelectorAll(`input[data-status-source="${source}"]:checked`))
        .map(input => input.value);
}

function appendShelfStatusParts(parts) {
    const vndbStatuses = selectedShelfStatuses('vndb');
    const anilistStatuses = selectedShelfStatuses('anilist');
    if (vndbStatuses.join(',') !== DEFAULT_VNDB_STATUSES.join(',')) {
        parts.push('vndb_status=' + encodeURIComponent(vndbStatuses.join(',')));
    }
    if (anilistStatuses.join(',') !== DEFAULT_ANILIST_STATUSES.join(',')) {
        parts.push('anilist_status=' + encodeURIComponent(anilistStatuses.join(',')));
    }
}

function toggleShelfOptions() {
    const options = document.getElementById('shelfOptions');
    const toggle = document.getElementById('shelfToggle');
    const expanded = options.hidden;
    options.hidden = !expanded;
    toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
}

function onShelfStatusChange(input) {
    const source = input.dataset.statusSource;
    const selected = selectedShelfStatuses(source);
    if (selected.length === 0) {
        input.checked = true;
    }
    input.closest('.shelf-chip')?.classList.toggle('active', input.checked);
    updateShelfSummary();
}

function updateShelfSummary() {
    document.querySelectorAll('.shelf-chip').forEach(chip => {
        const input = chip.querySelector('input');
        chip.classList.toggle('active', Boolean(input?.checked));
    });

    const labels = Array.from(document.querySelectorAll('input[data-status-source]:checked'))
        .map(input => input.dataset.summaryLabel || statusLabel(input.value))
        .filter((label, index, all) => all.indexOf(label) === index);
    const summary = labels.length <= 2
        ? labels.join(', ')
        : `${labels.slice(0, 2).join(', ')} +${labels.length - 2}`;
    document.getElementById('shelfSummary').textContent = summary || 'Current titles';
}

// === Fetch and display build timestamp ===
fetch('/api/build-info')
    .then(r => r.json())
    .then(data => {
        if (data.build_time && data.build_time !== 'unknown') {
            document.getElementById('buildInfo').textContent = 'Build: ' + data.build_time;
        }
    })
    .catch(() => {});

// === Tab switching ===
document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
    });
});

// === Manual tab: dynamic entry rows ===
let manualEntryCounter = 0;

function attachManualMediaAutocomplete(row) {
    if (!window.BeeMediaAutocomplete) return;
    window.BeeMediaAutocomplete.attach(row, {
        validate: validateManualId,
    });
}

function addManualEntry() {
    const container = document.getElementById('manualEntries');
    const row = document.createElement('div');
    row.className = 'manual-entry-row';
    const idx = manualEntryCounter++;

    row.innerHTML = `
        <div class="entry-source">
            <label>Source</label>
            <select data-field="source" onchange="onEntrySourceChange(this)">
                <option value="vndb">VNDB</option>
                <option value="anilist">AniList</option>
            </select>
        </div>
        <div class="entry-media-type hidden" data-wrapper="media-type">
            <label>Type</label>
            <select data-field="media_type">
                <option value="ANIME">Anime</option>
                <option value="MANGA">Manga / LN</option>
            </select>
        </div>
        <div class="entry-id">
            <label>Title or ID</label>
            <input type="text" data-field="id" placeholder="e.g., Steins;Gate, v17, 9253, or https://anilist.co/anime/9253" oninput="validateManualId(this)">
            <div class="input-hint"></div>
        </div>
        <button type="button" class="remove-entry-btn" onclick="removeManualEntry(this)" title="Remove entry">&times;</button>
    `;

    container.appendChild(row);
    attachManualMediaAutocomplete(row);
    updateRemoveButtons();
}

function removeManualEntry(btn) {
    const row = btn.closest('.manual-entry-row');
    row.remove();
    updateRemoveButtons();
}

function onEntrySourceChange(select) {
    const row = select.closest('.manual-entry-row');
    const mtWrapper = row.querySelector('[data-wrapper="media-type"]');
    mtWrapper.classList.toggle('hidden', select.value !== 'anilist');
    // Re-validate the media ID for the new source
    const idInput = row.querySelector('[data-field="id"]');
    if (idInput && idInput.value.trim()) validateManualId(idInput);
    if (window.BeeMediaAutocomplete) {
        window.BeeMediaAutocomplete.refresh(row);
    }
}

function updateRemoveButtons() {
    const rows = document.querySelectorAll('.manual-entry-row');
    rows.forEach(row => {
        const btn = row.querySelector('.remove-entry-btn');
        btn.classList.toggle('hidden', rows.length <= 1);
    });
}

function getManualEntries() {
    const rows = document.querySelectorAll('.manual-entry-row');
    const entries = [];
    rows.forEach(row => {
        const source = row.querySelector('[data-field="source"]').value;
        const id = row.querySelector('[data-field="id"]').value.trim();
        const mediaType = row.querySelector('[data-field="media_type"]').value;
        if (id) {
            const entry = { source, id };
            if (source === 'anilist') {
                entry.media_type = mediaType;
            }
            entries.push(entry);
        }
    });
    return entries;
}

// === Shared generate button: dispatch based on active tab ===
function generateDictionary() {
    const activeTab = document.querySelector('.tab.active');
    if (activeTab && activeTab.dataset.tab === 'manual') {
        generateFromManual();
    } else {
        generateFromUsername();
    }
}

// === Username tab: keep Fetch off until there is something to fetch ===
let listsBusy = false;

function updateFetchButton() {
    const inputs = [document.getElementById('vndbUser'), document.getElementById('anilistUser')];
    const empty = inputs.every(input => !input.value.trim());
    const invalid = inputs.some(input => input.classList.contains('input-warn'));

    document.getElementById('fetchListsBtn').disabled = listsBusy || empty || invalid;

    let message = '';
    if (empty) message = 'Enter at least one username or profile link to fetch lists.';
    else if (invalid) message = 'Fix the field with the warning above to fetch lists.';
    document.getElementById('fetchHint').textContent = message;
}

function setListsBusy(busy) {
    listsBusy = busy;
    updateFetchButton();
}

function onUserInput() {
    validateVndbUser();
    validateAnilistUser();
    updateFetchButton();
}

// === Username tab: Fetch lists ===
async function fetchLists() {
    const vndbUser = document.getElementById('vndbUser').value.trim();
    const anilistUser = document.getElementById('anilistUser').value.trim();
    const status = document.getElementById('statusUsername');
    const fetchBtn = document.getElementById('fetchListsBtn');
    const preview = document.getElementById('mediaPreview');

    if (!vndbUser && !anilistUser) {
        status.textContent = 'Please enter at least one username.';
        status.className = 'status show error';
        return;
    }

    // Run validation — show hints but don't block (user may dismiss)
    const vndbOk = validateVndbUser();
    const anilistOk = validateAnilistUser();
    if (!vndbOk || !anilistOk) {
        status.textContent = 'Check the warnings above — you may have pasted a media URL instead of a username.';
        status.className = 'status show error';
        return;
    }

    if (!vndbUser && !anilistUser) {
        status.textContent = 'Please enter at least one username.';
        status.className = 'status show error';
        return;
    }

    setListsBusy(true);
    fetchBtn.textContent = 'Fetching...';
    status.textContent = 'Fetching user lists...';
    status.className = 'status show loading';
    preview.classList.remove('show');

    try {
        let url = '/api/user-lists?';
        const params = [];
        if (vndbUser) params.push('vndb_user=' + encodeURIComponent(vndbUser));
        if (anilistUser) params.push('anilist_user=' + encodeURIComponent(anilistUser));
        appendShelfStatusParts(params);
        url += params.join('&');

        const response = await fetch(url);
        const data = await response.json();

        if (data.error) {
            throw new Error(data.error);
        }

        const entries = data.entries || [];

        if (entries.length === 0) {
            status.textContent = 'No selected titles found. Try including another status or check that your profile lists are public.';
            status.className = 'status show error';
            return;
        }

        // Show preview
        const header = document.getElementById('mediaPreviewHeader');
        header.textContent = `Selected Titles (${entries.length})`;

        const list = document.getElementById('mediaPreviewList');
        list.innerHTML = '';

        entries.forEach(entry => {
            const item = document.createElement('div');
            item.className = 'media-item';

            const badgeClass = entry.source === 'vndb' ? 'vndb' : entry.media_type;
            const badgeText = entry.source === 'vndb' ? 'VN' :
                entry.media_type === 'anime' ? 'Anime' : 'Manga';

            item.innerHTML = `
                <span class="title">${escapeHtml(entry.title)}</span>
                ${entry.title_romaji && entry.title_romaji !== entry.title
                    ? `<span class="romaji">${escapeHtml(entry.title_romaji)}</span>`
                    : ''}
                <span class="badge ${badgeClass}">${badgeText}</span>
                ${entry.status ? `<span class="shelf-label">List: ${escapeHtml(statusLabel(entry.status))}</span>` : ''}
            `;
            list.appendChild(item);
        });

        preview.classList.add('show');

        let msg = `Found ${entries.length} selected title${entries.length !== 1 ? 's' : ''}.`;
        if (data.errors && data.errors.length > 0) {
            msg += ` (Warnings: ${data.errors.join('; ')})`;
        }
        status.textContent = msg;
        status.className = 'status show success';

    } catch (err) {
        status.textContent = `Error: ${err.message}`;
        status.className = 'status show error';
    } finally {
        setListsBusy(false);
        fetchBtn.textContent = 'Fetch Lists & Preview';
    }
}

// === Username tab: Generate dictionary with SSE progress ===
function generateFromUsername() {
    const vndbUser = document.getElementById('vndbUser').value.trim();
    const anilistUser = document.getElementById('anilistUser').value.trim();
    const status = document.getElementById('statusUsername');
    const genBtn = document.getElementById('generateBtn');
    const progressContainer = document.getElementById('progressContainer');
    const progressBar = document.getElementById('progressBar');

    // Validate inputs before generating
    const vndbOk = validateVndbUser();
    const anilistOk = validateAnilistUser();
    if (!vndbOk || !anilistOk) {
        status.textContent = 'Check the warnings above — you may have pasted a media URL instead of a username.';
        status.className = 'status show error';
        return;
    }

    genBtn.disabled = true;
    genBtn.textContent = 'Generating...';
    setListsBusy(true);
    progressContainer.classList.add('show');
    progressBar.style.width = '0%';
    progressBar.textContent = '';
    status.innerHTML = 'Starting dictionary generation... Sorry for the wait — we rate-limit our requests to be kind to VNDB and AniList, who generously provide their APIs for free.';
    status.className = 'status show loading';

    let url = '/api/generate-stream?';
    const params = [];
    if (vndbUser) params.push('vndb_user=' + encodeURIComponent(vndbUser));
    if (anilistUser) params.push('anilist_user=' + encodeURIComponent(anilistUser));
    appendShelfStatusParts(params);
    const sp = settingsParams();
    if (sp) params.push(sp);
    url += params.join('&');

    const eventSource = new EventSource(url);

    eventSource.addEventListener('progress', (e) => {
        const data = JSON.parse(e.data);
        const pct = Math.round((data.current / data.total) * 100);
        progressBar.style.width = pct + '%';
        progressBar.textContent = `${data.current}/${data.total}`;
        status.textContent = `Processing ${data.current}/${data.total}: ${data.title}`;
        status.className = 'status show loading';
    });

    eventSource.addEventListener('complete', async (e) => {
        eventSource.close();
        const data = JSON.parse(e.data);
        progressBar.style.width = '100%';
        progressBar.textContent = 'Done!';
        status.textContent = 'Downloading dictionary...';

        try {
            const response = await fetch('/api/download?token=' + encodeURIComponent(data.token));
            if (!response.ok) throw new Error('Download failed');

            const blob = await response.blob();
            const downloadUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = 'bee_characters.zip';
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(downloadUrl);

            status.textContent = 'Dictionary downloaded! Import the ZIP into Yomitan.';
            status.className = 'status show success';
        } catch (err) {
            status.textContent = `Download error: ${err.message}`;
            status.className = 'status show error';
        } finally {
            genBtn.disabled = false;
            genBtn.textContent = 'Generate Dictionary';
            setListsBusy(false);
        }
    });

    eventSource.addEventListener('error', (e) => {
        if (e.data) {
            const data = JSON.parse(e.data);
            status.textContent = `Error: ${data.error}`;
        } else {
            status.textContent = 'Connection error. Please try again.';
        }
        status.className = 'status show error';
        eventSource.close();
        genBtn.disabled = false;
        genBtn.textContent = 'Generate Dictionary';
        setListsBusy(false);
        progressContainer.classList.remove('show');
    });

    eventSource.onerror = () => {
        if (genBtn.disabled) {
            eventSource.close();
            status.textContent = 'Connection lost. Please try again.';
            status.className = 'status show error';
            genBtn.disabled = false;
            genBtn.textContent = 'Generate Dictionary';
            setListsBusy(false);
            progressContainer.classList.remove('show');
        }
    };
}

// === Manual tab: Media generation (single or multi-entry) ===
async function generateFromManual() {
    const entries = getManualEntries();
    const genBtn = document.getElementById('generateBtn');
    const status = document.getElementById('statusManual');

    if (entries.length === 0) {
        status.textContent = 'Please enter at least one media ID.';
        status.className = 'status show error';
        return;
    }

    // Validate all manual entry IDs
    let allValid = true;
    document.querySelectorAll('.manual-entry-row').forEach(row => {
        const idInput = row.querySelector('[data-field="id"]');
        if (idInput && idInput.value.trim()) {
            if (!validateManualId(idInput)) allValid = false;
        }
    });
    if (!allValid) {
        status.textContent = 'Fix the validation errors above before generating.';
        status.className = 'status show error';
        return;
    }

    genBtn.disabled = true;
    genBtn.textContent = 'Generating...';
    status.innerHTML = 'Fetching characters and building dictionary... Sorry for the wait — we rate-limit our requests to be kind to VNDB and AniList, who generously provide their APIs for free.';
    status.className = 'status show loading';

    try {
        let url;
        if (entries.length === 1) {
            // Single entry: use backward-compatible source+id params
            const e = entries[0];
            url = `/api/yomitan-dict?source=${e.source}&id=${encodeURIComponent(e.id)}`;
            if (e.source === 'anilist' && e.media_type) {
                url += `&media_type=${e.media_type}`;
            }
        } else {
            // Multiple entries: encode as JSON array
            url = `/api/yomitan-dict?entries=${encodeURIComponent(JSON.stringify(entries))}`;
        }
        const sp = settingsParams();
        if (sp) url += '&' + sp;

        const response = await fetch(url);

        if (!response.ok) {
            const text = await response.text();
            throw new Error(text || `HTTP ${response.status}`);
        }

        const blob = await response.blob();
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        if (entries.length === 1) {
            a.download = `yomitan_${entries[0].source}_${entries[0].id}.zip`;
        } else {
            a.download = 'bee_characters.zip';
        }
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(downloadUrl);

        status.textContent = 'Dictionary downloaded! Import the ZIP into Yomitan.';
        status.className = 'status show success';
    } catch (err) {
        status.textContent = `Error: ${err.message}`;
        status.className = 'status show error';
    } finally {
        genBtn.disabled = false;
        genBtn.textContent = 'Generate Dictionary';
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function statusLabel(status) {
    return STATUS_LABELS[String(status || '').toLowerCase()] || 'Current';
}

// === Input Validation ===

// Patterns for detecting media URLs/IDs pasted into the wrong field
const VNDB_VN_URL_RE = /^(?:https?:\/\/)?(?:www\.)?vndb\.org\/v\d+/i;
const VNDB_VN_ID_RE = /^v\d+$/i;
const ANILIST_MEDIA_URL_RE = /^(?:https?:\/\/)?(?:www\.)?anilist\.co\/(anime|manga)\/\d+/i;

function setHint(el, input, message, level) {
    el.innerHTML = message;
    el.className = 'input-hint show ' + level;
    input.classList.remove('input-warn', 'input-error');
    input.classList.add(level === 'warn' ? 'input-warn' : level === 'error' ? 'input-error' : '');
}

function clearHint(el, input) {
    el.innerHTML = '';
    el.className = 'input-hint';
    input.classList.remove('input-warn', 'input-error');
}

function switchToManualTab() {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    const manualTab = document.querySelector('[data-tab="manual"]');
    manualTab.classList.add('active');
    document.getElementById('tab-manual').classList.add('active');
}

function switchToUsernameTab() {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    const usernameTab = document.querySelector('[data-tab="username"]');
    usernameTab.classList.add('active');
    document.getElementById('tab-username').classList.add('active');
}

function validateVndbUser() {
    const input = document.getElementById('vndbUser');
    const hint = document.getElementById('vndbUserHint');
    const val = input.value.trim();

    if (!val) { clearHint(hint, input); return true; }

    // Detect VN URL (vndb.org/v17) pasted into username field
    if (VNDB_VN_URL_RE.test(val) || VNDB_VN_ID_RE.test(val)) {
        const label = VNDB_VN_URL_RE.test(val) ? 'a VN URL' : 'a VN ID';
        setHint(hint, input, `This looks like ${label}, not a username. Use the <a onclick="switchToManualTab()">Media ID tab</a> instead.`, 'warn');
        return false;
    }

    clearHint(hint, input);
    return true;
}

function validateAnilistUser() {
    const input = document.getElementById('anilistUser');
    const hint = document.getElementById('anilistUserHint');
    const val = input.value.trim();

    if (!val) { clearHint(hint, input); return true; }

    // Detect AniList media URL (anilist.co/anime/9253) pasted into username field
    if (ANILIST_MEDIA_URL_RE.test(val)) {
        setHint(hint, input, 'This looks like a media URL, not a username. Use the <a onclick="switchToManualTab()">Media ID tab</a> instead.', 'warn');
        return false;
    }

    // Detect bare numeric ID that's likely a media ID
    if (/^\d+$/.test(val)) {
        setHint(hint, input, 'This looks like a media ID, not a username. Use the <a onclick="switchToManualTab()">Media ID tab</a> if you meant a media ID.', 'warn');
        return false;
    }

    clearHint(hint, input);
    return true;
}

function validateManualId(input) {
    const row = input.closest('.manual-entry-row');
    const sourceSelect = row.querySelector('[data-field="source"]');
    const val = input.value.trim();
    let hint = row.querySelector('.entry-id .input-hint');

    // Create hint element if it doesn't exist yet
    if (!hint) {
        hint = document.createElement('div');
        hint.className = 'input-hint';
        row.querySelector('.entry-id').appendChild(hint);
    }

    if (!val) { clearHint(hint, input); return true; }

    // Always reject username-style URLs regardless of source
    if (/^(?:https?:\/\/)?(?:www\.)?vndb\.org\/u\d+/i.test(val) || /^u\d+$/i.test(val)) {
        setHint(hint, input, 'This looks like a VNDB user ID. Use the <a onclick="switchToUsernameTab()">Username tab</a> for user-based generation.', 'warn');
        return false;
    }
    if (/^(?:https?:\/\/)?(?:www\.)?anilist\.co\/user\//i.test(val)) {
        setHint(hint, input, 'This looks like a user profile URL. Use the <a onclick="switchToUsernameTab()">Username tab</a> for user-based generation.', 'warn');
        return false;
    }

    // Auto-detect source from a pasted VNDB URL — switch source dropdown automatically
    if (VNDB_VN_URL_RE.test(val)) {
        if (sourceSelect.value !== 'vndb') {
            sourceSelect.value = 'vndb';
            onEntrySourceChange(sourceSelect);
        }
        clearHint(hint, input);
        return true;
    }

    // Auto-detect source from a pasted AniList URL — switch source and media type automatically
    if (ANILIST_MEDIA_URL_RE.test(val)) {
        if (sourceSelect.value !== 'anilist') {
            sourceSelect.value = 'anilist';
            onEntrySourceChange(sourceSelect);
        }
        const match = val.match(ANILIST_MEDIA_URL_RE);
        if (match) {
            const mediaTypeSelect = row.querySelector('[data-field="media_type"]');
            if (mediaTypeSelect) {
                mediaTypeSelect.value = match[1].toUpperCase() === 'ANIME' ? 'ANIME' : 'MANGA';
            }
        }
        clearHint(hint, input);
        return true;
    }

    // Source-specific validation for plain IDs
    const source = sourceSelect.value;

    if (source === 'vndb') {
        if (VNDB_VN_ID_RE.test(val) || /^\d+$/.test(val)) {
            clearHint(hint, input);
            return true;
        }
        setHint(hint, input, 'Choose a VNDB suggestion, or enter a VN ID like <b>v17</b>, <b>17</b>, or a vndb.org URL.', 'error');
        return false;
    }

    if (source === 'anilist') {
        if (/^\d+$/.test(val)) {
            clearHint(hint, input);
            return true;
        }
        setHint(hint, input, 'Choose an AniList suggestion, or enter a numeric AniList ID like <b>9253</b> or an anilist.co URL.', 'error');
        return false;
    }

    return true;
}

// Initialize the preview card toggles and first manual entry row on load
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    updatePreviewCard();
    addManualEntry();
    updateShelfSummary();
});

// Browsers can put earlier text back into the fields after a reload or "Back".
window.addEventListener('pageshow', onUserInput);
