'use strict';
/* ============================================================
   CONFIG — Supabase သုံးချင်ရင် ဒီ ၂ နေရာမှာ Project URL နဲ့
   anon (public) key ကို ထည့်ပါ။ Placeholder အတိုင်းထားရင်
   local-only mode နဲ့ အပြည့်အဝ အလုပ်လုပ်ပါတယ်။
   လျှို့ဝှက် key ကို ဒီထဲ လုံးဝ မထည့်ပါနဲ့။
   ============================================================ */
const SUPABASE_CONFIG = {
  url: 'https://hkkqtgetxqcogkkwaque.supabase.co',       // ဥပမာ https://xxxx.supabase.co
  anonKey: 'sb_publishable_6G0rhFM4RS0M1arn1g3waQ_Ft32e0Qc' // anon / publishable key သာ — secret key လုံးဝ မထည့်ရ
};
const SUPABASE_URL = SUPABASE_CONFIG.url;
const SUPABASE_ANON_KEY = SUPABASE_CONFIG.anonKey;

const LS_DATA = 'sayin_data_v1';
const LS_PIN = 'sayin_pin_hash_v1';
const LS_PIN_FAIL = 'sayin_pin_fail_v1';
const LS_SYNC_PENDING = 'sayin_sync_pending_v1';
const LS_ERROR_LOG = 'sayin_error_log_v1';
const DATA_VERSION = 3;
const APP_VERSION = '3.0.0';
const MAX_AMOUNT = 999999999999;
const DEFAULT_EXPENSE_CATS = ['အစား','လမ်းစရိတ်','ဈေးဝယ်','အိမ်စရိတ်','အခြား'];
const DEFAULT_INCOME_CATS = ['လစာ / ဝင်ငွေ','အရောင်း','အခြား ဝင်ငွေ'];
const NOTE_CATS = ['အထွေထွေ','အရေးကြီး','ကိုယ်ပိုင်','အလုပ်'];
const TAB_KEYS = { money:'money', debt:'debts', todo:'todos', note:'notes' };
const DEFAULT_WALLETS = [
  { id:'wallet-cash', name:'လက်ငင်းငွေ', builtin:true },
  { id:'wallet-bank', name:'ဘဏ်အကောင့်', builtin:true },
  { id:'wallet-kbz', name:'KBZ Pay', builtin:true },
  { id:'wallet-wave', name:'Wave Pay', builtin:true },
  { id:'wallet-other', name:'အခြား', builtin:true }
];
const MAX_TEXT = 200, MAX_LONG_TEXT = 10000, MAX_FILE_BYTES = 5 * 1024 * 1024;
function fmtDate(d){
  if(!isValidDateStr(d)) return d || '';
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const x = new Date(d + 'T00:00:00');
  return x.getDate() + ' ' + months[x.getMonth()] + ' ' + x.getFullYear();
}
function clip(v, max){ return String(v === undefined || v === null ? '' : v).slice(0, max || MAX_TEXT); }

function uid(){
  return Date.now().toString(36) + Math.random().toString(36).slice(2,10);
}
function nowIso(){ return new Date().toISOString(); }
function todayStr(d){
  const x = d ? new Date(d) : new Date();
  return x.getFullYear() + '-' + String(x.getMonth()+1).padStart(2,'0') + '-' + String(x.getDate()).padStart(2,'0');
}
function isValidDateStr(s){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
  const d = new Date(s + 'T00:00:00');
  return !isNaN(d) && todayStr(d) === s;
}
function validateAmount(v){
  if(v === '' || v === null || v === undefined) return { ok:false, error:'ပမာဏ ထည့်ပါ' };
  const n = Number(String(v).replace(/,/g,''));
  if(!isFinite(n)) return { ok:false, error:'ပမာဏ မှားနေပါတယ် — ဂဏန်းပဲ ထည့်ပါ' };
  if(n < 0) return { ok:false, error:'ပမာဏ အနုတ်လက္ခဏာ မရပါ' };
  if(n === 0) return { ok:false, error:'ပမာဏ 0 ထက် ကြီးရပါမယ်' };
  if(n > MAX_AMOUNT) return { ok:false, error:'ပမာဏ အလွန်ကြီးနေပါတယ်' };
  return { ok:true, value:n };
}
function fmt(n){
  const v = Number(n) || 0;
  return Math.round(v).toLocaleString('en-US');
}
function defaultCategories(){
  return {
    income: DEFAULT_INCOME_CATS.map(name => ({ id:'cat-in-' + name, name, builtin:true })),
    expense: DEFAULT_EXPENSE_CATS.map(name => ({ id:'cat-out-' + name, name, builtin:true }))
  };
}
function emptyState(){
  return {
    version: DATA_VERSION,
    money:[], debts:[], todos:[], notes:[],
    wallets: DEFAULT_WALLETS.map(w => Object.assign({}, w)),
    budgets:[], recurring:[],
    deleted:{ money:[], debts:[], todos:[], notes:[], wallets:[], budgets:[], recurring:[] },
    profile:{ displayName:'', currency:'Ks', timezone:'Asia/Yangon', photo:'' },
    categories: defaultCategories(),
    settings:{ dark:true, themeResetV16:true, font:16, hideDone:false, lastBackupAt:'',
      onboarded:false, notifications:false, lastNotifyDay:'', lastSyncAt:'' },
    meta:{ updated_at: nowIso() }
  };
}
function stamp(rec, fallbackDate){
  const base = rec.created_at || (isValidDateStr(fallbackDate) ? fallbackDate + 'T00:00:00.000Z' : nowIso());
  rec.created_at = base;
  rec.updated_at = rec.updated_at || base;
  return rec;
}
/* Migration: v1 records -> v2, in place, never dropping unknown fields. */
function migrateRecord(kind, r){
  if(!r || typeof r !== 'object') return null;
  const rec = Object.assign({}, r);
  if(!rec.id) rec.id = uid();
  if(kind === 'money'){
    rec.type = rec.type === 'in' ? 'in' : 'out';
    rec.amount = Math.abs(Number(rec.amount) || 0);
    rec.category = String(rec.category || (rec.type === 'in' ? DEFAULT_INCOME_CATS[0] : 'အခြား'));
    rec.note = clip(rec.note);
    rec.walletId = String(rec.walletId || 'wallet-cash');
    rec.date = isValidDateStr(rec.date) ? rec.date : todayStr();
    stamp(rec, rec.date);
  }else if(kind === 'debts'){
    rec.kind = rec.kind === 'payable' ? 'payable' : 'receivable';
    rec.person = String(rec.person || '');
    rec.phone = String(rec.phone || '');
    rec.amount = Math.abs(Number(rec.amount) || 0);
    rec.due = isValidDateStr(rec.due) ? rec.due : '';
    rec.note = String(rec.note || '');
    rec.payments = Array.isArray(rec.payments)
      ? rec.payments.filter(p => p && typeof p === 'object').map(p => ({
          id: p.id || uid(),
          amount: Math.abs(Number(p.amount) || 0),
          date: isValidDateStr(p.date) ? p.date : todayStr(),
          note: String(p.note || ''),
          created_at: p.created_at || nowIso()
        }))
      : [];
    const paidFromPayments = rec.payments.reduce((s,p) => s + p.amount, 0);
    rec.paid = rec.payments.length ? paidFromPayments : Math.min(Math.abs(Number(rec.paid) || 0), rec.amount);
    rec.settled = !!rec.settled || (rec.amount > 0 && rec.paid >= rec.amount);
    rec.status = rec.settled ? 'settled' : 'open';
    stamp(rec, rec.due);
  }else if(kind === 'todos'){
    rec.text = String(rec.text || '');
    rec.date = isValidDateStr(rec.date) ? rec.date : '';
    rec.done = !!rec.done;
    rec.priority = ['high','normal','low'].includes(rec.priority) ? rec.priority : 'normal';
    rec.reminder = String(rec.reminder || '');
    stamp(rec, rec.date);
  }else if(kind === 'notes'){
    rec.title = String(rec.title || '');
    rec.body = clip(rec.body, MAX_LONG_TEXT);
    rec.date = isValidDateStr(rec.date) ? rec.date : todayStr();
    rec.category = String(rec.category || 'အထွေထွေ');
    rec.pinned = !!rec.pinned;
    stamp(rec, rec.date);
  }
  return rec;
}
function normalizeWallets(input){
  const out = DEFAULT_WALLETS.map(w => Object.assign({}, w));
  if(Array.isArray(input)) for(const w of input){
    if(!w || typeof w !== 'object' || !String(w.name || '').trim()) continue;
    const name = clip(String(w.name).trim(), 60);
    const found = out.find(x => x.id === w.id);
    if(found){ if(!found.builtin) found.name = name; continue; }
    if(out.some(x => x.name === name)) continue;
    out.push({ id: w.id || uid(), name, builtin:false,
      created_at: w.created_at || nowIso(), updated_at: w.updated_at || w.created_at || nowIso() });
  }
  return out;
}
function normalizeBudgets(input){
  if(!Array.isArray(input)) return [];
  return input.filter(b => b && typeof b === 'object' && Number(b.amount) > 0).map(b => ({
    id: b.id || uid(), category: clip(b.category || '', 80),
    amount: Math.min(Math.abs(Number(b.amount) || 0), MAX_AMOUNT),
    created_at: b.created_at || nowIso(), updated_at: b.updated_at || b.created_at || nowIso()
  }));
}
function normalizeRecurring(input){
  if(!Array.isArray(input)) return [];
  return input.filter(r => r && typeof r === 'object').map(r => ({
    id: r.id || uid(), type: r.type === 'in' ? 'in' : 'out',
    amount: Math.min(Math.abs(Number(r.amount) || 0), MAX_AMOUNT),
    category: clip(r.category || 'အခြား', 80), walletId: String(r.walletId || 'wallet-cash'),
    note: clip(r.note), freq: ['daily','weekly','monthly','yearly'].includes(r.freq) ? r.freq : 'monthly',
    start: isValidDateStr(r.start) ? r.start : todayStr(),
    end: isValidDateStr(r.end) ? r.end : '',
    mode: r.mode === 'reminder' ? 'reminder' : 'auto',
    active: r.active !== false, lastKey: String(r.lastKey || ''),
    created_at: r.created_at || nowIso(), updated_at: r.updated_at || r.created_at || nowIso()
  })).filter(r => r.amount > 0);
}
function normalizeDeleted(input){
  const out = { money:[], debts:[], todos:[], notes:[], wallets:[], budgets:[], recurring:[] };
  if(input && typeof input === 'object') for(const k of Object.keys(out)){
    if(Array.isArray(input[k])) out[k] = input[k]
      .filter(t => t && t.id)
      .map(t => ({ id:String(t.id), deleted_at:String(t.deleted_at || nowIso()) }));
  }
  return out;
}
function budgetStatus(spent, budget){
  const pct = budget > 0 ? Math.round(spent / budget * 100) : 0;
  return { pct, level: spent > budget ? 'over' : (pct >= 80 ? 'warn' : 'ok') };
}
function recurringOccurrences(rec, upto){
  const out = [];
  if(!rec || rec.active === false) return out;
  let d = new Date(rec.start + 'T00:00:00');
  const end = rec.end && rec.end < upto ? rec.end : upto;
  let guard = 0;
  while(todayStr(d) <= end && guard++ < 400){
    out.push(todayStr(d));
    if(rec.freq === 'daily') d.setDate(d.getDate() + 1);
    else if(rec.freq === 'weekly') d.setDate(d.getDate() + 7);
    else if(rec.freq === 'yearly') d.setFullYear(d.getFullYear() + 1);
    else {
      const anchorDay = Number(rec.start.slice(8,10));
      const y = d.getFullYear(), m = d.getMonth() + 1;
      const last = new Date(y, m + 1, 0).getDate();
      d = new Date(y, m, Math.min(anchorDay, last));
    }
  }
  return out;
}
function normalizeCategories(input){
  const out = defaultCategories();
  if(input && typeof input === 'object'){
    for(const kind of ['income','expense']){
      if(Array.isArray(input[kind])){
        for(const c of input[kind]){
          if(!c || typeof c !== 'object' || !String(c.name || '').trim()) continue;
          const name = String(c.name).trim();
          if(out[kind].some(x => x.name === name)) continue;
          out[kind].push({ id: c.id || uid(), name, builtin:false });
        }
      }
    }
  }
  return out;
}
function normalize(s){
  const base = emptyState();
  if(!s || typeof s !== 'object') return base;
  const src = (s.data && typeof s.data === 'object' && (s.app === 'sayin' || s.version)) ? s.data : s;
  for(const k of ['money','debts','todos','notes']){
    const records = Array.isArray(src[k])
      ? src[k].map(r => migrateRecord(k, r)).filter(Boolean)
      : [];
    const byId = new Map();
    for(const r of records){
      if(byId.has(r.id)) byId.set(r.id, newerRecord(byId.get(r.id), r));
      else byId.set(r.id, r);
    }
    base[k] = Array.from(byId.values());
  }
  base.wallets = normalizeWallets(src.wallets);
  base.budgets = normalizeBudgets(src.budgets);
  base.recurring = normalizeRecurring(src.recurring);
  base.deleted = normalizeDeleted(src.deleted);
  for(const k of ['money','debts','todos','notes']){
    const tombs = new Map(base.deleted[k].map(t => [t.id, Date.parse(t.deleted_at) || 0]));
    base[k] = base[k].filter(r => !(tombs.has(r.id) && tombs.get(r.id) >= (Date.parse(r.updated_at || r.created_at || 0) || 0)));
  }
  if(src.profile && typeof src.profile === 'object'){
    base.profile.displayName = clip(src.profile.displayName, 80);
    base.profile.currency = clip(src.profile.currency || 'Ks', 10);
    base.profile.timezone = clip(src.profile.timezone || 'Asia/Yangon', 60);
    base.profile.photo = validPhotoDataUrl(src.profile.photo) ? src.profile.photo : '';
  }
  base.categories = normalizeCategories(src.categories);
  if(src.settings && typeof src.settings === 'object'){
    // Theme: default dark; a saved user choice (dark/light) is respected
    // and persists across refresh (QA section 12).
    base.settings.dark = src.settings.dark !== false;
    base.settings.themeResetV16 = true;
    const f = Number(src.settings.font);
    base.settings.font = [15,16,18,20].includes(f) ? f : 16;
    base.settings.hideDone = !!src.settings.hideDone;
    base.settings.lastBackupAt = String(src.settings.lastBackupAt || '');
    base.settings.onboarded = !!src.settings.onboarded;
    base.settings.notifications = !!src.settings.notifications;
    base.settings.lastNotifyDay = String(src.settings.lastNotifyDay || '');
    base.settings.lastSyncAt = String(src.settings.lastSyncAt || '');
  }
  if(src.meta && src.meta.updated_at) base.meta.updated_at = String(src.meta.updated_at);
  base.version = DATA_VERSION;
  return base;
}
function debtPaid(d){
  if(Array.isArray(d.payments) && d.payments.length)
    return d.payments.reduce((s,p) => s + (Number(p.amount) || 0), 0);
  return Number(d.paid) || 0;
}
function debtRemaining(d){
  if(d.settled || d.status === 'settled') return 0;
  return Math.max((Number(d.amount) || 0) - debtPaid(d), 0);
}
function debtIsSettled(d){
  return !!d.settled || d.status === 'settled' || ((Number(d.amount) || 0) > 0 && debtPaid(d) >= Number(d.amount));
}
function debtIsOverdue(d){
  return !debtIsSettled(d) && !!d.due && d.due < todayStr();
}
function newerRecord(a, b){
  const ta = Date.parse(a.updated_at || a.created_at || 0) || 0;
  const tb = Date.parse(b.updated_at || b.created_at || 0) || 0;
  return tb > ta ? b : a;
}
/* Merge two states by record id; newer updated_at wins. Never blind-overwrites. */
function mergeStates(local, incoming){
  const a = normalize(local), b = normalize(incoming);
  const out = normalize(local);
  for(const k of ['money','debts','todos','notes']){
    const map = new Map();
    for(const r of a[k]) map.set(r.id, r);
    for(const r of b[k]){
      if(map.has(r.id)) map.set(r.id, newerRecord(map.get(r.id), r));
      else map.set(r.id, r);
    }
    out[k] = Array.from(map.values());
  }
  out.categories = normalizeCategories({
    income: a.categories.income.concat(b.categories.income),
    expense: a.categories.expense.concat(b.categories.expense)
  });
  for(const k of ['wallets','budgets','recurring']){
    const map = new Map();
    for(const r of a[k]) map.set(r.id, r);
    for(const r of b[k]) map.set(r.id, map.has(r.id) ? newerRecord(map.get(r.id), r) : r);
    out[k] = Array.from(map.values());
  }
  out.wallets = normalizeWallets(out.wallets);
  out.deleted = normalizeDeleted(Object.fromEntries(
    Object.keys(a.deleted).map(k => [k, a.deleted[k].concat(b.deleted[k] || [])])));
  for(const k of ['money','debts','todos','notes','wallets','budgets','recurring']){
    const tombs = new Map(out.deleted[k].map(t => [t.id, Date.parse(t.deleted_at) || 0]));
    out[k] = out[k].filter(r => r.builtin || !(tombs.has(r.id) &&
      tombs.get(r.id) >= (Date.parse(r.updated_at || r.created_at || 0) || 0)));
  }
  out.settings.onboarded = a.settings.onboarded || b.settings.onboarded;
  if(!out.profile.displayName) out.profile.displayName = b.profile.displayName;
  if(!out.profile.photo && b.profile.photo) out.profile.photo = b.profile.photo;
  return out;
}
function validateImport(parsed){
  if(!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok:false, error:'ဒီ file ကို ဖတ်မရပါ — JSON backup file ဟုတ်မဟုတ် စစ်ပါ' };
  if(parsed.encrypted) return { ok:false, error:'ဒီ file က password နဲ့ လုံခြုံအောင် သိမ်းထားတဲ့ backup ပါ — password ထည့်ပြီးမှ ဖွင့်ပါ' };
  if(parsed.app && parsed.app !== 'sayin') return { ok:false, error:'ဒီ file က စာရင်းမှတ် backup မဟုတ်ပါ — backup file မှန်မှန် ရွေးပါ' };
  const src = (parsed.data && typeof parsed.data === 'object') ? parsed.data : parsed;
  const keys = ['money','debts','todos','notes'];
  if(!keys.some(k => Array.isArray(src[k])))
    return { ok:false, error:'ဒီ file ထဲမှာ စာရင်း data မတွေ့ပါ — backup file မှန်မှန် ရွေးပါ' };
  for(const k of keys){
    if(src[k] !== undefined && !Array.isArray(src[k]))
      return { ok:false, error:'backup file ပုံစံ မှားနေပါတယ် (' + k + ')' };
  }
  const state = normalize(parsed);
  return { ok:true, state, counts:{
    money: state.money.length, debts: state.debts.length,
    todos: state.todos.length, notes: state.notes.length,
    wallets: state.wallets.length, budgets: state.budgets.length,
    recurring: state.recurring.length
  }};
}
function pinLockState(failCount, lockedUntil, now){
  if(lockedUntil && now < lockedUntil)
    return { locked:true, waitSec: Math.ceil((lockedUntil - now) / 1000) };
  return { locked:false, waitSec:0 };
}
function nextPinFailure(failCount, now){
  const count = (Number(failCount) || 0) + 1;
  if(count >= 5) return { count:0, lockedUntil: now + 60 * 1000 };
  return { count, lockedUntil:0 };
}
function backupReminderDue(total, lastBackupAt, now){
  if(!(Number(total) > 0)) return false;
  const last = Date.parse(lastBackupAt || 0) || 0;
  return !last || ((now || Date.now()) - last > 30 * 24 * 3600 * 1000);
}

/* ---------- app state (browser only below) ---------- */
let state = emptyState();
let currentTab = 'home';
let editingId = null;
let formKind = 'out';
let modalMode = 'record';
let modalContext = null;
let saving = false;
let supabaseClient = null;
let currentUser = null;
let saveTimer = null;
let pendingCloudSave = false;
let syncRetryCount = 0;
let syncRetryTimer = null;
function setPendingCloudSave(v){ pendingCloudSave = !!v; try{ if(v) storageSet(LS_SYNC_PENDING,'1'); else storageRemove(LS_SYNC_PENDING); }catch(e){} }
let syncing = false;
let deferredInstall = null;
let lastDeleted = null;
let moneyFilter = { range:'all', from:'', to:'', type:'all', cat:'all', wallet:'all' };
let debtFilter = 'all';
let todoFilter = 'all';
let noteFilter = 'all';

function storageGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function storageSet(k,v){ try{ localStorage.setItem(k,v); return true; }catch(e){ return false; } }
function storageRemove(k){ try{ localStorage.removeItem(k); }catch(e){} }
/* Client error log: local ring buffer (max 50). Message only, clipped —
   never finance data, never shown raw to users. Admin can view it. */
