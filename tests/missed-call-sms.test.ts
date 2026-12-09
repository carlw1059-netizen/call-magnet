// Tests for CallMagnet's core job: a missed call triggers an SMS reply.
//
// These run the REAL edge function code (twilio-missed-call and
// send-missed-call-sms) exactly as deployed. Only the outside world is fake:
// a fake database (Supabase) and a fake Twilio. No real SMS is sent and no
// real data is read or written.
//
// Each test plays the part of the Twilio Studio flow:
//   1. call twilio-missed-call  (records the missed call, returns sms_event_id)
//   2. call send-missed-call-sms (sends the SMS reply to the caller)
//
// Run: deno test -A tests/

import { assert, assertEquals } from "jsr:@std/assert@1";

// ── Fake settings (never real secrets) ─────────────────────────────────────
const SUPA = "https://fake-project.supabase.co";
const AUTH_TOKEN = "test-twilio-auth-token";
Deno.env.set("SUPABASE_URL", SUPA);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-key");
Deno.env.set("TWILIO_AUTH_TOKEN", AUTH_TOKEN);
Deno.env.set("TWILIO_ACCOUNT_SID", "ACtest");

const CLIENT_NUMBER = "+61400000001"; // the business's Twilio number
const CALLER = "+61411222333"; // a normal mobile caller
const TEMPLATE = "Sorry we missed your call! Book here: [LINK]";

// ── Fake outside world ─────────────────────────────────────────────────────
type Sms = { To: string; From: string; Body: string };
let sent: Sms[] = []; // every SMS the code asked Twilio to send
let events = new Map<string, Record<string, unknown>>(); // fake sms_events table

function reset() {
	sent = [];
	events = new Map();
}

const client = {
	id: "client-1",
	business_name: "Acme Plumbing",
	schedule_enabled: false,
	twilio_number: CLIENT_NUMBER,
	twilio_number_2: null,
	manual_line_override: null,
	middle_man_enabled: true,
	middle_man_slug: "acme-plumbing",
	sms_included: 50,
};

const reply = (status: number, body?: unknown, headers: HeadersInit = {}) =>
	new Response(body === undefined ? null : JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json", ...headers },
	});

globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
	const url = new URL(input instanceof Request ? input.url : String(input));
	const method = (init?.method ?? "GET").toUpperCase();
	const query = decodeURIComponent(url.search);
	const idParam = url.searchParams.get("id")?.replace(/^eq\./, "");

	// Fake Supabase database
	if (url.origin === SUPA) {
		const table = url.pathname.replace("/rest/v1/", "");
		if (table === "clients") return reply(200, query.includes(CLIENT_NUMBER) ? [client] : []);
		if (table === "opt_outs") return reply(200, []);
		if (table === "unsubscribe_tokens") return reply(201);
		if (table === "sms_events") {
			if (method === "POST") {
				const row = JSON.parse(String(init?.body));
				for (const r of events.values()) {
					if (r.twilio_call_sid === row.twilio_call_sid) return reply(409, { code: "23505" });
				}
				const id = crypto.randomUUID();
				events.set(id, { id, ...row });
				return reply(201, [{ id }]);
			}
			if (method === "HEAD") return reply(200, undefined, { "content-range": `*/${events.size}` });
			if (method === "PATCH" && idParam && events.has(idParam)) {
				Object.assign(events.get(idParam)!, JSON.parse(String(init?.body)));
				return reply(204);
			}
			if (method === "GET") {
				return reply(200, [...events.values()].filter((r) => !idParam || r.id === idParam));
			}
		}
		return reply(404, { error: `fake db: unhandled ${method} ${table}` });
	}

	// Fake Twilio Lookup (is this a mobile?)
	if (url.hostname === "lookups.twilio.com") {
		const num = decodeURIComponent(url.pathname.split("/").pop()!);
		if (!/^\+\d{8,15}$/.test(num)) return reply(404, { code: 20404, message: "Not found" });
		return reply(200, { line_type_intelligence: { type: "mobile" } });
	}

	// Fake Twilio Messages API (send an SMS)
	if (url.hostname === "api.twilio.com" && method === "POST") {
		const p = new URLSearchParams(String(init?.body));
		sent.push({ To: p.get("To")!, From: p.get("From")!, Body: p.get("Body")! });
		if (!/^\+\d{8,15}$/.test(p.get("To")!)) {
			return reply(400, { code: 21211, message: "Invalid 'To' Phone Number" });
		}
		return reply(201, { sid: `SM${sent.length}`, status: "queued" });
	}

	return reply(200, {}); // anything else (e.g. alert emails) — ignore
};

