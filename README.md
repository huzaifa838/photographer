# Stillframe

Stillframe is a public photography community built with Next.js App Router, TypeScript, Tailwind CSS, Firebase Authentication and Firestore, Cloudinary, and Upstash Redis. Photographers manage their own profiles and submissions; administrators review new photographs before publication.

## Requirements

- Node.js 24.12 or newer
- A Firebase project with Email/Password and Google authentication and Firestore enabled
- A Cloudinary account that supports authenticated image delivery
- An Upstash Redis database for production rate limits

## Local setup

1. Copy `.env.example` to `.env.local` and fill the values from the Firebase, Cloudinary, and Upstash consoles. Keep the Firebase Admin private key and Cloudinary API secret server-only.
2. In Firebase Authentication, enable Email/Password and Google sign-in, configure verification and password-reset emails, and add the production domain plus both `localhost` and `127.0.0.1` to **Authentication → Settings → Authorized domains** for local development.
3. Configure a **signed** Cloudinary upload preset to accept JPEG, PNG, and WebP files, limit uploads to 20 MB and 10,000 px in either dimension, and avoid transformations that change uploaded dimensions. Uploads use the `authenticated` delivery type so private photographs are never placed on public delivery URLs.
4. Deploy Firestore rules and indexes:

   ```sh
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```

5. Start the app:

   ```sh
   npm install
   npm run dev
   ```

If service credentials are missing, the public gallery shows a setup notice and account/upload operations return explicit configuration errors; the application does not simulate authentication or uploads.

## Environment variables

See `.env.example`. `NEXT_PUBLIC_FIREBASE_*` contains Firebase’s browser app configuration and is intentionally public. `FIREBASE_ADMIN_*`, `CLOUDINARY_API_SECRET`, `UPSTASH_REDIS_REST_TOKEN`, and all other server credentials must never use a `NEXT_PUBLIC_` prefix. Set production values as encrypted Vercel environment variables and set `NEXT_PUBLIC_SITE_URL` to the canonical HTTPS origin.

Profile creation is idempotent and does not depend on Upstash. Profile edits, uploads, reports, and cleanup fail closed when rate limiting is unavailable. Configure the Cloudinary preset and account for authenticated delivery before allowing uploads. Private photograph bytes are streamed by a same-origin API route only after verifying the owner’s HttpOnly Firebase session cookie; private originals and transformed variants are not delivered from public Cloudinary URLs.

## Administration and review

New uploads are saved as `status: "pending"` and `visibility: "private"`. Only server-side Firebase Admin operations can approve (`published`/`public`) or reject (`rejected`/`private`) them. API authorization uses the verified Firebase ID token's `admin: true` custom claim; normal registrations receive no admin claim.

Bootstrap the first administrator once from a trusted machine with the existing Firebase Admin environment variables:

```sh
npm run bootstrap:admin -- admin@example.com
```

The target Firebase account must already exist and have a verified email. The script writes a one-time `system/adminBootstrap` marker, preserves other custom claims, and refuses a different account or a second completed bootstrap. It does not expose a public bootstrap endpoint. After bootstrapping, sign out and back in (or force-refresh the Firebase ID token) before visiting `/admin`.

The admin studio has paginated moderation queues and a paginated, read-only user directory. The overview's user count is based on `users/{uid}` profile documents. Rejection reasons are visible only to the uploader and administrators.

Before deploying the new status-filtered queries, deploy indexes and run the additive migration. It preserves all existing fields and visibility; legacy photographs without a status are marked `published` so existing public galleries remain available:

```sh
npx firebase-tools deploy --only firestore:indexes
npm run migrate:photo-status
npm run migrate:photo-status -- --apply
npx firebase-tools deploy --only firestore:rules,firestore:indexes
```

The first migration command is a dry run. The script reports only counts, updates at most 400 documents per batch, and never deletes photo or user data. Wait for the Firestore indexes to show **Enabled** in Firebase Console → Firestore Database → Indexes before deploying the application version that uses them.

## Data and access model

- `users/{uid}` holds a user’s profile and private account email. Client writes are denied; profile changes and unique username reservation run in a server-side Firestore transaction.
- `usernames/{username}` reserves a normalized username.
- `photos/{slug}` holds validated metadata, owner ID, visibility, status, and authenticated Cloudinary public ID. New records stay pending/private until an administrator approves them. Public reads require both `status == "published"` and `visibility == "public"`; owners can read their own pending or rejected entries.
- `likes/{photoId_uid}` allows an authenticated user to create or remove only their own like.
- `comments/{commentId}` and `reports/{reportId}` have strict owner/content checks; reports are stored privately and are not exposed through a public moderation dashboard.

The deployed rules are in `firestore.rules`; required query indexes are in `firestore.indexes.json`. These indexes cover public gallery, photographer, cursor-paginated owner studio, and moderation queue queries. Firebase Admin is only used by trusted server routes and trusted CLI scripts.

## Validation and deployment

```sh
npm run typecheck
npm run lint
npm run build
```

Deploy to Vercel with Node.js 24 and all production environment variables set. Before launch, test registration, verification, password reset, username conflicts, user-owned edits/deletion, pending/rejected visibility, admin-only moderation, Cloudinary preset enforcement, rate limiting, and Firestore rules in a non-production project.

The privacy, terms, and copyright pages are launch templates, not legal advice. Customize them with a monitored contact address and jurisdiction-specific review. Configure Google Search Console with the production domain and submit `/sitemap.xml`; inclusion in a sitemap does not guarantee crawling or indexing.
# photographer