function readErrorLog(){
  try{ const a = JSON.parse(storageGet(LS_ERROR_LOG) || '[]');
    return Array.isArray(a) ? a : []; }catch(e){ return []; }
}
function logClientError(msg){
  try{
    const clean = clip(String(msg || 'error').replace(/\s+/g,' '), 200);
    const log = readErrorLog();
    if(log.length && log[log.length-1].msg === clean) return; /* dedupe spam */
    log.push({ at: nowIso(), msg: clean, v: APP_VERSION });
    storageSet(LS_ERROR_LOG, JSON.stringify(log.slice(-50)));
  }catch(e){}
}
if(typeof window !== 'undefined' && window.addEventListener){
  window.addEventListener('error', (e) => logClientError(e && e.message));
  window.addEventListener('unhandledrejection', (e) =>
    logClientError(e && e.reason && e.reason.message ? e.reason.message : 'unhandled rejection'));
}
function loadLocal(){
  try{
    const raw = storageGet(LS_DATA);
    if(!raw) return emptyState();
    return normalize(JSON.parse(raw));
  }catch(e){ return emptyState(); }
}
function saveLocal(){
  state.version = DATA_VERSION;
  state.meta = state.meta || {};
  state.meta.updated_at = nowIso();
  return storageSet(LS_DATA, JSON.stringify(state));
}
function touch(rec){ rec.updated_at = nowIso(); if(!rec.created_at) rec.created_at = rec.updated_at; }
function el(tag, cls, text){
  const node = document.createElement(tag);
  if(cls) node.className = cls;
  if(text !== undefined && text !== null) node.textContent = String(text);
  return node;
}
/* Inline SVG icons (no emoji icons). */
const ICON_PATHS = {
  income:'M12 19V5m0 0-6 6m6-6 6 6',
  expense:'M12 5v14m0 0 6-6m-6 6-6-6',
  receivable:'M4 7h13m0 0-4-4m4 4-4 4M20 17H7m0 0 4 4m-4-4 4-4',
  payable:'M20 7H7m0 0 4-4M7 7l4 4M4 17h13m0 0-4 4m4-4-4-4',
  todo:'M4 6h16M4 12h16M4 18h10',
  overdue:'M12 8v5l3 2M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z',
  wallet:'M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v2M3 7v10a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2zm13.5 8h.01',
  debt:'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-6.5 9c.6-3.4 3.2-5 6.5-5s5.9 1.6 6.5 5M16 4.6a3.5 3.5 0 0 1 0 6.2M18.5 15.4c1.7.7 2.7 2.2 3 4.6',
  note:'M6 3h9l4 4v14H6zM15 3v4h4M9 12h6M9 16h6',
  pin:'M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10zm0-8.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z',
  check:'M4 12.5l5 5L20 6.5',
  bell:'M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 20a2 2 0 0 0 4 0',
  sun:'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon:'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
  edit:'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
  trash:'M3 6h18M8 6V4h8v2m1 0-1 14H8L7 6m4 5v6m4-6v6',
  money:'M12 3v18M16.5 6.5c-.8-1-2.4-1.5-4.5-1.5-2.8 0-4.5 1.3-4.5 3.2 0 4.4 9.4 2.4 9.4 6.6 0 2-2 3.2-4.9 3.2-2.2 0-3.9-.7-4.8-1.8'
};
function svgIcon(name){
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('fill','none');
  svg.setAttribute('stroke','currentColor');
  svg.setAttribute('stroke-width','2');
  svg.setAttribute('stroke-linecap','round');
  svg.setAttribute('stroke-linejoin','round');
  svg.setAttribute('aria-hidden','true');
  const path = document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d', ICON_PATHS[name] || ICON_PATHS.note);
  svg.appendChild(path);
  return svg;
}
function iconBubble(name, colorCls){
  const b = el('div','item-ic ' + (colorCls || 'ic-pink'));
  b.appendChild(svgIcon(name));
  return b;
}
let lastBalanceShown = null;
let balanceAnim = null;
function animateBalance(node, value){
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(balanceAnim) cancelAnimationFrame(balanceAnim);
  if(reduce || lastBalanceShown === value || typeof requestAnimationFrame !== 'function'){
    node.textContent = fmt(value);
    lastBalanceShown = value;
    return;
  }
  const from = lastBalanceShown === null ? 0 : lastBalanceShown;
  const start = performance.now(), dur = 650;
  const step = (t) => {
    const k = Math.min((t - start) / dur, 1);
    const eased = 1 - Math.pow(1 - k, 3);
    node.textContent = fmt(from + (value - from) * eased);
    if(k < 1) balanceAnim = requestAnimationFrame(step);
    else { lastBalanceShown = value; balanceAnim = null; }
  };
  balanceAnim = requestAnimationFrame(step);
}
let toastTimer = null;
function toast(msg, undoFn){
  const t = document.getElementById('toast');
  t.textContent = '';
  t.appendChild(document.createTextNode(msg));
  if(undoFn){
    const b = el('button', null, 'ပြန်ယူမယ်');
    b.type = 'button';
    b.addEventListener('click', () => { undoFn(); hideToast(); });
    t.appendChild(b);
  }
  t.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, undoFn ? 7000 : 2800);
}
function hideToast(){ document.getElementById('toast').style.display = 'none'; }
'use strict';
/* ---------- totals, dashboard, chart ---------- */
function moneyTotals(list){
  let income = 0, expense = 0;
  for(const m of (list || state.money)){
    if(m.type === 'in') income += Number(m.amount) || 0;
    else expense += Number(m.amount) || 0;
  }
  return { income, expense, balance: income - expense };
}
function debtTotals(){
  let receivable = 0, payable = 0, overdue = 0, overdueAmt = 0;
  for(const d of state.debts){
    const left = debtRemaining(d);
    if(left > 0){
      if(d.kind === 'receivable') receivable += left; else payable += left;
    }
    if(debtIsOverdue(d)){ overdue++; overdueAmt += left; }
  }
  return { receivable, payable, overdue, overdueAmt };
}
function totalBox(label, value, cls, suffix, icon, iconCls){
  const box = el('div','total');
  if(icon){
    const ic = el('div','ic ' + (iconCls || 'ic-pink'));
    ic.appendChild(svgIcon(icon));
    box.appendChild(ic);
  }
  box.appendChild(el('div','lbl',label));
  box.appendChild(el('div','val ' + (cls || ''), fmt(value) + (suffix === undefined ? ' Ks' : suffix)));
  return box;
}
function barRow(label, value, max, color){
  const row = el('div','bar-row');
  row.appendChild(el('div', null, label));
  const track = el('div','bar-track');
  const fill = el('div','bar-fill');
  fill.style.width = (max > 0 ? Math.max(2, Math.round(value / max * 100)) : 0) + '%';
  fill.style.background = color;
  track.appendChild(fill);
  row.appendChild(track);
  row.appendChild(el('div','bar-num', fmt(value)));
  return row;
}
function renderDashboard(){
  const card = document.getElementById('dashboard');
  card.textContent = '';
  const m = moneyTotals(), d = debtTotals();
  const todoLeft = state.todos.filter(x => !x.done).length;
  const hero = el('div','hero');
  hero.appendChild(el('div','balance-label','စုစုပေါင်းလက်ကျန်'));
  const bal = el('div','balance');
  const balNum = el('span', null, fmt(m.balance));
  bal.appendChild(balNum);
  bal.appendChild(document.createTextNode(' '));
  bal.appendChild(el('small', null, 'ကျပ်'));
  hero.appendChild(bal);
  hero.appendChild(el('div','hero-status',
    m.balance > 0 ? 'ငွေကြေးစီမံမှု လွယ်ကူလာပြီ' :
    m.balance < 0 ? 'သုံးငွေ ဝင်ငွေထက် များနေပါတယ်' :
    'စာရင်း စထည့်ပြီး လက်ကျန်ကို ကြည့်ပါ'));
  const heroWallet = el('div','hero-wallet'); heroWallet.appendChild(svgIcon('wallet')); hero.appendChild(heroWallet);
  card.appendChild(hero);
  animateBalance(balNum, m.balance);
  const flowGrid = el('div','flow-grid');
  flowGrid.appendChild(totalBox('ဝင်ငွေ', m.income, 'in', ' ကျပ်', 'income', 'ic-green'));
  flowGrid.appendChild(totalBox('သုံးငွေ', m.expense, 'out', ' ကျပ်', 'expense', 'ic-red'));
  card.appendChild(flowGrid);
  card.appendChild(el('h3','section','အမြန်လုပ်ဆောင်ရန်'));
  const qa = el('div','quick-actions');
  for(const [label,icon,cls,fn] of [
    ['ငွေထည့်','wallet','ic-blue', () => { openForm('money', null); const seg=document.querySelectorAll('.seg button'); if(seg[1]) seg[1].click(); }],
    ['ငွေသုံး','wallet','ic-purple', () => { openForm('money', null); }],
    ['အကြွေး','debt','ic-purple', () => openForm('debt', null)],
    ['မှတ်စု','note','ic-pink', () => openForm('note', null)]
  ]){
    const b = el('button','qa-btn'); b.type = 'button';
    b.setAttribute('aria-label', label);
    const ic = el('span','ic ' + cls); ic.appendChild(svgIcon(icon)); b.appendChild(ic);
    b.appendChild(el('span', null, label));
    b.addEventListener('click', fn); qa.appendChild(b);
  }
  card.appendChild(qa);
  const recentHead = el('div','section-row');
  recentHead.appendChild(el('h3','section','နောက်ဆုံးမှတ်တမ်းများ'));
  const viewAll = el('button','view-all','အားလုံးကြည့်ရန်'); viewAll.type = 'button';
  viewAll.addEventListener('click', () => { currentTab = 'money'; render(); window.scrollTo(0,0); });
  recentHead.appendChild(viewAll);
  card.appendChild(recentHead);
  const recentTx = state.money.slice()
    .sort((a,b) => String(b.date || b.updated_at || '').localeCompare(String(a.date || a.updated_at || '')))
    .slice(0,3);
  if(!recentTx.length){
    const empty = el('div','empty recent-empty');
    empty.appendChild(iconBubble('note','ic-purple'));
    empty.appendChild(el('div','empty-title','မှတ်တမ်း မရှိသေးပါ'));
    empty.appendChild(el('p','auth-status','ငွေထည့် / ငွေသုံး ခလုတ်ကို နှိပ်ပြီး ပထမစာရင်း စထည့်ပါ။'));
    const add = el('button','btn','ငွေစာရင်း ထည့်မယ်'); add.type = 'button';
    add.addEventListener('click', () => openForm('money', null));
    empty.appendChild(add);
    card.appendChild(empty);
  }else{
    const ul = el('ul','tx-list tx-card');
    for(const tx of recentTx){
      const li = el('li','tx-row');
      li.appendChild(iconBubble(tx.type === 'in' ? 'income' : 'expense', tx.type === 'in' ? 'ic-green' : 'ic-pink'));
      const main = el('button','tx-main'); main.type = 'button';
      main.setAttribute('aria-label', (tx.note || tx.category || 'ငွေ') + ' ပြင်ရန်');
      main.appendChild(el('span','tx-title', tx.note || tx.category || 'ငွေ'));
      main.appendChild(el('span','tx-sub', (tx.category || 'အခြား') + ' • ' + fmtDate(tx.date)));
      main.addEventListener('click', () => openForm('money', tx));
      li.appendChild(main);
      const amtWrap = el('span','tx-amt-wrap');
      amtWrap.appendChild(el('span','tx-amt ' + (tx.type === 'in' ? 'in' : 'out'),
        (tx.type === 'in' ? '+' : '-') + fmt(tx.amount) + ' ကျပ်'));
      amtWrap.appendChild(el('span','tx-pill', tx.category || 'အခြား'));
      li.appendChild(amtWrap);
      const edit = el('button','tx-icon-btn'); edit.type = 'button';
      edit.setAttribute('aria-label','ပြင်မယ်'); edit.appendChild(svgIcon('edit'));
      edit.addEventListener('click', (e) => { e.stopPropagation(); openForm('money', tx); });
      const del = el('button','tx-icon-btn danger'); del.type = 'button';
      del.setAttribute('aria-label','ဖျက်မယ်'); del.appendChild(svgIcon('trash'));
      del.addEventListener('click', (e) => { e.stopPropagation(); deleteItem('money', tx); });
      li.appendChild(edit); li.appendChild(del);
      ul.appendChild(li);
    }
    card.appendChild(ul);
  }
  const grid = el('div','dash-grid');
  grid.appendChild(totalBox('ရရန်', d.receivable, 'in', undefined, 'receivable', 'ic-green'));
  grid.appendChild(totalBox('ပေးရန်', d.payable, 'out', undefined, 'payable', 'ic-red'));
  grid.appendChild(totalBox('လုပ်စရာကျန်', todoLeft, '', ' ခု', 'todo', 'ic-purple'));
  grid.appendChild(totalBox('ရက်လွန်အကြွေး', d.overdue, d.overdue ? 'warn' : '', ' ခု', 'overdue', 'ic-amber'));
  card.appendChild(grid);
  const est = m.balance + d.receivable - d.payable;
  const breakdown = el('div','dash-grid');
  breakdown.appendChild(totalBox('လက်ထဲရှိငွေ (ဝင်ငွေ − သုံးငွေ)', m.balance, m.balance >= 0 ? 'in' : 'out'));
  breakdown.appendChild(totalBox('အကြွေးပါပြီး ခန့်မှန်းလက်ကျန်', est, est >= 0 ? 'in' : 'out'));
  card.appendChild(el('h3','section','ငွေအခြေအနေ ခွဲပြချက်'));
  card.appendChild(breakdown);
  card.appendChild(el('h3','section','ငွေထားရာနေရာ အလိုက် လက်ကျန်'));
  const wgrid = el('div','dash-grid');
  for(const w of state.wallets) wgrid.appendChild(totalBox(w.name, walletBalance(w.id), walletBalance(w.id) >= 0 ? 'in' : 'out', undefined, 'wallet', 'ic-blue'));
  card.appendChild(wgrid);
  renderBudgetSummary(card);

  const today = todayStr();
  const todayTodos = state.todos.filter(x => !x.done && x.date === today);
  const overdueDebts = state.debts.filter(debtIsOverdue);
  const recent = []
    .concat(state.money.map(x => ({ tab:'money', when:x.updated_at || x.date, label:(x.note || x.category || 'ငွေ'), amt:(x.type === 'in' ? '+' : '-') + fmt(x.amount) })))
    .concat(state.debts.map(x => ({ tab:'debt', when:x.updated_at || x.due, label:x.person || 'အကြွေး', amt:fmt(debtRemaining(x)) })))
    .concat(state.todos.map(x => ({ tab:'todo', when:x.updated_at || x.date, label:x.text || 'လုပ်စရာ', amt:x.done ? 'ပြီးပြီ' : 'ကျန်' })))
    .concat(state.notes.map(x => ({ tab:'todo', when:x.updated_at || x.date, label:x.title || 'မှတ်စု', amt:x.date || '' })))
    .sort((a,b) => String(b.when || '').localeCompare(String(a.when || '')))
    .slice(0,5);

  function miniSection(title, rows, emptyText){
    card.appendChild(el('h3','section',title));
    if(!rows.length){ card.appendChild(el('p','auth-status',emptyText)); return; }
    const ul = el('ul','mini-list');
    for(const r of rows){
      const li = document.createElement('li');
      const b = el('button', null, r.label);
      b.type = 'button';
      b.addEventListener('click', () => { currentTab = r.tab; render(); });
      li.appendChild(b);
      li.appendChild(el('span', null, r.amt));
      ul.appendChild(li);
    }
    card.appendChild(ul);
  }
  miniSection('ဒီနေ့လုပ်စရာ', todayTodos.map(x => ({ tab:'todo', label:x.text, amt:'ဒီနေ့' })), 'ဒီနေ့ လုပ်စရာ မရှိပါ။');
  miniSection('ရက်လွန်အကြွေး', overdueDebts.map(x => ({ tab:'debt', label:x.person, amt:fmt(debtRemaining(x)) + ' Ks' })), 'ရက်လွန်အကြွေး မရှိပါ။');
}
function walletName(id){
  const w = state.wallets.find(x => x.id === id);
  return w ? w.name : 'အခြား';
}
function walletBalance(id){
  let bal = 0;
  for(const m of state.money){
    if((m.walletId || 'wallet-cash') !== id) continue;
    bal += m.type === 'in' ? (Number(m.amount)||0) : -(Number(m.amount)||0);
  }
  return bal;
}
function monthSpent(category){
  const prefix = todayStr().slice(0,7);
  return state.money.filter(x => x.type !== 'in' && String(x.date||'').startsWith(prefix) &&
    (!category || x.category === category)).reduce((sum,x) => sum + (Number(x.amount)||0), 0);
}
function renderBudgetSummary(card){
  if(!state.budgets.length) return;
  card.appendChild(el('h3','section','ဒီလ သုံးငွေအကန့်အသတ်'));
  for(const b of state.budgets){
    const spent = monthSpent(b.category);
    const st = budgetStatus(spent, b.amount);
    card.appendChild(el('div', 'budget-label',
      (b.category || 'စုစုပေါင်း') + ' — ' + fmt(spent) + ' / ' + fmt(b.amount) + ' Ks (' + st.pct + '%)' +
      (st.level === 'over' ? ' — ကျော်သွားပြီ' : st.level === 'warn' ? ' — သတိထားပါ' : ' — အဆင်ပြေပါတယ်')));
    const bar = el('div','progress ' + (st.level === 'over' ? 'over' : st.level === 'warn' ? 'warn' : 'ok'));
    bar.setAttribute('role','progressbar'); bar.setAttribute('aria-label',(b.category || 'စုစုပေါင်း') + ' သုံးငွေအကန့်အသတ်');
    bar.setAttribute('aria-valuemin','0'); bar.setAttribute('aria-valuemax','100');
    bar.setAttribute('aria-valuenow', String(Math.min(st.pct,100)));
    const fill = document.createElement('div');
    fill.style.width = Math.min(st.pct, 100) + '%';
    bar.appendChild(fill); card.appendChild(bar);
  }
}
function renderChart(){
  const card = document.getElementById('chart-card');
  card.textContent = '';
  const prefix = todayStr().slice(0,7);
  const thisMonth = state.money.filter(x => String(x.date || '').startsWith(prefix));
  const t = moneyTotals(thisMonth);
  card.appendChild(el('h3','section','ဒီလ ဝင်ငွေ / သုံးငွေ'));
  card.style.setProperty('--x','1');
  const max = Math.max(t.income, t.expense, 1);
  card.appendChild(barRow('ဝင်ငွေ', t.income, max, '#22C55E'));
  card.appendChild(barRow('သုံးငွေ', t.expense, max, '#F43F5E'));
  card.appendChild(el('h3','section','အမျိုးအစားအလိုက် သုံးငွေ (ဒီလ)'));
  const byCat = {};
  for(const x of thisMonth){
    if(x.type !== 'in') byCat[x.category || 'အခြား'] = (byCat[x.category || 'အခြား'] || 0) + (Number(x.amount) || 0);
  }
  const cats = Object.keys(byCat).sort((a,b) => byCat[b] - byCat[a]);
  if(!cats.length) card.appendChild(el('p','auth-status','ဒီလ သုံးငွေ မရှိသေးပါ။'));
  const catMax = cats.length ? byCat[cats[0]] : 1;
  for(const c of cats) card.appendChild(barRow(c, byCat[c], catMax, 'linear-gradient(90deg,#EC4899,#A855F7)'));
}

