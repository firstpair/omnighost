/* eslint-disable import/no-nodejs-modules -- This file runs under Node's focused test runner, not in Obsidian. */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ownAliases } from './blog-aliases';
import type { GhostBlog } from './types';

const blog = (id: string, name: string, aliases?: string[]): GhostBlog => ({
	id, name, url: `https://${id}.example`, apiKeySecretName: `key-${id}`, folder: id, aliases
} as GhostBlog);

void test('an alias shared by several blogs belongs to none of them', () => {
	const a = blog('a', 'Chief', ['new blog', 'chief scientist']);
	const b = blog('b', 'Collected', ['new blog']);
	const c = blog('c', 'Press', ['New Blog ']);
	const all = [a, b, c];
	assert.deepEqual(ownAliases(a, all), ['chief scientist']);
	assert.deepEqual(ownAliases(b, all), []);
	assert.deepEqual(ownAliases(c, all), []);
});

void test("an alias equal to another blog's current name is dropped", () => {
	const a = blog('a', 'Chief', ['press']);
	const b = blog('b', 'Press');
	assert.deepEqual(ownAliases(a, [a, b]), []);
	assert.deepEqual(ownAliases(b, [a, b]), []);
});

void test('a blog keeps aliases only it has, and no aliases is fine', () => {
	const a = blog('a', 'Chief', ['old.example']);
	const b = blog('b', 'Press');
	assert.deepEqual(ownAliases(a, [a, b]), ['old.example']);
	assert.deepEqual(ownAliases(b, [a, b]), []);
});
