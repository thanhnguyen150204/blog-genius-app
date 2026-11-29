export const CREATE_SHOPIFY_ARTICLE_MUTATION = `
  mutation CreateShopifyArticle($article: ArticleCreateInput!) {
    articleCreate(article: $article) {
      article {
        id
        title
        handle
        isPublished
        onlineStoreUrl
      }
      userErrors {
        field
        message
      }
    }
  }
`;

