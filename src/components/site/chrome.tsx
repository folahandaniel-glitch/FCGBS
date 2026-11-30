import { getWording } from "@/server/services/content";
import Link from "next/link";
import { LayoutDashboard, Mail, MapPin, Phone } from "lucide-react";
import { getBrand } from "@/server/brand";
import { getContent } from "@/server/services/content";
import { BrandLockup, Logo } from "../brand";
import { buttonClass } from "../ui/primitives";
import { MobileNav } from "./mobile-nav";

export async function SiteHeader() {
  const tx = await getWording("Header and footer");
  const [brand, nav, ministry] = await Promise.all([getBrand(), getContent("nav"), getContent("ministryLinks")]);
  const portal = ministry.items.filter((l) => l.inMenu && l.href && l.label);
  const base = [...nav.items];
  for (const extra of [{ label: "Bible", href: "/bible" }, { label: "Teachings", href: "/teachings" }, { label: "Hard Questions", href: "/questions" }, { label: "Books", href: "/books" }]) if (!base.some((i) => i.href === extra.href)) base.splice(Math.min(3, base.length), 0, extra);
  if (!base.some((i) => i.href === "/partner")) base.push({ label: "Partner With Us", href: "/partner" });
  const items = base.filter((i) => (i.href === "/technology-hub" ? brand.flags.techHub : i.href === "/kingdom-enterprise" ? brand.flags.kingdomHub : i.href === "/library" ? brand.flags.library : true));
  return (
    <>
      {brand.site.announcementBar && <div className="bg-navy-900 px-4 py-2 text-center text-xs font-semibold text-gold-400 sm:text-sm">{brand.site.announcementBar}</div>}
      <header className="sticky top-0 z-50 bg-gradient-to-r from-amber-50 via-white to-violet-100 shadow-card">
        <div className="rainbow-bar h-1" aria-hidden />
        <div className="mx-auto flex h-[4.25rem] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <BrandLockup markUrl={brand.markUrl} name={brand.name} short={brand.shortName} subtitle={tx("Christian Global Bible School")} />
          <div className="hidden items-center gap-2 xl:flex">
            <Link href="/backend" prefetch={false} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-navy-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-royal-700"><LayoutDashboard className="size-4 text-gold-400" aria-hidden />{nav.backendLabel}</Link>
            <Link href="/login" className={buttonClass("ghost", "sm")}>{nav.signInLabel}</Link>
            <Link href={nav.applyHref} className={buttonClass("gold", "sm")}>{nav.applyLabel}</Link>
          </div>
          <Link href="/backend" prefetch={false} className="ml-auto inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-navy-800 px-3 text-xs font-bold text-white xl:hidden"><LayoutDashboard className="size-4 text-gold-400" aria-hidden />{nav.backendLabel}</Link>
          <MobileNav applyLabel={nav.applyLabel} signInLabel={nav.signInLabel} applyHref={nav.applyHref} links={[{ href: "/", label: "Home" }, ...items, ...portal.map((l) => ({ href: l.href, label: l.label })), { href: "/verify", label: "Verify a Certificate" }, { href: "/faq", label: "FAQs" }, { href: "/contact", label: "Contact" }]} />
        </div>
        <nav aria-label="Primary" className="menu-strip hidden flex-wrap items-center justify-center gap-0.5 bg-gradient-to-r from-navy-900 via-violet-900 to-royal-700 px-4 py-1 xl:flex">
          {portal.map((l) => <a key={l.href} href={l.href} className="whitespace-nowrap rounded-lg bg-gold-400 px-2.5 py-1.5 text-[0.82rem] font-bold text-navy-900">{l.label}</a>)}
          {items.map((l) => (
            <Link key={l.href} href={l.href} prefetch={false} className="whitespace-nowrap rounded-lg px-2.5 py-2 text-[0.82rem] font-semibold text-white hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>
      </header>
    </>
  );
}

export async function SiteFooter() {
  const [brand, f, ministry] = await Promise.all([getBrand(), getContent("footer"), getContent("ministryLinks")]);
  const year = new Date().getFullYear();
  const col = (title: string, links: { label: string; href: string }[]) => (
    <div>
      <p className="text-sm font-bold text-white">{title}</p>
      <ul className="mt-3 space-y-2 text-sm">
        {links.map(({ href, label }) => (
          <li key={href + label}>
            <Link href={href} className="hover:text-white">{label}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <footer className="bg-gradient-to-br from-navy-950 via-violet-950 to-navy-800 text-white/80">
      <div className="rainbow-bar h-1.5" aria-hidden />
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <span className="grid size-16 place-items-center rounded-2xl bg-white p-1.5">
              <Logo src={brand.markUrl} alt="" className="size-full" />
            </span>
            <div>
              <p className="font-extrabold tracking-wide text-white">{brand.shortName}</p>
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-gold-400">{brand.name}</p>
            </div>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/70">{brand.site.footerNote}</p>
          <p className="mt-3 max-w-sm text-xs italic text-white/55">“{brand.motto}” — {brand.mottoRef}</p>
        </div>
        {col(f.studyTitle, f.studyLinks)}
        {col(f.schoolTitle, f.schoolLinks.some((l) => l.href === "/partner") ? f.schoolLinks : [{ label: "Partner With Us", href: "/partner" }, ...f.schoolLinks])}
        <div>
          <p className="text-sm font-bold text-white">{f.contactTitle}</p>
          <ul data-copyable className="mt-3 space-y-2.5 text-sm">
            <li className="flex items-center gap-2"><Phone className="size-4 text-gold-400" aria-hidden /><a href={`tel:${brand.phone.replace(/\s/g, "")}`} className="hover:text-white">{brand.phone}</a></li>
            <li className="flex items-center gap-2"><Mail className="size-4 text-gold-400" aria-hidden /><a href={`mailto:${brand.email}`} className="break-all hover:text-white">{brand.email}</a></li>
            <li className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-gold-400" aria-hidden /><span>{brand.address}</span></li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {f.legalLinks.map((l) => <Link key={l.href + l.label} href={l.href} className="hover:text-white">{l.label}</Link>)}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
            <Link href="/login" className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20">{f.studentLoginLabel}</Link>
            <Link href="/backend" className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20">{f.adminLoginLabel}</Link>
            {ministry.items.filter((l) => l.href && l.label).map((l) => <a key={l.href} href={l.href} className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20">{l.label}</a>)}
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-1 px-4 py-5 text-center text-xs text-white/60 sm:px-6">
          <p>© {year} {brand.name}. {brand.parentMinistry}.</p>
          {f.disclaimer && <p>{f.disclaimer}</p>}
          {brand.site.showPoweredBy && brand.site.poweredBy && <p className="font-medium text-white/80">{brand.site.poweredBy}</p>}
        </div>
      </div>
    </footer>
  );
}
