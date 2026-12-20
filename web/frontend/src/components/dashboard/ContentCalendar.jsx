import { useMemo, useState } from "react";
import { Badge, BlockStack, Button, Card, Divider, Icon, InlineStack, Text } from "@shopify/polaris";
import { ChevronLeftIcon, ChevronRightIcon, PlusCircleIcon } from "@shopify/polaris-icons";
import { useNavigate } from "react-router-dom";
import { useI18n } from "../../i18n/I18nContext";
import { SlidingSegmentedControl } from "../SlidingSegmentedControl";

const statuses = ["published", "scheduled", "draft"];
const shift = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n, 12);
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (date) => [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");

// Use the store's civil date, then do calendar arithmetic at noon.
function dayFormatter(timeZone) {
  const format = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric" });
  return (date) => {
    const parts = format.formatToParts(date);
    const get = (type) => Number(parts.find((part) => part.type === type).value);
    return new Date(get("year"), get("month") - 1, get("day"), 12);
  };
}

export function calendarDays(cursor, view) {
  const first = view === "month" ? new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12) : cursor;
  const start = view === "day" ? cursor : shift(first, -first.getDay());
  const length = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const size = view === "month" ? Math.ceil((length + first.getDay()) / 7) * 7 : view === "week" ? 7 : 1;
  return Array.from({ length: size }, (_, i) => shift(start, i));
}

export function groupCalendarPosts(posts, timeZone, status = "all") {
  const day = dayFormatter(timeZone);
  const groups = new Map();
  for (const post of posts) {
    const kind = post.scheduledAt ? "scheduled" : post.state === "draft" ? "draft" : "published";
    if (status !== "all" && status !== kind) continue;
    const timestamp = kind === "draft" ? post.createdAt : kind === "scheduled" ? post.scheduledAt : post.publishedAt;
    if (!timestamp || !Number.isFinite(Date.parse(timestamp))) continue;
    const date = new Date(timestamp);
    const key = keyOf(day(date));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ post, kind, date });
  }
  for (const entries of groups.values()) entries.sort((a, b) => a.date - b.date);
  return groups;
}

