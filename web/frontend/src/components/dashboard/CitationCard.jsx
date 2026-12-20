import { useState } from "react";
import { Badge, Banner, BlockStack, Button, Card, Divider, Icon, InlineStack, Link, Text, TextField, Tooltip } from "@shopify/polaris";
import { BookOpenIcon, ChatIcon, ChevronDownIcon, GlobeIcon, InfoIcon, PlusIcon } from "@shopify/polaris-icons";
import { useNavigate } from "react-router-dom";
import { useI18n } from "../../i18n/I18nContext";
import { SlidingSegmentedControl } from "../SlidingSegmentedControl";

const prefix = "dashboard.citations.";

function PostCovers({ posts, mode }) {
  const covers = mode === "library" ? [...new Set(posts.map((post) => post.image).filter(Boolean))].slice(0, 3) : [];
  return (
    <div className="blog-citations__covers" aria-hidden="true">
      <Icon source={mode === "library" ? BookOpenIcon : GlobeIcon} tone="subdued" />
      {covers.map((src) => <img key={src} src={src} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />)}
    </div>
  );
}

function CheckResult({ result, timeZone, latest }) {
  const { t, locale } = useI18n();
  const { mode, createdAt, matches, model, checked, question } = result;
  const date = new Date(createdAt).toLocaleString(locale, { timeZone, dateStyle: "short", timeStyle: "short" });
  const hit = matches.length > 0;
  return (
    <details className="blog-citations__entry" open={latest}>
      <summary>
        <Badge tone={hit ? "success" : undefined}>
          {t(prefix + mode + (hit ? "Found" : "NotFound"))}
        </Badge>
        <Text as="span" variant="headingMd">{question}</Text>
        <ChevronDownIcon width={20} height={20} aria-hidden="true" />
      </summary>
      <BlockStack gap="200">
        {hit ? matches.map((item) => (
          <div key={item.blogId}>
            {mode === "web" ? <Link url={item.url} external>{item.title}</Link> : (
              <>
                <Text as="p" fontWeight="medium">{item.title}</Text>
                <blockquote>{item.quote}</blockquote>
              </>
            )}
          </div>
        )) : <Text as="p" tone="subdued">{t(prefix + mode + "Miss")}</Text>}
        <Text as="p" variant="bodySm" tone="subdued">
          {date} · {model} · {t(prefix + (mode === "web" ? "countWeb" : "countLibrary"), { count: checked })}
        </Text>
      </BlockStack>
    </details>
  );
}

