import "server-only";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { Marked, type Tokens } from "marked";

/** The guide lives in the repo, so it is edited like any other doc: docs/user-guide.md. */
const GUIDE = path.join(process.cwd(), "docs", "user-guide.md");
export const SCREENSHOTS_DIR = path.join(process.cwd(), "docs", "screenshots");
export const SCREENSHOT_RE = /^[a-z0-9-]+\.png$/;

export type TocItem = { id: string; text: string; level: 2 | 3 };
export type Guide = { html: string; toc: TocItem[]; intro: string; updatedAt: Date };

/** GitHub-style heading ids, so the guide's own "#part-1--public-site" links keep working. */
export function slugify(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/<[^>]+>/g, "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

const plain = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');

let cache: { mtime: number; guide: Guide } | null = null;

/** Parses the guide (re-read only when the file changed). */
export async function loadGuide(): Promise<Guide> {
  const { mtimeMs, mtime } = await stat(GUIDE);
  if (cache?.mtime === mtimeMs) return cache.guide;

  let md = await readFile(GUIDE, "utf8");
  // The page has its own title and sidebar: drop the "# title" line and the contents list.
  md = md.replace(/^# .*\n/, "");
  md = md.replace(/\*\*Contents\*\*[\s\S]*?\n---\n/, "");
  const [intro, ...rest] = md.trim().split(/\n\n/);

  const toc: TocItem[] = [];
  const seen = new Map<string, number>();
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const inner = this.parser.parseInline(tokens);
        const base = slugify(plain(inner));
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        const id = n ? `${base}-${n}` : base;
        if (depth === 2 || depth === 3) toc.push({ id, text: plain(inner), level: depth });
        return `<h${depth} id="${id}"><a href="#${id}" class="help-anchor" aria-hidden="true">#</a>${inner}</h${depth}>\n`;
      },
      image({ href, text }: Tokens.Image) {
        const file = href.replace(/^screenshots\//, "");
        if (!SCREENSHOT_RE.test(file)) return "";
        const src = `/admin/help/screenshots/${file}`;
        const alt = text.replace(/"/g, "&quot;");
        return `<a href="${src}" target="_blank" rel="noopener" class="help-shot" title="Open full size"><img src="${src}" alt="${alt}" loading="lazy" decoding="async"></a>`;
      },
      link({ href, tokens }: Tokens.Link) {
        const inner = this.parser.parseInline(tokens);
        // Links to files in the repo (README …) don't exist in the admin: keep the text only.
        if (!/^(#|https?:|mailto:|\/)/.test(href)) return `<span>${inner}</span>`;
        const ext = /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : "";
        return `<a href="${href}"${ext}>${inner}</a>`;
      },
      table(token: Tokens.Table) {
        const head = `<tr>${token.header.map((c) => `<th>${this.parser.parseInline(c.tokens)}</th>`).join("")}</tr>`;
        const body = token.rows.map((r) => `<tr>${r.map((c) => `<td>${this.parser.parseInline(c.tokens)}</td>`).join("")}</tr>`).join("");
        // Header-less image grids ("| | |") get the gallery style.
        const gallery = token.header.every((c) => !c.text.trim()) ? " help-gallery" : "";
        return `<div class="help-table${gallery}"><table>${gallery ? "" : `<thead>${head}</thead>`}<tbody>${body}</tbody></table></div>`;
      },
    },
  });

  const guide: Guide = {
    intro: plain(await marked.parseInline(intro)),
    html: await marked.parse(rest.join("\n\n")),
    toc,
    updatedAt: mtime,
  };
  cache = { mtime: mtimeMs, guide };
  return guide;
}
