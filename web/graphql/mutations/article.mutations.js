export const CREATE_SHOPIFY_ARTICLE_MUTATION = `
  mutation CreateShopifyArticle($article: ArticleCreateInput!) {
    articleCreate(article: $article) {
      article {
        id
        title
        handle
        isPublished
        publishedAt
        blog {
          id
          title
          handle
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const UPDATE_SHOPIFY_ARTICLE_MUTATION = `
  mutation UpdateShopifyArticle($id: ID!, $article: ArticleUpdateInput!) {
    articleUpdate(id: $id, article: $article) {
      article {
        id
        title
        handle
        isPublished
        publishedAt
        blog {
          id
          title
          handle
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const SET_SHOPIFY_METAFIELDS_MUTATION = `
  mutation SetShopifyMetafields($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields {
        id
        namespace
        key
        value
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const CREATE_URL_REDIRECT_MUTATION = `
  mutation CreateUrlRedirect($urlRedirect: UrlRedirectInput!) {
    urlRedirectCreate(urlRedirect: $urlRedirect) {
      urlRedirect {
        id
        path
        target
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const UPSERT_THEME_FILES_MUTATION = `
  mutation ThemeFilesUpsert($themeId: ID!, $files: [OnlineStoreThemeFilesUpsertFileInput!]!) {
    themeFilesUpsert(themeId: $themeId, files: $files) {
      upsertedThemeFiles {
        filename
      }
      userErrors {
        field
        message
      }
    }
  }
`;
