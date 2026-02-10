chrome.runtime.onInstalled.addListener(() => {
    console.log('Bug Bounty Recon Extension installed.');
});

// Helper for DNS Query
async function fetchDNS(domain, type) {
    try {
        const response = await fetch(`https://dns.google/resolve?name=${domain}&type=${type}`);
        if (!response.ok) throw new Error('DNS API Error');
        const data = await response.json();
        return { success: true, data: data };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// Helper for Header Fetch
async function fetchHeaders(domain) {
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);

        // Ensure protocol
        if (!domain.startsWith('http')) {
            domain = `https://${domain}`;
        }

        const response = await fetch(domain, {
            method: 'HEAD',
            signal: controller.signal
        });
        clearTimeout(timeoutId);

        const headers = {};
        for (const [key, value] of response.headers.entries()) {
            headers[key] = value;
        }

        return {
            success: true,
            status: response.status,
            statusText: response.statusText,
            headers: headers
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// Message Listener
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'DNS_LOOKUP') {
        fetchDNS(request.domain, request.type).then(sendResponse);
        return true; // Keep channel open for async
    }

    if (request.action === 'GET_HEADERS') {
        fetchHeaders(request.domain).then(sendResponse);
        return true;
    }

    if (request.action === 'CHECK_FILE') {
        fetch(request.url, { method: 'HEAD' })
            .then(res => sendResponse({ status: res.status }))
            .catch(err => sendResponse({ status: 0 }));
        return true;
    }
});
