export const PRODUCT_FIELDS_FRAGMENT = `
  id
  title
  handle
  vendor
  description
  descriptionHtml
  featuredImage {
    url
    altText
  }
  images(first: 10) {
    edges {
      node {
        url
        altText
      }
    }
  }
  priceRangeV2 {
    minVariantPrice {
      amount
      currencyCode
    }
  }
  variants(first: 25) {
    edges {
      node {
        id
        title
        price
        compareAtPrice
        availableForSale
        image {
          url
        }
      }
    }
  }
  totalInventory
`;

export const GET_STORE_PRODUCTS_QUERY = `
  query GetStoreProducts($first: Int!, $query: String) {
    products(first: $first, query: $query) {
      edges {
        node {
          ${PRODUCT_FIELDS_FRAGMENT}
        }
      }
    }
  }
`;

export const GET_PRODUCT_BY_HANDLE_QUERY = `
  query GetProductByHandle($handle: String!) {
    productByHandle(handle: $handle) {
      ${PRODUCT_FIELDS_FRAGMENT}
    }
  }
`;

export const COLLECTION_FIELDS_FRAGMENT = `
  id
  title
  handle
  description
  descriptionHtml
  image {
    url
    altText
  }
  productsCount {
    count
  }
`;

export const GET_STORE_COLLECTIONS_QUERY = `
  query GetStoreCollections($first: Int!, $query: String) {
    collections(first: $first, query: $query) {
      edges {
        node {
          ${COLLECTION_FIELDS_FRAGMENT}
        }
      }
    }
  }
`;

