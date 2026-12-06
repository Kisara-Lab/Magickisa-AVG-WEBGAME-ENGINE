import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";
import type { AssetFile } from "./LibraryEditors";
import type { Profile, AuthorProject } from "./model";
import { mediaUrl, uniqueId } from "./model";
import { Modal } from "./components";
import { assetKind } from "../authoring/assetKind";
type Kind = "image" | "audio" | "lyrics" | "video";
interface Pick {
  kind: Kind;
  choose: (url: string) => void;
}
const PickerContext = createContext<(p: Pick) => void>(() => {});
export function PickAsset({
  kind,
  onPick,
  label = "选择素材",
}: {
  kind: Kind;
  onPick: (url: string) => void;
  label?: string;
}) {
  const open = useContext(PickerContext);
  return (
    <button
      type="button"
      className="st-pick"
      onClick={() => open({ kind, choose: onPick })}
    >
      {label}
    </button>
  );
}
export function AssetPickerProvider({
  files,
  profile,
  onUpload,
  children,
}: {
  files: AssetFile[];
  profile: Profile;
  onUpload?: (file: File) => Promise<string>;
  children: ReactNode;
}) {
  const [pick, setPick] = useState<Pick | null>(null),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState(""),
    [uploading, setUploading] = useState(false);
  const matches = (f: AssetFile) =>
    assetKind(f.url) === pick?.kind &&
    f.url.toLowerCase().includes(query.toLowerCase());
  const acceptByKind: Record<Kind, string> = {
    image: "image/*",
    audio: "audio/*",
    lyrics: ".lrc,.txt,.vtt,.srt",
    video: "video/*",
  };
  return (
    <PickerContext.Provider
      value={(p) => {
        setQuery("");
        setSelected("");
        setPick(p);
      }}
    >
      {children}
      {pick && (
        <Modal
          title={`选择${{ image: "图片", audio: "音频", lyrics: "字幕", video: "视频" }[pick.kind]}`}
          onClose={() => setPick(null)}
        >
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              aria-label="筛选素材"
              placeholder="搜索文件名…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ flex: 1 }}
            />
            {onUpload && (
              <label className="st-pick" style={{ cursor: "pointer" }}>
                {uploading ? "上传中…" : "上传新素材"}
                <input
                  type="file"
                  accept={acceptByKind[pick.kind]}
                  disabled={uploading}
                  style={{ display: "none" }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setUploading(true);
                    try {
                      const url = await onUpload(file);
                      setSelected(url);
                    } finally {
                      setUploading(false);
                    }
                  }}
                />
              </label>
            )}
          </div>
          <div className="st-picker-grid">
            {files.filter(matches).map((f) => (
              <button
                key={f.url}
                className={selected === f.url ? "selected" : ""}
                onClick={() => setSelected(f.url)}
              >
                {pick.kind === "image" ? (
                  <img src={mediaUrl(profile, f.url)} alt="" loading="lazy" />
                ) : (
                  <span>
                    {
                      { audio: "音频", lyrics: "字幕", video: "视频" }[
                        pick.kind
                      ]
                    }
                  </span>
                )}
                <span>{f.url.split("/").at(-1)}</span>
              </button>
            ))}
          </div>
          {!files.some(matches) && (
            <p role="status">
              没有符合类型与搜索条件的素材。可直接点击「上传新素材」导入，外链或无扩展名资源请直接填写路径字段。
            </p>
          )}
          {selected && (
            <div className="st-picker-detail">
              <code>{selected}</code>
              {pick.kind === "audio" && (
                <audio
                  key={selected}
                  controls
                  src={mediaUrl(profile, selected)}
                />
              )}
              {pick.kind === "video" && (
                <video
                  key={selected}
                  controls
                  playsInline
                  preload="metadata"
                  style={{ maxWidth: "100%", maxHeight: 320 }}
                  src={mediaUrl(profile, selected)}
                />
              )}
            </div>
          )}
          <button
            className="primary"
            disabled={!selected}
            onClick={() => {
              pick.choose(selected);
              setPick(null);
            }}
          >
            使用选中素材
          </button>
        </Modal>
      )}
    </PickerContext.Provider>
  );
}
export function registerBackdrop(project: AuthorProject, url: string) {
  const existing = project.backdrops.find((b) => b.src === url);
  if (existing) return existing.id;
  const id = uniqueId(
    "backdrop",
    project.backdrops.map((b) => b.id),
  );
  project.backdrops.push({ id, src: url });
  return id;
}
