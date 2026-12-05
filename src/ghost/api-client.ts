import { App, requestUrl, RequestUrlResponse } from 'obsidian';
import type {
	GhostAuthMode,
	GhostPost,
	GhostPostWrite,
	PublicationProvenancePresentation
} from '../types';
import { normalizeGhostSiteUrl } from './url';
import {
	compareManagedPublicationState,
	extractHiddenPublicationProvenance,
	extractTrailingVisiblePublicationProvenance,
	mergeHiddenPublicationProvenance,
	preparePublicationProvenance,
	publicationLexicalDocumentsEqual,
	selectPublicationVersion,
	storedPublicationProvenanceMatches
} from '../versioning/publication-provenance';
import type { PublicationProvenanceVisibility } from '../versioning/publication-provenance';

const LARGE_IMAGE_THRESHOLD_BYTES = 3.5 * 1024 * 1024;
const TARGET_IMAGE_BYTES = 2.5 * 1024 * 1024;
const MAX_UPLOAD_IMAGE_DIMENSION = 2400;
const MIN_UPLOAD_IMAGE_DIMENSION = 1200;
const COMPRESSIBLE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface GhostPostUpdateResult {
	post: GhostPost;
	changed: boolean;
}

export interface GhostPostUpdateOptions {
	visibility: PublicationProvenanceVisibility;
	presentation?: PublicationProvenancePresentation;
	verifyRemoteContent: boolean;
	allowedExistingGitCommit?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function jsonValuesEqual(left: unknown, right: unknown): boolean {
	if (Object.is(left, right)) return true;
	if (Array.isArray(left) || Array.isArray(right)) {
		if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
		return left.every((value, index) => jsonValuesEqual(value, right[index]));
	}
	if (!isRecord(left) || !isRecord(right)) return false;
	const leftKeys = Object.keys(left);
	const rightKeys = Object.keys(right);
	if (leftKeys.length !== rightKeys.length) return false;
	return leftKeys.every(key => key in right && jsonValuesEqual(left[key], right[key]));
}

function timestampsEqual(left: string | null, right: string | null): boolean {
	if (left === right) return true;
	if (left === null || right === null) return false;
	return Date.parse(left) === Date.parse(right);
}

interface PreparedImageUpload {
	data: ArrayBuffer;
	filename: string;
	mimeType: string;
	originalBytes: number;
}

/**
 * Ghost Admin API Client
 * Uses Obsidian's requestUrl instead of fetch to bypass CORS
 */
/** The blog has no post with this id: deleted there, or an id that belongs to another blog. */
export class GhostPostNotFoundError extends Error {
	constructor(readonly postId: string) {
		super(`Failed to fetch post: 404 (no post ${postId} on this blog)`);
		this.name = 'GhostPostNotFoundError';
	}
}

export class GhostAPIClient {
	private apiUrl: string;
	private apiKey: string;
	private authMode: GhostAuthMode;
	private app: App;

	private postMatchesUpdate(current: GhostPost, requested: GhostPostWrite): boolean {
		if (current.title !== requested.title) return false;
		if (!publicationLexicalDocumentsEqual(current.lexical, requested.lexical)) return false;
		if (current.status !== requested.status) return false;
		if (current.visibility !== requested.visibility) return false;
		if (current.featured !== requested.featured) return false;
		if (current.slug !== requested.slug) return false;
		if ((current.custom_excerpt ?? null) !== requested.custom_excerpt) return false;
		if ((current.feature_image ?? null) !== requested.feature_image) return false;
		if ((current.codeinjection_head ?? null) !== requested.codeinjection_head) return false;
		if (requested.published_at !== undefined && !timestampsEqual(current.published_at, requested.published_at)) return false;
		const currentNames = (current.tags ?? []).map(tag => tag.name);
		const requestedNames = requested.tags.map(tag => tag.name);
		if (!jsonValuesEqual(currentNames, requestedNames)) return false;
		return true;
	}

