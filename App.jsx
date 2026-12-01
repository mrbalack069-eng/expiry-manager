import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabase';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { toGregorian, toJalaali } from 'jalaali-js';
import {
  Activity, AlertCircle, AlertTriangle, ArrowDownToLine, ArrowUpRight, Barcode,
  Bell, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronLeft, Clock3,
  LayoutDashboard, LogOut, Menu, Package, Plus, RefreshCw, Search, Settings,
  ShieldCheck, SlidersHorizontal, Users, X, Boxes, Trash2, Edit3, ScanLine
} from 'lucide-react';

const today = new Date();
const isoToday = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
const demo = [
  { id:'d1', name:'شیر کم‌چرب ۱ لیتری', brand:'دامداران', barcode:'6260123400012', category:'لبنیات', quantity:10, expiry_date:isoFromJ(1405,9,12), created_at:new Date().toISOString(), created_by_name:'مدیر' },
  { id:'d2', name:'ماست پرچرب ۹۰۰ گرمی', brand:'میهن', barcode:'6260123400013', category:'لبنیات', quantity:18, expiry_date:isoFromJ(1405,9,18), created_at:new Date().toISOString(), created_by_name:'فروشنده' },
  { id:'d3', name:'بیسکویت کرمدار', brand:'شیرین‌عسل', barcode:'6260123400014', category:'تنقلات', quantity:24, expiry_date:isoFromJ(1405,10,20), created_at:new Date().toISOString(), created_by_name:'مدیر' },
  { id:'d4', name:'آبمیوه پرتقال', brand:'سن‌ایچ', barcode:'6260123400015', category:'نوشیدنی', quantity:12, expiry_date:isoFromJ(1405,8,20), created_at:new Date().toISOString(), created_by_name:'فروشنده' },
];
function isoFromJ(jy,jm,jd){ const g=toGregorian(jy,jm,jd); return `${g.gy}-${String(g.gm).padStart(2,'0')}-${String(g.gd).padStart(2,'0')}`; }
function faDate(value){ if(!value)return '—'; const [y,m,d]=value.slice(0,10).split('-').map(Number); const j=toJalaali(y,m,d); return `${j.jy}/${String(j.jm).padStart(2,'0')}/${String(j.jd).padStart(2,'0')}`; }
function daysLeft(value){ return Math.ceil((new Date(value+'T23:59:59').getTime()-new Date(isoToday+'T00:00:00').getTime())/86400000); }
function statusOf(value){ const n=daysLeft(value); if(n<0)return 'expired'; if(n<=7)return 'urgent'; if(n<=30)return 'soon'; return 'safe'; }
const statusLabel={expired:'منقضی‌شده',urgent:'کمتر از ۷ روز',soon:'کمتر از ۳۰ روز',safe:'معتبر'};

