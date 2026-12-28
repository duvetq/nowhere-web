'use client';
import { useEffect, useState } from 'react';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export default function Reset() {
  const [client, setClient] = useState<SupabaseClient>();
  const [note, setNote] = useState('');
  // Created in the browser so it can read the recovery link.
  useEffect(() => setClient(createClient('https://oqmdnmmsnzocaegconvh.supabase.co', 'sb_publishable_S9MgryAktSa7Bfj8CGkK8A_moSEksdu')), []);
  async function save(f: FormData) {
    const { error } = await client!.auth.updateUser({ password: String(f.get('password')) });
    setNote(!error ? 'Password changed. Sign in from the app.'
      : error.name === 'AuthSessionMissingError' ? 'This link is invalid or expired. Ask for a new one in the app.' : error.message);
  }
  return <main><h1>Choose a new password</h1>
    <form action={save}><input name="password" type="password" minLength={8} required placeholder="New password" /> <button disabled={!client}>Save</button></form>
    <p role="status">{note}</p></main>;
}