	constructor(ghostUrl: string, apiKey: string, app: App, authMode: GhostAuthMode = 'admin') {
		this.apiUrl = normalizeGhostSiteUrl(ghostUrl);
		this.apiKey = apiKey;
		this.authMode = authMode;
		this.app = app;
	}

	/**
	 * Update credentials
	 */
	updateCredentials(ghostUrl: string, apiKey: string, authMode: GhostAuthMode = 'admin'): void {
		this.apiUrl = normalizeGhostSiteUrl(ghostUrl);
		this.apiKey = apiKey;
		this.authMode = authMode;
	}

	/**
	 * Generate JWT token for Ghost Admin API
	 * Format: {id}:{secret}
	 */
	private async generateToken(): Promise<string> {
		const credentialLabel = this.authMode === 'staff' ? 'Staff access token' : 'Admin API key';
		if (!this.apiKey) {
			throw new Error(`${credentialLabel} not configured`);
		}

		// Trim whitespace/newlines accidentally pasted with the key (a very common
		// cause of Ghost "Invalid token"), and split on the FIRST colon only so a
		// stray colon can't corrupt the secret.
		const trimmedKey = this.apiKey.trim();
		const sep = trimmedKey.indexOf(':');
		const id = sep === -1 ? '' : trimmedKey.slice(0, sep).trim();
		const secret = sep === -1 ? '' : trimmedKey.slice(sep + 1).trim();

		if (!id || !secret) {
			throw new Error(`Invalid ${credentialLabel} format. Expected format: id:secret`);
		}

		// Generate JWT token
		// Header (order matters for some JWT implementations)
		const header = {
			alg: 'HS256',
			kid: id,
			typ: 'JWT'
		};

		// Payload
		// Backdate iat by 10s to tolerate clock skew between the device and the
		// Ghost server (a phone in airplane mode can drift); keep the 5-min expiry.
		const nowSec = Math.floor(Date.now() / 1000);
		const payload = {
			iat: nowSec - 10,
			exp: nowSec + (5 * 60), // 5 minutes
			aud: '/admin/'
		};

		// Encode header and payload
		const encodedHeader = this.base64UrlEncode(JSON.stringify(header));
		const encodedPayload = this.base64UrlEncode(JSON.stringify(payload));

		// Create signature
		const unsignedToken = `${encodedHeader}.${encodedPayload}`;
		const signature = await this.createSignature(unsignedToken, secret);

		return `${unsignedToken}.${signature}`;
	}

	/**
	 * Base64 URL encode
	 */
	private base64UrlEncode(str: string): string {
		return this.base64UrlFromBytes(new TextEncoder().encode(str));
	}

