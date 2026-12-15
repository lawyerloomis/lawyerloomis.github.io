// Website settings. None of these are secret: the Supabase public key is meant to be in web pages,
// and the database's security rules (supabase-setup.sql) decide what it can do.

// From Supabase: Project Settings > API (or the Connect button). While this is null the site shows only
// its built-in text, the contact form emails a copy only, and the admin portal offers a demo mode.
export const supabaseConfig = {
  url: 'https://mwuxyixujdnpdzuixlnx.supabase.co',
  key: 'sb_publishable_Mb9tI_o9V2cZDKliQzHY_g_2fzAp9zi'
};

/* Once filled in it looks like:
export const supabaseConfig = {
  url: 'https://abcdefghijklmno.supabase.co',
  key: 'sb_publishable_...'
};
*/

// Every contact-form message is also emailed here (through FormSubmit.co).
// The first message sends this address an "Activate Form" email; click it once and copies arrive from then on.
// Set to '' to turn email copies off.
export const emailCopyTo = 'bonnie@lawyerloomis.com';
