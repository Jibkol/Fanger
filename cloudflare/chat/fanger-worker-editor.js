// cloudflare/chat/authorize.js
const UUID$2 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function authorizeSession({ authorization, sessionId, url, publishableKey, fetchImpl = fetch, now = Date.now() }) {
	if (!/^Bearer [A-Za-z0-9._-]+$/.test(authorization || "") || !UUID$2.test(sessionId || "")) return {
		ok: false,
		reason: "unauthorized"
	};
	if (url !== "https://osbybpdzrvgzxzfvubad.supabase.co" || !publishableKey) return {
		ok: false,
		reason: "not_configured"
	};
	const headers = {
		authorization,
		apikey: publishableKey
	};
	try {
		const userResponse = await fetchImpl(`${url}/auth/v1/user`, {
			headers,
			signal: AbortSignal.timeout(5e3)
		});
		if (!userResponse.ok) return {
			ok: false,
			reason: "unauthorized"
		};
		const user = await userResponse.json();
		if (!UUID$2.test(user?.id || "")) return {
			ok: false,
			reason: "unauthorized"
		};
		const response = await fetchImpl(`${url}/rest/v1/chat_sessions?${new URLSearchParams({
			id: `eq.${sessionId}`,
			select: "id,participant_a,participant_b,status,expires_at",
			limit: "1"
		})}`, {
			headers,
			signal: AbortSignal.timeout(5e3)
		});
		if (!response.ok) return {
			ok: false,
			reason: "unavailable"
		};
		const rows = await response.json();
		if (!Array.isArray(rows) || rows.length !== 1) return {
			ok: false,
			reason: "unauthorized"
		};
		const room = rows[0], expiry = Date.parse(room.expires_at);
		if (room.id !== sessionId || ![room.participant_a, room.participant_b].includes(user.id) || room.status !== "active" || !Number.isFinite(expiry) || expiry <= now) return {
			ok: false,
			reason: "unauthorized"
		};
		return {
			ok: true,
			userId: user.id,
			sessionId: room.id,
			expiresAt: room.expires_at
		};
	} catch {
		return {
			ok: false,
			reason: "unavailable"
		};
	}
}
// cloudflare/chat/room.js
const PROJECT$1 = "https://osbybpdzrvgzxzfvubad.supabase.co";
const UUID$1 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BYTES = 8192;
var RoomProtocol = class {
	constructor({ env, fetchImpl = fetch, now = () => Date.now() }) {
		this.env = env;
		this.fetchImpl = fetchImpl;
		this.now = now;
		this.clients = /* @__PURE__ */ new Map();
		this.sessionId = null;
		this.expectedSessionId = null;
	}
	remove(socket) {
		this.clients.delete(socket);
	}
	close(socket, code = 1008, reason = "Unauthorized") {
		this.remove(socket);
		try {
			socket.close(code, reason);
		} catch {}
	}
	reply(socket, obj) {
		try {
			socket.send(JSON.stringify(obj));
			return true;
		} catch {
			this.remove(socket);
			return false;
		}
	}
	async check(client) {
		return authorizeSession({
			authorization: client.authorization,
			sessionId: client.sessionId,
			url: PROJECT$1,
			publishableKey: this.env.SUPABASE_PUBLISHABLE_KEY,
			fetchImpl: this.fetchImpl,
			now: this.now()
		});
	}
	async message(socket, raw) {
		if (typeof raw !== "string" || new TextEncoder().encode(raw).length > MAX_BYTES) {
			this.close(socket, 1009, "Invalid message");
			return;
		}
		let data;
		try {
			data = JSON.parse(raw);
		} catch {
			this.close(socket, 1008, "Invalid message");
			return;
		}
		if (!data || typeof data !== "object" || Array.isArray(data)) {
			this.close(socket);
			return;
		}
		let client = this.clients.get(socket);
		if (!client) {
			if (data.type !== "authenticate" || this.expectedSessionId && data.sessionId !== this.expectedSessionId || !UUID$1.test(data.sessionId || "") || typeof data.token !== "string" || data.token.length > 4096 || this.clients.size >= 8) {
				this.close(socket);
				return;
			}
			client = {
				sessionId: data.sessionId,
				authorization: `Bearer ${data.token}`,
				lastSend: 0
			};
			const auth = await this.check(client);
			if (!auth.ok || this.sessionId && this.sessionId !== data.sessionId) {
				this.close(socket);
				return;
			}
			this.sessionId = data.sessionId;
			client.userId = auth.userId;
			this.clients.set(socket, client);
			this.reply(socket, { type: "ready" });
			return;
		}
		if (data.type !== "send" || !UUID$1.test(data.clientMessageId || "") || typeof data.body !== "string") {
			this.reply(socket, {
				type: "error",
				error: "invalid_request"
			});
			return;
		}
		const now = this.now();
		if (client.lastSend && now - client.lastSend < 500) {
			this.reply(socket, {
				type: "error",
				error: "rate_limited",
				clientMessageId: data.clientMessageId
			});
			return;
		}
		client.lastSend = now;
		const req = new Request("https://room.internal/v1/messages", {
			method: "POST",
			headers: {
				authorization: client.authorization,
				"content-type": "application/json"
			},
			body: JSON.stringify({
				sessionId: client.sessionId,
				clientMessageId: data.clientMessageId,
				body: data.body,
				replyTo: data.replyTo ?? null
			})
		});
		const result = await createHandler(this.fetchImpl)(req, this.env);
		if (!result.ok) {
			this.reply(socket, {
				type: "error",
				error: "message_not_confirmed",
				clientMessageId: data.clientMessageId
			});
			return;
		}
		const { message } = await result.json();
		let failedRecipients = 0;
		await Promise.all([...this.clients].map(async ([target, recipient]) => {
			if (!(await this.check(recipient)).ok) {
				this.close(target);
				if (target !== socket) failedRecipients++;
				return;
			}
			if (!this.reply(target, {
				type: "message",
				message
			}) && target !== socket) failedRecipients++;
		}));
		if (failedRecipients && this.clients.has(socket)) this.reply(socket, {
			type: "warning",
			warning: "partial_delivery",
			clientMessageId: data.clientMessageId
		});
	}
};
var ChatRoom = class {
	constructor(state, env) {
		this.state = state;
		this.protocol = new RoomProtocol({ env });
	}
	async fetch(request) {
		if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("Upgrade required", { status: 426 });
		const target = new URL(request.url).pathname.slice(10);
		if (!UUID$1.test(target) || this.protocol.expectedSessionId && this.protocol.expectedSessionId !== target) return new Response("Bad request", { status: 400 });
		this.protocol.expectedSessionId = target;
		const pair = new WebSocketPair();
		const client = pair[0], server = pair[1];
		server.accept();
		const timeout = setTimeout(() => {
			if (!this.protocol.clients.has(server)) this.protocol.close(server, 1008, "Authentication timeout");
		}, 5e3);
		let pending = Promise.resolve(), queued = 0;
		server.addEventListener("message", (event) => {
			if (++queued > 10) {
				this.protocol.close(server, 1008, "Rate limited");
				return;
			}
			pending = pending.then(() => this.protocol.message(server, event.data)).catch(() => this.protocol.close(server, 1011, "Service unavailable")).finally(() => queued--);
		});
		server.addEventListener("close", () => {
			clearTimeout(timeout);
			this.protocol.remove(server);
		});
		server.addEventListener("error", () => {
			clearTimeout(timeout);
			this.protocol.remove(server);
		});
		return new Response(null, {
			status: 101,
			webSocket: client
		});
	}
};
// cloudflare/chat/worker.js
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROJECT = "https://osbybpdzrvgzxzfvubad.supabase.co";
function createHandler(fetchImpl = fetch) {
	return async function handle(request, env) {
		const origin = request.headers.get("origin");
		const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
		const cors = origin && allowed.includes(origin) ? {
			"Access-Control-Allow-Origin": origin,
			"Vary": "Origin",
			"Access-Control-Allow-Headers": "authorization, content-type",
			"Access-Control-Allow-Methods": "POST, OPTIONS"
		} : {};
		const response = (status, data) => new Response(JSON.stringify(data), {
			status,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "no-store",
				"X-Content-Type-Options": "nosniff",
				...cors
			}
		});
		if (origin && !allowed.includes(origin)) return response(403, { error: "origin_not_allowed" });
		if (request.method === "OPTIONS") return new Response(null, {
			status: 204,
			headers: cors
		});
		if (request.method !== "POST") return response(405, { error: "method_not_allowed" });
		if (new URL(request.url).pathname !== "/v1/messages") return response(404, { error: "not_found" });
		const length = request.headers.get("content-length");
		if (length && (!/^\d+$/.test(length) || Number(length) > 8192)) return response(413, { error: "too_large" });
		let data;
		try {
			const text = await request.text();
			if (new TextEncoder().encode(text).length > 8192) return response(413, { error: "too_large" });
			data = JSON.parse(text);
		} catch {
			return response(400, { error: "invalid_request" });
		}
		if (!data || !UUID.test(data.sessionId || "") || !UUID.test(data.clientMessageId || "") || typeof data.body !== "string" || !data.body.trim() || [...data.body].length > 2e3 || data.replyTo != null && !UUID.test(data.replyTo)) return response(400, { error: "invalid_request" });
		const authorization = request.headers.get("authorization");
		const key = env.SUPABASE_PUBLISHABLE_KEY;
		const check = await authorizeSession({
			authorization,
			sessionId: data.sessionId,
			url: PROJECT,
			publishableKey: key,
			fetchImpl
		});
		if (!check.ok) return response(check.reason === "unauthorized" ? 403 : 503, { error: check.reason });
		try {
			const upstream = await fetchImpl(PROJECT + "/rest/v1/rpc/send_fanger_message", {
				method: "POST",
				headers: {
					authorization,
					apikey: key,
					"Content-Type": "application/json"
				},
				body: JSON.stringify({
					p_session_id: data.sessionId,
					p_client_message_id: data.clientMessageId,
					p_body: data.body,
					p_reply_to: data.replyTo ?? null
				}),
				signal: AbortSignal.timeout(8e3)
			});
			if (!upstream.ok) return response(502, { error: "message_not_confirmed" });
			const payload = await upstream.json();
			const message = Array.isArray(payload) ? payload.length === 1 ? payload[0] : null : payload;
			if (!message || message.session_id !== data.sessionId || message.sender_id !== check.userId || message.client_message_id !== data.clientMessageId) return response(502, { error: "message_not_confirmed" });
			return response(200, { message });
		} catch {
			return response(503, { error: "message_not_confirmed" });
		}
	};
}
function createRouter(fetchImpl = fetch) {
	return async function route(request, env) {
		const url = new URL(request.url);
		if (url.pathname.startsWith("/v1/rooms/")) {
			const sessionId = url.pathname.slice(10), origin = request.headers.get("origin");
			const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
			if (!UUID.test(sessionId) || url.search || request.method !== "GET" || request.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response("Bad request", { status: 400 });
			if (!origin || !allowed.includes(origin)) return new Response("Forbidden", { status: 403 });
			if (!env.CHAT_ROOMS) return new Response("Unavailable", { status: 503 });
			const id = env.CHAT_ROOMS.idFromName(sessionId);
			return env.CHAT_ROOMS.get(id).fetch(request);
		}
		return createHandler(fetchImpl)(request, env);
	};
}
var worker_default = { fetch(request, env) {
	return createRouter()(request, env);
} };
export { ChatRoom, createHandler, createRouter, worker_default as default };