/* ---------- filters + list ---------- */
function chip(label, active, onClick){
  const b = el('button','chip' + (active ? ' active' : ''), label);
  b.type = 'button';
  b.setAttribute('aria-pressed', active ? 'true' : 'false');
  b.addEventListener('click', onClick);
  return b;
}
function renderFilters(){
  const box = document.getElementById('filters');
  box.textContent = '';
  const row = el('div','filters');
  if(currentTab === 'money'){
    const ranges = [['all','အားလုံး'],['today','ဒီနေ့'],['week','ဒီအပတ်'],['month','ဒီလ'],['lastmonth','ပြီးခဲ့သည့်လ'],['custom','ရက်ရွေးမယ်']];
    for(const [v,label] of ranges)
      row.appendChild(chip(label, moneyFilter.range === v, () => { moneyFilter.range = v; render(); }));
    box.appendChild(row);
    const row2 = el('div','filter-row');
    for(const [v,label] of [['all','ငွေအားလုံး'],['in','ဝင်ငွေပဲ'],['out','သုံးငွေပဲ']])
      row2.appendChild(chip(label, moneyFilter.type === v, () => { moneyFilter.type = v; render(); }));
    const sel = document.createElement('select');
    sel.setAttribute('aria-label','အမျိုးအစား စစ်ရန်');
    const allOpt = document.createElement('option');
    allOpt.value = 'all'; allOpt.textContent = 'အမျိုးအစားအားလုံး';
    sel.appendChild(allOpt);
    const names = new Set();
    state.categories.income.concat(state.categories.expense).forEach(c => names.add(c.name));
    state.money.forEach(x => { if(x.category) names.add(x.category); });
    for(const name of names){
      const o = document.createElement('option');
      o.value = name; o.textContent = name;
      if(moneyFilter.cat === name) o.selected = true;
      sel.appendChild(o);
    }
    sel.addEventListener('change', () => { moneyFilter.cat = sel.value; render(); });
    row2.appendChild(sel);
    const wsel = document.createElement('select');
    wsel.setAttribute('aria-label','ငွေထားရာနေရာ စစ်ရန်');
    const wAll = document.createElement('option');
    wAll.value = 'all'; wAll.textContent = 'နေရာအားလုံး'; wsel.appendChild(wAll);
    for(const w of state.wallets){
      const o = document.createElement('option');
      o.value = w.id; o.textContent = w.name;
      if(moneyFilter.wallet === w.id) o.selected = true;
      wsel.appendChild(o);
    }
    wsel.addEventListener('change', () => { moneyFilter.wallet = wsel.value; render(); });
    row2.appendChild(wsel);
    box.appendChild(row2);
    if(moneyFilter.range === 'custom'){
      const row3 = el('div','filter-row');
      const from = document.createElement('input');
      from.type = 'date'; from.value = moneyFilter.from; from.setAttribute('aria-label','စရက်');
      const to = document.createElement('input');
      to.type = 'date'; to.value = moneyFilter.to; to.setAttribute('aria-label','ဆုံးရက်');
      from.addEventListener('change', () => { moneyFilter.from = from.value; renderList(); });
      to.addEventListener('change', () => { moneyFilter.to = to.value; renderList(); });
      row3.appendChild(el('span', null, 'မှ'));
      row3.appendChild(from);
      row3.appendChild(el('span', null, 'ထိ'));
      row3.appendChild(to);
      box.appendChild(row3);
    }
  }else if(currentTab === 'debt'){
    for(const [v,label] of [['all','အားလုံး'],['overdue','ရက်လွန်'],['open','မရှင်းရသေး'],['settled','ရှင်းပြီး'],['receivable','ရရန်'],['payable','ပေးရန်']])
      row.appendChild(chip(label, debtFilter === v, () => { debtFilter = v; render(); }));
    box.appendChild(row);
  }else if(currentTab === 'todo'){
    for(const [v,label] of [['all','အားလုံး'],['today','ဒီနေ့'],['overdue','ရက်လွန်']])
      row.appendChild(chip(label, todoFilter === v, () => { todoFilter = v; render(); }));
    row.appendChild(chip(state.settings.hideDone ? 'ပြီးတာ ပြမယ်' : 'ပြီးတာ ဖျောက်မယ်', !!state.settings.hideDone, () => {
      state.settings.hideDone = !state.settings.hideDone;
      persist(); render();
    }));
    box.appendChild(row);
  }else{
    row.appendChild(chip('အားလုံး', noteFilter === 'all', () => { noteFilter = 'all'; render(); }));
    row.appendChild(chip('အရေးကြီးမှတ်စုပဲ', noteFilter === '__pinned__', () => { noteFilter = '__pinned__'; render(); }));
    const cats = new Set(NOTE_CATS.concat(state.notes.map(x => x.category).filter(Boolean)));
    for(const c of cats)
      row.appendChild(chip(c, noteFilter === c, () => { noteFilter = c; render(); }));
    box.appendChild(row);
  }
}
function inMoneyRange(date){
  const today = todayStr();
  if(moneyFilter.range === 'all') return true;
  if(moneyFilter.range === 'today') return date === today;
  if(moneyFilter.range === 'month') return String(date).startsWith(today.slice(0,7));
  if(moneyFilter.range === 'lastmonth'){
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1);
    return String(date).startsWith(todayStr(d).slice(0,7));
  }
  if(moneyFilter.range === 'week'){
    const d = new Date(); const day = (d.getDay() + 6) % 7;
    const mon = new Date(d); mon.setDate(d.getDate() - day);
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    return date >= todayStr(mon) && date <= todayStr(sun);
  }
  if(moneyFilter.range === 'custom'){
    if(moneyFilter.from && date < moneyFilter.from) return false;
    if(moneyFilter.to && date > moneyFilter.to) return false;
    return true;
  }
  return true;
}
function matches(item, q){
  if(!q) return true;
  const hay = [item.note,item.category,item.person,item.phone,item.text,item.title,item.body,item.date,
    item.walletId ? walletName(item.walletId) : '', item.amount !== undefined ? String(item.amount) : '']
    .filter(Boolean).join(' ').toLowerCase();
  return hay.includes(q.toLowerCase());
}
function filteredItems(){
  const q = document.getElementById('search').value.trim();
  let items = [];
  if(currentTab === 'money'){
    items = state.money.filter(x =>
      inMoneyRange(x.date) &&
      (moneyFilter.type === 'all' || x.type === moneyFilter.type) &&
      (moneyFilter.cat === 'all' || x.category === moneyFilter.cat) &&
      (moneyFilter.wallet === 'all' || (x.walletId || 'wallet-cash') === moneyFilter.wallet));
    items.sort((a,b) => String(b.date).localeCompare(String(a.date)) || String(b.updated_at).localeCompare(String(a.updated_at)));
  }else if(currentTab === 'debt'){
    items = state.debts.filter(x => {
      if(debtFilter === 'overdue') return debtIsOverdue(x);
      if(debtFilter === 'open') return !debtIsSettled(x);
      if(debtFilter === 'settled') return debtIsSettled(x);
      if(debtFilter === 'receivable' || debtFilter === 'payable') return x.kind === debtFilter;
      return true;
    });
    items.sort((a,b) => (debtIsSettled(a) - debtIsSettled(b)) || String(a.due || '9999').localeCompare(String(b.due || '9999')));
  }else if(currentTab === 'todo'){
    const today = todayStr();
    items = state.todos.filter(x => {
      if(state.settings.hideDone && x.done) return false;
      if(todoFilter === 'today') return x.date === today;
      if(todoFilter === 'overdue') return !x.done && x.date && x.date < today;
      return true;
    });
    const pri = { high:0, normal:1, low:2 };
    items.sort((a,b) => (a.done - b.done) || ((pri[a.priority] ?? 1) - (pri[b.priority] ?? 1)) || String(a.date || '9999').localeCompare(String(b.date || '9999')));
  }else{
    items = state.notes.filter(x => noteFilter === 'all' || (noteFilter === '__pinned__' ? !!x.pinned : x.category === noteFilter));
    items.sort((a,b) => (b.pinned - a.pinned) || String(b.updated_at || b.date).localeCompare(String(a.updated_at || a.date)));
  }
  return items.filter(x => matches(x, q));
}
function deleteItem(tab, item){
  if(!confirm('ဒီစာရင်းကို ဖျက်မှာ သေချာလား?')) return;
  const key = TAB_KEYS[tab];
  const idx = state[key].findIndex(x => x.id === item.id);
  if(idx < 0) return;
  const removed = state[key][idx];
  state[key].splice(idx, 1);
  state.deleted[key] = (state.deleted[key] || []).filter(t => t.id !== removed.id);
  state.deleted[key].push({ id: removed.id, deleted_at: nowIso() });
  lastDeleted = { key, item: removed, index: idx };
  persist(); render();
  toast('ဖျက်လိုက်ပြီ', () => {
    if(!lastDeleted) return;
    state[lastDeleted.key].splice(Math.min(lastDeleted.index, state[lastDeleted.key].length), 0, lastDeleted.item);
    state.deleted[lastDeleted.key] = (state.deleted[lastDeleted.key] || []).filter(t => t.id !== lastDeleted.item.id);
    touch(lastDeleted.item);
    lastDeleted = null;
    persist(); render();
    toast('ပြန်ယူလိုက်ပြီ');
  });
}
function actionButtons(item, tab, extra){
  const row = el('div','row-btns');
  if(extra) for(const b of extra) row.appendChild(b);
  const edit = el('button','small-btn','ပြင်မယ်');
  edit.type = 'button';
  edit.addEventListener('click', () => openForm(tab, item));
  const del = el('button','small-btn danger','ဖျက်မယ်');
  del.type = 'button';
  del.addEventListener('click', () => deleteItem(tab, item));
  row.appendChild(edit);
  row.appendChild(del);
  return row;
}
function emptyStateBox(){
  const box = el('div','empty card');
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 64 64'); svg.setAttribute('aria-hidden','true');
  const rect = document.createElementNS('http://www.w3.org/2000/svg','rect');
  rect.setAttribute('x','14'); rect.setAttribute('y','8'); rect.setAttribute('width','36'); rect.setAttribute('height','48');
  rect.setAttribute('rx','6'); rect.setAttribute('fill','none'); rect.setAttribute('stroke','#EC4899'); rect.setAttribute('stroke-width','3');
  svg.appendChild(rect);
  for(const y of [22,32,42]){
    const line = document.createElementNS('http://www.w3.org/2000/svg','line');
    line.setAttribute('x1','21'); line.setAttribute('x2','43');
    line.setAttribute('y1',String(y)); line.setAttribute('y2',String(y));
    line.setAttribute('stroke','#A855F7'); line.setAttribute('stroke-width','3'); line.setAttribute('stroke-linecap','round');
    svg.appendChild(line);
  }
  box.appendChild(svg);
  box.appendChild(el('div','empty-title','စာရင်း မရှိသေးပါ'));
  box.appendChild(el('p','auth-status','+ ခလုတ်ကို နှိပ်ပြီး စတင်ထည့်ပါ'));
  const b = el('button','btn','+ အသစ်ထည့်မယ်');
  b.type = 'button';
  b.addEventListener('click', () => openForm(currentTab === 'home' ? 'money' : currentTab, null));
  box.appendChild(b);
  return box;
}
/* Notes live on the လုပ်စရာ page (no separate bottom tab). */
function renderNotesSection(list){
  const head = el('div','section-row');
  head.appendChild(el('h2','section','မှတ်စုများ'));
  const add = el('button','view-all','+ မှတ်စု ထည့်မယ်'); add.type = 'button';
  add.addEventListener('click', () => openForm('note', null));
  head.appendChild(add);
  list.appendChild(head);
  const q = document.getElementById('search').value.trim();
  const notes = state.notes.filter(x => matches(x, q))
    .sort((a,b) => (b.pinned - a.pinned) || String(b.updated_at || b.date).localeCompare(String(a.updated_at || a.date)));
  if(!notes.length){
    const empty = el('div','empty card');
    empty.appendChild(el('div','empty-title','မှတ်စု မရှိသေးပါ'));
    empty.appendChild(el('p','auth-status','+ မှတ်စု ထည့်မယ် ခလုတ်ကို နှိပ်ပြီး စရေးပါ'));
    list.appendChild(empty);
    return;
  }
  for(const item of notes){
    const box = el('div','item');
    const main = el('div','main');
    box.appendChild(iconBubble(item.pinned ? 'pin' : 'note', item.pinned ? 'ic-pink' : 'ic-purple'));
    const title = el('div','title');
    if(item.pinned) title.appendChild(el('span','pill pink','အရေးကြီးမှတ်စု'));
    title.appendChild(document.createTextNode(' ' + (item.title || 'မှတ်စု')));
    main.appendChild(title);
    if(item.body) main.appendChild(el('div','sub clamp', item.body));
    const nmeta = el('div','meta-row');
    nmeta.appendChild(el('span','pill gray', item.category || 'အထွေထွေ'));
    nmeta.appendChild(el('span', null, fmtDate(item.date) + (item.pinned ? ' • အပေါ်မှာ ပြထားသည်' : '')));
    main.appendChild(nmeta);
    const pin = el('button','small-btn', item.pinned ? 'အရေးကြီး ဖြုတ်မယ်' : 'အရေးကြီး ထားမယ်');
    pin.type = 'button';
    pin.addEventListener('click', () => {
      item.pinned = !item.pinned; touch(item); persist(); render();
    });
    main.appendChild(actionButtons(item, 'note', [pin]));
    box.appendChild(main);
    list.appendChild(box);
  }
}
function renderList(){
  if(currentTab === 'home') return;
  const list = document.getElementById('list');
  list.textContent = '';
  const titles = { money:'ငွေစာရင်း', debt:'အကြွေးစာရင်း', todo:'လုပ်စရာစာရင်း', note:'မှတ်စုများ' };
  list.appendChild(el('h2','section', titles[currentTab]));
  let items;
  try{ items = filteredItems(); }
  catch(e){
    const errBox = el('div','empty card');
    errBox.appendChild(el('div','empty-title','စာရင်း ဖွင့်မရသေးပါ'));
    errBox.appendChild(el('p','auth-status','ခဏစောင့်ပြီး ထပ်စမ်းကြည့်ပါ။ စာရင်းတွေ မပျောက်ပါ။'));
    const retry = el('button','btn','ထပ်စမ်းမယ်');
    retry.type = 'button';
    retry.addEventListener('click', render);
    errBox.appendChild(retry);
    list.appendChild(errBox);
    return;
  }
  if(!items.length){
    list.appendChild(emptyStateBox());
    if(currentTab === 'todo') renderNotesSection(list);
    return;
  }
  for(const item of items){
    const box = el('div','item');
    const main = el('div','main');
    if(currentTab === 'money'){
      const isIn = item.type === 'in';
      box.appendChild(iconBubble(isIn ? 'income' : 'expense', isIn ? 'ic-green' : 'ic-red'));
      const title = el('div','title');
      title.appendChild(document.createTextNode((item.note || item.category || 'ငွေ') + ' '));
      title.appendChild(el('span','pill ' + (isIn ? 'green' : 'red'), isIn ? 'ဝင်ငွေ' : 'သုံးငွေ'));
      main.appendChild(title);
      const meta = el('div','meta-row');
      meta.appendChild(el('span','pill gray', item.category || 'အခြား'));
      meta.appendChild(el('span', null, walletName(item.walletId) + ' • ' + fmtDate(item.date)));
      main.appendChild(meta);
      main.appendChild(actionButtons(item, 'money'));
      box.appendChild(main);
      const amtBox = el('div','amt ' + (isIn ? 'in' : 'out'), (isIn ? '+' : '-') + fmt(item.amount));
      amtBox.appendChild(el('small', null, 'Ks'));
      box.appendChild(amtBox);
    }else if(currentTab === 'debt'){
      const recv = item.kind === 'receivable';
      box.appendChild(iconBubble('debt', recv ? 'ic-green' : 'ic-red'));
      const settled = debtIsSettled(item);
      const title = el('div','title');
      title.appendChild(document.createTextNode((item.person || '') + ' '));
      title.appendChild(el('span','pill ' + (settled ? 'blue' : (recv ? 'green' : 'red')),
        settled ? 'ရှင်းပြီး' : (recv ? 'ရရန်' : 'ပေးရန်')));
      if(debtIsOverdue(item)){
        title.appendChild(document.createTextNode(' '));
        title.appendChild(el('span','pill amber','ရက်လွန်နေပြီ'));
      }
      main.appendChild(title);
      main.appendChild(el('div','sub',
        'မူလ ' + fmt(item.amount) + ' Ks • ပေးပြီး ' + fmt(debtPaid(item)) + ' Ks • ကျန် ' + fmt(debtRemaining(item)) + ' Ks'));
      if(item.amount > 0){
        const dp = el('div','debt-progress');
        const df = document.createElement('div');
        df.style.width = Math.min(100, Math.round(debtPaid(item) / item.amount * 100)) + '%';
        dp.appendChild(df);
        main.appendChild(dp);
      }
      main.appendChild(el('div','sub',
        (item.phone ? 'ဖုန်း: ' + item.phone + ' • ' : '') +
        (item.due ? 'ပေးရမည့်ရက်: ' + fmtDate(item.due) : 'ရက် မသတ်မှတ်ထား') +
        (item.note ? ' • ' + item.note : '')));
      if(item.phone){
        const telRow = el('div','sub');
        const tel = el('a','tel-link','ဖုန်းခေါ်မယ်: ' + item.phone);
        tel.href = 'tel:' + String(item.phone).replace(/[^+0-9]/g,'');
        telRow.appendChild(tel); main.appendChild(telRow);
      }
      if(item.payments && item.payments.length){
        const hist = el('div','pay-history');
        hist.appendChild(el('div', null, 'ပေးချေမှုမှတ်တမ်း'));
        for(const p of item.payments){
          const line = el('div', null, '• ' + fmtDate(p.date) + ' — ' + fmt(p.amount) + ' Ks' + (p.note ? ' (' + p.note + ')' : ''));
          hist.appendChild(line);
          const prow = el('div','row-btns');
          const pe = el('button','small-btn','ပေးချေမှု ပြင်မယ်'); pe.type = 'button';
          pe.addEventListener('click', () => openPaymentForm(item, p));
          const pd = el('button','small-btn danger','ပေးချေမှု ဖျက်မယ်'); pd.type = 'button';
          pd.addEventListener('click', () => {
            if(!confirm('ဒီပေးချေမှုကို ဖျက်မှာ သေချာလား?')) return;
            item.payments = item.payments.filter(x => x.id !== p.id);
            item.paid = debtPaid(item);
            item.settled = item.amount > 0 && item.paid >= item.amount;
            item.status = item.settled ? 'settled' : 'open';
            touch(item); persist(); render(); toast('ပေးချေမှု ဖျက်လိုက်ပြီ');
          });
          prow.appendChild(pe); prow.appendChild(pd); hist.appendChild(prow);
        }
        main.appendChild(hist);
      }
      const extras = [];
      if(!settled){
        const pay = el('button','small-btn','ပေးချေမယ်');
        pay.type = 'button';
        pay.addEventListener('click', () => openPaymentForm(item));
        extras.push(pay);
      }
      const share = el('button','small-btn','အကျဉ်း ပို့မယ်');
      share.type = 'button';
      share.addEventListener('click', () => shareText(debtSummaryText(item)));
      extras.push(share);
      main.appendChild(actionButtons(item, 'debt', extras));
      box.appendChild(main);
      const debtAmt = el('div','amt ' + (recv ? 'in' : 'out'), fmt(debtRemaining(item)));
      debtAmt.appendChild(el('small', null, 'ကျန် Ks'));
      box.appendChild(debtAmt);
    }else if(currentTab === 'todo'){
      const wrap = el('label','check-wrap');
      const check = document.createElement('input');
      check.type = 'checkbox'; check.className = 'check'; check.checked = !!item.done;
      check.setAttribute('aria-label','ပြီးပြီ');
      check.addEventListener('change', () => {
        item.done = check.checked; touch(item); persist(); render();
      });
      wrap.appendChild(check);
      box.appendChild(wrap);
      const title = el('div','title' + (item.done ? ' done-text' : ''));
      title.appendChild(document.createTextNode((item.text || '') + ' '));
      if(item.priority === 'high') title.appendChild(el('span','pill red','အရေးကြီး'));
      else if(item.priority === 'low') title.appendChild(el('span','pill gray','အေးဆေး'));
      else title.appendChild(el('span','pill blue','ပုံမှန်'));
      if(!item.done && item.date && item.date < todayStr()){
        title.appendChild(document.createTextNode(' '));
        title.appendChild(el('span','pill amber','ရက်လွန်'));
      }
      main.appendChild(title);
      if(item.date) main.appendChild(el('div','sub','ရက်: ' + fmtDate(item.date)));
      if(item.reminder) main.appendChild(el('div','sub','သတိပေးချိန်: ' + item.reminder));
      main.appendChild(actionButtons(item, 'todo'));
      box.appendChild(main);
    }else{
      box.appendChild(iconBubble(item.pinned ? 'pin' : 'note', item.pinned ? 'ic-pink' : 'ic-purple'));
      const title = el('div','title');
      if(item.pinned) title.appendChild(el('span','pill pink','အရေးကြီးမှတ်စု'));
      title.appendChild(document.createTextNode(' ' + (item.title || 'မှတ်စု')));
      main.appendChild(title);
      if(item.body) main.appendChild(el('div','sub clamp', item.body));
      const nmeta = el('div','meta-row');
      nmeta.appendChild(el('span','pill gray', item.category || 'အထွေထွေ'));
      nmeta.appendChild(el('span', null, fmtDate(item.date) + (item.pinned ? ' • အပေါ်မှာ ပြထားသည်' : '')));
      main.appendChild(nmeta);
      const pin = el('button','small-btn', item.pinned ? 'အရေးကြီး ဖြုတ်မယ်' : 'အရေးကြီး ထားမယ်');
      pin.type = 'button';
      pin.addEventListener('click', () => {
        item.pinned = !item.pinned; touch(item); persist(); render();
      });
      main.appendChild(actionButtons(item, 'note', [pin]));
      box.appendChild(main);
    }
    list.appendChild(box);
  }
  if(currentTab === 'todo') renderNotesSection(list);
}
function debtSummaryText(d){
  return [
    'စာရင်းမှတ် — အကြွေးအကျဉ်း',
    'နာမည်: ' + (d.person || ''),
    'အမျိုးအစား: ' + (d.kind === 'receivable' ? 'ရရန်' : 'ပေးရန်'),
    'မူလ: ' + fmt(d.amount) + ' Ks',
    'ပေးပြီး: ' + fmt(debtPaid(d)) + ' Ks',
    'ကျန်: ' + fmt(debtRemaining(d)) + ' Ks',
    d.due ? 'ပေးရမည့်ရက်: ' + d.due : '',
    debtIsSettled(d) ? 'အခြေအနေ: ရှင်းပြီး' : (debtIsOverdue(d) ? 'အခြေအနေ: ရက်လွန်နေပြီ' : 'အခြေအနေ: မရှင်းရသေး')
  ].filter(Boolean).join('\n');
}
function render(){
  document.querySelectorAll('nav.tabs button').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === currentTab);
  });
  const isHome = currentTab === 'home';
  /* Each bottom tab shows only its own page: dashboard is home-only,
     chart belongs to the money page, list/search/filters to list pages. */
  const dash = document.getElementById('dashboard');
  if(dash) dash.classList.toggle('hidden', !isHome);
  const brand = document.querySelector('.brand');
  if(brand) brand.classList.toggle('hidden', !isHome);
  for(const id of ['search','filters','list']){
    const n = document.getElementById(id);
    if(n) n.classList.toggle('hidden', isHome);
  }
  const chart = document.getElementById('chart-card');
  if(chart) chart.classList.toggle('hidden', currentTab !== 'money');
  updateHeaderAvatar();
  renderDashboard();
  renderFilters();
  renderList();
  renderChart();
  renderCategories();
  if(typeof renderWallets === 'function') renderWallets();
  if(typeof renderBudgets === 'function') renderBudgets();
  if(typeof renderRecurring === 'function') renderRecurring();
  if(typeof maybeNotify === 'function') maybeNotify();
  updateBanners();
}
'use strict';
/* ---------- bottom-sheet forms ---------- */
function field(labelText, input, errorId){
  const wrap = document.createElement('div');
  const lab = el('label','f',labelText);
  if(input.id) lab.htmlFor = input.id;
  wrap.appendChild(lab);
  wrap.appendChild(input);
  const err = el('div','field-error');
  err.setAttribute('role','alert');
  err.id = errorId || ('err-' + (input.id || 'x'));
  wrap.appendChild(err);
  return wrap;
}
function setError(id, msg){
  const n = document.getElementById(id);
  if(n) n.textContent = msg || '';
  return !msg;
}
function textInput(id, value, placeholder, type){
  const i = document.createElement('input');
  i.id = id; i.className = 'f'; i.type = type || 'text';
  i.value = value || ''; i.placeholder = placeholder || '';
  i.maxLength = (type === 'email' ? 254 : MAX_TEXT);
  return i;
}
function numInput(id, value){
  const i = textInput(id, value === undefined || value === null ? '' : value, '0');
  i.inputMode = 'decimal';
  return i;
}
function dateInput(id, value){
  const i = document.createElement('input');
  i.id = id; i.className = 'f'; i.type = 'date';
  i.value = value || '';
  return i;
}
function selectInput(id, options, value){
  const s = document.createElement('select');
  s.id = id; s.className = 'f';
  for(const opt of options){
    const o = document.createElement('option');
    o.value = opt.value; o.textContent = opt.label;
    if(opt.value === value) o.selected = true;
    s.appendChild(o);
  }
  return s;
}
function segControl(options, current, onPick){
  const seg = el('div','seg');
  for(const opt of options){
    const b = el('button', null, opt.label);
    b.type = 'button';
    if(opt.value === current) b.className = opt.cls;
    b.addEventListener('click', () => {
      formKind = opt.value;
      seg.querySelectorAll('button').forEach(x => { x.className = ''; });
      b.className = opt.cls;
      if(onPick) onPick(opt.value);
    });
    seg.appendChild(b);
  }
  return seg;
}
function categoryNames(kind){
  return state.categories[kind === 'in' ? 'income' : 'expense'].map(c => c.name);
}
function categorySelect(id, kind, value){
  const names = categoryNames(kind);
  if(value && !names.includes(value)) names.push(value);
  return selectInput(id, names.map(n => ({ value:n, label:n })), value || names[0]);
}
function openModal(title, saveLabel){
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-error').textContent = '';
  const save = document.getElementById('modal-save');
  save.textContent = saveLabel || 'သိမ်းမယ်';
  save.disabled = false;
  save.classList.remove('hidden');
  document.getElementById('modal-bg').classList.add('open');
}
function closeModal(){
  document.getElementById('modal-bg').classList.remove('open');
  if(modalMode === 'backup-pass' && modalContext && modalContext.resolve){
    const resolve = modalContext.resolve; modalContext = null; resolve(null);
  }
  editingId = null; modalContext = null; saving = false;
}
/* Masked password prompt for encrypted backup (never window.prompt — visible on screen). */
function askBackupPassword(title, hint){
  return new Promise(resolve => {
    modalMode = 'backup-pass';
    modalContext = { resolve };
    const body = document.getElementById('modal-body');
    body.textContent = '';
    body.appendChild(el('p','auth-status', hint));
    body.appendChild(field('Backup password *', textInput('f-backup-pass','','','password')));
    openModal(title, 'ဆက်လုပ်မယ်');
    const input = document.getElementById('f-backup-pass');
    if(input) setTimeout(() => input.focus(), 50);
  });
}
function openAddMenu(){
  modalMode = 'addmenu'; modalContext = null;
  const body = document.getElementById('modal-body');
  body.textContent = '';
  const grid = el('div','add-menu');
  for(const [label,icon,sub,fn] of [
    ['ငွေထည့်','income','ဝင်ငွေ ထည့်ရန်', () => { openForm('money', null); const seg=document.querySelectorAll('.seg button'); if(seg[1]) seg[1].click(); }],
    ['ငွေသုံး','expense','သုံးငွေ ထည့်ရန်', () => openForm('money', null)],
    ['အကြွေး','debt','ရရန် / ပေးရန်', () => openForm('debt', null)],
    ['Todo','todo','လုပ်စရာ ထည့်ရန်', () => openForm('todo', null)],
    ['မှတ်စု','note','မှတ်စု ရေးရန်', () => openForm('note', null)]
  ]){
    const b = el('button');
    b.type = 'button';
    b.setAttribute('aria-label', label + ' အသစ်ထည့်ရန်');
    b.appendChild(svgIcon(icon));
    b.appendChild(el('span', null, label));
    b.appendChild(el('small', null, sub));
    b.addEventListener('click', fn);
    grid.appendChild(b);
  }
  body.appendChild(grid);
  openModal('ဘာထည့်မလဲ?', 'သိမ်းမယ်');
  document.getElementById('modal-save').classList.add('hidden');
}
function openForm(tab, item){
  currentTab = tab;
  modalMode = 'record';
  modalContext = { tab };
  editingId = item ? item.id : null;
  const body = document.getElementById('modal-body');
  body.textContent = '';
  const names = { money:'ငွေ', debt:'အကြွေး', todo:'လုပ်စရာ', note:'မှတ်စု' };
  if(tab === 'money'){
    formKind = item ? item.type : 'out';
    body.appendChild(field('အမျိုးအစား', segControl([
      { value:'out', label:'သုံးငွေ', cls:'on-out' },
      { value:'in', label:'ဝင်ငွေ', cls:'on-in' }
    ], formKind, (kind) => {
      const old = document.getElementById('f-category');
      if(old) old.replaceWith(categorySelect('f-category', kind, ''));
    }), 'err-f-kind'));
    body.appendChild(field('ပမာဏ (Ks) *', numInput('f-amount', item ? item.amount : '')));
    body.appendChild(field('အမျိုးအစား', categorySelect('f-category', formKind, item ? item.category : '')));
    body.appendChild(field('ငွေထားရာနေရာ', selectInput('f-wallet',
      state.wallets.map(w => ({ value:w.id, label:w.name })),
      item ? (item.walletId || 'wallet-cash') : 'wallet-cash')));
    body.appendChild(field('မှတ်ချက်', textInput('f-note', item ? item.note : '', 'ဥပမာ — နေ့လယ်စာ')));
    body.appendChild(field('ရက်စွဲ *', dateInput('f-date', item ? item.date : todayStr())));
  }else if(tab === 'debt'){
    formKind = item ? item.kind : 'receivable';
    body.appendChild(field('အမျိုးအစား', segControl([
      { value:'receivable', label:'ရရန် (သူများဆီက)', cls:'on-in' },
      { value:'payable', label:'ပေးရန် (ကိုယ်ပေးရမှာ)', cls:'on-out' }
    ], formKind), 'err-f-kind'));
    body.appendChild(field('နာမည် *', textInput('f-person', item ? item.person : '', 'ဥပမာ — မောင်မောင်')));
    body.appendChild(field('ဖုန်းနံပါတ် (မထည့်လည်း ရ)', textInput('f-phone', item ? item.phone : '', '09…', 'tel')));
    body.appendChild(field('မူလအကြွေး ပမာဏ (Ks) *', numInput('f-amount', item ? item.amount : '')));
    body.appendChild(field('ပေးရမည့်ရက်', dateInput('f-due', item ? item.due : '')));
    body.appendChild(field('မှတ်ချက်', textInput('f-note', item ? item.note : '', '')));
    if(item) body.appendChild(el('p','auth-status','ပေးပြီး ' + fmt(debtPaid(item)) + ' Ks • ကျန် ' + fmt(debtRemaining(item)) + ' Ks'));
  }else if(tab === 'todo'){
    body.appendChild(field('လုပ်စရာ *', textInput('f-text', item ? item.text : '', 'ဥပမာ — ဈေးသွားရန်')));
    body.appendChild(field('အရေးကြီးမှုအဆင့်', selectInput('f-priority', [
      { value:'high', label:'အရေးကြီး' },
      { value:'normal', label:'ပုံမှန်' },
      { value:'low', label:'အေးဆေး' }
    ], item ? item.priority : 'normal')));
    body.appendChild(field('ရက်စွဲ (မထည့်လည်း ရ)', dateInput('f-date', item ? item.date : '')));
    body.appendChild(field('သတိပေးချိန် (မထည့်လည်း ရ)', textInput('f-reminder', item ? item.reminder : '', 'ဥပမာ — မနက် ၉ နာရီ')));
  }else{
    body.appendChild(field('ခေါင်းစဉ်', textInput('f-title', item ? item.title : '', '')));
    const area = document.createElement('textarea');
    area.id = 'f-body'; area.className = 'f';
    area.value = item ? (item.body || '') : ''; area.maxLength = MAX_LONG_TEXT;
    body.appendChild(field('မှတ်စု', area));
    body.appendChild(field('အမျိုးအစား', selectInput('f-note-cat',
      NOTE_CATS.map(c => ({ value:c, label:c })), item ? item.category : 'အထွေထွေ')));
    const line = el('label','check-line');
    const pin = document.createElement('input');
    pin.id = 'f-pinned'; pin.type = 'checkbox'; pin.className = 'check';
    pin.checked = !!(item && item.pinned);
    line.appendChild(pin);
    line.appendChild(document.createTextNode('အရေးကြီးမှတ်စု — အပေါ်မှာ ပြမယ်'));
    body.appendChild(line);
  }
  openModal((item ? 'ပြင်ရန် — ' : 'အသစ်ထည့်ရန် — ') + names[tab]);
  const first = body.querySelector('input, textarea, select');
  if(first) setTimeout(() => { try{ first.focus({ preventScroll:true }); }catch(e){} }, 80);
}
function openPaymentForm(debt, payment){
  modalMode = 'payment';
  modalContext = { debtId: debt.id, paymentId: payment ? payment.id : null };
  const body = document.getElementById('modal-body');
  body.textContent = '';
  body.appendChild(el('p','auth-status',
    debt.person + ' • ကျန် ' + fmt(debtRemaining(debt)) + ' Ks'));
  body.appendChild(field('ပေးချေငွေ ပမာဏ (Ks) *', numInput('f-pay-amount', payment ? payment.amount : '')));
  body.appendChild(field('ရက်စွဲ *', dateInput('f-pay-date', payment ? payment.date : todayStr())));
  body.appendChild(field('မှတ်ချက်', textInput('f-pay-note', payment ? payment.note : '', '')));
  openModal(payment ? 'ပေးချေမှု ပြင်ရန်' : 'ပေးချေမယ်', payment ? 'သိမ်းမယ်' : 'ပေးချေမယ်');
}
function val(id){
  const n = document.getElementById(id);
  return n ? String(n.value).trim() : '';
}
function saveModal(){
  if(saving) return;
  if(!document.getElementById('modal-bg').classList.contains('open')) return;
  if(['record','payment','category','wallet','budget','recurring'].includes(modalMode) && !modalContext) return;
  saving = true;
  const saveBtn = document.getElementById('modal-save');
  saveBtn.disabled = true;
  try{
    if(modalMode === 'record') saveRecord();
    else if(modalMode === 'payment') savePayment();
    else if(modalMode === 'import') { /* buttons inside body handle it */ }
    else if(modalMode === 'pin') savePinForm();
    else if(modalMode === 'backup-pass'){
      const resolve = modalContext && modalContext.resolve;
      const value = val('f-backup-pass');
      modalContext = null;
      document.getElementById('modal-bg').classList.remove('open');
      if(resolve) resolve(value);
    }
    else if(modalMode === 'category') saveCategoryForm();
    else if(modalMode === 'auth-reset') requestPasswordReset();
    else if(modalMode === 'auth-newpass') saveNewPassword();
    else if(modalMode === 'wallet') saveWalletForm();
    else if(modalMode === 'budget') saveBudgetForm();
    else if(modalMode === 'recurring') saveRecurringForm();
    else if(modalMode === 'profile') saveProfileForm();
    else if(modalMode === 'photo-crop') savePhotoCrop();
    else if(modalMode === 'support') saveSupportForm();
    else if(modalMode === 'announce') saveAnnounceForm();
  }finally{
    saving = false;
    saveBtn.disabled = false;
  }
}
function saveRecord(){
  const tab = modalContext.tab;
  let data = null, ok = true;
  if(tab === 'money'){
    const amt = validateAmount(val('f-amount'));
    ok = setError('err-f-amount', amt.ok ? '' : amt.error) && ok;
    const date = val('f-date');
    ok = setError('err-f-date', isValidDateStr(date) ? '' : 'ရက်စွဲ မှန်မှန် ရွေးပါ') && ok;
    if(!ok) return;
    data = { type:formKind, amount:amt.value, category:val('f-category'), walletId:val('f-wallet') || 'wallet-cash', note:clip(val('f-note')), date };
  }else if(tab === 'debt'){
    const amt = validateAmount(val('f-amount'));
    ok = setError('err-f-person', val('f-person') ? '' : 'နာမည် ထည့်ပါ') && ok;
    ok = setError('err-f-amount', amt.ok ? '' : amt.error) && ok;
    const due = val('f-due');
    ok = setError('err-f-due', (!due || isValidDateStr(due)) ? '' : 'ရက်စွဲ မှားနေပါတယ်') && ok;
    if(!ok) return;
    data = { kind:formKind, person:clip(val('f-person'),100), phone:clip(val('f-phone'),30), amount:amt.value, due, note:clip(val('f-note')) };
  }else if(tab === 'todo'){
    ok = setError('err-f-text', val('f-text') ? '' : 'လုပ်စရာ ရေးပါ') && ok;
    const date = val('f-date');
    ok = setError('err-f-date', (!date || isValidDateStr(date)) ? '' : 'ရက်စွဲ မှားနေပါတယ်') && ok;
    if(!ok) return;
    data = { text:clip(val('f-text')), priority:val('f-priority') || 'normal', date, reminder:clip(val('f-reminder'),60) };
  }else{
    const has = !!(val('f-title') || val('f-body'));
    ok = setError('err-f-body', has ? '' : 'ခေါင်းစဉ် သို့မဟုတ် မှတ်စု ရေးပါ') && ok;
    if(!ok) return;
    data = {
      title: clip(val('f-title')), body: clip(val('f-body'), MAX_LONG_TEXT),
      category: val('f-note-cat') || 'အထွေထွေ',
      pinned: document.getElementById('f-pinned').checked
    };
    if(!editingId) data.date = todayStr();
  }
  const key = TAB_KEYS[tab];
  if(editingId){
    const found = state[key].find(x => x.id === editingId);
    if(found){
      Object.assign(found, data);
      if(tab === 'debt'){
        found.paid = debtPaid(found);
        found.settled = debtIsSettled(found);
        found.status = found.settled ? 'settled' : 'open';
      }
      touch(found);
    }
  }else{
    const rec = Object.assign({ id: uid(), created_at: nowIso(), updated_at: nowIso() }, data);
    if(tab === 'debt'){ rec.paid = 0; rec.payments = []; rec.settled = false; rec.status = 'open'; }
    if(tab === 'todo') rec.done = false;
    state[key].push(rec);
  }
  persist(); closeModal(); render();
  toast('သိမ်းလိုက်ပြီ');
}
function savePayment(){
  const debt = state.debts.find(x => x.id === modalContext.debtId);
  if(!debt){ closeModal(); return; }
  const amt = validateAmount(val('f-pay-amount'));
  let ok = setError('err-f-pay-amount', amt.ok ? '' : amt.error);
  const existingPay = modalContext.paymentId
    ? (debt.payments || []).find(x => x.id === modalContext.paymentId) : null;
  const maxPay = debtRemaining(debt) + (existingPay ? Number(existingPay.amount) || 0 : 0);
  if(amt.ok && amt.value > maxPay)
    ok = setError('err-f-pay-amount', 'ကျန်ငွေ ' + fmt(maxPay) + ' Ks ထက် ပိုမရပါ') && false;
  const date = val('f-pay-date');
  ok = setError('err-f-pay-date', isValidDateStr(date) ? '' : 'ရက်စွဲ မှန်မှန် ရွေးပါ') && ok;
  if(!ok) return;
  debt.payments = Array.isArray(debt.payments) ? debt.payments : [];
  if(existingPay){
    existingPay.amount = amt.value; existingPay.date = date; existingPay.note = clip(val('f-pay-note'));
  }else{
    debt.payments.push({ id: uid(), amount: amt.value, date, note: clip(val('f-pay-note')), created_at: nowIso() });
  }
  debt.paid = debtPaid(debt);
  debt.settled = debt.paid >= debt.amount;
  debt.status = debt.settled ? 'settled' : 'open';
  touch(debt);
  persist(); closeModal(); render();
  toast(debt.settled ? 'အပြည့် ရှင်းပြီးပြီ' : 'ပေးချေမှု သိမ်းလိုက်ပြီ');
}
'use strict';
/* ---------- categories ---------- */
function renderCategories(){
  const area = document.getElementById('category-area');
  if(!area) return;
  area.textContent = '';
  for(const [kind,label] of [['income','ဝင်ငွေ အမျိုးအစား'],['expense','သုံးငွေ အမျိုးအစား']]){
    area.appendChild(el('h3','section',label));
    for(const cat of state.categories[kind]){
      const row = el('div','cat-row');
      row.appendChild(el('span','name',cat.name));
      if(cat.builtin){
        row.appendChild(el('span','pill gray','မူလ'));
      }else{
        const edit = el('button','small-btn','ပြင်မယ်');
        edit.type = 'button';
        edit.addEventListener('click', () => openCategoryForm(kind, cat));
        const del = el('button','small-btn danger','ဖျက်မယ်');
        del.type = 'button';
        del.addEventListener('click', () => {
          if(!confirm('အမျိုးအစား "' + cat.name + '" ကို ဖျက်မှာ သေချာလား? စာရင်းဟောင်းတွေမှာ နာမည် ကျန်နေပါမယ်။')) return;
          state.categories[kind] = state.categories[kind].filter(x => x.id !== cat.id);
          persist(); render();
          toast('အမျိုးအစား ဖျက်လိုက်ပြီ');
        });
        row.appendChild(edit);
        row.appendChild(del);
      }
      area.appendChild(row);
    }
    const add = el('button','btn secondary','+ ' + label + ' အသစ် ထည့်မယ်');
    add.type = 'button';
    add.style.marginTop = '10px';
    add.addEventListener('click', () => openCategoryForm(kind, null));
    area.appendChild(add);
  }
}
function openCategoryForm(kind, cat){
  modalMode = 'category';
  modalContext = { kind, catId: cat ? cat.id : null };
  const body = document.getElementById('modal-body');
  body.textContent = '';
  body.appendChild(field('အမျိုးအစား နာမည် *', textInput('f-cat-name', cat ? cat.name : '', 'ဥပမာ — ကျန်းမာရေး')));
  openModal(cat ? 'အမျိုးအစား ပြင်ရန်' : 'အမျိုးအစား အသစ် ထည့်ရန်');
}
function saveCategoryForm(){
  const name = val('f-cat-name');
  if(!setError('err-f-cat-name', name ? '' : 'အမျိုးအစား နာမည် ထည့်ပါ')) return;
  const kind = modalContext.kind;
  const dup = state.categories[kind].some(c => c.name === name && c.id !== modalContext.catId);
  if(!setError('err-f-cat-name', dup ? 'ဒီနာမည်နဲ့ အမျိုးအစား ရှိပြီးသားပါ' : '')) return;
  if(modalContext.catId){
    const cat = state.categories[kind].find(c => c.id === modalContext.catId);
    if(cat && !cat.builtin){
      const oldName = cat.name;
      cat.name = name;
      const type = kind === 'income' ? 'in' : 'out';
      for(const m of state.money){
        if(m.type === type && m.category === oldName){ m.category = name; touch(m); }
      }
    }
  }else{
    state.categories[kind].push({ id: uid(), name, builtin:false });
  }
  persist(); closeModal(); render();
  toast('အမျိုးအစား သိမ်းလိုက်ပြီ');
}

