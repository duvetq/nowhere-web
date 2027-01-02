'use client';
import { useState } from 'react';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Claims, Import } from './Import';

let client: SupabaseClient;
const db = () => client ??= createClient('https://oqmdnmmsnzocaegconvh.supabase.co', 'sb_publishable_S9MgryAktSa7Bfj8CGkK8A_moSEksdu');
const tabs = ['📊 Overview', '🏪 Businesses', '🗂️ Categories', '🚩 Reports', '📅 Bookings', '📥 Import', '🙋 Claims', '🛡️ Safety'];
type Row = Record<string, any>;

function Photos({ id }: { id: string }) {
  const [urls, setUrls] = useState<string[]>();
  async function show() {
    const bucket = db().storage.from('shop-photos');
    const { data } = await bucket.list(id);
    setUrls((data ?? []).map(f => bucket.getPublicUrl(`${id}/${f.name}`).data.publicUrl));
  }
  if (!urls) return <button onClick={show}>Show photos</button>;
  return <div>{urls.length === 0 ? 'No photos' : urls.map(u => <a key={u} href={u} target="_blank"><img src={u} alt="Shop photo" width={140} style={{ borderRadius: 12, marginRight: 8 }} /></a>)}</div>;
}

function Safety() {
  const [list, setList] = useState<any[]>();
  const load = async () => setList((await db().from('content_reports').select('id,kind,detail,created_at,business_id,businesses(name)').eq('resolved', false).order('id')).data ?? []);
  return <div><button onClick={load}>Show open reports</button>{list?.length === 0 && <p>No open reports.</p>}
    {list?.map(r => <div className="card row" key={r.id}><div><b>{r.businesses?.name} · {r.kind}</b><small>{r.detail}</small></div>
      {r.kind === 'photo' && <button className="danger" onClick={async () => { if (confirm('Delete this photo?')) { await db().storage.from('shop-photos').remove([`${r.business_id}/${r.detail}`]); alert('Photo removed'); } }}>Delete photo</button>}
      <button onClick={async () => { await db().from('content_reports').update({ resolved: true }).eq('id', r.id); await load(); }}>Resolved</button></div>)}</div>;
}

