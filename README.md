# KKB Snap

KKB Snap is an Expo React Native MVP for splitting itemized dining receipts. Hosts authenticate by email OTP, scan a receipt, invite friends, lock claims, and confirm wallet payments. Guests join with only an invite code and display name.

## Run Locally

```bash
npm install
npm run start
```

The app runs in demo mode until Supabase environment variables are set. In demo mode, use OTP `123456`.

## Environment

Copy `.env.example` to `.env` and fill:

```bash
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
```

Mindee credentials are Supabase Edge Function secrets only. Do not put them in the Expo `.env` file.

## Supabase

1. Create a Supabase project and enable anonymous auth.
2. Enable manual identity linking so guests can upgrade to email accounts without losing history.
3. Configure the email template to include `{{ .Token }}` for six-digit OTP login.
4. Apply both migrations in `supabase/migrations`.
5. Deploy `supabase/functions/parse-receipt`.
6. Set Edge Function secrets:

```bash
npx supabase functions deploy parse-receipt --project-ref <project-ref>
npx supabase secrets set MINDEE_API_KEY=<mindee-api-key> --project-ref <project-ref>
npx supabase secrets set MINDEE_MODEL_ID=<mindee-receipt-model-id> --project-ref <project-ref>
```

For local previews without a Mindee key, receipt OCR falls back to the demo receipt so the scan/review flow remains usable.

## Scripts

```bash
npm run typecheck
npm run test
npm run android
npm run ios
npm run web
```
