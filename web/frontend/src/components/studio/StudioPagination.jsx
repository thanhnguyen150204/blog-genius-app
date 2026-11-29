import { Pagination, InlineStack } from "@shopify/polaris";

export function StudioPagination({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  pageSize = 20,
  onPreviousPage,
  onNextPage,
}) {
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);
  const label =
    totalItems > 0
      ? `${startItem}-${endItem} of ${totalItems}`
      : `${currentPage} / ${Math.max(1, totalPages)}`;

  return (
    <InlineStack align="center">
      <Pagination
        hasPrevious={currentPage > 1}
        onPrevious={onPreviousPage}
        hasNext={currentPage < totalPages}
        onNext={onNextPage}
        label={label}
      />
    </InlineStack>
  );
}

export default StudioPagination;
