/**
 * Runs async jobs one at a time, in the order they were queued.
 *
 * The sync engine holds the blog it is talking to as plain state, so two syncs
 * must never overlap: a second sync would repoint the engine while the first
 * still has a request in flight, and a post could be written to, or recorded
 * under, the wrong blog.
 */
export class SerialQueue {
	private tail: Promise<void> = Promise.resolve();
	private waiting = 0;

	/** Jobs queued or running. */
	get pending(): number {
		return this.waiting;
	}

	/** Queue a job. A failed job rejects its own promise and does not stop the queue. */
	run<T>(job: () => Promise<T>): Promise<T> {
		this.waiting++;
		const result = this.tail.then(job);
		this.tail = result.then(
			() => { this.waiting--; },
			() => { this.waiting--; }
		);
		return result;
	}
}
