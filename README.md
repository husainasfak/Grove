# Grove

Collaborative notes: nested folders, BlockNote editor (`/` menu, `[[wiki links]]`), backlinks + graph view, live cursors, email invites, PDF/Markdown export, Ctrl/Cmd+K search, drag-to-move, stars, trash (30 days), tags, page icons, marker highlights, inline comments, @mentions (inbox + email), version history, public read-only links (`/p/<token>`). UI is shadcn/ui, mobile responsive.

Auth: better-auth + Google (same setup as law-blog). Stack: Next.js 16, React 19, TypeScript, Tailwind 4, MongoDB, BlockNote + Yjs + Hocuspocus, Resend, Motion.

```bash
pnpm install
pnpm dev      # starts dev MongoDB (.data/), collab server (:1234) and Next (:3000)
pnpm smoke    # end-to-end API + realtime test against a running dev
```

`.env.local`: set `MONGODB_URI` (Atlas/local) for real use, `RESEND_API_KEY` + `RESEND_FROM` (a verified domain) to email invites.
Without a Resend key the invite link is copied to your clipboard and logged. Production: `pnpm build && pnpm start` (runs web + collab).
The collab server authenticates via the session cookie, so serve it from the same site (e.g. `wss://collab.yourdomain.com` with a shared parent-domain cookie).

Runs on **http://localhost:3000**. Google sign-in redirect URI: `http://localhost:3000/api/auth/callback/google`.
If you see a "You're offline" page, another local project (law-blog) registered a service worker on localhost:3000: DevTools → Application → Service Workers → Unregister.
`AUTH_TEST_LOGIN=1` only enables a hidden email/password API for `pnpm smoke`; never set it in production.
