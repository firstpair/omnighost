# Changelog

All notable changes to the Omnighost plugin will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.17.6] - 2026-12-22

### Fixed
- A YouTube video on a line of its own is now published as a native Ghost embed card. A pasted `<iframe>` used to appear in the post as text, a bare link stayed plain text and Obsidian's `![title](link)` became a broken image. A video is never taken as the cover image, and importing a post brings the video back in Obsidian's form.
- Inline code now keeps underscores, asterisks and literal link syntax when publishing to Ghost, including in link labels and table cells. Identifiers such as `both_fish_words` stay intact.
- Syncs run one at a time. The sync engine keeps the blog it is talking to as shared state, and nothing stopped two syncs from overlapping: each blog's periodic timer fires at the same moment, and a manual sync could start under them. An overlapping sync repointed the engine while another had a request in flight, so a post could be looked up, updated or created on the wrong blog, and its id recorded under another blog's `g_id_<domain>` key. A note published to three blogs ended up with a second copy on one blog whose id was stored as a different blog's, and every later sync to that blog failed with a 404. All syncs and seed-from-Ghost now go through one queue.
- A per-blog id that the blog does not have no longer fails the sync forever. When Ghost answers 404 for a stored `g_id_<domain>`, the post is looked up on that blog by the note's own `g_slug` and updated, and the note's id and URLs for that blog are corrected. Nothing is created in this case: if no post has that slug, the sync fails and names the property to remove.
- An alias shared by several blogs is no longer read as any blog's key. Each blog added in settings and then renamed kept the placeholder name as an alias, so four blogs all answered to the same `g_blog` token and all read the same `g_id_<alias>` property.

## [0.17.5] - 2026-09-19

### Fixed
- The changelog records which release each change shipped in. Everything from 0.16.3 onward had accumulated under `[Unreleased]`, so five releases published on September 18 and 19 documented nothing. Each entry was attributed by finding the commit that added it and the first tag containing that commit; none was reworded or reconstructed. The gap where releases 0.11.0 through 0.16.2 left no entries is now stated rather than silent.
- The release workflow titles its releases `Omnighost <version>`, matching every release published by hand. It had never run, so its bare-tag title had never been compared.

### Added
- The release workflow can be dispatched for an existing tag, so a pushed tag can be built without retagging.

## [0.17.4] - 2026-09-19

### Fixed
- The bulk-delete checklist dates its rows from Ghost instead of from the note. A note's `published_at` property is often empty, and its file can be much older than the post it links to: a duplicate post created the night before was listed under the date its note file was first imported, five days earlier. Before the checklist opens, each chosen blog is asked once for its posts' ids, status and timestamps only. A published post is dated by when it was published and a draft by when it was last changed, the published/draft label now comes from Ghost too, and rows show local date and time to the minute. A blog that cannot be reached, or a post Ghost no longer has, keeps the note's date, and those rows are marked `~` with the reason stated above the list.

## [0.17.3] - 2026-09-19

### Added
- **Update from GitHub** now loads the build it installs. After the three files are swapped in, it unloads and loads Omnighost through Obsidian's plugin manager, the same path as switching the plugin off and on in settings, and first gives Obsidian's cached manifest the installed version so settings stops showing the old number. That manager is undocumented, so it is probed rather than assumed: where it is missing, or if the reload fails, the updater says to switch the plugin off and on or restart. It never reloads while a sync or a bulk delete is running, because unloading mid-request could leave a post written on Ghost with its id not yet written back to the note.

## [0.17.2] - 2026-09-19

### Fixed
- **Bulk delete** no longer removes a note that is still published elsewhere. The checklist has one row per note and blog, and deleting one blog's post used to trash or archive the whole note, leaving its posts on other blogs with nothing in the vault to update them from; choosing a single blog in the first step did the same without showing the other posts at all. A note is now removed only when none of its posts is left on any blog. Otherwise it stays and loses just the deleted blog's id and URL properties, and the confirmation and the final notice say how many notes were kept.
- **Bulk delete** warns before deleting a post that a note outside the selection also links to, naming that note. The folder-delete prompt already excluded such posts; the on-demand command did not.
- The bulk-delete checklist is listed latest first, by publication time and else by the note's creation time, and each row shows its date and the post's public URL (or slug), so a duplicate made a moment ago is at the top and look-alike titles can be told apart.