export default function App(){
  const [session,setSession]=useState(null); const [profile,setProfile]=useState(null); const [products,setProducts]=useState(demo);
  const [loading,setLoading]=useState(false); const [page,setPage]=useState('dashboard'); const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('all'); const [modal,setModal]=useState(false); const [editing,setEditing]=useState(null);
  const [mobileNav,setMobileNav]=useState(false); const [notice,setNotice]=useState('');
  const [form,setForm]=useState({name:'',brand:'',barcode:'',category:'',quantity:'',expiry_date:''});
  const [auth,setAuth]=useState({username:'',password:''}); const [scanOpen,setScanOpen]=useState(false); const videoRef=useRef(null); const scannerRef=useRef(null);
  const role=profile?.role || 'seller';
  useEffect(()=>{ if(!isSupabaseConfigured)return; supabase.auth.getSession().then(({data})=>setSession(data.session)); const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s)); return ()=>subscription.unsubscribe(); },[]);
  useEffect(()=>{ if(session) loadProfileAndData(); },[session]);
  async function loadProfileAndData(){
    setLoading(true);
    const {data:p,error:profileError}=await supabase.from('profiles').select('id,username,full_name,role').eq('id',session.user.id).single();
    if(profileError || !p){ setProfile(null); setNotice('پروفایل این حساب در جدول profiles پیدا نشد. دسترسی حساب را بررسی کنید.'); setLoading(false); return; }
    setProfile(p);
    const {data,error}=await supabase.from('expiry_batches').select('id,product_id,batch_code,expiry_date,quantity,notes,created_by,created_at,products(id,name,brand,barcode,category,unit)').order('expiry_date');
    if(error){ setNotice('خطا در دریافت اطلاعات: '+error.message); setLoading(false); return; }
    setProducts((data||[]).map(b=>({...b.products, batch_id:b.id, product_id:b.product_id, batch_code:b.batch_code, quantity:b.quantity, expiry_date:b.expiry_date, notes:b.notes, created_by_name:b.created_by===session.user.id?(p.full_name||p.username||'شما'):'کاربر'})));
    setLoading(false);
  }
  async function signIn(e){
    e.preventDefault(); setNotice('');
    if(!isSupabaseConfigured){setNotice('اتصال Supabase تنظیم نشده است.');return;}
    const {error}=await supabase.auth.signInWithPassword({email:auth.username.trim(),password:auth.password});
    if(error)setNotice('ورود ناموفق بود. ایمیل ثبت‌شده در Supabase و رمز عبور را بررسی کنید.');
  }
  async function logout(){ if(supabase)await supabase.auth.signOut(); setSession(null);setProfile(null); }
  const stats=useMemo(()=>({total:products.length,expired:products.filter(p=>statusOf(p.expiry_date)==='expired').length,urgent:products.filter(p=>statusOf(p.expiry_date)==='urgent').length,soon:products.filter(p=>statusOf(p.expiry_date)==='soon').length,safe:products.filter(p=>statusOf(p.expiry_date)==='safe').length}),[products]);
  const visible=useMemo(()=>products.filter(p=>{const s=statusOf(p.expiry_date);const q=query.trim().toLowerCase();return (filter==='all'||s===filter)&&(!q||[p.name,p.brand,p.barcode,p.category].some(v=>(v||'').toLowerCase().includes(q)));}),[products,filter,query]);
  function openNew(){setEditing(null);setForm({name:'',brand:'',barcode:'',category:'',quantity:'',expiry_date:''});setModal(true);}
  function openEdit(p){setEditing(p);setForm({name:p.name||'',brand:p.brand||'',barcode:p.barcode||'',category:p.category||'',quantity:String(p.quantity||''),expiry_date:p.expiry_date||''});setModal(true);}
  async function saveProduct(e){
    e.preventDefault();
    if(((role==='manager'||editing)&&!form.name.trim())||!form.expiry_date||!form.quantity||Number(form.quantity)<1){setNotice('نام محصول، تعداد معتبر و تاریخ انقضا الزامی است.');return;}
    const payload={name:form.name.trim(),brand:form.brand.trim(),barcode:form.barcode.trim(),category:form.category.trim(),quantity:Number(form.quantity),expiry_date:form.expiry_date};
    if(isSupabaseConfigured&&session){
      if(editing?.batch_id){
        const {error}=await supabase.from('expiry_batches').update({quantity:payload.quantity,expiry_date:payload.expiry_date}).eq('id',editing.batch_id);
        if(error){setNotice('خطا در ویرایش سری: '+error.message);return;}
        if(role==='manager'){
          const {error:productError}=await supabase.from('products').update({name:payload.name,brand:payload.brand,barcode:payload.barcode||null,category:payload.category||null}).eq('id',editing.product_id);
          if(productError){setNotice('سری ذخیره شد اما ویرایش مشخصات محصول ناموفق بود: '+productError.message);return;}
        }
      } else {
        let productId=null;
        if(payload.barcode){
          const {data:found,error:findError}=await supabase.from('products').select('id').eq('barcode',payload.barcode).maybeSingle();
          if(findError){setNotice('خطا در جست‌وجوی بارکد: '+findError.message);return;}
          productId=found?.id||null;
        }
        if(!productId){
          if(role!=='manager'){setNotice('این بارکد در محصولات ثبت نشده است. فقط مدیر می‌تواند محصول جدید تعریف کند؛ از مدیر بخواهید ابتدا محصول را ثبت کند.');return;}
          const {data:prod,error:productError}=await supabase.from('products').insert({name:payload.name,brand:payload.brand,barcode:payload.barcode||null,category:payload.category||null}).select('id').single();
          if(productError){setNotice('خطا در ثبت محصول: '+productError.message);return;}
          productId=prod.id;
        }
        const {error:batchError}=await supabase.from('expiry_batches').insert({product_id:productId,quantity:payload.quantity,expiry_date:payload.expiry_date,created_by:session.user.id});
        if(batchError){setNotice('خطا در ثبت سری انقضا: '+batchError.message);return;}
      }
      await loadProfileAndData();
    }else if(editing){setProducts(old=>old.map(p=>p.id===editing.id?{...p,...payload}:p));}
    else{setProducts(old=>[{id:crypto.randomUUID(),...payload,created_at:new Date().toISOString(),created_by_name:'مدیر'},...old]);}
    setModal(false);setNotice('اطلاعات با موفقیت ثبت شد.');
  }
  async function deleteProduct(p){if(!confirm('این سری از محصول حذف شود؟'))return;if(isSupabaseConfigured&&session&&p.batch_id){const {error}=await supabase.from('expiry_batches').delete().eq('id',p.batch_id);if(error){setNotice(error.message);return;}await loadProfileAndData();}else setProducts(old=>old.filter(x=>x.id!==p.id));setNotice('سری محصول حذف شد.');}
  function startScan(){setScanOpen(true);}
  useEffect(()=>{
    if(!scanOpen) return;
    let controls=null; let cancelled=false;
    const reader=new BrowserMultiFormatReader(); scannerRef.current=reader;
    const timer=setTimeout(async()=>{
      if(!videoRef.current || cancelled) return;
      try{
        controls=await reader.decodeFromVideoDevice(undefined,videoRef.current,(result)=>{
          if(result && !cancelled){setForm(f=>({...f,barcode:result.getText()}));setScanOpen(false);}
        });
      }catch(e){if(!cancelled){setNotice('دسترسی دوربین ممکن نیست. مجوز دوربین مرورگر و اتصال HTTPS را بررسی کنید.');setScanOpen(false);}}
    },150);
    return ()=>{cancelled=true;clearTimeout(timer);try{controls?.stop();reader.reset();}catch{}};
  },[scanOpen]);
  useEffect(()=>()=>{try{scannerRef.current?.reset();}catch{}},[]);
  if(!session && isSupabaseConfigured){return <div className="auth-wrap"><div className="auth-card"><div className="brand-mark"><Package/></div><div className="eyebrow">EXPIRY MANAGER</div><h1>ورود به حساب کاربری</h1><p>سامانه مدیریت تاریخ انقضای محصولات فروشگاه</p><form onSubmit={signIn}><label>ایمیل حساب Supabase</label><input type="email" autoComplete="username" value={auth.username} onChange={e=>setAuth({...auth,username:e.target.value})} required placeholder="ایمیل ثبت‌شده هنگام ساخت حساب"/><label>رمز عبور</label><input type="password" value={auth.password} onChange={e=>setAuth({...auth,password:e.target.value})} required placeholder="حداقل ۶ کاراکتر"/><button className="primary full" type="submit">ورود</button></form>{notice&&<div className="notice">{notice}</div>}<div className="auth-footnote">برای ساخت حساب فروشنده، حساب را از بخش Authentication در Supabase ایجاد کنید.</div></div></div>}
  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav?'open':''}`}><div className="side-brand"><div className="brand-mark small"><Package/></div><div><b>Expiry Manager</b><span>مدیریت تاریخ انقضا</span></div><button className="icon-btn close-nav" onClick={()=>setMobileNav(false)}><X/></button></div>
      <div className="side-label">منوی اصلی</div><button className={`nav-item ${page==='dashboard'?'active':''}`} onClick={()=>{setPage('dashboard');setMobileNav(false)}}><LayoutDashboard/>داشبورد</button><button className={`nav-item ${page==='products'?'active':''}`} onClick={()=>{setPage('products');setMobileNav(false)}}><Package/>محصولات و سری‌ها</button><button className="nav-item" onClick={()=>{setFilter('urgent');setPage('products');setMobileNav(false)}}><Bell/>هشدارهای انقضا <span className="nav-count">{stats.urgent+stats.expired}</span></button>
      
      <div className="sidebar-bottom"><div className="user-mini"><div className="avatar">{profile?.username?.[0]||'م'}</div><div><b>{profile?.username||'مدیر فروشگاه'}</b><span>{role==='manager'?'مدیر اصلی':'فروشنده'}</span></div><button className="icon-btn" title="خروج" onClick={logout}><LogOut/></button></div><div className="version">Expiry Manager · نسخه ۱.۰</div></div>
    </aside>
    {mobileNav&&<div className="scrim" onClick={()=>setMobileNav(false)}/>}
    <main className="main-area"><header className="topbar"><div className="top-left"><button className="icon-btn mobile-menu" onClick={()=>setMobileNav(true)}><Menu/></button><div><div className="breadcrumb">مدیریت فروشگاه <ChevronLeft size={14}/> <b>{page==='dashboard'?'داشبورد':'محصولات و سری‌ها'}</b></div><div className="welcome">{page==='dashboard'?'نمای کلی وضعیت محصولات':'مدیریت موجودی و تاریخ انقضا'}</div></div></div><div className="top-actions"><div className="date-chip"><CalendarDays size={16}/>{new Intl.DateTimeFormat('fa-IR',{dateStyle:'full'}).format(today)}</div><button className="icon-btn notification" onClick={()=>{setFilter('urgent');setPage('products')}}><Bell/><i/></button><div className="top-avatar">{profile?.username?.[0]||'م'}</div></div></header>
      <div className="content">{!isSupabaseConfigured&&<div className="setup-banner"><div className="setup-icon"><AlertCircle/></div><div><b>حالت پیش‌نمایش فعال است</b><span>اطلاعات فعلاً در همین مرورگر و به‌صورت آزمایشی نگهداری می‌شود. برای ذخیره‌سازی مشترک و ورود واقعی، Supabase باید متصل شود.</span></div><button className="outline-btn" onClick={()=>setNotice('برای اتصال، آدرس پروژه و کلید anon/publishable را از تنظیمات API در Supabase دریافت می‌کنیم.')}>راهنمای اتصال</button></div>}
      {notice&&<div className="toast"><CheckCircle2 size={17}/>{notice}<button onClick={()=>setNotice('')}><X size={16}/></button></div>}
      {page==='dashboard'?<>
        <div className="page-heading"><div><div className="eyebrow">OVERVIEW</div><h1>داشبورد مدیریتی</h1><p>گزارش سریع وضعیت تاریخ انقضای محصولات فروشگاه</p></div><button className="primary" onClick={openNew}><Plus size={18}/>ثبت محصول جدید</button></div>
        <div className="stats-grid"><Stat title="کل سری‌های ثبت‌شده" value={stats.total} sub="تمام محصولات و سری‌ها" icon={<Boxes/>} tone="blue"/><Stat title="منقضی‌شده" value={stats.expired} sub="نیازمند بررسی فوری" icon={<AlertCircle/>} tone="red"/><Stat title="انقضا تا ۷ روز" value={stats.urgent} sub="اقدام در اولویت" icon={<AlertTriangle/>} tone="orange"/><Stat title="انقضا تا ۳۰ روز" value={stats.soon} sub="نیازمند پیگیری" icon={<Clock3/>} tone="yellow"/></div>
        <div className="dashboard-grid"><section className="panel expiry-panel"><div className="panel-head"><div><h2>نیازمند رسیدگی</h2><p>سری‌هایی که زودتر منقضی می‌شوند</p></div><button className="link-btn" onClick={()=>{setFilter('all');setPage('products')}}>مشاهده همه <ArrowUpRight size={15}/></button></div><ProductTable products={[...products].sort((a,b)=>a.expiry_date.localeCompare(b.expiry_date)).slice(0,5)} onEdit={openEdit} onDelete={role==='manager'?deleteProduct:null}/></section>
        <section className="panel summary-panel"><div className="panel-head"><div><h2>وضعیت کلی</h2><p>توزیع سری‌ها بر اساس تاریخ انقضا</p></div><Activity size={19} className="muted"/></div><div className="donut-wrap"><div className="donut" style={{background:`conic-gradient(#d84c55 0 ${stats.total?stats.expired/stats.total*100:0}%, #e89a42 0 ${stats.total?(stats.expired+stats.urgent)/stats.total*100:0}%, #e8bd51 0 ${stats.total?(stats.expired+stats.urgent+stats.soon)/stats.total*100:0}%, #2f9b78 0 100%)`}}><div><b>{stats.total}</b><span>سری محصول</span></div></div></div><div className="legend"><Legend color="#d84c55" label="منقضی‌شده" value={stats.expired}/><Legend color="#e89a42" label="تا ۷ روز" value={stats.urgent}/><Legend color="#e8bd51" label="تا ۳۰ روز" value={stats.soon}/><Legend color="#2f9b78" label="معتبر" value={stats.safe}/></div></section></div>
        <section className="panel quick-panel"><div className="panel-head"><div><h2>دسترسی سریع</h2><p>عملیات پرکاربرد سامانه</p></div></div><div className="quick-actions"><button onClick={openNew}><span className="quick-icon green"><Plus/></span><b>ثبت محصول و سری جدید</b><small>افزودن محصول یا تاریخ انقضای جدید</small><ChevronLeft/></button><button onClick={()=>{setPage('products');setFilter('all')}}><span className="quick-icon blue"><Search/></span><b>جست‌وجوی محصولات</b><small>بررسی نام، برند یا بارکد</small><ChevronLeft/></button><button onClick={()=>{setPage('products');setFilter('expired')}}><span className="quick-icon red"><AlertCircle/></span><b>محصولات منقضی‌شده</b><small>مشاهده موارد نیازمند اقدام</small><ChevronLeft/></button></div></section>
      </>:<><div className="page-heading"><div><div className="eyebrow">INVENTORY</div><h1>محصولات و سری‌های انقضا</h1><p>هر ردیف نشان‌دهنده یک سری با تعداد و تاریخ انقضای مستقل است.</p></div><button className="primary" onClick={openNew}><Plus size={18}/>ثبت سری جدید</button></div><section className="panel product-list-panel"><div className="list-toolbar"><div className="search-box"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="جست‌وجوی نام، برند یا بارکد..."/><kbd>⌘ K</kbd></div><div className="filter-wrap"><SlidersHorizontal size={17}/><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">همه وضعیت‌ها</option><option value="expired">منقضی‌شده</option><option value="urgent">تا ۷ روز</option><option value="soon">تا ۳۰ روز</option><option value="safe">معتبر</option></select><ChevronDown size={15}/></div></div><ProductTable products={visible} onEdit={openEdit} onDelete={role==='manager'?deleteProduct:null}/><div className="table-footer">نمایش {visible.length} سری از {products.length} سری ثبت‌شده</div></section></>}
      <footer className="footer"><span>© 2026 Expiry Manager</span><span>سامانه مدیریت تاریخ انقضای محصولات</span></footer></div></main>
    {modal&&<div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setModal(false)}><div className="modal"><div className="modal-head"><div><span className="eyebrow">PRODUCT BATCH</span><h2>{editing?'ویرایش سری محصول':'ثبت محصول / سری جدید'}</h2><p>اطلاعات محصول و یک تاریخ انقضای مشخص را وارد کنید.</p></div><button className="icon-btn" onClick={()=>setModal(false)}><X/></button></div><form onSubmit={saveProduct} className="product-form"><div className="form-grid"><div className="field span-2"><label>نام محصول <em>*</em></label><input autoFocus value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="مثلاً شیر کم‌چرب ۱ لیتری" required={role==='manager'||!!editing}/></div><div className="field"><label>برند</label><input value={form.brand} onChange={e=>setForm({...form,brand:e.target.value})} placeholder="نام برند"/></div><div className="field"><label>دسته‌بندی</label><input value={form.category} onChange={e=>setForm({...form,category:e.target.value})} placeholder="مثلاً لبنیات"/></div><div className="field span-2"><label>بارکد</label><div className="barcode-input"><input value={form.barcode} onChange={e=>setForm({...form,barcode:e.target.value})} placeholder="شماره بارکد محصول"/><button type="button" className="scan-btn" onClick={startScan}><ScanLine size={17}/>اسکن</button></div></div><div className="field"><label>تعداد این سری <em>*</em></label><input type="number" min="1" value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})} placeholder="مثلاً ۱۲" required/></div><div className="field"><label>تاریخ انقضا <em>*</em></label><input type="date" value={form.expiry_date} onChange={e=>setForm({...form,expiry_date:e.target.value})} required/><small>نمایش تاریخ در فهرست به تقویم شمسی تبدیل می‌شود.</small></div></div><div className="form-note"><AlertCircle size={16}/>{role==='manager'?'برای افزودن تاریخ متفاوت به همین محصول، همان بارکد را وارد و سری جدید ثبت کنید.':'برای ثبت سری جدید، بارکد محصولی را وارد کنید که قبلاً توسط مدیر تعریف شده است.'}</div><div className="modal-actions"><button type="button" className="outline-btn" onClick={()=>setModal(false)}>انصراف</button><button type="submit" className="primary"><Check size={17}/>{editing?'ذخیره تغییرات':'ثبت اطلاعات'}</button></div></form></div></div>}
    {scanOpen&&<div className="modal-backdrop"><div className="modal scan-modal"><div className="modal-head"><div><h2>اسکن بارکد محصول</h2><p>بارکد را مقابل دوربین قرار دهید.</p></div><button className="icon-btn" onClick={()=>{setScanOpen(false);try{scannerRef.current?.reset()}catch{}}}><X/></button></div><video ref={videoRef} className="scanner-video"/><div className="scan-help"><Barcode/>دوربین را روی بارکد ثابت نگه دارید.</div></div></div>}
  </div>
}
function Stat({title,value,sub,icon,tone}){return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div className="stat-copy"><span>{title}</span><b>{value.toLocaleString('fa-IR')}</b><small>{sub}</small></div><div className="stat-corner"><ArrowUpRight size={16}/></div></div>}
function Legend({color,label,value}){return <div className="legend-row"><i style={{background:color}}/><span>{label}</span><b>{value.toLocaleString('fa-IR')}</b></div>}
function ProductTable({products,onEdit,onDelete}){return <div className="table-scroll"><table><thead><tr><th>نام محصول</th><th>بارکد</th><th>تعداد</th><th>تاریخ انقضا</th><th>وضعیت</th><th>ثبت‌کننده</th><th></th></tr></thead><tbody>{products.length?products.map(p=>{const s=statusOf(p.expiry_date);const n=daysLeft(p.expiry_date);return <tr key={p.batch_id||p.id}><td><div className="product-cell"><div className="product-thumb"><Package size={18}/></div><div><b>{p.name}</b><small>{p.brand||p.category||'بدون دسته‌بندی'}</small></div></div></td><td className="code-cell">{p.barcode||'—'}</td><td className="qty-cell">{p.quantity?.toLocaleString('fa-IR')} عدد</td><td className="date-cell">{faDate(p.expiry_date)}</td><td><span className={`status-pill ${s}`}><i/>{statusLabel[s]}</span></td><td className="creator-cell">{p.created_by_name||'—'}</td><td><div className="row-actions"><button title="ویرایش" onClick={()=>onEdit(p)}><Edit3 size={15}/></button>{onDelete&&<button title="حذف سری" onClick={()=>onDelete(p)}><Trash2 size={15}/></button>}</div></td></tr>}) : <tr><td colSpan="7"><div className="empty-state"><Package size={28}/><b>موردی پیدا نشد</b><span>فیلتر یا عبارت جست‌وجو را تغییر دهید.</span></div></td></tr>}</tbody></table></div>}
