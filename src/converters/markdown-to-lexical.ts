/**
 * Convert Markdown to Ghost's Lexical format
 * Lexical is a JSON-based editor format used by Ghost
 */

import { parseYouTubeLine, youTubeCard } from './youtube';

interface LexicalNode {
	type: string;
	version?: number;
	format?: string | number;
	indent?: number;
	direction?: string | null;
	children?: LexicalNode[];
	text?: string;
	mode?: string;
	detail?: number;
	style?: string;
	tag?: string;
	url?: string;
	rel?: string | null;
	target?: string | null;
	title?: string | null;
	listType?: string;
	start?: number;
	value?: number;
	// Image fields
	src?: string;
	alt?: string;
	width?: number | null;
	height?: number | null;
	// Code block card fields
	code?: string;
	language?: string;
	caption?: string;
	// Paywall card fields
	paywall?: boolean;
	// HTML card fields
	html?: string;
	// Embed card fields
	embedType?: string;
	metadata?: Record<string, string | number>;
}

interface LexicalDocument {
	root: LexicalNode;
}

const UNORDERED_LIST_ITEM_PATTERN = /^[*\-+]\s+(.*)$/;
const ORDERED_LIST_ITEM_PATTERN = /^\d+\.\s+(.*)$/;

// Lexical text formats are bit flags, including when code inherits emphasis.
const BOLD = 1;
const ITALIC = 2;
const CODE = 16;

/**
 * Convert markdown to Lexical format
 * Skips the first H1 heading (as it's used for the title field)
 */
export function markdownToLexical(markdown: string): string {
	const nodes: LexicalNode[] = [];
	const lines = markdown.split('\n');

	let i = 0;
	let skippedFirstH1 = false;

	while (i < lines.length) {
		const line = lines[i];

		// Skip empty lines
		if (line.trim() === '') {
			i++;
			continue;
		}

		// Members-only paywall marker
		if (line.trim() === '--members-only--') {
			nodes.push(createPaywall());
			i++;
			continue;
		}

		// GitHub-flavoured Markdown table. Ghost Lexical has no native table
		// node, so preserve the structure in an HTML card instead of flattening
		// the pipe-delimited source into a paragraph.
		const table = parseMarkdownTable(lines, i);
		if (table) {
			nodes.push(createTable(table));
			i = table.nextLine;
			continue;
		}

		// Heading
		const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
		if (headingMatch) {
			const level = headingMatch[1].length;
			const text = headingMatch[2];

			// Skip the first H1 (it's the title)
			if (level === 1 && !skippedFirstH1) {
				skippedFirstH1 = true;
				i++;
				continue;
			}

			nodes.push(createHeading(text, level));
			i++;
			continue;
		}

		// Unordered list
		if (UNORDERED_LIST_ITEM_PATTERN.test(line)) {
			const list = parseListItems(lines, i, UNORDERED_LIST_ITEM_PATTERN);
			nodes.push(createUnorderedList(list.items));
			i = list.nextLine;
			continue;
		}

		// Ordered list
		if (ORDERED_LIST_ITEM_PATTERN.test(line)) {
			const list = parseListItems(lines, i, ORDERED_LIST_ITEM_PATTERN);
			nodes.push(createOrderedList(list.items));
			i = list.nextLine;
			continue;
		}

		// Code block
		if (line.startsWith('```')) {
			// Extract language from opening fence (e.g., ```javascript)
			const language = line.slice(3).trim();
			const codeLines: string[] = [];
			i++; // Skip opening ```
			while (i < lines.length && lines[i].trimEnd() !== '```') {
				codeLines.push(lines[i]);
				i++;
			}
			// Only skip closing ``` if we found it (not end of file)
			if (i < lines.length) {
				i++; // Skip closing ```
			}
			// A Lean fence immediately followed by AnTT is a paired proof.
			// Both remain ordinary code blocks in Markdown readers.
			if (language === 'lean' && codeLines.length) {
				let next = i;
				while (next < lines.length && !lines[next].trim()) next++;
				if (lines[next]?.trimEnd() === '```antt') {
					const start = next + 1;
					let end = start;
					while (end < lines.length && lines[end].trimEnd() !== '```') end++;
					if (end > start && end < lines.length) {
						nodes.push(proofSelector(codeLines.join('\n'), lines.slice(start, end).join('\n'), next));
						i = end + 1;
						continue;
					}
				}
			}
			nodes.push(createCodeBlock(codeLines.join('\n'), language));
			continue;
		}

		// Quote
		if (line.startsWith('>')) {
			const quoteParagraphs: string[][] = [];
			let quoteLines: string[] = [];
			while (i < lines.length && lines[i].startsWith('>')) {
				const quoteLine = lines[i].replace(/^>\s?/, '');
				if (quoteLine.trim() === '') {
					if (quoteLines.length > 0) {
						quoteParagraphs.push(quoteLines);
						quoteLines = [];
					}
				} else {
					quoteLines.push(quoteLine);
				}
				i++;
			}
			if (quoteLines.length > 0) {
				quoteParagraphs.push(quoteLines);
			}
			nodes.push(createQuote(quoteParagraphs.map(joinParagraphLines)));
			continue;
		}

		// A YouTube video. This precedes images because `![title](link)` is
		// also how Obsidian embeds a video.
		const video = parseYouTubeLine(line);
		if (video) {
			nodes.push(youTubeCard(video, escapeHtmlAttribute));
			i++;
			continue;
		}

		// Image (standalone on its own line)
		const imageMatch = line.match(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/);
		if (imageMatch) {
			const alt = imageMatch[1] || '';
			const src = imageMatch[2];
			nodes.push(createImage(src, alt));
			i++;
			continue;
		}

		// Regular paragraph
		const paragraphLines: string[] = [];
		while (i < lines.length && !isBlockStart(lines[i], lines[i + 1])) {
			paragraphLines.push(lines[i]);
			i++;
		}
		nodes.push(createParagraph(joinParagraphLines(paragraphLines)));
	}

	// Ghost rejects a lexical document with no children, so an empty note would
	// fail to publish. Ensure there is always at least one (empty) paragraph.
	if (nodes.length === 0) {
		nodes.push(createParagraph(''));
	}

	const lexical: LexicalDocument = {
		root: {
			type: 'root',
			format: '',
			indent: 0,
			version: 1,
			children: nodes,
			direction: 'ltr'
		}
	};

	return JSON.stringify(lexical);
}