/* ---------- backup / import / share ---------- */
function downloadFile(name, content, type){
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportBackup(){
  state.settings.lastBackupAt = nowIso();
  saveLocal();
  const payload = { app:'sayin', version: DATA_VERSION, exported_at: nowIso(), data: state };
  downloadFile('sayin-backup-' + todayStr() + '.json', JSON.stringify(payload, null, 2), 'application/json');
  auditLog('data_export', {});
  render();
  toast('JSON အရန်သိမ်းဆည်းမှု ထုတ်လိုက်ပြီ');
}
function csvCell(v){
  const s = String(v === undefined || v === null ? '' : v);
  return '"' + s.replace(/"/g,'""') + '"';
}
function exportCsv(){
  const rows = [['type','date','name_or_note','category_or_kind','amount','paid','remaining','status','extra']];
  for(const m of state.money)
    rows.push(['money-' + m.type, m.date, m.note || '', m.category || '', m.amount, '', '', '', walletName(m.walletId)]);
  for(const d of state.debts)
    rows.push(['debt-' + d.kind, d.due || '', d.person || '', d.phone || '', d.amount, debtPaid(d), debtRemaining(d), debtIsSettled(d) ? 'settled' : 'open', d.note || '']);
  for(const t of state.todos)
    rows.push(['todo', t.date || '', t.text || '', t.priority || 'normal', '', '', '', t.done ? 'done' : 'open', '']);
  for(const n of state.notes)
    rows.push(['note', n.date || '', n.title || '', n.category || '', '', '', '', n.pinned ? 'pinned' : '', n.body || '']);
  for(const b of state.budgets)
    rows.push(['budget', todayStr().slice(0,7), b.category || 'စုစုပေါင်း', '', b.amount, monthSpent(b.category), '', budgetStatus(monthSpent(b.category), b.amount).pct + '%', '']);
  for(const r of state.recurring)
    rows.push(['recurring-' + r.freq, r.start, r.note || '', r.category || '', r.amount, '', '', r.active ? 'active' : 'off', r.mode]);
  const csv = '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\n');
  state.settings.lastBackupAt = nowIso();
  saveLocal();
  downloadFile('sayin-' + todayStr() + '.csv', csv, 'text/csv;charset=utf-8');
  render();
  toast('CSV ထုတ်လိုက်ပြီ');
}
function importBackup(file){
  if(file.size > MAX_FILE_BYTES){ toast('File အလွန်ကြီးနေပါတယ် — 5 MB အောက်ပဲ လက်ခံပါတယ်'); return; }
  if(!/\.(json|sayin)$/i.test(file.name) && file.type && !file.type.includes('json')){
    toast('JSON / .sayin backup file ပဲ လက်ခံပါတယ်'); return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    let parsed;
    try{ parsed = JSON.parse(String(reader.result)); }
    catch(e){ toast('ဒီ file ကို ဖတ်မရပါ — JSON backup file ဟုတ်မဟုတ် စစ်ပါ'); return; }
    if(parsed && parsed.encrypted){
      if(!(window.crypto && crypto.subtle)){ toast('ဒီ browser မှာ လုံခြုံသော backup ဖွင့်မရပါ'); return; }
      const password = await askBackupPassword('Backup password ထည့်ပါ','ဒီ backup ကို ထုတ်တုန်းက ထားခဲ့တဲ့ password ကို ထည့်ပါ။');
      if(password === null) return;
      try{ parsed = JSON.parse(await decryptBackupText(parsed, password)); }
      catch(e){ toast('Password မှားနေပါတယ် သို့မဟုတ် file ပျက်နေပါတယ်'); return; }
    }
    const check = validateImport(parsed);
    if(!check.ok){ toast(check.error); return; }
    openImportPreview(check);
  };
  reader.onerror = () => toast('file ဖတ်မရပါ — ထပ်စမ်းကြည့်ပါ');
  reader.readAsText(file);
}
function openImportPreview(check){
  modalMode = 'import';
  modalContext = { imported: check.state };
  const body = document.getElementById('modal-body');
  body.textContent = '';
  body.appendChild(el('p','auth-status',
    'အရန်သိမ်းဆည်းမှုထဲမှာ — ငွေ ' + check.counts.money + ' ခု၊ အကြွေး ' + check.counts.debts +
    ' ခု၊ လုပ်စရာ ' + check.counts.todos + ' ခု၊ မှတ်စု ' + check.counts.notes + ' ခု ပါပါတယ်။'));
  body.appendChild(el('p','auth-status',
    'အခုရှိတဲ့ စာရင်း — ငွေ ' + state.money.length + ' ခု၊ အကြွေး ' + state.debts.length +
    ' ခု၊ လုပ်စရာ ' + state.todos.length + ' ခု၊ မှတ်စု ' + state.notes.length + ' ခု။'));
  const merge = el('button','btn','အဟောင်းနဲ့ ပေါင်းထည့်မယ် (အကြံပြုတယ်)');
  merge.type = 'button';
  merge.style.marginTop = '10px';
  merge.addEventListener('click', () => {
    if(!confirm('အရန်သိမ်းဆည်းမှုကို အခုစာရင်းနဲ့ ပေါင်းထည့်မှာ သေချာလား? မလုပ်ခင် လက်ရှိစာရင်းကို safety backup အဖြစ် အလိုအလျောက် ထုတ်ပေးပါမယ်။')) return;
    downloadFile('sayin-safety-backup-' + todayStr() + '.json',
      JSON.stringify({app:'sayin',version:DATA_VERSION,exported_at:nowIso(),data:state},null,2),'application/json');
    state = mergeStates(state, modalContext.imported);
    persist(); closeModal(); applySettings(); render();
    toast('အရန်သိမ်းဆည်းမှု ပေါင်းထည့်လိုက်ပြီ');
  });
  body.appendChild(merge);
  const replace = el('button','btn danger-btn','အဟောင်းကို အစားထိုးမယ်');
  replace.type = 'button';
  replace.style.marginTop = '10px';
  replace.addEventListener('click', () => {
    if(!confirm('အခုစာရင်းအားလုံးကို အရန်သိမ်းဆည်းမှုနဲ့ အစားထိုးမှာ သေချာလား? မလုပ်ခင် လက်ရှိစာရင်းကို safety backup အဖြစ် အလိုအလျောက် ထုတ်ပေးပါမယ်။')) return;
    downloadFile('sayin-safety-backup-' + todayStr() + '.json',
      JSON.stringify({app:'sayin',version:DATA_VERSION,exported_at:nowIso(),data:state},null,2),'application/json');
    state = normalize(modalContext.imported);
    persist(); closeModal(); applySettings(); render();
    toast('အရန်သိမ်းဆည်းမှုနဲ့ အစားထိုးလိုက်ပြီ');
  });
  body.appendChild(replace);
  openModal('အရန်သိမ်းဆည်းမှု ပြန်ထည့်ရန်', 'သိမ်းမယ်');
  document.getElementById('modal-save').classList.add('hidden');
}
async function shareText(text){
  try{
    if(navigator.share){ await navigator.share({ title:'စာရင်းမှတ်', text }); return; }
    throw new Error('no-share');
  }catch(e){
    if(e && e.name === 'AbortError') return;
    try{
      await navigator.clipboard.writeText(text);
      toast('အကျဉ်းကို ကူးထားပြီ — ကြိုက်တဲ့နေရာမှာ paste လုပ်ပါ');
    }catch(err){
      window.prompt('ဒီစာကို ကူးယူပါ:', text);
    }
  }
}
function shareSummary(){
  const m = moneyTotals(), d = debtTotals();
  const left = state.todos.filter(x => !x.done).length;
  shareText([
    'စာရင်းမှတ် — အကျဉ်း',
    'လက်ကျန်ငွေ: ' + fmt(m.balance) + ' Ks',
    'ဝင်ငွေ: ' + fmt(m.income) + ' Ks • သုံးငွေ: ' + fmt(m.expense) + ' Ks',
    'ရရန်: ' + fmt(d.receivable) + ' Ks • ပေးရန်: ' + fmt(d.payable) + ' Ks',
    'လုပ်စရာ ကျန်: ' + left + ' ခု'
  ].join('\n'));
}

/* ---------- PIN ---------- */
async function hashPin(pin){
  try{
    if(typeof crypto !== 'undefined' && crypto.subtle){
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sayin:' + pin));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
    }
  }catch(e){}
  let h = 5381;
  const s = 'sayin:' + pin;
  for(let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return 'fallback-' + h.toString(16);
}
function openPinForm(mode){
  const existing = storageGet(LS_PIN);
  if(mode === 'remove' && !existing){ toast('PIN မထားထားပါ'); return; }
  modalMode = 'pin';
  modalContext = { pinMode: mode };
  const body = document.getElementById('modal-body');
  body.textContent = '';
  body.appendChild(el('p','auth-status','PIN က ဒီဖုန်း / ဒီ browser အတွက်ပဲ ဖြစ်ပါတယ်။ မေ့သွားနိုင်လို့ backup အရင် ထုတ်ထားပါ။'));
  if(existing)
    body.appendChild(field('လက်ရှိ PIN *', textInput('f-pin-current','','','password')));
  if(mode === 'set'){
    body.appendChild(field('PIN အသစ် (ဂဏန်း ၄ လုံးအထက်) *', textInput('f-pin-new','','','password')));
    body.appendChild(field('PIN အသစ် နောက်တစ်ခါ *', textInput('f-pin-again','','','password')));
    for(const id of ['f-pin-current','f-pin-new','f-pin-again']){
      const n = document.getElementById(id);
      if(n) n.inputMode = 'numeric';
    }
  }
  openModal(mode === 'remove' ? 'PIN ဖြုတ်ရန်' : (existing ? 'PIN ပြောင်းရန်' : 'PIN ထားရန်'),
    mode === 'remove' ? 'PIN ဖြုတ်မယ်' : 'PIN သိမ်းမယ်');
}
async function savePinForm(){
  const existing = storageGet(LS_PIN);
  if(existing){
    const current = val('f-pin-current');
    if(await hashPin(current) !== existing){
      setError('err-f-pin-current','လက်ရှိ PIN မှားနေပါတယ်');
      return;
    }
  }
  if(modalContext.pinMode === 'remove'){
    storageRemove(LS_PIN);
    storageRemove(LS_PIN_FAIL);
    closeModal();
    toast('PIN ဖြုတ်လိုက်ပြီ');
    return;
  }
  const pin = val('f-pin-new'), again = val('f-pin-again');
  let ok = setError('err-f-pin-new', /^\d{4,}$/.test(pin) ? '' : 'ဂဏန်း ၄ လုံးအထက် ထည့်ပါ');
  ok = setError('err-f-pin-again', pin === again ? '' : 'PIN နှစ်ခု မတူပါ') && ok;
  if(!ok) return;
  storageSet(LS_PIN, await hashPin(pin));
  storageRemove(LS_PIN_FAIL);
  closeModal();
  toast('PIN သိမ်းလိုက်ပြီ');
}
function pinFailInfo(){
  try{ return JSON.parse(storageGet(LS_PIN_FAIL) || '{}'); }catch(e){ return {}; }
}
async function tryUnlock(){
  const info = pinFailInfo();
  const lock = pinLockState(info.count || 0, info.lockedUntil || 0, Date.now());
  const err = document.getElementById('lock-err');
  if(lock.locked){
    err.textContent = 'PIN မှားတာ များသွားလို့ ' + lock.waitSec + ' စက္ကန့် စောင့်ပါ။';
    return;
  }
  const pin = document.getElementById('lock-pin').value.trim();
  const saved = storageGet(LS_PIN);
  if(saved && await hashPin(pin) === saved){
    storageRemove(LS_PIN_FAIL);
    document.getElementById('lock').classList.remove('open');
    document.getElementById('lock-pin').value = '';
    err.textContent = '';
  }else{
    const next = nextPinFailure(info.count || 0, Date.now());
    storageSet(LS_PIN_FAIL, JSON.stringify(next));
    err.textContent = next.lockedUntil
      ? 'PIN ၅ ကြိမ် မှားသွားလို့ ၁ မိနစ် lock လုပ်ထားပါတယ်။'
      : 'PIN မှားနေပါတယ်၊ ထပ်ထည့်ပါ။';
  }
}
function maybeLock(){
  if(storageGet(LS_PIN)) document.getElementById('lock').classList.add('open');
}
'use strict';
/* ---------- persistence + Supabase sync ---------- */
function supabaseConfigValid(url, key){
  if(!url || !key || url.includes('YOUR_') || key.includes('YOUR_')) return false;
  let u; try{ u = new URL(url); }catch(e){ return false; }
  if(u.protocol !== 'https:' || !/\.supabase\.co$/.test(u.hostname)) return false;
  if(key.length < 20) return false;
  if(key.startsWith('sb_secret_')) return false; /* secret key never in frontend */
  /* Reject a service_role JWT accidentally pasted into the frontend. */
  const parts = key.split('.');
  if(parts.length === 3){
    try{
      const payload = JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));
      if(payload.role && payload.role !== 'anon') return false;
    }catch(e){ return false; }
  }
  return true;
}
function isConfigured(){ return supabaseConfigValid(SUPABASE_URL, SUPABASE_ANON_KEY); }
function mapAuthError(e){
  const m = ((e && e.message) || '').toLowerCase();
  if(m.includes('invalid login credentials')) return 'အီးမေးလ် သို့မဟုတ် စကားဝှက် မမှန်ပါ — ပြန်စစ်ပါ';
  if(m.includes('email not confirmed')) return 'အီးမေးလ် အတည်မပြုရသေးပါ — email ထဲက လင့်ခ်ကို အရင်နှိပ်ပါ';
  if(m.includes('already registered') || m.includes('already exists')) return 'ဒီအီးမေးလ်နဲ့ အကောင့် ရှိပြီးသားပါ — Login ဝင်ပါ';
  if(m.includes('rate limit') || m.includes('too many')) return 'ကြိုးစားတာ များသွားပြီ — ခဏစောင့်ပြီး ထပ်စမ်းပါ';
  if(m.includes('password')) return 'စကားဝှက် မလုံလောက်ပါ — အနည်းဆုံး ၆ လုံး ထားပါ';
  if(m.includes('network') || m.includes('fetch')) return 'အင်တာနက် ချိတ်ဆက်မှု စစ်ပြီး ထပ်စမ်းပါ — စာရင်းက ဒီဖုန်းထဲမှာ ကျန်နေပါတယ်';
  return 'အဆင်မပြေပါ — အချက်အလက် စစ်ပြီး ထပ်စမ်းကြည့်ပါ';
}
function persist(){
  saveLocal();
  if(supabaseClient && currentUser){
    setPendingCloudSave(true);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushCloud, 800);
    updateBanners();
  }
}
async function flushCloud(retry){
  if(!supabaseClient || !currentUser || !pendingCloudSave || syncing) return;
  if(!navigator.onLine){ updateBanners(); return; }
  syncing = true;
  updateBanners();
  try{
    /* Merge with latest cloud first so another device's records are not lost. */
    const { data, error: readError } = await supabaseClient
      .from('app_data').select('data').eq('user_id', currentUser.id).maybeSingle();
    if(readError) throw readError;
    if(data && data.data) state = mergeStates(state, data.data);
    saveLocal();
    const { error } = await supabaseClient
      .from('app_data')
      .upsert({ user_id: currentUser.id, data: state, updated_at: nowIso() }, { onConflict:'user_id' });
    if(error) throw error;
    setPendingCloudSave(false); syncRetryCount = 0;
    state.settings.lastSyncAt = nowIso(); saveLocal();
    render();
  }catch(e){
    setPendingCloudSave(true);
    /* Exponential backoff retry: 5s, 10s, 20s, 40s, capped at 60s.
       Offline changes stay queued in localStorage (LS_SYNC_PENDING)
       and flush automatically when the 'online' event fires. */
    const delay = Math.min(60000, 5000 * Math.pow(2, syncRetryCount));
    syncRetryCount++;
    clearTimeout(syncRetryTimer);
    syncRetryTimer = setTimeout(() => flushCloud(true), delay);
  }finally{
    syncing = false;
    updateBanners();
  }
}
async function loadCloud(){
  if(!supabaseClient || !currentUser) return;
  try{
    const { data, error } = await supabaseClient
      .from('app_data').select('data').eq('user_id', currentUser.id).maybeSingle();
    if(error) throw error;
    if(data && data.data){
      state = mergeStates(state, data.data);
      saveLocal();
      applySettings();
      render();
    }
    setPendingCloudSave(true);
    flushCloud();
  }catch(e){
    setPendingCloudSave(true);
    updateBanners();
    toast('Cloud ကနေ ဖတ်မရသေးပါ — ဖုန်းထဲက စာရင်းကို ဆက်သုံးနိုင်ပါတယ်');
  }
}

