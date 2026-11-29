export const GET_SHOP_INFO_QUERY = `
  query GetShopInfo {
    shop {
      id
      name
      myshopifyDomain
      email
      currencyCode
      primaryDomain {
        url
        host
      }
      plan {
        displayName
      }
    }
  }
`;

