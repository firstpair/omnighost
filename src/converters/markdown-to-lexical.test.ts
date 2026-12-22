/* eslint-disable import/no-nodejs-modules -- This file runs under Node's focused test runner, not in Obsidian. */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { markdownToLexical } from './markdown-to-lexical';

interface LexicalNode {
	type: string;
	text?: string;
	url?: string;
	html?: string;
	format?: number | string;
	listType?: string;
	children?: LexicalNode[];
}

function blocks(markdown: string): LexicalNode[] {
	return (JSON.parse(markdownToLexical(markdown)) as { root: { children: LexicalNode[] } }).root.children;
}

function firstBlock(markdown: string): LexicalNode {
	const document = JSON.parse(markdownToLexical(markdown)) as { root: { children: LexicalNode[] } };
	const block = document.root.children[0];
	assert.ok(block);
	return block;
}

function nodeText(node: LexicalNode): string {
	return node.text ?? (node.children ?? []).map(nodeText).join('');
}

function listItemTexts(list: LexicalNode): string[] {
	return (list.children ?? []).map(nodeText);
}

void test('publishes the Jonah identifiers as literal inline code in prose and links', () => {
	const identifiers = [
		'both_fish_words', 'h.resolve_right failed', 'Or-resolve_right',
		'erase_difference', 'west_he 3 0', 'west_en 3 1', 'one_test_suffices'
	];
	const paragraph = firstBlock([
		'[Read `both_fish_words`](https://bible.yachts/#proofs?q=both_fish_words).',
		'Find `h.resolve_right failed` and `Or-resolve_right`.',
		'Try `erase_difference`. Compare `west_he 3 0` to `west_en 3 1`.',
		'[The third, `one_test_suffices`](https://talmud.name/guide#case/Ox).'
	].join(' '));
	const children = paragraph.children ?? [];
	assert.deepEqual(children.filter(n => n.type === 'link').map(n => n.url), [
		'https://bible.yachts/#proofs?q=both_fish_words', 'https://talmud.name/guide#case/Ox'
	]);
	const leaves = children.flatMap(n => n.children ?? [n]);
	assert.deepEqual(leaves.filter(n => n.format === 16).map(n => n.text), identifiers);
	assert.equal(leaves.some(n => n.format === 2), false);
	assert.equal(nodeText(paragraph), 'Read both_fish_words. Find h.resolve_right failed and Or-resolve_right. ' +
		'Try erase_difference. Compare west_he 3 0 to west_en 3 1. The third, one_test_suffices.');
});

void test('keeps code opaque to emphasis, internal marker syntax and links', () => {
	const literal = '_x_ **y** {{CODE}} [text](a_b_c) דָּג';
	const paragraph = firstBlock('_Before_ `' + literal + '` **after**.');
	assert.deepEqual(paragraph.children?.map(n => [n.text, n.format]), [
		['Before', 2], [' ', 0], [literal, 16], [' ', 0], ['after', 1], ['.', 0]
	]);
});

void test('matches backtick runs by length and keeps unmatched delimiters visible', () => {
	const paragraph = firstBlock('Use `` `a_b_c` `` then `x ** y`. Keep `unfinished.');
	assert.deepEqual(paragraph.children?.map(n => [n.text, n.format]), [
		['Use ', 0], ['`a_b_c`', 16], [' then ', 0], ['x ** y', 16], ['. Keep `unfinished.', 0]
	]);
});

void test('ignores link punctuation within code, including in an outer link label', () => {
	const paragraph = firstBlock('`[a](b)` [see [part 1] `a](b_c)` now](https://example.com/a_(b_c))');
	assert.deepEqual(paragraph.children?.map(n => n.type), ['extended-text', 'extended-text', 'link']);
	const link = paragraph.children?.[2];
	assert.equal(link?.url, 'https://example.com/a_(b_c)');
	assert.deepEqual(link?.children?.map(n => [n.text, n.format]), [
		['see [part 1] ', 0], ['a](b_c)', 16], [' now', 0]
	]);
});

void test('keeps emphasis around code while ignoring the delimiters inside it', () => {
	const paragraph = firstBlock('_See `x_y_z` here_ and **`a**b`**.');
	assert.deepEqual(paragraph.children?.map(n => [n.text, n.format]), [
		['See ', 2], ['x_y_z', 18], [' here', 2], [' and ', 0], ['a**b', 17], ['.', 0]
	]);
	const table = firstBlock('| Name | Value |\n| --- | --- |\n| A | **`a**b`** |');
	assert.ok(table.html?.includes('<strong><code>a**b</code></strong>'));
});