/* ---------- PWA: online/offline status + service worker update ---------- */
function updateNetStatus(){
  const pill = document.getElementById('net-status');
  const txt = document.getElementById('net-status-text');
  const on = navigator.onLine;
  if(pill) pill.classList.toggle('offline', !on);
  if(txt) txt.textContent = on ? 'Online' : 'Offline';
  return on;
}
function showUpdateBanner(worker){
  const b = document.getElementById('update-banner');
  if(!b) return;
  b.classList.remove('hidden');
  const btn = document.getElementById('update-reload-btn');
  if(btn) btn.onclick = () => {
    if(worker) worker.postMessage({ type: 'SKIP_WAITING' });
    else location.reload();
  };
}
function watchSwUpdates(reg){
  if(reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const nw = reg.installing;
    if(!nw) return;
    nw.addEventListener('statechange', () => {
      if(nw.state === 'installed' && navigator.serviceWorker.controller)
        showUpdateBanner(nw);
    });
  });
}
function updateBanners(){
  updateNetStatus();
  const local = document.getElementById('local-banner');
  if(local) local.classList.toggle('hidden', isConfigured());
  const off = document.getElementById('offline-banner');
  if(off){
    let msg = '', kind = '';
    if(!navigator.onLine){ msg = 'Internet မရှိသေးပါ — စာရင်းတွေကို ဖုန်းထဲမှာ သိမ်းထားပြီး လိုင်းရတာနဲ့ အလိုအလျောက် ပို့ပေးပါမယ်။'; kind = 'banner-error'; }
    else if(syncing){ msg = 'Cloud နဲ့ sync လုပ်နေပါတယ်…'; kind = 'banner-info'; }
    else if(pendingCloudSave && currentUser){ msg = 'Cloud sync ကျန်နေပါတယ် — အလိုအလျောက် ထပ်စမ်းပေးပါမယ်။'; kind = 'banner-amber'; }
    off.textContent = msg;
    off.className = 'banner' + (kind ? ' ' + kind : '');
    off.classList.toggle('hidden', !msg);
  }
  const bb = document.getElementById('backup-banner');
  if(bb){
    const total = state.money.length + state.debts.length + state.todos.length + state.notes.length;
    bb.classList.toggle('hidden', !backupReminderDue(total, state.settings.lastBackupAt, Date.now()));
  }
  const lb = document.getElementById('last-backup');
  if(lb) lb.textContent = state.settings.lastBackupAt
    ? 'နောက်ဆုံး အရန်သိမ်းဆည်းမှု: ' + fmtDate(String(state.settings.lastBackupAt).slice(0,10))
    : 'အရန်သိမ်းဆည်းမှု မထုတ်ရသေးပါ။';
  const help = document.getElementById('install-help');
  if(help && !deferredInstall){
    help.textContent = 'သွင်းရန် ခလုတ် မပေါ်ရင် Chrome menu (⋮) → “Install app” သို့မဟုတ် “Add to Home screen” ကို နှိပ်ပါ။ iPhone ဆိုရင် Share → “Add to Home Screen” ပါ။ PWA သွင်းရန် HTTPS သို့မဟုတ် localhost လိုအပ်ပါတယ်။';
  }
}

/* ---------- auth UI ---------- */
function renderAuth(){
  const area = document.getElementById('auth-area');
  if(!area) return;
  area.textContent = '';
  if(!isConfigured()){
    area.appendChild(el('p','auth-status',
      'အခုအချိန်မှာ local-only mode ပါ — စာရင်းတွေက ဒီဖုန်းထဲမှာပဲ သိမ်းထားပါတယ်။ ' +
      'အကောင့်နဲ့ cloud sync သုံးချင်ရင် app ပိုင်ရှင်က Supabase ချိတ်ပေးဖို့ လိုပါတယ်။'));
    const ent = el('button','btn secondary','အကောင့် ဝင်ရန် screen ကြည့်မယ်'); ent.type='button';
    ent.addEventListener('click', () => showEntrance('login')); area.appendChild(ent);
    const profBtn = el('button','btn secondary','ကိုယ်ရေးအချက်အလက် ကြည့်မယ်'); profBtn.type='button';
    profBtn.addEventListener('click', showProfile); area.appendChild(profBtn);
    return;
  }
  if(currentUser){
    area.appendChild(el('p','auth-status','ဝင်ထားတဲ့ အကောင့်: ' + (currentUser.email || '')));
    area.appendChild(el('p','auth-status',
      pendingCloudSave ? 'Cloud sync ကျန်နေပါတယ်…' : 'Cloud sync ပြီးပါပြီ။'));
    if(state.profile.displayName)
      area.appendChild(el('p','auth-status','နာမည်: ' + state.profile.displayName));
    const prof = el('button','btn secondary','ကိုယ်ရေးအချက်အလက် ပြင်မယ်'); prof.type='button';
    prof.addEventListener('click', openProfileForm); area.appendChild(prof);
    const chg = el('button','btn secondary','Password ပြောင်းမယ်'); chg.type='button';
    chg.addEventListener('click', openNewPasswordForm); area.appendChild(chg);
    const exp = el('button','btn secondary','ကိုယ့် data ထုတ်ယူမယ်'); exp.type='button';
    exp.addEventListener('click', exportBackup); area.appendChild(exp);
    const dz = el('div','danger-zone');
    dz.appendChild(el('div','dz-title','အန္တရာယ်ရှိသော လုပ်ဆောင်ချက်'));
    const del = el('button','btn danger-btn','အကောင့်နှင့် data ဖျက်မယ်'); del.type='button';
    del.addEventListener('click', deleteAccountFlow); dz.appendChild(del);
    area.appendChild(dz);
    const out = el('button','btn secondary','အကောင့်ထွက်မယ်');
    out.type = 'button';
    out.addEventListener('click', doLogout);
    area.appendChild(out);
    return;
  }
  area.appendChild(el('p','auth-status','အကောင့်မဖွင့်ဘဲ သုံးနေလျှင် data က ဒီဖုန်းထဲမှာပဲ ရှိပါတယ်။ အကောင့်ဖွင့်လျှင် လက်ရှိစာရင်းကို cloud နှင့် ပေါင်းထည့်ပေးပါမယ် — အစားမထိုးပါ။ Gmail လိပ်စာနဲ့ app အတွက် password အသစ် သုံးပါ။ Gmail password အစစ်ကို မထည့်ပါနှင့်။'));
  area.appendChild(field('Email', textInput('auth-email','','you@example.com','email')));
  area.appendChild(field('Password', textInput('auth-pass','','','password')));
  const login = el('button','btn','ဝင်မယ် (Login)');
  login.type = 'button';
  login.style.marginTop = '10px';
  login.addEventListener('click', () => authAction('login', login));
  area.appendChild(login);
  const signup = el('button','btn secondary','အကောင့်အသစ် ဖွင့်မယ် (Sign up)');
  signup.type = 'button';
  signup.addEventListener('click', () => authAction('signup', signup));
  area.appendChild(signup);
  const reset = el('button','btn secondary','Password မေ့သွားပြီ');
  reset.type = 'button';
  reset.addEventListener('click', () => {
    modalMode = 'auth-reset';
    const body = document.getElementById('modal-body');
    body.textContent = '';
    body.appendChild(field('Email', textInput('reset-email', val('auth-email'), 'you@example.com', 'email')));
    openModal('Password ပြန်သတ်မှတ်ရန်', 'Email ပို့မယ်');
  });
  area.appendChild(reset);
}
const authAttempts = { count:0, until:0 };
function authThrottled(){
  if(Date.now() < authAttempts.until) return Math.ceil((authAttempts.until - Date.now())/1000);
  return 0;
}
function noteAuthFailure(){
  authAttempts.count++;
  if(authAttempts.count >= 5){ authAttempts.until = Date.now() + 60000; authAttempts.count = 0; }
}
async function doLogout(){
  if(!confirm('အကောင့်ထွက်မှာ သေချာလား? ဖုန်းထဲက စာရင်း ကျန်နေပါမယ်။')) return false;
  bioSessionUnlocked = false;
  let failed = false;
  if(supabaseClient){
    try{ const { error } = await supabaseClient.auth.signOut(); if(error) failed = true; }
    catch(e){ failed = true; }
  }
  currentUser = null;
  renderAuth(); updateBanners();
  auditLog('logout', {});
  toast(failed
    ? 'Server ကနေ ထွက်တာ မအောင်မြင်သေးပါ — ဒီဖုန်းမှာ ထွက်ထားပြီး စာရင်း ကျန်နေပါတယ်'
    : 'အကောင့်ထွက်လိုက်ပြီ — ဖုန်းထဲက စာရင်း ကျန်နေပါတယ်');
  return true;
}
async function touchLastSeen(){
  if(!supabaseClient || !currentUser) return;
  try{ await supabaseClient.from('profiles')
    .update({ last_seen_at: nowIso() }).eq('id', currentUser.id); }catch(e){}
}
async function auditLog(action, metadata){
  if(!supabaseClient || !currentUser) return;
  try{ await supabaseClient.from('audit_logs').insert({ user_id: currentUser.id, action, metadata: metadata || {} }); }catch(e){}
}
async function authAction(kind, btn){
  const wait = authThrottled();
  if(wait){ toast('ကြိုးစားတာ များသွားလို့ ' + wait + ' စက္ကန့် စောင့်ပါ'); return; }
  const email = val('auth-email'), pass = val('auth-pass');
  let ok = setError('err-auth-email', /.+@.+\..+/.test(email) ? '' : 'Email မှန်မှန် ထည့်ပါ');
  ok = setError('err-auth-pass', pass.length >= 6 ? '' : 'Password အနည်းဆုံး ၆ လုံး ထည့်ပါ') && ok;
  if(!ok || !supabaseClient) return;
  btn.disabled = true;
  try{
    if(kind === 'signup'){
      const { data, error } = await supabaseClient.auth.signUp({ email, password: pass, options:{ emailRedirectTo: window.location.href.split('#')[0] } });
      if(error) throw error;
      if(data && data.session){
        toast('အကောင့်ဖွင့်ပြီး ဝင်လိုက်ပြီ'); await maybeOfferBiometricEnroll();
      }else{
        toast('Email ထဲက အတည်ပြုလင့်ခ်ကို နှိပ်ပြီးမှ Login ဝင်ပါ');
      }
    }else{
      const { error } = await supabaseClient.auth.signInWithPassword({ email, password: pass });
      if(error) throw error;
      toast('ဝင်လိုက်ပြီ'); await maybeOfferBiometricEnroll();
    }
  }catch(e){
    noteAuthFailure();
    toast(mapAuthError(e));
  }finally{
    btn.disabled = false;
  }
}
const resetAttempts = { count:0, until:0 };
function resetThrottled(){
  if(Date.now() < resetAttempts.until) return Math.ceil((resetAttempts.until - Date.now())/1000);
  return 0;
}
async function requestPasswordReset(){
  const wait = resetThrottled();
  if(wait){ setError('err-reset-email','ခဏစောင့်ပါ — ' + wait + ' စက္ကန့်ပြီးမှ ထပ်စမ်းပါ'); return; }
  const email = val('reset-email');
  if(!setError('err-reset-email', /.+@.+\..+/.test(email) ? '' : 'Email မှန်မှန် ထည့်ပါ')) return;
  if(!supabaseClient) return;
  try{
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.href.split('#')[0]
    });
    if(error) throw error;
    resetAttempts.count++;
    if(resetAttempts.count >= 3){ resetAttempts.until = Date.now() + 10*60*1000; resetAttempts.count = 0; }
    closeModal();
    toast('Password ပြန်သတ်မှတ်ရန် email ပို့လိုက်ပြီ');
  }catch(e){
    setError('err-reset-email', 'ပို့မရပါ — ခဏစောင့်ပြီး ထပ်စမ်းကြည့်ပါ');
  }
}
function openNewPasswordForm(){
  modalMode = 'auth-newpass';
  const body = document.getElementById('modal-body');
  body.textContent = '';
  body.appendChild(el('p','auth-status','Password အသစ် ထားပါ။'));
  body.appendChild(field('Password အသစ် (အနည်းဆုံး ၆ လုံး) *', textInput('new-pass','','','password')));
  body.appendChild(field('Password အသစ် နောက်တစ်ခါ *', textInput('new-pass-again','','','password')));
  openModal('Password အသစ် ထားရန်', 'Password သိမ်းမယ်');
}
async function saveNewPassword(){
  const pass = val('new-pass'), again = val('new-pass-again');
  let ok = setError('err-new-pass', pass.length >= 6 ? '' : 'Password အနည်းဆုံး ၆ လုံး ထည့်ပါ');
  ok = setError('err-new-pass-again', pass === again ? '' : 'Password နှစ်ခု မတူပါ') && ok;
  if(!ok || !supabaseClient) return;
  try{
    const { error } = await supabaseClient.auth.updateUser({ password: pass });
    if(error) throw error;
    closeModal();
    toast('Password အသစ် သိမ်းလိုက်ပြီ');
  }catch(e){
    setError('err-new-pass', 'သိမ်းမရပါ — ထပ်စမ်းကြည့်ပါ');
  }
}
async function initSupabase(){
  try{ if(storageGet(LS_SYNC_PENDING)) pendingCloudSave = true; }catch(e){}
  renderAuth();
  if(!isConfigured()){ updateBanners(); return; }
  if(!window.supabase || !window.supabase.createClient){
    toast('Cloud library ဖွင့်မရသေးပါ — local mode နဲ့ ဆက်သုံးနိုင်ပါတယ်');
    return;
  }
  try{
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:true }
    });
    supabaseClient.auth.onAuthStateChange((event, session) => {
      const was = currentUser && currentUser.id;
      currentUser = session ? session.user : null;
      renderAuth(); updateBanners();
      if(event === 'PASSWORD_RECOVERY') openNewPasswordForm();
      if(currentUser && currentUser.id !== was){ auditLog('login', {}); touchLastSeen(); loadCloud(); loadAnnouncements(); renderAdmin(); }
    });
    const { data } = await supabaseClient.auth.getSession();
    if(data && data.session && data.session.expires_at &&
       data.session.expires_at * 1000 < Date.now()){
      try{ await supabaseClient.auth.signOut(); }catch(e){}
      currentUser = null;
      toast('အကောင့် သက်တမ်းကုန်သွားလို့ ပြန်ဝင်ပါ');
    }else{
      currentUser = data && data.session ? data.session.user : null;
    }
    renderAuth();
    if(currentUser) loadCloud();
  }catch(e){
    supabaseClient = null;
    toast('Cloud ချိတ်မရသေးပါ — local mode နဲ့ ဆက်သုံးနိုင်ပါတယ်');
  }
  updateBanners();
}

