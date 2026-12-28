import "server-only";

import fs from "node:fs/promises";
import path from "node:path";

import matter from "gray-matter";
import { compileMDX } from "next-mdx-remote/rsc";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";

import { mdxComponents } from "@/lib/mdx-components";

export type CollectionName = "projects" | "blog" | "lab";

export type CollectionFrontmatter = {
  title: string;
  summary?: string;
  date?: string;
  featured?: boolean;
  liveUrl?: string;
  repoUrl?: string;
};

export type CollectionListItem = {
  slug: string;
  title: string;
  summary?: string;
  date?: string;
  featured?: boolean;
  liveUrl?: string;
  repoUrl?: string;
};

function collectionDir(name: CollectionName) {
  return path.join(process.cwd(), "content", name);
}

function mdxPath(name: CollectionName, slug: string) {
  return path.join(collectionDir(name), `${slug}.mdx`);
}

// Only a missing file means "not found". Parse errors must fail the build.
async function readMdx(name: CollectionName, slug: string) {
  let raw: string;
  try {
    raw = await fs.readFile(mdxPath(name, slug), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }

  const { content, data } = matter(raw);
  if (!data.title) throw new Error(`Missing title in content/${name}/${slug}.mdx`);

  return { content, frontmatter: data as CollectionFrontmatter };
}

export async function getCollectionSlugs(name: CollectionName): Promise<string[]> {
  const entries = await fs.readdir(collectionDir(name), { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith(".mdx"))
    .map((e) => e.name.replace(/\.mdx$/, ""))
    .sort();
}

export async function getCollectionItem(name: CollectionName, slug: string): Promise<CollectionListItem | null> {
  const mdx = await readMdx(name, slug);
  if (!mdx) return null;

  const { title, summary, date, featured, liveUrl, repoUrl } = mdx.frontmatter;
  return { slug, title, summary, date, featured, liveUrl, repoUrl };
}

export async function getCollectionItems(name: CollectionName): Promise<CollectionListItem[]> {
  const slugs = await getCollectionSlugs(name);
  const items = await Promise.all(slugs.map((slug) => getCollectionItem(name, slug)));
  const filtered = items.filter((i): i is CollectionListItem => Boolean(i));

  if (name === "blog") {
    return filtered.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  }

  return filtered.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
}

export async function renderMdxItem(name: CollectionName, slug: string) {
  const mdx = await readMdx(name, slug);
  if (!mdx) return null;

  const compiled = await compileMDX({
    source: mdx.content,
    components: mdxComponents,
    options: {
      mdxOptions: {
        remarkPlugins: [remarkGfm],
        rehypePlugins: [rehypeSlug],
      },
    },
  });

  return {
    frontmatter: mdx.frontmatter,
    content: compiled.content,
  };
}
