# Bug Bounty Recon Extension

A passive reconnaissance tool for bug bounty hunters.

## Features

### 🎯 Asset Discovery
- **Subdomain Enumeration**: SSL Certificate Transparency via crt.sh
- **IP Resolution**: Google DNS API for A records
- **Cloud Provider Detection**: AWS, Azure, GCP, Cloudflare identification
- **Manual Domain Entry**: Add acquired/related company domains
- **DNS Records**: A, AAAA, CNAME, MX, TXT, NS, SOA analysis

### 🔧 Technology Stack Fingerprinting
- **Server Detection**: Nginx, Apache, IIS identification
- **Backend Technology**: PHP, Node.js, ASP.NET detection
- **Framework Analysis**: From HTTP headers
- **Standard Files Check**: robots.txt, sitemap.xml, security.txt
- **Security Headers Audit**: HSTS, CSP, X-Frame-Options analysis

### 🔍 OSINT (Open Source Intelligence)
- **WHOIS Lookup**: Domain registration information
- **Historical Data**: Wayback Machine integration
- **Code Leaks**: GitHub search integration
- **Google Dorking**: Auto-generated search queries for:
  - Exposed PDFs, SQL files, ENV files
  - Admin/login pages
  - Directory listings
  - Backup files
  - Configuration files

### ⚠️ Vulnerability Detection
- **Subdomain Takeover**: CNAME analysis for dangling DNS
- **Missing Security Headers**: Critical header validation
- **Exposed Sensitive Files**: Checks for:
  - `.env` files
  - `.git/config`
  - Database backups
  - Configuration backups
  - `.DS_Store` files

### 📊 Data Export & Analysis
- **JSON Export**: Download complete scan results
- **Interactive Dashboard**: Sortable, filterable results
- **Detailed Domain Analysis**: Click any subdomain for deep dive
- **Real-time Logging**: Track scan progress

## Installation
1. Open Google Chrome.
2. Navigate to `chrome://extensions/`.
3. Enable **Developer mode** (toggle in top right).
4. Click **Load unpacked**.
5. Select this project folder (`Bugboundy-recon-extention`).

## Installation (Firefox)
1. Open Firefox and navigate to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...**.
3. Select the `manifest-firefox.json` file in this project folder.
   > **Note:** Firefox requires `manifest-firefox.json` instead of `manifest.json`. You may need to rename it to `manifest.json` temporarily if strict checking occurs, but usually selecting the file directly works.
   > Alternatively, rename `manifest-firefox.json` to `manifest.json` before loading.

## Usage
1. Open a target website in a new tab.
2. Click the extension icon in the toolbar.
3. Check the **"I confirm this target is IN SCOPE"** box.
4. Click **Start Recon**.
5. A new dashboard tab will open showing discovered assets.

## Disclaimer
This tool is for **passive reconnaissance only**. Ensure you have explicit permission to test any target. Do not use for illegal activities.
