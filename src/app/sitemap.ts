import type { MetadataRoute } from "next";
import { publishedBooks } from "@/server/services/books";
import { listCourses, listPosts, listProgrammes } from "@/server/services/catalog";
import { getContent } from "@/server/services/content";
import { listTracks } from "@/server/services/teachings";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const [progs, courses, books, tracks, news, partner] = await Promise.all([listProgrammes(), listCourses(), publishedBooks(), listTracks(), listPosts("NEWS", { limit: 100 }), getContent("partner")]);
  const fixed = ["", "/partner", "/about", "/vision-mission", "/statement-of-faith", "/leadership", "/programmes", "/courses", "/departments", "/admissions", "/faculty", "/ministry-formation", "/fivefold-ministry", "/technology-hub", "/kingdom-enterprise", "/library", "/books", "/teachings", "/questions", "/bible", "/bible/timeline", "/bible/topics", "/bible/plans", "/bible/languages", "/news", "/faq", "/contact", "/verify", "/policies/privacy", "/policies/terms"];
  const paths = [
    ...fixed,
    ...partner.projects.map((p) => `/partner/${p.slug}`),
    ...progs.map((p) => `/programmes/${p.slug}`),
    ...courses.map((c) => `/courses/${c.code}`),
    ...books.map((b) => `/books/${b.slug}`),
    ...tracks.map((t) => `/teachings/${t.slug}`),
    ...news.map((n) => `/news/${n.slug}`),
  ];
  return paths.map((p) => ({ url: `${base}${p}`, priority: p === "" ? 1 : p.startsWith("/partner") ? 0.9 : 0.6 }));
}
