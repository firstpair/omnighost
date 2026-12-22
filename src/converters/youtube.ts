/**
 * YouTube videos written on a line of their own.
 *
 * Ghost shows a video only from an embed card. Its editor makes one when a
 * link is pasted. The Admin API doesn't, so the converter builds the card.
 */

export interface YouTubeVideo {
	id: string;
	/** Seconds from the start, or 0. */
	start: number;
	title: string;
}

const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const PLAYER = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';

/** Read a watch, share, short, live or player address. Playlists and channels have no video of their own. */
export function parseYouTubeUrl(value: string): Omit<YouTubeVideo, 'title'> | null {
	let url: URL;
	try {
		url = new URL(value.startsWith('//') ? `https:${value}` : value);
	} catch {
		return null;
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

	let id: string | null = null;
	if (url.hostname === 'youtu.be') {
		id = url.pathname.slice(1);
	} else if (HOSTS.has(url.hostname)) {
		id = url.pathname === '/watch'
			? url.searchParams.get('v')
			: url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1] ?? null;
	}
	if (!id || !/^[\w-]{11}$/.test(id)) return null;
	return { id, start: seconds(url.searchParams.get('t') ?? url.searchParams.get('start') ?? '') };
}

/** `90`, `90s` or `1h2m3s` */
function seconds(value: string): number {
	const parts = value.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
	if (!parts) return 0;
	const [hours, minutes, rest] = parts.slice(1).map(part => Number(part ?? 0));
	return hours * 3600 + minutes * 60 + rest;
}

/**
 * Recognize a bare link, an Obsidian embed `![title](link)`, or the player
 * YouTube offers under Share. An ordinary `[text](link)` stays a link.
 */
export function parseYouTubeLine(line: string): YouTubeVideo | null {
	const text = line.trim();
	const embed = text.match(/^!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)$/);
	if (embed) return video(embed[2], embed[1]);

	const player = text.match(/^<iframe\s([^>]*)>\s*<\/iframe>$/i);
	if (player) return video(attribute(player[1], 'src'), attribute(player[1], 'title'));

	return /^<?https?:\/\/[^\s<>]+>?$/.test(text) ? video(text.replace(/^<|>$/g, ''), '') : null;
}

function video(url: string, title: string): YouTubeVideo | null {
	const found = parseYouTubeUrl(url);
	return found && { ...found, title: title.trim() };
}

function attribute(tag: string, name: string): string {
	const found = tag.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
	return (found?.[1] ?? found?.[2] ?? '')
		.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

export function youTubeUrl({ id, start }: Omit<YouTubeVideo, 'title'>): string {
	return `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}`;
}

/** The fields Ghost saves after looking up a pasted link. Email uses the thumbnail in place of the player. */
export function youTubeCard(item: YouTubeVideo, escape: (text: string) => string) {
	const src = `https://www.youtube.com/embed/${item.id}?feature=oembed${item.start ? `&start=${item.start}` : ''}`;
	const title = item.title || 'YouTube video';
	const html = `<iframe width="200" height="113" src="${escape(src)}" frameborder="0" allow="${PLAYER}" ` +
		`referrerpolicy="strict-origin-when-cross-origin" allowfullscreen title="${escape(title)}"></iframe>`;
	return {
		type: 'embed',
		version: 1,
		url: youTubeUrl(item),
		embedType: 'video',
		html,
		metadata: {
			title,
			type: 'video',
			version: '1.0',
			provider_name: 'YouTube',
			provider_url: 'https://www.youtube.com/',
			height: 113,
			width: 200,
			thumbnail_url: `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
			thumbnail_height: 360,
			thumbnail_width: 480,
			html
		},
		caption: ''
	};
}
