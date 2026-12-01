import { useState, useEffect } from "react";
import {
  BlockStack,
  InlineStack,
  Text,
  TextField,
  Select,
  Checkbox,
  Button,
} from "@shopify/polaris";
import { MagicIcon } from "@shopify/polaris-icons";
import { applySeoQuickFix } from "../../utils/seoQuickFixer";

const GENERIC_AUTHORS = new Set([
  "admin",
  "administrator",
  "editorial",
  "editorial team",
  "nhóm biên tập",
  "team",
  "store default",
  "default",
  "default (store default)",
  "bloggenius",
  "staff",
  "guest",
  "author",
]);

const toSlug = (val = "") =>
  String(val || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

export function InlineSeoFixForm({
  item,
  postData = {},
  blocks = [],
  onSaveAndSync,
  onClose,
}) {
  const ruleKey = item?.key || item?.id || "";
  const [saving, setSaving] = useState(false);

  // Field states initialized from current postData
  const [seoTitle, setSeoTitle] = useState(
    postData.seoTitle || postData.title || ""
  );
  const [metaDescription, setMetaDescription] = useState(
    postData.metaDescription || postData.excerpt || ""
  );
  const [h1Title, setH1Title] = useState(postData.title || "");
  const [handle, setHandle] = useState(
    postData.handle || toSlug(postData.title || "")
  );
  const [createRedirect, setCreateRedirect] = useState(
    Boolean(postData.shopifyArticleId)
  );
  const [authorName, setAuthorName] = useState(
    postData.author && !GENERIC_AUTHORS.has(postData.author.toLowerCase())
      ? postData.author
      : ""
  );
  const [imageAlt, setImageAlt] = useState(postData.imageAlt || "");
  const [socialUrls, setSocialUrls] = useState(
    Array.isArray(postData.sameAs) ? postData.sameAs.join(", ") : ""
  );
  const [includeSchemaToggle, setIncludeSchemaToggle] = useState(true);

  // Lazy-loaded Shopify store data (authors & products)
  const [storeAuthors, setStoreAuthors] = useState([]);
  const [storeProducts, setStoreProducts] = useState([]);
  const [selectedProductHandle, setSelectedProductHandle] = useState("");
  const [anchorText, setAnchorText] = useState(
    postData.keyword || postData.title || ""
  );

  useEffect(() => {
    if (ruleKey === "author_eeat_signals") {
      fetch("/api/shop/authors")
        .then((r) => r.json())
        .then((d) => {
          const list = (d?.authors || []).filter(
            (a) => a && !GENERIC_AUTHORS.has(String(a).toLowerCase())
          );
          setStoreAuthors(list);
        })
        .catch(() => {});
    }

    if (
      ruleKey === "page_internal_link" ||
      ruleKey === "page_link_descriptive_text"
    ) {
      fetch("/api/shop/products")
        .then((r) => r.json())
        .then((d) => {
          const list = d?.products || [];
          setStoreProducts(list);
          if (list[0]?.handle) {
            setSelectedProductHandle(list[0].handle);
            if (!anchorText) setAnchorText(list[0].title || "");
          }
        })
        .catch(() => {});
    }
  }, [ruleKey]);

  const submitPatch = async ({
    patchPostData = {},
    nextBlocks = null,
    redirect = false,
    message = "",
  }) => {
    setSaving(true);
    try {
      await onSaveAndSync({
        ruleKey,
        patchPostData,
        nextBlocks,
        createRedirect: redirect,
        oldHandle: postData.handle || "",
        message,
      });
      if (onClose) onClose();
    } finally {
      setSaving(false);
    }
  };

  // 1. Meta Title
  if (ruleKey === "page_title" || ruleKey === "duplicate_meta_title") {
    const len = seoTitle.trim().length;
    return (
      <BlockStack gap="250">
        <TextField
          label="Meta title (30–60 chars recommended)"
          value={seoTitle}
          onChange={setSeoTitle}
          autoComplete="off"
          helpText={`${len}/60 chars${len > 60 ? " — too long" : len < 30 ? " — too short" : " — optimal"}`}
        />
        <InlineStack gap="200" align="space-between">
          <Button
            size="micro"
            onClick={() => {
              const auto = applySeoQuickFix(ruleKey, postData, blocks);
              if (auto?.patchPostData?.seoTitle) {
                setSeoTitle(auto.patchPostData.seoTitle);
              }
            }}
          >
            Auto-suggest
          </Button>
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!seoTitle.trim()}
            onClick={() =>
              submitPatch({
                patchPostData: { seoTitle: seoTitle.trim() },
                message: "Updated Meta title & synced.",
              })
            }
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  // 2. Meta Description
  if (
    ruleKey === "page_description" ||
    ruleKey === "duplicate_meta_description"
  ) {
    const len = metaDescription.trim().length;
    return (
      <BlockStack gap="250">
        <TextField
          label="Meta description (70–160 chars)"
          value={metaDescription}
          onChange={setMetaDescription}
          multiline={2}
          autoComplete="off"
          helpText={`${len}/160 chars${len > 160 ? " — too long" : len < 70 ? " — too short" : " — optimal"}`}
        />
        <InlineStack gap="200" align="space-between">
          <Button
            size="micro"
            onClick={() => {
              const auto = applySeoQuickFix(ruleKey, postData, blocks);
              if (auto?.patchPostData?.metaDescription) {
                setMetaDescription(auto.patchPostData.metaDescription);
              }
            }}
          >
            Auto-suggest
          </Button>
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!metaDescription.trim()}
            onClick={() =>
              submitPatch({
                patchPostData: { metaDescription: metaDescription.trim() },
                message: "Updated Meta description & synced.",
              })
            }
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  // 3. H1 Heading
  if (ruleKey === "page_h1") {
    const len = h1Title.trim().length;
    return (
      <BlockStack gap="250">
        <TextField
          label="Main H1 / Article Title (30–70 chars)"
          value={h1Title}
          onChange={setH1Title}
          autoComplete="off"
          helpText={`${len}/70 chars`}
        />
        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!h1Title.trim()}
            onClick={() =>
              submitPatch({
                patchPostData: { title: h1Title.trim() },
                message: "Updated H1 title & synced.",
              })
            }
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  // 4. URL Handle + 301 Redirect Toggle
  if (ruleKey === "page_url") {
    return (
      <BlockStack gap="250">
        <TextField
          label="Clean URL handle"
          value={handle}
          onChange={(v) => setHandle(toSlug(v))}
          prefix="/blogs/.../"
          autoComplete="off"
        />
        {Boolean(postData.shopifyArticleId) && (
          <Checkbox
            label="Create 301 redirect from old URL on Shopify"
            checked={createRedirect}
            onChange={setCreateRedirect}
          />
        )}
        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!handle.trim()}
            onClick={() =>
              submitPatch({
                patchPostData: { handle: handle.trim() },
                redirect: createRedirect,
                message: createRedirect
                  ? "Updated URL handle & created 301 redirect."
                  : "Updated URL handle & synced.",
              })
            }
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  // 5. Author E-E-A-T
  if (ruleKey === "author_eeat_signals") {
    const authorOptions = [
      { label: "Choose store author...", value: "" },
      ...storeAuthors.map((a) => ({ label: a, value: a })),
    ];
    return (
      <BlockStack gap="250">
        {storeAuthors.length > 0 && (
          <Select
            label="Select verified Shopify author"
            options={authorOptions}
            value={storeAuthors.includes(authorName) ? authorName : ""}
            onChange={(val) => {
              if (val) setAuthorName(val);
            }}
          />
        )}
        <TextField
          label="Or enter real author name"
          value={authorName}
          onChange={setAuthorName}
          placeholder="e.g. Sarah Jenkins"
          autoComplete="off"
          helpText="Avoid generic names like Admin or Store Default."
        />
        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={
              !authorName.trim() ||
              GENERIC_AUTHORS.has(authorName.trim().toLowerCase())
            }
            onClick={() =>
              submitPatch({
                patchPostData: { author: authorName.trim() },
                message: `Assigned verified author "${authorName.trim()}" & synced.`,
              })
            }
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  // 6. Image Alt
  if (ruleKey === "page_image" || ruleKey === "page_meta_og") {
    return (
      <BlockStack gap="250">
        <TextField
          label="Featured Image Alt Text"
          value={imageAlt}
          onChange={setImageAlt}
          placeholder="Describe image with primary topic..."
          autoComplete="off"
        />
        <InlineStack gap="200" align="space-between">
          <Button
            size="micro"
            onClick={() => {
              const auto = applySeoQuickFix(ruleKey, postData, blocks);
              if (auto?.patchPostData?.imageAlt) {
                setImageAlt(auto.patchPostData.imageAlt);
              }
            }}
          >
            Auto-fill
          </Button>
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!imageAlt.trim()}
            onClick={() =>
              submitPatch({
                patchPostData: { imageAlt: imageAlt.trim() },
                message: "Updated image alt text & synced.",
              })
            }
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  // 7. Internal Link to Product/Collection
  if (
    ruleKey === "page_internal_link" ||
    ruleKey === "page_link_descriptive_text"
  ) {
    const productOptions = storeProducts.length
      ? storeProducts.map((p) => ({
          label: p.title,
          value: p.handle,
        }))
      : [{ label: "Related Store Collection (/collections/all)", value: "all" }];

    return (
      <BlockStack gap="250">
        <Select
          label="Target Shopify product / collection"
          options={productOptions}
          value={selectedProductHandle || productOptions[0]?.value}
          onChange={(val) => {
            setSelectedProductHandle(val);
            const found = storeProducts.find((p) => p.handle === val);
            if (found?.title) setAnchorText(found.title);
          }}
        />
        <TextField
          label="Descriptive anchor text"
          value={anchorText}
          onChange={setAnchorText}
          placeholder="e.g. Organic Cotton Newborn Onesies"
          autoComplete="off"
        />
        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            disabled={!anchorText.trim()}
            onClick={() => {
              const targetHref =
                selectedProductHandle && selectedProductHandle !== "all"
                  ? `/products/${selectedProductHandle}`
                  : "/collections/all";
              const newBlock = {
                id: `block-link-${Date.now()}`,
                type: "paragraph",
                text: `Recommended for your store: <a href="${targetHref}">${anchorText.trim()}</a>`,
              };
              const nextBlocks = [...blocks, newBlock];
              submitPatch({
                nextBlocks,
                message: `Inserted clean internal link to ${targetHref} & synced.`,
              });
            }}
          >
            Insert Link &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  // 8. Organization / Brand sameAs Entity
  if (ruleKey === "org_entity_schema" || ruleKey === "org_schema") {
    return (
      <BlockStack gap="250">
        <TextField
          label="Social / sameAs URLs (comma-separated)"
          value={socialUrls}
          onChange={setSocialUrls}
          placeholder="https://instagram.com/yourbrand, https://facebook.com/yourbrand"
          autoComplete="off"
        />
        <Checkbox
          label="Embed Organization JSON-LD schema into article HTML"
          checked={includeSchemaToggle}
          onChange={setIncludeSchemaToggle}
        />
        <InlineStack align="end">
          <Button
            size="micro"
            variant="primary"
            loading={saving}
            onClick={() => {
              const sameAsList = socialUrls
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
              const auto = applySeoQuickFix(ruleKey, postData, blocks);
              submitPatch({
                patchPostData: {
                  ...(auto?.patchPostData || {}),
                  sameAs: sameAsList,
                  embedOrgSchema: includeSchemaToggle,
                },
                nextBlocks: auto?.nextBlocks || null,
                message: "Updated Brand Entity schema & synced.",
              });
            }}
          >
            Save &amp; Sync
          </Button>
        </InlineStack>
      </BlockStack>
    );
  }

  // 9. Default Toggle / Action for GEO Blocks, Schemas, Freshness & Other Auto-Fixable Rules
  return (
    <BlockStack gap="250">
      <Checkbox
        label={`Enable & apply fix for "${item?.label || ruleKey}"`}
        checked={includeSchemaToggle}
        onChange={setIncludeSchemaToggle}
      />
      {item?.hint && (
        <Text as="p" variant="bodyXs" tone="subdued">
          {item.hint}
        </Text>
      )}
      <InlineStack align="end">
        <Button
          size="micro"
          variant="primary"
          icon={MagicIcon}
          loading={saving}
          disabled={!includeSchemaToggle}
          onClick={() => {
            const auto = applySeoQuickFix(ruleKey, postData, blocks);
            if (!auto) return;
            submitPatch({
              patchPostData: auto.patchPostData || {},
              nextBlocks: auto.nextBlocks || null,
              message:
                auto.message || `Applied & synced ${item?.label || ruleKey}.`,
            });
          }}
        >
          Apply &amp; Sync
        </Button>
      </InlineStack>
    </BlockStack>
  );
}

export default InlineSeoFixForm;
