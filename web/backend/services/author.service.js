import mongoose from "mongoose";
import Author from "../model/author.model.js";
import Blog from "../model/blog.model.js";
import * as shopifyGraphqlService from "./shopifyGraphql.service.js";

export const GENERIC_AUTHOR_NAMES = new Set([
  "admin",
  "administrator",
  "store default",
  "default (store default)",
  "default",
  "staff",
  "guest",
  "editorial",
  "editorial team",
  "team",
  "author",
]);

export const toAuthorSlug = (name = "") =>
  String(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || `author-${Date.now().toString(36)}`;

export const isValidHttpUrl = (val = "") => {
  try {
    const parsed = new URL(String(val).trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const sanitizeStringArray = (val, { urlOnly = false } = {}) => {
  const arr = Array.isArray(val)
    ? val
    : typeof val === "string"
    ? val.split(/[\n,]+/)
    : [];
  const deduped = [];
  const seen = new Set();
  for (const raw of arr) {
    const item = String(raw || "").trim();
    if (!item) continue;
    if (urlOnly && !isValidHttpUrl(item)) continue;
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(item);
    }
  }
  return deduped;
};

export const computeAuthorEeatStatus = (author = {}) => {
  const name = String(author.name || "").trim();
  const hasRealName = Boolean(name) && !GENERIC_AUTHOR_NAMES.has(name.toLowerCase());
  const hasHonorificOrRoleInName =
    /\b(dr\.?|phd|prof\.?|mr\.?|ms\.?|mrs\.?|ceo|founder|editor)\b/i.test(name) ||
    /[|,–—]/.test(name) ||
    /^by\s+/i.test(name);
  const hasJobTitle = Boolean(String(author.jobTitle || "").trim());
  const hasProfileUrl = isValidHttpUrl(author.profileUrl || author.url || "");
  const sameAs = sanitizeStringArray(author.sameAs, { urlOnly: true });
  const knowsAbout = sanitizeStringArray(author.knowsAbout);
  const hasBio = String(author.shortBio || author.description || "").trim().length >= 30;
  const rawAvatar = String(author.avatarUrl || author.image || "").trim();
  const hasAvatar = isValidHttpUrl(rawAvatar) || /^data:image\//i.test(rawAvatar);

  let score = 0;
  if (hasRealName) score += 25;
  if (hasJobTitle) score += 15;
  if (hasProfileUrl) score += 25;
  if (sameAs.length > 0) score += 20;
  if (hasBio) score += 10;
  if (knowsAbout.length > 0 || hasAvatar) score += 5;
  if (hasHonorificOrRoleInName) score = Math.max(0, score - 15);

  const warnings = [];
  if (!hasRealName) {
    warnings.push("Author name must be a real person's name (not Admin/Staff).");
  }
  if (hasHonorificOrRoleInName) {
    warnings.push(
      "Google requires author.name to contain ONLY the person's name — move titles, honorifics (Dr./PhD), or roles into Job Title."
    );
  }
  if (!hasProfileUrl) {
    warnings.push("Add an Author Page URL (person.url) so Google can disambiguate the writer.");
  }
  if (sameAs.length === 0) {
    warnings.push("Add at least one external profile link (sameAs, e.g., LinkedIn or X) for E-E-A-T trust.");
  }

  return {
    score: Math.min(100, score),
    tier: score >= 80 ? "optimal" : score >= 50 ? "partial" : "incomplete",
    hasRealName,
    hasHonorificOrRoleInName,
    hasJobTitle,
    hasProfileUrl,
    sameAsCount: sameAs.length,
    knowsAboutCount: knowsAbout.length,
    hasBio,
    hasAvatar,
    warnings,
  };
};

export const buildAuthorPersonJsonLd = (author = {}, shopDomain = "") => {
  const cleanName = String(author.name || "").trim();
  if (!cleanName || GENERIC_AUTHOR_NAMES.has(cleanName.toLowerCase())) {
    return null;
  }

  const sameAs = sanitizeStringArray(author.sameAs, { urlOnly: true });
  const knowsAbout = sanitizeStringArray(author.knowsAbout);
  const rawUrl = String(author.profileUrl || author.url || "").trim();
  const profileUrl = isValidHttpUrl(rawUrl)
    ? rawUrl
    : rawUrl.startsWith("/") && shopDomain
    ? `https://${String(shopDomain).replace(/^https?:\/\//i, "").replace(/\/.*$/, "")}${rawUrl}`
    : "";

  const node = {
    "@type": "Person",
    name: cleanName,
  };

  if (String(author.jobTitle || "").trim()) {
    node.jobTitle = String(author.jobTitle).trim();
  }
  if (profileUrl) {
    node.url = profileUrl;
  }
  if (isValidHttpUrl(author.avatarUrl || author.image || "")) {
    node.image = String(author.avatarUrl || author.image).trim();
  }
  if (String(author.shortBio || author.description || "").trim()) {
    node.description = String(author.shortBio || author.description).trim();
  }
  if (knowsAbout.length > 0) {
    node.knowsAbout = knowsAbout;
  }
  if (String(author.alumniOf || "").trim()) {
    node.alumniOf = {
      "@type": "EducationalOrganization",
      name: String(author.alumniOf).trim(),
    };
  }
  if (sameAs.length > 0) {
    node.sameAs = sameAs;
  }

  return node;
};

const toPublicAuthor = (doc, shopDomain = "", articleCount = 0) => {
  const plain = typeof doc?.toObject === "function" ? doc.toObject() : doc;
  const eeat = computeAuthorEeatStatus(plain);
  return {
    ...plain,
    id: String(plain._id),
    articleCount,
    eeat,
    personJsonLd: buildAuthorPersonJsonLd(plain, shopDomain),
  };
};

const ensureUniqueSlug = async (shopDomain, desiredSlug, excludeId = null) => {
  const base = toAuthorSlug(desiredSlug);
  let candidate = base;
  let counter = 2;
  const check = true;
  while (check) {
    const query = { shopId: shopDomain, slug: candidate };
    if (excludeId) query._id = { $ne: excludeId };
    const exists = await Author.exists(query);
    if (!exists) return candidate;
    candidate = `${base}-${counter++}`;
  }
};

export const listAuthors = async (shopDomain) => {
  if (mongoose.connection.readyState !== 1) {
    return [];
  }
  const [docs, blogs] = await Promise.all([
    Author.find({ shopId: shopDomain, status: { $ne: "archived" } })
      .sort({ isDefault: -1, updatedAt: -1 })
      .lean(),
    Blog.find({ shopId: shopDomain }, { author: 1, authorId: 1 }).lean(),
  ]);

  const countById = new Map();
  const countByName = new Map();
  for (const b of blogs) {
    if (b.authorId) {
      const k = String(b.authorId);
      countById.set(k, (countById.get(k) || 0) + 1);
    }
    if (b.author) {
      const k = String(b.author).trim().toLowerCase();
      countByName.set(k, (countByName.get(k) || 0) + 1);
    }
  }

  return docs.map((doc) => {
    const idCount = countById.get(String(doc._id)) || 0;
    const nameCount = countByName.get(String(doc.name || "").trim().toLowerCase()) || 0;
    return toPublicAuthor(doc, shopDomain, Math.max(idCount, nameCount));
  });
};

export const createAuthor = async (shopDomain, payload = {}) => {
  const name = String(payload.name || "").trim();
  if (!name) {
    const err = new Error("Author name is required.");
    err.status = 400;
    throw err;
  }
  if (GENERIC_AUTHOR_NAMES.has(name.toLowerCase())) {
    const err = new Error(
      `"${name}" is a generic name. Use a real person's name to satisfy Google E-E-A-T.`
    );
    err.status = 400;
    throw err;
  }

  const slug = await ensureUniqueSlug(shopDomain, payload.slug || name);
  const isDefault = Boolean(payload.isDefault);
  if (isDefault) {
    await Author.updateMany({ shopId: shopDomain }, { $set: { isDefault: false } });
  }

  const doc = await Author.create({
    shopId: shopDomain,
    name,
    slug,
    jobTitle: String(payload.jobTitle || "").trim(),
    shortBio: String(payload.shortBio || "").trim(),
    avatarUrl: String(payload.avatarUrl || "").trim(),
    profileUrl: String(payload.profileUrl || "").trim(),
    sameAs: sanitizeStringArray(payload.sameAs, { urlOnly: true }),
    knowsAbout: sanitizeStringArray(payload.knowsAbout),
    credentials: String(payload.credentials || "").trim(),
    alumniOf: String(payload.alumniOf || "").trim(),
    isDefault,
    status: "active",
  });

  return toPublicAuthor(doc, shopDomain, 0);
};

export const updateAuthor = async (shopDomain, id, payload = {}) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const err = new Error("Invalid author ID.");
    err.status = 400;
    throw err;
  }
  const existing = await Author.findOne({ _id: id, shopId: shopDomain });
  if (!existing) {
    const err = new Error("Author not found.");
    err.status = 404;
    throw err;
  }

  const nextName =
    payload.name !== undefined ? String(payload.name || "").trim() : existing.name;
  if (!nextName) {
    const err = new Error("Author name cannot be empty.");
    err.status = 400;
    throw err;
  }
  if (GENERIC_AUTHOR_NAMES.has(nextName.toLowerCase())) {
    const err = new Error(
      `"${nextName}" is a generic name. Use a real person's name.`
    );
    err.status = 400;
    throw err;
  }

  const nextSlug =
    payload.slug !== undefined
      ? await ensureUniqueSlug(shopDomain, payload.slug || nextName, existing._id)
      : existing.slug;

  const isDefault =
    payload.isDefault !== undefined ? Boolean(payload.isDefault) : existing.isDefault;
  if (isDefault && !existing.isDefault) {
    await Author.updateMany(
      { shopId: shopDomain, _id: { $ne: existing._id } },
      { $set: { isDefault: false } }
    );
  }

  existing.name = nextName;
  existing.slug = nextSlug;
  if (payload.jobTitle !== undefined) existing.jobTitle = String(payload.jobTitle || "").trim();
  if (payload.shortBio !== undefined) existing.shortBio = String(payload.shortBio || "").trim();
  if (payload.avatarUrl !== undefined) existing.avatarUrl = String(payload.avatarUrl || "").trim();
  if (payload.profileUrl !== undefined) existing.profileUrl = String(payload.profileUrl || "").trim();
  if (payload.sameAs !== undefined) {
    existing.sameAs = sanitizeStringArray(payload.sameAs, { urlOnly: true });
  }
  if (payload.knowsAbout !== undefined) {
    existing.knowsAbout = sanitizeStringArray(payload.knowsAbout);
  }
  if (payload.credentials !== undefined) existing.credentials = String(payload.credentials || "").trim();
  if (payload.alumniOf !== undefined) existing.alumniOf = String(payload.alumniOf || "").trim();
  existing.isDefault = isDefault;

  await existing.save();
  return toPublicAuthor(existing, shopDomain, 0);
};

export const setDefaultAuthor = async (shopDomain, id) => {
  return updateAuthor(shopDomain, id, { isDefault: true });
};

export const deleteAuthor = async (shopDomain, id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const err = new Error("Invalid author ID.");
    err.status = 400;
    throw err;
  }
  const deleted = await Author.findOneAndDelete({ _id: id, shopId: shopDomain });
  if (!deleted) {
    const err = new Error("Author not found.");
    err.status = 404;
    throw err;
  }
  return deleted;
};

