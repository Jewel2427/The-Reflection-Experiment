// Sign-in settings for the browser: the Supabase project URL and its PUBLIC (anon) key.
// The anon key is designed to be used in browsers: what each person can read or change is
// locked down by Row Level Security in Supabase (see README, "Accounts"). Keeping both values
// in Netlify's environment variables keeps them out of the public GitHub repo.
//
//   SUPABASE_URL       e.g. https://abcd1234.supabase.co
//   SUPABASE_PUBLISHABLE_KEY  Supabase > Project Settings > API Keys > Publishable key (sb_publishable_...)
//   (SUPABASE_ANON_KEY, the older "anon public" key, also works)
//
// Never put a secret key (sb_secret_...) or the service_role key here: that one is secret and is not needed by this site.

export default async () => {
  const url = process.env.SUPABASE_URL || '';
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '';
  return new Response(JSON.stringify(url && key ? { url, key } : { url: '', key: '' }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' },
  });
};