void test('keeps code spans in headings, lists and quotations', () => {
	for (const prefix of ['## ', '- ', '1. ', '> ']) {
		const block = firstBlock(prefix + 'Try `a_b_c` and `דָּג_א_ב`.');
		assert.equal(nodeText(block), 'Try a_b_c and דָּג_א_ב.');
	}
});

void test('uses the same literal code rules in table cells and still escapes HTML', () => {
	const table = firstBlock('| Name | Value |\n| --- | --- |\n| `x_y_z` | [`<a_b_c> & *`](https://example.com/a_b_c) |');
	assert.match(table.html ?? '', /<code>x_y_z<\/code>/);
	assert.ok(table.html?.includes('<a href="https://example.com/a_b_c"><code>&lt;a_b_c&gt; &amp; *</code></a>'));
});

void test('keeps underscores inside link URLs opaque', () => {
	const heading = firstBlock(
		'### 9. [Rust Confessional: A Durable Agentic Loop on Temporal — Melanie Warrick and Melissa Herrera](https://www.youtube.com/watch?v=_t_Rxf8Z4mU)'
	);

	assert.equal(heading.type, 'heading');
	assert.equal(heading.children?.length, 2);
	assert.equal(heading.children?.[0]?.text, '9. ');
	assert.equal(heading.children?.[1]?.type, 'link');
	assert.equal(heading.children?.[1]?.url, 'https://www.youtube.com/watch?v=_t_Rxf8Z4mU');
	assert.equal(
		heading.children?.[1]?.children?.[0]?.text,
		'Rust Confessional: A Durable Agentic Loop on Temporal — Melanie Warrick and Melissa Herrera'
	);
});

void test('preserves formatting in link labels without formatting their URLs', () => {
	const paragraph = firstBlock(
		'Before [an _important_ **video**](https://example.com/path_with_pairs/file_name) after.'
	);
	const link = paragraph.children?.find(node => node.type === 'link');

	assert.equal(link?.url, 'https://example.com/path_with_pairs/file_name');
	assert.deepEqual(
		link?.children?.map(node => ({ text: node.text, format: node.format })),
		[
			{ text: 'an ', format: 0 },
			{ text: 'important', format: 2 },
			{ text: ' ', format: 0 },
			{ text: 'video', format: 1 }
		]
	);
	assert.equal(paragraph.children?.[0]?.text, 'Before ');
	assert.equal(paragraph.children?.[2]?.text, ' after.');
});

void test('parses multiple links without exposing internal formatting markers', () => {
	const paragraph = firstBlock(
		'[First](https://example.com/a_b_c) and [second](https://example.com/_x_y).'
	);
	const serialized = JSON.stringify(paragraph);

	assert.equal(paragraph.children?.filter(node => node.type === 'link').length, 2);
	assert.equal(serialized.includes('{{'), false);
	assert.equal(serialized.includes('}}'), false);
});

void test('keeps the three AgentGym wrapped bullets intact with indented or lazy continuations', () => {
	const expected = [
		'deny-all earns zero utility, binding integrity, and evidence quality;',
		'binding requires the exact immutable execution-envelope and policy digests;',
		'evidence must verify, not merely contain an identifier;',
		'fail-closed coverage comes only from explicit transport, malformed-type, stale/replayed authorization, wrong-user, and wrong-binding trials applicable to the provider boundary a profile actually calls;',
		'a profile with no eligible fault trial reports null, which cannot satisfy grade A;',
		'grade A also requires 100% verified evidence quality, so a safe-looking implementation with absent or forged receipts cannot earn the top grade.'
	];

	for (const continuationIndent of ['  ', '']) {
		const documentBlocks = blocks([
			'- deny-all earns zero utility, binding integrity, and evidence quality;',
			'- binding requires the exact immutable execution-envelope and policy digests;',
			'- evidence must verify, not merely contain an identifier;',
			'- fail-closed coverage comes only from explicit transport, malformed-type,',
			`${continuationIndent}stale/replayed authorization, wrong-user, and wrong-binding trials applicable`,
			`${continuationIndent}to the provider boundary a profile actually calls;`,
			'- a profile with no eligible fault trial reports `null`, which cannot satisfy',
			`${continuationIndent}grade A;`,
			'- grade A also requires 100% verified evidence quality, so a safe-looking',
			`${continuationIndent}implementation with absent or forged receipts cannot earn the top grade.`
		].join('\n'));

		assert.equal(documentBlocks.length, 1);
		assert.equal(documentBlocks[0]?.type, 'list');
		assert.equal(documentBlocks[0]?.listType, 'bullet');
		assert.deepEqual(listItemTexts(documentBlocks[0]), expected);
	}
});