function isBlockStart(line: string, nextLine?: string): boolean {
	if (isStandaloneBlockStart(line)) return true;
	if (nextLine !== undefined && isTableHeader(line, nextLine)) return true;
	return false;
}

interface ParsedListItems {
	items: string[];
	nextLine: number;
}

/**
 * Parse consecutive list items and their wrapped paragraph continuations.
 * CommonMark permits both content-indented lines and unindented lazy lines;
 * either form belongs to the current item until a blank or new block begins.
 */
function parseListItems(lines: string[], start: number, itemPattern: RegExp): ParsedListItems {
	const items: string[] = [];
	let nextLine = start;

	while (nextLine < lines.length) {
		const item = lines[nextLine].match(itemPattern);
		if (!item) break;

		const itemLines = [item[1]];
		nextLine++;
		while (nextLine < lines.length && !isBlockStart(lines[nextLine], lines[nextLine + 1])) {
			itemLines.push(lines[nextLine]);
			nextLine++;
		}
		items.push(joinParagraphLines(itemLines));
	}

	return { items, nextLine };
}

/** Block forms which interrupt a table as well as an ordinary paragraph. */
function isStandaloneBlockStart(line: string): boolean {
	const trimmed = line.trim();
	if (trimmed === '') return true;
	if (trimmed === '--members-only--') return true;
	if (/^(#{1,6})\s+(.+)$/.test(line)) return true;
	if (UNORDERED_LIST_ITEM_PATTERN.test(line)) return true;
	if (ORDERED_LIST_ITEM_PATTERN.test(line)) return true;
	if (line.startsWith('```')) return true;
	if (line.startsWith('>')) return true;
	if (/^!\[([^\]]*)\]\(([^)]+)\)\s*$/.test(line)) return true;
	if (parseYouTubeLine(line)) return true;
	return false;
}

