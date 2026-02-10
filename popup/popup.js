document.addEventListener('DOMContentLoaded', function () {
    const targetDomainEl = document.getElementById('target-domain');
    const scopeConfirmCheckbox = document.getElementById('scope-confirm');
    const startReconBtn = document.getElementById('start-recon');
    const showDisclaimerBtn = document.getElementById('show-disclaimer');
    const closeDisclaimerBtn = document.getElementById('close-disclaimer');
    const disclaimerModal = document.getElementById('disclaimer-modal');
    const statusIndicator = document.getElementById('status-indicator');

    let currentUrl = '';
    let currentDomain = '';

    // Get current active tab
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        if (tabs && tabs[0]) {
            currentUrl = tabs[0].url;
            try {
                const urlObj = new URL(currentUrl);
                // Clean protocol if present
                if (urlObj.protocol === 'http:' || urlObj.protocol === 'https:') {
                    currentDomain = urlObj.hostname.replace(/^www\./, '');
                    targetDomainEl.textContent = currentDomain;
                } else {
                    targetDomainEl.textContent = 'Invalid Target (Not HTTP/HTTPS)';
                    scopeConfirmCheckbox.disabled = true;
                    // Also disable the checkbox if it's an internal chrome page or file
                }
            } catch (e) {
                targetDomainEl.textContent = 'Error parsing URL';
                console.error(e);
            }
        } else {
            targetDomainEl.textContent = 'No active tab found';
        }
    });

    // Enable Start button only when confirmed
    scopeConfirmCheckbox.addEventListener('change', function () {
        if (this.checked && currentDomain) {
            startReconBtn.disabled = false;
            statusIndicator.classList.add('active'); // Visual feedback
        } else {
            startReconBtn.disabled = true;
            statusIndicator.classList.remove('active');
        }
    });

    // Modal handlers
    showDisclaimerBtn.addEventListener('click', () => {
        disclaimerModal.classList.remove('hidden');
    });

    closeDisclaimerBtn.addEventListener('click', () => {
        disclaimerModal.classList.add('hidden');
    });

    // Start Recon Logic
    startReconBtn.addEventListener('click', () => {
        if (currentDomain) {
            // Open results page with target domain
            const resultsUrl = chrome.runtime.getURL(`results/results.html?target=${encodeURIComponent(currentDomain)}`);
            chrome.tabs.create({ url: resultsUrl });
            window.close(); // Close popup
        }
    });

    // Donation Logic
    const donateBtn = document.getElementById('donate-btn');
    donateBtn.addEventListener('click', () => {
        // REPLACE THIS WITH YOUR ACTUAL WALLET ADDRESS
        const walletAddress = "0x725DCF1825E1C4237D845e5D083De68917EC05a0";

        navigator.clipboard.writeText(walletAddress).then(() => {
            const originalText = donateBtn.textContent;
            donateBtn.textContent = "Address Copied! ✅";
            setTimeout(() => {
                donateBtn.textContent = originalText;
            }, 2000);
        }).catch(err => {
            console.error('Failed to copy: ', err);
            donateBtn.textContent = "Error Copying";
        });
    });
});
