// Builds out/llms.txt: a plain-text map of the site for AI assistants
// (ChatGPT, Perplexity, Copilot, Claude). One line per indexable page with a
// one-sentence summary. Pages with `noindex: true` are left out.
import fs from "fs";
import path from "path";
import matter from "gray-matter";

const base = "https://mvacompensation.com";
const contentDir = path.resolve("content");
const outDir = path.resolve("out");

// "Accidente Automovilístico — Guía de Compensación | 2026" -> "Accidente Automovilístico"
function cleanTitle(t) {
  return String(t).split(/\s+[|—–]\s+/)[0].trim();
}

function listPages(locale, section) {
  const dir = path.join(contentDir, locale, section);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".mdx"))
    .sort()
    .map((f) => {
      const { data } = matter(fs.readFileSync(path.join(dir, f), "utf-8"));
      return { slug: f.replace(/\.mdx$/, ""), data };
    })
    .filter(({ data }) => data.noindex !== true)
    .map(({ slug, data }) => ({
      url: `${base}/${locale}/${section}/${slug}`,
      title: cleanTitle(data.title || slug),
      description: String(data.description || "").replace(/\s+/g, " ").trim(),
    }));
}

const lines = [
  "# MVA Compensation",
  "",
  "> Recurso gratuito en español e inglés para víctimas de accidentes de auto en Estados Unidos: derechos legales, plazos y reglas de culpa por estado, valor de casos por tipo de lesión, y conexión gratuita con abogados bilingües independientes que trabajan por contingencia. MVA Compensation no es un bufete de abogados ni da asesoría legal; es un servicio de referidos.",
  "",
  "> Free bilingual (Spanish/English) resource for US car accident victims: legal rights, state-by-state deadlines and fault rules, compensation factors by injury type, and free matching with independent bilingual attorneys who work on contingency. MVA Compensation is not a law firm and does not give legal advice; it is a referral service.",
  "",
  "## Herramientas / Tools",
  "",
  `- [Calculadora de compensación por accidente](${base}/es/calculadora): estima el rango de valor de un caso según gastos médicos, salarios perdidos y gravedad.`,
  `- [Settlement calculator (English)](${base}/en/calculadora): estimate a case value range from medical bills, lost wages and severity.`,
  `- [Evaluación gratis de tu caso](${base}/es/cuestionario): cuestionario de 2 minutos que te conecta con un abogado bilingüe.`,
  `- [Recursos comunitarios](${base}/es/recursos): lista de verificación imprimible después de un accidente.`,
  "",
];

function addSection(title, items) {
  if (!items.length) return 0;
  lines.push(`## ${title}`, "");
  for (const { url, title: t, description } of items) {
    lines.push(description ? `- [${t}](${url}): ${description}` : `- [${t}](${url})`);
  }
  lines.push("");
  return items.length;
}

let count = 0;
count += addSection("Guías en español", listPages("es", "guias"));
count += addSection("Lesiones (español)", listPages("es", "lesiones"));
count += addSection("Leyes por estado (español)", listPages("es", "estados"));
count += addSection("Abogados por ciudad (español)", listPages("es", "ciudades"));
count += addSection("English guides", listPages("en", "guias"));
count += addSection("English injury guides", listPages("en", "lesiones"));
count += addSection("English state guides", listPages("en", "estados"));

lines.push(
  "## Sobre nosotros / About",
  "",
  `- [Quiénes somos](${base}/es/about)`,
  `- [About](${base}/en/about)`,
  ""
);

fs.writeFileSync(path.join(outDir, "llms.txt"), lines.join("\n"));
console.log(`Generated llms.txt (${count} pages)`);
