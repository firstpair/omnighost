/* eslint-disable import/no-nodejs-modules -- This file runs under Node's focused test runner, not in Obsidian. */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { SerialQueue } from './serial-queue';

const tick = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

void test('jobs started together run one at a time, in order', async () => {
	const queue = new SerialQueue();
	const log: string[] = [];
	let active = 0;
	let overlap = false;
	const job = (name: string, ms: number) => async () => {
		if (++active > 1) overlap = true;
		log.push(`start ${name}`);
		await tick(ms);
		log.push(`end ${name}`);
		active--;
		return name;
	};
	// The first job is the slowest, as when four blog timers fire together.
	const results = await Promise.all([
		queue.run(job('a', 20)),
		queue.run(job('b', 1)),
		queue.run(job('c', 5))
	]);
	assert.deepEqual(results, ['a', 'b', 'c']);
	assert.equal(overlap, false);
	assert.deepEqual(log, ['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
	assert.equal(queue.pending, 0);
});

void test('shared state set by one job is not changed under it by the next', async () => {
	// Models the engine: each job sets the active blog, awaits a request, then
	// reads the active blog back to record the post.
	const queue = new SerialQueue();
	let activeBlog = '';
	const recorded: Record<string, string> = {};
	const sync = (blog: string, ms: number) => queue.run(async () => {
		activeBlog = blog;
		await tick(ms);
		recorded[blog] = activeBlog;
	});
	await Promise.all([sync('firstpair.press', 15), sync('collected.ga', 1), sync('chief.sc', 5)]);
	assert.deepEqual(recorded, {
		'firstpair.press': 'firstpair.press',
		'collected.ga': 'collected.ga',
		'chief.sc': 'chief.sc'
	});
});

void test('a failed job rejects alone and later jobs still run', async () => {
	const queue = new SerialQueue();
	const failed = queue.run(() => Promise.reject(new Error('boom')));
	const after = queue.run(() => Promise.resolve('ran'));
	await assert.rejects(failed, /boom/);
	assert.equal(await after, 'ran');
	assert.equal(queue.pending, 0);
});

void test('a job that throws before its first await does not stop the queue', async () => {
	const queue = new SerialQueue();
	const failed = queue.run(() => { throw new Error('sync throw'); });
	await assert.rejects(failed, /sync throw/);
	assert.equal(await queue.run(() => Promise.resolve(1)), 1);
});
