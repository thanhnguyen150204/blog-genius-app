import { Card } from "@shopify/polaris";
import { SkeletonBox, SkeletonCircle, SkeletonPill } from "../common/Skeleton";
import "../common/Skeleton.scss";

export function StudioTableSkeleton({ rows = 6 }) {
  return (
    <Card padding="0">
      {/* Sub-nav & Search Skeleton */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "12px 16px",
          borderBottom: "1px solid #f1f2f4",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", gap: "8px" }}>
          <SkeletonBox width="52px" height="28px" borderRadius="6px" />
          <SkeletonBox width="78px" height="28px" borderRadius="6px" />
          <SkeletonBox width="64px" height="28px" borderRadius="6px" />
          <SkeletonBox width="82px" height="28px" borderRadius="6px" />
        </div>
        <SkeletonBox width="240px" height="32px" borderRadius="6px" />
      </div>

      {/* Table Header Skeleton */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "36px 2.4fr 1fr 1fr 1fr 64px 64px 96px 52px",
          alignItems: "center",
          gap: "12px",
          padding: "12px 16px",
          backgroundColor: "#f9fafb",
          borderBottom: "1px solid #f1f2f4",
        }}
      >
        <SkeletonBox width="16px" height="16px" borderRadius="4px" />
        <SkeletonBox width="60px" height="12px" />
        <SkeletonBox width="44px" height="12px" />
        <SkeletonBox width="54px" height="12px" />
        <SkeletonBox width="84px" height="12px" />
        <SkeletonBox width="32px" height="12px" />
        <SkeletonBox width="32px" height="12px" />
        <SkeletonBox width="48px" height="12px" />
        <SkeletonBox width="38px" height="12px" />
      </div>

      {/* Table Rows Skeleton */}
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          style={{
            display: "grid",
            gridTemplateColumns: "36px 2.4fr 1fr 1fr 1fr 64px 64px 96px 52px",
            alignItems: "center",
            gap: "12px",
            padding: "14px 16px",
            borderBottom: idx === rows - 1 ? "none" : "1px solid #f1f2f4",
          }}
        >
          <SkeletonBox width="16px" height="16px" borderRadius="4px" />
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <SkeletonBox width={idx % 2 === 0 ? "82%" : "68%"} height="14px" />
            <SkeletonBox width="44%" height="11px" />
          </div>
          <SkeletonPill width="86px" height="22px" />
          <SkeletonBox width="78%" height="13px" />
          <SkeletonBox width="74px" height="13px" />
          <SkeletonCircle size={26} />
          <SkeletonCircle size={26} />
          <SkeletonPill width="68px" height="22px" />
          <SkeletonBox width="24px" height="24px" borderRadius="6px" />
        </div>
      ))}
    </Card>
  );
}

export default StudioTableSkeleton;