type TableAlignment = 'left' | 'center' | 'right' | null;
type TableCellKind = 'header' | 'body';

const TABLE_STYLE = 'width:100%;min-width:640px;border-collapse:collapse;border-spacing:0';
const TABLE_HEADER_CELL_STYLE = 'padding:0.625rem 0.75rem;border-bottom:2px solid currentColor;background-color:rgba(127,127,127,0.12);font-weight:700;vertical-align:bottom;white-space:nowrap';
const TABLE_BODY_CELL_STYLE = 'padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top';
const TABLE_COMPACT_CELL_STYLE = 'white-space:nowrap';

interface MarkdownTable {
	headers: string[];
	alignments: TableAlignment[];
	rows: string[][];
	nextLine: number;
}

function parseMarkdownTable(lines: string[], start: number): MarkdownTable | null {
	const header = lines[start];
	const delimiter = lines[start + 1];
	if (delimiter === undefined || !isTableHeader(header, delimiter)) return null;

	const headers = splitTableRow(header);
	const delimiterCells = splitTableRow(delimiter);
	const alignments = delimiterCells.map(parseTableAlignment);
	const rows: string[][] = [];
	let nextLine = start + 2;

	while (nextLine < lines.length) {
		const line = lines[nextLine];
		// GFM tables end when another block begins. Without this check, a heading,
		// list item, quote, or fence containing a pipe is silently consumed as a
		// table row and disappears from the rendered document structure.
		if (isStandaloneBlockStart(line) || !hasUnescapedPipe(line)) break;
		const cells = splitTableRow(line).slice(0, headers.length);
		while (cells.length < headers.length) cells.push('');
		rows.push(cells);
		nextLine++;
	}

	return { headers, alignments, rows, nextLine };
}

function isTableHeader(header: string, delimiter: string): boolean {
	if (!hasUnescapedPipe(header) || !hasUnescapedPipe(delimiter)) return false;
	const headers = splitTableRow(header);
	const delimiters = splitTableRow(delimiter);
	return headers.length > 0
		&& headers.length === delimiters.length
		&& delimiters.every(cell => /^:?-{3,}:?$/.test(cell.trim()));
}

function hasUnescapedPipe(line: string): boolean {
	let escaped = false;
	for (const character of line) {
		if (character === '|' && !escaped) return true;
		escaped = character === '\\' && !escaped;
		if (character !== '\\') escaped = false;
	}
	return false;
}

function splitTableRow(line: string): string[] {
	const trimmed = line.trim();
	let withoutOuterPipes = trimmed.startsWith('|') ? trimmed.slice(1) : trimmed;
	if (withoutOuterPipes.endsWith('|') && !endsWithEscapedCharacter(withoutOuterPipes, '|')) {
		withoutOuterPipes = withoutOuterPipes.slice(0, -1);
	}
	const cells: string[] = [];
	let cell = '';
	let escaped = false;

	for (const character of withoutOuterPipes) {
		if (escaped) {
			cell += character === '|' ? '|' : `\\${character}`;
			escaped = false;
		} else if (character === '\\') {
			escaped = true;
		} else if (character === '|') {
			cells.push(cell.trim());
			cell = '';
		} else {
			cell += character;
		}
	}
	if (escaped) cell += '\\';
	cells.push(cell.trim());
	return cells;
}

function endsWithEscapedCharacter(value: string, character: string): boolean {
	if (!value.endsWith(character)) return false;
	let backslashes = 0;
	for (let index = value.length - 2; index >= 0 && value[index] === '\\'; index--) {
		backslashes++;
	}
	return backslashes % 2 === 1;
}

function parseTableAlignment(delimiter: string): TableAlignment {
	const value = delimiter.trim();
	if (value.startsWith(':') && value.endsWith(':')) return 'center';
	if (value.endsWith(':')) return 'right';
	if (value.startsWith(':')) return 'left';
	return null;
}

