import { defaultProps } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";
import { useEffect, useRef, type ReactNode } from "react";
import mermaid from "mermaid";
import { isAllowedEmbedUrl, parseTrainingVideoInput } from "./video-embed";
import { uploadMediaToR2 } from "./media-upload";
import { TrainingLearnerImage } from "@/components/training/training-image-lightbox";
import { TrainingMindmapLearnerCard } from "@/components/training/training-mindmap-interactive";
import { CalloutVariantMenu } from "./callout-variant-menu";

async function pickFile(accept: string) {
  return new Promise<File | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

const calloutVariants = ["info", "warning", "success", "danger"] as const;
const calloutClass: Record<(typeof calloutVariants)[number], string> = {
  info: "border-sky-500/25 bg-sky-500/10",
  warning: "border-amber-500/30 bg-amber-500/10",
  success: "border-emerald-500/30 bg-emerald-500/10",
  danger: "border-rose-500/30 bg-rose-500/10",
};

const calloutIcon: Record<(typeof calloutVariants)[number], string> = {
  info: "ℹ️",
  warning: "⚠️",
  success: "✓",
  danger: "✕",
};

export const TrainingCalloutBlock = createReactBlockSpec(
  {
    type: "trainingCallout",
    propSchema: {
      variant: { default: "info", values: calloutVariants },
      emoji: { default: "💡" },
      ...defaultProps,
    },
    content: "inline",
  },
  {
    render: ({ block, editor, contentRef }) => (
      <div
        className={`relative my-4 flex w-full items-start gap-3 rounded-xl border px-5 py-4 ${calloutClass[block.props.variant]}`}
      >
        <span className="shrink-0 text-[20px] leading-6" contentEditable={false}>
          {editor.isEditable ? block.props.emoji : calloutIcon[block.props.variant]}
        </span>
        <span ref={contentRef} className="min-w-0 flex-1 text-[15px] leading-6" />
        {editor.isEditable ? (
          <CalloutVariantMenu
            value={block.props.variant}
            onChange={(variant) => editor.updateBlock(block, { props: { ...block.props, variant } })}
          />
        ) : null}
      </div>
    ),
  },
);

export const TrainingImageBlock = createReactBlockSpec(
  {
    type: "trainingImage",
    propSchema: {
      url: { default: "" },
      alt: { default: "" },
      caption: { default: "" },
      sizePreset: { default: "medium", values: ["small", "medium", "large"] as const },
      ...defaultProps,
    },
    content: "none",
  },
  {
    render: ({ block, editor }) => {
      async function uploadFromFile(file: File | null) {
        if (!file) return;
        const { publicUrl } = await uploadMediaToR2(file, "training");
        editor.updateBlock(block, { props: { ...block.props, url: publicUrl } });
      }
      const preset = block.props.sizePreset || "medium";
      const presetMax = preset === "small" ? 400 : preset === "large" ? undefined : 640;
      const fullWidth = preset === "large";

      return (
        <figure className="my-3 space-y-2" contentEditable={false}>
          {block.props.url ? (
            editor.isEditable ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1 text-[11px]">
                  {(["small", "medium", "large"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`rounded border px-2 py-0.5 capitalize ${preset === s ? "border-primary bg-primary/10" : "border-border"}`}
                      onClick={() => editor.updateBlock(block, { props: { ...block.props, sizePreset: s } })}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <img
                  src={block.props.url}
                  alt={block.props.alt || ""}
                  className="mx-auto max-h-[480px] max-w-full rounded-xl border object-contain"
                  style={{ width: preset === "large" ? "100%" : presetMax }}
                />
              </div>
            ) : (
              <TrainingLearnerImage
                src={block.props.url}
                alt={block.props.alt || ""}
                caption={block.props.caption}
                maxWidthPx={presetMax}
                fullWidth={fullWidth}
              />
            )
          ) : (
            <UploadPlaceholder label="Training image" onPick={() => pickFile("image/png,image/jpeg,image/webp,image/gif")} onFile={uploadFromFile} />
          )}
          {editor.isEditable ? (
            <EditableImageMeta
              alt={block.props.alt}
              caption={block.props.caption}
              onAlt={(alt) => editor.updateBlock(block, { props: { ...block.props, alt } })}
              onCaption={(caption) => editor.updateBlock(block, { props: { ...block.props, caption } })}
            />
          ) : null}
        </figure>
      );
    },
  },
);

export const TrainingVideoBlock = createReactBlockSpec(
  {
    type: "trainingVideo",
    propSchema: {
      inputUrl: { default: "" },
      embedUrl: { default: "" },
      startSeconds: { default: 0, type: "number" },
      caption: { default: "" },
      ...defaultProps,
    },
    content: "none",
  },
  {
    render: ({ block, editor }) => {
      function applyUrl(raw: string) {
        const parsed = parseTrainingVideoInput(raw, block.props.startSeconds || 0);
        if (!parsed) return;
        editor.updateBlock(block, {
          props: { ...block.props, inputUrl: raw, embedUrl: parsed.embedUrl },
        });
      }
      const safe = isAllowedEmbedUrl(block.props.embedUrl);
      return (
        <figure className="my-3 space-y-2" contentEditable={false}>
          {editor.isEditable && !block.props.embedUrl ? (
            <input
              className="w-full rounded-md border bg-background px-2 py-1 text-sm"
              placeholder="Paste YouTube or Loom link"
              defaultValue={block.props.inputUrl}
              onBlur={(e) => applyUrl(e.target.value)}
            />
          ) : null}
          {safe ? (
            <VideoEmbedFrame url={block.props.embedUrl} title={block.props.caption || "Training video"} />
          ) : block.props.embedUrl ? (
            <p className="text-sm text-destructive">Video host not allowed.</p>
          ) : null}
          {editor.isEditable ? (
            <div className="flex gap-2 text-xs">
              <label>
                Start (s)
                <input
                  type="number"
                  min={0}
                  className="ml-1 w-16 rounded border px-1"
                  value={block.props.startSeconds}
                  onChange={(e) => {
                    const startSeconds = Number(e.target.value) || 0;
                    editor.updateBlock(block, { props: { ...block.props, startSeconds } });
                    if (block.props.inputUrl) applyUrl(block.props.inputUrl);
                  }}
                />
              </label>
              <input
                className="flex-1 rounded border px-2"
                placeholder="Caption"
                value={block.props.caption}
                onChange={(e) => editor.updateBlock(block, { props: { ...block.props, caption: e.target.value } })}
              />
            </div>
          ) : block.props.caption ? (
            <figcaption className="text-center text-sm text-muted-foreground">{block.props.caption}</figcaption>
          ) : null}
        </figure>
      );
    },
  },
);

export const TrainingMindmapBlock = createReactBlockSpec(
  {
    type: "trainingMindmap",
    propSchema: {
      mode: { default: "mermaid", values: ["mermaid", "image"] as const },
      imageUrl: { default: "" },
      treeData: { default: "" },
      caption: { default: "" },
      mermaidText: { default: "flowchart LR\n  A[Start] --> B[End]" },
      ...defaultProps,
    },
    content: "none",
  },
  {
    render: ({ block, editor }) => (
      <div className="my-3 space-y-2" contentEditable={false}>
        {editor.isEditable ? (
          <div className="flex gap-2 text-xs">
            <button
              type="button"
              className="rounded border px-2 py-1"
              onClick={() => editor.updateBlock(block, { props: { ...block.props, mode: "mermaid" } })}
            >
              Mermaid
            </button>
            <button
              type="button"
              className="rounded border px-2 py-1"
              onClick={() => editor.updateBlock(block, { props: { ...block.props, mode: "image" } })}
            >
              Image
            </button>
          </div>
        ) : null}
        {block.props.mode === "image" ? (
          block.props.imageUrl && !editor.isEditable ? (
            <TrainingMindmapLearnerCard
              imageUrl={block.props.imageUrl}
              treeData={block.props.treeData}
              caption={block.props.caption}
            />
          ) : block.props.imageUrl ? (
            <img src={block.props.imageUrl} alt="Mindmap" className="max-h-[480px] w-full rounded-md border object-contain" />
          ) : (
            <UploadPlaceholder
              label="Mindmap image"
              onPick={() => pickFile("image/png,image/jpeg,image/webp,image/gif")}
              onFile={async (file) => {
                if (!file) return;
                const { publicUrl } = await uploadMediaToR2(file, "training");
                editor.updateBlock(block, { props: { ...block.props, imageUrl: publicUrl } });
              }}
            />
          )
        ) : (
          <MermaidPreview code={block.props.mermaidText} editable={editor.isEditable} onChange={(mermaidText) => editor.updateBlock(block, { props: { ...block.props, mermaidText } })} />
        )}
      </div>
    ),
  },
);

export const TrainingFileBlock = createReactBlockSpec(
  {
    type: "trainingFile",
    propSchema: {
      url: { default: "" },
      fileName: { default: "" },
      contentType: { default: "application/pdf" },
      ...defaultProps,
    },
    content: "none",
  },
  {
    render: ({ block, editor }) => (
      <div className="my-2 rounded-md border bg-muted/30 px-3 py-2" contentEditable={false}>
        {block.props.url ? (
          <a href={block.props.url} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary underline">
            {block.props.fileName || "Download attachment"}
          </a>
        ) : editor.isEditable ? (
          <button
            type="button"
            className="text-sm underline"
            onClick={async () => {
              const file = await pickFile("application/pdf");
              if (!file) return;
              const { publicUrl } = await uploadMediaToR2(file, "training");
              editor.updateBlock(block, {
                props: { ...block.props, url: publicUrl, fileName: file.name, contentType: file.type },
              });
            }}
          >
            Upload PDF or file
          </button>
        ) : (
          <span className="text-sm text-muted-foreground">No file attached</span>
        )}
      </div>
    ),
  },
);

function UploadPlaceholder({
  label,
  onPick,
  onFile,
}: {
  label: string;
  onPick: () => Promise<File | null>;
  onFile: (file: File | null) => void;
}) {
  return (
    <button
      type="button"
      className="flex min-h-24 w-full items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground"
      onClick={async () => onFile(await onPick())}
    >
      {label} — click to upload
    </button>
  );
}

function EditableImageMeta({
  alt,
  caption,
  onAlt,
  onCaption,
}: {
  alt: string;
  caption: string;
  onAlt: (v: string) => void;
  onCaption: (v: string) => void;
}) {
  return (
    <div className="space-y-1 text-xs">
      <input className="w-full rounded border px-2 py-1" placeholder="Alt text" value={alt} onChange={(e) => onAlt(e.target.value)} />
      <input className="w-full rounded border px-2 py-1" placeholder="Caption" value={caption} onChange={(e) => onCaption(e.target.value)} />
    </div>
  );
}

function VideoEmbedFrame({ url, title }: { url: string; title: string }) {
  return (
    <ResponsiveEmbedFrame>
      <iframe src={url} title={title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen className="h-full w-full border-0" />
    </ResponsiveEmbedFrame>
  );
}

function ResponsiveEmbedFrame({ children }: { children: ReactNode }) {
  return (
    <div className="training-embed-frame relative aspect-video w-full max-w-[640px] overflow-hidden rounded-xl border border-border">
      {children}
    </div>
  );
}

function MermaidPreview({ code, editable, onChange }: { code: string; editable: boolean; onChange: (v: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "neutral" });
    const el = ref.current;
    if (!el) return;
    const id = `mmd-${Math.random().toString(36).slice(2)}`;
    mermaid
      .render(id, code || "flowchart LR\n  A --> B")
      .then(({ svg }) => {
        el.innerHTML = svg;
      })
      .catch(() => {
        el.innerHTML = "<p class='text-sm text-destructive'>Invalid Mermaid diagram</p>";
      });
  }, [code]);
  return (
    <div className="space-y-2">
      {editable ? (
        <textarea
          className="min-h-24 w-full rounded-md border bg-background p-2 font-mono text-xs"
          value={code}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : null}
      <div ref={ref} className="overflow-x-auto rounded-md border bg-background p-2" />
    </div>
  );
}