export function CitationCard({ data, posts = [], timeZone, onResult }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [composing, setComposing] = useState(false);
  const [mode, setMode] = useState(data.available.web ? "web" : "library");
  const [questions, setQuestions] = useState({ library: "", web: "" });
  const question = questions[mode];
  const [running, setRunning] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState(null);
  const history = data[mode];
  const hits = history.filter((entry) => entry.matches.length).length;
  const available = data.available[mode];

  async function run() {
    if (running || !available || question.trim().length < 5) return;
    setRunning(true);
    setError(null);
    try {
      const response = await fetch("/api/blogs/dashboard/citations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, question: question.trim() }),
      });
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.history)) {
        setError(result.code || "failure");
        return;
      }
      onResult(mode, result.history);
      setQuestions((previous) => ({ ...previous, [mode]: "" }));
      setComposing(false);
      setExpanded(false);
    } catch {
      setError("failure");
    } finally {
      setRunning(false);
    }
  }

  const suggestion = mode === "library" && posts.find(({ title }) =>
    title && title.length >= 5 && title.length <= 110 && /[?？]$/.test(title.trim())
  )?.title;

  function switchMode(next) {
    if (mode === next || running) return;
    setMode(next);
    setComposing(false);
    setExpanded(false);
    setError(null);
  }

  function changeQuestion(value) {
    setQuestions((previous) => ({ ...previous, [mode]: value }));
    setError(null);
  }

  const start = (
    <Button icon={history.length ? PlusIcon : ChatIcon} onClick={() => setComposing(true)}>
      {t(prefix + (history.length ? "newQuestion" : "ask"))}
    </Button>
  );

  return (
    <div className="blog-citations">
      <Card padding="500">
        <BlockStack gap="400">
          <InlineStack align="space-between" blockAlign="center" gap="300">
            <InlineStack gap="200" blockAlign="center">
              <Text as="h2" variant="headingLg">{t(prefix + "title")}</Text>
              <Tooltip content={t(prefix + mode + "Text")} width="wide">
                <span tabIndex={0} className="blog-citations__info"><Icon source={InfoIcon} tone="subdued" /></span>
              </Tooltip>
              {history.length > 0 && <Badge>{t(prefix + mode + "Rate", { hits, total: history.length })}</Badge>}
            </InlineStack>
            <InlineStack gap="300" blockAlign="center">
              <SlidingSegmentedControl value={mode} onChange={switchMode}
                options={["library", "web"].map((value) => ({
                  value, label: t(prefix + value), disabled: running && value !== mode,
                }))} />
              {available && !composing && history.length > 0 && start}
            </InlineStack>
          </InlineStack>
          <Divider />
          {!available ? (
            <div className="blog-citations__intro">
              <PostCovers posts={[]} mode={mode} />
              <Text as="p" variant="bodyLg">{t(prefix + (mode === "web" ? "noWeb" : "noLibrary"))}</Text>
              <Button onClick={() => navigate("/studio")}>{t("dashboard.library")}</Button>
            </div>
          ) : composing ? (
            <BlockStack gap="300">
              <TextField label={t(prefix + "question")} autoComplete="off" autoFocus
                prefix={<Icon source={ChatIcon} tone="subdued" />}
                clearButton onClearButtonClick={() => changeQuestion("")}
                placeholder={t(prefix + "example")} value={question} onChange={changeQuestion}
                disabled={running} maxLength={240} />
              {error && <Banner tone="critical">{t(prefix + error, t(prefix + "failure"))}</Banner>}
              <InlineStack align="space-between" blockAlign="center" gap="300">
                <Text as="p" tone="subdued">{t(prefix + (mode === "web" ? "costWeb" : "costLibrary"))}</Text>
                <InlineStack gap="200">
                  <Button disabled={running} onClick={() => { setComposing(false); setError(null); }}>
                    {t("common.cancel")}
                  </Button>
                  <Button variant="primary" onClick={run} loading={running} disabled={question.trim().length < 5}>
                    {t(prefix + (mode === "web" ? "runWeb" : "runLibrary"))}
                  </Button>
                </InlineStack>
              </InlineStack>
            </BlockStack>
          ) : history.length === 0 && (
            <div className="blog-citations__intro">
              <PostCovers posts={posts} mode={mode} />
              <BlockStack gap="100">
                <Text as="h3" variant="headingMd">{t(prefix + mode + "Prompt")}</Text>
                {suggestion ? (
                  <InlineStack blockAlign="center" gap="100">
                    <Text as="span" tone="subdued">{t(prefix + "suggestion")}</Text>
                    <Button variant="plain" textAlign="left" onClick={() => {
                      changeQuestion(suggestion);
                      setComposing(true);
                    }}>
                      {suggestion}
                    </Button>
                  </InlineStack>
                ) : <Text as="p" tone="subdued">{t(prefix + mode + "Hint")}</Text>}
              </BlockStack>
              {start}
            </div>
          )}
          {history.length > 0 && (
            <BlockStack gap="300">
              {history.slice(0, expanded ? history.length : 1).map((entry, index) => (
                <CheckResult result={entry} timeZone={timeZone} latest={index === 0} key={entry._id} />
              ))}
              <InlineStack gap="200" blockAlign="center">
                {history.length > 1 && (
                  <Button variant="plain" disclosure={expanded ? "up" : "down"} onClick={() => setExpanded(!expanded)}>
                    {t(expanded ? "dashboard.less" : prefix + "history")}
                  </Button>
                )}
                <Text as="span" variant="bodySm" tone="subdued">{t(prefix + "scope")}</Text>
              </InlineStack>
            </BlockStack>
          )}
        </BlockStack>
      </Card>
    </div>
  );
}