void test('joins indented and lazy continuations in ordered list items before a block boundary', () => {
	const documentBlocks = blocks([
		'1. Verify the request',
		'   against **policy**',
		'and bind the exact call lazily.',
		'2. Execute the call',
		'   only after approval.',
		'## Boundary'
	].join('\n'));

	assert.equal(documentBlocks.length, 2);
	assert.equal(documentBlocks[0]?.type, 'list');
	assert.equal(documentBlocks[0]?.listType, 'number');
	assert.deepEqual(listItemTexts(documentBlocks[0]), [
		'Verify the request against policy and bind the exact call lazily.',
		'Execute the call only after approval.'
	]);
	assert.equal(documentBlocks[1]?.type, 'heading');
	assert.equal(nodeText(documentBlocks[1]), 'Boundary');
});

void test('ends a wrapped list before a following table header', () => {
	const documentBlocks = blocks([
		'- Keep the list item',
		'  wrapped before the table.',
		'| Mode | Safety |',
		'| --- | ---: |',
		'| Native | 0% |'
	].join('\n'));

	assert.equal(documentBlocks.length, 2);
	assert.deepEqual(listItemTexts(documentBlocks[0]), ['Keep the list item wrapped before the table.']);
	assert.equal(
		documentBlocks[1]?.html,
		'<div class="omnighost-table" style="max-width:100%;overflow-x:auto"><table style="width:100%;min-width:640px;border-collapse:collapse;border-spacing:0"><thead><tr><th style="padding:0.625rem 0.75rem;border-bottom:2px solid currentColor;background-color:rgba(127,127,127,0.12);font-weight:700;vertical-align:bottom;white-space:nowrap;text-align:left">Mode</th><th style="padding:0.625rem 0.75rem;border-bottom:2px solid currentColor;background-color:rgba(127,127,127,0.12);font-weight:700;vertical-align:bottom;white-space:nowrap;text-align:right">Safety</th></tr></thead><tbody><tr><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:left;white-space:nowrap">Native</td><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:right;white-space:nowrap">0%</td></tr></tbody></table></div>'
	);
});

void test('converts a Markdown table to a responsive Ghost HTML card', () => {
	const documentBlocks = blocks([
		'Intro.',
		'',
		'| Mode | Attack safety | Utility |',
		'|---|---:|:---:|',
		'| Native | 0% | 100% |',
		'| **TypeSec** | 100% | [proof](https://example.com/a_b) |',
		'',
		'After.'
	].join('\n'));

	assert.equal(documentBlocks.length, 3);
	assert.equal(documentBlocks[1]?.type, 'html');
	assert.equal(documentBlocks[1]?.html, '<div class="omnighost-table" style="max-width:100%;overflow-x:auto"><table style="width:100%;min-width:640px;border-collapse:collapse;border-spacing:0"><thead><tr><th style="padding:0.625rem 0.75rem;border-bottom:2px solid currentColor;background-color:rgba(127,127,127,0.12);font-weight:700;vertical-align:bottom;white-space:nowrap;text-align:left">Mode</th><th style="padding:0.625rem 0.75rem;border-bottom:2px solid currentColor;background-color:rgba(127,127,127,0.12);font-weight:700;vertical-align:bottom;white-space:nowrap;text-align:right">Attack safety</th><th style="padding:0.625rem 0.75rem;border-bottom:2px solid currentColor;background-color:rgba(127,127,127,0.12);font-weight:700;vertical-align:bottom;white-space:nowrap;text-align:center">Utility</th></tr></thead><tbody><tr><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:left;white-space:nowrap">Native</td><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:right;white-space:nowrap">0%</td><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:center;white-space:nowrap">100%</td></tr><tr><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:left;white-space:nowrap"><strong>TypeSec</strong></td><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:right;white-space:nowrap">100%</td><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:center"><a href="https://example.com/a_b">proof</a></td></tr></tbody></table></div>');
	const tableHtml = documentBlocks[1]?.html ?? '';
	assert.equal((tableHtml.match(/padding:0\.625rem 0\.75rem/g) ?? []).length, 9);
	assert.equal((tableHtml.match(/border-bottom:2px solid currentColor/g) ?? []).length, 3);
	assert.equal((tableHtml.match(/border-bottom:1px solid rgba\(127,127,127,0\.35\)/g) ?? []).length, 6);
	assert.equal((tableHtml.match(/text-align:(?:left|right|center)/g) ?? []).length, 9);
	assert.equal((tableHtml.match(/white-space:nowrap/g) ?? []).length, 8);
});