	/**
	 * Base64URL-encode raw bytes using the WebView-safe `btoa` global.
	 * Node's `Buffer` is unavailable on Obsidian mobile (iOS/Android), so we
	 * build a binary string from the bytes and encode with the standard `btoa`.
	 */
	private base64UrlFromBytes(bytes: Uint8Array): string {
		let binary = '';
		for (let i = 0; i < bytes.length; i++) {
			binary += String.fromCharCode(bytes[i]);
		}
		return btoa(binary)
			.replace(/\+/g, '-')
			.replace(/\//g, '_')
			.replace(/=/g, '');
	}

	/**
	 * Convert hex string to buffer
	 */
	private hexToBuffer(hex: string): Uint8Array {
		const bytes = new Uint8Array(hex.length / 2);
		for (let i = 0; i < hex.length; i += 2) {
			bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
		}
		return bytes;
	}

	/**
	 * Create HMAC SHA256 signature
	 */
	private async createSignature(data: string, secret: string): Promise<string> {
		const encoder = new TextEncoder();

		// Ghost Admin API secret is in hex format, need to convert to buffer
		const keyData = this.hexToBuffer(secret);
		const messageData = encoder.encode(data);

		// Import key - buffer coercion needed for TypeScript compatibility
		const key = await crypto.subtle.importKey(
			'raw',
			keyData.buffer as ArrayBuffer,
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign']
		);

		// Sign
		const signature = await crypto.subtle.sign('HMAC', key, messageData);

		// Convert to base64url (Buffer-free for mobile/iOS compatibility)
		return this.base64UrlFromBytes(new Uint8Array(signature));
	}

	/**
	 * Make authenticated request to Ghost Admin API
	 */
	private async makeRequest(
		endpoint: string,
		method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
		body?: unknown
	): Promise<RequestUrlResponse> {
		const token = await this.generateToken();
		const url = `${this.apiUrl}/ghost/api/admin${endpoint}`;

		const headers: Record<string, string> = {
			'Authorization': `Ghost ${token}`,
			'Content-Type': 'application/json',
			'Accept-Version': 'v5.0'
		};

		const options: Parameters<typeof requestUrl>[0] = {
			url,
			method,
			headers,
			throw: false // Don't throw on HTTP errors, we'll handle them
		};

		if (body) {
			options.body = JSON.stringify(body);
		}

		return await requestUrl(options);
	}

	/**
	 * Upload an image to Ghost's Images API and return its public URL.
	 *
	 * The multipart/form-data body is built by hand as a byte array so this works
	 * in the Obsidian mobile WebView (iOS/Android): no Node `Buffer`, no `FormData`.
	 */
	async uploadImage(data: ArrayBuffer, filename: string, mimeType: string): Promise<string> {
		const upload = await this.prepareImageUpload(data, filename, mimeType);
		const token = await this.generateToken();
		const url = `${this.apiUrl}/ghost/api/admin/images/upload/`;
		const boundary = `----GhostWriterManager${Math.random().toString(16).slice(2)}`;

		const encoder = new TextEncoder();
		const head = encoder.encode(
			`--${boundary}\r\n` +
			`Content-Disposition: form-data; name="file"; filename="${this.escapeMultipartFilename(upload.filename)}"\r\n` +
			`Content-Type: ${upload.mimeType}\r\n\r\n`
		);
		const tail = encoder.encode(`\r\n--${boundary}--\r\n`);
		const image = new Uint8Array(upload.data);

		const body = new Uint8Array(head.length + image.length + tail.length);
		body.set(head, 0);
		body.set(image, head.length);
		body.set(tail, head.length + image.length);

		const response = await requestUrl({
			url,
			method: 'POST',
			headers: {
				'Authorization': `Ghost ${token}`,
				'Content-Type': `multipart/form-data; boundary=${boundary}`,
				'Accept-Version': 'v5.0'
			},
			body: body.buffer,
			throw: false
		});

		if (response.status !== 201 && response.status !== 200) {
			if (response.status === 413) {
				throw new Error(`Image upload failed: ${response.status}. The image is still too large for this Ghost endpoint after client compression (${this.formatBytes(upload.data.byteLength)} from ${this.formatBytes(upload.originalBytes)}). Use a smaller image or enable the large-photo upload proxy.`);
			}
			throw new Error(`Image upload failed: ${response.status} ${response.text}`);
		}

		const uploaded = (response.json as { images?: { url: string }[] })?.images?.[0]?.url;
		if (!uploaded) {
			throw new Error(`Image upload returned no URL: ${response.text}`);
		}
		return uploaded;
	}

	private async prepareImageUpload(data: ArrayBuffer, filename: string, mimeType: string): Promise<PreparedImageUpload> {
		const originalBytes = data.byteLength;
		const base: PreparedImageUpload = { data, filename, mimeType, originalBytes };

		if (originalBytes < LARGE_IMAGE_THRESHOLD_BYTES || !COMPRESSIBLE_IMAGE_TYPES.has(mimeType)) {
			return base;
		}

		try {
			const compressed = await this.compressRasterImage(data, filename, mimeType);
			if (compressed.data.byteLength < originalBytes) {
				console.debug(
					`[Ghost Images] Compressed ${filename} from ${this.formatBytes(originalBytes)} to ${this.formatBytes(compressed.data.byteLength)}`
				);
				return compressed;
			}
		} catch (error) {
			console.warn(`[Ghost Images] Could not compress ${filename}; uploading original`, error);
		}

		return base;
	}

	private async compressRasterImage(data: ArrayBuffer, filename: string, mimeType: string): Promise<PreparedImageUpload> {
		const image = await this.loadImage(data, mimeType);
		const naturalWidth = image.naturalWidth || image.width;
		const naturalHeight = image.naturalHeight || image.height;
		if (!naturalWidth || !naturalHeight) {
			throw new Error('Image has no readable dimensions');
		}

		let maxDimension = Math.min(MAX_UPLOAD_IMAGE_DIMENSION, Math.max(naturalWidth, naturalHeight));
		let best: Blob | null = null;

		for (let pass = 0; pass < 8; pass++) {
			const scale = Math.min(1, maxDimension / Math.max(naturalWidth, naturalHeight));
			const width = Math.max(1, Math.round(naturalWidth * scale));
			const height = Math.max(1, Math.round(naturalHeight * scale));
			const canvas = this.drawImageToCanvas(image, width, height);

			for (const quality of [0.86, 0.78, 0.7, 0.62]) {
				const blob = await this.canvasToBlob(canvas, 'image/jpeg', quality);
				if (!best || blob.size < best.size) {
					best = blob;
				}
				if (blob.size <= TARGET_IMAGE_BYTES) {
					return {
						data: await this.blobToArrayBuffer(blob),
						filename: this.withJpegExtension(filename),
						mimeType: 'image/jpeg',
						originalBytes: data.byteLength
					};
				}
			}

			if (maxDimension <= MIN_UPLOAD_IMAGE_DIMENSION) {
				break;
			}
			maxDimension = Math.max(MIN_UPLOAD_IMAGE_DIMENSION, Math.floor(maxDimension * 0.8));
		}

		if (!best) {
			throw new Error('Canvas export failed');
		}

		return {
			data: await this.blobToArrayBuffer(best),
			filename: this.withJpegExtension(filename),
			mimeType: 'image/jpeg',
			originalBytes: data.byteLength
		};
	}

	private loadImage(data: ArrayBuffer, mimeType: string): Promise<HTMLImageElement> {
		const blob = new Blob([data], { type: mimeType });
		const url = URL.createObjectURL(blob);
		return new Promise((resolve, reject) => {
			const image = new Image();
			image.onload = () => {
				URL.revokeObjectURL(url);
				resolve(image);
			};
			image.onerror = () => {
				URL.revokeObjectURL(url);
				reject(new Error('Browser could not decode image'));
			};
			image.src = url;
		});
	}

	private drawImageToCanvas(image: HTMLImageElement, width: number, height: number): HTMLCanvasElement {
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const context = canvas.getContext('2d');
		if (!context) {
			throw new Error('Canvas 2D context unavailable');
		}
		context.fillStyle = '#ffffff';
		context.fillRect(0, 0, width, height);
		context.drawImage(image, 0, 0, width, height);
		return canvas;
	}

	private canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
		return new Promise((resolve, reject) => {
			canvas.toBlob((blob) => {
				if (blob) {
					resolve(blob);
				} else {
					reject(new Error('Canvas export returned no data'));
				}
			}, type, quality);
		});
	}

