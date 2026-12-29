'use client';
import { useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';

function parse(text: string) {
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1)!.push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1)!.push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1)!.push(cell);
  const [head, ...body] = rows.filter(r => r.some(x => x.trim()));
  return body.map(r => Object.fromEntries((head ?? []).map((k, i) => [k.replace('\uFEFF', '').trim().toLowerCase(), (r[i] ?? '').trim()])));
}

export function Import({ db, done }: { db: SupabaseClient; done: () => void }) {
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [ok, setOk] = useState(false);
  const [note, setNote] = useState('');
  async function send() {
    const { data, error } = await db.rpc('import_listings', { rows });
    if (error) return setNote(error.message);
    setNote(`Added ${data.added}. ${data.skipped.join(' | ')}`); setRows([]); done();
  }
  return <div className="card">
    <p>CSV columns: <code>name,category,lat,lng,phone,address,source</code>. Use the category short code, and <b>own</b> or <b>osm</b> as source. Up to 500 rows.</p>
    <p>OpenStreetMap data must be credited: © OpenStreetMap contributors. Do not upload Google Maps data.</p>
    <input type="file" accept=".csv" onChange={async e => { const f = e.target.files?.[0]; if (f) { setRows(parse(await f.text())); setNote(''); } }} />
    <p><label><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} /> I collected this data myself or it comes from OpenStreetMap.</label></p>
    <button className="primary" disabled={!ok || !rows.length} onClick={send}>Import {rows.length} listings</button>
    <p role="status">{note}</p></div>;
}

export function Claims({ db, done }: { db: SupabaseClient; done: () => void }) {
  const [list, setList] = useState<any[]>();
  const [note, setNote] = useState('');
  async function load() {
    const { data, error } = await db.from('claims').select('id,phone,created_at,businesses(name)').eq('status', 'PENDING').order('id');
    if (error) setNote(error.message); else setList(data);
  }
  async function decide(id: number, approve: boolean) {
    if (approve && !confirm('Have you verified by phone or documents that this person owns the shop?')) return;
    const { error } = await db.rpc('decide_claim', { c: id, approve });
    setNote(error?.message ?? ''); await load(); done();
  }
  return <div><button onClick={load}>Show waiting claims</button><p role="status">{note}</p>
    {list?.length === 0 && <p>No claims waiting.</p>}
    {list?.map(c => <div className="card row" key={c.id}><div><b>{c.businesses?.name}</b><small>{c.phone} · {new Date(c.created_at).toLocaleString()}</small></div>
      <button onClick={() => decide(c.id, true)}>Approve</button><button className="danger" onClick={() => decide(c.id, false)}>Reject</button></div>)}</div>;
}