export default function Page() {
  const [data, setData] = useState<{ stats: Row; shops: Row[]; cats: Row[]; reports: Row[]; bookings: Row[] }>();
  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Row | null>(null);
  const [error, setError] = useState('');

  async function load() {
    const s = db();
    const all = await Promise.all([
      s.rpc('admin_stats'),
      s.from('businesses').select('id,name,category_id,phone,address,description,verification_status,suspended,availability(status,expires_at),business_private(owner_name,cr_number)').order('name').limit(1000),
      s.from('categories').select('*').order('id'),
      s.from('reports').select('id,created_at,resolved,businesses(name)').order('created_at', { ascending: false }).limit(200),
      s.from('bookings').select('id,status,requested_for,customer_phone,businesses(name)').order('created_at', { ascending: false }).limit(200),
    ]);
    const failed = all.find(r => r.error);
    if (failed) return setError(failed.error!.message);
    const [stats, shops, cats, reports, bookings] = all.map(r => r.data as any);
    setError(''); setData({ stats, shops, cats, reports, bookings });
  }
  async function act(job: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await job;
    if (error) setError(error.message); else await load();
  }
  async function signIn(f: FormData) {
    await act(db().auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('password')) }));
  }
  const alert = error && <p role="alert" className="error">{error}</p>;
  if (!data) return <main className="card login"><h1>Admin sign in</h1>{alert}
    <form action={signIn}><input name="email" type="email" placeholder="Email" required /><input name="password" type="password" placeholder="Password" required /><button className="primary">Sign in</button></form></main>;

  const match = (name?: string) => (name ?? '').toLowerCase().includes(query.toLowerCase());
  const live = (b: Row) => { const a = [b.availability].flat()[0]; return a && new Date(a.expires_at) > new Date() ? a.status : 'UNCONFIRMED'; };
  const set = (b: Row, status: string, suspended: boolean) => {
    if (confirm(`Change ${b.name}?`)) act(db().rpc('admin_set_business', { b: b.id, new_status: status, is_suspended: suspended }));
  };
  const addCategory = (f: FormData) => act(db().from('categories').upsert({ ...Object.fromEntries(['id', 'name_en', 'name_ar', 'name_hi', 'name_ur', 'icon', 'color'].map(k => [k, String(f.get(k)).trim()])), expiry_minutes: Number(f.get('expiry_minutes')) }));

  return <div className="console">
    <nav>{tabs.map((t, i) => <button key={t} className={tab === i ? 'primary' : ''} onClick={() => setTab(i)}>{t}</button>)}
      <button onClick={load}>↻ Refresh</button>
      <button onClick={async () => { await db().auth.signOut(); setData(undefined); }}>Sign out</button></nav>
    <main>{alert}<h1>{tabs[tab]}</h1>
      {tab === 0 && <div className="grid">{Object.entries(data.stats).map(([k, v]) => <div className="card stat" key={k}><b>{String(v)}</b>{k}</div>)}</div>}
      {(tab === 1 || tab === 3 || tab === 4) && <input placeholder="Search by business name" value={query} onChange={e => setQuery(e.target.value)} />}
      {tab === 1 && data.shops.filter(b => match(b.name)).map(b => <div className="card row" key={b.id}>
        <div><b>{b.name}</b><small>{b.category_id} · {b.phone ?? 'no phone'}</small><details><summary>View details</summary><small>Owner: {[b.business_private].flat()[0]?.owner_name ?? 'not given'}</small><small>CR number: {[b.business_private].flat()[0]?.cr_number ?? 'not given'}</small><small>Phone: {b.phone ?? 'not given'}</small><small>Address: {b.address ?? 'not given'}</small><small>{b.description}</small><Photos id={b.id} /></details></div>
        <span className={'tag ' + b.verification_status}>{b.suspended ? 'SUSPENDED' : b.verification_status}</span><span className={'tag ' + live(b)}>{live(b)}</span>
        <div>{b.verification_status !== 'VERIFIED' && <button onClick={() => set(b, 'VERIFIED', b.suspended)}>Approve</button>}
          {b.verification_status !== 'REJECTED' && <button onClick={() => set(b, 'REJECTED', b.suspended)}>Reject</button>}
          <button className="danger" onClick={() => set(b, b.verification_status, !b.suspended)}>{b.suspended ? 'Restore' : 'Suspend'}</button></div></div>)}
      {tab === 2 && <>
        <form className="card" action={addCategory} key={editing?.id ?? 'new'}><h3>{editing ? `Edit ${editing.name_en}` : 'Add a category'}</h3>
          <input name="id" defaultValue={editing?.id} readOnly={!!editing} placeholder="Short code, e.g. pets" pattern="[a-z0-9_]{2,30}" required />
          <input name="name_en" defaultValue={editing?.name_en} placeholder="English name" required /><input name="name_ar" defaultValue={editing?.name_ar} placeholder="Arabic name" dir="rtl" required />
          <input name="name_hi" defaultValue={editing?.name_hi} placeholder="Hindi name" required /><input name="name_ur" defaultValue={editing?.name_ur} placeholder="Urdu name" dir="rtl" required />
          <label>Status expires after (minutes) <input name="expiry_minutes" type="number" min="5" max="1440" defaultValue={editing?.expiry_minutes ?? 30} required /></label>
          <input name="icon" placeholder="Icon (emoji)" defaultValue={editing?.icon ?? '📍'} maxLength={8} required />
          <label>Colour <input name="color" type="color" defaultValue={editing?.color ?? '#e0e7ff'} /></label>
          <button className="primary">Save category</button>{editing && <button type="button" onClick={() => setEditing(null)}>Cancel</button>}</form>
        {data.cats.map(c => <div className="card row" key={c.id}><div><b>{c.icon} {c.name_en}</b><small>{c.id} · {c.name_ar} · {c.name_hi} · {c.name_ur}</small></div>
          <span className="tag">{c.expiry_minutes} min</span>
          <button onClick={() => { setEditing(c); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>✏️ Edit</button>
          <button onClick={() => act(db().from('categories').update({ hidden: !c.hidden }).eq('id', c.id))}>{c.hidden ? '🙈 Hidden · Show' : '👁️ Shown · Hide'}</button>
          <button className="danger" onClick={() => confirm(`Delete ${c.name_en}?`) && act(db().from('categories').delete().eq('id', c.id))}>Delete</button></div>)}</>}
      {tab === 3 && data.reports.filter(r => match(r.businesses?.name)).map(r => <div className="card row" key={r.id}>
        <div><b>{r.businesses?.name}</b><small>Reported not open · {new Date(r.created_at).toLocaleString()}</small></div>
        {r.resolved ? <span className="tag VERIFIED">Resolved</span> : <button onClick={() => act(db().from('reports').update({ resolved: true }).eq('id', r.id))}>Mark resolved</button>}</div>)}
      {tab === 4 && data.bookings.filter(b => match(b.businesses?.name)).map(b => <div className="card row" key={b.id}>
        <div><b>{b.businesses?.name}</b><small>{b.customer_phone ?? 'no phone'} · {new Date(b.requested_for).toLocaleString()}</small></div><span className="tag">{b.status}</span></div>)}
      {((tab === 3 && !data.reports.length) || (tab === 4 && !data.bookings.length)) && <p>Nothing here yet.</p>}
      {tab === 5 && <Import db={db()} done={load} />}
      {tab === 6 && <Claims db={db()} done={load} />}
      {tab === 7 && <Safety />}
    </main></div>;
}
