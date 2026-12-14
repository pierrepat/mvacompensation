import type { Locale } from "@/lib/i18n";
import type { BaseFrontmatter } from "@/lib/content-types";
import { Breadcrumbs } from "./Breadcrumbs";
import { AuthorBio } from "./AuthorBio";
import { LeadCaptureForm } from "./LeadCaptureForm";
import { StickyMobileCTA } from "./StickyMobileCTA";

interface ArticleLayoutProps {
  locale: Locale;
  meta: BaseFrontmatter;
  breadcrumbs: { label: string; href?: string }[];
  source?: string;
  stateCode?: string;
  children: React.ReactNode;
}

export function ArticleLayout({
  locale,
  meta,
  breadcrumbs,
  source,
  stateCode,
  children,
}: ArticleLayoutProps) {
  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <Breadcrumbs items={breadcrumbs} />

      <h1 className="text-3xl sm:text-4xl font-bold text-navy-900 tracking-tight leading-tight">
        {meta.title}
      </h1>

      <AuthorBio
        locale={locale}
        author={meta.author}
        reviewer={meta.reviewer}
        publishedAt={meta.publishedAt}
        lastUpdated={meta.lastUpdated}
      />

      <LeadCaptureForm locale={locale} variant="banner" source={source} stateCode={stateCode} />

      <div className="prose prose-navy prose-lg max-w-none">
        {children}
      </div>

      <LeadCaptureForm locale={locale} variant="banner" source={source} stateCode={stateCode} />

      <aside className="mt-8 rounded-md border border-gray-200 bg-gray-50 p-4 text-xs leading-relaxed text-gray-600">
        {locale === "es" ? (
          <>
            <strong>Aviso importante:</strong> MVA Compensation no es un bufete de abogados y esta
            página no es asesoría legal. Somos un servicio gratuito que te conecta con abogados
            independientes, quienes pueden pagarnos por la referencia. Las cifras de compensación
            son ejemplos ilustrativos y no garantizan ningún resultado: cada caso depende de sus
            hechos y de las leyes de tu estado. Consulta con un abogado licenciado en tu estado.
          </>
        ) : (
          <>
            <strong>Important notice:</strong> MVA Compensation is not a law firm and this page is
            not legal advice. We are a free service that connects you with independent attorneys,
            who may pay us for the referral. Compensation figures are illustrative examples and do
            not guarantee any outcome: every case depends on its facts and your state&apos;s laws.
            Talk to an attorney licensed in your state.
          </>
        )}
      </aside>

      <StickyMobileCTA locale={locale} source={source} stateCode={stateCode} />
    </article>
  );
}
