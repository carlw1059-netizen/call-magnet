// Hole 1 (17 Dec 2026): twilio-sms-status believed any request claiming to be
// Twilio. These checks prove the shared signature checker works and that the
// delivery-report program uses it before trusting anything.
import { assert, assertFalse } from "jsr:@std/assert";
import { isValidTwilioSignature } from "../supabase/functions/_shared/twilio-signature.ts";

// Twilio's own published example (token 12345). Expected value worked out
// separately with Python hmac: 0/KCTR6DLpKmkAf8muzZqo1nDgQ=
const TOKEN = "12345";
const URL_ = "https://mycompany.com/myapp.php?foo=1&bar=2";
const PARAMS = new URLSearchParams({
	CallSid: "CA1234567890ABCDE",
	Caller: "+12349013030",
	Digits: "1234",
	From: "+12349013030",
	To: "+18005551212",
});
const GOOD = "0/KCTR6DLpKmkAf8muzZqo1nDgQ=";

Deno.test("real Twilio signature is accepted", async () => {
	assert(await isValidTwilioSignature(TOKEN, URL_, PARAMS, GOOD));
});

Deno.test("wrong signature is refused", async () => {
	assertFalse(await isValidTwilioSignature(TOKEN, URL_, PARAMS, "AAAAAAAAAAAAAAAAAAAAAAAAAAA="));
});

Deno.test("missing signature is refused", async () => {
	assertFalse(await isValidTwilioSignature(TOKEN, URL_, PARAMS, ""));
});

Deno.test("changed details are refused", async () => {
	const tampered = new URLSearchParams(PARAMS);
	tampered.set("Digits", "9999");
	assertFalse(await isValidTwilioSignature(TOKEN, URL_, tampered, GOOD));
});

Deno.test("wrong address is refused", async () => {
	assertFalse(await isValidTwilioSignature(TOKEN, URL_ + "&x=1", PARAMS, GOOD));
});

Deno.test("no auth token means refuse", async () => {
	assertFalse(await isValidTwilioSignature("", URL_, PARAMS, GOOD));
});

Deno.test("twilio-sms-status checks the signature before trusting the report", async () => {
	const src = await Deno.readTextFile("supabase/functions/twilio-sms-status/index.ts");
	const check = src.indexOf("isValidTwilioSignature(");
	const firstDbWrite = src.indexOf("/rest/v1/sms_events");
	const alert = src.indexOf("send-pushover-alert");
	assert(check > 0, "signature check missing");
	assert(check < firstDbWrite && check < alert, "signature must be checked before saving or alerting");
	assert(/status:\s*403/.test(src), "fake reports must be refused with 403");
	// Signed URL must be the public address Twilio was given, not the internal one.
	assert(src.includes("/functions/v1/twilio-sms-status"), "must sign against the public URL");
});
