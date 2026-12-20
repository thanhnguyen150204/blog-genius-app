import { useEffect, useRef } from "react";
import { Badge, Icon, Text } from "@shopify/polaris";
import { CheckIcon } from "@shopify/polaris-icons";
import { useI18n } from "../../../i18n/I18nContext";
import "./GenerationProgress.scss";

function status(index, current) {
  if (index < current) return "done";
  return index === current ? "active" : "pending";
}

export function GenerationProgress({ progress, preview }) {
  const { t } = useI18n();
  const label = (key, values) => t(`aiGeneratorSetup.progress.${key}`, values);
  const { title, stage, sections, section, percent, withImage, includeFaq } = progress;
  const container = useRef(null);
  const layout = withImage
    ? (includeFaq ? "layoutBoth" : "layoutImage")
    : (includeFaq ? "layoutFaq" : "layout");
  const steps = ["outline", "seo", "writing"];
  if (progress.hasReview) steps.push("quality");
  steps.push(layout, preview ? "review" : progress.hasReview ? "saveDraft" : "save");
  const finished = stage === steps.length;
  const activeSection = stage < 2 ? -1 : stage === 2 ? section : sections.length;
  const sectionLabel = (index) => label("section", { number: index + 1, total: sections.length });
  const currentLabel = (stage === 2 || progress.rewriting) && section >= 0
    ? `${sectionLabel(section)} · ${sections[section] || label("writing")}`
    : label(steps[stage] || "previewDone");

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.current?.scrollIntoView({ block: "start", behavior: reducedMotion ? "instant" : "smooth" });
  }, []);

  return (
    <section ref={container} className="generation-progress" aria-label={label("name")}>
      <div className="generation-progress__header">
        <div className="generation-progress__heading">
          <Badge tone="info">{label("type")}</Badge>
          <div className="generation-progress__title" title={title}>{title}</div>
        </div>
        <span className="generation-progress__percent">{percent}%</span>
      </div>
      <div className="generation-progress__track" role="progressbar"
        aria-label={label("name")} aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={percent} aria-valuetext={`${percent}% · ${currentLabel}`}>
        <div style={{ width: `${percent}%` }} />
      </div>
      <div role="status" className={finished ? "generation-progress__status" : undefined}>
        <Text as="span" visuallyHidden={!finished}>{currentLabel}</Text>
      </div>
      <ol className="generation-progress__steps">
        {steps.map((step, index) => {
          const state = status(index, stage);
          return (
            <li key={step}>
              <div className="generation-progress__step" data-state={state}
                aria-current={state === "active" && index !== 2 ? "step" : undefined}>
                <span className="generation-progress__number" aria-hidden="true">
                  {state === "done" ? <Icon source={CheckIcon} /> : index + 1}
                </span>
                <span>
                  {label("step", { number: index + 1 })} · {label(step)}
                  {step === "quality" && progress.rewriting && (
                    <> · {label("rewriting", {
                      numbers: progress.sectionStates.flatMap((s, i) => s === "active" ? [i + 1] : []).join(", "),
                    })}</>
                  )}
                </span>
              </div>
              {index === 2 && sections.length > 0 && (
                <ol className="generation-progress__sections">
                  {sections.map((name, i) => {
                    const rowState = progress.sectionStates?.[i] ?? status(i, activeSection);
                    return (
                      <li key={i} data-state={rowState} aria-current={rowState === "active" && section === i && stage === 2 ? "step" : undefined}>
                        <span className="generation-progress__marker" aria-hidden="true">
                          {rowState === "done" && <Icon source={CheckIcon} />}
                        </span>
                        <span className="generation-progress__text" title={name}>
                          {sectionLabel(i)}{name && ` · ${name}`}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
