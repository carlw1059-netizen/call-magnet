// Branch previews (18 Dec): every branch except main gets its own preview copy
// of the app on <branch>.callmagnet-app.pages.dev. These checks fail if a preview
// could ever replace the live app, or the live deploy stops being main-only.
import { assert, assertEquals } from "jsr:@std/assert";

const preview = () => Deno.readTextFile(".github/workflows/deploy-preview.yml");
const live = () => Deno.readTextFile(".github/workflows/deploy-app.yml");
const credFiles = (yml: string) => yml.match(/s\|%%SUPABASE_ANON_KEY%%\|\$SUPABASE_ANON_KEY\|g" ([^\n]+)/)![1].trim();

Deno.test("preview runs on every branch push except main", async () => {
	const y = await preview();
	assert(/on:\s*\n\s*push:\s*\n\s*branches-ignore:\s*\n\s*- main\s*\n/.test(y), "push trigger must ignore main");
	assert(y.includes("- 'cm1site/**'"), "must skip cm1site-only pushes like the live deploy");
	assert(!/workflow_dispatch|pull_request|schedule/.test(y), "no other triggers");
});

Deno.test("preview refuses main and passes the branch name safely", async () => {
	const y = await preview();
	assert(y.includes("BRANCH: ${{ github.ref_name }}"), "branch name comes in through an env var");
	assert(/if \[ "\$BRANCH" = "main" \]; then[^\n]*exit 1/.test(y), "guard must stop on main");
	assert(/pages deploy \. --project-name=callmagnet-app --branch="\$BRANCH"/.test(y), "deploy must use the quoted branch");
	assertEquals(y.split("${{ github.ref_name }}").length - 1, 1, "branch name used nowhere else raw");
});

Deno.test("preview fills in the same credentials as the live deploy", async () => {
	assertEquals(credFiles(await preview()), credFiles(await live()));
});

Deno.test("preview pages get the red PREVIEW bar", async () => {
	const y = await preview();
	assert(y.includes("PREVIEW - real data"), "bar text");
	assert(/sed -i [^\n]*<\/body>[^\n]*\*\.html admin\/\*\.html/.test(y), "bar added to every page before </body>");
});

Deno.test("live deploy still runs on main only", async () => {
	const y = await live();
	assert(/push:\s*\n\s*branches:\s*\n\s*- main\s*\n\s*paths-ignore/.test(y));
	assert(!y.includes("--branch"), "live deploy unchanged");
	assert(!y.includes("PREVIEW"), "live app never gets the bar");
});
