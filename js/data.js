/*
 * LabChem Supply - DATA LAYER
 * ---------------------------------------------------------------
 * There is no server or SQL database in this version. All data
 * (users, categories, products, orders) is kept in the browser's
 * localStorage as one JSON object, and this file is the only place
 * that reads or writes it. Page controllers use the shared "Store" API.
 */
(function () {
  'use strict';

  const DB_KEY = 'labchem_db_v1';
  const CART_PREFIX = 'labchem_cart_';

  /* ---------- constants shared with the user interface ---------- */
  const GRADES = ['Laboratory', 'Analytical', 'Reagent', 'Educational'];
  const HAZARDS = { none: 'Non-hazardous', low: 'Low hazard', moderate: 'Moderate hazard' };
  const STATUSES = ['pending', 'confirmed', 'shipped', 'completed', 'cancelled'];
  const LOW_STOCK_LIMIT = 10;

  /* ---------- SHA-256 (pure JavaScript, works from file:// too) ---------- */
  const PRIMES = [];
  for (let n = 2; PRIMES.length < 64; n++) {
    if (PRIMES.every(function (p) { return n % p !== 0; })) PRIMES.push(n);
  }
  const frac32 = function (x) { return Math.floor((x - Math.floor(x)) * 4294967296) >>> 0; };
  const K = PRIMES.map(function (p) { return frac32(Math.cbrt(p)); });
  const H0 = PRIMES.slice(0, 8).map(function (p) { return frac32(Math.sqrt(p)); });

  function sha256(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const hi = Math.floor(bitLen / 4294967296), lo = bitLen >>> 0;
    [hi, lo].forEach(function (w) { for (let s = 24; s >= 0; s -= 8) bytes.push((w >>> s) & 0xff); });

    const H = H0.slice();
    const rotr = function (x, n) { return (x >>> n) | (x << (32 - n)); };
    for (let off = 0; off < bytes.length; off += 64) {
      const W = new Array(64);
      for (let i = 0; i < 16; i++) {
        W[i] = ((bytes[off + 4 * i] << 24) | (bytes[off + 4 * i + 1] << 16) | (bytes[off + 4 * i + 2] << 8) | bytes[off + 4 * i + 3]) >>> 0;
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(function (x) { return ('00000000' + x.toString(16)).slice(-8); }).join('');
  }

  function newSalt() {
    const a = new Uint8Array(12);
    crypto.getRandomValues(a);
    return Array.from(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function hashPassword(password, salt) { return sha256(salt + ':' + password); }

  /* ---------- demo data (same content as the old SQL file) ---------- */
  const DEMO_USERS = [
    { full_name: 'Shop Administrator', email: 'admin@labchem.local', password: 'Admin@123', role: 'admin', institution: '', phone: '', verified: 1 },
    { full_name: 'Demo School Teacher', email: 'school@labchem.local', password: 'School@123', role: 'user', institution: 'Demo High School', phone: '0900000001', verified: 1 },
    { full_name: 'Demo Student', email: 'user@labchem.local', password: 'User@123', role: 'user', institution: '', phone: '0900000002', verified: 0 }
  ];

  const DEMO_CATEGORIES = [
    ['Salts and Inorganic Reagents', 'Common salts and inorganic compounds for school and university practicals'],
    ['Dilute Acids and Bases', 'Ready-made dilute solutions for titration and pH work'],
    ['Indicators and Buffers', 'pH indicators, indicator paper and calibration buffers'],
    ['Organic and Biochemical Reagents', 'Sugars, starch and other organic reagents for biology and chemistry'],
    ['Consumables and Solvents', 'Water, filter paper and other everyday laboratory consumables']
  ];

  // [category, name, formula, CAS, grade, purity, pack, price, stock, hazard, description, safety notes]
  const DEMO_PRODUCTS = [
    [1, 'Sodium chloride', 'NaCl', '7647-14-5', 'Laboratory', '99% min', '500 g', 45000, 120, 'none',
      'General-purpose salt for preparing solutions and for osmosis, density and conductivity experiments.',
      'Not classified as hazardous in normal use. Avoid contact with eyes and wash hands after use.'],
    [1, 'Potassium chloride', 'KCl', '7447-40-7', 'Laboratory', '99% min', '500 g', 85000, 60, 'none',
      'Used for electrolyte solutions, flame tests and conductivity experiments.',
      'Not classified as hazardous in normal use. Avoid contact with eyes and wash hands after use.'],
    [1, 'Calcium carbonate', 'CaCO3', '471-34-1', 'Laboratory', '98.5% min', '500 g', 70000, 45, 'none',
      'Powder used in acid-carbonate reactions, gas collection and rate-of-reaction experiments.',
      'Avoid breathing dust. Wash hands after use.'],
    [1, 'Sodium hydrogencarbonate (sodium bicarbonate)', 'NaHCO3', '144-55-8', 'Laboratory', '99% min', '500 g', 60000, 80, 'none',
      'Mild base used for neutralisation, buffering and carbon dioxide demonstrations.',
      'Not classified as hazardous in normal use. Avoid contact with eyes.'],
    [1, 'Magnesium sulfate heptahydrate', 'MgSO4.7H2O', '10034-99-8', 'Laboratory', '99% min', '500 g', 90000, 40, 'none',
      'Hydrated salt for crystal growing and water-of-crystallisation experiments.',
      'Not classified as hazardous in normal use. Wash hands after use.'],
    [1, 'Sodium acetate, anhydrous', 'CH3COONa', '127-09-3', 'Laboratory', '99% min', '250 g', 95000, 35, 'none',
      'Used to prepare acetate buffers and for supersaturated solution demonstrations.',
      'Not classified as hazardous in normal use. Avoid contact with eyes.'],
    [2, 'Citric acid, anhydrous', 'C6H8O7', '77-92-9', 'Reagent', '99.5% min', '250 g', 110000, 50, 'low',
      'Weak organic acid for titration, descaling and food-chemistry experiments.',
      'Causes serious eye irritation. Wear safety glasses and wash hands after use.'],
    [2, 'Hydrochloric acid solution 0.1 M', 'HCl', '7647-01-0', 'Analytical', '0.1 mol/L', '500 mL', 180000, 30, 'low',
      'Ready-made dilute acid for acid-base titration and pH experiments.',
      'Dilute acid. May irritate skin and eyes. Wear safety glasses and gloves.'],
    [2, 'Sodium hydroxide solution 0.1 M', 'NaOH', '1310-73-2', 'Analytical', '0.1 mol/L', '500 mL', 180000, 30, 'low',
      'Ready-made dilute alkali for acid-base titration and neutralisation experiments.',
      'Dilute alkali. May irritate skin and eyes. Wear safety glasses and gloves. Keep the bottle closed.'],
    [3, 'Bromothymol blue indicator solution 0.04%', 'C27H28Br2O5S', '76-59-5', 'Reagent', '0.04% aqueous', '100 mL', 120000, 25, 'low',
      'pH indicator that changes from yellow (acidic) to blue (alkaline) between about pH 6.0 and 7.6.',
      'May stain skin and clothes. Wear safety glasses and gloves.'],
    [3, 'pH 7.00 buffer solution', 'Phosphate buffer', '', 'Analytical', 'pH 7.00 +/- 0.02', '500 mL', 150000, 40, 'none',
      'Standard buffer for calibrating pH meters.',
      'Not classified as hazardous in normal use. Do not return used buffer to the bottle.'],
    [3, 'pH 4.01 buffer solution', 'Phthalate buffer', '', 'Analytical', 'pH 4.01 +/- 0.02', '500 mL', 150000, 40, 'none',
      'Standard acidic buffer for two-point calibration of pH meters.',
      'Not classified as hazardous in normal use. Do not return used buffer to the bottle.'],
    [3, 'Universal pH indicator paper (pH 1-14)', '', '', 'Educational', 'pH 1-14', '100 strips', 55000, 90, 'none',
      'Colour-change paper for quick pH testing of household and laboratory solutions.',
      'Keep dry. Wash hands after handling wet strips.'],
    [4, 'D-Glucose, anhydrous', 'C6H12O6', '50-99-7', 'Laboratory', '99% min', '500 g', 130000, 30, 'none',
      'Used for Benedict test, fermentation and respiration experiments.',
      'Not classified as hazardous in normal use.'],
    [4, 'Sucrose', 'C12H22O11', '57-50-1', 'Laboratory', '99.5% min', '500 g', 80000, 40, 'none',
      'Used for density columns, fermentation and osmosis experiments.',
      'Not classified as hazardous in normal use.'],
    [4, 'Starch, soluble', '(C6H10O5)n', '9005-84-9', 'Reagent', 'Analytical reagent', '250 g', 105000, 25, 'none',
      'Used for the iodine test and for enzyme (amylase) experiments.',
      'Not classified as hazardous in normal use. Avoid breathing dust.'],
    [5, 'Deionised water', 'H2O', '7732-18-5', 'Laboratory', 'Deionised', '5 L', 65000, 70, 'none',
      'For preparing solutions, rinsing glassware and topping up batteries and steam irons.',
      'Not classified as hazardous.'],
    [5, 'Qualitative filter paper, 110 mm', '', '', 'Laboratory', 'Medium flow', '100 sheets', 85000, 55, 'none',
      'Round filter paper for general filtration in school and university laboratories.',
      'Not classified as hazardous.'],
    [1, 'Copper(II) sulfate pentahydrate', 'CuSO4.5H2O', '7758-99-8', 'Laboratory', '99% min', '250 g', 140000, 20, 'moderate',
      'Blue crystals for crystal growing, displacement reactions and electrolysis experiments.',
      'Harmful if swallowed. Causes serious eye irritation. Very toxic to aquatic life: never pour into drains. Verified institutions only.'],
    [1, 'Ammonium chloride', 'NH4Cl', '12125-02-9', 'Laboratory', '99.5% min', '250 g', 100000, 6, 'moderate',
      'Used for endothermic dissolving experiments, buffers and sublimation demonstrations.',
      'Harmful if swallowed. Causes serious eye irritation. Verified institutions only.']
  ];

  function buildSeed() {
    const base = Date.now() - 30 * 24 * 3600 * 1000;
    const iso = function (i) { return new Date(base + i * 3600 * 1000).toISOString(); };
    const db = { users: [], categories: [], products: [], orders: [], counters: {} };

    DEMO_USERS.forEach(function (u, i) {
      const salt = newSalt();
      db.users.push({
        id: i + 1, full_name: u.full_name, email: u.email, salt: salt, password_hash: hashPassword(u.password, salt),
        role: u.role, institution: u.institution, phone: u.phone, verified: u.verified, created_at: iso(i)
      });
    });
    DEMO_CATEGORIES.forEach(function (c, i) { db.categories.push({ id: i + 1, name: c[0], description: c[1] }); });
    DEMO_PRODUCTS.forEach(function (p, i) {
      db.products.push({
        id: i + 1, category_id: p[0], name: p[1], formula: p[2], cas_number: p[3], grade: p[4], purity: p[5], pack_size: p[6],
        price: p[7], stock: p[8], hazard_level: p[9], description: p[10], safety_notes: p[11], sds_url: '', image: null,
        is_active: 1, created_at: iso(i + 10)
      });
    });
    db.counters = { users: db.users.length, categories: db.categories.length, products: db.products.length, orders: 0 };
    return db;
  }

  /* ---------- load / save ---------- */
  function load() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.users && parsed.products && parsed.categories && parsed.orders && parsed.counters) return parsed;
      }
    } catch (err) { /* damaged data: fall through and rebuild */ }
    const fresh = buildSeed();
    try { localStorage.setItem(DB_KEY, JSON.stringify(fresh)); } catch (err) { /* storage blocked */ }
    return fresh;
  }

  const Store = {
    GRADES: GRADES, HAZARDS: HAZARDS, STATUSES: STATUSES, LOW_STOCK_LIMIT: LOW_STOCK_LIMIT,
    sha256: sha256, newSalt: newSalt, hashPassword: hashPassword,
    db: load(),

    /** Saves the database. Returns false when the browser storage is full or blocked. */
    save: function () {
      try { localStorage.setItem(DB_KEY, JSON.stringify(Store.db)); return true; }
      catch (err) { return false; }
    },
    /** Reloads the saved copy from localStorage (used to undo a change that could not be saved). */
    reload: function () { Store.db = load(); },
    /** Next auto-increment id for a table ("users", "products", ...). */
    nextId: function (table) { Store.db.counters[table] = (Store.db.counters[table] || 0) + 1; return Store.db.counters[table]; },
    /** Throws away all data and restores the demo data. */
    reset: function () {
      Store.db = buildSeed();
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf(CART_PREFIX) === 0) localStorage.removeItem(k); });
      return Store.save();
    },
    /** Shopping cart of one customer: { productId: quantity } */
    cartGet: function (uid) {
      try { return JSON.parse(localStorage.getItem(CART_PREFIX + uid)) || {}; } catch (err) { return {}; }
    },
    cartSet: function (uid, cart) {
      try { localStorage.setItem(CART_PREFIX + uid, JSON.stringify(cart)); } catch (err) { /* ignore */ }
    }
  };

  window.Store = Store;
})();