## [0.17.1] - 2026-09-19

### Fixed
- **Update note from textpack** no longer depends on the note still publishing under the pack's slug, and never changes a note's slug. A note whose writer chose a different address than the pack proposed was not found, so the pack was imported as a second note and sync created a second post; had it been found, the update would have replaced the slug and moved the live URL. A note now keeps its slug. Imports and updates record the pack's own slug as `source_slug`, which later packs match first, and the modal lists every note in a blog folder below the matches so a note imported by an earlier version can be chosen by hand. Nothing is preselected when no note matches.

## [0.17.0] - 2026-09-18

### Added
- **Update note from textpack** replaces a note's body, title, tags, excerpt, images and source version from a newer pack of the same post, and keeps everything else the note holds: its blog list, per-blog Ghost ids and URLs, publish and schedule switches, access, cover and provenance display settings, and any properties added by hand. The next sync therefore updates the same post on every blog instead of creating a second note that knows only the pack's one blog. Images stay in the folder the note already uses, and images the new pack dropped are moved to the trash. An updated note is fingerprinted again, so an untouched one still publishes with the pack's Git version. The modal says whether the target is unchanged since its last import, was edited since, or never came from a textpack.
  (Introduced here; 0.17.1 corrected which notes it matches and stopped it changing a note's slug.)
- A `.textpack` saved into the vault whose slug an existing note already holds now asks whether to update that note or import a copy, instead of silently creating a timestamped duplicate.

### Fixed
- Connection tests now prove the configured credential with a read-only authenticated Admin posts request before reporting success; Ghost's public `/admin/site/` response can no longer make a revoked or unknown key look valid.

## [0.16.6] - 2026-08-19

### Fixed
- Responsive Ghost tables now use a root-font-independent 640px minimum and keep compact identifiers and measurements on one line, while prose cells remain free to wrap.

## [0.16.5] - 2026-08-19

### Fixed
- GitHub-flavored Markdown tables now publish as responsive, theme-independent Ghost HTML cards and round-trip back to Markdown without collapsing into a paragraph. Alignment, escaped pipes, inline formatting, safe links, readable cell spacing, and malformed-table fallback are preserved.
- Wrapped unordered and ordered list items now retain both indented and CommonMark lazy continuation lines instead of splitting them into stray paragraphs.

## [0.16.3] - 2026-08-10

### Added
- Publication provenance records a canonical SHA-256 and optional source-note Git commit in hidden per-post Ghost metadata.
- A three-mode setting can show the version and Omnighost credit, show only the linked credit, or keep the entire provenance block hidden.
- The Ghost properties modal now offers an explicit **Override blog settings authority imprint** toggle. Turning it on reveals per-post provenance visibility, an optional single/double divider, normal/small/tiny text, and italics; the override is off by default.
- Desktop publishing commits the source note when Git is available; mobile and unavailable/unsafe Git states fall back to the direct publication hash.
- Textpack creation safely commits the source Markdown and referenced assets, embeds validated Git/payload provenance, and lets an untouched imported note carry that source Git version through publication.

### Changed
- New notes and missing Ghost properties now default to publishing immediately and using the first body image as the cover; explicit Draft/Off choices are preserved.
- Syncing a note whose Ghost post already matches now skips the update and reports `Unchanged <note name> in blog <blog name>`.
- Stored publication hashes provide the optional fast no-op path. An enabled-by-default direct-verification toggle keeps the managed-field comparison as protection against edits made directly in Ghost.
- Textpack source inheritance survives publishing controls and Ghost id/URL write-backs, but authorial metadata, body, or imported-asset edits invalidate it and fall back to normal note versioning.
- Provenance display choices are operational metadata, so changing only their visibility or styling preserves an untouched textpack's inherited Git version.

### Fixed
- Markdown links now keep their URLs opaque while parsing inline emphasis, so underscores in YouTube ids and other URLs cannot corrupt Ghost headings or leak internal conversion markers.

> Releases 0.11.0 through 0.16.2 were published without changelog entries.
> Their changes are recorded in the Git history and in the release notes on
> GitHub; nothing was reconstructed here after the fact.

## [0.10.0] - 2026-06-30 — Márquez

### Added
- **Bulk delete checklist.** Choose one or more blogs, review linked notes/posts in a checklist, uncheck anything to keep, then confirm deletion of the selected Ghost posts and local notes.
- **Folder-delete prompt.** When enabled, deleting a folder of synced notes opens the same checklist for the linked Ghost posts. Remote deletion still requires confirmation.
- **Archive deleted notes.** Bulk-deleted local notes can be moved into an archive subfolder in their blog folder and marked `no_sync` instead of going directly to Obsidian trash.
- **Orphaned post handling.** If a blog is removed from a note's blog list, interactive sync asks whether to delete the no-longer-targeted Ghost post, keep it by re-adding the blog, or decide later.
- **Domain-key normalization.** A command rewrites blog references and per-blog id/public URL keys to stable domain-based keys, preserving existing values.

### Changed
- README/book documentation now covers multiple blogs, selective sync, bulk import, bulk delete, per-blog identity keys, archive behavior, and current settings.

## [0.9.1] - 2026-06-28

### Changed
- **Both Save and Save & sync now close the properties modal.** Previously Save & sync kept the modal open to refresh the status, which made it look like nothing happened — so it was easy to run it twice and attempt a duplicate create. Both buttons now close on completion (the sync notices report the per-blog result), and a guard prevents a double-tap from firing two syncs.

## [0.9.0] - 2026-06-28 — Borges

Named milestone (codename **Borges**) rolling up 0.7.0 through 0.8.7: multiple Ghost blogs with one-to-many publishing, per-blog identity/status/keys, and the project rename to Omnighost. See RELEASES.md for the highlights. No code change since 0.8.7.


## [0.8.7] - 2026-06-28

### Changed
- **Sync notices name the blog.** Per-blog publish messages now read "Updated blog collected.ga: Thinking about life" / "Created blog collected.ga: …" instead of a generic "in ghost", so one-to-many syncs are clear about which blog each line refers to.


## [0.8.6] - 2026-06-28

### Added
- **Keys are connection-tested automatically when saved.** Hitting "Save key" now immediately verifies the key against the blog's site: the field shows "testing connection…", then "✓ Connected to <site>" or "⚠ Key saved but the connection failed — check the key and site address", with a matching notice. No need to hit Test separately (the manual Test button stays for re-checking).


## [0.8.5] - 2026-06-28

### Changed
- **Per-blog ids and URLs are now individual, clickable properties.** The old nested `g_ids` / `g_public_urls` maps showed up in Obsidian's Properties panel as an unsupported (`?`) blob you couldn't click or read. Each extra blog now writes plain `g_id_<blog>` and `g_public_url_<blog>` keys (the blog that owns the note's original `g_id` keeps the clean `g_id` / `g_public_url`), so every URL is a real clickable link. Existing notes are migrated on the next sync and the old map keys are removed.

### Fixed
- **Saving a blog key no longer scrolls the settings to the top.** The key is confirmed in place ("Key stored ✓"), the secret-name field and collision warning update inline, and your scroll position is kept — so it's clear which blog you just set.


## [0.8.4] - 2026-06-28

### Fixed
- **Multiple blogs shared one keychain secret (the real 401 cause).** Every "Add blog" defaulted its key secret name to `ghost-api-key`, so two blogs read the *same* admin key — the second site rejected it with `UNKNOWN_ADMIN_API_KEY`. New blogs now get a unique secret name (`omnighost-key-<id>`), and the settings tab warns when existing blogs collide.

### Added
- **Inline per-blog "Admin API key" field.** Paste each blog's admin key right in its settings block and click Save key — it's stored under that blog's own keychain secret (auto-assigned a unique name if it was empty or shared). No more visiting the separate Keychain tab.

## [0.8.3] - 2026-06-28

### Fixed
- **Cross-blog id misattribution (404 on multi-blog sync).** A note carrying a legacy single `g_id` now attributes it to the blog whose host matches its `g_url`/`g_public_url`, not whatever blog happens to be the current default. Previously the id was handed to the default blog, which 404'd ("cannot read post") because that post lives on a different blog. The other target blogs correctly fall back to slug lookup/create.
- **Cryptic 401 on a blog with no key.** Before syncing, a blog whose API-key secret is empty is now skipped with a clear "Blog X has no API key — set it in settings" notice instead of an `UNKNOWN_ADMIN_API_KEY` 401.
- **Anonymous sync errors.** Sync-failure notices now name the target blog (`Failed to sync note → BlogName: ...`).

## [0.8.2] - 2026-06-28

### Added
- **Per-blog status in the properties modal.** For a note that targets more than one blog, the modal now shows a row per blog with a published/draft icon and that blog's public URL (with a copy button), read from the per-blog `g_public_urls` map. Blogs not yet synced show "draft (not synced yet)".

## [0.8.1] - 2026-06-28

### Fixed
- **Multi-blog publishing.** Publishing a note to two blogs failed (an internal recursion) and could push one blog's `ghost_id` to the other. Each blog is now matched by its own stored id (kept in the note's `g_ids` map) if we have one, else by slug; the per-blog id and public URL are recorded after each sync. Single-blog notes are unchanged.

## [0.8.0] - 2026-06-28

### Changed
- **Renamed the plugin to Omnighost** (id `omnighost`). Install folder is now `.obsidian/plugins/omnighost/`.

### Added
- **Blog picker in the properties modal.** When more than one blog is configured, the Edit ghost properties modal shows a Blogs section (toggle each blog) that writes the note's `g_blog` and, on Save & sync, publishes to exactly those blogs.

## [0.7.0] - 2026-06-28

### Added
- **Multiple Ghost blogs.** Configure several blogs in Settings, each with its own site address, Admin API key (keychain secret), and folder. The legacy single-blog config is migrated automatically into the first blog.
- **Per-note blog selection.** "Set blog(s) for this note" command opens a picker; the chosen blogs are stored in the note's `g_blog` property and stick. A note can target several blogs at once — syncing publishes/updates all of them (one-to-many). The last blog you pick becomes the default for new notes.
- **Import all posts.** "Import all posts from a ghost blog" command fetches every post from the chosen blog and writes each as a note in that blog's folder, tagged with `g_blog`.

### Changed
- Sync routing is now blog-aware: a single-blog note tracks its post by `ghost_id` (robust); a multi-blog note matches each blog by slug. "Sync all" walks every blog folder.

## [0.6.0] - 2026-06-28

Release **Pessoa** — publishing UX and reliability milestone (see RELEASES.md). Rolls up the 0.4.x–0.5.x properties modal, prefix migration, separate image-cache file, and the validation/indicator fixes into a named release. No code change since 0.5.3.

## [0.5.3] - 2026-06-28

### Fixed
- **Modal status indicator no longer shows "Published" after a failed sync.** Save writes `published` to the note immediately, so the green check used to appear even when the sync errored. The indicator now shows Published/Scheduled only when a public URL exists (written only after a successful publish), and Draft otherwise.

## [0.5.2] - 2026-06-28

### Fixed
- **Over-long slug validation error.** A note with no `# heading` derived its title from the first body line (a whole paragraph), producing a slug over Ghost's 191-character limit. The title now comes from the first H1 heading or the note's filename (never the first paragraph), the slug is capped at 191 chars, and the title at 255.

## [0.5.1] - 2026-06-28

### Fixed
- **Setting an excerpt no longer causes a Ghost validation error.** The plugin now sends `custom_excerpt` (the writable Admin API field, capped at 300 chars) instead of the read-only `excerpt` field. Sending a non-empty `excerpt` was rejected by Ghost.

## [0.5.0] - 2026-06-27

### Added
- **"Migrate ghost property prefix" command.** Renames every Ghost frontmatter key across all notes from the current prefix to a new one (e.g. `ghost_` -> `g_`), preserving values, and updates the plugin setting. Useful so the property names fit better in Obsidian's native Properties panel.

## [0.4.8] - 2026-06-27

### Fixed
- **Property-only edits now sync without a body edit.** Sync merges the metadata cache (which reflects Properties-UI edits immediately) with the on-disk frontmatter, so changing `post_access`, `published`, etc. takes effect on the next sync even before the file is flushed to disk.

## [0.4.7] - 2026-06-27

### Changed
- **Test Connection now reports the blog title** — e.g. "Successfully connected to Strongly Typed AI News" — instead of a generic message, so you can confirm you're connected to the right site.

## [0.4.6] - 2026-06-27

### Changed
- **The image cache now lives in its own file** (`image-cache.json` in the plugin folder), separate from `data.json`. Existing caches are migrated automatically on load. This means resetting or deleting `data.json` no longer touches the image cache, and clearing the cache never touches your settings.

## [0.4.5] - 2026-06-27

### Added
- **"Clear ghost image cache" command** — empties the cached image-upload map without touching any other settings, so you never need to delete `data.json` (which would also wipe your Ghost URL, sync folder, and prefix).

## [0.4.4] - 2026-06-27

### Fixed
- **Empty note no longer errors on sync.** An empty body produced an empty Lexical document, which Ghost rejected; it now publishes with a single empty paragraph. The title also falls back to the note's filename when there is no heading.

### Changed
- The Edit Ghost properties modal is **wider** and wraps long property labels, so names aren't cramped.

## [0.4.3] - 2026-06-27

### Added
- **Copy button** next to the public URL in the properties modal.
- After **Save & sync**, the modal stays open and **refreshes in place** — the published status and live public URL appear without reopening.

### Changed
- On first publish, identifiers (`ghost_id`, editor URL, public URL) are written back **immediately** instead of after a 3-second delay. Safe now that re-syncs read `ghost_id` from disk; also closes the brief create-then-resync duplicate window.

## [0.4.2] - 2026-06-27

### Added
- The Edit Ghost properties modal now shows a **status indicator** (check = published, clock = scheduled, circle = draft) and, for published/scheduled posts, the **public URL as a clickable link** (from `<prefix>public_url`).

## [0.4.1] - 2026-06-27

### Added
- Open the Edit Ghost properties modal from a **ribbon icon** and the **editor right-click menu**, in addition to the command.

## [0.4.0] - 2026-06-27

### Added
- **Edit Ghost properties modal** (command: "Edit ghost properties (modal)"). Dropdowns for Status (Draft / Publish now / Schedule) and Visibility (Public / Members only / Paid) so invalid values are impossible; free text only for tags, slug, excerpt, and feature image. The publish-date field appears only when scheduling. **Save** writes the frontmatter (preserving non-Ghost keys); **Save & sync** also pushes to Ghost. Non-sticky — closes on save.
- **`cover_from_first_image` flag.** The cover-swallow (first body image becomes the feature image and is removed from the body) is now **opt-in per note** via this flag, instead of happening automatically whenever no feature image was set. Toggle it in the modal or set `<prefix>cover_from_first_image: true`.

### Changed
- New posts include `cover_from_first_image: false` in the template.

## [0.3.4] - 2026-06-27

### Fixed
- **Frontmatter changes now take effect on sync.** All Ghost metadata (not just `ghost_id`/slug) is read from the file on disk, so toggling `published`, changing `post_access`, etc. in the Properties UI applies on the next sync without having to edit the body to "wake up" the metadata cache.
- **`post_access` is now case- and whitespace-insensitive.** Typing `Public` (or `PUBLIC`, ` public `) no longer silently falls back to `paid`.

## [0.3.3] - 2026-06-27

### Fixed
- **Duplicate posts on update.** The create/update decision read `ghost_id` from Obsidian's metadata cache, which can lag right after a note is edited or the plugin reloads — causing a note that already has a `ghost_id` to be **created as a duplicate** (often a new draft) instead of updated. The id and slug are now read from the file on disk (via `parseYaml`) as the source of truth, and the id is also recognized under `ghost_id` / `g_id` regardless of the configured prefix.

## [0.3.2] - 2026-06-27

### Added
- README: "Via BRAT" install instructions for auto-updating beta installs.

### Fixed
- Lint/type cleanups for community-plugin submission: typed the image-reference rewrite callbacks, sentence-cased UI strings, and excluded build output from linting.

### Added
- **Seed a note from an existing Ghost post by slug.** When a note has an explicit `g_slug` but no `ghost_id`, you can pull the live post into the note (Ghost → Obsidian) to bootstrap it: metadata and body are written into the note and `ghost_id` is recorded, so later edits push in place.
  - New command: **"Seed note from existing Ghost post (by slug)"**.
  - Automatic on sync when the note has an explicit slug, no `ghost_id`, and an **empty body** — seeds instead of pushing an empty note over the live post (closes a data-loss path). Notes with any body content still publish.

### Notes
- Seeding converts Ghost's HTML to markdown; since Ghost stores Lexical, the reconstructed body is a close approximation, intended for bootstrapping.

## [0.3.0] - 2026-06-27

Renamed to **Omnighost** — a fork of [Ghost Writer Manager](https://github.com/diegoeis/ghost-writer-manager-plugin) by Diego Eis (MIT), focused on publishing and reliably updating Ghost posts from Obsidian on desktop and iOS.

### Added
- **Public URL in frontmatter**: for a published or scheduled post, the post's public URL is written as `g_public_url`, just below the editor URL (`g_url`), on create and on update.
- **Image publishing**: local images (`![alt](path)` and Obsidian `![[embed]]`) are uploaded to Ghost's Images API and references are rewritten to the hosted URLs.
- **Cover-image trick**: when a note has no `g_feature_image`, the first image becomes the post cover and is removed from the body so it isn't shown twice.
- **Content-hash image cache**: uploaded images are cached by SHA-256 of their bytes, so unchanged images are not re-uploaded across syncs.
- **Update-by-slug adoption**: when a note has no `ghost_id` but sets an explicit `g_slug`, an existing Ghost post with that slug is updated in place instead of creating a duplicate (auto-derived slugs never adopt, to avoid accidental overwrites).

### Changed
- New posts default to `g_post_access: public` (was `paid`), so notes publish publicly unless changed.
- Plugin id is now `omnighost` (install folder `.obsidian/plugins/omnighost/`).

## [0.2.19] - 2026-06-27

### Changed
- Update-by-slug now only adopts a post when `g_slug` is set explicitly; `ghost_id` remains the primary, collision-proof updater.

## [0.2.18] - 2026-06-27

### Added
- Persistent content-hash cache of uploaded images to avoid re-uploading unchanged images.

## [0.2.17] - 2026-06-27

### Added
- Image upload to Ghost with reference rewriting and the cover-image trick.
- Upsert by slug so re-publishing updates the existing post rather than creating a duplicate.

## [0.2.16] - 2026-06-26

### Fixed
- iOS/mobile compatibility: replaced Node `Buffer` base64 with the WebView-safe `btoa` in JWT signing (signing already used Web Crypto).
- More tolerant Ghost auth: trim whitespace/newlines from the pasted Admin API key, and backdate the JWT `iat` to absorb device/server clock skew (addresses "Invalid token").
- Removed the unused Node-only `@tryghost/admin-api` dependency.

## [0.2.1] - 2026-02-19

### Fixed
- Replace `TFile` type cast with safe `instanceof` narrowing when opening vault notes from calendar
- Remove unnecessary `async` from `onClose` (no await expression)
- Add explicit `void` operator to unhandled `revealLeaf` promises in `activateCalendarView`

## [0.2.0] - 2026-02-19

### Added
- Editorial calendar sidebar view (`CalendarView`) showing all published and scheduled posts for the current month
- Monthly grid with navigation buttons (previous/next month and year)
- Status dots on day cells via CSS pseudo-elements: purple for published posts, green for scheduled, both when mixed
- Bold day numbers for days that have posts
- Click a day cell to filter the post list to that day; click again to deselect and show all
- Today button to return to the current month
- Current day highlighted with a subtle grey border
- Post list grouped by day, each entry showing status badge, title and external link to Ghost Admin
- Post titles with linked vault notes open in a new Obsidian tab
- Full keyboard navigation and ARIA labels for accessibility
- "Open Ghost editorial calendar" command

## [0.1.2] - 2026-02-18

### Fixed
- Replace all `console.log` calls with `console.debug` for production compliance (60+ occurrences)
- Resolve floating promises with `void` operator and `.then()/.catch()` patterns
- Fix async `editorCallback` functions that had no `await` (made synchronous)
- Replace deprecated `substr()` with `substring()` in API client
- Fix unnecessary regex escape characters in markdown-to-lexical converter
- Remove unsafe `as BufferSource` type assertion; use `keyData.buffer as ArrayBuffer` instead
- Fix potential `[object Object]` stringification in frontmatter parser for excerpt, feature_image, and published_at
- Remove unused imports (`TFolder`, `hasGhostProperties`, `GhostPostStatus`, `markdownToHtml`)
- Fix emoji characters in Notice messages (replaced with plain text)
- Fix `error.message` references to use proper `(error as Error).message` casting
- Enforce sentence case in all UI command names and placeholders
- Add `aria-label` to Keychain icon button for screen reader accessibility (Rule 22)

## [0.1.0] - 2026-02-09

### Added
- Initial release of Ghost Writer Manager
- Obsidian to Ghost synchronization (one-way sync)
- Automatic sync on file modification (debounced 2 seconds)
- Periodic sync based on configurable interval (default: 15 minutes)
- Post scheduling system with `g_published_at` property
  - Schedule posts for future dates
  - Publish posts with custom dates
  - Automatic status detection (draft/published/scheduled)
- YAML frontmatter-based metadata control with customizable prefix
- Ghost properties:
  - `g_post_access` - Control post visibility (public/members/paid)
  - `g_published` - Boolean to control draft/published state
  - `g_published_at` - ISO date for scheduling posts
  - `g_featured` - Mark posts as featured
  - `g_tags` - Array of tags
  - `g_excerpt` - Post excerpt/description
  - `g_feature_image` - Featured image URL
  - `g_no_sync` - Disable sync for specific posts
  - `g_slug` - Custom slug for posts
- Markdown to Lexical format conversion
  - Full markdown support (headings, lists, blockquotes, code blocks)
  - Image rendering
  - Link support
  - Inline formatting (bold, italic, code)
- JWT authentication with Ghost Admin API
- Commands:
  - "Sync with Ghost" - Manual sync of all files
  - "Test Ghost connection" - Verify credentials
  - "Create new Ghost post" - Create template with properties
  - "Add Ghost properties to current note" - Add missing properties
  - "Sync current note to Ghost" - Manual sync of active file
  - Debug commands for troubleshooting
- Status bar indicator showing sync status
- Configurable sync folder
- Optional sync notifications
- Hot reload system for development

### Technical Details
- Uses Obsidian's `requestUrl` to bypass CORS
- Implements HMAC-SHA256 JWT token generation
- Debounced file watching to prevent excessive API calls
- Proper error handling and logging
- TypeScript-based with full type safety

### Known Limitations
- One-way sync only (Obsidian → Ghost)
- Excerpt field may not persist in Ghost (Ghost API limitation)
- No support for Ghost pages (posts only)
- No media upload support yet

[0.2.1]: https://github.com/firstpair/omnighost/compare/0.2.0...0.2.1
[0.2.0]: https://github.com/firstpair/omnighost/compare/0.1.2...0.2.0
[0.1.2]: https://github.com/firstpair/omnighost/compare/0.1.0...0.1.2
[0.1.0]: https://github.com/firstpair/omnighost/releases/tag/0.1.0
