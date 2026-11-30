import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { getBrand } from "@/server/brand";
import { getContent } from "@/server/services/content";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [b, site] = await Promise.all([getBrand(), getContent("seoSite")]);
  const base = process.env.APP_URL ?? "http://localhost:3000";
  // tells search engines who this is and which ministry the school belongs to
  const organisation = {
    "@context": "https://schema.org", "@type": "EducationalOrganization", name: b.name, alternateName: b.shortName, url: base, logo: new URL(b.ogUrl, base).href,
    description: site.siteDescription, email: b.email, telephone: b.phone, address: b.address, founder: { "@type": "Person", name: b.founder },
    parentOrganization: { "@type": "Organization", name: b.parentMinistry },
    sameAs: [b.site.facebook, b.site.youtube, b.site.instagram].filter(Boolean),
  };
  return (
    <>
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organisation).replace(/</g, "\\u003c") }} />
    </>
  );
}
