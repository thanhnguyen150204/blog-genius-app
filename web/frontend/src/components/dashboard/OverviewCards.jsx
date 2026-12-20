import { useState } from "react";
import { Badge, BlockStack, Button, Card, Divider, Icon, InlineStack, Pagination, Text, Tooltip } from "@shopify/polaris";
import { AlertCircleIcon, AlertTriangleIcon, CheckCircleIcon, ChevronRightIcon, InfoIcon, NoteIcon, SearchIcon, StoreIcon } from "@shopify/polaris-icons";
import { useNavigate } from "react-router-dom";
import { useI18n } from "../../i18n/I18nContext";
import { SlidingSegmentedControl } from "../SlidingSegmentedControl";

const storeRules = new Set([
  "favicon", "non_standard_policy_pages", "robots_txt", "aiCrawlers", "page_viewport",
  "site_name", "org_schema", "org_entity_schema", "missing_blog_article", "https_ssl",
]);
const pageSize = 3;
const priority = (post) => post.critical ? 0 : post.state === "unscanned" ? 1 : 2;
const newest = (a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0);
const issueText = (t, key) => t("dashboard.rules." + key, t("dashboard.unknown"));
const postCount = (t, count) => t(count === 1 ? "dashboard.postCountOne" : "dashboard.postCount", { count });

const statusStyle = {
  issues: { icon: AlertTriangleIcon, tone: "warning" },
  unscanned: { icon: SearchIcon, tone: "info" },
  passed: { icon: CheckCircleIcon, tone: "success" },
  critical: { icon: AlertCircleIcon, tone: "critical" },
  draft: { icon: NoteIcon },
};

function PostRow({ post, onOpen, timeZone }) {
  const [expanded, setExpanded] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const { t, locale } = useI18n();
  const { state, issues, title, scannedAt } = post;
  const status = post.critical ? "critical" : state;
  const action = { draft: "edit", passed: "open", unscanned: "check", issues: "fix" }[state];
  const date = scannedAt || post.updatedAt;
  const dateText = date && Number.isFinite(Date.parse(date))
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone }).format(new Date(date)) : "";
  const countText = issues.length ? t(issues.length === 1 ? "dashboard.issueOne" : "dashboard.issueCount", {
    count: issues.length,
  }) : t("dashboard.details");
  return (
    <article className="blog-post-row">
      <div className="blog-post-row__main">
        <div className="blog-post-row__cover" aria-hidden="true">
          {post.image && !imageFailed
            ? <img src={post.image} alt="" onError={() => setImageFailed(true)} />
            : <Icon source={NoteIcon} tone="subdued" />}
        </div>
        <div className="blog-post-row__copy">
          <Text as="h3" variant="headingMd" breakWord>{title}</Text>
          <InlineStack gap="200" blockAlign="center">
            <Badge {...statusStyle[status]}>{t("dashboard." + status)}</Badge>
            {scannedAt && (
              <Button variant="plain" disclosure={expanded ? "up" : "down"}
                ariaExpanded={expanded} onClick={() => setExpanded(!expanded)}
                accessibilityLabel={countText + " · " + title}>
                {expanded ? t("dashboard.less") : countText}
              </Button>
            )}
            {state === "draft" && dateText && <Text as="span" tone="subdued">{dateText}</Text>}
          </InlineStack>
        </div>
        <div className="blog-post-row__action">
          <Button onClick={() => onOpen(post)} accessibilityLabel={t("dashboard." + action) + " · " + title}>
            {t("dashboard." + action)}
          </Button>
        </div>
      </div>
      {expanded && (
        <div className="blog-post-row__detail">
          <InlineStack gap="300" blockAlign="center">
            {Number.isFinite(post.seo) && <strong>SEO {post.seo}/100</strong>}
            {Number.isFinite(post.geo) && <strong>GEO {post.geo}/100</strong>}
            {dateText && <Text as="span" tone="subdued">{t("dashboard.scannedOn", { date: dateText })}</Text>}
          </InlineStack>
          {issues.length > 0 && <ul>{issues.map((key) => <li key={key}>{issueText(t, key)}</li>)}</ul>}
        </div>
      )}
    </article>
  );
}

