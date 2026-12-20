import { useEffect, useRef, useState } from "react";
import { Banner, BlockStack, Button, Card, InlineStack, Page, Spinner, Text } from "@shopify/polaris";
import { PlusIcon, RefreshIcon } from "@shopify/polaris-icons";
import { useNavigate } from "react-router-dom";
import { useI18n } from "../i18n/I18nContext";
import { CitationCard, ContentCalendar, PostQueue, PostStatus, IssueList } from "../components/dashboard";

export default function Dashboard() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [filter, setFilter] = useState(null);
  const queue = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setFailed(false);
      setLoading(true);
      try {
        const response = await fetch("/api/blogs/dashboard", { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!Array.isArray(result.posts)) throw new Error();
        if (!controller.signal.aborted) {
          setData(result);
          setFilter(null);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [version]);

  function refresh() {
    setVersion((current) => current + 1);
  }

  function showPosts(next) {
    setFilter(next);
    queue.current?.focus({ preventScroll: true });
    queue.current?.scrollIntoView({ block: "nearest" });
  }

  const posts = data?.posts || [];
  const published = posts.filter((post) => post.state !== "draft");
  const openPost = ({ id, state, liveUrl }, edit = false) =>
    navigate("/studio", { state: { dashboardPost: { id, state, liveUrl, edit } } });

  return (
    <Page
      title={t("dashboard.title")}
      primaryAction={{
        content: t("dashboard.create"), icon: PlusIcon,
        onAction: () => navigate("/studio", { state: { createPost: true } }),
      }}
      secondaryActions={[{ content: t("dashboard.refresh"), icon: RefreshIcon, disabled: loading, onAction: refresh }]}
    >
      <div className="blog-overview" aria-busy={loading}>
        <BlockStack gap="500">
          {failed && (
            <Banner tone="critical" action={{ content: t("dashboard.retry"), onAction: refresh }}>
              {t("dashboard.error")}
            </Banner>
          )}
          {loading && (
            <InlineStack align="center">
              <Spinner size={data ? "small" : "large"} accessibilityLabel={t("dashboard.loading")} />
            </InlineStack>
          )}
          {data && data.coverage !== "full" && (
            <Banner tone="warning">{t("dashboard." + data.coverage)}</Banner>
          )}
          {data && !posts.length && (
            <Card>
              <BlockStack gap="300">
                <Text as="h2" variant="headingMd">{t(data.coverage === "local" ? "dashboard.noLocal" : "dashboard.empty")}</Text>
                <Text as="p" tone="subdued">{t("dashboard.startText")}</Text>
                <InlineStack>
                  <Button onClick={() => navigate("/content-ideas")}>{t("dashboard.ideas")}</Button>
                </InlineStack>
              </BlockStack>
            </Card>
          )}
          {posts.length > 0 && (
            <div className="blog-overview__grid">
              <div ref={queue} tabIndex={-1} className="blog-overview__queue">
                <PostQueue timeZone={data.timeZone} key={version} posts={posts} filter={filter} onFilter={setFilter} onOpen={openPost} />
              </div>
              <PostStatus posts={published} selected={filter?.state} onFilter={showPosts} />
              {data.citations && (
                <CitationCard data={data.citations} posts={published} timeZone={data.timeZone}
                  onResult={(mode, history) => setData((current) => ({
                    ...current, citations: { ...current.citations, [mode]: history },
                  }))} />
              )}
            </div>
          )}
          {posts.length > 0 && <IssueList posts={published} onFilter={showPosts} />}
          {data && <ContentCalendar timeZone={data.timeZone} posts={posts} onOpen={(post) => openPost(post, true)} />}
        </BlockStack>
      </div>
    </Page>
  );
}