	private blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => {
				if (reader.result instanceof ArrayBuffer) {
					resolve(reader.result);
				} else {
					reject(new Error('Blob reader returned non-binary data'));
				}
			};
			reader.onerror = () => reject(reader.error ?? new Error('Blob read failed'));
			reader.readAsArrayBuffer(blob);
		});
	}

	private withJpegExtension(filename: string): string {
		return filename.replace(/\.[^/.]+$/, '') + '.jpg';
	}

	private escapeMultipartFilename(filename: string): string {
		return filename.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
	}

	private formatBytes(bytes: number): string {
		const mb = bytes / (1024 * 1024);
		return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
	}

	/**
	 * Look up a post by its slug. Returns null when no post has that slug.
	 * Used to update an existing post instead of creating a duplicate.
	 */
	async getPostBySlug(slug: string): Promise<GhostPost | null> {
		const endpoint = `/posts/slug/${encodeURIComponent(slug)}/?formats=html,lexical&include=tags`;
		const response = await this.makeRequest(endpoint);
		if (response.status === 404) {
			return null;
		}
		if (response.status !== 200) {
			throw new Error(`Failed to look up post by slug: ${response.status} ${response.text}`);
		}
		const data = response.json as { posts: GhostPost[] };
		return data.posts?.[0] ?? null;
	}

	/**
	 * Test connection to Ghost Admin API
	 */
	async testConnection(): Promise<string | null> {
		try {
			// `/site/` is intentionally readable without a valid Admin key on
			// current Ghost releases, so it cannot prove connectivity. Exercise a
			// read-only authenticated posts endpoint first; this catches revoked or
			// database-restored integration keys without changing remote content.
			const authenticated = await this.makeRequest('/posts/?limit=1&fields=id');
			if (authenticated.status !== 200) {
				console.error('Ghost authenticated connection test failed:', authenticated.status, authenticated.text);
				return null;
			}

			const response = await this.makeRequest('/site/');

			if (response.status === 200) {
				const title = (response.json as { site?: { title?: string } })?.site?.title;
				return title && title.trim() ? title.trim() : 'Ghost';
			}

			console.error('Ghost connection test failed:', response.status, response.text);
			return null;
		} catch (error) {
			console.error('Ghost connection test error:', error);
			return null;
		}
	}

	/**
	 * Get all posts
	 */
	async getPosts(filter?: string, limit: number | 'all' = 15, order?: string): Promise<GhostPost[]> {
		try {
			let endpoint = `/posts/?formats=html,lexical&include=tags&limit=${limit}`;
			if (filter) {
				endpoint += `&filter=${encodeURIComponent(filter)}`;
			}
			if (order) {
				endpoint += `&order=${encodeURIComponent(order)}`;
			}

			const response = await this.makeRequest(endpoint);

			if (response.status !== 200) {
				throw new Error(`Failed to fetch posts: ${response.status} ${response.text}`);
			}

			const data = response.json as { posts: GhostPost[] };
			return data.posts || [];
		} catch (error) {
			console.error('Error fetching posts:', error);
			throw error;
		}
	}

	/**
	 * Status and timestamps of every post, without bodies: what a list needs to
	 * date its rows, at a fraction of the cost of `getPosts`.
	 */
	async getPostTimes(): Promise<{ id: string; status: string; published_at: string | null; updated_at: string | null }[]> {
		const response = await this.makeRequest('/posts/?fields=id,status,published_at,updated_at&limit=all');
		if (response.status !== 200) {
			throw new Error(`Failed to fetch post times: ${response.status} ${response.text}`);
		}
		const data = response.json as {
			posts?: { id: string; status: string; published_at: string | null; updated_at: string | null }[];
		};
		return data.posts ?? [];
	}

	/**
	 * Get a single post by ID
	 */
	async getPost(postId: string): Promise<GhostPost> {
		try {
			const endpoint = `/posts/${postId}/?formats=html,lexical&include=tags`;
			const response = await this.makeRequest(endpoint);

			if (response.status === 404) {
				throw new GhostPostNotFoundError(postId);
			}
			if (response.status !== 200) {
				throw new Error(`Failed to fetch post: ${response.status} ${response.text}`);
			}

			const data = response.json as { posts: GhostPost[] };
			return data.posts[0];
		} catch (error) {
			console.error('Error fetching post:', error);
			throw error;
		}
	}

	/**
	 * Create a new post
	 */
	async createPost(post: GhostPostWrite): Promise<GhostPost> {
		try {
			const response = await this.makeRequest('/posts/', 'POST', { posts: [post] });

			if (response.status !== 201) {
				throw new Error(`Failed to create post: ${response.status} ${response.text}`);
			}

			const data = response.json as { posts: GhostPost[] };
			return data.posts[0];
		} catch (error) {
			console.error('Error creating post:', error);
			throw error;
		}
	}

	/**
	 * Update an existing post
	 */
	async updatePost(
		postId: string,
		post: GhostPostWrite,
		options: GhostPostUpdateOptions = { visibility: 'visible-hash', verifyRemoteContent: true }
	): Promise<GhostPostUpdateResult> {
		try {
			// First, get the current post to retrieve updated_at
			const currentPost = await this.getPost(postId);
			const initialProvenance = extractHiddenPublicationProvenance(post.codeinjection_head);
			if (!initialProvenance) {
				throw new Error('Outbound post is missing valid Omnighost publication provenance');
			}
			// Recompute the outbound digest before it participates in Git-version
			// selection; the caller's embedded block is transport, not authority.
			const canonicalOutbound = await preparePublicationProvenance(
				post,
				options.visibility,
				{ gitCommit: initialProvenance.gitCommit },
				options.presentation
			);
			const version = selectPublicationVersion(canonicalOutbound.provenance, currentPost.codeinjection_head, {
				allowedExistingGitCommit: options.allowedExistingGitCommit,
				currentVisible: extractTrailingVisiblePublicationProvenance(currentPost.lexical)
			});
			let requestedPost: GhostPostWrite;
			let unchanged: boolean;
			let embeddedDigestIsStale = false;

			if (options.verifyRemoteContent) {
				const comparison = await compareManagedPublicationState({
					desired: post,
					current: currentPost,
					currentCodeInjectionHead: currentPost.codeinjection_head,
					visibility: options.visibility,
					presentation: options.presentation,
					gitCommit: version.gitCommit
				});
				requestedPost = {
					...post,
					lexical: comparison.desired.lexical,
					codeinjection_head: comparison.desiredCodeInjectionHead
				};
				unchanged = comparison.unchanged && this.postMatchesUpdate(currentPost, requestedPost);
				embeddedDigestIsStale = comparison.embeddedDigestIsStale;
			} else {
				const desired = await preparePublicationProvenance(
					post,
					options.visibility,
					version,
					options.presentation
				);
				requestedPost = {
					...post,
					lexical: desired.lexical,
					codeinjection_head: mergeHiddenPublicationProvenance(
						currentPost.codeinjection_head,
						desired.provenance
					)
				};
				unchanged = storedPublicationProvenanceMatches(
					currentPost.lexical,
					currentPost.codeinjection_head,
					requestedPost.lexical,
					requestedPost.codeinjection_head
				);
			}
			if (unchanged) {
				console.debug(`[Ghost API] Post ${postId} is unchanged; skipping update`);
				return { post: currentPost, changed: false };
			}
			if (embeddedDigestIsStale) {
				console.debug(`[Ghost API] Post ${postId} changed in Ghost; embedded publication hash is stale`);
			}

			// Include updated_at from current post for version control
			const postWithVersion = {
				...requestedPost,
				updated_at: currentPost.updated_at
			};

			console.debug('[Ghost API] Sending update with fields:', Object.keys(postWithVersion));
			console.debug('[Ghost API] Excerpt value:', postWithVersion.custom_excerpt);
			console.debug('[Ghost API] Full post data:', JSON.stringify(postWithVersion, null, 2).substring(0, 500));

			const response = await this.makeRequest(`/posts/${postId}/`, 'PUT', { posts: [postWithVersion] });

			if (response.status !== 200) {
				throw new Error(`Failed to update post: ${response.status} ${response.text}`);
			}

			const data = response.json as { posts: GhostPost[] };
			return { post: data.posts[0], changed: true };
		} catch (error) {
			console.error('Error updating post:', error);
			throw error;
		}
	}

	/**
	 * Delete a post
	 */
	async deletePost(postId: string): Promise<void> {
		try {
			const response = await this.makeRequest(`/posts/${postId}/`, 'DELETE');

			if (response.status !== 204) {
				throw new Error(`Failed to delete post: ${response.status} ${response.text}`);
			}
		} catch (error) {
			console.error('Error deleting post:', error);
			throw error;
		}
	}
}