export function PostQueue({ posts, filter, onFilter, onOpen, timeZone }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const todo = posts.filter((post) => ["issues", "unscanned"].includes(post.state))
    .sort((a, b) => priority(a) - priority(b) || newest(a, b));
  const drafts = posts.filter((post) => post.state === "draft").sort(newest);
  const groups = { priority: todo, draft: drafts, all: [...posts].sort(newest) };
  const active = filter?.state || (todo.length ? "priority" : drafts.length ? "draft" : "all");
  let rows = groups[active] || posts.filter((post) => post.state === active);
  let label = groups[active] ? null : t("dashboard." + active);
  if (filter?.issue) {
    rows = posts.filter((post) => post.issues.includes(filter.issue));
    label = issueText(t, filter.issue);
  }
  return (
    <Card padding="500">
      <BlockStack gap="400">
        <InlineStack align="space-between" blockAlign="center" gap="200">
          <Text as="h2" variant="headingLg">{t(!label && active === "priority" ? "dashboard.actions" : "dashboard.listHeading")}</Text>
          <Button variant="plain" onClick={() => navigate("/studio")}>{t("dashboard.library")}</Button>
        </InlineStack>
        {label ? (
          <InlineStack align="space-between" gap="150" blockAlign="center">
            <Text as="p" variant="bodyLg">{label} · {postCount(t, rows.length)}</Text>
            <Button size="slim" onClick={() => onFilter(null)}>{t("dashboard.clear")}</Button>
          </InlineStack>
        ) : (
          <div>
            <SlidingSegmentedControl
              options={Object.entries(groups).map(([value, list]) => ({
                value,
                label: t("dashboard." + value) + " (" + list.length + ")",
                disabled: !list.length,
              }))}
              value={active}
              onChange={(state) => onFilter({ state })}
            />
          </div>
        )}
        <PostRows key={filter?.issue || active} rows={rows} timeZone={timeZone} onOpen={onOpen} />
      </BlockStack>
    </Card>
  );
}

function PostRows({ rows, timeZone, onOpen }) {
  const { t } = useI18n();
  const [page, setPage] = useState(0);
  const pages = Math.ceil(rows.length / pageSize);
  return (
    <>
      <div aria-live="polite" aria-label={t("dashboard.filter")}>
        <Divider />
        {rows.slice(page * pageSize, (page + 1) * pageSize).map((post) =>
          <PostRow timeZone={timeZone} key={post.id} post={post} onOpen={onOpen} />
        )}
      </div>
      {pages > 1 && (
        <InlineStack align="center">
          <Pagination label={t("dashboard.page", { current: page + 1, total: pages })}
            hasPrevious={page > 0} onPrevious={() => setPage(page - 1)}
            hasNext={page + 1 < pages} onNext={() => setPage(page + 1)}
            previousTooltip={t("dashboard.previous")} nextTooltip={t("dashboard.next")} />
        </InlineStack>
      )}
    </>
  );
}

const segments = ["issues", "unscanned", "passed"];