function createTable(table: MarkdownTable): LexicalNode {
	const header = table.headers.map((cell, index) =>
		`<th${tableCellStyleAttribute('header', table.alignments[index])}>${inlineMarkdownToHtml(cell)}</th>`
	).join('');
	const body = table.rows.map(row => `<tr>${row.map((cell, index) =>
		`<td${tableCellStyleAttribute('body', table.alignments[index], isCompactTableCell(cell))}>${inlineMarkdownToHtml(cell)}</td>`
	).join('')}</tr>`).join('');

	return {
		type: 'html',
		version: 1,
		html: `<div class="omnighost-table" style="max-width:100%;overflow-x:auto"><table style="${TABLE_STYLE}"><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>`
	};
}

function tableCellStyleAttribute(kind: TableCellKind, alignment: TableAlignment | undefined, compact = false): string {
	const baseStyle = kind === 'header' ? TABLE_HEADER_CELL_STYLE : TABLE_BODY_CELL_STYLE;
	const safeAlignment = alignment ?? 'left';
	const compactStyle = kind === 'body' && compact ? `;${TABLE_COMPACT_CELL_STYLE}` : '';
	return ` style="${baseStyle};text-align:${safeAlignment}${compactStyle}"`;
}

/** Keep short identifiers and measurements together while allowing prose to wrap. */
function isCompactTableCell(markdown: string): boolean {
	const unformatted = markdown.replace(/[*_`~]/g, '').trim();
	return unformatted.length > 0 && unformatted.length <= 24 && !/\s/.test(unformatted);
}

function inlineMarkdownToHtml(markdown: string): string {
	return parseInlineFormatting(markdown).map(inlineLexicalNodeToHtml).join('');
}

function inlineLexicalNodeToHtml(node: LexicalNode): string {
	if (node.type === 'link') {
		const label = (node.children ?? []).map(inlineLexicalNodeToHtml).join('');
		return `<a href="${escapeHtmlAttribute(safeTableHref(node.url ?? ''))}">${label}</a>`;
	}

	let text = escapeHtml(node.text ?? '');
	const format = typeof node.format === 'number' ? node.format : 0;
	if (format & CODE) text = `<code>${text}</code>`;
	if (format & ITALIC) text = `<em>${text}</em>`;
	if (format & BOLD) text = `<strong>${text}</strong>`;
	return text;
}

function safeTableHref(value: string): string {
	const trimmed = value.trim();
	if (/^(?:https?:|mailto:)/i.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('#')) {
		return trimmed;
	}
	return '#';
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function escapeHtmlAttribute(value: string): string {
	return escapeHtml(value).replace(/`/g, '&#96;');
}

function joinParagraphLines(lines: string[]): string {
	return lines.map((paragraphLine) => paragraphLine.trim()).join(' ');
}

/**
 * Create a heading node
 */
function createHeading(text: string, level: number): LexicalNode {
	return {
		type: 'heading',
		tag: `h${level}`,
		version: 1,
		children: parseInlineFormatting(text),
		direction: 'ltr',
		format: '',
		indent: 0
	};
}

/**
 * Create a paragraph node
 */
function createParagraph(text: string): LexicalNode {
	return {
		type: 'paragraph',
		version: 1,
		children: parseInlineFormatting(text),
		direction: 'ltr',
		format: '',
		indent: 0
	};
}

/**
 * Create an unordered list node
 */
function createUnorderedList(items: string[]): LexicalNode {
	return {
		type: 'list',
		listType: 'bullet',
		tag: 'ul',
		version: 1,
		children: items.map(item => ({
			type: 'listitem',
			version: 1,
			value: 1,
			children: [{
				type: 'paragraph',
				version: 1,
				children: parseInlineFormatting(item),
				direction: 'ltr',
				format: '',
				indent: 0
			}],
			direction: 'ltr',
			format: '',
			indent: 0
		})),
		direction: 'ltr',
		format: '',
		indent: 0
	};
}

/**
 * Create an ordered list node
 */
function createOrderedList(items: string[]): LexicalNode {
	return {
		type: 'list',
		listType: 'number',
		tag: 'ol',
		start: 1,
		version: 1,
		children: items.map((item, index) => ({
			type: 'listitem',
			version: 1,
			value: index + 1,
			children: [{
				type: 'paragraph',
				version: 1,
				children: parseInlineFormatting(item),
				direction: 'ltr',
				format: '',
				indent: 0
			}],
			direction: 'ltr',
			format: '',
			indent: 0
		})),
		direction: 'ltr',
		format: '',
		indent: 0
	};
}

/**
 * Create a code block node using Ghost's codeblock card format
 */
function createCodeBlock(code: string, language: string): LexicalNode {
	return {
		type: 'codeblock',
		version: 1,
		code,
		language: language || '',
		caption: ''
	};
}

/**
 * Create a quote node
 */
function createQuote(paragraphs: string[]): LexicalNode {
	const quoteParagraphs = paragraphs.length > 0 ? paragraphs : [''];

	return {
		type: 'quote',
		version: 1,
		children: quoteParagraphs.map((text) => ({
			type: 'paragraph',
			version: 1,
			children: parseInlineFormatting(text),
			direction: 'ltr',
			format: '',
			indent: 0
		})),
		direction: 'ltr',
		format: '',
		indent: 0
	};
}

/**
 * Create an image node
 */
function createImage(src: string, alt: string): LexicalNode {
	return {
		type: 'image',
		version: 1,
		src,
		alt,
		width: null,
		height: null,
		title: null,
		format: '',
		indent: 0,
		direction: null
	};
}

/**
 * Create a paywall (members-only) node
 */
function createPaywall(): LexicalNode {
	return {
		type: 'paywall',
		version: 1
	};
}

interface CodeSpan {
	contentStart: number;
	contentEnd: number;
	end: number;
}

/**
 * A run of backticks closes at the next run of exactly the same length.
 * Index runs from the right so unmatched openers don't rescan the paragraph.
 * A backslash can escape an opening tick, but is literal inside a code span.
 */
function indexCodeSpans(text: string): Map<number, CodeSpan> {
	const spans = new Map<number, CodeSpan>();
	const nextRun = new Map<number, number>();
	let end = text.length;
	while (end > 0) {
		if (text[end - 1] !== '`') {
			end--;
			continue;
		}

		let start = end - 1;
		while (start > 0 && text[start - 1] === '`') start--;
		let slash = start;
		while (slash > 0 && text[slash - 1] === '\\') slash--;
		const opener = start + (start - slash) % 2;
		const width = end - opener;
		const close = nextRun.get(width);
		if (close !== undefined) {
			spans.set(opener, { contentStart: end, contentEnd: close, end: close + width });
		}
		nextRun.set(end - start, start);
		end = start;
	}
	return spans;
}

function inlineText(text: string, format: number): LexicalNode {
	return { type: 'extended-text', text, version: 1, format, detail: 0, mode: 'normal', style: '' };
}

// Hide all delimiter characters in code while preserving UTF-16 offsets.
// Only the original text is ever copied into Lexical nodes.
function visibleMarkup(text: string, spans: Map<number, CodeSpan>): string {
	if (!spans.size) return text;
	const markup = text.split('');
	for (let i = 0; i < text.length; i++) {
		const span = spans.get(i);
		if (!span) continue;
		markup.fill(' ', i, span.end);
		i = span.end - 1;
	}
	return markup.join('');
}

function parseInlineFormatting(text: string): LexicalNode[] {
	const spans = indexCodeSpans(text);
	const markup = visibleMarkup(text, spans);

	function append(nodes: LexicalNode[], start: number, end: number, format: number): void {
		let from = start;
		for (let i = start; i < end; i++) {
			const span = spans.get(i);
			if (!span) continue;

			if (i > from) nodes.push(inlineText(text.slice(from, i), format));
			let code = text.slice(span.contentStart, span.contentEnd);
			// Markdown removes one padding space per side unless all are spaces.
			if (code.startsWith(' ') && code.endsWith(' ') && /[^ ]/.test(code)) {
				code = code.slice(1, -1);
			}
			nodes.push(inlineText(code, format | CODE));
			from = span.end;
			i = from - 1;
		}
		if (from < end) nodes.push(inlineText(text.slice(from, end), format));
	}

	function parseRange(start: number, end: number): LexicalNode[] {
		if (start === end) return [inlineText('', 0)];
		const nodes: LexicalNode[] = [];
		const emphasis = /(\*\*|__|\*|_)(.+?)\1/g;
		const segment = markup.slice(start, end);
		let from = start;
		let match: RegExpExecArray | null;
		while ((match = emphasis.exec(segment)) !== null) {
			const open = start + match.index;
			const width = match[1].length;
			append(nodes, from, open, 0);
			from = start + emphasis.lastIndex;
			append(nodes, open + width, from - width, width === 2 ? BOLD : ITALIC);
		}
		append(nodes, from, end, 0);
		return nodes;
	}

	// Brackets in code cannot start or end a link. Apply the same rules to
	// the label as to prose while leaving the destination completely opaque.
	const result: LexicalNode[] = [];
	const labels: number[] = [];
	let from = 0;
	for (let i = 0; i < markup.length; i++) {
		if (markup[i] === '\\') {
			i++;
			continue;
		}
		if (markup[i] === '[') labels.push(i);
		if (markup[i] !== ']') continue;
		const label = labels.pop();
		if (label === undefined || markup[i + 1] !== '(') continue;

		const close = findDestinationEnd(text, i + 2);
		if (close < 0) continue;
		if (from < label) result.push(...parseRange(from, label));
		result.push({
			type: 'link',
			url: text.slice(i + 2, close),
			rel: null,
			target: null,
			title: null,
			version: 1,
			children: parseRange(label + 1, i),
			direction: 'ltr'
		});
		i = close;
		from = close + 1;
		labels.length = 0; // Links cannot contain other links.
	}

	if (from < text.length || result.length === 0) result.push(...parseRange(from, text.length));
	return result;
}

/** Consume balanced parentheses in a Markdown link destination. */
function findDestinationEnd(text: string, start: number): number {
	let depth = 1;
	for (let i = start; i < text.length; i++) {
		if (text[i] === '\\') {
			i++;
		} else if (text[i] === '(') {
			depth++;
		} else if (text[i] === ')' && --depth === 0) {
			return i > start ? i : -1;
		}
	}
	return -1;
}


// Native radios keep keyboard support without shipping script in Ghost posts.
// If a mail reader strips CSS, both labeled listings remain available.
function proofSelector(lean: string, antt: string, line: number): LexicalNode {
	const name = 'og-proof-' + line;
	const css = `
.og-proof{min-width:0;max-width:100%;background:#092531;color:#fff3d6;border-radius:12px;padding:16px;box-sizing:border-box}
.og-proof label{display:inline-flex;align-items:center;gap:7px;padding:8px 15px;border-radius:7px;font:600 15px system-ui;cursor:pointer}
.og-proof input{margin:0;accent-color:#076052;width:16px;height:16px}
.og-proof label:has(:checked){background:#94e2cf;color:#062633}
.og-proof label:focus-within{outline:2px solid #ffc466;outline-offset:2px}
.og-proof pre{background:transparent;color:inherit;border:0;border-top:1px solid #395563;border-radius:0;padding:16px 0 0;margin:14px 0 0;overflow:auto}
.og-proof pre code{font:14px/1.65 ui-monospace,monospace;color:inherit;white-space:pre-wrap;overflow-wrap:anywhere;background:none;padding:0}
.og-proof:has(input[value=lean]:checked) .og-antt,.og-proof:has(input[value=antt]:checked) .og-lean{display:none}
.og-proof small{display:block;color:#ffc466;font:600 12px system-ui;margin-bottom:9px}`;
	const choice = (lang: string, title: string) =>
		`<label><input type="radio" name="${name}" value="${lang}"${lang === 'lean' ? ' checked' : ''}>${title}</label>`;
	const panel = (lang: string, title: string, source: string) =>
		`<div class="og-${lang}"><small>${title}</small><pre><code class="language-${lang}">${escapeHtml(source)}</code></pre></div>`;
	return {
		type: 'html', version: 1,
		html: `<section class="og-proof" role="group" aria-label="Proof language"><style>${css}</style>` +
			choice('lean', 'Lean') + choice('antt', 'AnTT') +
			panel('lean', 'Lean', lean) + panel('antt', 'AnTT', antt) + '</section>'
	};
}