// ── Load the real edge functions, capturing their request handlers ────────
type Handler = (req: Request) => Promise<Response>;
let captured: Handler | null = null;
// @ts-ignore: replace Deno.serve so importing a function hands us its handler
Deno.serve = (h: Handler) => {
	captured = h;
	return {} as Deno.HttpServer;
};
await import("../supabase/functions/twilio-missed-call/index.ts");
const missedCallFn = captured!;
await import("../supabase/functions/send-missed-call-sms/index.ts");
const sendSmsFn = captured!;

// ── Build requests signed the way Twilio signs them ────────────────────────
async function twilioSignature(message: string): Promise<string> {
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(AUTH_TOKEN),
		{ name: "HMAC", hash: "SHA-1" },
		false,
		["sign"],
	);
	const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
	return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

async function callMissedCall(params: Record<string, string>) {
	const url = `${SUPA}/functions/v1/twilio-missed-call`;
	const sorted = Object.keys(params).sort().map((k) => k + params[k]).join("");
	const res = await missedCallFn(
		new Request(url, {
			method: "POST",
			headers: {
				"Content-Type": "application/x-www-form-urlencoded",
				"X-Twilio-Signature": await twilioSignature(url + sorted),
			},
			body: new URLSearchParams(params).toString(),
		}),
	);
	return { status: res.status, body: await res.json() };
}

async function callSendSms(payload: Record<string, string>) {
	const body = JSON.stringify(payload);
	const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)))]
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
	const url = `${SUPA}/functions/v1/send-missed-call-sms?bodySHA256=${hash}`;
	const res = await sendSmsFn(
		new Request(url, {
			method: "POST",
			headers: { "Content-Type": "application/json", "X-Twilio-Signature": await twilioSignature(url) },
			body,
		}),
	);
	const out = { status: res.status, body: await res.json() };
	await new Promise((r) => setTimeout(r, 10)); // let background database updates finish
	return out;
}

// Plays the Twilio Studio flow for one missed call.
async function missedCall(extra: Record<string, string> = {}, from = CALLER, callSid = "CA0001") {
	const step1 = await callMissedCall({ CallSid: callSid, From: from, To: CLIENT_NUMBER, ...extra });
	const step2 = await callSendSms({
		customer_number: from,
		client_twilio_number: CLIENT_NUMBER,
		customer_sms_template: TEMPLATE,
		sms_event_id: step1.body.sms_event_id ?? "",
	});
	return { step1, step2 };
}

// ── The four tests ─────────────────────────────────────────────────────────

Deno.test("1. Normal case: missed call sends one SMS to the caller", async () => {
	reset();
	const { step1, step2 } = await missedCall();

	assertEquals(step1.status, 200, "missed call should be recorded");
	assert(step1.body.sms_event_id, "missed call should return an event id");
	assertEquals(step2.status, 200, "SMS step should succeed");
	assertEquals(sent.length, 1, "exactly one SMS should be sent");
	assertEquals(sent[0].To, CALLER, "SMS goes to the caller");
	assertEquals(sent[0].From, CLIENT_NUMBER, "SMS comes from the business's number");
	assert(sent[0].Body.includes("https://cm1.au/acme-plumbing"), "SMS contains the booking link");
	assert(!sent[0].Body.includes("[LINK]"), "placeholder is replaced");
	assert(!sent[0].Body.includes("callmagnet.com.au"), "SMS never mentions callmagnet.com.au");
	assertEquals(events.get(step1.body.sms_event_id)?.twilio_message_sid, "SM1", "event row is linked to the SMS");
});

Deno.test("2. No answer: call rang out unanswered, caller still gets one SMS", async () => {
	reset();
	const { step1, step2 } = await missedCall({ CallStatus: "no-answer", DialCallStatus: "no-answer" });

	assertEquals(step1.status, 200);
	assertEquals(step2.status, 200);
	assertEquals(sent.length, 1, "exactly one SMS should be sent");
	assertEquals(sent[0].To, CALLER);
});

Deno.test("3. Number blocked: caller hid their number, no SMS attempted and no error", async () => {
	reset();
	// Twilio reports a withheld / private caller ID as "anonymous".
	const { step1, step2 } = await missedCall({}, "anonymous");

	assert(step1.status < 500, `recording step should not crash (got ${step1.status})`);
	assertEquals(sent.length, 0, `no SMS should be attempted to a hidden number (tried to send to: ${sent.map((s) => s.To).join(", ")})`);
	assert(step2.status < 500, `SMS step should not error (got ${step2.status}: ${JSON.stringify(step2.body)})`);
});

Deno.test("4. Sent twice by mistake: same call arrives twice, caller gets only one SMS", async () => {
	reset();
	// Twilio retries a webhook / Studio flow runs twice for the SAME call (same CallSid).
	await missedCall({}, CALLER, "CA-DUPLICATE");
	await missedCall({}, CALLER, "CA-DUPLICATE");

	assertEquals(events.size, 1, "the call should only be recorded once");
	assertEquals(sent.length, 1, `caller should get one SMS, but got ${sent.length}`);
});