/* ---------- wallets / budgets / recurring ---------- */
function renderWallets(){
  const area = document.getElementById('wallet-area'); if(!area) return;
  area.textContent = '';
  for(const w of state.wallets){
    const row = el('div','cat-row');
    row.appendChild(el('span','name', w.name + ' — ' + fmt(walletBalance(w.id)) + ' Ks'));
    if(w.builtin) row.appendChild(el('span','pill gray','မူလ'));
    else{
      const e = el('button','small-btn','ပြင်မယ်'); e.type='button';
      e.addEventListener('click', () => openWalletForm(w));
      const d = el('button','small-btn danger','ဖျက်မယ်'); d.type='button';
      d.addEventListener('click', () => {
        if(!confirm('“' + w.name + '” ကို ဖျက်မှာ သေချာလား? စာရင်းဟောင်းတွေ မပျောက်ပါ — လက်ငင်းငွေသို့ ပြောင်းထားပါမယ်။')) return;
        for(const m of state.money) if(m.walletId === w.id){ m.walletId = 'wallet-cash'; touch(m); }
        state.wallets = state.wallets.filter(x => x.id !== w.id);
        state.deleted.wallets.push({ id:w.id, deleted_at:nowIso() });
        persist(); render(); toast('ဖျက်လိုက်ပြီ');
      });
      row.appendChild(e); row.appendChild(d);
    }
    area.appendChild(row);
  }
  const add = el('button','btn secondary','+ ငွေထားရာနေရာ အသစ် ထည့်မယ်');
  add.type='button'; add.style.marginTop='10px';
  add.addEventListener('click', () => openWalletForm(null));
  area.appendChild(add);
}
function openWalletForm(w){
  modalMode='wallet'; modalContext={ walletId: w ? w.id : null };
  const body=document.getElementById('modal-body'); body.textContent='';
  body.appendChild(field('နာမည် *', textInput('f-wallet-name', w ? w.name : '', 'ဥပမာ — AYA Pay')));
  openModal(w ? 'ငွေထားရာနေရာ ပြင်ရန်' : 'ငွေထားရာနေရာ အသစ်');
}
function saveWalletForm(){
  const name = clip(val('f-wallet-name'),60);
  if(!setError('err-f-wallet-name', name ? '' : 'နာမည် ထည့်ပါ')) return;
  if(state.wallets.some(w => w.name === name && w.id !== modalContext.walletId)){
    setError('err-f-wallet-name','ဒီနာမည် ရှိပြီးသားပါ'); return;
  }
  if(modalContext.walletId){
    const w = state.wallets.find(x => x.id === modalContext.walletId);
    if(w && !w.builtin){ w.name = name; touch(w); }
  }else state.wallets.push({ id:uid(), name, builtin:false, created_at:nowIso(), updated_at:nowIso() });
  persist(); closeModal(); render(); toast('သိမ်းလိုက်ပြီ');
}
function renderBudgets(){
  const area=document.getElementById('budget-area'); if(!area) return;
  area.textContent='';
  if(!state.budgets.length) area.appendChild(el('p','auth-status','အကန့်အသတ် မသတ်မှတ်ရသေးပါ။'));
  for(const b of state.budgets){
    const spent=monthSpent(b.category), st=budgetStatus(spent,b.amount);
    const row=el('div','cat-row');
    row.appendChild(el('span','name',(b.category||'စုစုပေါင်း')+' — '+fmt(spent)+' / '+fmt(b.amount)+' Ks ('+st.pct+'%)'));
    row.appendChild(el('span','pill '+(st.level==='over'?'red':st.level==='warn'?'amber':'green'),
      st.level==='over'?'ကျော်ပြီ':st.level==='warn'?'၈၀% ကျော်':'အဆင်ပြေ'));
    const e=el('button','small-btn','ပြင်မယ်'); e.type='button';
    e.addEventListener('click',()=>openBudgetForm(b));
    const d=el('button','small-btn danger','ဖျက်မယ်'); d.type='button';
    d.addEventListener('click',()=>{
      if(!confirm('ဒီအကန့်အသတ်ကို ဖျက်မှာ သေချာလား?')) return;
      state.budgets=state.budgets.filter(x=>x.id!==b.id);
      state.deleted.budgets.push({id:b.id,deleted_at:nowIso()});
      persist(); render(); toast('ဖျက်လိုက်ပြီ');
    });
    row.appendChild(e); row.appendChild(d); area.appendChild(row);
    const bar=el('div','progress '+(st.level==='over'?'over':st.level==='warn'?'warn':'ok'));
    bar.setAttribute('role','progressbar'); bar.setAttribute('aria-label',(b.category||'စုစုပေါင်း')+' သုံးငွေအကန့်အသတ်');
    bar.setAttribute('aria-valuemin','0'); bar.setAttribute('aria-valuemax','100');
    bar.setAttribute('aria-valuenow',String(Math.min(st.pct,100)));
    const fill=document.createElement('div'); fill.style.width=Math.min(st.pct,100)+'%';
    bar.appendChild(fill); area.appendChild(bar);
  }
  const add=el('button','btn secondary','+ အကန့်အသတ် ထည့်မယ်');
  add.type='button'; add.style.marginTop='10px';
  add.addEventListener('click',()=>openBudgetForm(null));
  area.appendChild(add);
}
function openBudgetForm(b){
  modalMode='budget'; modalContext={ budgetId:b?b.id:null };
  const body=document.getElementById('modal-body'); body.textContent='';
  const cats=[{value:'',label:'စုစုပေါင်း (အမျိုးအစားအားလုံး)'}]
    .concat(categoryNames('out').map(n=>({value:n,label:n})));
  body.appendChild(field('အမျိုးအစား', selectInput('f-budget-cat',cats,b?b.category:'')));
  body.appendChild(field('လစဉ် အကန့်အသတ် ပမာဏ (Ks) *', numInput('f-budget-amt',b?b.amount:'')));
  openModal(b?'အကန့်အသတ် ပြင်ရန်':'အကန့်အသတ် အသစ်');
}
function saveBudgetForm(){
  const amt=validateAmount(val('f-budget-amt'));
  if(!setError('err-f-budget-amt',amt.ok?'':amt.error)) return;
  const cat=val('f-budget-cat');
  if(modalContext.budgetId){
    const b=state.budgets.find(x=>x.id===modalContext.budgetId);
    if(b){ b.category=cat; b.amount=amt.value; touch(b); }
  }else state.budgets.push({id:uid(),category:cat,amount:amt.value,created_at:nowIso(),updated_at:nowIso()});
  persist(); closeModal(); render(); toast('သိမ်းလိုက်ပြီ');
}
const FREQ_LABEL={daily:'နေ့စဉ်',weekly:'အပတ်စဉ်',monthly:'လစဉ်',yearly:'နှစ်စဉ်'};
function renderRecurring(){
  const area=document.getElementById('recurring-area'); if(!area) return;
  area.textContent='';
  if(!state.recurring.length) area.appendChild(el('p','auth-status','ပုံမှန်စာရင်း မရှိသေးပါ။'));
  for(const r of state.recurring){
    const row=el('div','cat-row');
    row.appendChild(el('span','name',
      (r.note||r.category)+' — '+(r.type==='in'?'+':'-')+fmt(r.amount)+' Ks • '+FREQ_LABEL[r.freq]+
      ' • '+(r.mode==='auto'?'အလိုအလျောက်':'သတိပေးရုံ')+(r.active?'':' • ရပ်ထား')));
    const e=el('button','small-btn','ပြင်မယ်'); e.type='button';
    e.addEventListener('click',()=>openRecurringForm(r));
    const d=el('button','small-btn danger','ဖျက်မယ်'); d.type='button';
    d.addEventListener('click',()=>{
      if(!confirm('ဒီပုံမှန်စာရင်းကို ဖျက်မှာ သေချာလား? ထည့်ပြီးသား စာရင်းတွေ မပျောက်ပါ။')) return;
      state.recurring=state.recurring.filter(x=>x.id!==r.id);
      state.deleted.recurring.push({id:r.id,deleted_at:nowIso()});
      persist(); render(); toast('ဖျက်လိုက်ပြီ');
    });
    row.appendChild(e); row.appendChild(d); area.appendChild(row);
  }
  const add=el('button','btn secondary','+ ပုံမှန်စာရင်း ထည့်မယ်');
  add.type='button'; add.style.marginTop='10px';
  add.addEventListener('click',()=>openRecurringForm(null));
  area.appendChild(add);
}
function openRecurringForm(r){
  modalMode='recurring'; modalContext={ recurringId:r?r.id:null };
  formKind=r?r.type:'out';
  const body=document.getElementById('modal-body'); body.textContent='';
  body.appendChild(field('အမျိုးအစား', segControl([
    {value:'out',label:'သုံးငွေ',cls:'on-out'},{value:'in',label:'ဝင်ငွေ',cls:'on-in'}
  ],formKind,(kind)=>{
    const old=document.getElementById('f-rec-cat');
    if(old) old.replaceWith(categorySelect('f-rec-cat',kind,''));
  }),'err-f-kind'));
  body.appendChild(field('ပမာဏ (Ks) *', numInput('f-rec-amt',r?r.amount:'')));
  body.appendChild(field('အမျိုးအစား', categorySelect('f-rec-cat',formKind,r?r.category:'')));
  body.appendChild(field('ငွေထားရာနေရာ', selectInput('f-rec-wallet',
    state.wallets.map(w=>({value:w.id,label:w.name})), r?r.walletId:'wallet-cash')));
  body.appendChild(field('မှတ်ချက်', textInput('f-rec-note',r?r.note:'','ဥပမာ — အိမ်လခ')));
  body.appendChild(field('အကြိမ်နှုန်း', selectInput('f-rec-freq',
    Object.keys(FREQ_LABEL).map(k=>({value:k,label:FREQ_LABEL[k]})), r?r.freq:'monthly')));
  body.appendChild(field('စရက် *', dateInput('f-rec-start',r?r.start:todayStr())));
  body.appendChild(field('ဆုံးရက် (မထည့်လည်း ရ)', dateInput('f-rec-end',r?r.end:'')));
  body.appendChild(field('လုပ်ဆောင်ပုံ', selectInput('f-rec-mode',[
    {value:'auto',label:'အလိုအလျောက် ထည့်ပေးမယ်'},
    {value:'reminder',label:'သတိပေးရုံပဲ'}
  ],r?r.mode:'auto')));
  const line=el('label','check-line');
  const act=document.createElement('input');
  act.id='f-rec-active'; act.type='checkbox'; act.className='check'; act.checked=!r||r.active!==false;
  line.appendChild(act); line.appendChild(document.createTextNode('ဖွင့်ထားမယ်'));
  body.appendChild(line);
  openModal(r?'ပုံမှန်စာရင်း ပြင်ရန်':'ပုံမှန်စာရင်း အသစ်');
}
function saveRecurringForm(){
  const amt=validateAmount(val('f-rec-amt'));
  let ok=setError('err-f-rec-amt',amt.ok?'':amt.error);
  const start=val('f-rec-start'), end=val('f-rec-end');
  ok=setError('err-f-rec-start',isValidDateStr(start)?'':'စရက် မှန်မှန် ရွေးပါ')&&ok;
  ok=setError('err-f-rec-end',(!end||(isValidDateStr(end)&&end>=start))?'':'ဆုံးရက် မှားနေပါတယ်')&&ok;
  if(!ok) return;
  const data={type:formKind,amount:amt.value,category:val('f-rec-cat'),
    walletId:val('f-rec-wallet')||'wallet-cash',note:clip(val('f-rec-note')),
    freq:val('f-rec-freq'),start,end,mode:val('f-rec-mode'),
    active:document.getElementById('f-rec-active').checked};
  if(modalContext.recurringId){
    const r=state.recurring.find(x=>x.id===modalContext.recurringId);
    if(r){ Object.assign(r,data); touch(r); }
  }else state.recurring.push(Object.assign({id:uid(),lastKey:'',created_at:nowIso(),updated_at:nowIso()},data));
  generateRecurring();
  persist(); closeModal(); render(); toast('သိမ်းလိုက်ပြီ');
}
function generateRecurring(){
  let added=0;
  const today=todayStr();
  for(const r of state.recurring){
    if(r.mode!=='auto'||r.active===false) continue;
    for(const date of recurringOccurrences(r,today)){
      const key=r.id+'@'+date;
      if(state.money.some(m=>m.recurringKey===key)) continue;
      state.money.push({id:uid(),type:r.type,amount:r.amount,category:r.category,
        walletId:r.walletId,note:r.note||r.category,date,recurringKey:key,
        created_at:nowIso(),updated_at:nowIso()});
      r.lastKey=key; added++;
    }
  }
  return added;
}
function dueReminders(stateArg, todayArg){
  const st = stateArg || state;
  const today=todayArg || todayStr(), out=[];
  for(const d of st.debts){
    if(debtIsSettled(d)||!d.due) continue;
    if(d.due<today) out.push('အကြွေး ရက်လွန်: '+d.person+' — '+fmt(debtRemaining(d))+' Ks');
    else if(d.due===today) out.push('ဒီနေ့ အကြွေးပေးရက်: '+d.person+' — '+fmt(debtRemaining(d))+' Ks');
  }
  for(const t of st.todos){
    if(t.done||!t.date) continue;
    if(t.date<today) out.push('လုပ်စရာ ရက်လွန်: '+t.text);
    else if(t.date===today) out.push('ဒီနေ့ လုပ်စရာ: '+t.text);
  }
  for(const r of st.recurring){
    if(r.active===false) continue;
    if(recurringOccurrences(r,today).includes(today))
      out.push('ပုံမှန်စာရင်း ဒီနေ့: '+(r.note||r.category)+' — '+fmt(r.amount)+' Ks');
  }
  return out;
}
function shouldBrowserNotify(settings, permission, itemCount, today){
  if(!settings || !settings.notifications) return false;
  if(!itemCount) return false;
  if(permission !== 'granted') return false;
  if(settings.lastNotifyDay === today) return false;
  return true;
}
async function maybeNotify(){
  const items=dueReminders();
  const banner=document.getElementById('reminder-banner');
  if(banner){
    banner.textContent=items.length?('သတိပေးချက်: '+items.join(' • ')):'';
    banner.classList.toggle('hidden',!items.length);
  }
  const ns=document.getElementById('notify-status');
  if(ns) ns.textContent=state.settings.notifications
    ? 'သတိပေးချက် ဖွင့်ထားပါတယ်။' : 'သတိပေးချက် ပိတ်ထားပါတယ်။';
  const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
  if(!shouldBrowserNotify(state.settings, perm, items.length, todayStr())) return;
  try{
    new Notification('စာရင်းမှတ် သတိပေးချက်',{body:items.slice(0,3).join('\n'),icon:'icon-192.png'});
    state.settings.lastNotifyDay=todayStr(); saveLocal();
  }catch(e){}
}
async function toggleNotifications(){
  if(state.settings.notifications){
    state.settings.notifications=false; persist(); maybeNotify();
    toast('သတိပေးချက် ပိတ်လိုက်ပြီ'); return;
  }
  if(!('Notification' in window)){
    state.settings.notifications=true; persist(); maybeNotify();
    toast('ဒီ browser မှာ notification မရပါ — app ထဲမှာပဲ သတိပြပါမယ်'); return;
  }
  let perm=Notification.permission;
  if(perm==='default'){ try{ perm=await Notification.requestPermission(); }catch(e){} }
  state.settings.notifications=true; persist(); maybeNotify();
  toast(perm==='granted'?'သတိပေးချက် ဖွင့်လိုက်ပြီ':'ခွင့်ပြုချက် မရပါ — app ထဲမှာပဲ သတိပြပါမယ်');
}

/* ---------- encrypted backup (WebCrypto AES-GCM + PBKDF2) ---------- */
function b64encode(buf){
  const bytes=new Uint8Array(buf); let s='';
  for(let i=0;i<bytes.length;i+=0x8000) s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));
  return btoa(s);
}
function b64decode(str){
  const bin=atob(str), bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
  return bytes;
}
async function deriveKey(password,salt){
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:150000,hash:'SHA-256'},
    base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function encryptBackupText(plain,password){
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await deriveKey(password,salt);
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(plain));
  return JSON.stringify({app:'sayin',encrypted:true,version:DATA_VERSION,
    exported_at:nowIso(),kdf:'PBKDF2-SHA256-150000',cipher:'AES-GCM',
    salt:b64encode(salt),iv:b64encode(iv),data:b64encode(cipher)});
}
async function decryptBackupText(payload,password){
  const key=await deriveKey(password,b64decode(payload.salt));
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64decode(payload.iv)},key,b64decode(payload.data));
  return new TextDecoder().decode(plain);
}
async function exportEncryptedBackup(){
  if(!(window.crypto&&crypto.subtle)){ toast('ဒီ browser မှာ လုံခြုံသော backup မရပါ'); return; }
  const password=await askBackupPassword('Backup password ထားပါ','အနည်းဆုံး ၆ လုံး ထားပါ — မေ့ရင် ဒီ backup ကို ပြန်ဖွင့်မရပါ။');
  if(password===null) return;
  if(password.length<6){ toast('Password အနည်းဆုံး ၆ လုံး ထည့်ပါ'); return; }
  const again=await askBackupPassword('Password နောက်တစ်ခါ ထည့်ပါ','အပေါ်က password ကို နောက်တစ်ခါ အတိအကျ ထည့်ပါ။');
  if(again!==password){ toast('Password နှစ်ခု မတူပါ'); return; }
  try{
    const plain=JSON.stringify({app:'sayin',version:DATA_VERSION,exported_at:nowIso(),data:state});
    downloadFile('sayin-backup-'+todayStr()+'.sayin',await encryptBackupText(plain,password),'application/json');
    state.settings.lastBackupAt=nowIso(); saveLocal(); render();
    toast('လုံခြုံသော အရန်သိမ်းဆည်းမှု ထုတ်လိုက်ပြီ');
  }catch(e){ toast('ထုတ်မရပါ — ထပ်စမ်းကြည့်ပါ'); }
}

/* ---------- info pages / onboarding / profile / support / admin ---------- */
const SUPPORT_EMAIL = 'thet90211@gmail.com';
const INFO_PAGES = {
  privacy:{ title:'ကိုယ်ရေးအချက်အလက် မူဝါဒ', body:[
    'သိမ်းဆည်းသော data: ငွေစာရင်း၊ အကြွေး၊ လုပ်စရာ၊ မှတ်စု၊ အမျိုးအစား၊ ငွေထားရာနေရာ၊ သုံးငွေအကန့်အသတ်၊ ပုံမှန်စာရင်းနှင့် ဆက်တင်များ။',
    'အကောင့်မဖွင့်ဘဲ သုံးလျှင် data သည် သင့်ဖုန်း / browser ထဲတွင်သာ ရှိသည်။ အကောင့်ဖွင့်ပြီး cloud ချိတ်ထားလျှင် သင့်အကောင့်နှင့်သာ ဆက်စပ်ပြီး သိမ်းဆည်းသည်။',
    'User data ကို မည်သူနှင့်မျှ မမျှဝေပါ၊ မရောင်းပါ။ စီမံခန့်ခွဲသူသည်လည်း သင့်ငွေစာရင်းအသေးစိတ်ကို မမြင်ရပါ။',
    'Data ဖျက်ရန်: ဆက်တင် → အကောင့် → “အကောင့်နှင့် data ဖျက်မယ်” ကို သုံးပါ။ အရန်သိမ်းဆည်းမှု file သည် သင့်တာဝန်ဖြစ်ပြီး လုံခြုံစွာ သိမ်းထားပါ။',
    'ဤ app သည် စာရင်းမှတ်ရန် ကိရိယာသာဖြစ်ပြီး ငွေကြေးအကြံဉာဏ် (financial advice) မဟုတ်ပါ။',
    'ကိုယ်ရေးအချက်အလက်ဆိုင်ရာ မေးခွန်းများအတွက် ဆက်သွယ်ရန်: ' + SUPPORT_EMAIL
  ]},
  terms:{ title:'အသုံးပြုမှု စည်းမျဉ်းများ', body:[
    'ဤ app ကို ကိုယ်ပိုင်စာရင်း မှတ်ရန်အတွက်သာ သုံးပါ။',
    'သင့်အကောင့် password နှင့် PIN ကို လုံခြုံစွာ ထိန်းသိမ်းရန် သင့်တာဝန်ဖြစ်သည်။',
    'အရန်သိမ်းဆည်းမှု file ပျောက်ဆုံးခြင်း၊ password မေ့ခြင်းအတွက် app ပိုင်ရှင်က ပြန်လည်ရယူပေးနိုင်မည် မဟုတ်ပါ။',
    'ဤ app သည် ဘဏ်၊ ငွေလွှဲဝန်ဆောင်မှု သို့မဟုတ် ငွေကြေးအကြံဉာဏ် (financial advice) မဟုတ်ပါ။',
    'စနစ်ကို အလွဲသုံးခြင်း၊ သူတစ်ပါး data ကို ဝင်ရောက်ရန် ကြိုးစားခြင်းကို တားမြစ်သည်။',
    'စည်းမျဉ်းဆိုင်ရာ မေးခွန်းများအတွက် ဆက်သွယ်ရန်: ' + SUPPORT_EMAIL
  ]},
  support:{ title:'အကူအညီ ဆက်သွယ်ရန်', body:[
    'အကူအညီ လိုအပ်လျှင် email ဖြင့် ဆက်သွယ်နိုင်ပါတယ်: ' + SUPPORT_EMAIL,
    'App ထဲက ခလုတ်ဖြင့်လည်း အကူအညီတောင်းစာ ပို့နိုင်ပါတယ်။ Cloud မချိတ်ထားသေးလျှင် ပို့၍ မရသေးကြောင်း ပြပါမယ် — အလုပ်လုပ်သလို မပြပါ။',
    'Password၊ PIN၊ လျှို့ဝှက် key များကို အကူအညီတောင်းစာထဲတွင် လုံးဝ မထည့်ပါနှင့်။'
  ]},
  deletion:{ title:'Data ဖျက်ခြင်း', body:[
    'အကောင့်နှင့် data ဖျက်ရန် ဆက်တင် → အကောင့် → “အကောင့်နှင့် data ဖျက်မယ်” ကို နှိပ်ပါ။ နှစ်ဆင့် အတည်ပြုရပါမယ်။',
    'Cloud data နှင့် ဒီဖုန်းထဲက data ရှင်းလင်းသွားပါမယ်။ မဖျက်ခင် အရန်သိမ်းဆည်းမှု ထုတ်ထားပါ။',
    'အကောင့်ကိုယ်တိုင် (login) အပြီးဖျက်ရန် server ဘက် လုပ်ဆောင်ချက် လိုအပ်နိုင်ပြီး၊ မချိတ်ထားသေးလျှင် app က ရှင်းရှင်းလင်းလင်း ပြောပြပါမယ်။',
    'Data ဖျက်ရန် အကူအညီ လိုအပ်လျှင် ဆက်သွယ်ရန်: ' + SUPPORT_EMAIL
  ]},
  version:{ title:'App ဗားရှင်း', body:[
    'စာရင်းမှတ် ဗားရှင်း ' + APP_VERSION,
    'Data ဗားရှင်း ' + DATA_VERSION,
    'ဤ app သည် စာရင်းမှတ်ရန် ကိရိယာသာဖြစ်ပြီး ငွေကြေးအကြံဉာဏ် (financial advice) မဟုတ်ပါ။'
  ]}
};
function showInfoPage(key){
  const page = INFO_PAGES[key] || INFO_PAGES.version;
  const body = document.getElementById('info-body');
  body.textContent = '';
  body.appendChild(el('h2', null, page.title));
  const ul = document.createElement('ul');
  for(const line of page.body) ul.appendChild(el('li', null, line));
  body.appendChild(ul);
  if(key === 'support'){
    const b = el('button','btn','အကူအညီတောင်းစာ ရေးမယ်'); b.type='button';
    b.addEventListener('click', openSupportForm);
    body.appendChild(b);
  }
  if(['privacy','terms','support','deletion'].includes(key)){
    const a = el('a','btn secondary','Email ပို့ရန် — ' + SUPPORT_EMAIL);
    a.href = 'mailto:' + SUPPORT_EMAIL + '?subject=' + encodeURIComponent('စာရင်းမှတ် အကူအညီ');
    a.style.display = 'block'; a.style.textAlign = 'center'; a.style.marginTop = '10px';
    body.appendChild(a);
  }
  document.getElementById('home-view').classList.add('hidden');
  document.getElementById('setting-panel').classList.add('hidden');
  document.getElementById('info-panel').classList.remove('hidden');
  document.getElementById('fab').classList.add('hidden');
  document.querySelector('.tabs').classList.add('hidden');
  window.scrollTo(0,0);
}
function hideInfoPage(){
  document.getElementById('info-panel').classList.add('hidden');
  showSettingPage(true);
}
function maybeOnboard(){
  const box = document.getElementById('onboard');
  if(!box) return;
  box.classList.toggle('hidden', !!state.settings.onboarded);
}
function finishOnboard(goLogin){
  const accept = document.getElementById('onboard-accept');
  if(!accept.checked){
    document.getElementById('onboard-err').textContent =
      'ဆက်သုံးရန် မူဝါဒနှင့် စည်းမျဉ်းများကို လက်ခံရန် အမှန်ခြစ်ပါ။';
    return;
  }
  state.settings.onboarded = true;
  persist();
  document.getElementById('onboard').classList.add('hidden');
  if(goLogin) showEntrance('login');
}
function openProfileForm(){
  modalMode='profile'; modalContext={};
  const body=document.getElementById('modal-body'); body.textContent='';
  body.appendChild(field('ပြသမည့်နာမည်', textInput('f-display-name',
    state.profile.displayName || '', 'ဥပမာ — မောင်မောင်')));
  body.appendChild(field('ငွေကြေး', textInput('f-currency', state.profile.currency || 'Ks', 'Ks')));
  body.appendChild(field('အချိန်ဇုန်', textInput('f-timezone', state.profile.timezone || 'Asia/Yangon', 'Asia/Yangon')));
  openModal('ကိုယ်ရေးအချက်အလက် ပြင်ရန်');
}
async function saveProfileForm(){
  state.profile.displayName = clip(val('f-display-name'),80);
  state.profile.currency = clip(val('f-currency') || 'Ks',10);
  state.profile.timezone = clip(val('f-timezone') || 'Asia/Yangon',60);
  persist(); closeModal(); renderAuth(); renderProfile(); updateHeaderAvatar();
  if(supabaseClient && currentUser){
    try{
      await supabaseClient.from('profiles').upsert({
        id: currentUser.id, email: currentUser.email || '',
        display_name: state.profile.displayName,
        currency: state.profile.currency, timezone: state.profile.timezone,
        updated_at: nowIso()
      }, { onConflict:'id' });
      auditLog('profile_update', {});
    }catch(e){ toast('ဖုန်းထဲမှာ သိမ်းပြီးပြီ — cloud သို့ ပို့မရသေးပါ'); return; }
  }
  toast('သိမ်းလိုက်ပြီ');
}
function openSupportForm(){
  modalMode='support'; modalContext={};
  const body=document.getElementById('modal-body'); body.textContent='';
  if(!isConfigured() || !currentUser)
    body.appendChild(el('p','auth-status',
      'Cloud မချိတ်ထားသေး / အကောင့်မဝင်ထားသေးလို့ အကူအညီတောင်းစာ ပို့၍ မရသေးပါ။'));
  body.appendChild(field('ခေါင်းစဉ် *', textInput('f-support-subject','','')));
  const area=document.createElement('textarea');
  area.id='f-support-msg'; area.className='f'; area.maxLength=2000;
  body.appendChild(field('အကြောင်းအရာ *', area));
  openModal('အကူအညီတောင်းစာ','ပို့မယ်');
}
async function saveSupportForm(){
  const subject=clip(val('f-support-subject'),120), msg=clip(val('f-support-msg'),2000);
  let ok=setError('err-f-support-subject',subject?'':'ခေါင်းစဉ် ထည့်ပါ');
  ok=setError('err-f-support-msg',msg?'':'အကြောင်းအရာ ရေးပါ')&&ok;
  if(!ok) return;
  if(!supabaseClient || !currentUser){
    setError('err-f-support-msg','Cloud မချိတ်ထားသေးလို့ ပို့၍ မရသေးပါ'); return;
  }
  try{
    const { error } = await supabaseClient.from('support_tickets')
      .insert({ user_id: currentUser.id, subject, message: msg });
    if(error) throw error;
    auditLog('support_ticket', {});
    closeModal(); toast('အကူအညီတောင်းစာ ပို့လိုက်ပြီ');
  }catch(e){ setError('err-f-support-msg','ပို့မရပါ — ထပ်စမ်းကြည့်ပါ'); }
}
async function deleteAccountFlow(){
  if(!confirm('အကောင့်နှင့် data အားလုံး ဖျက်မှာ သေချာလား? ဒါကို ပြန်ယူလို့ မရပါ။')) return;
  const typed = window.prompt('အတည်ပြုရန် DELETE လို့ ရိုက်ထည့်ပါ');
  if(typed !== 'DELETE'){ toast('မဖျက်တော့ပါ'); return; }
  let authDeleted = false;
  if(supabaseClient && currentUser){
    await auditLog('account_delete_request', {});
    try{
      const { data } = await supabaseClient.auth.getSession();
      const token = data && data.session ? data.session.access_token : '';
      const res = await fetch(SUPABASE_URL + '/functions/v1/delete-account', {
        method:'POST',
        headers:{ 'Authorization':'Bearer ' + token, 'apikey': SUPABASE_ANON_KEY,
          'Content-Type':'application/json' },
        body:'{}'
      });
      authDeleted = res.ok;
    }catch(e){ authDeleted = false; }
    if(!authDeleted){
      try{
        await supabaseClient.from('app_data').delete().eq('user_id', currentUser.id);
        await supabaseClient.from('profiles').delete().eq('id', currentUser.id);
        await supabaseClient.from('support_tickets').delete().eq('user_id', currentUser.id);
        await supabaseClient.from('audit_logs').delete().eq('user_id', currentUser.id);
        try{ await supabaseClient.from('passkey_credentials').delete().eq('user_id', currentUser.id); }catch(e2){}
      }catch(e){}
    }
    try{ await supabaseClient.auth.signOut(); }catch(e){}
    currentUser = null;
  }
  storageRemove(LS_DATA); storageRemove(LS_PIN); storageRemove(LS_PIN_FAIL);
  storageRemove(LS_BIO); storageRemove(LS_BIO_DECLINED); storageRemove(LS_SYNC_PENDING); storageRemove(LS_ERROR_LOG); pendingCloudSave = false; bioSessionUnlocked = false;
  state = emptyState(); state.settings.onboarded = true;
  saveLocal(); applySettings(); render(); renderAuth(); showEntrance('login');
  toast(authDeleted
    ? 'အကောင့်နှင့် data ဖျက်လိုက်ပြီ'
    : 'Data ဖျက်လိုက်ပြီ — login အကောင့်အပြီးဖျက်ရန် server လုပ်ဆောင်ချက် မချိတ်ထားသေးပါ');
}
async function loadAnnouncements(){
  const banner=document.getElementById('announce-banner');
  if(!banner || !isConfigured() || !supabaseClient) return;
  try{
    const { data, error } = await supabaseClient.from('announcements')
      .select('title,body,is_maintenance').eq('active', true)
      .order('created_at',{ascending:false}).limit(1);
    if(error || !data || !data.length) return;
    banner.textContent = (data[0].is_maintenance ? 'ပြုပြင်ထိန်းသိမ်းမှု: ' : 'ကြေညာချက်: ') +
      data[0].title + (data[0].body ? ' — ' + data[0].body : '');
    banner.classList.remove('hidden');
  }catch(e){}
}
async function renderAdmin(){
  const area=document.getElementById('admin-area'); if(!area) return;
  area.textContent='';
  if(!isConfigured() || !supabaseClient){
    area.appendChild(el('p','auth-status','မချိတ်ထားသေးပါ — Supabase ချိတ်ပြီးမှ စီမံခန့်ခွဲသူ အချက်အလက် ပြပါမယ်။'));
    return;
  }
  const role = currentUser && currentUser.app_metadata ? currentUser.app_metadata.role : '';
  if(role !== 'admin'){
    area.appendChild(el('p','auth-status','စီမံခန့်ခွဲသူ အကောင့်အတွက်သာ ဖြစ်သည်။'));
    return;
  }
  area.appendChild(el('p','auth-status','App ဗားရှင်း ' + APP_VERSION));
  try{
    const profiles = await supabaseClient.from('profiles').select('id,created_at,last_seen_at');
    if(!profiles.error && profiles.data){
      const cutoff = Date.now() - 30*24*3600*1000;
      const active = profiles.data.filter(x =>
        Date.parse(x.last_seen_at || x.created_at || 0) > cutoff).length;
      area.appendChild(el('p','auth-status','အသုံးပြုသူ စုစုပေါင်း: ' + profiles.data.length +
        ' • ရက် ၃၀ အတွင်း အသုံးပြုသူ (active): ' + active));
    }
    const anns = await supabaseClient.from('announcements')
      .select('id,title,is_maintenance,active,created_at')
      .order('created_at',{ascending:false}).limit(10);
    if(!anns.error && anns.data){
      area.appendChild(el('h3','section','ကြေညာချက်များ'));
      if(!anns.data.length) area.appendChild(el('p','auth-status','မရှိသေးပါ။'));
      for(const a of anns.data){
        const row = el('p','auth-status','• ' + a.title +
          (a.is_maintenance ? ' (ပြုပြင်ထိန်းသိမ်း)' : '') +
          (a.active ? '' : ' — ပိတ်ထား'));
        if(a.active){
          const off = el('button','small-btn danger','ပိတ်မယ်'); off.type='button';
          off.addEventListener('click', async () => {
            try{
              const { error } = await supabaseClient.from('announcements')
                .update({ active:false }).eq('id', a.id);
              if(error) throw error;
              auditLog('admin_announcement_off', {});
              loadAnnouncements(); renderAdmin();
            }catch(e){ toast('ပိတ်မရပါ — ထပ်စမ်းကြည့်ပါ'); }
          });
          row.appendChild(document.createTextNode(' ')); row.appendChild(off);
        }
        area.appendChild(row);
      }
    }
    const audits = await supabaseClient.from('audit_logs')
      .select('action,created_at').order('created_at',{ascending:false}).limit(10);
    if(!audits.error && audits.data && audits.data.length){
      area.appendChild(el('h3','section','Audit log (နောက်ဆုံး ၁၀)'));
      for(const a of audits.data)
        area.appendChild(el('p','auth-status','• ' + a.action + ' — ' +
          fmtDate(String(a.created_at||'').slice(0,10))));
    }
    const tickets = await supabaseClient.from('support_tickets')
      .select('subject,status,created_at').order('created_at',{ascending:false}).limit(10);
    if(!tickets.error && tickets.data){
      area.appendChild(el('h3','section','အကူအညီတောင်းစာများ'));
      if(!tickets.data.length) area.appendChild(el('p','auth-status','မရှိသေးပါ။'));
      for(const t of tickets.data)
        area.appendChild(el('p','auth-status','• ' + t.subject + ' (' + t.status + ') — ' + fmtDate(String(t.created_at||'').slice(0,10))));
    }
  }catch(e){
    area.appendChild(el('p','auth-status','အချက်အလက် ဖတ်မရသေးပါ။'));
  }
  const errs = readErrorLog();
  area.appendChild(el('h3','section','Error log (ဒီဖုန်း)'));
  if(!errs.length) area.appendChild(el('p','auth-status','Error မရှိသေးပါ။'));
  for(const e of errs.slice(-10).reverse())
    area.appendChild(el('p','auth-status','• ' + fmtDate(String(e.at||'').slice(0,10)) + ' — ' + e.msg));
  const ann=el('button','btn secondary','ကြေညာချက် / ပြုပြင်ထိန်းသိမ်းမှု တင်မယ်'); ann.type='button';
  ann.addEventListener('click', openAnnounceForm);
  area.appendChild(ann);
  area.appendChild(el('p','auth-status','စီမံခန့်ခွဲသူသည် အသုံးပြုသူများ၏ ငွေစာရင်းအသေးစိတ်ကို မမြင်ရပါ။'));
}
function openAnnounceForm(){
  modalMode='announce'; modalContext={};
  const body=document.getElementById('modal-body'); body.textContent='';
  body.appendChild(field('ခေါင်းစဉ် *', textInput('f-ann-title','','')));
  const area=document.createElement('textarea');
  area.id='f-ann-body'; area.className='f'; area.maxLength=1000;
  body.appendChild(field('အကြောင်းအရာ', area));
  const line=el('label','check-line');
  const maint=document.createElement('input');
  maint.id='f-ann-maint'; maint.type='checkbox'; maint.className='check';
  line.appendChild(maint); line.appendChild(document.createTextNode('ပြုပြင်ထိန်းသိမ်းမှု ကြေညာချက်'));
  body.appendChild(line);
  openModal('ကြေညာချက် တင်ရန်','တင်မယ်');
}
async function saveAnnounceForm(){
  const title=clip(val('f-ann-title'),120);
  if(!setError('err-f-ann-title',title?'':'ခေါင်းစဉ် ထည့်ပါ')) return;
  if(!supabaseClient || !currentUser){ setError('err-f-ann-title','မချိတ်ထားသေးပါ'); return; }
  try{
    const { error } = await supabaseClient.from('announcements').insert({
      title, body: clip(val('f-ann-body'),1000),
      is_maintenance: document.getElementById('f-ann-maint').checked,
      active:true, created_by: currentUser.id
    });
    if(error) throw error;
    auditLog('admin_announcement', { maintenance: document.getElementById('f-ann-maint').checked });
    closeModal(); loadAnnouncements(); renderAdmin(); toast('ကြေညာချက် တင်လိုက်ပြီ');
  }catch(e){ setError('err-f-ann-title','တင်မရပါ — စီမံခန့်ခွဲသူ ခွင့်ပြုချက် စစ်ပါ'); }
}


