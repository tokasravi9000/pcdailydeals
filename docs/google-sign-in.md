# Setting up "Continue with Google"

The Google button only appears when `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are set.
You need one OAuth client from Google Cloud. It's free and takes about 10 minutes.

## 1. Create a project

1. Open <https://console.cloud.google.com/> and sign in with the Google account that should own the app.
2. Top bar → project picker → **New project** → name it `PCdailydeals` → **Create**.

## 2. Configure the consent screen

1. Menu → **APIs & Services → OAuth consent screen** (newer consoles call this **Google Auth Platform → Branding**).
2. User type: **External**.
3. Fill in:
   - App name: `PCdailydeals`
   - User support e-mail: your e-mail
   - App logo: optional (adding one means Google has to verify the app)
   - App domain / homepage: `https://pcdailydeals.com`
   - Privacy policy: `https://pcdailydeals.com/privacy` (the page arrives in phase 8)
   - Authorized domain: `pcdailydeals.com`
   - Developer contact: your e-mail
4. Scopes: add `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`. These are the
   "non-sensitive" scopes, so no Google review is needed.
5. While testing, the app is in **Testing** mode and only the accounts you add as **Test users** can sign
   in. Click **Publish app** when you go live.

## 3. Create the OAuth client

1. **APIs & Services → Credentials → Create credentials → OAuth client ID**.
2. Application type: **Web application**, name `PCdailydeals web`.
3. **Authorized JavaScript origins**
   - `http://localhost:3000`
   - `https://pcdailydeals.com`
4. **Authorized redirect URIs** (must match exactly)
   - `http://localhost:3000/api/auth/callback/google`
   - `https://pcdailydeals.com/api/auth/callback/google`
5. **Create**, then copy the **Client ID** and **Client secret**.

## 4. Add them to `.env`

```env
AUTH_GOOGLE_ID="1234567890-abc.apps.googleusercontent.com"
AUTH_GOOGLE_SECRET="GOCSPX-..."
```

Restart `npm run dev`. The **Continue with Google** button now shows on `/login` and `/register`.

## How accounts are linked

- **New Google user:** an account is created, and the e-mail counts as verified.
- **Google e-mail matches an existing account:** Google is linked to that account, so the person can then
  log in either way.
- **The existing account never confirmed its e-mail:** its password is removed and all its sessions end.
  This stops someone from registering *your* address with *their* password before you ever sign in. The
  real owner can set a new password on the account page.
- **Google account without a verified e-mail:** refused.