export function ContentCalendar({ posts, timeZone, onOpen }) {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const label = (key) => t("dashboard.calendarView." + key);
  const [view, setView] = useState("month");
  const [status, setStatus] = useState("all");
  const today = dayFormatter(timeZone)(new Date());
  const [cursor, setCursor] = useState(today);
  const days = calendarDays(cursor, view);
  const groups = useMemo(() => groupCalendarPosts(posts, timeZone, status), [posts, timeZone, status]);
  const weekDay = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const monthName = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: "full" });
  const time = new Intl.DateTimeFormat(locale, { timeZone, hour: "2-digit", minute: "2-digit" });
  const title = view === "month" ? monthName.format(cursor)
    : view === "week" ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).formatRange(days[0], days[6])
    : fullDate.format(cursor);
  const current = view === "month"
    ? today.getFullYear() === cursor.getFullYear() && today.getMonth() === cursor.getMonth()
    : days.some((day) => keyOf(day) === keyOf(today));
  const options = (keys) => keys.map((value) => ({ value, label: label(value) }));

  function move(direction) {
    setCursor((date) => view === "month"
      ? new Date(date.getFullYear(), date.getMonth() + direction, 1, 12)
      : shift(date, direction * (view === "week" ? 7 : 1)));
  }

  function dayNumber(date) {
    const isToday = keyOf(date) === keyOf(today);
    return (
      <button type="button" className="calendar-date" aria-current={isToday ? "date" : undefined}
        aria-label={fullDate.format(date)} onClick={() => { setCursor(date); setView("day"); }}>
        {date.getDate()}
      </button>
    );
  }

  function renderPost({ post, kind, date }) {
    const meta = label(kind) + " · " + time.format(date);
    if (view === "day") {
      return (
        <div className="calendar-day-card" key={post.id}>
          <BlockStack gap="100">
            <Text as="h3" variant="headingSm" breakWord>{post.title}</Text>
            <InlineStack gap="200" blockAlign="center">
              <Badge tone={kind === "published" ? "success" : kind === "scheduled" ? "attention" : undefined}>
                {label(kind)}
              </Badge>
              <Text as="span" variant="bodySm" tone="subdued">{time.format(date)}</Text>
            </InlineStack>
          </BlockStack>
          <Button size="slim" onClick={() => onOpen(post)}>{label("edit")}</Button>
        </div>
      );
    }
    return (
      <button type="button" key={post.id} className="calendar-post-chip"
        title={post.title + " · " + meta} aria-label={post.title + " · " + meta}
        onClick={() => onOpen(post)}>
        <span className="calendar-chip-title">
          <i className={"calendar-dot " + kind} />
          <span>{post.title}</span>
        </span>
        {view === "week" && <small>{meta}</small>}
      </button>
    );
  }

  return (
    <section className="content-calendar" aria-label={t("dashboard.calendar")}>
      <Card>
        <BlockStack gap="400">
          <InlineStack align="space-between" blockAlign="center" gap="300">
            <InlineStack gap="300" blockAlign="center">
              <Text variant="headingLg" as="h2">{title}</Text>
              <div className="calendar-nav-group">
                <button type="button" className={current ? "active" : ""} onClick={() => setCursor(today)}>
                  {t("dashboard.today")}
                </button>
                <button type="button" aria-label={label("previous")} onClick={() => move(-1)}>
                  <Icon source={ChevronLeftIcon} tone="subdued" />
                </button>
                <button type="button" aria-label={label("next")} onClick={() => move(1)}>
                  <Icon source={ChevronRightIcon} tone="subdued" />
                </button>
              </div>
            </InlineStack>
            <InlineStack gap="300" blockAlign="center">
              <SlidingSegmentedControl options={options(["month", "week", "day"])} value={view} onChange={setView} size="sm" />
              <Button icon={PlusCircleIcon} onClick={() => navigate("/studio", { state: { createPost: true } })}>
                {t("dashboard.create")}
              </Button>
            </InlineStack>
          </InlineStack>
          <div>
            <SlidingSegmentedControl options={options(["all", ...statuses])} value={status} onChange={setStatus} />
          </div>
          <Divider />
          <div className={"calendar-view-container " + view}>
            {view === "day" ? (
              <>
                <div className="calendar-day-header">
                  {weekDay.format(cursor)} {dayNumber(cursor)} {monthName.format(cursor)}
                </div>
                <div className="calendar-day-list">
                  {groups.get(keyOf(cursor))?.map(renderPost) ??
                    <Text as="p" alignment="center" tone="subdued">{label("empty")}</Text>}
                </div>
              </>
            ) : (
              <div className="calendar-grid">
                {view === "month" && days.slice(0, 7).map((day) => (
                  <div className="calendar-weekday" key={day.getDay()}>{weekDay.format(day)}</div>
                ))}
                {days.map((day) => (
                  <div key={keyOf(day)} className={view === "week" ? "calendar-week-col" : "calendar-day-cell"}
                    data-outside={day.getMonth() !== cursor.getMonth()}>
                    {view === "week" && <div className="calendar-weekday">{weekDay.format(day)}</div>}
                    {dayNumber(day)}
                    {groups.get(keyOf(day))?.map(renderPost)}
                  </div>
                ))}
              </div>
            )}
          </div>
          <Divider />
          <InlineStack align="end" gap="400" blockAlign="center">
            {statuses.map((kind) => (
              <InlineStack key={kind} gap="150" blockAlign="center">
                <i className={"calendar-dot " + kind} />
                <Text as="span" variant="bodySm" tone="subdued">{label(kind)}</Text>
              </InlineStack>
            ))}
          </InlineStack>
        </BlockStack>
      </Card>
    </section>
  );
}