/* ---------- biometric / passkey (WebAuthn platform authenticator) ----------
   App never reads or stores fingerprint/face data. The phone OS verifies
   the user and returns only a signed assertion result. Locally we keep
   only credential ID + public key (pending server sync). Full server
   verification activates after HTTPS + Supabase passkey setup
   (see supabase/passkey-setup.sql). */
const LS_BIO = 'sayin_biometric_v1';
const LS_BIO_DECLINED = 'sayin_biometric_declined_v1';
let bioSessionUnlocked = false; /* memory only — never persisted */
const BIO_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 11a3 3 0 0 1 3 3c0 2-.5 3.5-1 5M9 14c0 2.5-.5 4.5-1.5 6M5.5 10.5A8 8 0 0 1 12 4a8 8 0 0 1 7.5 6M4.6 13.5c.2 3-.3 5.5-1.1 7.5M18.6 13c.1 2.5-.2 4.5-.8 6.5"/></svg>';
function bioRecord(){
  try{ const r = JSON.parse(storageGet(LS_BIO) || 'null');
    return (r && r.credentialId) ? r : null; }catch(e){ return null; }
}
function bioSecureContext(){
  if(typeof window === 'undefined') return false;
  const host = window.location ? window.location.hostname : '';
  return !!window.isSecureContext &&
    (window.location.protocol === 'https:' || host === 'localhost' || host === '127.0.0.1');
}
function bioSupported(){
  return bioSecureContext() && typeof window !== 'undefined' &&
    'PublicKeyCredential' in window && !!(navigator.credentials &&
    navigator.credentials.create && navigator.credentials.get);
}
/* Pure visibility logic (unit-tested):
   - enrolled+enabled+supported  -> show button
   - enrolled but unsupported    -> show honest note, no button
   - not enrolled                -> hide both (login UI stays clean) */
function biometricUiState(s){
  const enrolled = !!(s && s.enrolled), enabled = !s || s.enabled !== false;
  const supported = !!(s && s.supported);
  if(enrolled && enabled && supported) return { button:true, note:false };
  if(enrolled && enabled && !supported) return { button:false, note:true };
  return { button:false, note:false };
}
function b64urlEncode(buf){
  const bytes = new Uint8Array(buf); let bin = '';
  for(const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function b64urlDecode(s){
  const pad = s.length % 4 ? '='.repeat(4 - s.length % 4) : '';
  const bin = atob(s.replace(/-/g,'+').replace(/_/g,'/') + pad);
  const out = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
function bioChallenge(){
  const a = new Uint8Array(32);
  (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a)
    : a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); });
  return a;
}
async function bioPlatformAvailable(){
  if(!bioSupported()) return false;
  try{
    if(PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable)
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  }catch(e){}
  return false; /* cannot confirm a platform authenticator -> honest "not available" */
}
/* Pure helpers (unit-tested): cancel is silent, anything else falls back. */
function bioErrorKind(e){
  return (e && (e.name === 'NotAllowedError' || e.name === 'AbortError'))
    ? 'cancel' : 'failure';
}
const BIO_RECORD_KEYS = ['enabled','credentialId','publicKey','userId',
  'userLabel','rpId','pendingSync','createdAt'];
function bioRecordIsClean(rec){
  return !!rec && Object.keys(rec).every(k => BIO_RECORD_KEYS.includes(k));
}
async function enrollBiometric(){
  if(!bioSecureContext()){
    toast('Biometric အတွက် HTTPS (သို့) localhost လိုအပ်ပါတယ် — live link ရမှ ထည့်သွင်းနိုင်ပါမယ်');
    return false;
  }
  if(!await bioPlatformAvailable()){
    toast('ဒီဖုန်းမှာ Biometric Login မရသေးပါ');
    return false;
  }
  const label = (currentUser && currentUser.email) || state.profile.displayName || 'စာရင်းမှတ် အသုံးပြုသူ';
  try{
    const cred = await navigator.credentials.create({ publicKey:{
      challenge: bioChallenge(),
      rp:{ name:'စာရင်းမှတ်', id: window.location.hostname },
      user:{ id: bioChallenge(), name: label, displayName: label },
      pubKeyCredParams:[{ type:'public-key', alg:-7 }, { type:'public-key', alg:-257 }],
      authenticatorSelection:{ authenticatorAttachment:'platform',
        userVerification:'required', residentKey:'preferred' },
      attestation:'none', timeout:60000
    }});
    if(!cred) return false;
    let publicKey = '';
    try{
      const pk = cred.response && cred.response.getPublicKey
        ? cred.response.getPublicKey() : null;
      if(pk) publicKey = b64urlEncode(pk);
    }catch(e){}
    storageSet(LS_BIO, JSON.stringify({
      enabled:true, credentialId: b64urlEncode(cred.rawId),
      publicKey, userId: (currentUser && currentUser.id) || null,
      userLabel: label, rpId: window.location.hostname,
      pendingSync: !isConfigured(), createdAt: nowIso()
    }));
    storageRemove(LS_BIO_DECLINED);
    renderBiometricUi();
    toast(isConfigured()
      ? 'လက်ဗွေ / မျက်နှာ ထည့်သွင်းလိုက်ပြီ'
      : 'ဒီဖုန်းအတွက် ထည့်သွင်းလိုက်ပြီ — server အတည်ပြုမှုက Supabase + HTTPS ချိတ်ပြီးမှ အပြည့်အဝ အလုပ်လုပ်ပါမယ်');
    return true;
  }catch(e){
    if(bioErrorKind(e) === 'cancel') return false;
    toast('ထည့်သွင်းမရပါ — Password / PIN ဖြင့် ဆက်ဝင်နိုင်ပါတယ်');
    return false;
  }
}
async function biometricUnlock(){
  const rec = bioRecord();
  if(!rec || rec.enabled === false){
    toast('Biometric မထည့်သွင်းရသေးပါ — အီးမေးလ် / စကားဝှက် သို့မဟုတ် PIN ဖြင့် ဝင်ပါ');
    const note = document.getElementById('entrance-bio-note');
    if(note){ note.textContent = 'Biometric က placeholder အဆင့်ပါ — HTTPS + အကောင့် server ချိတ်ပြီးမှ အပြည့်အဝ ရပါမယ်။ အခု စကားဝှက် / PIN သုံးပါ။'; note.classList.remove('hidden'); }
    return false;
  }
  if(!bioSupported()){
    toast('ဒီဖုန်းမှာ Biometric Login မရသေးပါ — Password / PIN သုံးပါ');
    return false;
  }
  try{
    const assertion = await navigator.credentials.get({ publicKey:{
      challenge: bioChallenge(), rpId: window.location.hostname,
      allowCredentials:[{ type:'public-key', id: b64urlDecode(rec.credentialId),
        transports:['internal'] }],
      userVerification:'required', timeout:60000
    }});
    if(!assertion) return false;
    if(assertion.id && assertion.id !== rec.credentialId){
      toast('Biometric မအောင်မြင်ပါ — Password / PIN ဖြင့် ဝင်ပါ');
      return false;
    }
    bioSessionUnlocked = true;
    document.getElementById('lock').classList.remove('open');
    hideEntrance();
    toast('လက်ဗွေ / မျက်နှာဖြင့် ဝင်လိုက်ပြီ');
    return true;
  }catch(e){
    /* Cancel: stay quietly on the login/lock screen. */
    if(bioErrorKind(e) === 'cancel') return false;
    toast('Biometric မအောင်မြင်ပါ — Password / PIN ဖြင့် ဝင်ပါ');
    return false;
  }
}
function removeBiometric(){
  storageRemove(LS_BIO);
  bioSessionUnlocked = false;
  renderBiometricUi();
  toast('Biometric ဖယ်ရှားလိုက်ပြီ');
}
function renderBiometricUi(){
  const rec = bioRecord();
  const ui = biometricUiState({ enrolled:!!rec,
    enabled: rec ? rec.enabled !== false : true, supported: bioSupported() });
  for(const id of ['entrance-bio','lock-bio-btn']){
    const b = document.getElementById(id);
    if(!b) continue;
    b.innerHTML = BIO_ICON + '<span>လက်ဗွေ / မျက်နှာဖြင့် ဝင်မယ်</span>';
    b.classList.toggle('hidden', id === 'entrance-bio' ? false : !ui.button);
  }
  const note = document.getElementById('entrance-bio-note');
  if(note){
    note.textContent = ui.note ? 'ဒီဖုန်းမှာ Biometric Login မရသေးပါ — စကားဝှက် / PIN သုံးပါ'
      : !rec ? 'Biometric မထည့်သွင်းရသေးပါ — စကားဝှက် / PIN ဖြင့် ဝင်နိုင်ပါတယ်' : '';
    note.classList.toggle('hidden', !(ui.note || !rec));
  }
  const status = document.getElementById('bio-status');
  if(status){
    status.textContent = !bioSecureContext()
      ? 'အခုက preview / local ဖြစ်နေလို့ Biometric setup မလုပ်နိုင်သေးပါ — HTTPS live link ရမှ ရပါမယ်။'
      : !bioSupported()
        ? 'ဒီဖုန်းမှာ Biometric Login မရသေးပါ။'
        : rec
          ? (rec.enabled === false ? 'Biometric ပိတ်ထားပါတယ်။'
             : 'Biometric ဖွင့်ထားပါတယ်' + (rec.pendingSync
                 ? ' (ဒီဖုန်းအတွက်သာ — server sync က Supabase ချိတ်ပြီးမှ)' : '') + '။')
          : 'Biometric မထည့်သွင်းရသေးပါ။';
  }
  const enroll = document.getElementById('bio-enroll-btn');
  if(enroll) enroll.classList.toggle('hidden', !!rec);
  const toggle = document.getElementById('bio-toggle-btn');
  if(toggle){
    toggle.classList.toggle('hidden', !rec);
    if(rec) toggle.textContent = rec.enabled === false
      ? 'Biometric ဖွင့်မယ်' : 'Biometric ပိတ်မယ်';
  }
  const remove = document.getElementById('bio-remove-btn');
  if(remove) remove.classList.toggle('hidden', !rec);
}
async function maybeOfferBiometricEnroll(){
  if(bioRecord() || storageGet(LS_BIO_DECLINED)) return;
  if(!await bioPlatformAvailable()) return;
  if(confirm('နောက်တစ်ခါ လက်ဗွေ/မျက်နှာဖြင့် ဝင်မလား?')){
    await enrollBiometric();
  }else{
    storageSet(LS_BIO_DECLINED, '1');
  }
}

/* ---------- entrance (login) screen ---------- */
let entranceMode = 'login';
function showEntrance(mode){
  entranceMode = mode === 'signup' ? 'signup' : 'login';
  const box = document.getElementById('entrance');
  if(!box) return;
  document.getElementById('entrance-title').textContent =
    entranceMode === 'signup' ? 'အကောင့်အသစ် ဖန်တီးရန်' : 'စာရင်းမှတ် အကောင့်';
  document.getElementById('entrance-login').textContent =
    entranceMode === 'signup' ? 'အကောင့်ဖွင့်ရန်' : 'ဝင်ရောက်ရန်';
  document.getElementById('entrance-signup-label').textContent =
    entranceMode === 'signup' ? 'အကောင့်ရှိပြီးသား — ဝင်မယ်' : 'အကောင့်အသစ် ဖန်တီးရန်';
  document.getElementById('entrance-note').textContent = isConfigured() ? ''
    : 'အခုအချိန်မှာ local-only mode ပါ — အကောင့် server မချိတ်ထားသေးလို့ ဧည့်သည်အဖြစ် စသုံးနိုင်ပါတယ်။';
  renderBiometricUi();
  box.classList.remove('hidden');
  window.scrollTo(0,0);
}
function hideEntrance(){
  const box = document.getElementById('entrance');
  if(box) box.classList.add('hidden');
}
async function entranceAuth(){
  const wait = authThrottled();
  if(wait){
    document.getElementById('entrance-note').textContent =
      'ကြိုးစားတာ များသွားလို့ ' + wait + ' စက္ကန့် စောင့်ပါ။';
    return;
  }
  const email = val('entrance-email'), pass = val('entrance-pass');
  let ok = setError('err-entrance-email', !email ? 'အီးမေးလ် ထည့်ပါ'
    : /.+@.+\..+/.test(email) ? '' : 'အီးမေးလ် ပုံစံ မမှန်ပါ — ဥပမာ name@example.com');
  ok = setError('err-entrance-pass', !pass ? 'စကားဝှက် ထည့်ပါ'
    : pass.length >= 6 ? '' : 'စကားဝှက် အနည်းဆုံး ၆ လုံး ထည့်ပါ') && ok;
  if(!ok) return;
  if(!isConfigured() || !supabaseClient){
    document.getElementById('entrance-note').textContent =
      'အကောင့် server (Supabase) မချိတ်ထားသေးလို့ အခုဝင်လို့ မရသေးပါ — ဧည့်သည်အဖြစ် စသုံးပါ။ စာရင်းက ဒီဖုန်းထဲမှာ သိမ်းထားပါမယ်။';
    return;
  }
  const btn = document.getElementById('entrance-login');
  btn.disabled = true;
  try{
    if(entranceMode === 'signup'){
      const { data, error } = await supabaseClient.auth.signUp({ email, password: pass, options:{ emailRedirectTo: window.location.href.split('#')[0] } });
      if(error) throw error;
      if(data && data.session){ hideEntrance(); toast('အကောင့်ဖွင့်ပြီး ဝင်လိုက်ပြီ'); await maybeOfferBiometricEnroll(); }
      else toast('Email ထဲက အတည်ပြုလင့်ခ်ကို နှိပ်ပြီးမှ Login ဝင်ပါ');
    }else{
      const { error } = await supabaseClient.auth.signInWithPassword({ email, password: pass });
      if(error) throw error;
      hideEntrance(); toast('ဝင်လိုက်ပြီ');
      await maybeOfferBiometricEnroll();
    }
  }catch(e){
    noteAuthFailure();
    document.getElementById('entrance-note').textContent = mapAuthError(e);
  }finally{ btn.disabled = false; }
}


/* ---------- profile photo (frontend local only; cloud upload comes with backend) ---------- */
const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg','image/png','image/webp'];
function validPhotoDataUrl(v){
  return typeof v === 'string' && v.length < 600000 &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
}
function validatePhotoMeta(type, size){
  if(!PHOTO_TYPES.includes(type))
    return 'JPG / PNG / WebP ပုံသာ လက်ခံပါတယ် — တခြား file အမျိုးအစား ရွေးပါ';
  if(!size || size > PHOTO_MAX_BYTES)
    return 'ပုံ file က 2MB အောက် ဖြစ်ရပါမယ် — ပုံအသေး ရွေးပါ';
  return '';
}
/* Square crop: cover-fit base scale, zoom 1..3, offset clamped so frame stays covered. */
function cropRect(nw, nh, frame, zoom, ox, oy){
  const scale = (frame / Math.min(nw, nh)) * Math.max(1, Math.min(3, zoom || 1));
  const dw = nw * scale, dh = nh * scale;
  const cx = Math.max(frame - dw, Math.min(0, ox || 0));
  const cy = Math.max(frame - dh, Math.min(0, oy || 0));
  return { scale, dw, dh, ox:cx, oy:cy,
    sx:-cx / scale, sy:-cy / scale, size:frame / scale };
}
let cropState = null;
function pickProfilePhoto(useCamera){
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/jpeg,image/png,image/webp';
  if(useCamera) input.setAttribute('capture', 'environment');
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if(file) openPhotoCrop(file);
  });
  input.click();
}
function openPhotoCrop(file){
  const err = validatePhotoMeta(file.type, file.size);
  if(err){ toast(err); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    modalMode = 'photo-crop';
    const frame = Math.min(280, Math.floor(window.innerWidth * 0.8));
    cropState = { img, url, frame, zoom:1, ox:0, oy:0 };
    const r = cropRect(img.naturalWidth, img.naturalHeight, frame, 1, 0, 0);
    cropState.ox = (frame - r.dw) / 2; cropState.oy = (frame - r.dh) / 2;
    const body = document.getElementById('modal-body');
    body.textContent = '';
    body.appendChild(el('p','auth-status',
      'ပုံကို လက်ဖြင့် ရွှေ့ပြီး အရွယ်ချိန်ပါ — စတုရန်းပုံ ဖြတ်သိမ်းပါမယ်။ ပုံက ဒီဖုန်းထဲမှာပဲ သိမ်းထားပြီး server ချိတ်မှ cloud တင်ပါမယ်။'));
    const box = el('div','crop-frame');
    box.style.width = frame + 'px'; box.style.height = frame + 'px';
    img.className = 'crop-img'; img.alt = 'ကိုယ်ရေးပုံ အစမ်းမြင်ကွင်း';
    img.draggable = false;
    box.appendChild(img);
    body.appendChild(box);
    const zoom = document.createElement('input');
    zoom.type = 'range'; zoom.min = '1'; zoom.max = '3'; zoom.step = '0.01';
    zoom.value = '1'; zoom.className = 'crop-zoom';
    zoom.setAttribute('aria-label','ပုံ အရွယ်ချိန်ရန်');
    body.appendChild(zoom);
    const apply = () => {
      const c = cropRect(img.naturalWidth, img.naturalHeight, frame,
        cropState.zoom, cropState.ox, cropState.oy);
      cropState.ox = c.ox; cropState.oy = c.oy;
      img.style.width = c.dw + 'px'; img.style.height = c.dh + 'px';
      img.style.transform = 'translate(' + c.ox + 'px,' + c.oy + 'px)';
    };
    zoom.addEventListener('input', () => { cropState.zoom = Number(zoom.value); apply(); });
    let drag = null;
    box.addEventListener('pointerdown', (e) => {
      drag = { x:e.clientX, y:e.clientY, ox:cropState.ox, oy:cropState.oy };
      box.setPointerCapture(e.pointerId);
    });
    box.addEventListener('pointermove', (e) => {
      if(!drag) return;
      cropState.ox = drag.ox + (e.clientX - drag.x);
      cropState.oy = drag.oy + (e.clientY - drag.y);
      apply();
    });
    box.addEventListener('pointerup', () => { drag = null; });
    box.addEventListener('pointercancel', () => { drag = null; });
    apply();
    openModal('ကိုယ်ရေးပုံ ဖြတ်ရန်', 'ပုံ သိမ်းမယ်');
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('ဒီပုံကို ဖွင့်မရပါ — တခြားပုံ ရွေးပါ'); };
  img.src = url;
}
function savePhotoCrop(){
  if(!cropState) return;
  const { img, frame, zoom, ox, oy, url } = cropState;
  const c = cropRect(img.naturalWidth, img.naturalHeight, frame, zoom, ox, oy);
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, c.sx, c.sy, c.size, c.size, 0, 0, 512, 512);
  let dataUrl = canvas.toDataURL('image/webp', 0.85);
  if(!dataUrl.startsWith('data:image/webp')) dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  URL.revokeObjectURL(url);
  cropState = null;
  if(!validPhotoDataUrl(dataUrl)){ toast('ပုံ အရွယ်ကြီးလွန်းလို့ မသိမ်းနိုင်ပါ — တခြားပုံ စမ်းပါ'); return; }
  const prev = state.profile.photo;
  state.profile.photo = dataUrl;
  if(!saveLocal()){
    state.profile.photo = prev; saveLocal();
    toast('ဖုန်း သိမ်းဆည်းနေရာ ပြည့်နေလို့ ပုံ မသိမ်းနိုင်ပါ — backup ထုတ်ပြီး နေရာ ရှင်းပါ');
    return;
  }
  persist(); closeModal(); renderProfile();
  toast('ကိုယ်ရေးပုံ သိမ်းလိုက်ပြီ');
}
function removeProfilePhoto(){
  if(!confirm('ကိုယ်ရေးပုံ ဖျက်မှာ သေချာလား?')) return;
  state.profile.photo = '';
  persist(); renderProfile();
  toast('ကိုယ်ရေးပုံ ဖျက်လိုက်ပြီ');
}

