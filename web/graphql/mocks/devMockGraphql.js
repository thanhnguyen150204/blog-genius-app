/**
 * High-quality development mock fallback when offline or in dev mode.
 */
export function handleDevMockGraphQL(query, variables = {}) {
  const devDomain = process.env.DEV_SHOP_DOMAIN || "jrstore1910.myshopify.com";

  // Mock Shop Info
  if (query.includes("GetShopInfo")) {
    return {
      data: {
        shop: {
          id: "gid://shopify/Shop/1",
          name: devDomain.replace(/\.myshopify\.com$/i, ""),
          myshopifyDomain: devDomain,
          email: "owner@example.com",
          currencyCode: "USD",
          primaryDomain: {
            url: `https://${devDomain}`,
            host: devDomain,
          },
          plan: {
            displayName: "Development",
          },
        },
      },
    };
  }

  // Mock Collections
  if (query.includes("GetStoreCollections") || query.includes("collections(")) {
    const sampleCollections = [
      {
        id: "gid://shopify/Collection/2001",
        title: "All-Mountain Snowboards",
        handle: "all-mountain-snowboards",
        description: "Versatile snowboards built for groomed runs and backcountry powder.",
        imageUrl: "https://images.unsplash.com/photo-1551698618-1dfe5d97d256?w=600&auto=format&fit=crop&q=80",
        productsCount: 12,
      },
      {
        id: "gid://shopify/Collection/2002",
        title: "Winter Outerwear & Gloves",
        handle: "winter-outerwear-gloves",
        description: "Waterproof jackets, insulated layers, and cold-weather gloves.",
        imageUrl: "https://images.unsplash.com/photo-1520006403909-838d6b92c22e?w=600&auto=format&fit=crop&q=80",
        productsCount: 18,
      },
      {
        id: "gid://shopify/Collection/2003",
        title: "Best Sellers",
        handle: "best-sellers",
        description: "Top-rated gear loved by our customers.",
        imageUrl: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&auto=format&fit=crop&q=80",
        productsCount: 24,
      },
    ];
    const qLower = String(variables?.query || "").trim().toLowerCase();
    const matched = qLower
      ? sampleCollections.filter((c) => c.title.toLowerCase().includes(qLower))
      : sampleCollections;
    return {
      data: {
        collections: {
          edges: matched.map((c) => ({
            node: {
              id: c.id,
              title: c.title,
              handle: c.handle,
              description: c.description,
              descriptionHtml: `<p>${c.description}</p>`,
              image: { url: c.imageUrl, altText: c.title },
              productsCount: { count: c.productsCount },
            },
          })),
        },
      },
    };
  }

  // Mock Products
  if (query.includes("products") || query.includes("productByHandle")) {
    const allMockProducts = [
      {
        id: "gid://shopify/Product/1001",
        title: "Alpine Explorer Pro Edition",
        handle: "alpine-explorer-pro",
        vendor: "Alpine",
        description:
          "High-performance all-mountain snowboard with tri-axial fiberglass and responsive edge control.",
        price: "499.00",
        currency: "USD",
        imageUrl:
          "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&auto=format&fit=crop&q=80",
        totalInventory: 24,
      },
      {
        id: "gid://shopify/Product/1002",
        title: "Summit Peak Carver 2.0",
        handle: "summit-peak-carver-2",
        vendor: "Summit",
        description:
          "Precision-engineered freestyle carving board with sintered base for extreme speed.",
        price: "429.00",
        currency: "USD",
        imageUrl:
          "https://images.unsplash.com/photo-1551698618-1dfe5d97d256?w=600&auto=format&fit=crop&q=80",
        totalInventory: 15,
      },
      {
        id: "gid://shopify/Product/1003",
        title: "Powder Nomad Mountain Deck",
        handle: "powder-nomad-mountain-deck",
        vendor: "Powder Nomad",
        description:
          "Deep powder directional board with rockered nose and carbon fiber reinforcement.",
        price: "549.00",
        currency: "USD",
        imageUrl:
          "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600&auto=format&fit=crop&q=80",
        totalInventory: 8,
      },
      {
        id: "gid://shopify/Product/1004",
        title: "Thermal Pro Alpine Gloves",
        handle: "thermal-pro-alpine-gloves",
        vendor: "Alpine",
        description:
          "GORE-TEX insulated winter gloves with touchscreen compatibility and leather palm.",
        price: "89.00",
        currency: "USD",
        imageUrl:
          "https://images.unsplash.com/photo-1520006403909-838d6b92c22e?w=600&auto=format&fit=crop&q=80",
        totalInventory: 42,
      },
    ];

    const toMockNode = (p) => ({
      id: p.id,
      title: p.title,
      handle: p.handle,
      vendor: p.vendor,
      description: p.description,
      descriptionHtml: `<p>${p.description}</p>`,
      featuredImage: { url: p.imageUrl, altText: p.title },
      images: { edges: [{ node: { url: p.imageUrl, altText: p.title } }] },
      priceRangeV2: {
        minVariantPrice: { amount: p.price, currencyCode: p.currency },
      },
      variants: {
        edges: [
          {
            node: {
              id: `${p.id}-v1`,
              title: "Default Title",
              price: p.price,
              compareAtPrice: null,
              availableForSale: true,
              image: { url: p.imageUrl },
            },
          },
        ],
      },
      totalInventory: p.totalInventory,
    });

    if (query.includes("productByHandle")) {
      const target =
        allMockProducts.find((p) => p.handle === variables.handle) ||
        allMockProducts[0];
      return {
        data: {
          productByHandle: target ? toMockNode(target) : null,
        },
      };
    }

    let filtered = allMockProducts;
    if (variables.query) {
      const q = variables.query.toLowerCase();
      filtered = allMockProducts.filter((p) => p.title.toLowerCase().includes(q));
    }

    return {
      data: {
        products: {
          edges: filtered.map((p) => ({ node: toMockNode(p) })),
        },
      },
    };
  }

  // Mock Full Store Articles
  if (query.includes("GetAllStoreArticles")) {
    const now = new Date().toISOString();
    return {
      data: {
        shop: {
          primaryDomain: { host: devDomain },
          myshopifyDomain: devDomain,
        },
        articles: {
          pageInfo: { hasNextPage: false, endCursor: null },
          edges: [
            {
              node: {
                id: "gid://shopify/Article/9001",
                handle: "ultimate-all-mountain-snowboard-guide",
                title: "Ultimate All-Mountain Snowboard Buying Guide 2026",
                body: `<div class="tp-answer-block"><p><strong>Summary:</strong> Choose a medium-flex directional twin snowboard sized between your chin and nose for versatile 2026 all-mountain riding.</p></div><h2>How to pick the right snowboard length?</h2><p>Match board length to rider weight and boot width for optimal edge control.</p><table><thead><tr><th>Rider Weight</th><th>Board Length</th></tr></thead><tbody><tr><td>60-75 kg</td><td>154-157 cm</td></tr></tbody></table>`,
                summary: "Complete 2026 guide to selecting an all-mountain snowboard.",
                tags: ["snowboard", "buyer guide"],
                isPublished: true,
                publishedAt: now,
                updatedAt: now,
                createdAt: now,
                image: {
                  url: "https://images.unsplash.com/photo-1551698618-1dfe5d97d256?w=800&auto=format&fit=crop&q=80",
                  altText: "Snowboarder carving on mountain",
                },
                author: { name: "Alex Morgan" },
                blog: {
                  id: "gid://shopify/Blog/102",
                  title: "Mountain Gear Guides",
                  handle: "guides",
                },
                metafields: {
                  nodes: [
                    {
                      key: "title_tag",
                      value: "Ultimate All-Mountain Snowboard Buying Guide 2026",
                    },
                    {
                      key: "description_tag",
                      value:
                        "Compare flex profiles, board sizing charts, and camber styles to pick the best all-mountain snowboard in 2026.",
                    },
                  ],
                },
              },
            },
            {
              node: {
                id: "gid://shopify/Article/9002",
                handle: "how-to-wax-your-snowboard-at-home",
                title: "How to Wax Your Snowboard at Home Step by Step",
                body: `<h2>Step 1: Clean the base</h2><p>Wipe down your snowboard base with citrus cleaner before applying hot wax.</p><ul><li>Use temperature-matched wax</li><li>Scrape cleanly from nose to tail</li></ul>`,
                summary: "Step-by-step snowboard hot waxing guide.",
                tags: ["maintenance", "how-to"],
                isPublished: false,
                publishedAt: null,
                updatedAt: now,
                createdAt: now,
                image: null,
                author: { name: "Jordan Lee" },
                blog: {
                  id: "gid://shopify/Blog/103",
                  title: "Pro Tips & Techniques",
                  handle: "tips",
                },
                metafields: { nodes: [] },
              },
            },
          ],
        },
      },
    };
  }

  // Mock Blogs
  if (query.includes("blogs")) {
    return {
      data: {
        blogs: {
          edges: [
            { node: { id: "gid://shopify/Blog/101", title: "News & Announcements", handle: "news" } },
            { node: { id: "gid://shopify/Blog/102", title: "Mountain Gear Guides", handle: "guides" } },
            { node: { id: "gid://shopify/Blog/103", title: "Pro Tips & Techniques", handle: "tips" } },
          ],
        },
      },
    };
  }

  // Mock Authors
  if (query.includes("articles") && query.includes("author")) {
    return {
      data: {
        articles: {
          edges: [
            { node: { author: { name: "Alex Morgan" } } },
            { node: { author: { name: "Jordan Lee" } } },
          ],
        },
      },
    };
  }

  // Mock Article Publish
  if (query.includes("articleCreate")) {
    return {
      data: {
        articleCreate: {
          article: {
            id: `gid://shopify/Article/${Date.now()}`,
            title: variables.article?.title || "Published Article",
            handle: "published-article",
            isPublished: true,
            onlineStoreUrl: `https://${devDomain}/blogs/news/published-article`,
          },
          userErrors: [],
        },
      },
    };
  }

  return { data: {} };
}

