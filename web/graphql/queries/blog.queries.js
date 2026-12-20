export const GET_STORE_BLOGS_QUERY = `
  query GetStoreBlogs {
    blogs(first: 250) {
      edges {
        node {
          id
          title
          handle
          commentPolicy
        }
      }
    }
  }
`;

export const GET_STORE_AUTHORS_QUERY = `
  query GetStoreAuthors {
    articles(first: 100) {
      edges {
        node {
          author {
            name
          }
        }
      }
    }
  }
`;

export const GET_ALL_STORE_ARTICLES_QUERY = `
  query GetAllStoreArticles($first: Int!, $after: String, $query: String, $compact: Boolean! = false) {
    shop {
      primaryDomain {
        host
      }
      myshopifyDomain
      ianaTimezone @include(if: $compact)
    }
    articles(first: $first, after: $after, sortKey: UPDATED_AT, reverse: true, query: $query) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          handle
          title
          body @skip(if: $compact)
          summary @skip(if: $compact)
          tags @skip(if: $compact)
          isPublished
          publishedAt
          updatedAt
          createdAt
          image {
            url
            altText
          }
          author @skip(if: $compact) {
            name
          }
          blog {
            id
            title
            handle
          }
          metafields(keys: ["global.description_tag", "global.title_tag"], first: 5) @skip(if: $compact) {
            nodes {
              key
              value
            }
          }
        }
      }
    }
  }
`;

export const GET_SHOPIFY_ARTICLE_BY_ID_QUERY = `
  query GetShopifyArticleById($id: ID!) {
    shop {
      primaryDomain {
        host
      }
      myshopifyDomain
    }
    article(id: $id) {
      id
      handle
      title
      body
      summary
      tags
      isPublished
      publishedAt
      updatedAt
      createdAt
      image {
        url
        altText
      }
      author {
        name
      }
      blog {
        id
        title
        handle
      }
      metafields(keys: ["global.description_tag", "global.title_tag"], first: 5) {
        nodes {
          key
          value
        }
      }
    }
  }
`;

export const GET_MAIN_THEME_FILES_QUERY = `
  query GetMainThemeFiles($filenames: [String!], $after: String) {
    themes(roles: [MAIN], first: 1) {
      nodes {
        id
        name
        role
        files(first: 250, after: $after, filenames: $filenames) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            filename
            body {
              ... on OnlineStoreThemeFileBodyText {
                content
              }
            }
          }
        }
      }
    }
  }
`;