export const syncAuthorsFromStore = async (shopDomain) => {
  if (mongoose.connection.readyState !== 1) {
    return { createdCount: 0, authors: [] };
  }

  const [existingAuthors, dbBlogs, shopifyAuthorsRes] = await Promise.all([
    Author.find({ shopId: shopDomain }).lean(),
    Blog.find({ shopId: shopDomain }, { author: 1 }).lean(),
    shopifyGraphqlService.getShopAuthors(shopDomain).catch(() => []),
  ]);

  const existingNames = new Set(
    existingAuthors.map((a) => String(a.name || "").trim().toLowerCase())
  );

  const candidateNames = new Set();
  for (const b of dbBlogs) {
    const n = String(b?.author || "").trim();
    if (n && !GENERIC_AUTHOR_NAMES.has(n.toLowerCase())) {
      candidateNames.add(n);
    }
  }
  for (const entry of shopifyAuthorsRes || []) {
    const n =
      typeof entry === "string"
        ? entry.trim()
        : entry?.value === "default"
        ? ""
        : String(entry?.label || entry?.name || entry?.value || "").trim();
    if (n && !GENERIC_AUTHOR_NAMES.has(n.toLowerCase())) {
      candidateNames.add(n);
    }
  }

  const cleanHost = String(shopDomain || "")
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .trim();

  let createdCount = 0;
  for (const name of candidateNames) {
    const key = name.toLowerCase();
    if (existingNames.has(key)) continue;
    existingNames.add(key);
    const slug = await ensureUniqueSlug(shopDomain, name);
    await Author.create({
      shopId: shopDomain,
      name,
      slug,
      profileUrl: cleanHost ? `https://${cleanHost}/pages/author-${slug}` : "",
      isDefault: existingAuthors.length === 0 && createdCount === 0,
      status: "active",
    });
    createdCount++;
  }

  const authors = await listAuthors(shopDomain);
  return { createdCount, authors };
};

export const resolveAuthorProfileForBlog = async (
  shopDomain,
  { authorId = null, author = "", authorProfile = null } = {}
) => {
  if (authorProfile && typeof authorProfile === "object" && authorProfile.name) {
    return authorProfile;
  }

  const cleanAuthorName = String(author || "").trim();
  if (
    (!authorId && (!cleanAuthorName || GENERIC_AUTHOR_NAMES.has(cleanAuthorName.toLowerCase()))) ||
    mongoose.connection.readyState !== 1
  ) {
    return null;
  }

  let doc = null;
  if (authorId && mongoose.Types.ObjectId.isValid(authorId)) {
    doc = await Author.findOne({ _id: authorId, shopId: shopDomain }).lean();
  }
  if (!doc && cleanAuthorName) {
    const escaped = cleanAuthorName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    doc = await Author.findOne({
      shopId: shopDomain,
      name: { $regex: new RegExp(`^${escaped}$`, "i") },
    }).lean();
  }

  return doc || null;
};
