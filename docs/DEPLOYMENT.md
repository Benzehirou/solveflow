# Deployment (Vercel + Supabase)

## 1. Supabase
1. Create a project. Copy the URL, anon key and service-role key (Project Settings → API).
2. Apply `supabase/migrations/*.sql` in order (`supabase link --project-ref … && supabase db push`, or the SQL editor).
   This creates tables, RLS policies, triggers, the private `evidence` and `branding` buckets, plans and 16 system templates.
3. Auth → URL configuration: Site URL = your production URL; add redirect URLs `https://YOUR_DOMAIN/auth/callback` and `https://YOUR_DOMAIN/auth/confirm` (plus `http://localhost:3000/...` for development).
4. Auth → Email: keep "Confirm email" on. For production, configure custom SMTP so verification and reset emails come from your domain.
5. Optional Google sign-in: Auth → Providers → Google, add the OAuth client from Google Cloud (authorized redirect = the Supabase callback URL shown there). Then set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`.
6. Make your account platform admin: `update profiles set is_platform_admin = true where email = '…';`
7. Optional: `supabase test db` runs `tests/sql/*.test.sql` against a local stack.

## 2. OpenAI
Create an API key with access to the model you configure (default `gpt-5-mini`, changeable in Admin → Settings → ai). Set `OPENAI_API_KEY`.

## 3. Stripe (optional)
1. Create Products/Prices for Professional and Business (monthly).
2. Admin → Plans: paste each `price_…` ID.
3. Add a webhook endpoint `https://YOUR_DOMAIN/api/stripe/webhook` for `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. Set `STRIPE_WEBHOOK_SECRET`.
4. Enable the customer portal in Stripe settings.

## 4. Resend (optional)
Verify your sending domain, create an API key, set `RESEND_API_KEY` and `EMAIL_FROM`.

## 5. Vercel
1. Import the repository. Framework preset: Next.js. Install command: `npm install --legacy-peer-deps`.
2. Add every variable from `.env.example` for Production (and Preview if you use a separate Supabase project for previews).
3. Set `NEXT_PUBLIC_APP_URL` to the production URL.
4. Deploy. Report exports and uploads use up to 60 s (`maxDuration`), which needs a plan that allows it.

## Post-deploy checks
- `/` loads; `/app` redirects to `/login` when signed out.
- Register → verification email → sign in → create a project → Stage I AI reply.
- Upload a PDF in Stage II and download it again.
- Create a report, export PDF and DOCX, open a share link in a private window, then disable it.
- Stripe test-mode checkout updates the plan on Settings → Subscription.