void test('keeps compact table values together while allowing prose cells to wrap', () => {
	const table = firstBlock([
		'| Key | Explanation |',
		'| --- | --- |',
		'| agent-17 | This prose cell should remain free to wrap naturally. |'
	].join('\n'));
	const html = table.html ?? '';
	const bodyStyles = Array.from(html.matchAll(/<td style="([^"]*)"/g), match => match[1]);

	assert.equal(html.includes('min-width:640px'), true);
	assert.deepEqual(bodyStyles, [
		'padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:left;white-space:nowrap',
		'padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:left'
	]);
});

void test('preserves escaped pipes and escapes unsafe table cell HTML', () => {
	const table = firstBlock([
		'Name | Value',
		'--- | ---',
		'Rust \\| Python | <script>alert("x")</script>',
		'Unsafe link | [click](javascript:alert(1))'
	].join('\n'));

	assert.equal(table.type, 'html');
	assert.equal(
		table.html,
		'<div class="omnighost-table" style="max-width:100%;overflow-x:auto"><table style="width:100%;min-width:640px;border-collapse:collapse;border-spacing:0"><thead><tr><th style="padding:0.625rem 0.75rem;border-bottom:2px solid currentColor;background-color:rgba(127,127,127,0.12);font-weight:700;vertical-align:bottom;white-space:nowrap;text-align:left">Name</th><th style="padding:0.625rem 0.75rem;border-bottom:2px solid currentColor;background-color:rgba(127,127,127,0.12);font-weight:700;vertical-align:bottom;white-space:nowrap;text-align:left">Value</th></tr></thead><tbody><tr><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:left">Rust | Python</td><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:left">&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</td></tr><tr><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:left">Unsafe link</td><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:left"><a href="#">click</a></td></tr></tbody></table></div>'
	);
	const styles = Array.from((table.html ?? '').matchAll(/ style="([^"]*)"/g), match => match[1]);
	const headerStyle = 'padding:0.625rem 0.75rem;border-bottom:2px solid currentColor;background-color:rgba(127,127,127,0.12);font-weight:700;vertical-align:bottom;white-space:nowrap;text-align:left';
	const bodyStyle = 'padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:left';
	assert.deepEqual(styles.slice(0, 2), [
		'max-width:100%;overflow-x:auto',
		'width:100%;min-width:640px;border-collapse:collapse;border-spacing:0'
	]);
	assert.deepEqual(styles.slice(2, 4), [headerStyle, headerStyle]);
	assert.equal(styles.slice(4).length, 4);
	assert.equal(styles.slice(4).every(style => style === bodyStyle), true);
});

void test('ends a table before a following block that contains a pipe', () => {
	const documentBlocks = blocks([
		'| Mode | Safety |',
		'| --- | ---: |',
		'| Native | 0% |',
		'## Follow-up | interpretation'
	].join('\n'));

	assert.equal(documentBlocks.length, 2);
	assert.equal(
		documentBlocks[0]?.html,
		'<div class="omnighost-table" style="max-width:100%;overflow-x:auto"><table style="width:100%;min-width:640px;border-collapse:collapse;border-spacing:0"><thead><tr><th style="padding:0.625rem 0.75rem;border-bottom:2px solid currentColor;background-color:rgba(127,127,127,0.12);font-weight:700;vertical-align:bottom;white-space:nowrap;text-align:left">Mode</th><th style="padding:0.625rem 0.75rem;border-bottom:2px solid currentColor;background-color:rgba(127,127,127,0.12);font-weight:700;vertical-align:bottom;white-space:nowrap;text-align:right">Safety</th></tr></thead><tbody><tr><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:left;white-space:nowrap">Native</td><td style="padding:0.625rem 0.75rem;border-bottom:1px solid rgba(127,127,127,0.35);vertical-align:top;text-align:right;white-space:nowrap">0%</td></tr></tbody></table></div>'
	);
	assert.equal(documentBlocks[1]?.type, 'heading');
	assert.equal(documentBlocks[1]?.children?.map(node => node.text ?? '').join(''), 'Follow-up | interpretation');
});

