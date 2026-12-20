import Shop from "../model/shop.model.js";

export const findByDomain = async (shopDomain) => {
  return Shop.findOne({ shopDomain: shopDomain.toLowerCase() });
};

export const findActiveByDomain = async (shopDomain) => {
  return Shop.findOne({
    shopDomain: shopDomain.toLowerCase(),
    isActive: true,
  });
};

export const upsertShop = async ({
  shopDomain,
  accessToken,
  refreshToken = undefined,
  expiresAt = undefined,
  refreshTokenExpiresAt = undefined,
  scope = "",
  email,
  shopName,
  currency,
}) => {
  const normalizedDomain = shopDomain.toLowerCase();

  return Shop.findOneAndUpdate(
    { shopDomain: normalizedDomain },
    {
      $set: {
        accessToken,
        scope,
        isActive: true,
        uninstalledAt: null,
        ...(refreshToken !== undefined && { refreshToken }),
        ...(expiresAt !== undefined && { expiresAt }),
        ...(refreshTokenExpiresAt !== undefined && { refreshTokenExpiresAt }),
        ...(email && { email }),
        ...(shopName && { shopName }),
        ...(currency && { currency }),
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
};

export const deactivateShop = async (shopDomain) => {
  return Shop.findOneAndUpdate(
    { shopDomain: shopDomain.toLowerCase() },
    {
      $set: {
        isActive: false,
        uninstalledAt: new Date(),
      },
    },
    { new: true }
  );
};

export const updatePlan = async (shopDomain, plan) => {
  return Shop.findOneAndUpdate(
    { shopDomain: shopDomain.toLowerCase() },
    { $set: { plan } },
    { new: true }
  );
};

export const updateSettings = async (
  shopDomain,
  { storefrontPassword, appLanguage, businessDesc, targetCustomer } = {}
) => {
  return Shop.findOneAndUpdate(
    { shopDomain: shopDomain.toLowerCase() },
    {
      $set: {
        ...(storefrontPassword !== undefined && {
          storefrontPassword: String(storefrontPassword),
        }),
        ...(appLanguage === "en" || appLanguage === "vi"
          ? { appLanguage }
          : {}),
        ...(businessDesc !== undefined && { businessDesc }),
        ...(targetCustomer !== undefined && { targetCustomer }),
      },
    },
    { new: true, runValidators: true }
  );
};
