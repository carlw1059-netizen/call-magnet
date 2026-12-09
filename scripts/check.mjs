// CallMagnet automatic checks. No dependencies.
//   node scripts/check.mjs        -> checks the files in this repo (runs before every push)
//   node scripts/check.mjs live   -> checks the live sites are up (runs on GitHub on a timer)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const fails = [];
const fail = (msg) => fails.push(msg);
const read = (f) => readFileSync(f, "utf8");
const git = (...a) => {
	try {
		return execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
	} catch {
		return null;
	}
};
// every local .js/.css reference in an html string -> [{ path, v }]
const refs = (html) =>
	[...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))(?:\?v=([^"]*))?"/g)].map((m) => ({ path: m[1], v: m[2] }));
const middlemanV = (html) => refs(html).find((r) => r.path.endsWith("middleman.js"))?.v;

async function live() {
	const urls = [
		"https://app.callmagnet.com.au/",
		"https://app.callmagnet.com.au/assets/js/dashboard.js",
		"https://app.callmagnet.com.au/admin/clients.html",
		"https://callmagnet.com.au/",
		"https://cm1.au/assets/js/middleman.js",
	];
	for (const u of urls) {
		try {
			const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
			const body = await r.text();
			if (r.status !== 200) fail(`${u} returned ${r.status}`);
			else if (body.length < 200) fail(`${u} is nearly empty`);
			else if (body.includes("%%SUPABASE")) fail(`${u} is live without its Supabase keys filled in`);
		} catch (e) {
			fail(`${u} did not respond: ${e.message}`);
		}
	}
}

function repo() {
	// 1. Every site script must parse. A syntax error kills the whole page.
	const scripts = [
		...readdirSync("assets/js").map((f) => `assets/js/${f}`),
		"admin/admin-nav.js",
		"service-worker.js",
		"cm1site/sw.js",
	].filter((f) => f.endsWith(".js"));
	for (const f of scripts) {
		try {
			execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
		} catch (e) {
			fail(`${f} has a syntax error:\n${String(e.stderr).split("\n").slice(0, 4).join("\n")}`);
		}
	}

	const b = read("b.html");
	const cb = read("cm1site/b.html");

	// 2. No staging links in production pages.
	for (const [name, html] of [["b.html", b], ["cm1site/b.html", cb]])
		if (html.includes("staging")) fail(`${name} contains "staging"`);

	// 3. cm1site/b.html must use absolute URLs.
	for (const r of refs(cb)) if (!r.path.startsWith("https://")) fail(`cm1site/b.html uses a relative URL: ${r.path}`);

	// 4. middleman.js version must match in both b.html files, and both copies of the file must match.
	if (middlemanV(b) !== middlemanV(cb))
		fail(`middleman.js version differs: b.html=${middlemanV(b)} cm1site/b.html=${middlemanV(cb)}`);
	for (const f of ["assets/js/middleman.js", "assets/css/middleman.css"])
		if (read(f) !== read(`cm1site/${f}`)) fail(`${f} and cm1site/${f} are different`);

	// 5. schedule-test.html must keep its auth gate.
	if (!read("admin/schedule-test.html").includes("getSession")) fail("admin/schedule-test.html has no auth gate");

	// 6. Every local script/style a page loads must exist.
	const pages = [
		...readdirSync(".").filter((f) => f.endsWith(".html")),
		...readdirSync("admin").filter((f) => f.endsWith(".html")).map((f) => `admin/${f}`),
	];
	const pageRefs = pages.map((p) => ({ page: p, refs: refs(read(p)).filter((r) => r.path.startsWith("/")) }));
	for (const { page, refs: rs } of pageRefs)
		for (const r of rs) if (!existsSync(`.${r.path}`)) fail(`${page} loads ${r.path} but that file does not exist`);

	// 7. A changed script/style needs a new ?v= in every page that loads it.
	const base = process.env.CHECK_BASE || "origin/main";
	const changed = (git("diff", "--name-only", base) ?? "").split("\n").filter((f) => /^assets\/.+\.(js|css)$/.test(f));
	for (const f of changed)
		for (const { page, refs: rs } of pageRefs) {
			const now = rs.find((r) => r.path === `/${f}`);
			if (!now) continue;
			const old = refs(git("show", `${base}:${page}`) ?? "").find((r) => r.path === `/${f}`);
			if (old && old.v === now.v) fail(`${f} changed but ${page} still loads ?v=${now.v} — bump it`);
		}
	if (changed.some((f) => f.includes("middleman")) && middlemanV(cb) === middlemanV(git("show", `${base}:cm1site/b.html`) ?? ""))
		fail("middleman changed but cm1site/b.html version was not bumped");
}

if (process.argv[2] === "live") await live();
else repo();

if (fails.length) {
	console.error(`\nCHECKS FAILED (${fails.length}):\n` + fails.map((f) => `  x ${f}`).join("\n") + "\n");
	process.exit(1);
}
console.log("All checks passed.");
