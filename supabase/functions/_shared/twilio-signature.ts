// Checks that a webhook really came from Twilio.
// Twilio signs form posts as base64(HMAC-SHA1(authToken, url + each param
// name+value, sorted by name)). `url` must be the exact public address Twilio
// was given (including any query string).
export async function isValidTwilioSignature(
	authToken: string,
	url: string,
	params: URLSearchParams,
	signature: string,
): Promise<boolean> {
	if (!authToken || !signature) return false;
	const data =
		url +
		[...params.keys()]
			.sort()
			.map((k) => k + (params.get(k) ?? ""))
			.join("");
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(authToken),
		{ name: "HMAC", hash: "SHA-1" },
		false,
		["sign"],
	);
	const sig = await crypto.subtle.sign(
		"HMAC",
		key,
		new TextEncoder().encode(data),
	);
	const expected = btoa(String.fromCharCode(...new Uint8Array(sig)));
	return timingSafeEqual(expected, signature);
}

// Compares every character, so the time taken doesn't reveal how much matched.
function timingSafeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}
