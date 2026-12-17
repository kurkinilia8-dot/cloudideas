// Publishable key предназначен для браузера. Secret/service_role key здесь не используется.
window.SUPABASE_URL = 'https://gtssulmdjsiqqlvrqzgn.supabase.co';
window.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_347L_SsuYtqYbcrMoXihUA_L1pSMdJB';

window.supabaseClient = window.supabase.createClient(
  window.SUPABASE_URL,
  window.SUPABASE_PUBLISHABLE_KEY
);
