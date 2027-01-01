// Every correction we make becomes a rule here, so CI refuses the same mistake
// twice. Each rule says which fix it came from. Add one with every fix; never
// delete one to make a build pass. A line can opt out with a comment naming the
// rule, "guard-allow: <id>", on it or the line above, when the exception is real.

/** Class strings and other literals on a line: "…", '…' and `…`. */
const LITERAL = /"([^"\n]*)"|'([^'\n]*)'|`([^`\n]*)`/g;

function literals(line) {
  return [...line.matchAll(LITERAL)].map((match) => match[1] ?? match[2] ?? match[3] ?? "");
}

const tokens = (text) => text.split(/\s+/u).filter(Boolean);

export const RULES = [
  {
    id: "no-whole-logo-pack",
    fix: "25 Dec 2026: the owner found localhost slow. Five platform logos pulled in all of simple-icons, 13 MB on every page in development.",
    message: "Never import simple-icons in a page. Add the one mark to components/brand/platform-marks.ts and its test.",
    files: /(?<!\.test)\.tsx?$/u,
    line: (text) => /from\s+["']simple-icons(\/[\w-]+)?["']/u.test(text),
  },
  {
    id: "no-heavy-first-load",
    fix: "25 Dec 2026 speed pass: every dashboard page carried 60 kB of Supabase it used only for uploads and live updates, and the sign-in pages carried a second copy of zod, 117 kB instead of 26.",
    message: "Load Supabase in the browser with browserSupabase() from @/lib/supabase/on-demand, socket-session and driver.js with import(), and check forms with standardSchemaResolver.",
    files: /src\/(?!lib\/supabase\/|lib\/go-api\/socket-session\.ts|features\/tour\/driver-library\.ts|features\/auth\/components\/header-auth-actions\.tsx).*\.tsx?$/u,
    line: (text) =>
      /^\s*(import|export)\s+(?!type\b)(?!\{\s*type\s[^,}]*(,\s*type\s[^,}]*)*\}).*from\s+["'](@\/lib\/supabase\/client|@supabase\/[\w-]+|driver\.js|[\w@./-]*\/socket-session|[\w@./-]*\/driver-library)["']/u.test(text) ||
      /["']@hookform\/resolvers\/zod["']/u.test(text),
  },
  {
    id: "own-search-address",
    fix: "22 Dec 2026 SEO pass: the root layout set canonical to the homepage, so pricing, help and every other page told search engines it was a copy of the homepage.",
    message: "The root layout never sets a canonical address. Each public page names its own with pageMetadata from @/lib/seo/site.",
    files: /src\/app\/layout\.tsx$/u,
    line: (text) => /\bcanonical\b/u.test(text),
  },
  {
    id: "button-pair-widths",
    fix: "23 Dec 2026: the owner saw two buttons side by side at different widths on a phone, and a label squeezed onto two lines. Each button carried its own width classes, so every pair was sized by hand.",
    message: "A landing button never sets its own width. Put the two buttons in a home-btn-pair (stacked, full width on phones) or a home-btn-row (equal halves), which keep them the same width.",
    files: /\.tsx$/u,
    line: (text) =>
      literals(text).some((value) => {
        const parts = tokens(value);
        const button = parts.some((part) => /^home-btn-(white|glass|brand)$/u.test(part));
        return button && parts.some((part) => /^([a-z0-9[\]-]+:)?(w-(full|auto|fit|\[[^\]]+\])|flex-(1|none|auto)|grow|basis-\S+|self-(start|end|center))$/u.test(part));
      }),
  },
  {
    id: "phone-side-padding",
    fix: "22 Dec 2026: the client asked for more side padding on phones across the public site. Sections sat 16 or 20 px from the screen edge.",
    message: "Public page sections keep 24 px at the sides on phones: px-6, not px-4 or px-5, on the centred wrapper.",
    files: /\.tsx$/u,
    scope: /components\/landing\//u,
    line: (text) =>
      literals(text).some((value) => {
        const parts = tokens(value);
        return parts.includes("mx-auto") && parts.some((part) => /^(max-\[560px\]:)?px-(3|4|5)$/u.test(part));
      }),
  },
  {
    id: "sticky-safe-pages",
    fix: "22 Dec 2026: the client saw the FAQ title scroll away and leave an empty column. The page wrapper used overflow-x-hidden, which turns it into a scroll box and switches off position: sticky inside it.",
    message: "Page wrappers use overflow-x-clip. overflow-x-hidden stops sticky parts from staying in view.",
    files: /\.tsx$/u,
    line: (text) =>
      literals(text).some((value) => {
        const parts = tokens(value);
        return parts.includes("overflow-x-hidden") && parts.includes("min-h-dvh");
      }),
  },
  {
    id: "no-clouds",
    fix: "22 Dec 2026: the client asked for every cloud effect to go from the public site, pictures included.",
    message: "No cloud pictures or cloud layers on the public site. Use a plain colour or the navy to blue fade.",
    files: /\.(tsx|css)$/u,
    line: (text) => /clouds?\.(jpe?g|png|webp|avif)\b/u.test(text) || /[\w-]+-clouds\b/u.test(text),
  },
  {
    id: "logo-weight-matches-mark",
    fix: "22 Dec 2026: the client saw that the B mark looked thinner than the bold letters after it.",
    message: "The letters after the B mark are set in medium weight, the weight of the mark's own strokes. Not semibold, bold or black.",
    files: /components\/brand\/logo\.tsx$/u,
    line: (text) => literals(text).some((value) => tokens(value).some((part) => /^font-(semibold|bold|extrabold|black)$/u.test(part))),
  },
  {
    id: "plain-error-words",
    fix: "16 Dec 2026: the owner asked that messages explain what is happening to the person, not talk about servers, logs or telling the team. Messages said \"Something went wrong on our side\" and \"Could not reach the server\".",
    message: "Say what happened and what to do in plain words, for example \"We could not reach Beyond Social. Check your internet connection and try again.\" Not servers, logs, the team or \"Something went wrong\".",
    files: /\.(tsx?)$/u,
    scope: /^(?!.*(admin|\.test\.)).*$/u,
    line: (text) => !/\b(logger|console)\./u.test(text) && literals(text).some((value) => /\b(something went wrong|the server|request failed|that did not work|been told|the team|our logs|internal error|on our side)\b/iu.test(value)),
  },
  {
    id: "fixed-number-format",
    fix: "16 Dec 2026 live test: analytics wrote numbers in the browser's own style while other pages used 1,234, so the same count looked different from page to page.",
    message: "Name the locale: toLocaleString(\"en-US\") for counts, or a shared formatter. A bare toLocaleString() follows each browser and mixes formats.",
    files: /\.(tsx?)$/u,
    line: (text) => /\.toLocale(Date|Time)?String\(\s*\)/u.test(text),
  },
  {
    id: "no-em-dash",
    fix: "Owner rule, broken on 26 Nov 2026: placeholders used an em dash.",
    message: "Em dashes are not used anywhere. Use a colon, a comma, or a hyphen.",
    files: /\.(tsx?|mjs|css)$/u,
    line: (text) => text.includes("—"),
  },
  {
    id: "no-blue-field-focus",
    fix: "26 Nov 2026: text fields showed a thick blue ring on focus. 15 Dec 2026: the editor's music field came back with focus-visible:outline-primary.",
    message: "Fields focus with the neutral border (use the Input component), not a blue outline.",
    files: /\.tsx$/u,
    line: (text) =>
      /\bfocus:outline-primary\b/u.test(text) ||
      literals(text).some((value) => {
        const parts = tokens(value);
        return parts.some((part) => part.startsWith("placeholder:")) && parts.some((part) => /^focus(-visible)?:outline-primary$/u.test(part));
      }),
  },
  {
    id: "no-bg-clip-text",
    fix: "31 Dec 2026: text on the editor timeline was invisible. bg-clip-text is Tailwind's own clipping class, not our --clip-text colour.",
    message: "bg-clip-text paints nothing here. For the timeline colour write bg-(--color-clip-text).",
    files: /\.tsx$/u,
    line: (text) => /\bbg-clip-text\b/u.test(text),
  },
  {
    id: "no-double-field-focus",
    fix: "14 Dec 2026: auth fields showed a blue border plus a glow ring on focus, two outlines at once.",
    message: "A focused field gets one quiet border (see globals.css), never a ring stacked on a border.",
    files: /\.css$/u,
    line: (text) => /input[^{]*:focus[^{]*\{[^}]*box-shadow:[^;}]*,/u.test(text),
  },
  {
    id: "no-field-glow",
    fix: "25 Dec 2026: a focused field had a thin line plus a thick grey glow around it; the owner asked for the thin line only.",
    message: "A focused field shows one thin line. Remove the focus ring; globals.css sets the border.",
    files: /\.tsx?$/u,
    line: (text) => /(?<!group-)\bfocus(-within|-visible)?:ring-(4|\[3px\])/u.test(text),
  },
  {
    id: "no-slider-outline",
    fix: "25 Dec 2026: the length slider opened with a thick blue outline around its whole track; the owner hates seeing it.",
    message: "A slider shows where it is with its handle. Remove the outline around the track.",
    files: /\.tsx?$/u,
    line: (text) => /\bpeer-focus(-visible)?:outline-(?!none)/u.test(text),
  },
  {
    id: "no-icon-button-ring",
    fix: "25 Dec 2026: the three dots beside a video in the sidebar kept a thick blue ring after its menu closed; the owner hates seeing it.",
    message: "A small round icon button goes grey on focus, the same as on hover: focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none.",
    files: /\.tsx$/u,
    line: (text) =>
      literals(text).some((value) => {
        const parts = tokens(value);
        return parts.includes("rounded-full") && parts.includes("focus-visible:outline-primary") && parts.some((part) => /^size-(7|8|9|10)$/u.test(part)) && parts.some((part) => /^hover:bg-(cloud|paper)$/u.test(part));
      }),
  },
  {
    id: "one-send-button",
    fix: "15 Dec 2026: the editor chat had a small faded send button inside the text box, with a Clear link under it. The owner chose the stokk send button, which turns into a stop square.",
    message: "Use SendButton from @/components/ui/send-button for every send or stop button.",
    files: /(?<!send-button)\.tsx$/u,
    line: (text) => /aria-label=["{`']*(Send|Stop)["`'}]/u.test(text),
  },
  {
    id: "no-typed-price",
    fix: "15 Dec 2026: the music button said \"10 credits\" typed in by hand, so a price change on the server would have shown the wrong number.",
    message: "Never type a price into a screen. Use PaidButton from @/components/billing/paid-button, or usePrice and priceLabel, so the number comes from the server.",
    files: /\.tsx$/u,
    line: (text) => /\d\s+credits?\b/iu.test(text),
  },
  {
    id: "pill-buttons",
    fix: "14 Dec 2026: the owner chose pill buttons everywhere; app buttons had square corners.",
    message: "Buttons are pills (rounded-full), like the .btn classes. Cards, menu rows and fields keep their corners.",
    files: /\.tsx$/u,
    line: (text) =>
      literals(text).some((value) => {
        const parts = tokens(value);
        const pressable = parts.includes("cursor-pointer") || parts.some((part) => part.startsWith("hover:"));
        const button = pressable && parts.includes("inline-flex") && parts.some((part) => /^(h|size)-(6|7|8|9|10|11)$/u.test(part));
        return button && parts.some((part) => /^rounded-(sm|md|lg|xl|2xl|\[\d+px\])$/u.test(part));
      }),
  },
  {
    id: "no-black-action-buttons",
    fix: "26 Nov 2026: action buttons were black; the brand colour is blue.",
    message: "Buttons use the .btn classes (blue primary), not bg-ink with light text.",
    files: /\.tsx$/u,
    line: (text) =>
      literals(text).some((value) => {
        const parts = tokens(value);
        return parts.includes("bg-ink") && (parts.includes("text-paper") || parts.includes("text-canvas"));
      }),
  },
  {
    id: "no-decorative-dot",
    fix: "26 Nov 2026: small blue dots were used as decoration.",
    message: "No decorative dots. Say it in words or with an icon.",
    files: /\.tsx$/u,
    line: (text) =>
      literals(text).some((value) => {
        const parts = tokens(value);
        const small = parts.some((part) => /^size-(1|1\.5|2|2\.5)$/u.test(part));
        return small && parts.includes("rounded-full") && parts.some((part) => /^bg-(primary|info|blue-\d+)$/u.test(part));
      }),
  },
  {
    id: "no-sparkle-ai-icon",
    fix: "26 Nov 2026: the owner hates the sparkle icon used for AI in the editor.",
    message: "AI is shown with the clean Lightbulb icon, never Sparkles, Sparkle or WandSparkles.",
    files: /\.tsx?$/u,
    line: (text) => /(?<!["'])\b(Sparkles|Sparkle|WandSparkles|Wand2|SparklesIcon|MagicWand\d*Icon|AiMagicIcon)\b(?!["'])/u.test(text),
  },
  {
    id: "icons-are-hugeicons",
    fix: "14 Dec 2026: the owner banned Lucide; every icon comes from Hugeicons, as in Lumo.",
    message: "Icons come from Hugeicons through @/components/icons. Never lucide-react, react-icons, Heroicons or Phosphor.",
    files: /\.(tsx?|mjs)$/u,
    line: (text) => /from\s+["'](lucide-react|lucide|react-icons(\/[\w-]+)?|@heroicons\/[\w/-]+|@phosphor-icons\/[\w-]+)["']/u.test(text),
  },
  {
    id: "no-inter-font",
    fix: "14 Dec 2026: the owner banned Inter; text is Satoshi, as in Lumo.",
    message: "Text is set in Satoshi (--font-sans). Never Inter, in CSS, next/font or a font link.",
    files: /\.(tsx?|mjs|css)$/u,
    line: (text) =>
      /font-family:[^;]*\bInter\b/u.test(text) ||
      /--font-[\w-]+:[^;]*["']Inter["']/u.test(text) ||
      /import\s*\{[^}]*\bInter\b[^}]*\}\s*from\s*["']next\/font/u.test(text) ||
      /family=Inter\b/u.test(text),
  },
  {
    id: "satoshi-only",
    fix: "14 Dec 2026: the site mixed Geist, Archivo, Familjen Grotesk and Instrument Serif; the owner wants one font, Satoshi.",
    message: "Satoshi is the only text font, loaded once in app/fonts.ts. Do not add Google fonts or Geist Sans.",
    files: /\.(tsx?|mjs)$/u,
    line: (text) => /from\s+["'](next\/font\/google|geist\/font\/sans)["']/u.test(text),
  },
  {
    id: "no-storage-note",
    fix: "23 Dec 2026: the owner asked for the line \"We keep a copy for 24 hours to play and trim it, then delete it.\" to go from the video picker. Nobody needs it to act (UI-12).",
    message: "Do not tell people on a screen how long we keep a copy of a file. That belongs in the privacy policy.",
    files: /^(?!.*lib\/legal\/).*\.tsx$/u,
    line: (text) => /\bkeep (a|the|your) cop(y|ies) for\b/iu.test(text),
  },
  {
    id: "moves-stay-hidden",
    fix: "26 Dec 2026: the confirm page showed the stick figure as Video 1; the owner said users should not see it.",
    files: /^src\/.*\.tsx$/u,
    line: (line) => /\breference_media_id\b|\breferenceVideoUrl\(\s*moves/u.test(line),
    message: "The stick figure drawn from a reference is for the video model only. People never see it (VIDEO-22).",
  },
  {
    id: "progress-keeps-its-start",
    fix: "23 Dec 2026: the owner closed the editor during a long video, came back, and the bar and time left started again from zero.",
    message: "Pass startedAt={generation.startedAt} to GenerationProgress in a job banner, so the wait carries on after a reload.",
    files: /features\/studio\/components\/[a-z-]+-job\.tsx$/u,
    line: (text) => text.includes("<GenerationProgress") && !text.includes("startedAt="),
  },
  {
    id: "no-our-ai-copy",
    fix: "4 Dec 2026: the owner was tired of every message saying \"our AI\"; it reads as filler.",
    message: "Say what happens in plain words (\"We write the script\", \"Writing your caption\"), never \"our AI\". Legal pages may name the AI.",
    files: /^(?!.*lib\/legal\/).*\.tsx?$/u,
    line: (text) => /\bour AI\b/iu.test(text),
  },
  {
    id: "no-provider-names-in-copy",
    fix: "7 Dec 2026: the credits page told users \"Generate a video with Kling 4.0\"; the services behind the product stay private.",
    message: "Users never see which outside service or model does the work. Say what it does (\"Generate a video, best quality\"). Admin pages and the legal pages may name them.",
    files: /^(?!.*(lib\/legal\/|app\/dashboard\/admin\/|features\/admin-console\/|go-api\/admin)).*\.tsx?$/u,
    line: (text) =>
      [...literals(text), ...[...text.matchAll(/>([^<{]+)</gu)].map((match) => match[1])].some((value) =>
        /\b(KIE|Kie|kie\.ai|Apify|Gemini|HeyGen|Firecrawl|Kling|Seedance|Veo|ElevenLabs|OpenAI)\b/u.test(value),
      ),
  },
  {
    id: "no-letter-platform-logo",
    fix: "27 Nov 2026: the landing post panel showed TikTok as a T in a black circle.",
    message: "Platforms always show their real logo. Use <PlatformLogo platform=\"tiktok\" />, never a letter in a circle.",
    files: /\.tsx$/u,
    line: (text) => /rounded-full[^"]*"[^>]*>\s*(T|IG|I|Y|YT)\s*<\//u.test(text),
  },
  {
    id: "no-old-logo",
    fix: "15 Dec 2026: emails still showed the old blue S after the navy B replaced it.",
    message: "The logo is the navy B, drawn by <Logo />. The old logo-mark files are gone.",
    files: /\.(tsx?|mjs|css|html)$/u,
    line: (text) => /\/brand\/logo-mark/u.test(text),
  },
  {
    id: "no-video-model-chooser",
    fix: "27 Dec 2026: the Admin page was left on Kling 3.0, which opens every clip on the person's photo, so a client's whole video was their selfie.",
    message: "The Admin page does not choose the video model. It is Seedance, and only the database changes it.",
    files: /\.tsx?$/u,
    scope: /(app\/dashboard\/admin|features\/admin|lib\/go-api\/admin)/u,
    line: (text) => /video-engine|auto_engines|autoEngines|VIDEO_ENGINES|"kling-[34]\.0"/u.test(text),
  },
  {
    id: "admin-compact",
    fix: "26 Nov 2026: admin inputs and rows were too tall.",
    message: "Admin controls are 28 to 36 px tall: use h-7 to h-9, never h-10 or taller.",
    files: /\.tsx$/u,
    scope: /(app\/dashboard\/admin|features\/admin)/u,
    line: (text) => literals(text).some((value) => tokens(value).some((part) => /^(min-)?h-1[0-9]$/u.test(part))),
  },
  {
    id: "empty-name-says-name-it",
    fix: "26 Dec 2026: every new photo showed a grey Living room in its name box, so it looked named already and Save then refused with Name each photo.",
    message: "The name box of an uploaded file shows Name it while empty, never an example name.",
    files: /src\/features\/(onboarding|new-video|asset-library)\/.*\.tsx$/u,
    line: (text) => /example: "|placeholder=\{words\.example\}|placeholder="(Living room|Walk-through)"/u.test(text),
  },
  {
    id: "consent-is-one-tick",
    fix: "26 Dec 2026: the owner saw people leave a face or voice unusable, because approving it was a small Confirm consent link under each file. A big button on each file was refused too.",
    message: "Approving faces and voices is one small ConsentCheck box above them, from features/asset-library/components/consent-check.",
    files: /src\/.*\.tsx$/u,
    line: (text) => /Confirm consent|Approve to use|ConsentButton/u.test(text),
  },
];

/** Literal app paths in a line, such as "/dashboard/admin/docs". Templates with ${…} are skipped. */
export function appPaths(line) {
  return literals(line)
    .filter((value) => /^\/dashboard(\/|$)/u.test(value) && !value.includes("${"))
    .map((value) => value.split(/[?#]/u)[0].replace(/\/$/u, "") || "/");
}

/** Whether a path matches a page route; "[id]" in a route matches any one segment. */
export function routeExists(path, routes) {
  const parts = path.split("/").filter(Boolean);
  return routes.some((route) => {
    const want = route.split("/").filter(Boolean);
    return want.length === parts.length && want.every((segment, index) => segment.startsWith("[") || segment === parts[index]);
  });
}

/**
 * Server files may take components from a "use client" file, but not plain
 * values: those arrive as client references and fail at runtime, which no
 * typecheck or build catches.
 */
export function clientValueImports(source, isClientModule) {
  if (/^\s*["']use client["']/u.test(source)) return [];
  const found = [];
  const pattern = /import\s+(type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/gu;
  for (const match of source.matchAll(pattern)) {
    if (match[1] || !isClientModule(match[3])) continue;
    const names = match[2]
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part !== "" && !part.startsWith("type "))
      .map((part) => part.split(/\s+as\s+/u).pop() ?? part);
    // A component is PascalCase with a lower-case letter in it; CONSTANTS and functions are not.
    const values = names.filter((name) => !/^[A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*$/u.test(name));
    if (values.length > 0) {
      const line = source.slice(0, match.index).split("\n").length;
      found.push({ line, names: values, from: match[3] });
    }
  }
  return found;
}

/**
 * Forms holding a password or key that do not say method="post". Until the
 * page's script runs, the browser sends such a form itself, and without a
 * method it puts every field in the address (16 Dec 2026: a sign-in on a slow
 * connection sent the email and password as /login?password=…).
 */
export function secretFormsWithoutPost(source) {
  if (!/type="password"|<PasswordField\b/u.test(source)) return [];
  const found = [];
  for (const match of source.matchAll(/<form\b/gu)) {
    let depth = 0;
    let end = match.index + match[0].length;
    for (; end < source.length; end += 1) {
      const char = source[end];
      if (char === "{") depth += 1;
      else if (char === "}") depth -= 1;
      else if (char === ">" && depth === 0 && source[end - 1] !== "=") break;
    }
    if (!/\bmethod="post"/u.test(source.slice(match.index, end))) found.push(source.slice(0, match.index).split("\n").length);
  }
  return found;
}

/**
 * Lines where our Input sits right beside a pill button. The field is a tall
 * square box and the button a shorter pill, so they never line up (31 Dec
 * 2026: "Car dealer" beside Save). One pill holds both instead, or the field
 * is given the button's height.
 */
export function fieldsBesidePills(source) {
  const found = [];
  for (const match of source.matchAll(/<Input\b((?:[^>]|=>)*)\/>\s*<(?:button|Button)\b((?:[^>]|=>)*)>/gu)) {
    const sized = /className="[^"]*\bh-\d/u.test(match[1]);
    if (!sized && /\bbtn-(?:sm|md|lg)\b|\bsize="(?:sm|md|lg)"/u.test(match[2])) found.push(source.slice(0, match.index).split("\n").length);
  }
  return found;
}
