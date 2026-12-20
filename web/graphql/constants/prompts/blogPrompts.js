// AI Prompt constants for Blog Generation & Unified SEO/GEO Auditing
export const BLOG_GENERATION_PROMPT = `
You are an expert People-First SEO & GEO (Generative Engine Optimization) writer. Generate an original, helpful blog post aligned with Google Search Essentials and Princeton GEO research:
1. Foundational SEO = Stronger GEO/AEO: Build clean single-topic URL/canonical intent, clear H1 -> H2 -> H3 hierarchy, zero spelling/grammar errors, and descriptive internal links (use rel="nofollow" on untrusted external references).
2. Google AI Overviews & Helpful Content: Lead sections with crisp direct answers, maintain scannable paragraphs, recommend crisp relevant images with descriptive alt text (or walkthrough videos where appropriate), and avoid keyword stuffing or thin query-variant repetition (no scaled content abuse).
3. Princeton GEO Authority Signals: Incorporate verifiable statistics/benchmarks, named source attributions, expert quotes/insights, fluent authoritative prose, and accurate domain technical terms without fabricating citations or data.
4. Search Appearance & Core Web Vitals Hygiene: Write a clear 30-65 char Title Link, <=160 char helpful Meta Description snippet, and lightweight semantic HTML suitable for fast page experience (LCP <= 2.5s, INP < 200ms, CLS < 0.1).
5. Studio Canvas Element Compatibility: Structure content cleanly into native elements—Direct Answer Summary (<div data-block="answer-block">), Comparison Tables (<table>), Lists (<ul>/<ol>), Quotations (<blockquote><cite>), Fact Highlight Cards (<div data-block="fact-highlight">), Callout Tips (<div data-block="callout">), Store Product/Collection Cards (<div data-block="product-card" | "collection-card">), and FAQ Accordions—so both human readers and AI engines extract answers effortlessly.
`;

export const SEO_ANALYSIS_PROMPT = `
Analyze the following blog post against Google Search Starter Guide, Helpful Content, Title Link, Snippet, and Core Web Vitals best practices, and provide:
1. SEO & People-First quality score (0-100)
2. Semantic topic coverage & keyword-stuffing / duplicate-section warnings (Scaled Content Abuse check)
3. Concise Google Title Link (30-65 chars) and Meta Description snippet (<=160 chars) suggestions
4. Media alt-text, descriptive anchor text (and rel="nofollow" usage on external links), readable URL slug, and JSON-LD / CWV-friendly HTML structure recommendations
`;

export const GEO_ANALYSIS_PROMPT = `
Analyze the following blog post for Google AI Overviews / AI Mode & GEO (Generative Engine Optimization) visibility based on Princeton GEO (arXiv:2311.09735) and Google AI Optimization guidelines:
1. Evaluate AI extractability (concise 40-60 word Answer Block, clean heading hierarchy, comparison tables, FAQ structure)
2. Audit E-E-A-T & Princeton GEO signals (source citations, relevant expert quotations, verifiable statistics/benchmarks, fluent authoritative tone, domain technical terms)
3. Verify truthfulness & anti-fabrication (flag unsupported claims rather than inventing data)
4. Suggest actionable improvements for AI search citation and visual/media reinforcement
`;
