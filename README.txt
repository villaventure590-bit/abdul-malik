ABDUL MALIK APARTMENTS - STARTER PROJECT
Connected Supabase project:
Project ID: qtxfkgbmsrmgmxacwbwd
URL: https://qtxfkgbmsrmgmxacwbwd.supabase.co

FILES
- index.html
- css/style.css
- js/script.js
- database_setup.sql

SETUP
1. Create/open the Supabase project with the Project ID above.
2. Open SQL Editor > New query.
3. Open database_setup.sql, copy all SQL, paste into SQL Editor, and click Run.
4. Open Authentication > Users > Add user. Create the owner's email/password.
5. Copy the exact owner email.
6. In SQL Editor, run this, replacing the email:
   insert into public.admin_users(user_id)
   select id from auth.users where email = 'YOUR_OWNER_EMAIL@example.com'
   on conflict(user_id) do nothing;
7. In VS Code, keep the folder structure exactly as shown:
   Abdul-Malik-Apartments/
     index.html
     css/style.css
     js/script.js
     database_setup.sql
8. Open index.html with Live Server and sign in.

SECURITY
- Publishable key is used in js/script.js. This is intended for browser use when RLS is enabled.
- Never put a secret/service-role key or database password in HTML or JavaScript.
- Do not enter real tenant CNICs or store identity documents until a private Supabase Storage bucket and access policies have been configured and tested.
- This is an initial owner dashboard. It does not yet automatically create future monthly invoices, send scheduled WhatsApp reminders, or upload tenant documents.
- WhatsApp receipts open a prefilled message; the owner must press Send.
