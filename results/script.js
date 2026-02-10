document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const initialTarget = params.get('target');

    if (!initialTarget) {
        alert('No target domain specified.');
        return;
    }

    document.getElementById('target-domain').textContent = initialTarget;

    // State
    const state = {
        subdomains: new Set(), // Store unique subdomains
        results: [],
        scanning: false
    };

    const ui = {
        console: document.getElementById('log-console'),
        progressBar: document.getElementById('scan-progress'),
        status: document.getElementById('scan-status'),
        tableBody: document.getElementById('results-body'),
        count: document.getElementById('result-count'),
        exportBtn: document.getElementById('export-btn'),
        manualInput: document.getElementById('manual-domain'),
        addBtn: document.getElementById('add-domain-btn'),
        // Modal
        modal: document.getElementById('details-modal'),
        modalTitle: document.getElementById('modal-title'),
        modalClose: document.getElementById('close-details'),
        headersContent: document.getElementById('headers-content'),
        dnsContent: document.getElementById('dns-content')
    };

    function log(msg, type = 'info') {
        const div = document.createElement('div');
        div.className = `log-entry log-${type}`;
        div.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
        ui.console.appendChild(div);
        ui.console.scrollTop = ui.console.scrollHeight;
    }

    function updateProgress(percent, statusText) {
        ui.progressBar.style.width = `${percent}%`;
        if (statusText) ui.status.textContent = statusText;
    }

    function addResultRow(subdomain, ip = 'Resolving...', cloud = 'Checking...') {
        const row = document.createElement('tr');
        const safeId = subdomain.replace(/[^a-zA-Z0-9]/g, '-');
        row.innerHTML = `
            <td>${subdomain}</td>
            <td id="ip-${safeId}">${ip}</td>
            <td id="cloud-${safeId}">${cloud}</td>
            <td><span class="status-badge status-found">Found</span></td>
        `;
        // Add interaction
        row.addEventListener('click', () => showDetails(subdomain));
        row.title = "Click for details";

        ui.tableBody.appendChild(row);
        ui.count.textContent = `${state.subdomains.size} results`;
    }

    function updateResultRow(subdomain, ip, cloud) {
        const safeId = subdomain.replace(/[^a-zA-Z0-9]/g, '-');
        const ipCell = document.getElementById(`ip-${safeId}`);
        const cloudCell = document.getElementById(`cloud-${safeId}`);
        if (ipCell) ipCell.textContent = ip;
        if (cloudCell) cloudCell.textContent = cloud;
    }

    async function fetchCrtSh(domain) {
        log(`Querying crt.sh for ${domain}...`);
        updateProgress(10, `Querying crt.sh for ${domain}`);
        try {
            const response = await fetch(`https://crt.sh/?q=%.${domain}&output=json`);
            if (!response.ok) throw new Error(`crt.sh returned ${response.status}`);
            const data = await response.json();

            let newCount = 0;
            // Extract and clean subdomains
            data.forEach(entry => {
                const nameHelper = entry.name_value.split('\n');
                nameHelper.forEach(sub => {
                    // Clean format
                    sub = sub.trim().replace(/^\*\./, '');
                    if (!state.subdomains.has(sub)) {
                        state.subdomains.add(sub);
                        // Add to results with null IP to indicate pending resolution
                        state.results.push({ subdomain: sub, ip: null, cloud: null });
                        addResultRow(sub);
                        newCount++;
                    }
                });
            });
            log(`Found ${newCount} new subdomains for ${domain}`, 'success');
            return true;
        } catch (e) {
            log(`Error querying crt.sh: ${e.message}`, 'error');
            return false;
        }
    }

    async function resolveDNS(subdomain) {
        try {
            // Using Google DNS API
            const response = await fetch(`https://dns.google/resolve?name=${subdomain}&type=A`);
            const data = await response.json();
            if (data.Answer) {
                const ip = data.Answer.find(a => a.type === 1)?.data; // Type 1 is A record
                return ip || 'No A record';
            }
            return 'No Record';
        } catch (e) {
            return 'Error';
        }
    }

    function detectCloud(ip) {
        if (!ip || ip.includes('No') || ip.includes('Error')) return '-';
        // Basic heuristics
        if (ip.startsWith('3.') || ip.startsWith('18.') || ip.startsWith('52.') || ip.startsWith('54.')) return 'AWS';
        if (ip.startsWith('13.') || ip.startsWith('20.') || ip.startsWith('40.')) return 'Azure';
        if (ip.startsWith('34.') || ip.startsWith('35.')) return 'GCP';
        if (ip.startsWith('104.') || ip.startsWith('172.') || ip.startsWith('162.')) return 'Cloudflare';
        return 'Unknown';
    }

    async function processQueue() {
        // Find items that haven't been resolved yet (ip is null)
        const unresolved = state.results.filter(r => r.ip === null);
        const total = unresolved.length;

        if (total === 0) return;

        log(`Resolving ${total} pending assets...`);
        let processed = 0;
        const BATCH_SIZE = 5;

        for (let i = 0; i < total; i += BATCH_SIZE) {
            const batch = unresolved.slice(i, i + BATCH_SIZE);

            await Promise.all(batch.map(async (item) => {
                // Double check if resolved in parallel (unlikely with this flow but safe)
                if (item.ip !== null) return;

                const ip = await resolveDNS(item.subdomain);
                const cloud = detectCloud(ip);
                item.ip = ip;
                item.cloud = cloud;
                updateResultRow(item.subdomain, ip, cloud);
            }));

            processed += batch.length;
            const progress = Math.floor((processed / total) * 100);
            updateProgress(progress, `Resolving... ${processed}/${total}`);

            // Rate limit delay
            await new Promise(r => setTimeout(r, 200));
        }
    }

    async function scanDomain(domain) {
        if (state.scanning) {
            log('Scan already in progress...', 'warning');
            return;
        }

        state.scanning = true;
        ui.exportBtn.disabled = true;
        ui.addBtn.disabled = true;

        await fetchCrtSh(domain);
        await processQueue();

        state.scanning = false;
        ui.exportBtn.disabled = false;
        ui.addBtn.disabled = false;
        updateProgress(100, 'Idle');
        log('Scan cycle complete.', 'success');
    }

    // --- Details Modal Logic ---

    async function getAllDNSRecords(domain) {
        const types = [
            { name: 'A', id: 1 },
            { name: 'AAAA', id: 28 },
            { name: 'CNAME', id: 5 },
            { name: 'MX', id: 15 },
            { name: 'TXT', id: 16 },
            { name: 'NS', id: 2 },
            { name: 'SOA', id: 6 }
        ];

        const promises = types.map(async (type) => {
            return new Promise((resolve) => {
                chrome.runtime.sendMessage({
                    action: 'DNS_LOOKUP',
                    domain: domain,
                    type: type.id
                }, (response) => {
                    if (response && response.success && response.data.Answer) {
                        const html = response.data.Answer.map(ans =>
                            `<div class="record"><span class="details-key">${type.name}:</span> <span class="details-value">${ans.data}</span></div>`
                        ).join('');
                        resolve(html);
                    } else {
                        resolve('');
                    }
                });
            });
        });

        const results = await Promise.all(promises);
        return results.join('') || '<div class="no-data">No common DNS records found.</div>';
    }

    async function getHTTPHeaders(domain) {
        return new Promise((resolve) => {
            chrome.runtime.sendMessage({ action: 'GET_HEADERS', domain: domain }, (response) => {
                if (response && response.success) {
                    let output = `<div class="record"><span class="details-key">Status:</span> <span class="details-value">${response.status} ${response.statusText}</span></div>`;

                    Object.keys(response.headers).forEach(key => {
                        // Capitalize key for display
                        const formattedKey = key.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('-');
                        output += `<div class="record"><span class="details-key">${formattedKey}:</span> <span class="details-value">${response.headers[key]}</span></div>`;
                    });

                    resolve(output);
                } else {
                    resolve(`<span style="color:var(--error)">Error fetching headers: ${response ? response.error : 'Unknown Error'}</span>`);
                }
            });
        });
    }

    async function showDetails(domain) {
        ui.modal.classList.remove('hidden');
        ui.modalTitle.textContent = `Details: ${domain}`;
        ui.headersContent.innerHTML = 'Loading headers...';
        ui.dnsContent.innerHTML = 'Loading DNS records...';

        // Parallel fetch
        const [headers, dns] = await Promise.all([
            getHTTPHeaders(domain),
            getAllDNSRecords(domain)
        ]);

        ui.headersContent.innerHTML = headers;
        ui.dnsContent.innerHTML = dns;
    }

    // --- App Info Logic ---

    async function checkFile(domain, file) {
        const url = `https://${domain}/${file}`;
        const el = document.getElementById(`check-${file.split('.')[0]}`);

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 5000);

            // We use HEAD via background to avoid big downloads
            // Note: Background script needs to support generic fetch if we want status
            // For now, let's reuse GET_HEADERS but targeting a specific path, or just assume the headers logic works for root
            // Actually, we need a new action since GET_HEADERS forces root in background.js
            // Let's modify valid fetch in background temporarily or just try to infer from a new helper?
            // Wait, I can't modify background easily without reload.
            // Let's assume we can add a simple fetch to background in next step. For now, mark as manual or try direct fetch (CORS likely fails).

            // To fix this properly, I will update background.js in the next step to support 'FETCH_STATUS'.
            // For now, let's update UI to 'Pending Update'

            // Actually, I can use the existing GET_HEADERS logic if I modify it to accept full URL, 
            // BUT background.js forces domain = https://${domain}.

            // Let's implement the logic assuming the background script Update comes next.
            return new Promise((resolve) => {
                chrome.runtime.sendMessage({
                    action: 'CHECK_FILE',
                    url: url
                }, (response) => {
                    if (response && response.status === 200) {
                        el.className = 'check-item found';
                        el.innerHTML = `${file} <span class="status-icon">✅</span>`;
                        resolve(true);
                    } else {
                        el.className = 'check-item missing';
                        el.innerHTML = `${file} <span class="status-icon">❌</span>`;
                        resolve(false);
                    }
                });
            });

        } catch (e) {
            el.className = 'check-item missing';
            el.innerHTML = `${file} <span class="status-icon">❌</span>`;
            return false;
        }
    }

    async function analyzeTech(domain, mainHeaders) {
        const stack = [];
        const techGrid = document.getElementById('tech-stack');
        techGrid.innerHTML = ''; // Clear placeholder

        // 1. Header Analysis
        if (mainHeaders) {
            if (mainHeaders['server']) stack.push({ name: 'Server', val: mainHeaders['server'] });
            if (mainHeaders['x-powered-by']) stack.push({ name: 'Backend', val: mainHeaders['x-powered-by'] });
            if (mainHeaders['x-aspnet-version']) stack.push({ name: 'Framework', val: 'ASP.NET' });
            if (mainHeaders['via']) stack.push({ name: 'Proxy', val: mainHeaders['via'] });

            // Security Headers Check
            const secHeaders = [
                'strict-transport-security',
                'content-security-policy',
                'x-frame-options',
                'x-xss-protection'
            ];

            const missingSec = secHeaders.filter(h => !mainHeaders[h]);
            if (missingSec.length > 0) {
                stack.push({ name: 'Missing Sec Headers', val: missingSec.length + ' headers' });
            }
        }

        // 2. Render
        if (stack.length === 0) {
            techGrid.innerHTML = '<div class="tech-item placeholder">No tech detected from headers.</div>';
        } else {
            stack.forEach(tech => {
                const div = document.createElement('div');
                div.className = 'tech-item';
                div.innerHTML = `<span class="tech-name">${tech.name}</span><span class="tech-val">${tech.val}</span>`;
                techGrid.appendChild(div);
            });
        }
    }

    async function scanTech(domain) {
        // Run checks in parallel
        checkFile(domain, 'robots.txt');
        checkFile(domain, 'sitemap.xml');
        checkFile(domain, 'security.txt');

        // We need headers for tech analysis. Re-fetch or pass from ScanDomain?
        // Let's re-fetch quickly since we need the object.
        chrome.runtime.sendMessage({ action: 'GET_HEADERS', domain: domain }, (response) => {
            if (response && response.success) {
                analyzeTech(domain, response.headers);
            }
        });
    }

    async function scanDomain(domain) {
        if (state.scanning) {
            log('Scan already in progress...', 'warning');
            return;
        }

        state.scanning = true;
        ui.exportBtn.disabled = true;
        ui.addBtn.disabled = true;

        // Reset UI
        document.querySelectorAll('.check-item').forEach(el => {
            el.className = 'check-item pending';
            el.querySelector('.status-icon').textContent = '⏳';
        });

        // Start Subdomain & Tech Scan
        scanTech(domain); // Start Tech scan immediately (Phase 4)
        initOSINT(domain); // Initialize OSINT data
        scanVulnerabilities(domain); // Start vulnerability checks

        await fetchCrtSh(domain);
        await processQueue();

        state.scanning = false;
        ui.exportBtn.disabled = false;
        ui.addBtn.disabled = false;
        updateProgress(100, 'Idle');
        log('Scan cycle complete.', 'success');
    }

    // --- OSINT Logic ---
    function initOSINT(domain) {
        // Wayback Machine
        const waybackLink = document.getElementById('wayback-link');
        waybackLink.href = `https://web.archive.org/web/*/${domain}`;

        // GitHub Search
        const githubLink = document.getElementById('github-link');
        githubLink.href = `https://github.com/search?q=${domain}&type=code`;

        // WHOIS - Using a public API
        fetchWHOIS(domain);

        // Google Dorks Generator
        document.getElementById('gen-dorks').addEventListener('click', () => generateDorks(domain));
    }

    async function fetchWHOIS(domain) {
        const whoisEl = document.getElementById('whois-data');
        whoisEl.textContent = 'Fetching WHOIS data...';

        try {
            // Using a free WHOIS API
            const response = await fetch(`https://www.whoisxmlapi.com/whoisserver/WhoisService?apiKey=at_00000000000000000000000000000&domainName=${domain}&outputFormat=JSON`);
            const data = await response.json();

            if (data.WhoisRecord) {
                const record = data.WhoisRecord;
                whoisEl.innerHTML = `
                    <div><strong>Registrar:</strong> ${record.registrarName || 'N/A'}</div>
                    <div><strong>Created:</strong> ${record.createdDate || 'N/A'}</div>
                    <div><strong>Expires:</strong> ${record.expiresDate || 'N/A'}</div>
                    <div><strong>Status:</strong> ${record.status || 'N/A'}</div>
                `;
            } else {
                whoisEl.textContent = 'WHOIS data unavailable (API limit or private registration)';
            }
        } catch (e) {
            whoisEl.innerHTML = `<div style="color:var(--text-secondary)">WHOIS lookup unavailable. Try: <a href="https://who.is/whois/${domain}" target="_blank" class="external-link">who.is →</a></div>`;
        }
    }

    function generateDorks(domain) {
        const dorkList = document.getElementById('dork-list');
        const dorks = [
            `site:${domain} ext:pdf`,
            `site:${domain} ext:sql`,
            `site:${domain} ext:env`,
            `site:${domain} inurl:admin`,
            `site:${domain} inurl:login`,
            `site:${domain} intitle:"index of"`,
            `site:${domain} ext:log`,
            `site:${domain} inurl:backup`,
            `site:${domain} filetype:config`,
            `"${domain}" site:github.com`,
            `"${domain}" site:pastebin.com`,
        ];

        dorkList.innerHTML = '';
        dorks.forEach(dork => {
            const div = document.createElement('div');
            div.className = 'dork-item';
            div.textContent = dork;
            div.title = 'Click to search on Google';
            div.addEventListener('click', () => {
                window.open(`https://www.google.com/search?q=${encodeURIComponent(dork)}`, '_blank');
            });
            dorkList.appendChild(div);
        });

        log(`Generated ${dorks.length} Google dorks for ${domain}`, 'success');
    }

    // --- Vulnerability Scanning Logic ---
    async function scanVulnerabilities(domain) {
        checkSubdomainTakeover(domain);
        checkSecurityHeaders(domain);
        checkExposedFiles(domain);
    }

    async function checkSubdomainTakeover(domain) {
        const vulnEl = document.getElementById('vuln-subdomain-takeover');
        const statusEl = vulnEl.querySelector('.vuln-status');
        const infoEl = vulnEl.querySelector('p');

        infoEl.textContent = 'Analyzing CNAME records for dangling references...';

        // Check if any subdomain has CNAME pointing to third-party services
        const dangerousPatterns = [
            'herokuapp.com',
            'github.io',
            'azurewebsites.net',
            's3.amazonaws.com',
            'cloudfront.net',
            'netlify.app',
            'vercel.app'
        ];

        let vulnerable = false;
        for (const sub of state.subdomains) {
            try {
                const response = await new Promise((resolve) => {
                    chrome.runtime.sendMessage({
                        action: 'DNS_LOOKUP',
                        domain: sub,
                        type: 5 // CNAME
                    }, resolve);
                });

                if (response && response.success && response.data.Answer) {
                    const cname = response.data.Answer[0]?.data;
                    if (cname && dangerousPatterns.some(pattern => cname.includes(pattern))) {
                        vulnerable = true;
                        infoEl.innerHTML = `⚠️ Potential takeover: <code>${sub}</code> → <code>${cname}</code>`;
                        statusEl.className = 'vuln-status vulnerable';
                        statusEl.textContent = 'Vulnerable';
                        log(`Potential subdomain takeover: ${sub} -> ${cname}`, 'error');
                        return;
                    }
                }
            } catch (e) {
                // Continue checking
            }
        }

        if (!vulnerable) {
            infoEl.textContent = 'No obvious subdomain takeover vulnerabilities detected.';
            statusEl.className = 'vuln-status safe';
            statusEl.textContent = 'Safe';
        }
    }

    async function checkSecurityHeaders(domain) {
        const vulnEl = document.getElementById('vuln-security-headers');
        const statusEl = vulnEl.querySelector('.vuln-status');
        const infoEl = vulnEl.querySelector('p');

        chrome.runtime.sendMessage({ action: 'GET_HEADERS', domain: domain }, (response) => {
            if (response && response.success) {
                const headers = response.headers;
                const missing = [];

                if (!headers['strict-transport-security']) missing.push('HSTS');
                if (!headers['content-security-policy']) missing.push('CSP');
                if (!headers['x-frame-options']) missing.push('X-Frame-Options');
                if (!headers['x-content-type-options']) missing.push('X-Content-Type-Options');

                if (missing.length > 0) {
                    infoEl.innerHTML = `Missing headers: <strong>${missing.join(', ')}</strong>`;
                    statusEl.className = 'vuln-status vulnerable';
                    statusEl.textContent = 'Vulnerable';
                    log(`Missing security headers: ${missing.join(', ')}`, 'warning');
                } else {
                    infoEl.textContent = 'All critical security headers are present.';
                    statusEl.className = 'vuln-status safe';
                    statusEl.textContent = 'Safe';
                }
            }
        });
    }

    async function checkExposedFiles(domain) {
        const vulnEl = document.getElementById('vuln-exposed-files');
        const statusEl = vulnEl.querySelector('.vuln-status');
        const infoEl = vulnEl.querySelector('p');

        const sensitiveFiles = [
            '.env',
            '.git/config',
            'backup.zip',
            'backup.sql',
            'db.sql',
            'config.php.bak',
            'web.config',
            '.DS_Store'
        ];

        const found = [];
        let checked = 0;

        for (const file of sensitiveFiles) {
            chrome.runtime.sendMessage({
                action: 'CHECK_FILE',
                url: `https://${domain}/${file}`
            }, (response) => {
                checked++;
                if (response && response.status === 200) {
                    found.push(file);
                    log(`Exposed file found: ${file}`, 'error');
                }

                if (checked === sensitiveFiles.length) {
                    if (found.length > 0) {
                        infoEl.innerHTML = `Found exposed files: <strong>${found.join(', ')}</strong>`;
                        statusEl.className = 'vuln-status vulnerable';
                        statusEl.textContent = 'Vulnerable';
                    } else {
                        infoEl.textContent = 'No common sensitive files exposed.';
                        statusEl.className = 'vuln-status safe';
                        statusEl.textContent = 'Safe';
                    }
                }
            });
        }
    }

    ui.modalClose.addEventListener('click', () => {
        ui.modal.classList.add('hidden');
    });

    // Close on click outside
    ui.modal.addEventListener('click', (e) => {
        if (e.target === ui.modal) {
            ui.modal.classList.add('hidden');
        }
    });


    // --- Event Handlers ---

    // Tab Switching
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            // Remove active class from all buttons and contents
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

            // Add active class to clicked button
            btn.classList.add('active');

            // Show corresponding content
            const tabId = btn.getAttribute('data-tab');
            const content = document.getElementById(`${tabId}-tab`);
            if (content) {
                content.classList.add('active');
            }
        });
    });

    // Search Filter
    const searchInput = document.getElementById('subdomain-search');
    searchInput.addEventListener('input', (e) => {
        const term = e.target.value.toLowerCase();
        const rows = document.querySelectorAll('#results-body tr');
        let visibleCount = 0;

        rows.forEach(row => {
            const subdomain = row.querySelector('td:first-child').textContent.toLowerCase();
            if (subdomain.includes(term)) {
                row.style.display = '';
                visibleCount++;
            } else {
                row.style.display = 'none';
            }
        });

        ui.count.textContent = `${visibleCount} results (filtered)`;
        if (!term) {
            ui.count.textContent = `${state.subdomains.size} results`;
        }
    });

    ui.addBtn.addEventListener('click', () => {
        const domain = ui.manualInput.value.trim();
        if (domain && domain.includes('.')) {
            scanDomain(domain);
            ui.manualInput.value = '';
        } else {
            alert('Please enter a valid domain');
        }
    });

    ui.exportBtn.addEventListener('click', () => {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state.results, null, 2));
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href", dataStr);
        downloadAnchorNode.setAttribute("download", `recon_results.json`);
        document.body.appendChild(downloadAnchorNode);
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
    });

    // Start initial scan
    scanDomain(initialTarget);
});
