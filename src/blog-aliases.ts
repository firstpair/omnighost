import type { GhostBlog } from './types';

/**
 * The aliases that identify one blog only.
 *
 * An alias is a previous name or domain kept so old `g_blog` tokens and
 * `g_id_<alias>` keys still match. One that another blog also carries, or that
 * is another blog's current name, identifies neither: reading a post id through
 * it would hand one blog's post to the other. Every blog added in settings and
 * then renamed kept the same placeholder name as an alias, so this happens in
 * practice.
 */
export function ownAliases(blog: GhostBlog, blogs: readonly GhostBlog[]): string[] {
	const norm = (s: string) => s.trim().toLowerCase();
	const taken = new Set<string>();
	for (const other of blogs) {
		if (other.id === blog.id) continue;
		taken.add(norm(other.name));
		for (const alias of other.aliases ?? []) taken.add(norm(alias));
	}
	return (blog.aliases ?? []).filter((alias) => !taken.has(norm(alias)));
}