/* ---------- profile screen ---------- */
function profileInitials(){
  const name = (state.profile.displayName || '').trim();
  if(name) return name.slice(0, 2);
  if(currentUser && currentUser.email) return currentUser.email.slice(0, 2).toUpperCase();
  return 'စ';
}
function menuRow(iconSvg, title, sub, danger, onClick){
  const b = el('button', 'menu-row' + (danger ? ' danger' : ''));
  b.type = 'button';
  const ic = el('span','menu-ic'); ic.innerHTML = iconSvg; b.appendChild(ic);
  const txt = el('span','menu-txt');
  txt.appendChild(el('span','menu-title', title));
  txt.appendChild(el('span','menu-sub', sub));
  b.appendChild(txt);
  b.appendChild(el('span','chev','›'));
  b.addEventListener('click', onClick);
  return b;
}
const MENU_ICONS = {
  user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/></svg>',
  cloud:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18a4.5 4.5 0 1 1 .6-8.96A6 6 0 0 1 19 11a3.8 3.8 0 0 1-1 7.4z"/></svg>',
  pin:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="7" cy="7" r="1.7"/><circle cx="12" cy="7" r="1.7"/><circle cx="17" cy="7" r="1.7"/><circle cx="7" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="17" cy="12" r="1.7"/><circle cx="7" cy="17" r="1.7"/><circle cx="12" cy="17" r="1.7"/><circle cx="17" cy="17" r="1.7"/></svg>',
  backup:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18a4.5 4.5 0 1 1 .6-8.96A6 6 0 0 1 19 11a3.8 3.8 0 0 1-1 7.4z"/><path d="M12 12v7M9.5 14.5 12 12l2.5 2.5"/></svg>',
  lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  out:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/></svg>'
};

function openSettingSection(index){
  hideProfile(); showSettingPage(true);
  document.querySelectorAll('nav.tabs button').forEach(x =>
    x.classList.toggle('active', x.dataset.tab === 'setting'));
  const secs = document.querySelectorAll('#setting-panel details.accordion');
  secs.forEach((d, i) => { d.open = i === index; });
  if(secs[index]) setTimeout(() => secs[index].scrollIntoView({ behavior:'smooth', block:'start' }), 60);
}
function openPhotoMenu(){
  modalMode = 'photo-menu'; modalContext = null;
  const body = document.getElementById('modal-body');
  body.textContent = '';
  body.appendChild(el('p','auth-status',
    'ပုံက ဒီဖုန်းထဲမှာပဲ သိမ်းထားပါတယ် — server ချိတ်ပြီးမှ cloud တင်ပါမယ်။'));
  const wrap = el('div','photo-menu');
  const mk = (label, fn, danger) => {
    const b = el('button','btn secondary' + (danger ? ' danger-text' : ''), label);
    b.type = 'button';
    b.addEventListener('click', () => { closeModal(); fn(); });
    wrap.appendChild(b);
  };
  mk('ကင်မရာဖြင့် ရိုက်ရန်', () => pickProfilePhoto(true));
  mk('ပုံရွေးရန်', () => pickProfilePhoto(false));
  if(state.profile.photo) mk('ပုံ ဖျက်ရန်', removeProfilePhoto, true);
  body.appendChild(wrap);
  openModal('ကိုယ်ရေးပုံ', 'သိမ်းမယ်');
  document.getElementById('modal-save').classList.add('hidden');
}
function renderProfile(){
  const body = document.getElementById('profile-body');
  if(!body) return;
  body.textContent = '';
  const loggedIn = !!(isConfigured() && currentUser);
  const rec = bioRecord();
  const ring = el('button','avatar-ring');
  ring.type = 'button';
  ring.setAttribute('aria-label','ကိုယ်ရေးပုံ ပြောင်းရန်');
  if(validPhotoDataUrl(state.profile.photo)){
    const photo = document.createElement('img');
    photo.className = 'avatar-img'; photo.src = state.profile.photo;
    photo.alt = 'ကိုယ်ရေးပုံ';
    ring.appendChild(photo);
  }else{
    ring.appendChild(el('span','avatar-core', profileInitials()));
  }
  ring.addEventListener('click', openPhotoMenu);
  body.appendChild(ring);
  body.appendChild(el('p','profile-name',
    state.profile.displayName || (loggedIn ? 'အကောင့်အသုံးပြုသူ' : 'ဧည့်သည်')));
  const sub = el('p','profile-sub');
  sub.appendChild(el('span','profile-email', loggedIn
    ? (currentUser.email || 'အီးမေးလ် မရှိပါ') : 'အီးမေးလ် မရှိသေးပါ — ဒီဖုန်းထဲမှာပဲ သိမ်းထားပါတယ်'));
  const emailVerified = !!(loggedIn && currentUser.email_confirmed_at);
  sub.appendChild(el('span', emailVerified ? 'badge-ok' : 'badge-local',
    emailVerified ? '✓ အတည်ပြုပြီး'
      : loggedIn ? 'Email မအတည်ပြုရသေး' : 'Local-only'));
  body.appendChild(sub);
  const pill = el('div', 'sync-pill ' + (loggedIn && !pendingCloudSave ? 'on' : 'off'));
  const cloudIc = el('span','sync-ic'); cloudIc.innerHTML = MENU_ICONS.cloud;
  pill.appendChild(cloudIc);
  pill.appendChild(el('span', null, loggedIn
    ? (pendingCloudSave ? 'Cloud Sync ကျန်နေပါတယ်…' : 'Cloud Sync အဆင်ပြေပြီ')
    : 'Cloud မချိတ်ထားသေးပါ'));
  body.appendChild(pill);
  body.appendChild(el('p','auth-status last-sync',
    'နောက်ဆုံး sync: ' + (state.settings.lastSyncAt
      ? fmtDate(state.settings.lastSyncAt.slice(0,10)) : 'မရှိသေးပါ')));
  const menu = el('div','menu-card');
  menu.appendChild(menuRow(MENU_ICONS.user, 'ပရိုဖိုင်ပြင်ရန်',
    'အမည်နှင့် ကိုယ်ရေးအချက်အလက်', false, openProfileForm));
  menu.appendChild(menuRow(MENU_ICONS.backup, 'Backup လုပ်ရန်',
    state.settings.lastBackupAt
      ? 'နောက်ဆုံး backup: ' + fmtDate(state.settings.lastBackupAt.slice(0,10))
      : 'Data ကို သိမ်းဆည်းပါ', false, () => openSettingSection(1)));
  menu.appendChild(menuRow(MENU_ICONS.lock, 'PIN Lock',
    storageGet(LS_PIN) ? 'PIN ဖွင့်ထားပါတယ်' : 'လုံခြုံရေးအတွက်', false,
    () => openSettingSection(9)));
  menu.appendChild(menuRow(BIO_ICON, 'Biometric Login',
    rec && rec.enabled !== false ? 'ဖွင့်ထားပါတယ်' : 'လက်ဗွေ သို့မဟုတ် မျက်နှာ', false,
    () => openSettingSection(8)));
  menu.appendChild(menuRow(MENU_ICONS.bell, 'အကြောင်းကြားချက်များ',
    state.settings.notifications ? 'ဖွင့်ထားပါတယ်' : 'Notification settings', false,
    () => openSettingSection(6)));
  body.appendChild(menu);
  if(loggedIn){
    const out = el('button','profile-logout');
    out.type = 'button';
    const oi = el('span','logout-ic'); oi.innerHTML = MENU_ICONS.out;
    out.appendChild(oi);
    out.appendChild(el('span', null, 'အကောင့်ထွက်ရန်'));
    out.addEventListener('click', async () => { if(await doLogout()) renderProfile(); });
    body.appendChild(out);
  }else{
    const login = el('button','profile-logout login');
    login.type = 'button';
    const li = el('span','logout-ic'); li.innerHTML = MENU_ICONS.user;
    login.appendChild(li);
    login.appendChild(el('span', null, 'အကောင့် ဝင်ရန်'));
    login.addEventListener('click', () => { hideProfile(); showEntrance('login'); });
    body.appendChild(login);
  }
  const del = el('button','profile-delete','အကောင့်ဖျက်ရန်');
  del.type = 'button';
  del.addEventListener('click', () => { hideProfile(); deleteAccountFlow(); });
  body.appendChild(del);
  body.appendChild(el('p','profile-version','စာရင်းမှတ် v' + APP_VERSION));
}
function showProfile(){ renderProfile();
  document.getElementById('profile-view').classList.remove('hidden');
  document.querySelectorAll('nav.tabs button').forEach(x =>
    x.classList.toggle('active', x.dataset.tab === 'setting'));
  const pv = document.getElementById('profile-view'); pv.scrollTop = 0; }
function hideProfile(){
  document.getElementById('profile-view').classList.add('hidden');
  const inSettings = !document.getElementById('setting-panel').classList.contains('hidden');
  document.querySelectorAll('nav.tabs button').forEach(x =>
    x.classList.toggle('active',
      inSettings ? x.dataset.tab === 'setting' : x.dataset.tab === currentTab)); }


function updateHeaderAvatar(){
  const core = document.getElementById('header-avatar-core');
  if(!core) return;
  core.textContent = '';
  if(validPhotoDataUrl(state.profile.photo)){
    const img = document.createElement('img');
    img.src = state.profile.photo; img.alt = '';
    core.appendChild(img);
  }else{
    core.textContent = profileInitials();
  }
}
/* ---------- settings page / theme ---------- */
function applySettings(){
  const dark = state.settings.dark !== false;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.setProperty('--font', state.settings.font + 'px');
  const sdb = document.getElementById('setting-dark-btn');
  if(sdb){ sdb.disabled = false; sdb.removeAttribute('aria-disabled');
    sdb.textContent = dark ? 'အလင်းပုံစံ (Light) ပြောင်းမယ်' : 'အမှောင်ပုံစံ (Dark) ပြောင်းမယ်'; }
  const sfb = document.getElementById('setting-font-btn');
  if(sfb) sfb.textContent = 'စာလုံးအရွယ် ပြောင်းမယ် (အခု ' + state.settings.font + ')';
  const meta = document.querySelector('meta[name="theme-color"]');
  if(meta) meta.setAttribute('content', dark ? '#0B0C1A' : '#FFF7FA');
}
function toggleTheme(){
  state.settings.dark = state.settings.dark === false ? true : false;
  persist(); applySettings();
  toast(state.settings.dark ? 'အမှောင်ပုံစံ (Dark)' : 'အလင်းပုံစံ (Light)');
}
function cycleFont(){
  const sizes = [15,16,18,20];
  const i = sizes.indexOf(state.settings.font);
  state.settings.font = sizes[(i + 1) % sizes.length];
  persist(); applySettings();
  toast('စာလုံးအရွယ်: ' + state.settings.font);
}
function showSettingPage(show){
  document.getElementById('home-view').classList.toggle('hidden', show);
  document.getElementById('setting-panel').classList.toggle('hidden', !show);
  document.getElementById('info-panel').classList.add('hidden');
  document.getElementById('fab').classList.toggle('hidden', show);
  if(!show) document.querySelectorAll('nav.tabs button').forEach(x => x.classList.toggle('active', x.dataset.tab === currentTab));
  window.scrollTo(0,0);
}

/* ---------- init ---------- */
function init(){
  const splash = document.getElementById('splash');
  if(splash){
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => splash.remove(), reduced ? 350 : 1750);
  }
  state = loadLocal();
  if(generateRecurring() > 0) saveLocal(); else saveLocal();
  applySettings();
  render();
  initSupabase();
  maybeOnboard();
  maybeNotify();
  renderAdmin();
  maybeLock();

  document.querySelectorAll('nav.tabs button').forEach(b => {
    b.addEventListener('click', () => { if(b.dataset.tab === 'setting'){ showSettingPage(true); document.querySelectorAll('nav.tabs button').forEach(x => x.classList.toggle('active', x === b)); } else { showSettingPage(false); currentTab = b.dataset.tab; render(); } });
  });
  document.getElementById('fab').addEventListener('click', openAddMenu);
  document.getElementById('search').addEventListener('input', renderList);
  document.getElementById('modal-save').addEventListener('click', saveModal);
  document.getElementById('modal-cancel').addEventListener('click', closeModal);
  document.getElementById('modal-bg').addEventListener('click', (e) => {
    if(e.target.id === 'modal-bg') closeModal();
  });
  let touchStartY = null;
  document.getElementById('modal-bg').addEventListener('touchstart', (e) => {
    touchStartY = e.touches && e.touches[0] ? e.touches[0].clientY : null;
  }, { passive:true });
  document.getElementById('modal-bg').addEventListener('touchend', (e) => {
    const endY = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : null;
    const sheet = document.querySelector('.modal');
    const atTop = !sheet || sheet.scrollTop <= 0;
    if(atTop && touchStartY !== null && endY !== null && endY - touchStartY > 90) closeModal();
    touchStartY = null;
  }, { passive:true });
  const sFont = document.getElementById('setting-font-btn');
  if(sFont) sFont.addEventListener('click', cycleFont);
  const sDark = document.getElementById('setting-dark-btn');
  if(sDark) sDark.addEventListener('click', toggleTheme);
  document.addEventListener('keydown', (e) => {
    const modalBg = document.getElementById('modal-bg');
    if(e.key === 'Escape' && modalBg.classList.contains('open')) closeModal();
    if(e.key !== 'Enter' || e.isComposing || !modalBg.classList.contains('open')) return;
    const t = e.target;
    if(!t || !modalBg.contains(t)) return;
    const tag = (t.tagName || '').toLowerCase();
    const type = (t.type || '').toLowerCase();
    /* Enter in date/time inputs, textarea, select or on a button must not submit */
    if(tag === 'textarea' || tag === 'select' || tag === 'button') return;
    if(tag === 'input' && ['date','time','datetime-local','month','week','file','checkbox','radio'].includes(type)) return;
    if(tag !== 'input') return;
    e.preventDefault();
    const save = document.getElementById('modal-save');
    if(save && !save.disabled && !save.classList.contains('hidden')) save.click();
  });
  document.getElementById('header-bell').addEventListener('click', () => { showSettingPage(true); toast('သတိပေးချက် ဆက်တင်ကို ဖွင့်ထားပါတယ်'); });
  document.getElementById('setting-back').addEventListener('click', () => showSettingPage(false));
  document.getElementById('export-btn').addEventListener('click', exportBackup);
  document.getElementById('export-csv-btn').addEventListener('click', exportCsv);
  document.getElementById('backup-banner-btn').addEventListener('click', exportBackup);
  document.getElementById('import-btn').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });
  document.getElementById('import-file').addEventListener('change', (e) => {
    if(e.target.files && e.target.files[0]) importBackup(e.target.files[0]);
    e.target.value = '';
  });
  document.getElementById('share-btn').addEventListener('click', shareSummary);
  document.getElementById('export-enc-btn').addEventListener('click', exportEncryptedBackup);
  document.getElementById('notify-btn').addEventListener('click', toggleNotifications);
  document.querySelectorAll('.info-btn').forEach(b => {
    b.addEventListener('click', () => { hideEntrance(); hideProfile(); showInfoPage(b.dataset.info); });
  });
  document.getElementById('info-back').addEventListener('click', hideInfoPage);
  document.getElementById('onboard-guest').addEventListener('click', () => finishOnboard(false));
  document.getElementById('onboard-login').addEventListener('click', () => finishOnboard(true));
  document.getElementById('profile-btn').addEventListener('click', showProfile);
  document.getElementById('profile-back').addEventListener('click', hideProfile);
  document.getElementById('profile-gear').addEventListener('click', () => openSettingSection(0));
  document.getElementById('entrance-close').addEventListener('click', hideEntrance);
  document.getElementById('entrance-guest').addEventListener('click', () => { hideEntrance(); toast('ဧည့်သည်အဖြစ် ဆက်သုံးနိုင်ပါတယ်'); });
  document.getElementById('entrance-login').addEventListener('click', entranceAuth);
  document.getElementById('entrance-signup').addEventListener('click', () =>
    showEntrance(entranceMode === 'signup' ? 'login' : 'signup'));
  document.getElementById('entrance-eye').addEventListener('click', (e) => {
    const input = document.getElementById('entrance-pass');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    e.currentTarget.setAttribute('aria-pressed', String(show));
  });
  document.getElementById('entrance-forgot').addEventListener('click', () => {
    if(!isConfigured() || !supabaseClient){
      document.getElementById('entrance-note').textContent =
        'အကောင့် server မချိတ်ထားသေးလို့ password ပြန်သတ်မှတ်ရန် email ပို့၍ မရသေးပါ။';
      return;
    }
    modalMode = 'auth-reset';
    const body = document.getElementById('modal-body');
    body.textContent = '';
    body.appendChild(field('Email', textInput('reset-email', val('entrance-email'), 'you@example.com', 'email')));
    openModal('Password ပြန်သတ်မှတ်ရန်', 'Email ပို့မယ်');
  });
  document.getElementById('entrance-bio').addEventListener('click', biometricUnlock);
  document.getElementById('lock-bio-btn').addEventListener('click', biometricUnlock);
  document.getElementById('bio-enroll-btn').addEventListener('click', enrollBiometric);
  document.getElementById('bio-remove-btn').addEventListener('click', () => {
    if(confirm('Biometric ဖယ်ရှားမှာ သေချာလား? Password / PIN ဖြင့် ဆက်ဝင်နိုင်ပါတယ်။')) removeBiometric();
  });
  document.getElementById('bio-toggle-btn').addEventListener('click', () => {
    const rec = bioRecord(); if(!rec) return;
    rec.enabled = rec.enabled === false;
    if(!rec.enabled) bioSessionUnlocked = false;
    storageSet(LS_BIO, JSON.stringify(rec));
    renderBiometricUi();
    toast(rec.enabled ? 'Biometric ဖွင့်လိုက်ပြီ' : 'Biometric ပိတ်လိုက်ပြီ');
  });
  renderBiometricUi();
  document.getElementById('pin-set-btn').addEventListener('click', () => openPinForm('set'));
  document.getElementById('pin-remove-btn').addEventListener('click', () => openPinForm('remove'));
  document.getElementById('lock-btn').addEventListener('click', tryUnlock);
  document.getElementById('lock-pin').addEventListener('keydown', (e) => {
    if(e.key === 'Enter') tryUnlock();
  });
  document.addEventListener('visibilitychange', () => {
    if(document.visibilityState === 'hidden') maybeLock();
  });
  window.addEventListener('online', () => { updateBanners(); toast('Internet ပြန်ရပြီ — Online ဖြစ်ပါပြီ'); flushCloud(); });
  window.addEventListener('offline', () => { updateBanners(); toast('Offline ဖြစ်သွားပြီ — စာရင်းတွေကို ဖုန်းထဲမှာ ဆက်သိမ်းထားပါမယ်'); });
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e;
    document.getElementById('install-btn').classList.remove('hidden');
    const help = document.getElementById('install-help');
    if(help) help.textContent = '';
  });
  const installBtn = document.getElementById('install-btn');
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if(isStandalone && installBtn){
    installBtn.textContent = 'App သွင်းပြီးသား ဖြစ်ပါတယ် ✓';
    installBtn.disabled = true;
  }
  window.addEventListener('appinstalled', () => {
    deferredInstall = null;
    if(installBtn){ installBtn.textContent = 'App သွင်းပြီးသား ဖြစ်ပါတယ် ✓'; installBtn.disabled = true; }
    toast('စာရင်းမှတ် App သွင်းပြီးပါပြီ');
  });
  installBtn.addEventListener('click', async () => {
    if(!deferredInstall){
      // No install prompt available (preview file, iOS, or not HTTPS yet):
      // explain honestly instead of faking an install.
      const help = document.getElementById('install-help');
      if(help) help.textContent = 'သွင်းရန် ခလုတ် မပေါ်ရင် Chrome menu (⋮) → “Install app” သို့မဟုတ် “Add to Home screen” ကို နှိပ်ပါ။ iPhone ဆိုရင် Share → “Add to Home Screen” ပါ။ PWA သွင်းရန် HTTPS သို့မဟုတ် localhost လိုအပ်ပါတယ် — အခု preview file ကနေ တိုက်ရိုက် သွင်းလို့ မရသေးပါ၊ live link ရမှ သွင်းနိုင်ပါမယ်။';
      toast('HTTPS live link ရမှ App သွင်းနိုင်ပါမယ်');
      return;
    }
    deferredInstall.prompt();
    try{ await deferredInstall.userChoice; }catch(e){}
    deferredInstall = null;
    updateBanners();
  });
  updateNetStatus();
  if('serviceWorker' in navigator && window.isSecureContext){
    let swReloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if(swReloading) return;
      swReloading = true;
      location.reload();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js', { scope: './' })
        .then((reg) => { watchSwUpdates(reg); reg.update().catch(() => {}); })
        .catch(() => {});
    });
  }
}
if(typeof document !== 'undefined' && document.getElementById('dashboard')){
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
if(typeof module !== 'undefined' && module.exports){
  module.exports = { normalize, migrateRecord, mergeStates, validateImport, validateAmount, budgetStatus, recurringOccurrences, walletBalance, monthSpent, encryptBackupText, decryptBackupText, fmtDate,
    debtPaid, debtRemaining, debtIsSettled, debtIsOverdue, pinLockState, nextPinFailure, backupReminderDue, hashPin, dueReminders, shouldBrowserNotify, emptyState, biometricUiState, bioErrorKind, bioRecordIsClean, enrollBiometric, biometricUnlock, removeBiometric, bioRecord, maybeOfferBiometricEnroll, validatePhotoMeta, validPhotoDataUrl, cropRect, storageSet, logClientError, readErrorLog, authThrottled, noteAuthFailure, resetThrottled, clip, updateNetStatus, showUpdateBanner, watchSwUpdates };
}