export function PostStatus({ posts, onFilter, selected }) {
  const { t } = useI18n();
  const [highlight, setHighlight] = useState(null);
  const total = posts.length;
  const counts = segments.map((key) => posts.filter((post) => post.state === key).length);
  const active = highlight ?? selected;
  const index = segments.indexOf(active);
  const scanned = t("dashboard.scanned", { done: total - counts[1], total });
  const toggle = (key) => onFilter(key === selected ? null : { state: key });
  let offset = 0;

  return (
    <Card padding="500">
      <div className="blog-status">
        <InlineStack align="space-between" blockAlign="center" gap="150">
          <Text as="h2" variant="headingLg">{t("dashboard.coverage")}</Text>
          {total > 0 && (
            <Tooltip content={t("dashboard.scope")}>
              <span className="blog-status__summary" tabIndex={0}>
                {scanned} <Icon source={InfoIcon} tone="subdued" />
              </span>
            </Tooltip>
          )}
        </InlineStack>
        <div className="blog-status__body">
          <div className="blog-ring">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="50" stroke="var(--p-color-bg-fill-secondary)" />
              {segments.map((key, i) => {
                if (!counts[i]) return null;
                const percent = counts[i] / total * 100;
                const start = offset;
                offset += percent;
                const gap = percent < 100 ? Math.min(0.9, percent / 4) : 0;
                return (
                  <circle key={key} className={"blog-color-" + key}
                    cx="60" cy="60" r="50" stroke="currentColor" pathLength="100"
                    strokeDasharray={(percent - gap) + " " + (100 - percent + gap)}
                    strokeDashoffset={-start - gap / 2}
                    opacity={index < 0 || index === i ? 1 : 0.35}
                    onMouseEnter={() => setHighlight(key)} onMouseLeave={() => setHighlight(null)}
                    onClick={() => toggle(key)} />
                );
              })}
            </svg>
            <div className="blog-ring__center">
              <strong>{index < 0 ? total : counts[index]}</strong>
              <span>{t("dashboard." + (index < 0 ? (total === 1 ? "publishedOne" : "published") : active))}</span>
            </div>
          </div>
          {total ? (
            <div className="blog-status__legend">
              {segments.map((key, i) => (
                <button type="button" className="blog-stat" key={key} disabled={!counts[i]}
                  aria-pressed={selected === key} onClick={() => toggle(key)}
                  onMouseEnter={() => { if (counts[i]) setHighlight(key); }} onMouseLeave={() => setHighlight(null)}
                  onFocus={() => setHighlight(key)} onBlur={() => setHighlight(null)}>
                  <span className={"blog-dot blog-color-" + key} />
                  <span>{t("dashboard." + key)}</span>
                  <strong>{counts[i]}</strong>
                  <ChevronRightIcon width={18} height={18} />
                </button>
              ))}
            </div>
          ) : <Text as="p" alignment="center" tone="subdued">{t("dashboard.noPublished")}</Text>}
        </div>
      </div>
    </Card>
  );
}

export function IssueList({ posts, onFilter }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const counts = new Map();
  const scanned = posts.filter((post) => post.scannedAt);
  for (const post of scanned) {
    for (const key of post.issues) counts.set(key, (counts.get(key) || 0) + 1);
  }
  const items = [...counts].sort((a, b) => b[1] - a[1]);
  const groups = [
    { name: "article", icon: NoteIcon, rows: items.filter(([key]) => !storeRules.has(key)) },
    { name: "store", icon: StoreIcon, rows: items.filter(([key]) => storeRules.has(key)) },
  ].filter((group) => group.rows.length);
  const showMore = groups.some((group) => group.rows.length > 3);
  return (
    <Card padding="500">
      <BlockStack gap="400">
        <InlineStack align="space-between" blockAlign="center" gap="200">
          <Text as="h2" variant="headingLg">{t("dashboard.issueTitle")}</Text>
          {showMore && (
            <Button variant="plain" disclosure={expanded ? "up" : "down"} onClick={() => setExpanded(!expanded)}>
              {t(expanded ? "dashboard.less" : "dashboard.showAll", { count: items.length })}
            </Button>
          )}
        </InlineStack>
        {groups.length === 0 ? (
          <Text as="p" tone="subdued">{t(scanned.length ? "dashboard.noIssues" : "dashboard.noScans")}</Text>
        ) : (
          <div className="blog-issues">
            {groups.map(({ name, icon, rows }) => (
              <div key={name} className="blog-issues__group">
                <InlineStack gap="150" blockAlign="center">
                  <Icon source={icon} tone="subdued" />
                  <Text as="h3" variant="headingMd">{t("dashboard." + name)}</Text>
                </InlineStack>
                {rows.slice(0, expanded ? rows.length : 3).map(([key, count]) => (
                  <button type="button" className="blog-stat blog-stat--issue" key={key} onClick={() => onFilter({ issue: key })}>
                    <span>{issueText(t, key)}</span>
                    <span aria-hidden="true" className="blog-stat__bar"><span style={{ width: count / scanned.length * 100 + "%" }} /></span>
                    <strong>{postCount(t, count)}</strong>
                    <ChevronRightIcon width={18} height={18} />
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </BlockStack>
    </Card>
  );
}
