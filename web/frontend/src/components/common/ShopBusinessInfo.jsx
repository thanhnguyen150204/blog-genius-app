import { useCallback, useEffect, useRef, useState } from "react";
import { Button, InlineStack, Text } from "@shopify/polaris";
import { SaveIcon } from "@shopify/polaris-icons";
import { useI18n } from "../../i18n/I18nContext";

const fields = ["businessDesc", "targetCustomer"];

async function requestSettings(signal, patch) {
  const response = await fetch("/api/shop/settings", {
    signal,
    ...(patch && {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }),
  });
  if (!response.ok) throw new Error("Shop settings request failed");
  const data = await response.json();
  if (!data.success || !data.settings?.shopDomain ||
      !fields.every((field) => typeof data.settings[field] === "string")) {
    throw new Error("Invalid shop settings");
  }
  return data.settings;
}

function businessInfo({ shopDomain, businessDesc, targetCustomer }) {
  return { shopDomain, businessDesc, targetCustomer };
}

export function useShopBusinessInfo(onLoad) {
  const [saved, setSaved] = useState(null);
  const [edits, setEdits] = useState({});
  const [status, setStatus] = useState("loading");
  const pending = useRef(null);

  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setStatus("loading");
    setSaved(null);
    try {
      const settings = await requestSettings(controller.signal);
      if (controller.signal.aborted) return;
      setSaved(businessInfo(settings));
      onLoad?.(settings);
      setStatus("ready");
    } catch {
      if (!controller.signal.aborted) setStatus("loadError");
    }
  }, [onLoad]);

  useEffect(() => {
    const changeShop = () => {
      setEdits({});
      load();
    };
    load();
    window.addEventListener("bloggenius:shop-updated", changeShop);
    return () => {
      pending.current?.abort();
      window.removeEventListener("bloggenius:shop-updated", changeShop);
    };
  }, [load]);

  const edit = (field, next) => {
    setEdits((prev) => ({
      ...prev,
      [field]: typeof next === "function" ? next(prev[field] ?? saved?.[field] ?? "") : next,
    }));
    setStatus((prev) => prev === "saved" || prev === "saveError" ? "ready" : prev);
  };

  const changes = fields.filter((key) => edits[key] !== undefined && edits[key] !== saved?.[key]);
  const save = async () => {
    if (!saved || !changes.length || status === "saving") return;
    const controller = new AbortController();
    pending.current = controller;
    setStatus("saving");
    try {
      const patch = { expectedShopDomain: saved.shopDomain };
      for (const key of changes) patch[key] = edits[key];
      const settings = await requestSettings(controller.signal, patch);
      if (controller.signal.aborted) return;
      setSaved(businessInfo(settings));
      setEdits({});
      setStatus("saved");
    } catch {
      if (!controller.signal.aborted) setStatus("saveError");
    }
  };

  return {
    businessDesc: edits.businessDesc ?? saved?.businessDesc ?? "",
    targetCustomer: edits.targetCustomer ?? saved?.targetCustomer ?? "",
    setBusinessDesc: (value) => edit("businessDesc", value),
    setTargetCustomer: (value) => edit("targetCustomer", value),
    status,
    dirty: changes.length > 0,
    disabled: !saved || status === "saving",
    save,
    retry: load,
  };
}

export function BusinessInfoActions({ info }) {
  const { t } = useI18n();
  const { status, dirty, save, retry, disabled } = info;
  const failure = status === "saveError" || status === "loadError";
  return (
    <InlineStack align="end" blockAlign="center" gap="300">
      {failure && <Text as="span" tone="critical">{t(`shopBusinessInfo.${status}`)}</Text>}
      {status === "saved" && <Text as="span" tone="success">{t("shopBusinessInfo.saved")}</Text>}
      {status === "ready" && dirty && <Text as="span" tone="subdued">{t("common.unsavedChanges")}</Text>}
      {status === "loadError" && (
        <Button onClick={retry}>{t("shopBusinessInfo.retry")}</Button>
      )}
      <Button
        variant="primary"
        icon={SaveIcon}
        onClick={save}
        disabled={disabled || !dirty}
        loading={status === "saving"}
      >
        {t("shopBusinessInfo.save")}
      </Button>
    </InlineStack>
  );
}
