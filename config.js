/* ============================================================================
   LiteWork — Centralized configuration
   ----------------------------------------------------------------------------
   This is the ONLY file you need to touch to wire the app to your backend.

   1. WEBHOOK_URL
      Point this at your n8n "subscriber" webhook endpoint. The app POSTs a
      JSON payload (event: "subscriber.activated") immediately after a user
      activates a paid subscription.
      While the endpoint is unreachable / not yet deployed, the app degrades
      gracefully: the UI flow still completes and the payload is logged in the
      console + shown as a status badge on the success page.

   2. CREDITS_PER_STOCK_WEEK
      Business rule: 5 credits buys 1 stock for 5 trading days (Mon–Fri).

   3. SUBSCRIPTION_DAYS
      Length of an activation window in calendar days.

   4. API_BASE
      Neon-backed authentication + account service. The browser stores only
      the session token (AUTH_TOKEN_KEY) and fetches live profile/credits from
      GET /auth/me on every page load.

   5. BILLING_CHECKOUT_URL
      Payment gateway endpoint. POST { pack_id } with the session bearer token.
      Returns { mode: 'live', checkout_url } when the gateway is live, or
      { mode: 'onboarding' } while bank/Airwallex verification is finalising.
      Credits are ALWAYS granted server-side — never in the browser.

   6. CREDIT_PACKS
      The 4 official USD credit packs shown on #topup.
   ========================================================================== */

