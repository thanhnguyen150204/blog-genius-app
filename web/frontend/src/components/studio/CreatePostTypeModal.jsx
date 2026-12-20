import {
  BlockStack,
  Box,
  Button,
  Icon,
  InlineGrid,
  InlineStack,
  Modal,
  Text,
} from "@shopify/polaris";
import { EditIcon, MagicIcon } from "@shopify/polaris-icons";
import { useI18n } from "../../i18n/I18nContext";

function CreateOption({ icon, title, description, action, onSelect, primary = false }) {
  return (
    <div
      className="studio-create-option"
      onClick={(event) => {
        if (!event.target.closest("button")) onSelect();
      }}
    >
      <BlockStack gap="200" align="start">
        <InlineStack gap="200" blockAlign="center">
          <Box padding="150" background="bg-surface-secondary" borderRadius="200">
            <Icon source={icon} />
          </Box>
          <Text as="h3" variant="headingSm">{title}</Text>
        </InlineStack>
        <Text as="p" variant="bodyMd" tone="subdued">{description}</Text>
      </BlockStack>
      <Button fullWidth variant={primary ? "primary" : "secondary"} onClick={onSelect}>
        {action}
      </Button>
    </div>
  );
}

export function CreatePostTypeModal({
  open,
  onClose,
  onSelectAiGenerate,
  onSelectScratch,
}) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("studio.createModal.title")}
      secondaryActions={[{ content: t("common.cancel"), onAction: onClose }]}
    >
      <Modal.Section>
        <BlockStack gap="300">
          <Text as="p" variant="bodyMd">{t("studio.createModal.subtitle")}</Text>
          <InlineGrid columns={{ xs: 1, sm: 2 }} gap="300">
            <CreateOption
              primary
              icon={MagicIcon}
              title={t("studio.createModal.aiTitle")}
              description={t("studio.createModal.aiDesc")}
              action={t("studio.createModal.aiButton")}
              onSelect={onSelectAiGenerate}
            />
            <CreateOption
              icon={EditIcon}
              title={t("studio.createModal.scratchTitle")}
              description={t("studio.createModal.scratchDesc")}
              action={t("studio.createModal.scratchButton")}
              onSelect={onSelectScratch}
            />
          </InlineGrid>
        </BlockStack>
      </Modal.Section>
    </Modal>
  );
}

export default CreatePostTypeModal;
