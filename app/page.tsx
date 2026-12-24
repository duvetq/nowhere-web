'use client';
import { useState } from 'react';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

type Business = { id: string; name: string; category_id: string; verification_status: string; suspended: boolean };
let client: SupabaseClient;
const db = () => client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://oqmdnmmsnzocaegconvh.supabase.co', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? 'sb_publishable_S9MgryAktSa7Bfj8CGkK8A_moSEksdu');

export default function Page() {
  const [rows, setRows] = useState<Business[] | null>(null);
  const [error, setError] = useState('');
  const [live, setLive] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');

  async function load() {
    const { data, error } = await db().from('businesses').select('id,name,category_id,verification_status,suspended').order('name').limit(1000);
    if (error) return setError(error.message);
    const a = await db().from('availability').select('business_id,status,expires_at');
    if (a.error) return setError(a.error.message);
    setLive(Object.fromEntries(a.data.map(x => [x.business_id, new Date(x.expires_at) > new Date() ? x.status : 'UNCONFIRMED'])));
    setError('');
    setRows(data);
  }
  async function signIn(f: FormData) {
    setError('');
    const { error } = await db().auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('password')) });
    if (error) setError(error.message); else await load();
  }
  async function set(b: Business, status: string, suspended: boolean) {
    const { error } = await db().rpc('admin_set_business', { b: b.id, new_status: status, is_suspended: suspended });
    if (error) setError(error.message); else await load();
  }
  const status = (b: Business) => live[b.id] ?? 'UNCONFIRMED';
  const tests: Record<string, (b: Business) => boolean> = {
    ALL: () => true,
    PENDING: b => b.verification_status === 'PENDING',
    VERIFIED: b => b.verification_status === 'VERIFIED',
    SUSPENDED: b => b.suspended,
    'AVAILABLE NOW': b => status(b) === 'AVAILABLE' && b.verification_status === 'VERIFIED' && !b.suspended,
  };
  const card = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 16 };

  function Dashboard() {
    const shown = rows!.filter(b => tests[filter](b) && b.name.toLowerCase().includes(query.toLowerCase()));
    return <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
        {Object.entries(tests).map(([k, t]) => <button key={k} onClick={() => setFilter(k)}
          style={{ ...card, cursor: 'pointer', borderColor: filter === k ? '#16A34A' : '#e2e8f0' }}>
          <b style={{ fontSize: 28 }}>{rows!.filter(t).length}</b><br />{k}</button>)}
      </div>
      <p><button onClick={load}>Refresh</button></p>
      {shown.length === 0 && <p>No businesses match.</p>}
      {shown.map(b => <div key={b.id} style={{ ...card, marginBottom: 8 }}>
        <b>{b.name}</b> · {b.category_id} · {b.verification_status}{b.suspended && ' · SUSPENDED'} · Live: {status(b)}<br />
        <button onClick={() => set(b, 'VERIFIED', b.suspended)}>Approve</button>{' '}
        <button onClick={() => set(b, 'REJECTED', b.suspended)}>Reject</button>{' '}
        <button onClick={() => set(b, b.verification_status, !b.suspended)}>{b.suspended ? 'Restore' : 'Suspend'}</button>
      </div>)}
    </>;
  }

  return <main>
    <h1>NOWHERE Admin</h1>
    {rows && <input aria-label="Search" placeholder="Search business name" value={query} onChange={e => setQuery(e.target.value)} style={{ width: '100%', padding: 10, marginBottom: 12 }} />}
    {error && <p role="alert" style={{ color: '#b91c1c' }}>{error}</p>}
    {!rows ? <form action={signIn}>
      <input name="email" type="email" placeholder="Email" required /> <input name="password" type="password" placeholder="Password" required /> <button>Sign in</button>
    </form> : Dashboard()}
  </main>;
}