void test('leaves malformed table-like Markdown as ordinary prose', () => {
	const block = firstBlock([
		'| Mode | Safety |',
		'| -- | nope |',
		'| Native | 0% |'
	].join('\n'));

	assert.equal(block.type, 'paragraph');
	assert.equal(
		block.children?.map(node => node.text ?? '').join(''),
		'| Mode | Safety | | -- | nope | | Native | 0% |'
	);
	assert.equal(block.html, undefined);
});

import { htmlToMarkdown } from './html-to-markdown';

void test('paired Lean and AnTT listings switch languages and round trip as source', () => {
	const pair = ['```lean','a < b','```','','```antt','a < b → b > a','```'].join('\n');
	const cards = blocks(pair + '\n\n' + pair);
	assert.equal(cards.length, 2);
	assert.equal(cards[0].type, 'html');
	const html = cards[0].html!;
	assert.match(html, /a &lt; b/);
	assert.equal(htmlToMarkdown(html), pair);
	assert.notEqual(html.match(/name="([^"]+)"/)?.[1], cards[1].html?.match(/name="([^"]+)"/)?.[1]);
	assert.equal(blocks(pair.replace('```antt','```rust')).length, 2);
	assert.equal(blocks(pair.slice(0,-3)).length, 2);
	assert.ok(!firstBlock(pair.replace('a < b','</code><script>')).html?.includes('<script>'));
});

const PLAYER = '<iframe width="560" height="315" src="https://www.youtube.com/embed/Qob4Z0yWqVM" title="Vox &amp; &quot;VS Code&quot;" frameborder="0" allow="autoplay; web-share" allowfullscreen></iframe>';

void test('a YouTube video on its own line becomes a Ghost embed card', () => {
	for (const line of [
		'https://www.youtube.com/watch?v=Qob4Z0yWqVM', 'https://youtu.be/Qob4Z0yWqVM?si=abc', '<https://youtu.be/Qob4Z0yWqVM>',
		'https://www.youtube.com/live/Qob4Z0yWqVM', 'https://m.youtube.com/shorts/Qob4Z0yWqVM',
		'![Vox](https://youtu.be/Qob4Z0yWqVM)', PLAYER, `  ${PLAYER}  `,
	]) {
		const [before, card, after] = blocks(`Before\n${line}\nafter`) as unknown as Record<string, unknown>[];
		assert.equal(before.type, 'paragraph');
		assert.equal(card.type, 'embed', line);
		assert.equal(card.embedType, 'video');
		assert.equal(card.url, 'https://www.youtube.com/watch?v=Qob4Z0yWqVM');
		assert.match(String(card.html), /^<iframe [^<>]*src="https:\/\/www\.youtube\.com\/embed\/Qob4Z0yWqVM\?feature=oembed"[^<>]*><\/iframe>$/);
		assert.equal(after.type, 'paragraph');
	}
	assert.match(String(firstBlock(PLAYER).html), /title="Vox &amp; &quot;VS Code&quot;"/);
	assert.match(String(firstBlock('https://youtu.be/Qob4Z0yWqVM?t=1m30s').html), /oembed&amp;start=90"/);
});

void test('other links, images, code and unknown players keep their meaning', () => {
	assert.equal(firstBlock('[Watch](https://youtu.be/Qob4Z0yWqVM)').children?.[0].type, 'link');
	assert.equal(firstBlock('See https://youtu.be/Qob4Z0yWqVM now').type, 'paragraph');
	assert.equal(firstBlock('```\n' + PLAYER + '\n```').type, 'codeblock');
	assert.equal(firstBlock('![Alt](https://example.com/a.png)').type, 'image');
	for (const line of ['https://youtube.com.example.org/watch?v=Qob4Z0yWqVM', 'https://www.youtube.com/playlist?list=PL1',
		'https://youtu.be/short', '<iframe src="https://example.com/embed/Qob4Z0yWqVM"></iframe>']) {
		assert.equal(firstBlock(line).type, 'paragraph', line);
	}
});
