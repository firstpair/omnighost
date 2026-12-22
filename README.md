# Omnighost

Publish and **update** Ghost CMS posts from Obsidian — on **desktop and iOS** — with multiple Ghost blogs, image upload, in-place updates (no duplicates), selective sync, bulk import, bulk delete, post scheduling, YAML metadata control, periodic/manual sync, and an editorial calendar view.

> **Fork notice.** Omnighost is a fork of [Ghost Writer Manager](https://github.com/diegoeis/ghost-writer-manager-plugin) by Diego Eis (MIT). On top of the original it adds: full **iOS / mobile** compatibility, **multiple Ghost blogs**, **image publishing** to Ghost with an opt-in cover-image trick, a **content-hash image cache** (so images aren't re-uploaded), and **per-blog id / explicit slug upsert** so re-publishing updates the existing post instead of creating a duplicate. See the [CHANGELOG](CHANGELOG.md) for details.

## Features

- 🔄 **One-way sync** from Obsidian to Ghost (keeps Ghost as your publishing platform)
- 🌐 **Multiple Ghost blogs** — configure several sites, each with its own URL, Admin API key, folder, sync toggle, and interval
- 🎯 **Selective sync** — publish each note to one blog or many blogs with its `ghost_blog` / `g_blog` property or the blog picker
- ♻️ **In-place updates, no duplicates** — re-publishing updates the same post via per-blog ids; optional adoption of an existing post by explicit slug
- 📥 **Bulk import** — import all posts from one or more Ghost blogs into their configured vault folders
- 🧹 **Bulk delete checklist** — review linked posts by blog, choose which to delete, and optionally archive local notes
- 🖼️ **Image publishing** — local images (`![](…)` and `![[…]]` embeds) are uploaded to Ghost and references rewritten to the hosted URLs
- 🎚️ **Cover-image trick** — opt in per note to make the first image the post cover and remove it from the body
- ⚡ **Content-hash image cache** — unchanged images are never re-uploaded across syncs
- 🧾 **Publication provenance** — published posts carry a reproducible SHA-256 and optional Git version, with configurable visible credit
- 📱 **Desktop and iOS** — works in the Obsidian mobile WebView (no Node `Buffer`/`FormData`; JWT signing via Web Crypto, multipart built by hand)
- 📅 **Editorial calendar** — sidebar view of all scheduled and published posts for the month
- 📝 **YAML frontmatter control** — manage all Ghost metadata directly in Obsidian
- 🕐 **Post scheduling** — schedule posts for future publication with `ghost_published_at` / `g_published_at`
- ⏰ **Periodic sync** — configurable per-blog interval sync (default: 15 minutes)
- 🔄 **Manual sync** — sync the current note or all configured blog folders on demand
- ✨ **Markdown to Lexical conversion** — full markdown support including images
- 🔒 **Paywall marker** — control the public preview line with `--members-only--`
- 🔐 **Secure credentials** — API keys stored in Obsidian's secure keychain
- 🔑 **JWT authentication** — Ghost Admin API integration (whitespace-tolerant key parsing + clock-skew tolerance)
- 📊 **Status bar indicator** — visual feedback on sync status

## Installation

### Manual install (desktop or iOS)

1. Download the latest release files from the [Releases page](https://github.com/firstpair/omnighost/releases):
   - `main.js`
   - `manifest.json`
   - `styles.css`
2. In your vault, navigate to the `.obsidian/plugins/` folder.
3. Create a folder called **`omnighost`**.
4. Move the downloaded files into `.obsidian/plugins/omnighost/`.
5. Restart Obsidian (or reload the app).
6. Go to **Settings → Community plugins** and enable **Omnighost**.

### Updating

Run **Update from GitHub**. It downloads `main.js`, `manifest.json` and `styles.css` from the `main` branch, checks them, swaps them in with a rollback if anything fails, and then reloads the plugin so the new build is running without restarting Obsidian. If a sync or bulk delete is in progress, or your Obsidian lacks the internal plugin manager the reload relies on, it installs the files and asks you to switch the plugin off and on in **Settings → Community plugins** (or restart) instead.

> **iOS note.** The `.obsidian` folder is hidden in the Files app; the easiest path is to install/enable any community plugin once so the `plugins/` folder exists, then drop `omnighost/` in beside it. Your vault must be in a Files-accessible location (On My iPhone or iCloud Drive).

### Via BRAT (beta, auto-updating)

[BRAT](https://github.com/TfTHacker/obsidian42-brat) installs and auto-updates plugins straight from GitHub — works on desktop and mobile:

1. Install **Obsidian42 - BRAT** from Community plugins and enable it.
2. Run the command **"BRAT: Add a beta plugin for testing"**.
3. Enter the repo: **`firstpair/omnighost`** and confirm.
4. Enable **Omnighost** under Community plugins.

BRAT will keep it updated as new releases are published.

### From source (development)

1. Clone the repository:
   ```bash
   git clone https://github.com/firstpair/omnighost.git
   cd omnighost
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure your vault path for hot reload:
   ```bash
   cp dev.config.example.json dev.config.json
   # Edit dev.config.json with your vault path
   ```
4. Start dev mode with hot reload:
   ```bash
   npm run dev
   ```
5. Enable the plugin in Obsidian settings and reload (Ctrl/Cmd + R) to see changes.

## Configuration

### Getting your Ghost Admin API key

1. Log in to your Ghost Admin panel.
2. Navigate to **Settings → Integrations**.
3. Click **Add custom integration** and give it a name (e.g., "Obsidian").
4. Copy the **Admin API Key** (format: `id:secret`).

> Use the **Admin API Key** (which contains a `:`), not the Content API Key. Surrounding whitespace is tolerated, but the key must be the admin key.

### Plugin settings

1. Open Obsidian Settings → **Omnighost** under Community plugins.
2. Configure:
   - **Ghost blogs** — add one block per Ghost site
   - **Name** — display name used in pickers and notices
   - **Site address** — your Ghost site URL (e.g., `https://yourblog.ghost.io`)
   - **Admin API key** — stored securely in Obsidian's keychain, one secret per blog
   - **Folder** — vault folder for that blog's posts (default: `Ghost Posts`)
   - **Auto-sync this folder** — per-blog automatic sync toggle
   - **Sync interval** — optional per-blog interval; blank uses the global interval
   - **Publication provenance** — show version + credit, credit only, or keep provenance hidden
   - **Verify published content directly** — detect edits made directly in Ghost even when its stored publication hash still matches
   - **YAML prefix** — prefix for Ghost metadata fields (default in current builds: `ghost_`; many older examples use `g_`)
3. Click **Save key** in each blog block. Omnighost stores the key and immediately tests the connection.

Legacy single-blog settings are migrated into the first blog automatically. If two blogs accidentally share one keychain secret, settings shows a warning because the wrong Admin API key will cause Ghost 401 errors.

## Usage

### Updating vs. creating (no duplicates)

- The **first** publish creates the post and writes that blog's id and editor URL back into the note's frontmatter. Every later publish updates **that** post by the stored id.
- In multi-blog notes, each target blog gets its own keys, such as `ghost_id_example_com`, `ghost_url_example_com`, and `ghost_public_url_example_com`. The suffix is based on the blog domain so renaming a blog does not break links.
- To adopt a post that already exists on Ghost (e.g., created elsewhere) without making a duplicate, set its slug explicitly with **`ghost_slug`** or **`g_slug`** — Omnighost will find that post by slug and update it in place, then record the blog-specific id.
- Notes with only an auto-derived (title-based) slug always **create** — so a title collision can never silently overwrite an unrelated post.

### Publication provenance and unchanged posts

Every outbound post gets a canonical publication SHA-256 stored as hidden per-post Ghost metadata. The digest covers the managed title, body, status, visibility, featured flag, slug, excerpt, feature image, ordered tags, and scheduled time. It is computed from the final Ghost-ready Lexical publication rather than raw Markdown, so Omnighost can reproduce the same digest from either the publication produced from the note or the fetched Ghost post. Uploaded image URLs and other blog-specific output can therefore give the same source note a different digest on different blogs.

On desktop, publishing a note also commits that note to its nearest Git repository when Git is available and the note has changed. Omnighost commits only the note and never pushes. If the note is already clean, it records the latest commit that touched that file. When the next note commit produces the same publication digest, Omnighost retains the prior published Git version, so the first re-sync does not rotate it. On mobile, outside a Git repository, or when Git cannot commit safely, publishing continues with the direct SHA-256.

Textpacks preserve the earlier source version across the handoff. Before `scripts/textpack.py` writes a pack, it safely commits the source Markdown and every referenced local image, without including unrelated staged changes or pushing. The pack carries that commit plus a portable payload SHA-256. Import verifies the payload, records the source version in the note, and fingerprints the imported authorial metadata, body, and asset bytes. Changing only publish/schedule toggles, blog routing, or Ghost id/URL write-backs keeps the inherited version valid; changing the title, body, slug, tags, excerpt, access, feature settings, or an imported asset invalidates it and returns to normal note versioning. Thus an untouched imported note publishes with the textpack's Git version and its next sync reports `Unchanged`. If Git was unavailable or unsafe while building the pack, import still verifies the payload and publication uses the directly comparable publication SHA-256. This is an integrity check, not a signature: a pack's claimed Git commit is self-attested and should not be treated as proof that it came from a trusted repository.

The global **Publication provenance** setting supplies the default final reader-facing line:

- **Visible version and credit** — `published with omnighost`, the Git version when available, and the publication SHA-256
- **Visible credit only** — linked `published with omnighost` text; version details remain hidden
- **Hidden provenance** — no reader-facing line; version details remain in Ghost's per-post code-injection metadata

Each note can override that imprint in **Edit ghost properties → Publication provenance**. Turn on **Override blog settings authority imprint** to reveal the per-post visibility, divider (**None**, **Single line**, or **Double line**), font size (**Normal**, **Small**, or **Tiny**), and italic controls. With the override off, the blog/global visibility and the default double rule with tiny, non-italic text apply. These display-only choices do not invalidate an inherited textpack Git version; changing one updates the Ghost presentation once, after which the next sync reports `Unchanged` again.

The hidden metadata is non-visible, not secret or cryptographically signed: it can still be inspected and edited in Ghost or page source. **Verify published content directly** is enabled by default and retains the managed-field comparison as a safeguard against edits made directly in Ghost without updating the embedded hash. Turning it off trusts the stored provenance for a faster check, so manual Ghost edits can be missed until direct verification is enabled again.

### Multiple blogs and selective sync

Configure blogs in Settings → Omnighost → **Ghost blogs**. Each blog has its own folder, API key, auto-sync toggle, and optional interval. The star button marks the default blog; new notes and notes without a blog property route there.

Use `Cmd/Ctrl + P` → **Set blog(s) for this note** or the **Edit ghost properties** modal to choose targets for a note. Omnighost writes the target list to `ghost_blog` (or `g_blog` if your prefix is `g_`); values may be blog names or stable domain keys. A note can publish to one blog or several blogs in one sync.

```yaml
---
ghost_blog: ["example.com", "second-site.com"]
ghost_slug: "custom-url"
ghost_id_example_com: "post-id-on-example"
ghost_url_example_com: "https://example.com/ghost/#/editor/post/post-id-on-example"
ghost_public_url_example_com: "https://example.com/custom-url/"
---
```

If you remove a blog from a note's blog list after it has already published there, the next interactive sync warns about the orphaned Ghost post. You can delete it on Ghost, keep it by re-adding the blog to the note, or decide later.

Run **Normalize blog references (use domain keys)** to rewrite existing blog references and per-blog id/public URL keys to stable domain-based keys without changing their values.

For one-note exclusions, set `ghost_no_sync: true` / `g_no_sync: true`. For folder-level selective sync, turn off **Auto-sync this folder** on a blog; manual sync still works.

### Importing textpacks

Run **Import textpack** or save a `.textpack` inside the vault for automatic import. Markdown, local images, blog, slug, title, tags, and excerpt travel together. Packs made by `scripts/textpack.py` also carry validated Git/payload provenance as described above, so an untouched source version survives a desktop-to-mobile import and publish cycle.

### Updating a note from a newer textpack

Importing a pack never overwrites a note: a second pack of the same post lands beside the first as a timestamped copy. That copy carries the pack's slug, so publishing it updates the existing Ghost post rather than duplicating it, but it knows only the one blog the pack names, and the original note, which still holds the Ghost ids, can sync its old body back later.

Run **Update note from textpack** instead. Choose the newer pack; Omnighost lists the notes it matches first — by the slug their last pack was built with (`source_slug`), then by publishing slug — followed by every other note in a blog folder, so you can pick a note that an older version imported or whose slug you changed. It tells you whether the chosen note is unchanged since its last import, edited since, or was never imported from a textpack. Updating replaces what the pack owns — body, title, tags, excerpt, images and source version — and keeps what only the note knows: its slug (so a published post never moves), its blog list, per-blog Ghost ids and URLs, publish and schedule switches, access, cover and provenance display settings, and any properties you added. Sync afterwards and every blog's post updates in place. A pack without tags or an excerpt leaves the note's own.

Saving a `.textpack` into the vault does the same when exactly one note matches it: it asks whether to update that note or import a copy.

### Importing from Ghost

- **Import post from ghost** imports one existing Ghost post by editor URL and writes it into the matching blog folder.
- **Link note to ghost post** connects an existing note to an existing Ghost post. You choose whether Ghost overwrites the note or the note syncs up to Ghost.
- **Seed note from existing ghost post (by slug)** pulls the Ghost post into an empty note that already has an explicit slug.
- **Import all posts from a ghost blog** opens a blog picker, fetches every post from the selected blog(s), and writes each post as a note in that blog's folder.

Imported and linked notes receive `ghost_blog` plus the per-blog id, editor URL, and public URL keys so later syncs update the same remote post.

### Bulk delete and archives

Run **Bulk delete posts (local notes + ghost)** to choose one or more blogs and review a checklist of linked notes/posts. Nothing is checked to begin with; rows are listed latest first by when Ghost published each post (a draft: when it was last changed), each with its date, time and public URL. A date marked `~` is the note's own, shown when a blog could not be reached or Ghost no longer has the post. Checked items delete the remote Ghost post. The local note is removed too, unless it is still published on another blog: then it stays and only the deleted blog's id and URL properties are cleared. The confirmation says how many notes will be removed and kept, and warns when a selected post is also linked from a note you did not select. If **Archive deleted notes** is enabled, local notes move into an archive subfolder inside their blog folder and get `ghost_archived`, `ghost_archived_at`, `ghost_archived_from`, and `ghost_no_sync: true`; otherwise they go to Obsidian trash.

Deletion is never automatic. If **Prompt on folder delete** is enabled and you delete a folder of synced notes, Omnighost opens the same checklist for the linked Ghost posts after the local folder is gone. **Confirm each remote delete** adds a per-post Delete / Skip / Stop prompt during the batch.

### Images

- Local images referenced as `![alt](path)` or Obsidian embeds `![[image.png]]` are uploaded to Ghost's Images API on publish, and the reference is rewritten to the hosted URL.
- **Cover trick:** set `ghost_cover_from_first_image: true` / `g_cover_from_first_image: true` and leave the feature image empty to make the first body image the post's feature image and remove it from the body. Leave it false to keep every image inline.
- Images are cached by content hash, so unchanged images are never re-uploaded. Remote `http(s)`/`data:` images are left untouched.

### YouTube videos

Put the video on a line of its own. Omnighost publishes it as a native Ghost embed card, and posts sent by email show its thumbnail. These all work:

```markdown
https://www.youtube.com/watch?v=Qob4Z0yWqVM

![Vox in VS Code](https://youtu.be/Qob4Z0yWqVM)

<iframe src="https://www.youtube.com/embed/Qob4Z0yWqVM" title="Vox in VS Code"></iframe>
```

Obsidian plays the second form in the note, and the text in brackets becomes the player's title. A start time such as `?t=90` is kept. An ordinary `[link](https://youtu.be/…)` stays a link.

### Editorial calendar

Open it from the ribbon icon or `Cmd/Ctrl + P` → "Open Ghost editorial calendar". The sidebar shows published (purple dot) and scheduled (green dot) posts for the month; click a day to filter, a title to open the linked note, or the external-link icon to open the post in Ghost Admin.

### YAML frontmatter

```yaml
---
ghost_blog: ["example.com"]      # Target blog domain(s); omit to use the default blog
ghost_post_access: paid          # Visibility: public, members, or paid
ghost_published: true            # Published/scheduled (true) or draft (false)
ghost_published_at: ""           # Schedule: ISO date (e.g., "2026-12-25T10:00:00.000Z")
ghost_featured: false            # Mark as featured post
ghost_tags: [obsidian, ghost]    # Post tags
ghost_excerpt: "Post summary"    # Custom excerpt/description
ghost_feature_image: ""          # Cover image URL
ghost_cover_from_first_image: true # Use the first body image as the cover by default
ghost_slug: "custom-url"         # Custom URL slug (also enables update-by-slug adoption)
ghost_no_sync: false             # Disable sync for this post
ghost_provenance_override: false # Use blog/global authority imprint unless true
ghost_provenance_visibility: default # default, visible-hash, visible-credit, or hidden
ghost_provenance_delimiter: double   # none, single, or double
ghost_provenance_size: tiny          # normal, small, or tiny
ghost_provenance_italic: false
---

# Your Post Title

Your post content here...
```

### Paywall marker

Add `--members-only--` on its own line to mark where the public preview ends for members-only posts. Everything above is the public preview; everything below is behind the Ghost paywall. Works with `ghost_post_access: paid` / `members` or the same keys under your configured prefix.

### Post scheduling

- **Draft**: `ghost_published: false`
- **Publish now**: `ghost_published: true` + `ghost_published_at: ""`
- **Schedule**: `ghost_published: true` + `ghost_published_at: "<future ISO date>"`
- **Backdate**: `ghost_published: true` + `ghost_published_at: "<past ISO date>"`

## Development

```
omnighost/
├── main.ts                       # Main plugin file
├── src/
│   ├── types.ts                  # TypeScript interfaces (blogs, settings, posts)
│   ├── ghost/
│   │   ├── api-client.ts         # Ghost Admin API client (JWT, CRUD, image upload, slug lookup)
│   │   └── image-uploader.ts     # Image upload, reference rewriting, cover swallow, hash cache
│   ├── sync/
│   │   └── sync-engine.ts        # Blog-routed Obsidian → Ghost sync, upsert
│   ├── converters/               # Markdown ↔ Lexical/HTML
│   ├── modals/                   # Blog picker, import, link, properties modals
│   └── views/
│       └── calendar-view.ts      # Editorial calendar sidebar
├── styles.css
├── manifest.json
└── package.json
```

- `npm run dev` — build in watch mode
- `npm run build` — production build (type-check + bundle)
- `npm run lint` — ESLint

## Credits

Omnighost builds directly on **[Ghost Writer Manager](https://github.com/diegoeis/ghost-writer-manager-plugin)** by **[Diego Eis](https://github.com/diegoeis)**. Sincere thanks to Diego for the original plugin — the sync engine, editorial calendar, Markdown→Lexical conversion, scheduling, paywall marker, and the whole foundation come from his work. Omnighost would not exist without it.

This fork is maintained by **[Alexy Khrabrov](https://github.com/alexy)**, adding iOS/mobile support, multiple blogs, selective sync, bulk import/delete workflows, image publishing with the cover-image trick, the content-hash image cache, in-place updates (no duplicates), and public-URL frontmatter fields.

## License

Licensed under the **MIT License** — see [LICENSE](LICENSE). Original work © 2026 Diego Eis; fork modifications © 2026 Alexy Khrabrov. The original copyright and license notice are retained.

## Support

Please [open an issue](https://github.com/firstpair/omnighost/issues) for bugs or questions about this fork.
