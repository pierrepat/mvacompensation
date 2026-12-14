import type { Locale } from "@/lib/i18n";

const baseUrl = "https://mvacompensation.com";
const ORG_ID = `${baseUrl}/#organization`;
const WEBSITE_ID = `${baseUrl}/#website`;

export function OrganizationJsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORG_ID,
    name: "MVA Compensation",
    alternateName: "MVACompensation",
    url: baseUrl,
    description:
      "Independent bilingual publisher of car accident compensation information and a free attorney referral service. Not a law firm; does not provide legal advice.",
    areaServed: { "@type": "Country", name: "United States" },
    knowsLanguage: ["en", "es"],
    sameAs: [
      "https://www.youtube.com/@mvacompensation",
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

export function WebSiteJsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: "MVA Compensation",
    url: baseUrl,
    inLanguage: ["en", "es"],
    publisher: { "@id": ORG_ID },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

interface FAQItem {
  question: string;
  answer: string;
}

interface FAQPageProps {
  locale: Locale;
  faqs: FAQItem[];
}

export function FAQPageJsonLd({ locale, faqs }: FAQPageProps) {
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: locale,
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

interface ArticleJsonLdProps {
  locale: Locale;
  title: string;
  description: string;
  slug: string;
  section: string;
  datePublished: string;
  dateModified?: string;
  authorName?: string;
  authorCredential?: string;
  reviewerName?: string;
  reviewerCredential?: string;
  keywords?: string[];
  wordCount?: number;
}

export function ArticleJsonLd({
  locale,
  title,
  description,
  slug,
  section,
  datePublished,
  dateModified,
  authorName,
  authorCredential,
  reviewerName,
  reviewerCredential,
  keywords,
  wordCount,
}: ArticleJsonLdProps) {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description,
    url: `${baseUrl}/${locale}/${slug}`,
    inLanguage: locale,
    datePublished,
    dateModified: dateModified || datePublished,
    publisher: { "@id": ORG_ID },
    isPartOf: { "@id": WEBSITE_ID },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `${baseUrl}/${locale}/${slug}`,
    },
  };

  if (authorName) {
    data.author = {
      "@type": "Person",
      name: authorName,
      ...(authorCredential && { jobTitle: authorCredential }),
    };
  }

  if (reviewerName) {
    data.reviewedBy = {
      "@type": "Person",
      name: reviewerName,
      ...(reviewerCredential && { jobTitle: reviewerCredential }),
    };
  }

  if (keywords && keywords.length > 0) {
    data.keywords = keywords.join(", ");
  }

  if (wordCount) {
    data.wordCount = wordCount;
  }

  if (section) {
    data.articleSection = section;
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function BreadcrumbJsonLd({ items }: { items: BreadcrumbItem[]; locale: Locale }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.label,
      ...(item.href && { item: `${baseUrl}${item.href}` }),
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