window.CONFIG = {
  /* --- Backend ---------------------------------------------------------- */
  WEBHOOK_URL: 'https://claw.20.205.96.122.sslip.io/webhook/subscribe-stock-brief',

  /* --- Neon auth / account API ------------------------------------------ */
  API_BASE: 'https://n8n.20.205.96.122.sslip.io/webhook',
  AUTH_TOKEN_KEY: 'aaas_token',
  FREE_SIGNUP_CREDITS: 5,

  /* --- Email OTP signup + account security endpoints --------------------
     Manual sign-up now requires the 6-digit code emailed by the backend.
     Change these paths here if your n8n workflow uses different names;
     app.js and workers/account-page.js have matching safe fallbacks. */
  AUTH_VERIFY_EMAIL_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/auth/verify-email',
  AUTH_RESEND_OTP_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/auth/resend-verification',
  AUTH_CHANGE_PASSWORD_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/auth/change-password',
  AUTH_LOGOUT_ALL_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/auth/logout-all',
  /* camelCase aliases used by the standalone account page module. */
  changePasswordUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/auth/change-password',
  logoutAllUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/auth/logout-all',
  updateProfileUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/account/profile',
  contactUrl: 'https://n8n.20.205.96.122.sslip.io/webhook/contact',

  /* --- Home page layout --------------------------------------------------
     Home is rendered from index.html with all three templates in the DOM.
     'template1' | 'template2' | 'template3' — change this single value to switch Home layout instantly */
  HOME_TEMPLATE: 'template2',

  /* Header layout: 'header1' = saved pill-bar header, 'header2' = clean
     Linear/Vercel-style three-column header. One-line switch. */
  HEADER_STYLE: 'header2',

  /* Contact page layout: 'contact1' = saved current layout,
     'contact2' = upgraded balanced two-column layout. */
  CONTACT_STYLE: 'contact2',

  /* --- Billing / credit checkout ---------------------------------------- */
  BILLING_CHECKOUT_URL: 'https://n8n.20.205.96.122.sslip.io/webhook/billing/create-checkout',
  /* Manual top-up fallback while online card/bank checkout is onboarding. */
  CHECKOUT_MANUAL_EMAIL: 'group.litework@gmail.com',

  /* Google Identity Services client ID. Paste your OAuth Web client ID here.
     Leave blank to show a disabled "Continue with Google" control. */
  GOOGLE_CLIENT_ID: '87470842640-0bvtq39i9h3pg5om9ephb6sumnob6mlk.apps.googleusercontent.com',

  /* --- Pricing / credit rules ------------------------------------------- */
  CREDITS_PER_STOCK_WEEK: 5,
  SUBSCRIPTION_DAYS: 7,
  /* One stock brief = 5 market-day deliveries (Mon–Fri, weekends skipped). */
  STOCK_TRADING_DAYS: 5,
  STOCK_DELIVERY_NOTE:
    'Delivered every market morning at 07:00 MYT (skips Saturday & Sunday when US markets are closed — you always receive 5 full market-day briefs).',

  /* --- Official USD credit packs ----------------------------------------
     Clicking "Buy Pack" posts { pack_id } to BILLING_CHECKOUT_URL. */
  CREDIT_PACKS: [
    {
      id: 'starter',
      name: 'Starter',
      credits: 25,
      price: 5,
      rate: '$0.20 / credit',
      blurb: 'Best for trying your first batches',
      note: 'Pay once · credits never expire',
      features: [
        '25 credits · $5.00 USD',
        '$0.20 per credit',
        'Try any agent before scaling',
        'No auto-renewal'
      ]
    },
    {
      id: 'growth',
      name: 'Growth',
      credits: 60,
      price: 10,
      rate: '$0.167 / credit',
      bonus: '17% bonus',
      badge: 'Most Popular',
      popular: true,
      blurb: 'For solo founders & bookkeepers',
      note: 'Pay once · credits never expire',
      features: [
        '60 credits · $10.00 USD',
        '$0.167 per credit · 17% bonus',
        'Ideal for weekly agent runs',
        'No auto-renewal'
      ]
    },
    {
      id: 'business',
      name: 'Business',
      credits: 160,
      price: 25,
      rate: '$0.156 / credit',
      bonus: '22% bonus',
      blurb: 'For SME teams running monthly ops',
      note: 'Pay once · credits never expire',
      features: [
        '160 credits · $25.00 USD',
        '$0.156 per credit · 22% bonus',
        'Shared credit wallet for your team',
        'No auto-renewal'
      ]
    },
    {
      id: 'agency',
      name: 'Agency',
      credits: 350,
      price: 50,
      rate: '$0.143 / credit',
      bonus: '29% bonus',
      blurb: 'Best value for accounting firms & agencies',
      note: 'Pay once · credits never expire',
      features: [
        '350 credits · $50.00 USD',
        '$0.143 per credit · 29% bonus',
        'Best value per credit',
        'No auto-renewal'
      ]
    }
  ],

  /* --- Delivery ---------------------------------------------------------- */
  TIMEZONE: 'Asia/Kuala_Lumpur',
  TIMEZONE_OFFSET_HOURS: 8, // MYT = UTC+8 (no DST)
  DELIVERY_HOUR_MYT: 7, // 07:00 MYT

  /* --- Identity ---------------------------------------------------------- */
  STORAGE_KEY: 'agentic.state.v1',
  AGENT_ID: 'stock-market-news-agent',
  AGENT_NAME: 'Stock Market News Agent',

  /* --- Stock regions -----------------------------------------------------
     Region tabs inside the Stock Market News Agent modal. Each region owns
     its ticker grid; users may combine tickers from any region in a single
     subscription (5 credits per stock · 5 trading days).                  */
  STOCK_REGIONS: [
    {
      id: 'us',
      label: 'US Markets',
      flag: '🇺🇸',
      markets: 'NASDAQ · NYSE',
      stocks: [
        { symbol: 'NVDA', name: 'NVIDIA Corporation', tag: 'Semiconductors' },
        { symbol: 'AAPL', name: 'Apple Inc.', tag: 'Consumer Tech' },
        { symbol: 'TSLA', name: 'Tesla, Inc.', tag: 'EV & Energy' },
        { symbol: 'PLTR', name: 'Palantir Technologies', tag: 'AI Software' },
        { symbol: 'SPY', name: 'SPDR S&P 500 ETF', tag: 'Index ETF' },
        { symbol: 'MSFT', name: 'Microsoft Corporation', tag: 'Cloud & AI' },
        { symbol: 'AMZN', name: 'Amazon.com, Inc.', tag: 'E-Commerce' },
        { symbol: 'META', name: 'Meta Platforms, Inc.', tag: 'Social & AI' },
        { symbol: 'GOOGL', name: 'Alphabet Inc.', tag: 'Search & Ads' },
        { symbol: 'AMD', name: 'Advanced Micro Devices', tag: 'Semiconductors' },
        { symbol: 'QQQ', name: 'Invesco QQQ Trust', tag: 'Nasdaq-100 ETF' },
        { symbol: 'NFLX', name: 'Netflix, Inc.', tag: 'Streaming' }
      ]
    },
    {
      id: 'my',
      label: 'Malaysia',
      flag: '🇲🇾',
      markets: 'Bursa Malaysia',
      stocks: [
        { symbol: '1155.KL', name: 'Maybank', tag: 'Banking' },
        { symbol: '1295.KL', name: 'Public Bank', tag: 'Banking' },
        { symbol: '1023.KL', name: 'CIMB Group', tag: 'Banking' },
        { symbol: '1066.KL', name: 'RHB Bank', tag: 'Banking' },
        { symbol: '4677.KL', name: 'YTL Corporation', tag: 'Utilities & Infra' },
        { symbol: '6742.KL', name: 'YTL Power', tag: 'Energy & AI DC' },
        { symbol: '5347.KL', name: 'Tenaga Nasional', tag: 'Utilities' },
        { symbol: '5183.KL', name: 'Petronas Chemicals', tag: 'Petrochemicals' },
        { symbol: '5296.KL', name: 'MR D.I.Y. Group', tag: 'Retail' },
        { symbol: '4863.KL', name: 'Telekom Malaysia', tag: 'Telco & Fiber' }
      ]
    },
    {
      id: 'sg',
      label: 'Singapore',
      flag: '🇸🇬',
      markets: 'SGX',
      stocks: [
        { symbol: 'D05.SI', name: 'DBS Group', tag: 'Banking' },
        { symbol: 'O39.SI', name: 'OCBC Bank', tag: 'Banking' },
        { symbol: 'U11.SI', name: 'UOB', tag: 'Banking' },
        { symbol: 'Z74.SI', name: 'Singtel', tag: 'Telco' },
        { symbol: 'C6L.SI', name: 'Singapore Airlines', tag: 'Aviation' },
        { symbol: 'C38U.SI', name: 'CapitaLand Integrated', tag: 'REIT' },
        { symbol: 'S68.SI', name: 'SGX Group', tag: 'Exchange' },
        { symbol: 'BN4.SI', name: 'Keppel Ltd', tag: 'Infrastructure' }
      ]
    }
  ],
  DEFAULT_STOCK_REGION: 'us',

  /* --- Curated US universe (kept for backwards compatibility) ------------
     The full region grids live in STOCK_REGIONS above.                     */
  SUPPORTED_STOCKS: [
    { symbol: 'NVDA', name: 'NVIDIA Corporation', tag: 'Semiconductors' },
    { symbol: 'AAPL', name: 'Apple Inc.', tag: 'Consumer Tech' },
    { symbol: 'TSLA', name: 'Tesla, Inc.', tag: 'EV & Energy' },
    { symbol: 'PLTR', name: 'Palantir Technologies', tag: 'AI Software' },
    { symbol: 'SPY', name: 'SPDR S&P 500 ETF', tag: 'Index ETF' },
    { symbol: 'MSFT', name: 'Microsoft Corporation', tag: 'Cloud & AI' },
    { symbol: 'AMZN', name: 'Amazon.com, Inc.', tag: 'E-Commerce' },
    { symbol: 'META', name: 'Meta Platforms, Inc.', tag: 'Social & AI' },
    { symbol: 'GOOGL', name: 'Alphabet Inc.', tag: 'Search & Ads' },
    { symbol: 'AMD', name: 'Advanced Micro Devices', tag: 'Semiconductors' },
    { symbol: 'QQQ', name: 'Invesco QQQ Trust', tag: 'Nasdaq-100 ETF' },
    { symbol: 'NFLX', name: 'Netflix, Inc.', tag: 'Streaming' }
  ],

  /* --- Lead Scraper Agent -----------------------------------------------
     Second live Agent-as-a-Service. Endpoints are consumed by app.js.

     Leads-per-term selector:
       · 50 leads / term  = 3 credits (default)
       · 100 leads / term = 5 credits
     Hard ceiling: 500 leads per run, so a 100-lead mode caps at 5 terms and
     a 50-lead mode caps at 10 terms. */
  LEAD_SCRAPER_CREDITS: 3,
  LEAD_SCRAPER_CREDITS_PER_TERM: 3,
  LEAD_SCRAPER_LEADS_PER_TERM: 50,
  LEAD_SCRAPER_MIN_CREDITS: 3,
  LEAD_SCRAPER_MAX_TERMS: 10,
  LEAD_SCRAPER_MAX_LEADS: 500,
  LEAD_SCRAPER_LEADS_OPTIONS: [
    { leads: 50, credits: 3, label: '50 leads / term', note: '3 credits / term' },
    { leads: 100, credits: 5, label: '100 leads / term', note: '5 credits / term' }
  ],
  LEAD_SCRAPER_AGENT_ID: 'b2b-lead-scraper',
  LEAD_SCRAPER_AGENT_NAME: 'Lead Scraper Agent',
  LEAD_SCRAPER_TARGET_ROWS: 1000,
  LEAD_SCRAPER_POLL_MS: 2500,
  LEAD_SCRAPER_START_URL:
    'https://claw.20.205.96.122.sslip.io/webhook/subscribe-lead-scraper',
  LEAD_SCRAPER_STATUS_URL:
    'https://claw.20.205.96.122.sslip.io/webhook/lead-scraper-status',
  LEAD_SCRAPER_DOWNLOAD_URL:
    'https://claw.20.205.96.122.sslip.io/webhook/download-leads',

  LEAD_SCRAPER_COUNTRIES: [
    'Malaysia',
    'Singapore',
    'Indonesia',
    'Thailand',
    'Vietnam',
    'Philippines',
    'United States',
    'United Kingdom',
    'Germany',
    'Australia',
    'Japan',
    'South Korea',
    'India',
    'United Arab Emirates',
    'Canada',
    'France',
    'Netherlands',
    'Brazil',
    'Saudi Arabia',
    'Taiwan',
    'Hong Kong',
    'Other (Custom Country)'
  ],

  LEAD_SCRAPER_SAMPLE_TERMS: [
    'Precision machine manufacturer',
    'Technology company',
    'CNC machining',
    'Industrial automation supplier',
    'Software development agency',
    'Packaging manufacturer',
    'Logistics company',
    'Solar panel installer',
    'Medical device distributor',
    'Furniture manufacturer'
  ],

  /* Always exported — not toggleable. */
  LEAD_SCRAPER_REQUIRED_COLUMNS: [
    { id: 'company_name', label: 'Company Name' },
    { id: 'phone', label: 'Phone Number' }
  ],

  /* Optional extras — 1-line sublabels shown in the picker. */
  LEAD_SCRAPER_OPTIONAL_COLUMNS: [
    {
      id: 'website',
      label: 'Website URL',
      short: 'Website',
      badge: 'Highly Recommended',
      hint: 'Verify business & find extra contacts'
    },
    {
      id: 'address',
      label: 'Full Physical Address',
      short: 'Address',
      hint: 'Territory mapping & direct mail'
    },
    {
      id: 'maps_url',
      label: 'Google Maps URL',
      short: 'Maps URL',
      hint: '1-click profile, photos & map pin'
    },
    {
      id: 'rating',
      label: 'Star Rating & Review Count',
      short: 'Rating',
      hint: 'Qualify company size (e.g. 4.8 stars, 500 reviews)'
    },
    {
      id: 'category',
      label: 'Primary Category',
      short: 'Category',
      hint: 'Exact Google industry tag'
    },
    {
      id: 'hours',
      label: 'Operating Hours',
      short: 'Hours',
      hint: 'Best time for cold calls'
    }
  ],

  /* --- Invoice OCR agent -------------------------------------------------
     3rd live worker. Up to 15 files per run: 5 credits for 1–5 files,
     10 credits for 6–15 files. Uploads are sent as base64 in the POST. */
  INVOICE_OCR_AGENT_ID: 'invoice-ocr',
  INVOICE_OCR_AGENT_NAME: 'Invoice OCR Agent',
  INVOICE_OCR_TIER_1_MAX: 5,
  INVOICE_OCR_TIER_1_CREDITS: 5,
  INVOICE_OCR_TIER_2_MAX: 15,
  INVOICE_OCR_TIER_2_CREDITS: 10,
  INVOICE_OCR_MAX_FILE_MB: 10,
  INVOICE_OCR_POLL_MS: 2500,
  INVOICE_OCR_START_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/invoice-ocr-start',
  INVOICE_OCR_STATUS_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/invoice-ocr-status',
  INVOICE_OCR_DOWNLOAD_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/download-invoice-excel',
  INVOICE_OCR_ACCEPT:
    '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp',

  /* Accounting export formats. The backend writes a different .xlsx shape for
     each option, while the 21 MY/SG summary fields stay consistent. */
  INVOICE_OCR_EXPORT_FORMATS: [
    {
      id: 'standard',
      label: 'Standard LiteWork Excel',
      hint: '21-column Summary + Line Items sheets',
      subtitle: '21 MY/SG Summary Fields + Line Items Sheet',
      columns: [
        'Source File',
        'Document Type',
        'Invoice Number',
        'Invoice Date',
        'Due Date',
        'Payment Terms',
        'Supplier Name',
        'Supplier TIN',
        'Supplier BRN / UEN',
        'Supplier SST / GST Reg',
        'MyInvois UUID / Status',
        'Buyer Name',
        'PO / Ref No.',
        'Currency',
        'Subtotal',
        'Tax Type & Rate',
        'Tax Amount',
        'Discount / Rounding',
        'Grand Total',
        'Payment Status / Method',
        'Confidence / Notes'
      ],
      note: 'Sheet 2: Itemized Line Items (7 columns)'
    },
    {
      id: 'xero',
      label: 'Xero Bills Ready',
      hint: 'Single-sheet Xero Bills import format — SG / Cloud SMEs',
      subtitle: '11 Xero Bills Import Columns · Single Sheet',
      columns: [
        '*ContactName',
        '*InvoiceNumber',
        '*InvoiceDate',
        '*DueDate',
        'Reference',
        '*Description',
        '*Quantity',
        '*UnitAmount',
        '*AccountCode',
        '*TaxType',
        'Currency'
      ],
      note: 'Single sheet ("Xero Bills") · Auto-includes Discount / Rounding lines'
    },
    {
      id: 'sql_autocount',
      label: 'SQL Account / AutoCount Ready',
      hint: 'Single-sheet MY accounting import format',
      subtitle: '19 Purchase-Invoice Columns · Single Sheet',
      columns: [
        'DocNo',
        'DocDate',
        'DueDate',
        'SupplierName',
        'SupplierTIN',
        'SupplierBRN',
        'SupplierSST',
        'MyInvoisUUID',
        'Currency',
        'PONo',
        'ItemDescription',
        'Qty',
        'UnitPrice',
        'TaxType',
        'TaxAmount',
        'SubTotal',
        'GrandTotal',
        'PaymentTerms',
        'Notes'
      ],
      note: 'Single sheet ("Purchase Invoices") · Ready for SQL Account, AutoCount & Bukku'
    }
  ],
  INVOICE_OCR_DEFAULT_EXPORT_FORMAT: 'standard',

  /* --- Lead Enricher agent (4th live worker) ------------------------------
     Upload an Excel/CSV list of websites (or reuse a finished Lead Scraper
     job) and get 10 extra columns back: public emails, live DNS/MX checks,
     WhatsApp + social profiles and an optional AI cold opener.
     Tier pricing: 1–50 sites = 5 cr · 51–150 = 10 cr · 151–300 = 15 cr. */
  LEAD_ENRICHER_AGENT_ID: 'website-email-lead-enricher',
  LEAD_ENRICHER_AGENT_NAME: 'Website & Email Lead Enricher',
  LEAD_ENRICHER_TIER_1_MAX: 50,
  LEAD_ENRICHER_TIER_1_CREDITS: 5,
  LEAD_ENRICHER_TIER_2_MAX: 150,
  LEAD_ENRICHER_TIER_2_CREDITS: 10,
  LEAD_ENRICHER_TIER_3_MAX: 300,
  LEAD_ENRICHER_TIER_3_CREDITS: 15,
  LEAD_ENRICHER_MAX_FILE_MB: 10,
  LEAD_ENRICHER_POLL_MS: 2500,
  LEAD_ENRICHER_START_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/lead-enricher-start',
  LEAD_ENRICHER_STATUS_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/lead-enricher-status',
  LEAD_ENRICHER_DOWNLOAD_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/download-enriched-leads',
  LEAD_ENRICHER_ACCEPT: '.xlsx,.xls,.csv',

  /* The 10 fixed columns appended to the uploaded Excel by the enricher. */
  LEAD_ENRICHER_COLUMNS: [
    'Public Email 1',
    'Public Email 2',
    'Email Source Page',
    'MX / DNS Status',
    'Website Status',
    'WhatsApp Number',
    'Facebook URL',
    'Instagram URL',
    'LinkedIn URL',
    'AI Outreach Opener'
  ],

  /* --- Review Miner agent (5th live worker) ------------------------------
     Mines 1–5 competitors' Google reviews into an Executive Battlecard
     .xlsx. Tier pricing: 1–3 competitors = 5 cr · 4–5 competitors = 8 cr. */
  REVIEW_MINER_AGENT_ID: 'competitor-review-miner',
  REVIEW_MINER_AGENT_NAME: 'Competitor Review Miner',
  REVIEW_MINER_TIER_1_MAX: 3,
  REVIEW_MINER_TIER_1_CREDITS: 5,
  REVIEW_MINER_TIER_2_MAX: 5,
  REVIEW_MINER_TIER_2_CREDITS: 8,
  REVIEW_MINER_POLL_MS: 2500,
  REVIEW_MINER_START_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/review-miner-start',
  REVIEW_MINER_STATUS_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/review-miner-status',
  REVIEW_MINER_DOWNLOAD_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/download-review-battlecard',

  /* The 3 sheets written into the battlecard workbook. */
  REVIEW_MINER_SHEETS: [
    'Executive Battlecard',
    'Complaint Breakdown',
    'Raw Reviews'
  ],

  /* --- Property Deal Sniper (6th live worker) -----------------------------
     Instant Day-0 baseline Excel + daily 08:00 MYT below-market watch.
     7 days = 5 credits · 14 days = 8 credits · up to 50 deals. */
  PROPERTY_SCOUT_AGENT_ID: 'property-deal-scout',
  PROPERTY_SCOUT_AGENT_NAME: 'Property Deal Sniper (MY & SG)',
  PROPERTY_SCOUT_CREDITS: 5,
  PROPERTY_SCOUT_CREDITS_14: 8,
  PROPERTY_SCOUT_DURATION_DAYS: 7,
  PROPERTY_SCOUT_MAX_DURATION_DAYS: 14,
  PROPERTY_SCOUT_MAX_DEALS: 50,
  PROPERTY_SCOUT_POLL_MS: 2500,
  PROPERTY_SCOUT_START_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/property-scout-start',
  PROPERTY_SCOUT_STATUS_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/property-scout-status',
  PROPERTY_SCOUT_DOWNLOAD_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/download-property-deals',

  /* Complete MY & SG location hierarchy — full city/district names only. */
  PROPERTY_LOCATIONS: {
    Malaysia: {
      Johor: ['Johor Bahru', 'Iskandar Puteri', 'Skudai', 'Pasir Gudang', 'Kulai', 'Ulu Tiram', 'Senai', 'Kluang', 'Batu Pahat', 'Muar', 'Segamat', 'Pontian', 'Kota Tinggi'],
      Selangor: ['Petaling Jaya', 'Subang Jaya', 'Shah Alam', 'Puchong', 'Cyberjaya', 'Cheras', 'Kajang', 'Seri Kembangan', 'Klang', 'Ampang', 'Damansara', 'Rawang', 'Sepang', 'Bangi', 'Sunway', 'Setia Alam'],
      'Kuala Lumpur': ['KLCC', 'Bukit Bintang', 'Mont Kiara', 'Bangsar', 'Cheras (KL)', 'Kepong', 'Setapak', 'Wangsa Maju', 'Sentul', 'Sri Petaling', 'Bukit Jalil', 'Taman Tun Dr Ismail', 'Desa ParkCity', 'Old Klang Road'],
      Penang: ['George Town', 'Bayan Lepas', 'Jelutong', 'Tanjung Tokong', 'Gelugor', 'Butterworth', 'Bukit Mertajam', 'Batu Kawan', 'Perai', 'Nibong Tebal'],
      Perak: ['Ipoh', 'Taiping', 'Seri Iskandar', 'Kampar', 'Teluk Intan', 'Sitiawan', 'Lumut', 'Batu Gajah'],
      'Negeri Sembilan': ['Seremban', 'Nilai', 'Port Dickson', 'Senawang', 'Bahau'],
      Melaka: ['Melaka City', 'Ayer Keroh', 'Batu Berendam', 'Alor Gajah', 'Jasin'],
      Pahang: ['Kuantan', 'Bentong', 'Genting Highlands', 'Temerloh', 'Raub', 'Cameron Highlands'],
      Kedah: ['Alor Setar', 'Sungai Petani', 'Kulim', 'Langkawi', 'Jitra'],
      Kelantan: ['Kota Bharu', 'Pasir Mas', 'Tanah Merah'],
      Terengganu: ['Kuala Terengganu', 'Kemaman', 'Dungun'],
      Perlis: ['Kangar', 'Arau', 'Padang Besar'],
      Sabah: ['Kota Kinabalu', 'Penampang', 'Sandakan', 'Tawau', 'Lahad Datu'],
      Sarawak: ['Kuching', 'Miri', 'Sibu', 'Bintulu', 'Kota Samarahan'],
      Putrajaya: ['Putrajaya'],
      Labuan: ['Labuan']
    },
    Singapore: {
      'Central Region': ['Orchard', 'Marina Bay', 'River Valley', 'Novena', 'Bukit Timah', 'Bishan', 'Toa Payoh', 'Queenstown', 'Tiong Bahru', 'Kallang', 'Geylang', 'Marine Parade', 'Tanjong Pagar', 'Sentosa'],
      'East Region': ['Tampines', 'Bedok', 'Pasir Ris', 'Paya Lebar', 'Changi', 'Simei'],
      'North-East Region': ['Punggol', 'Sengkang', 'Hougang', 'Serangoon', 'Ang Mo Kio', 'Potong Pasir'],
      'North Region': ['Woodlands', 'Yishun', 'Sembawang', 'Admiralty'],
      'West Region': ['Jurong East', 'Jurong West', 'Clementi', 'Bukit Batok', 'Bukit Panjang', 'Choa Chu Kang', 'Boon Lay', 'Tengah']
    }
  },

  /* --- Competitor Change Tracker (7th live worker) ------------------------
     5 credits / 7 days · monitors up to 3 competitor URLs for real changes. */
  COMPETITOR_TRACKER_AGENT_ID: 'competitor-change-tracker',
  COMPETITOR_TRACKER_AGENT_NAME: 'Competitor Website & Promo Change Tracker',
  COMPETITOR_TRACKER_CREDITS: 5,
  COMPETITOR_TRACKER_DAYS: 7,
  COMPETITOR_TRACKER_MAX_URLS: 3,
  COMPETITOR_TRACKER_START_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/competitor-tracker-start',

  /* --- Website Watchdog (8th live worker) ---------------------------------
     5 credits per website / 30 days · daily 06:00 MYT uptime, SSL expiry,
     slow-load & broken-link checks for up to 3 URLs. */
  SITE_WATCHDOG_AGENT_ID: 'website-watchdog',
  SITE_WATCHDOG_AGENT_NAME: 'Website Uptime, SSL & Broken-Link Watchdog',
  SITE_WATCHDOG_CREDITS: 5,
  SITE_WATCHDOG_CREDITS_PER_SITE: 5,
  SITE_WATCHDOG_DAYS: 30,
  SITE_WATCHDOG_MAX_URLS: 3,
  SITE_WATCHDOG_START_URL:
    'https://n8n.20.205.96.122.sslip.io/webhook/site-watchdog-start',

  /* --- Dividend & Ex-Date Radar (9th live worker) -------------------------
     5 credits (1–5 stocks) / 10 credits (6–15 stocks) · 30-day radar. */
  DIVIDEND_RADAR_AGENT_ID: 'dividend-radar',
  DIVIDEND_RADAR_AGENT_NAME: 'Dividend & Ex-Date Radar (MY / SG / US)',
  DIVIDEND_RADAR_DAYS: 30,
  DIVIDEND_RADAR_MAX_STOCKS: 15,
  dividendRadarStartUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/dividend-radar-start',
  dividendCalendarDownloadUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/download-dividend-calendar',

  /* --- Gold Price & News Brief (10th live worker) -------------------------
     Daily 07:00 MYT email with live 24K (999) & 22K (916) gold prices per
     gram in MYR / SGD / USD / CNY plus grounded news bullets explaining why
     gold moved. 7 days = 5 credits · 30 days = 15 credits. */
  GOLD_TRACKER_AGENT_ID: 'gold-tracker',
  GOLD_TRACKER_AGENT_NAME: 'Gold Price & News Brief (MY / SG / US / CN)',
  goldTrackerStartUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/gold-tracker-start',

  /* --- Audio-to-Intel: Voice & Meeting-to-Excel (11th live worker) --------
     Turn trade-show recordings, supplier calls and voice notes into a
     side-by-side comparison Excel. 5 credits (1–5 files) / 10 credits (6–10). */
  AUDIO_INTEL_AGENT_ID: 'audio-intel',
  AUDIO_INTEL_AGENT_NAME: 'Audio-to-Intel: Voice & Meeting-to-Excel',
  AUDIO_INTEL_MAX_FILES: 10,
  audioIntelStartUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/audio-intel-start',
  audioIntelDownloadUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/download-audio-intel',

  /* --- Packaging & Shelf QC Sentinel (12th live worker) -------------------
     Compare approved artwork vs supplier proofs / shelf photos.
     5 credits (1–5 photos) / 8 credits (6–10 photos) · 1 master + photos. */
  PACKAGING_QC_AGENT_ID: 'packaging-qc',
  PACKAGING_QC_AGENT_NAME: 'Packaging & Shelf QC Sentinel',
  PACKAGING_QC_MAX_PHOTOS: 10,
  packagingQcStartUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/packaging-qc-start',
  packagingQcDownloadUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/download-packaging-qc',

  /* --- Shopee Price & Deal Drop Radar (13th live worker) ------------------
     Tracks effective prices (after public vouchers) for 1–8 Shopee MY/SG
     links for 30 days. 5 credits (1–3 links) / 10 credits (4–8 links). */
  SHOPEE_RADAR_AGENT_ID: 'shopee-radar',
  SHOPEE_RADAR_AGENT_NAME: 'Shopee Price & Deal Drop Radar (MY & SG)',
  SHOPEE_RADAR_DAYS: 30,
  SHOPEE_RADAR_MAX_ITEMS: 8,
  shopeeRadarStartUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/shopee-radar-start',
  shopeeHistoryDownloadUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/download-shopee-history',

  /* --- AI News Agent (14th live worker) -----------------------------------
     Daily 5-day AI & automation news brief tracking Claude, Codex, Kimi,
     Cowork, LLMs and automation chatter across Reddit, Hacker News, YouTube,
     AI news and public X / web pages.
        · 3 news items / day · 5 days = 5 credits (default)
        · 5 news items / day · 5 days = 8 credits
     1–6 keywords per brief. Implemented in workers/ai-news.js. */
  AI_NEWS_AGENT_ID: 'social-radar',
  AI_NEWS_AGENT_NAME: 'AI News Agent',
  aiNewsStartUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/social-radar-start',

  /* --- Smart Job & Freelance Gig Match Radar (15th live worker) -----------
     Upload CV or paste summary once; get 3 or 5 CV-scored remote/MY/SG job &
     freelance matches every morning at 07:30 MYT for 5 days.
        · 3 matches / day · 5 days = 5 credits (default)
        · 5 matches / day · 5 days = 8 credits
     Implemented in workers/job-radar.js. */
  JOB_RADAR_AGENT_ID: 'job-radar',
  JOB_RADAR_AGENT_NAME: 'Smart Job & Freelance Gig Match Radar',
  jobRadarStartUrl:
    'https://n8n.20.205.96.122.sslip.io/webhook/job-radar-start',

  /* The 21 fixed MY/SG summary fields written to Sheet 1 of the .xlsx.
     Sheet 2 holds the itemized line items for every invoice. */
  INVOICE_OCR_COLUMNS: [
    'Source File',
    'Document Type',
    'Invoice Number',
    'Invoice Date',
    'Due Date',
    'Payment Terms',
    'Supplier Name',
    'Supplier TIN',
    'Supplier BRN / UEN',
    'Supplier SST / GST Reg',
    'MyInvois UUID / Status',
    'Buyer Name',
    'PO / Ref No.',
    'Currency',
    'Subtotal',
    'Tax Type & Rate',
    'Tax Amount',
    'Discount / Rounding',
    'Grand Total',
    'Payment Status / Method',
    'Confidence / Notes'
  ]
};
