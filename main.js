// src/plugin.js
var import_obsidian36 = require("obsidian");

// src/constants.js
var DEFAULT_SERVER_URL = "http://localhost:3210";
var DEFAULT_SETTINGS = {
  language: "auto",
  // 'auto' | 'zh' | 'en'
  enableRemoteServer: false,
  serverVerified: false,
  serverUrl: DEFAULT_SERVER_URL,
  apiToken: "",
  enableSidebarButton: true,
  enableClipboardMonitor: true,
  saveLocationMode: "ask",
  // 'remote' | 'local' | 'ask'
  defaultSaveLocation: "remote",
  // 'remote' | 'local' (default preselected destination when asking)
  namingMode: "keep",
  // 'keep' (keep original) | 'rule' (auto-rename pattern)
  namingPattern: "{note}_{date}_{rand:4}",
  uploadNonImageAttachments: true,
  insertOptimizedLinkOnUpload: false,
  galleryInsertFormat: null,
  // migrate once from upload preference, then remain independent
  deleteLocalAfterMigrate: true,
  excludedLocalFolders: "",
  excludeLockedRemoteFiles: true
};
var MIN_SERVER_VERSION = "1.2.8";
var displayVersion = (version) => String(version || "").replace(/^(\d+\.\d+)\.0$/, "$1");
var VIEW_TYPE_REMOTE_GALLERY = "file-master-remote-gallery";
var IMAGE_EXTS = /* @__PURE__ */ new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "avif",
  "svg",
  "heic",
  "heif",
  "bmp",
  "tif",
  "tiff",
  "ico",
  "jfif",
  "pjpeg",
  "pjp",
  "apng",
  "raw",
  "cr2",
  "nef",
  "arw",
  "dng",
  "orf",
  "rw2"
]);
var NEEDS_TRANSCODE_IMAGE_EXTS = /* @__PURE__ */ new Set(["heic", "heif", "tif", "tiff"]);
var AUDIO_EXTS = /* @__PURE__ */ new Set([
  "mp3",
  "m4a",
  "wav",
  "ogg",
  "oga",
  "flac",
  "aac",
  "wma",
  "opus",
  "amr",
  "mid",
  "midi",
  "aiff",
  "aif",
  "ape",
  "alac",
  "m4b",
  "caf"
]);
var OTHER_EXTS = /* @__PURE__ */ new Set([
  "pdf",
  "mp4",
  "webm",
  "mov",
  "mkv",
  "avi",
  "flv",
  "wmv",
  "m4v",
  "3gp",
  "mpeg",
  "mpg",
  "ts",
  "mts",
  "m2ts",
  "ogv",
  "rm",
  "rmvb",
  "zip",
  "tar",
  "gz",
  "tgz",
  "7z",
  "rar",
  "bz2",
  "xz",
  "zst",
  "lz4",
  "dmg",
  "iso",
  "pkg",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "wps",
  "wpt",
  "et",
  "ett",
  "dps",
  "dpt",
  "ofd",
  "caj",
  "csv",
  "tsv",
  "rtf",
  "txt",
  "odt",
  "ods",
  "odp",
  "pages",
  "numbers",
  "key",
  "epub",
  "mobi",
  "azw",
  "azw3",
  "djvu",
  "chm",
  "psd",
  "psb",
  "ai",
  "eps",
  "ind",
  "indd",
  "fig",
  "sketch",
  "xd",
  "cdr",
  "dwg",
  "dxf",
  "dwf",
  "rvt",
  "rfa",
  "stp",
  "step",
  "igs",
  "iges",
  "stl",
  "obj",
  "fbx",
  "blend",
  "glb",
  "gltf",
  "xmind",
  "mm",
  "drawio",
  "eddx",
  "vsdx",
  "json",
  "yaml",
  "yml",
  "xml",
  "toml",
  "ini",
  "conf",
  "log",
  "sql",
  "db",
  "sqlite",
  "sqlite3",
  "ipynb",
  "ics",
  "vcf",
  "srt",
  "ass",
  "vtt",
  "ttf",
  "otf",
  "woff",
  "woff2",
  "apk",
  "ipa",
  "exe",
  "msi",
  "deb",
  "rpm"
]);
var OBSIDIAN_NOTE_EXTS = /* @__PURE__ */ new Set(["md", "canvas", "base", "excalidraw"]);
var ALL_ATTACHMENT_EXTS = /* @__PURE__ */ new Set([...IMAGE_EXTS, ...AUDIO_EXTS, ...OTHER_EXTS]);
function isAttachmentExt(ext) {
  const e = String(ext || "").toLowerCase();
  return Boolean(e) && !OBSIDIAN_NOTE_EXTS.has(e);
}
function isSupportedRemoteExtension(filename, compatStatus = null) {
  const name = String(filename || "").trim();
  const dotIdx = name.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === name.length - 1) return false;
  const ext = name.slice(dotIdx).toLowerCase();
  const list = compatStatus == null ? void 0 : compatStatus.supportedExtensions;
  if (Array.isArray(list) && list.length > 0) {
    return list.includes(ext);
  }
  const bareExt = ext.slice(1);
  return ALL_ATTACHMENT_EXTS.has(bareExt) || OBSIDIAN_NOTE_EXTS.has(bareExt) && bareExt !== "base";
}

// src/link-syntax.js
function decodeValidPercentRuns(input) {
  const str = String(input || "");
  if (!str.includes("%")) return str;
  return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, (seq) => {
    try {
      return decodeURIComponent(seq);
    } catch (e) {
      return seq;
    }
  });
}
function protectMarkdownCodeSegments(text, transform) {
  const src = String(text != null ? text : "");
  if (!src) return src;
  const stash = [];
  const token = (idx) => `\0FM_CODE_${idx}\0`;
  const lines = src.split("\n");
  let fence = null;
  let blockStart = -1;
  const outLines = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineBody = line.endsWith("\r") ? line.slice(0, -1) : line;
    if (!fence) {
      const openMatch = lineBody.match(/^[ \t]{0,3}(`{3,}|~{3,})(.*)$/);
      if (openMatch && !(openMatch[1][0] === "`" && openMatch[2].includes("`"))) {
        fence = { char: openMatch[1][0], len: openMatch[1].length };
        blockStart = i;
      } else {
        outLines.push(line);
      }
    } else {
      const closeMatch = lineBody.match(/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/);
      if (closeMatch && closeMatch[1][0] === fence.char && closeMatch[1].length >= fence.len) {
        const idx = stash.length;
        stash.push(lines.slice(blockStart, i + 1).join("\n"));
        outLines.push(token(idx));
        fence = null;
        blockStart = -1;
      }
    }
  }
  if (fence && blockStart >= 0) {
    const idx = stash.length;
    stash.push(lines.slice(blockStart).join("\n"));
    outLines.push(token(idx));
  }
  const masked = outLines.join("\n").replace(/(`+)([^`\n]|[^`\n][\s\S]*?[^`\n])\1/g, (span) => {
    const idx = stash.length;
    stash.push(span);
    return token(idx);
  });
  const rewritten = transform(masked);
  return rewritten.replace(/\u0000FM_CODE_(\d+)\u0000/g, (_, idx) => {
    var _a;
    return (_a = stash[Number(idx)]) != null ? _a : "";
  });
}
function stripMarkdownCodeSegments(text) {
  let stripped = "";
  protectMarkdownCodeSegments(text, (masked) => {
    stripped = masked.replace(/\u0000FM_CODE_\d+\u0000/g, " ");
    return masked;
  });
  return stripped;
}
function splitLinkTargetAndSuffix(rawHref) {
  const href = String(rawHref || "").trim();
  const hashIdx = href.indexOf("#");
  const beforeHash = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
  const fragment = hashIdx >= 0 ? href.slice(hashIdx) : "";
  const queryIdx = beforeHash.indexOf("?");
  const rawTarget = queryIdx >= 0 ? beforeHash.slice(0, queryIdx) : beforeHash;
  const query = queryIdx >= 0 ? beforeHash.slice(queryIdx) : "";
  return { rawTarget, query, fragment };
}
function resolveRelativePosixPath(docPath, relativeTarget) {
  const normDoc = String(docPath || "").replace(/\\/g, "/");
  const slashIdx = normDoc.lastIndexOf("/");
  const docDir = slashIdx > 0 ? normDoc.slice(0, slashIdx) : "";
  const stack = docDir ? docDir.split("/").filter(Boolean) : [];
  const parts = String(relativeTarget || "").replace(/\\/g, "/").split("/");
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (stack.length === 0) return null;
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.length > 0 ? stack.join("/") : null;
}
function isExternalOrSpecialTarget(target) {
  return !target || /^(?:https?:|ftp:|mailto:|obsidian:|tel:|data:|#|\/\/)/i.test(target);
}
function computeRelativePosixPath(fromDocPath, targetPath) {
  if (!fromDocPath || !targetPath || !fromDocPath.includes("/")) return null;
  const fromParts = String(fromDocPath).replace(/\\/g, "/").split("/").slice(0, -1).filter(Boolean);
  const toParts = String(targetPath).replace(/\\/g, "/").split("/").filter(Boolean);
  if (!fromParts.length || !toParts.length) return null;
  let common = 0;
  while (common < fromParts.length && common < toParts.length - 1 && fromParts[common] === toParts[common]) {
    common++;
  }
  const ups = Array(fromParts.length - common).fill("..");
  const rest = toParts.slice(common);
  return [...ups, ...rest].join("/");
}
function resolveVaultLinkIdentity(rawTarget, options = {}) {
  const {
    docPath = "",
    knownPaths = null,
    resolveLink = null,
    linkKind = "",
    allowExtensionlessMd = true,
    allowDocPathlessFallback = false
  } = options || {};
  const trimmed = String(rawTarget || "").trim();
  if (isExternalOrSpecialTarget(trimmed)) return null;
  const unescaped = trimmed.replace(/\\+$/, "").trim();
  if (!unescaped) return null;
  const decoded2 = decodeValidPercentRuns(unescaped).replace(/\\/g, "/");
  const matchKnown = (candidate) => {
    if (!candidate) return null;
    if (!knownPaths || knownPaths.size === 0) return null;
    if (knownPaths.has(candidate.toLowerCase())) return candidate;
    if (allowExtensionlessMd && !/\.[a-z0-9]+$/i.test(candidate)) {
      for (const ext of [".md", ".excalidraw.md", ".excalidraw"]) {
        const withExt = `${candidate}${ext}`;
        if (knownPaths.has(withExt.toLowerCase())) return withExt;
      }
    }
    return null;
  };
  if (decoded2.startsWith("./") || decoded2.startsWith("../")) {
    if (docPath) {
      const rel = resolveRelativePosixPath(docPath, decoded2);
      if (!rel) return null;
      const known = matchKnown(rel);
      return { kind: "path", path: known || rel };
    }
    if (allowDocPathlessFallback) {
      const stripped = decoded2.replace(/^(?:\.\.?\/)+/, "");
      if (!stripped) return null;
      if (stripped.includes("/")) {
        const norm = resolveRelativePosixPath("", stripped);
        return norm ? { kind: "path", path: norm } : null;
      }
      return { kind: "bare", name: stripped };
    }
    const rootRel = resolveRelativePosixPath("", decoded2);
    return rootRel ? { kind: "path", path: rootRel } : null;
  }
  if (decoded2.includes("/") || decoded2.startsWith("/")) {
    const isRootAnchored = decoded2.startsWith("/");
    const clean = decoded2.replace(/^\/+/, "");
    const normClean = resolveRelativePosixPath("", clean);
    if (!normClean) return null;
    if (isRootAnchored) {
      const rootKnown = matchKnown(normClean);
      return { kind: "path", path: rootKnown || normClean };
    }
    if (typeof resolveLink === "function") {
      const resolved = resolveLink(normClean) || (allowExtensionlessMd && !/\.[a-z0-9]+$/i.test(normClean) ? resolveLink(`${normClean}.md`) : null);
      if (resolved) {
        return { kind: "path", path: String(resolved).replace(/^\.?\//, "") };
      }
    }
    const checkDocRelative = () => {
      if (!docPath || !docPath.includes("/")) return null;
      const docRel = resolveRelativePosixPath(docPath, `./${normClean}`);
      return matchKnown(docRel);
    };
    if (linkKind === "markdown") {
      const relKnown = checkDocRelative();
      if (relKnown) return { kind: "path", path: relKnown };
      const rootKnown = matchKnown(normClean);
      if (rootKnown) return { kind: "path", path: rootKnown };
    } else {
      const rootKnown = matchKnown(normClean);
      if (rootKnown) return { kind: "path", path: rootKnown };
      const relKnown = checkDocRelative();
      if (relKnown) return { kind: "path", path: relKnown };
    }
    return { kind: "path", path: normClean };
  }
  if (typeof resolveLink === "function") {
    const resolved = resolveLink(decoded2) || (allowExtensionlessMd && !/\.[a-z0-9]+$/i.test(decoded2) ? resolveLink(`${decoded2}.md`) : null);
    if (!resolved) return null;
    return { kind: "path", path: String(resolved).replace(/^\.?\//, "") };
  }
  if (!docPath && allowDocPathlessFallback) {
    return { kind: "bare", name: decoded2 };
  }
  return null;
}
function matchesVaultTargetIdentity(identity, targetItem) {
  if (!identity || !targetItem) return false;
  const targetPath = String(targetItem.displayPath || "").replace(/^\.?\//, "").toLowerCase();
  const targetNoMd = targetItem.ext === "md" ? targetPath.replace(/\.md$/i, "") : targetPath;
  if (identity.kind === "path") {
    const candidate = String(identity.path || "").replace(/^\.?\//, "").toLowerCase();
    return candidate === targetPath || targetItem.ext === "md" && candidate === targetNoMd;
  }
  if (identity.kind === "bare") {
    const bare = String(identity.name || "").toLowerCase();
    const itemName = String(targetItem.name || "").toLowerCase();
    const itemBase = targetItem.ext === "md" ? itemName.replace(/\.md$/i, "") : itemName;
    return bare === itemName || targetItem.ext === "md" && bare === itemBase;
  }
  return false;
}
var WIKILINK_TOKEN_RE = /(!?)\[\[([^\]|#\r\n]+?)(#[^\]|\r\n]*?)?(?:(\\?)\|([^\]\r\n]*))?\]\]/g;
var MDLINK_TOKEN_RE = /(!?)\[([^\]\r\n]*)\]\(\s*(?:<([^>\r\n]+)>|((?:[^()\s<>]|\([^()\s<>]*\))+))(\s+(?:"[^"\r\n]*"|'[^'\r\n]*'))?\s*\)/g;
function replaceMarkdownAndWikiLinks(text, { onWikiLink = null, onMarkdownLink = null } = {}) {
  let out = String(text != null ? text : "");
  if (!out) return out;
  if (typeof onWikiLink === "function") {
    out = out.replace(WIKILINK_TOKEN_RE, (whole, bang, rawTarget, fragment = "", pipeEsc = "", label) => {
      const cleanTarget = pipeEsc ? rawTarget : rawTarget.replace(/\\+$/, "");
      const inferredEsc = pipeEsc || (cleanTarget !== rawTarget && label !== void 0 ? "\\" : "");
      const replacement = onWikiLink({
        kind: "wikilink",
        whole,
        isEmbed: bang === "!",
        rawTarget: cleanTarget,
        fragment: fragment || "",
        escapedPipe: inferredEsc,
        label
      });
      return typeof replacement === "string" ? replacement : whole;
    });
  }
  if (typeof onMarkdownLink === "function") {
    out = out.replace(MDLINK_TOKEN_RE, (whole, bang, label = "", angleHref, bareHref, titlePart = "") => {
      const rawHref = angleHref !== void 0 ? angleHref : bareHref || "";
      const { rawTarget, query, fragment } = splitLinkTargetAndSuffix(rawHref);
      const replacement = onMarkdownLink({
        kind: "markdown",
        whole,
        isEmbed: bang === "!",
        label,
        rawHref,
        rawTarget,
        query,
        fragment,
        titlePart: titlePart || "",
        angleWrapped: angleHref !== void 0
      });
      return typeof replacement === "string" ? replacement : whole;
    });
  }
  return out;
}
function encodeMarkdownUrl(rawUrl) {
  return String(rawUrl || "").replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
}
function appendUrlFragment(rawUrl, fragment, { encodeParens: encodeParens3 = false } = {}) {
  const base = String(rawUrl || "");
  if (!fragment) return base;
  const rawFrag = String(fragment).startsWith("#") ? String(fragment).slice(1) : String(fragment);
  if (!rawFrag) return base;
  let safeFrag = rawFrag.replace(/ /g, "%20");
  if (encodeParens3) {
    safeFrag = safeFrag.replace(/\(/g, "%28").replace(/\)/g, "%29");
  }
  const baseWithoutHash = base.split("#")[0];
  return `${baseWithoutHash}#${safeFrag}`;
}
function formatRewrittenLink(parsedLink, keepItem, options = {}) {
  var _a;
  const { docPath = "", knownPaths = null } = options || {};
  const isWiki = parsedLink.kind === "wikilink";
  const isEmbed = Boolean(parsedLink.isEmbed);
  const label = (_a = parsedLink.label) != null ? _a : "";
  const fragment = parsedLink.fragment || "";
  const titlePart = parsedLink.titlePart || "";
  if (keepItem.source === "local") {
    const decodedFrag = isWiki ? fragment : decodeValidPercentRuns(fragment);
    if (isWiki && isEmbed) {
      const suffix = label !== "" ? `${parsedLink.escapedPipe || ""}|${label}` : "";
      return `![[${keepItem.displayPath}${decodedFrag}${suffix}]]`;
    }
    if (isWiki && !isEmbed) {
      const targetPath = keepItem.ext === "md" ? keepItem.displayPath.replace(/\.md$/i, "") : keepItem.displayPath;
      const suffix = label !== "" ? `${parsedLink.escapedPipe || ""}|${label}` : "";
      return `[[${targetPath}${decodedFrag}${suffix}]]`;
    }
    if (titlePart.trim() !== "") {
      let localTarget = keepItem.displayPath;
      if (docPath && docPath.includes("/") && knownPaths && knownPaths.size > 0) {
        const docRelShadow = resolveRelativePosixPath(docPath, `./${localTarget}`);
        if (docRelShadow && docRelShadow.toLowerCase() !== localTarget.toLowerCase() && knownPaths.has(docRelShadow.toLowerCase())) {
          localTarget = computeRelativePosixPath(docPath, localTarget) || localTarget;
        }
      }
      const encodedTarget = appendUrlFragment(encodeMarkdownUrl(localTarget), decodedFrag, { encodeParens: true });
      const formattedHref = parsedLink.angleWrapped ? `<${localTarget}${decodedFrag}>` : encodedTarget;
      const prefix2 = isEmbed ? "!" : "";
      return `${prefix2}[${label}](${formattedHref}${titlePart})`;
    }
    const prefix = isEmbed ? "!" : "";
    const alias = label ? `|${label}` : "";
    return `${prefix}[[${keepItem.displayPath}${decodedFrag}${alias}]]`;
  }
  const baseRemoteUrl = encodeMarkdownUrl(keepItem.rawObj.rawUrl);
  const targetUrl = appendUrlFragment(baseRemoteUrl, fragment, { encodeParens: true });
  if (isWiki && isEmbed) {
    return IMAGE_EXTS.has(keepItem.ext) ? `![${label}](${targetUrl})` : `[\u{1F4CE} ${label || keepItem.name}](${targetUrl})`;
  }
  if (isWiki && !isEmbed) {
    return `[${label || keepItem.name}](${targetUrl})`;
  }
  if (isEmbed && IMAGE_EXTS.has(keepItem.ext)) {
    return `![${label}](${targetUrl}${titlePart})`;
  }
  return `[${label || `\u{1F4CE} ${keepItem.name}`}](${targetUrl}${titlePart})`;
}

// src/engine.js
var import_obsidian = require("obsidian");
async function convertBufferToPreviewUrl(arrayBuffer, ext = "heic", plugin = null) {
  var _a, _b;
  const cleanExt = String(ext || "").toLowerCase();
  if (!NEEDS_TRANSCODE_IMAGE_EXTS.has(cleanExt)) {
    const blob = new Blob([arrayBuffer], { type: `image/${cleanExt === "jpg" ? "jpeg" : cleanExt}` });
    return URL.createObjectURL(blob);
  }
  if (plugin && ((_a = plugin.settings) == null ? void 0 : _a.serverUrl) && ((_b = plugin.settings) == null ? void 0 : _b.apiToken)) {
    const url = `${plugin.getCleanServerUrl()}/api/image/preview-transcode`;
    const { boundary, arrayBuffer: bodyBuffer } = buildMultipartBuffer(
      arrayBuffer,
      `preview.${cleanExt}`,
      "application/octet-stream"
    );
    const response = await (0, import_obsidian.requestUrl)({
      url,
      method: "POST",
      headers: {
        Authorization: `Bearer ${plugin.settings.apiToken}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`
      },
      body: bodyBuffer,
      throw: false
    });
    if (response.status >= 200 && response.status < 300 && response.arrayBuffer) {
      const blob = new Blob([response.arrayBuffer], { type: "image/jpeg" });
      return URL.createObjectURL(blob);
    }
  }
  throw new Error("No remote HEIC/TIFF decoder available");
}
function getExt(filename) {
  const idx = String(filename || "").lastIndexOf(".");
  return idx > -1 ? filename.slice(idx + 1).toLowerCase() : "";
}
function getBaseName(filename) {
  const idx = String(filename || "").lastIndexOf(".");
  return idx > -1 ? filename.slice(0, idx) : String(filename || "");
}
function getFileTypeGroup(ext) {
  const e = String(ext || "").toLowerCase();
  if (OBSIDIAN_NOTE_EXTS.has(e)) return "note";
  if (IMAGE_EXTS.has(e)) return "image";
  if (AUDIO_EXTS.has(e)) return "audio";
  return "other";
}
function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return (bytes / Math.pow(k, i)).toFixed(i > 1 ? 2 : 1) + " " + sizes[i];
}
function computeSha256Pure(bytes) {
  const K = [
    1116352408,
    1899447441,
    3049323471,
    3921009573,
    961987163,
    1508970993,
    2453635748,
    2870763221,
    3624381080,
    310598401,
    607225278,
    1426881987,
    1925078388,
    2162078206,
    2614888103,
    3248222580,
    3835390401,
    4022224774,
    264347078,
    604807628,
    770255983,
    1249150122,
    1555081692,
    1996064986,
    2554220882,
    2821834349,
    2952996808,
    3210313671,
    3336571891,
    3584528711,
    113926993,
    338241895,
    666307205,
    773529912,
    1294757372,
    1396182291,
    1695183700,
    1986661051,
    2177026350,
    2456956037,
    2730485921,
    2820302411,
    3259730800,
    3345764771,
    3516065817,
    3600352804,
    4094571909,
    275423344,
    430227734,
    506948616,
    659060556,
    883997877,
    958139571,
    1322822218,
    1537002063,
    1747873779,
    1955562222,
    2024104815,
    2227730452,
    2361852424,
    2428436474,
    2756734187,
    3204031479,
    3329325298
  ];
  let h0 = 1779033703, h1 = 3144134277, h2 = 1013904242, h3 = 2773480762;
  let h4 = 1359893119, h5 = 2600822924, h6 = 528734635, h7 = 1541459225;
  const l = bytes.length;
  const bitLen = l * 8;
  const padLen = l % 64 < 56 ? 56 - l % 64 : 120 - l % 64;
  const totalLen = l + padLen + 8;
  const msg = new Uint8Array(totalLen);
  msg.set(bytes, 0);
  msg[l] = 128;
  const view = new DataView(msg.buffer);
  view.setUint32(totalLen - 4, bitLen >>> 0, false);
  view.setUint32(totalLen - 8, Math.floor(bitLen / 4294967296), false);
  const w = new Uint32Array(64);
  const rotr = (n, x) => x >>> n | x << 32 - n;
  for (let i = 0; i < totalLen; i += 64) {
    for (let j = 0; j < 16; j++) {
      w[j] = view.getUint32(i + j * 4, false);
    }
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(7, w[j - 15]) ^ rotr(18, w[j - 15]) ^ w[j - 15] >>> 3;
      const s1 = rotr(17, w[j - 2]) ^ rotr(19, w[j - 2]) ^ w[j - 2] >>> 10;
      w[j] = w[j - 16] + s0 + w[j - 7] + s1 >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let j = 0; j < 64; j++) {
      const s1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = e & f ^ ~e & g;
      const temp1 = h + s1 + ch + K[j] + w[j] >>> 0;
      const s0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = a & b ^ a & c ^ b & c;
      const temp2 = s0 + maj >>> 0;
      h = g;
      g = f;
      f = e;
      e = d + temp1 >>> 0;
      d = c;
      c = b;
      b = a;
      a = temp1 + temp2 >>> 0;
    }
    h0 = h0 + a >>> 0;
    h1 = h1 + b >>> 0;
    h2 = h2 + c >>> 0;
    h3 = h3 + d >>> 0;
    h4 = h4 + e >>> 0;
    h5 = h5 + f >>> 0;
    h6 = h6 + g >>> 0;
    h7 = h7 + h >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, "0")).join("");
}
async function computeSha256Hex(input) {
  if (!input) return "";
  let buffer = null;
  let uint8 = null;
  if (input instanceof ArrayBuffer) {
    buffer = input;
    uint8 = new Uint8Array(input);
  } else if (ArrayBuffer.isView(input)) {
    buffer = input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
    uint8 = new Uint8Array(buffer);
  } else if (typeof input === "string") {
    uint8 = new TextEncoder().encode(input);
    buffer = uint8.buffer;
  }
  if (!buffer || !uint8) return "";
  if (typeof crypto !== "undefined" && crypto.subtle && crypto.subtle.digest) {
    try {
      const hashBuf = await crypto.subtle.digest("SHA-256", buffer);
      const bytes = new Uint8Array(hashBuf);
      let hex = "";
      for (let i = 0; i < bytes.length; i++) {
        hex += bytes[i].toString(16).padStart(2, "0");
      }
      return hex;
    } catch (e) {
    }
  }
  return computeSha256Pure(uint8);
}
function getRandomHex(len = 4) {
  const bytesCount = Math.ceil(len / 2);
  const bytes = new Uint8Array(bytesCount);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytesCount; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex.slice(0, len);
}
function normalizePosixPath(filePath) {
  if (!filePath) return "";
  const isAbsolute = filePath.startsWith("/");
  const segments = filePath.split("/");
  const stack = [];
  for (const seg of segments) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      if (stack.length > 0 && stack[stack.length - 1] !== "..") {
        stack.pop();
      } else if (!isAbsolute) {
        stack.push("..");
      }
    } else {
      stack.push(seg);
    }
  }
  const joined = stack.join("/");
  return isAbsolute ? `/${joined}` : joined || ".";
}
function compareSemver(v1, v2) {
  const p1 = String(v1 || "0.0.0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const p2 = String(v2 || "0.0.0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((p1[i] || 0) > (p2[i] || 0)) return 1;
    if ((p1[i] || 0) < (p2[i] || 0)) return -1;
  }
  return 0;
}
function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function formatDateTimestamp(date = /* @__PURE__ */ new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  const d = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const t2 = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${d}_${t2}`;
}
function sanitizeCleanBaseName(str, fallback = "file") {
  return String(str || "").replace(/[\/\\?%*:|"<>#\0]/g, "_").replace(/[\s()[\]]+/g, "_").replace(/_+/g, "_").trim() || fallback;
}
function isReportFile(filename) {
  const raw = String(filename || "");
  const name = raw.includes("/") ? raw.split("/").pop() : raw.includes("\\") ? raw.split("\\").pop() : raw;
  return name.startsWith("Unused_Files_Report_") || name.startsWith("Duplicate_Files_Report_") || name.startsWith("Broken_Links_Report_") || name.startsWith("Vault_Analytics_Report_") || name.startsWith("Batch_Migrate_Report_");
}
var VIDEO_EXTS = /* @__PURE__ */ new Set(["mp4", "webm", "mov", "mkv", "avi", "flv", "wmv", "m4v"]);
var DOC_EXTS = /* @__PURE__ */ new Set(["pdf", "epub", "docx", "xlsx", "pptx", "doc", "xls", "ppt", "txt"]);
function getDetailedTypeGroup(ext) {
  const e = String(ext || "").toLowerCase();
  if (IMAGE_EXTS.has(e)) return "image";
  if (VIDEO_EXTS.has(e)) return "video";
  if (AUDIO_EXTS.has(e)) return "audio";
  if (DOC_EXTS.has(e)) return "doc";
  return "other";
}
function computeVaultStatsFromEntries(vaultFiles, docTexts, remoteImages = []) {
  var _a, _b, _c;
  let noteCount = 0;
  let canvasCount = 0;
  let totalWords = 0;
  let totalInternalLinks = 0;
  let localImageCount = 0;
  let localImageBytes = 0;
  let localVideoCount = 0;
  let localVideoBytes = 0;
  let localAudioCount = 0;
  let localAudioBytes = 0;
  let localDocCount = 0;
  let localDocBytes = 0;
  let localOtherCount = 0;
  let localOtherBytes = 0;
  const attachmentList = [];
  for (const f of vaultFiles || []) {
    if (isReportFile(f.name)) continue;
    const ext = String(f.extension || getExt(f.name)).toLowerCase();
    const size = (_c = (_b = (_a = f.stat) == null ? void 0 : _a.size) != null ? _b : f.size) != null ? _c : 0;
    if (ext === "md" || ext === "excalidraw") {
      noteCount++;
    } else if (ext === "canvas") {
      canvasCount++;
    } else if (isAttachmentExt(ext)) {
      const detailedGrp = getDetailedTypeGroup(ext);
      if (detailedGrp === "image") {
        localImageCount++;
        localImageBytes += size;
      } else if (detailedGrp === "audio") {
        localAudioCount++;
        localAudioBytes += size;
      } else if (detailedGrp === "video") {
        localVideoCount++;
        localVideoBytes += size;
        localOtherCount++;
        localOtherBytes += size;
      } else if (detailedGrp === "doc") {
        localDocCount++;
        localDocBytes += size;
        localOtherCount++;
        localOtherBytes += size;
      } else {
        localOtherCount++;
        localOtherBytes += size;
      }
      attachmentList.push({
        rawObj: f,
        name: f.name,
        path: f.path || f.name,
        ext,
        group: detailedGrp,
        size,
        source: "local"
      });
    }
  }
  for (const text of docTexts || []) {
    const str = String(text || "");
    const cjkMatches = str.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g);
    const wordMatches = str.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, " ").match(/[a-zA-Z0-9_]+/g);
    totalWords += (cjkMatches ? cjkMatches.length : 0) + (wordMatches ? wordMatches.length : 0);
    const wikiMatches = str.match(/!?\[\[[^\]\r\n]+\]\]/g);
    const mdMatches = str.match(/!?\[[^\]\r\n]*\]\([^)\r\n]+\)/g);
    totalInternalLinks += (wikiMatches ? wikiMatches.length : 0) + (mdMatches ? mdMatches.length : 0);
  }
  let remoteTotalCount = 0;
  let remoteRawBytes = 0;
  let remoteCacheBytes = 0;
  let remoteLockedCount = 0;
  let remoteCachedCount = 0;
  for (const r of remoteImages || []) {
    remoteTotalCount++;
    remoteRawBytes += Number(r.size) || 0;
    const cacheSize = Number(r.cacheSize) || 0;
    remoteCacheBytes += cacheSize;
    if (cacheSize > 0) remoteCachedCount++;
    if (r.locked || r.inProtectedFolder) remoteLockedCount++;
    const ext = String(r.ext || getExt(r.filename)).replace(/^\./, "").toLowerCase();
    attachmentList.push({
      rawObj: r,
      name: r.filename,
      path: `${r.year}/${r.month}/${r.filename}`,
      ext,
      group: getDetailedTypeGroup(ext),
      size: Number(r.size) || 0,
      source: "remote"
    });
  }
  const topLargestAttachments = [...attachmentList].sort((a, b) => b.size - a.size).slice(0, 20);
  const localTotalBytes = localImageBytes + localAudioBytes + localOtherBytes;
  const localTotalCount = localImageCount + localAudioCount + localOtherCount;
  return {
    noteCount,
    canvasCount,
    totalWords,
    totalInternalLinks,
    local: {
      totalCount: localTotalCount,
      totalBytes: localTotalBytes,
      imageCount: localImageCount,
      imageBytes: localImageBytes,
      videoCount: localVideoCount,
      videoBytes: localVideoBytes,
      audioCount: localAudioCount,
      audioBytes: localAudioBytes,
      docCount: localDocCount,
      docBytes: localDocBytes,
      otherCount: localOtherCount,
      otherBytes: localOtherBytes
    },
    remote: {
      totalCount: remoteTotalCount,
      rawBytes: remoteRawBytes,
      cacheBytes: remoteCacheBytes,
      lockedCount: remoteLockedCount,
      cachedCount: remoteCachedCount
    },
    topLargestAttachments
  };
}
function resolveWikiTarget(target, docPath, vaultIndex) {
  if (!target) return true;
  let decoded2 = target;
  try {
    decoded2 = decodeURIComponent(target);
  } catch (e) {
  }
  const candidates = [target, decoded2];
  for (const c of candidates) {
    if (vaultIndex.paths.has(c) || vaultIndex.paths.has(c + ".md")) return true;
    if (vaultIndex.names.has(c)) return true;
    if (vaultIndex.basenames.has(c)) return true;
    const docDir = docPath.includes("/") ? docPath.substring(0, docPath.lastIndexOf("/")) : "";
    if (docDir) {
      const rel = normalizePosixPath(`${docDir}/${c}`).replace(/^(\.\/)+/, "").replace(/^\/+/, "");
      if (vaultIndex.paths.has(rel) || vaultIndex.paths.has(rel + ".md")) return true;
    }
  }
  return false;
}
function resolveLocalMarkdownTarget(target, docPath, vaultIndex) {
  if (!target) return true;
  let decoded2 = target;
  try {
    decoded2 = decodeURIComponent(target);
  } catch (e) {
  }
  const candidates = [target, decoded2];
  for (const c of candidates) {
    const clean = c.startsWith("/") ? c.slice(1) : c;
    if (vaultIndex.paths.has(clean)) return true;
    if (vaultIndex.paths.has(clean + ".md")) return true;
    const docDir = docPath.includes("/") ? docPath.substring(0, docPath.lastIndexOf("/")) : "";
    if (docDir) {
      const rel = normalizePosixPath(`${docDir}/${clean}`).replace(/^(\.\/)+/, "").replace(/^\/+/, "");
      if (vaultIndex.paths.has(rel) || vaultIndex.paths.has(rel + ".md")) return true;
    }
    const fileName = clean.split("/").pop();
    if (vaultIndex.names.has(fileName)) return true;
  }
  return false;
}
function maskMarkdownCodeForScanning(text) {
  const lines = text.split("\n");
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const hasCr = line.endsWith("\r");
    const lineBody = hasCr ? line.slice(0, -1) : line;
    const maskedLine = " ".repeat(lineBody.length) + (hasCr ? "\r" : "");
    if (!fence) {
      const openMatch = lineBody.match(/^[ \t]{0,3}(`{3,}|~{3,})(.*)$/);
      if (openMatch) {
        const marker = openMatch[1];
        const info = openMatch[2] || "";
        const char = marker[0];
        if (char !== "`" || !info.includes("`")) {
          fence = { char, len: marker.length };
          lines[i] = maskedLine;
        }
      }
    } else {
      lines[i] = maskedLine;
      const closeMatch = lineBody.match(/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/);
      if (closeMatch && closeMatch[1][0] === fence.char && closeMatch[1].length >= fence.len) {
        fence = null;
      }
    }
  }
  const withoutFences = lines.join("\n");
  return withoutFences.replace(
    /(`+)([^`\n]|[^`\n][\s\S]*?[^`\n])\1/g,
    (span) => span.replace(/[^\n]/g, " ")
  );
}
function buildLineOffsetIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}
function getLineInfoAtOffset(text, lineStarts, index) {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo <= hi) {
    const mid = lo + hi >> 1;
    if (lineStarts[mid] <= index) lo = mid + 1;
    else hi = mid - 1;
  }
  const lineIdx = Math.max(0, hi);
  const lineStart = lineStarts[lineIdx];
  const lineEnd = lineIdx + 1 < lineStarts.length ? lineStarts[lineIdx + 1] - 1 : text.length;
  return {
    lineNumber: lineIdx + 1,
    lineText: text.substring(lineStart, lineEnd).trim()
  };
}
function scanNoteContentForBrokenLinks(docPath, rawText, vaultIndex, options = {}) {
  const issues = [];
  if (!rawText) return issues;
  const scanText = maskMarkdownCodeForScanning(rawText);
  const lineStarts = buildLineOffsetIndex(rawText);
  if (options.checkWikiLinks !== false) {
    const wikiRegex = /(!?)\[\[([^\]\n\r]+)\]\]/g;
    let m2;
    while ((m2 = wikiRegex.exec(scanText)) !== null) {
      const isEmbed = Boolean(m2[1]);
      const rawInside = m2[2].trim();
      const targetPart = rawInside.split(/[|#]/)[0].replace(/\\+$/, "").trim();
      if (!targetPart) continue;
      if (!resolveWikiTarget(targetPart, docPath, vaultIndex)) {
        const { lineNumber, lineText } = getLineInfoAtOffset(rawText, lineStarts, m2.index);
        issues.push({
          type: isEmbed ? "wikilink-embed" : "wikilink",
          category: "wikilink",
          sourcePath: docPath,
          target: targetPart,
          rawText: m2[0],
          line: lineNumber,
          lineText,
          reason: isEmbed ? "Embedded attachment not found in vault" : "Linked note not found in vault"
        });
      }
    }
  }
  const mdRegex = /(!?)\[([^\]\r\n]*)\]\((\s*<[^>]+>|(?:[^()\s]|\([^()\s]*\))+)(?:\s+["'][^"']*["'])?\s*\)/g;
  let m;
  while ((m = mdRegex.exec(scanText)) !== null) {
    const isEmbed = Boolean(m[1]);
    let rawUrl = m[3].trim();
    if (rawUrl.startsWith("<") && rawUrl.endsWith(">")) {
      rawUrl = rawUrl.slice(1, -1).trim();
    }
    if (rawUrl.startsWith("#")) continue;
    if (/^(?:mailto:|obsidian:|tel:|data:)/i.test(rawUrl)) continue;
    if (/^(?:https?|ftp):\/\//i.test(rawUrl)) {
      if (options.checkRemote) {
        const { lineNumber, lineText } = getLineInfoAtOffset(rawText, lineStarts, m.index);
        issues.push({
          type: isEmbed ? "remote-embed" : "remote-link",
          category: "remote",
          sourcePath: docPath,
          target: rawUrl,
          rawText: m[0],
          line: lineNumber,
          lineText,
          reason: "Remote resource unreachable"
        });
      }
    } else if (options.checkLocalMarkdown !== false) {
      const cleanTarget = rawUrl.split(/[?#]/)[0].trim();
      if (!cleanTarget) continue;
      if (!resolveLocalMarkdownTarget(cleanTarget, docPath, vaultIndex)) {
        const { lineNumber, lineText } = getLineInfoAtOffset(rawText, lineStarts, m.index);
        issues.push({
          type: isEmbed ? "local-embed" : "local-link",
          category: "local",
          sourcePath: docPath,
          target: cleanTarget,
          rawText: m[0],
          line: lineNumber,
          lineText,
          reason: isEmbed ? "Embedded local file missing at path" : "Target document missing at path"
        });
      }
    }
  }
  return issues;
}
function applyNamingPattern(pattern, { noteName, originBase, sha256 }) {
  const now = /* @__PURE__ */ new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const dateStr = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const timeStr = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const timestamp = String(Math.floor(now.getTime() / 1e3));
  let result = String(pattern || "{origin}");
  result = result.replace(/\{note\}/gi, noteName || "note");
  result = result.replace(/\{origin\}/gi, originBase || "file");
  result = result.replace(/\{date\}/gi, dateStr);
  result = result.replace(/\{time\}/gi, timeStr);
  result = result.replace(/\{timestamp\}/gi, timestamp);
  result = result.replace(/\{hash(?::(\d+))?\}/gi, (_, len) => {
    const l = Math.min(64, Math.max(4, Number(len) || 8));
    return (sha256 || "").slice(0, l);
  });
  result = result.replace(/\{rand(?::(\d+))?\}/gi, (_, len) => {
    const l = Math.min(16, Math.max(2, Number(len) || 4));
    return getRandomHex(l);
  });
  return sanitizeCleanBaseName(result, `file_${timestamp}`);
}
function buildMultipartBuffer(fileBytes, filename, mimeType = "application/octet-stream") {
  const boundary = "----FileMasterBoundary" + Date.now().toString(16);
  const enc = new TextEncoder();
  const safeName = String(filename || "file.png").replace(/"/g, "_");
  const headerStr = `--${boundary}\r
Content-Disposition: form-data; name="file"; filename="${safeName}"\r
Content-Type: ${mimeType}\r
\r
`;
  const footerStr = `\r
--${boundary}--\r
`;
  const headerBuf = enc.encode(headerStr);
  const footerBuf = enc.encode(footerStr);
  const bodyUint8 = new Uint8Array(fileBytes);
  const combined = new Uint8Array(headerBuf.byteLength + bodyUint8.byteLength + footerBuf.byteLength);
  combined.set(headerBuf, 0);
  combined.set(bodyUint8, headerBuf.byteLength);
  combined.set(footerBuf, headerBuf.byteLength + bodyUint8.byteLength);
  return {
    boundary,
    arrayBuffer: combined.buffer
  };
}
function isExcalidrawContent(content) {
  if (typeof content !== "string" || !content) return false;
  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (fmMatch) {
    const fm = fmMatch[1];
    if (/^\s*excalidraw-plugin:\s*(?:parsed|raw)\b/im.test(fm) || /^\s*excalidraw:\s*true\b/im.test(fm)) {
      return true;
    }
  }
  return /^#+\s+Excalidraw Data\b/im.test(content) || content.includes("## Embedded Files") && content.includes("## Text Elements") || content.includes("## Embedded files") && content.includes("## Text elements");
}
function isExcalidrawFile(file, app = null, content = null) {
  if (!file) return false;
  const name = String(file.name || "");
  const ext = String(file.extension || getExt(name)).toLowerCase();
  if (name.endsWith(".excalidraw.md") || ext === "excalidraw") {
    return true;
  }
  if (app && app.metadataCache && typeof app.metadataCache.getFileCache === "function") {
    const cache = app.metadataCache.getFileCache(file);
    const fm = cache == null ? void 0 : cache.frontmatter;
    if (fm && (fm["excalidraw-plugin"] || fm["excalidraw"] === true || Array.isArray(fm["tags"]) && fm["tags"].includes("excalidraw"))) {
      return true;
    }
  }
  if (typeof content === "string") {
    return isExcalidrawContent(content);
  }
  return false;
}
function isDocFile(file, app = null) {
  if (!file) return false;
  const ext = String(file.extension || getExt(file.name)).toLowerCase();
  return ext === "md" || ext === "canvas" || ext === "excalidraw" || isExcalidrawFile(file, app);
}
function rewriteExcalidrawEmbeddedFiles(content, removeItem, keepItem, context = {}) {
  if (typeof content !== "string" || !content) return content;
  const sectionRegex = /(^##\s+Embedded [Ff]iles\s*?\r?\n)([\s\S]*?)(?=(?:\r?\n## |\r?\n%%|\r?\n# |$))/m;
  const match = sectionRegex.exec(content);
  if (!match) return content;
  const header = match[1];
  const sectionBody = match[2];
  const lines = sectionBody.split(/\r?\n/);
  const localPathTargets = /* @__PURE__ */ new Set();
  const localNameTargets = /* @__PURE__ */ new Set();
  const remoteUrlTargets = /* @__PURE__ */ new Set();
  const remotePathTargets = /* @__PURE__ */ new Set();
  if (removeItem.source === "local") {
    const disp = (removeItem.displayPath || "").replace(/^\.?\//, "").toLowerCase();
    const name = (removeItem.name || "").toLowerCase();
    if (disp) {
      localPathTargets.add(disp);
      try {
        localPathTargets.add(decodeURIComponent(disp));
        localPathTargets.add(encodeURI(disp).toLowerCase());
      } catch (e) {
      }
    }
    if (name) {
      localNameTargets.add(name);
      try {
        localNameTargets.add(decodeURIComponent(name));
        localNameTargets.add(encodeURIComponent(name).toLowerCase());
      } catch (e) {
      }
    }
  } else {
    const r = removeItem.rawObj || {};
    if (r.rawUrl) {
      const u1 = r.rawUrl.toLowerCase();
      remoteUrlTargets.add(u1);
      remoteUrlTargets.add(u1.split(/[?#]/)[0]);
    }
    if (r.pubUrl) {
      const u2 = r.pubUrl.toLowerCase();
      remoteUrlTargets.add(u2);
      remoteUrlTargets.add(u2.split(/[?#]/)[0]);
    }
    const year = r.year || removeItem.year;
    const month = r.month || removeItem.month;
    const fname = (removeItem.filename || removeItem.name || "").toLowerCase();
    if (year && month && fname) {
      const p1 = `${year}/${month}/${fname}`.toLowerCase();
      remotePathTargets.add(p1);
      try {
        remotePathTargets.add(decodeURIComponent(p1));
        remotePathTargets.add(`${year}/${month}/${encodeURIComponent(fname)}`.toLowerCase());
      } catch (e) {
      }
    }
  }
  let bodyChanged = false;
  const updatedLines = lines.map((line) => {
    const lineMatch = line.match(/^([a-zA-Z0-9_\-]+:\s*)(.*)$/);
    if (!lineMatch) return line;
    const prefix = lineMatch[1];
    const val = lineMatch[2].trim();
    if (!val) return line;
    let rawRef = val;
    const mdImg = val.match(/^!?\[[^\]]*\]\(([^)]+)\)$/);
    if (mdImg) rawRef = mdImg[1].trim();
    const wikiM = rawRef.match(/^!?\[\[([^\]|#]+)/);
    if (wikiM) rawRef = wikiM[1].trim();
    const rawTrimmed = rawRef.trim();
    const isDotRelative = rawTrimmed.startsWith("./") || rawTrimmed.startsWith("../");
    const cleanRef = rawTrimmed.replace(/^\.?\//, "").trim();
    const cleanRefLower = cleanRef.toLowerCase();
    const decodedRefLower = decodeValidPercentRuns(cleanRefLower);
    const isUrl = /^https?:\/\//i.test(cleanRef);
    const hasPathSlash = cleanRef.includes("/");
    let isMatch = false;
    if (removeItem.source === "local") {
      if (isUrl) {
        isMatch = false;
      } else if (isDotRelative && (context == null ? void 0 : context.docPath)) {
        const relResolved = resolveRelativePosixPath(context.docPath, decodeValidPercentRuns(rawTrimmed));
        isMatch = Boolean(relResolved) && localPathTargets.has(relResolved.toLowerCase());
      } else if (hasPathSlash) {
        if (typeof (context == null ? void 0 : context.resolveLink) === "function" && !rawTrimmed.startsWith("/")) {
          const resolved = context.resolveLink(decodeValidPercentRuns(cleanRef));
          if (resolved) {
            const resLower = String(resolved).toLowerCase().replace(/^\.?\//, "");
            isMatch = localPathTargets.has(resLower) || localPathTargets.has(decodeValidPercentRuns(resLower));
          } else {
            isMatch = localPathTargets.has(cleanRefLower) || localPathTargets.has(decodedRefLower);
          }
        } else {
          isMatch = localPathTargets.has(cleanRefLower) || localPathTargets.has(decodedRefLower);
        }
      } else {
        if (typeof (context == null ? void 0 : context.resolveLink) === "function") {
          const resolved = context.resolveLink(cleanRef);
          if (resolved) {
            const resLower = resolved.toLowerCase().replace(/^\.?\//, "");
            let decodedResLower = resLower;
            try {
              decodedResLower = decodeURIComponent(resLower);
            } catch (e) {
            }
            isMatch = localPathTargets.has(resLower) || localPathTargets.has(decodedResLower);
          } else {
            isMatch = false;
          }
        } else {
          isMatch = localNameTargets.has(cleanRefLower) || localNameTargets.has(decodedRefLower);
        }
      }
    } else {
      const cleanRefWithoutQuery = cleanRefLower.split(/[?#]/)[0];
      const decodedRefWithoutQuery = decodedRefLower.split(/[?#]/)[0];
      if (isUrl) {
        if (remoteUrlTargets.has(cleanRefLower) || remoteUrlTargets.has(decodedRefLower) || remoteUrlTargets.has(cleanRefWithoutQuery) || remoteUrlTargets.has(decodedRefWithoutQuery)) {
          isMatch = true;
        } else {
          try {
            const u = new URL(cleanRef);
            const pathPart = u.pathname.replace(/^\/(?:raw|pub)\//i, "").replace(/^\//, "").toLowerCase();
            let decodedPathPart = pathPart;
            try {
              decodedPathPart = decodeURIComponent(pathPart);
            } catch (e) {
            }
            if (remotePathTargets.has(pathPart) || remotePathTargets.has(decodedPathPart)) {
              const r = removeItem.rawObj || {};
              const targetUrl = r.rawUrl || r.pubUrl;
              if (targetUrl) {
                const targetU = new URL(targetUrl);
                if (u.origin.toLowerCase() === targetU.origin.toLowerCase()) {
                  isMatch = true;
                }
              }
            }
          } catch (e) {
          }
        }
      } else if (hasPathSlash) {
        const p = cleanRefWithoutQuery.replace(/^(?:raw|pub)\//, "");
        const decP = decodedRefWithoutQuery.replace(/^(?:raw|pub)\//, "");
        isMatch = remotePathTargets.has(p) || remotePathTargets.has(decP);
      } else {
        isMatch = false;
      }
    }
    if (!isMatch) return line;
    bodyChanged = true;
    if (keepItem.source === "remote") {
      return `${prefix}${keepItem.rawObj.rawUrl}`;
    } else {
      return `${prefix}[[${keepItem.displayPath}]]`;
    }
  });
  if (!bodyChanged) return content;
  const newSection = header + updatedLines.join("\n");
  return content.slice(0, match.index) + newSection + content.slice(match.index + match[0].length);
}

// src/plugin/modal-registry.js
var registry = /* @__PURE__ */ Object.create(null);
function registerPluginModals(modals) {
  if (!modals || typeof modals !== "object") return;
  Object.assign(registry, modals);
}
function requireModal(name) {
  const ModalClass = registry[name];
  if (!ModalClass) {
    throw new Error(`Modal "${name}" is not registered`);
  }
  return ModalClass;
}

// src/plugin/editor-target.js
var import_obsidian2 = require("obsidian");
function captureEditorRange(editor, evt) {
  var _a, _b;
  if (!editor) return null;
  if (evt && typeof evt.clientX === "number" && typeof evt.clientY === "number") {
    try {
      if (typeof editor.posAtCoords === "function") {
        const pos = editor.posAtCoords(evt.clientX, evt.clientY);
        if (pos && typeof pos.line === "number" && typeof pos.ch === "number") {
          return { from: { ...pos }, to: { ...pos } };
        }
      }
      if (editor.cm && typeof editor.cm.posAtCoords === "function" && typeof editor.offsetToPos === "function") {
        const offset = editor.cm.posAtCoords({ x: evt.clientX, y: evt.clientY });
        if (typeof offset === "number" && offset >= 0) {
          const pos = editor.offsetToPos(offset);
          if (pos && typeof pos.line === "number" && typeof pos.ch === "number") {
            return { from: { ...pos }, to: { ...pos } };
          }
        }
      }
    } catch (e) {
    }
  }
  const from = (_a = editor.getCursor) == null ? void 0 : _a.call(editor, "from");
  const to = ((_b = editor.getCursor) == null ? void 0 : _b.call(editor, "to")) || from;
  if (from && typeof from.line === "number" && typeof from.ch === "number") {
    return { from: { ...from }, to: { ...to } };
  }
  return null;
}
function captureInsertionTarget(plugin) {
  const target = captureEditorTarget(plugin);
  return target.view && target.file && target.editor ? target : null;
}
function captureEditorTarget(plugin, { editor = null, evt = null, info = null } = {}) {
  var _a, _b, _c, _d, _e, _f, _g, _h;
  const leaves = ((_c = (_b = (_a = plugin == null ? void 0 : plugin.app) == null ? void 0 : _a.workspace) == null ? void 0 : _b.getLeavesOfType) == null ? void 0 : _c.call(_b, "markdown")) || [];
  let view = null;
  if (editor) {
    view = ((_d = leaves.find((leaf) => {
      var _a2;
      return ((_a2 = leaf.view) == null ? void 0 : _a2.editor) === editor;
    })) == null ? void 0 : _d.view) || null;
  }
  if (!view && info && leaves.some((leaf) => leaf.view === info) && (!info.editor || !editor || info.editor === editor)) {
    view = info;
  }
  if (!view && !editor) {
    view = ((_g = (_f = (_e = plugin == null ? void 0 : plugin.app) == null ? void 0 : _e.workspace) == null ? void 0 : _f.getActiveViewOfType) == null ? void 0 : _g.call(_f, import_obsidian2.MarkdownView)) || null;
    if (!view && leaves.some((leaf) => leaf.view === plugin.lastActiveMarkdownView)) view = plugin.lastActiveMarkdownView;
  }
  const file = ((_h = view == null ? void 0 : view.file) == null ? void 0 : _h.extension) === "md" ? view.file : null;
  const boundEditor = (view == null ? void 0 : view.editor) || editor || null;
  const range = captureEditorRange(boundEditor, evt);
  return {
    view,
    file,
    editor: boundEditor,
    from: (range == null ? void 0 : range.from) || null,
    to: (range == null ? void 0 : range.to) || null,
    content: typeof (boundEditor == null ? void 0 : boundEditor.getValue) === "function" ? boundEditor.getValue() : void 0
  };
}
function isInsertionTargetValid(plugin, target) {
  var _a, _b;
  if (!(target == null ? void 0 : target.view) || !target.file || !target.editor) return false;
  const leaves = ((_b = (_a = plugin.app.workspace).getLeavesOfType) == null ? void 0 : _b.call(_a, "markdown")) || [];
  if (!leaves.some((leaf) => leaf.view === target.view)) return false;
  if (target.view.file !== target.file) return false;
  if (target.view.editor !== target.editor) return false;
  return plugin.app.vault.getAbstractFileByPath(target.file.path) === target.file;
}
function refreshInsertionTarget(target) {
  var _a, _b, _c, _d;
  const ed = ((_a = target == null ? void 0 : target.view) == null ? void 0 : _a.editor) || (target == null ? void 0 : target.editor);
  if (!ed) return;
  target.from = (_b = ed.getCursor) == null ? void 0 : _b.call(ed, "from");
  target.to = (_c = ed.getCursor) == null ? void 0 : _c.call(ed, "to");
  target.content = (_d = ed.getValue) == null ? void 0 : _d.call(ed);
}
function insertLinkAtTarget(plugin, linkText, insertionTarget, { appendNewlineOnEmptyLine = true } = {}) {
  var _a, _b, _c, _d, _e, _f, _g;
  if (!isInsertionTargetValid(plugin, insertionTarget)) {
    return { inserted: false, reason: ((_a = plugin == null ? void 0 : plugin.t) == null ? void 0 : _a.call(plugin, "galleryOpenNoteFirst")) || "Target note is no longer active" };
  }
  const targetEditor = insertionTarget.editor;
  if (insertionTarget.content !== void 0 && typeof targetEditor.getValue === "function" && insertionTarget.content !== targetEditor.getValue()) {
    return { inserted: false, reason: ((_b = plugin == null ? void 0 : plugin.t) == null ? void 0 : _b.call(plugin, "galleryTargetChanged")) || "Note content changed before insertion" };
  }
  const from = insertionTarget.from || ((_c = targetEditor.getCursor) == null ? void 0 : _c.call(targetEditor, "from"));
  const to = insertionTarget.to || ((_d = targetEditor.getCursor) == null ? void 0 : _d.call(targetEditor, "to")) || from;
  const lineText = from && typeof targetEditor.getLine === "function" ? targetEditor.getLine(from.line) : "";
  const isTableOrInline = typeof lineText === "string" && (lineText.trimStart().startsWith("|") || lineText.trim().length > 0);
  const snippet = appendNewlineOnEmptyLine && !isTableOrInline ? `${linkText}
` : linkText;
  if (from && to && typeof targetEditor.replaceRange === "function") {
    targetEditor.replaceRange(snippet, from, to);
    const lines = snippet.split("\n");
    const nextCursor = {
      line: from.line + lines.length - 1,
      ch: lines.length === 1 ? from.ch + lines[0].length : lines[lines.length - 1].length
    };
    (_e = targetEditor.setCursor) == null ? void 0 : _e.call(targetEditor, nextCursor);
    refreshInsertionTarget(insertionTarget);
  } else {
    (_f = targetEditor.replaceSelection) == null ? void 0 : _f.call(targetEditor, snippet);
    refreshInsertionTarget(insertionTarget);
  }
  (_g = targetEditor.focus) == null ? void 0 : _g.call(targetEditor);
  return { inserted: true };
}

// src/plugin/vault-utils.js
var import_obsidian5 = require("obsidian");

// src/ui/navigation.js
var import_obsidian4 = require("obsidian");

// src/i18n.js
var import_obsidian3 = require("obsidian");
var UI_STRINGS = {
  zh: {
    renameLoading: "\u6B63\u5728\u8BFB\u53D6\u670D\u52A1\u5668\u6587\u4EF6\u2026",
    renameStep1Desc: "\u76F4\u63A5\u7F16\u8F91\u6587\u4EF6\u540D\uFF0C\u518D\u9884\u89C8\u66F4\u6539\u3002",
    renameNextPreview: "\u9884\u89C8\u66F4\u6539",
    renameChooseFile: "\u9009\u62E9 {name}",
    renameFileCount: "{count} \u4E2A\u6587\u4EF6",
    renameNameTaken: "\u8BE5\u540D\u79F0\u5DF2\u88AB\u5360\u7528\uFF0C\u6216\u5C5E\u4E8E\u66FE\u91CD\u547D\u540D/\u65E7\u94FE\u63A5\u4FDD\u7559\u540D\u79F0\uFF08\u6539\u540D\u540E\u7684\u540D\u79F0\u5373\u4F7F\u5220\u9664\u4E5F\u6C38\u4E45\u4FDD\u7559\uFF09\u3002\u8BF7\u6362\u4E00\u4E2A\u540D\u79F0\u3002",
    referenceCount: "{count} \u5904\u5F15\u7528",
    referenceOtherCount: "\u5176\u4ED6 {count} \u5904\u5F15\u7528",
    renameReferencesPlanned: "\u5C06\u66F4\u65B0 {count} \u5904\u94FE\u63A5",
    renameReferencesUpdated: "\u5DF2\u66F4\u65B0 {count} \u5904\u94FE\u63A5",
    renameDocumentsUpdated: "\u4EE5\u4E0B {documents} \u7BC7\u7B14\u8BB0\u5DF2\u66F4\u65B0",
    renameDocumentsRemaining: "\u4EE5\u4E0B {documents} \u7BC7\u7B14\u8BB0\u4ECD\u9700\u66F4\u65B0",
    renameNotesPending: "\u7B14\u8BB0\u4E2D\u7684\u94FE\u63A5\u5C1A\u672A\u66F4\u65B0\uFF0C\u8BF7\u7EE7\u7EED\u5B8C\u6210\u3002",
    renameNoReferences: "\u6B64\u4ED3\u5E93\u4E2D\u6CA1\u6709\u9700\u8981\u66F4\u65B0\u7684\u94FE\u63A5",
    renamePreviousName: "\u539F\u540D\uFF1A{name}",
    renameAliasExpiry: "\u65E7\u94FE\u63A5\u8FD8\u53EF\u4F7F\u7528 {days} \u5929\uFF08\u622A\u81F3 {date}\uFF09\u3002\u5982\u679C\u535A\u5BA2\u6216\u5176\u4ED6\u5730\u65B9\u4E5F\u7528\u4E86\u8FD9\u4E9B\u94FE\u63A5\uFF0C\u8BF7\u53CA\u65F6\u66F4\u65B0\uFF1B\u5230\u671F\u540E\u65E7\u540D\u79F0\u53EF\u91CD\u65B0\u4F7F\u7528\u3002\u6539\u540D\u540E\u7684\u65B0\u6587\u4EF6\u540D\u5373\u4F7F\u65E5\u540E\u5220\u9664\u4E5F\u4F1A\u6C38\u4E45\u4FDD\u7559\uFF0C\u907F\u514D\u5916\u94FE\u88AB\u540C\u540D\u65B0\u6587\u4EF6\u4E32\u6539\u3002",
    renameAliasExpired: "\u65E7\u94FE\u63A5\u7684\u4FDD\u7559\u671F\u5DF2\u7ED3\u675F\uFF0C\u8BF7\u4F7F\u7528\u65B0\u94FE\u63A5\uFF0C\u5E76\u66F4\u65B0\u535A\u5BA2\u6216\u5176\u4ED6\u5730\u65B9\u7684\u5F15\u7528\u3002",
    renameAliasFallback: "\u6B64\u4ED3\u5E93\u4E2D\u7684\u94FE\u63A5\u4F1A\u81EA\u52A8\u66FF\u6362\u3002\u535A\u5BA2\u6216\u5176\u4ED6\u4ED3\u5E93\u4E2D\u7684\u94FE\u63A5\uFF0C\u8BF7\u540C\u6B65\u66F4\u65B0\u3002",
    renameFilenameLabel: "\u7F16\u8F91 {name} \u7684\u6587\u4EF6\u540D",
    renameCounting: "\u7EDF\u8BA1\u5F15\u7528\u2026",
    renameCountUnavailable: "\u5F15\u7528\u6570\u6682\u4E0D\u53EF\u7528",
    renameBefore: "\u539F\u6587\u4EF6\u540D",
    renameAfter: "\u4FEE\u6539\u540E",
    renameCountsUncertain: "\u4E2D\u65AD\u671F\u95F4\u6709\u6587\u6863\u53D1\u751F\u53D8\u5316\uFF0C\u5F15\u7528\u603B\u6570\u53EF\u80FD\u4E0D\u5B8C\u6574\uFF1B\u6240\u6709\u6587\u6863\u5747\u5DF2\u91CD\u65B0\u68C0\u67E5\u3002",
    remoteRenameTitle: "\u670D\u52A1\u5668\u6587\u4EF6\u6539\u540D",
    renameSearch: "\u641C\u7D22\u6587\u4EF6\u540D",
    renameNoFiles: "\u6CA1\u6709\u627E\u5230\u6587\u4EF6",
    renameChecking: "\u6B63\u5728\u68C0\u67E5\u6587\u4EF6\u540D\u548C\u5F15\u7528\u2026",
    renameAffected: "\u4EE5\u4E0B {documents} \u7BC7\u7B14\u8BB0\u4E2D\u7684\u94FE\u63A5\u5C06\u81EA\u52A8\u66F4\u65B0",
    renameApply: "\u6539\u540D\u5E76\u66F4\u65B0\u7B14\u8BB0",
    renameWorking: "\u6B63\u5728\u6539\u540D\u5E76\u66F4\u65B0\u5F15\u7528\u2026",
    renameProgress: "\u6B63\u5728\u66F4\u65B0\u5F15\u7528 {current}/{total}",
    renameComplete: "\u6587\u4EF6\u5DF2\u6539\u540D",
    renameIncomplete: "\u6587\u4EF6\u5DF2\u6539\u540D\uFF0C\u8FD8\u6709\u7B14\u8BB0\u9700\u8981\u66F4\u65B0",
    renameUpdated: "\u5DF2\u81EA\u52A8\u66F4\u65B0 {documents} \u7BC7\u7B14\u8BB0\u4E2D\u7684 {references} \u5904\u94FE\u63A5",
    renamePending: "\u6709\u4E00\u6B21\u6587\u4EF6\u6539\u540D\u5C1A\u672A\u5B8C\u6210\uFF0C\u8BF7\u5148\u7EE7\u7EED\u66F4\u65B0\u5F15\u7528\u3002",
    renameContinue: "\u7EE7\u7EED\u66F4\u65B0\u5F15\u7528",
    renameServerUpgrade: "\u8BF7\u5148\u66F4\u65B0\u670D\u52A1\u7AEF\uFF0C\u542F\u7528\u6587\u4EF6\u6539\u540D\u529F\u80FD\u3002",
    renameInvalidCheckpoint: "\u65E0\u6CD5\u8BFB\u53D6\u6539\u540D\u8FDB\u5EA6\uFF0C\u8BF7\u68C0\u67E5\u63D2\u4EF6\u76EE\u5F55\u4E2D\u7684 rename-pending.json\u3002",
    renameInvalidResponse: "\u670D\u52A1\u5668\u8FD4\u56DE\u7684\u6539\u540D\u7ED3\u679C\u4E0D\u5B8C\u6574\uFF0C\u8BF7\u66F4\u65B0\u670D\u52A1\u7AEF\u540E\u91CD\u8BD5\u3002",
    renameServerMismatch: "\u670D\u52A1\u5668\u5730\u5740\u5DF2\u66F4\u6539\u3002\u8BF7\u6062\u590D\u539F\u670D\u52A1\u5668\u5730\u5740\uFF0C\u518D\u7EE7\u7EED\u66F4\u65B0\u5F15\u7528\u3002",
    renamePendingFirst: "\u8BF7\u5148\u5B8C\u6210\u4E0A\u4E00\u6B21\u6587\u4EF6\u6539\u540D\u7684\u5F15\u7528\u66F4\u65B0\u3002",
    scanExcludedFolders: "\u626B\u63CF\u65F6\u8DF3\u8FC7\uFF1A{folders}",
    folderScopeTitle: "\u672C\u5730\u6587\u4EF6\u5939\u8303\u56F4",
    folderScopeIncludeLabel: "\u6307\u5B9A\u6587\u4EF6\u5939\uFF08\u7559\u7A7A\u626B\u63CF\u5168\u5E93\uFF09",
    folderScopeIncludePlaceholder: "\u641C\u7D22\u5E76\u6DFB\u52A0\u8981\u626B\u63CF\u7684\u6587\u4EF6\u5939\u2026",
    folderScopeAllVault: "\u6574\u4E2A\u77E5\u8BC6\u5E93",
    folderScopeExcludeLabel: "\u6392\u9664\u6587\u4EF6\u5939\uFF08\u4EC5\u672C\u6B21\u751F\u6548\uFF09",
    folderScopeExcludePlaceholder: "\u641C\u7D22\u5E76\u6DFB\u52A0\u8981\u6392\u9664\u7684\u6587\u4EF6\u5939\u2026",
    folderScopeNoExclude: "\u65E0\u6392\u9664\u76EE\u5F55",
    folderScopeAddCustom: "\u6DFB\u52A0\u8DEF\u5F84\uFF1A{path}/",
    folderScopeRemove: "\u79FB\u9664 {path}",
    folderScopeAmbiguous: "\u201C{query}\u201D\u5339\u914D\u5230\u591A\u4E2A\u6587\u4EF6\u5939\uFF0C\u8BF7\u4ECE\u4E0B\u62C9\u5217\u8868\u4E2D\u9009\u62E9\u5177\u4F53\u76EE\u5F55\u3002",
    catPreferences: "\u5176\u4ED6",
    hubDockGalleryHelp: "\u5C06\u6587\u4EF6\u5E93\u56FA\u5B9A\u5728\u53F3\u4FA7\uFF0C\u968F\u65F6\u9884\u89C8\u548C\u63D2\u5165\u6587\u4EF6",
    hubSettingsHelp: "\u7BA1\u7406\u670D\u52A1\u5668\u8FDE\u63A5\u3001\u4E0A\u4F20\u65B9\u5F0F\u548C\u6587\u4EF6\u547D\u540D",
    remoteTrashTitle: "\u670D\u52A1\u5668\u56DE\u6536\u7AD9",
    remoteTrashHelp: "\u67E5\u770B\u5DF2\u79FB\u9664\u7684\u670D\u52A1\u5668\u6587\u4EF6\uFF0C\u6062\u590D\u540E\u539F\u6709\u94FE\u63A5\u53EF\u7EE7\u7EED\u4F7F\u7528\u3002",
    remoteTrashLoading: "\u6B63\u5728\u8BFB\u53D6\u56DE\u6536\u7AD9\u2026",
    remoteTrashEmpty: "\u56DE\u6536\u7AD9\u4E3A\u7A7A",
    remoteTrashDelete: "\u6C38\u4E45\u5220\u9664",
    remoteTrashDeleteTitle: "\u6C38\u4E45\u5220\u9664\u8FD9\u4E2A\u6587\u4EF6\uFF1F",
    remoteTrashDeleteConfirm: "\u201C{name}\u201D\u5C06\u4ECE\u670D\u52A1\u5668\u5F7B\u5E95\u5220\u9664\uFF0C\u65E0\u6CD5\u6062\u590D\u3002",
    remoteTrashDeleted: "\u6587\u4EF6\u5DF2\u6C38\u4E45\u5220\u9664",
    remoteTrashRestore: "\u6062\u590D\u6587\u4EF6",
    remoteTrashRestored: "\u6587\u4EF6\u5DF2\u6062\u590D",
    remoteTrashSelectAll: "\u5168\u9009",
    remoteTrashClearSelection: "\u53D6\u6D88\u9009\u62E9",
    remoteTrashSummary: "\u5171 {count} \u9879 \xB7 {size}",
    remoteTrashSelectedSummary: "\u5DF2\u9009 {count} \u9879 \xB7 {size}",
    remoteTrashBatchRestore: "\u6279\u91CF\u6062\u590D",
    remoteTrashBatchDelete: "\u6C38\u4E45\u5220\u9664\u6240\u9009",
    remoteTrashEmptyAction: "\u6E05\u7A7A\u56DE\u6536\u7AD9",
    remoteTrashBatchDeleteConfirm: "\u5C06\u4ECE\u670D\u52A1\u5668\u6C38\u4E45\u5220\u9664\u6240\u9009 {count} \u4E2A\u6587\u4EF6\uFF08\u5171 {size}\uFF09\uFF0C\u65E0\u6CD5\u6062\u590D\u3002",
    remoteTrashEmptyConfirm: "\u5C06\u6E05\u7A7A\u670D\u52A1\u5668\u56DE\u6536\u7AD9\u4E2D\u7684\u5168\u90E8 {count} \u4E2A\u6587\u4EF6\uFF08\u5171 {size}\uFF09\uFF0C\u65E0\u6CD5\u6062\u590D\u3002",
    remoteTrashBatchRestored: "\u5DF2\u6062\u590D {count} \u4E2A\u6587\u4EF6",
    remoteTrashBatchDeleted: "\u5DF2\u6C38\u4E45\u5220\u9664 {count} \u4E2A\u6587\u4EF6",
    remoteTrashBatchPartial: "\u6210\u529F {ok} \u9879\uFF0C\u5931\u8D25 {failed} \u9879",
    remoteTrashFailed: "\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5",
    remoteTrashSessionError: "\u670D\u52A1\u5668\u5C1A\u672A\u652F\u6301\u63D2\u4EF6\u8BBF\u95EE\u56DE\u6536\u7AD9\u3002\u8BF7\u91CD\u542F\u5DF2\u66F4\u65B0\u7684\u670D\u52A1\u7AEF\uFF0C\u518D\u70B9\u51FB\u91CD\u8BD5\u3002",
    remoteTrashAuthError: "\u65E0\u6CD5\u9A8C\u8BC1\u8FDE\u63A5\uFF0C\u8BF7\u5728\u63D2\u4EF6\u8BBE\u7F6E\u4E2D\u68C0\u67E5\u8BBF\u95EE\u4EE4\u724C\u3002",
    previewTrashConfirmTitle: "\u79FB\u5165\u56DE\u6536\u7AD9\uFF1F",
    previewZoomLabel: "\u56FE\u7247\u7F29\u653E",
    galleryLayoutLabel: "\u663E\u793A\u65B9\u5F0F",
    hubBack: "\u8FD4\u56DE",
    hubSettingsUnavailable: "\u65E0\u6CD5\u6253\u5F00\u63D2\u4EF6\u8BBE\u7F6E",
    hubOpenNote: "\u5148\u6253\u5F00\u4E00\u7BC7\u7B14\u8BB0",
    hubNoOpenNote: "\u672A\u6253\u5F00\u7B14\u8BB0",
    hubStatusOnline: "\u5DF2\u8FDE\u63A5",
    hubStatusOffline: "\u670D\u52A1\u5668\u8FDE\u63A5\u5931\u8D25\uFF0C\u70B9\u51FB\u91CD\u8BD5",
    hubStatusConnecting: "\u8FDE\u63A5\u4E2D...",
    hubStatusFailedSettings: "\u91CD\u8BD5\u5931\u8D25\uFF0C\u70B9\u51FB\u8FDB\u5165\u63D2\u4EF6\u8BBE\u7F6E",
    hubConnect: "\u8FDE\u63A5\u670D\u52A1\u5668",
    hubConnectHelp: "\u8BBE\u7F6E\u670D\u52A1\u5668\u5730\u5740\u4E0E\u8BBF\u95EE\u4EE4\u724C",
    hubDockGallery: "\u5728\u4FA7\u680F\u6D4F\u89C8\u670D\u52A1\u5668\u6587\u4EF6",
    galleryPanelUnavailable: "\u65E0\u6CD5\u6253\u5F00\u6587\u4EF6\u4FA7\u680F\uFF0C\u8BF7\u91CD\u8BD5",
    galleryTargetChanged: "\u7B14\u8BB0\u5185\u5BB9\u5DF2\u53D8\u5316\uFF0C\u8BF7\u8FD4\u56DE\u7B14\u8BB0\u9009\u62E9\u63D2\u5165\u4F4D\u7F6E\u540E\u91CD\u8BD5",
    galleryInsertWebp: "\u63D2\u5165 WebP",
    galleryInsertRaw: "\u63D2\u5165\u539F\u6587\u4EF6",
    copyFailed: "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u9009\u62E9\u5185\u5BB9\u624B\u52A8\u590D\u5236",
    previewVariant: "\u9884\u89C8\u7248\u672C",
    previewZoomOut: "\u7F29\u5C0F",
    previewZoomIn: "\u653E\u5927",
    previewFit: "\u9002\u5408\u7A97\u53E3",
    previewActualSize: "\u6309\u539F\u59CB\u5C3A\u5BF8\u663E\u793A\uFF08100%\uFF09",
    previewGestures: "\u56FE\u7247\u753B\u5E03\uFF1A\u6EDA\u8F6E\u6216\u53CC\u6307\u7F29\u653E\uFF0C\u62D6\u52A8\u5E73\u79FB\uFF0C\u53CC\u51FB\u9002\u914D",
    previewProperties: "\u6587\u4EF6\u5C5E\u6027",
    previewDimensions: "\u5206\u8FA8\u7387",
    previewCreated: "\u4E0A\u4F20\u65F6\u95F4",
    previewSource: "\u6765\u6E90",
    previewProtection: "\u5220\u9664\u4FDD\u62A4",
    previewProtectionHelp: "\u5F00\u542F\u540E\u6587\u4EF6\u4E0D\u53C2\u4E0E\u53BB\u91CD\u6E05\u7406\u4E14\u65E0\u6CD5\u88AB\u5220\u9664",
    previewProtectionLocked: "\u5DF2\u9501\u5B9A\uFF0C\u5173\u95ED\u540E\u53EF\u6E05\u7406\u3001\u53BB\u91CD\u6216\u5220\u9664",
    previewOriginalSize: "\u539F\u6587\u4EF6\u5927\u5C0F",
    previewDanger: "\u5371\u9669\u64CD\u4F5C",
    previewTrashHelp: "\u53EF\u5728\u56DE\u6536\u7AD9\u4E2D\u6062\u590D\u6587\u4EF6",
    previewLoading: "\u6B63\u5728\u52A0\u8F7D\u9884\u89C8\u2026",
    previewLoadFailed: "\u65E0\u6CD5\u52A0\u8F7D\u56FE\u7247\uFF0C\u6587\u4EF6\u94FE\u63A5\u4ECD\u53EF\u590D\u5236",
    previewRetry: "\u91CD\u8BD5",
    pagePrevious: "\u4E0A\u4E00\u9875",
    pageNext: "\u4E0B\u4E00\u9875",
    pageCount: "\u7B2C {current} / {total} \u9875",
    transferIntegrityFailed: "\u5185\u5BB9\u6821\u9A8C\u5931\u8D25\uFF0C\u5DF2\u4FDD\u7559\u539F\u6587\u4EF6\u548C\u94FE\u63A5\uFF0C\u8BF7\u5237\u65B0\u670D\u52A1\u5668\u5217\u8868\u540E\u91CD\u8BD5\u3002",
    transferReferencesChanged: "\u7B14\u8BB0\u5728\u6700\u7EC8\u68C0\u67E5\u540E\u53D1\u751F\u53D8\u5316\uFF0C\u5DF2\u4FDD\u7559\u672C\u5730\u6587\u4EF6\uFF0C\u53EF\u91CD\u8BD5\u672A\u5B8C\u6210\u9879\u3002",
    transferSourceChanged: "\u9644\u4EF6\u5728\u4E0A\u4F20\u671F\u95F4\u53D1\u751F\u53D8\u5316\uFF0C\u5DF2\u4FDD\u7559\u672C\u5730\u6587\u4EF6\u3002",
    transferBusy: "\u53E6\u4E00\u4E2A\u9644\u4EF6\u64CD\u4F5C\u6B63\u5728\u8FDB\u884C\uFF0C\u8BF7\u7B49\u5F85\u5B8C\u6210\u540E\u518D\u8BD5\u3002",
    transferNothingPending: "\u6CA1\u6709\u53EF\u6062\u590D\u7684\u4E0A\u4F20\u4EFB\u52A1\u3002",
    transferCheckpointChanged: "\u6B64\u4E0A\u4F20\u4EFB\u52A1\u7684\u6062\u590D\u8BB0\u5F55\u5DF2\u53D8\u66F4\uFF0C\u8BF7\u8FD4\u56DE Hub \u67E5\u770B\u672A\u5B8C\u6210\u7684\u4EFB\u52A1\u3002",
    transferServerChanged: "\u670D\u52A1\u5668\u5730\u5740\u5DF2\u66F4\u6539\uFF0C\u8BF7\u5207\u56DE\u539F\u670D\u52A1\u5668\u540E\u6062\u590D\u4E0A\u4F20\u3002",
    cmdResumeUpload: "\u6062\u590D\u672A\u5B8C\u6210\u4E0A\u4F20",
    transferStop: "\u505C\u6B62\u4F20\u8F93",
    transferStopping: "\u6B63\u5728\u505C\u6B62\uFF0C\u5C06\u5B8C\u6210\u5DF2\u4F20\u8F93\u6587\u4EF6\u7684\u94FE\u63A5\u66F4\u65B0\u2026",
    transferCancelled: "\u5DF2\u505C\u6B62\uFF0C\u5DF2\u5B8C\u6210\u7684\u6587\u4EF6\u5DF2\u5904\u7406\u3002",
    transferRetry: "\u91CD\u8BD5\u672A\u5B8C\u6210\u9879",
    transferDiscardPending: "\u653E\u5F03\u4EFB\u52A1",
    transferDiscarded: "\u5DF2\u53D6\u6D88\u672A\u5B8C\u6210\u7684\u4E0A\u4F20\u4EFB\u52A1\u3002",
    noticeRemoteNotReady: "\u8BF7\u5148\u542F\u7528\u670D\u52A1\u5668\u5E76\u6D4B\u8BD5\u8FDE\u63A5\u3002",
    // 快捷控制中心
    hubBadge: "\u6587\u4EF6\u5DE5\u5177",
    hubTitle: "File Master",
    hubSubtitle: "\u544A\u522B\u5197\u4F59\u9644\u4EF6\u4E0E\u5931\u6548\u94FE\u63A5\uFF0C\u4E91\u7AEF\u79D2\u4F20\u52A0\u901F\u3001\u8FC1\u79FB\u540E\u6821\u9A8C\u5F15\u7528\uFF0C\u8BA9\u77E5\u8BC6\u5E93\u59CB\u7EC8\u8F7B\u91CF\u6574\u6D01",
    catFiles: "\u8FDC\u7A0B\u670D\u52A1\u5668",
    catGovernance: "\u4ED3\u5E93\u7BA1\u7406",
    catActiveNote: "\u5F53\u524D\u6587\u4EF6",
    catActiveNoteIdle: "\u7B14\u8BB0\u64CD\u4F5C",
    catSettings: "\u8BBE\u7F6E",
    // 向导项
    actHealthTitle: "\u68C0\u67E5\u5931\u6548\u94FE\u63A5",
    actHealthDesc: "\u68C0\u67E5\u7B14\u8BB0\u548C\u767D\u677F\u4E2D\u7F3A\u5931\u7684\u6587\u4EF6\uFF0C\u4EE5\u53CA\u65E0\u6CD5\u8BBF\u95EE\u7684\u7F51\u9875\u94FE\u63A5\u3002",
    actDupTitle: "\u67E5\u627E\u91CD\u590D\u6587\u4EF6",
    actDupDesc: "\u67E5\u627E\u5185\u5BB9\u76F8\u540C\u7684\u6587\u4EF6\uFF0C\u9009\u62E9\u4FDD\u7559\u7684\u526F\u672C\u540E\u66F4\u65B0\u7B14\u8BB0\u5F15\u7528\u3002",
    actOrphanTitle: "\u67E5\u627E\u672A\u5F15\u7528\u6587\u4EF6",
    actOrphanDesc: "\u67E5\u627E\u672A\u88AB\u7B14\u8BB0\u6216\u767D\u677F\u5F15\u7528\u7684\u6587\u4EF6\u3002\u5220\u9664\u524D\u53EF\u9010\u9879\u68C0\u67E5\u3002",
    actMigrateTitle: "\u6279\u91CF\u4E0A\u4F20\u9644\u4EF6",
    actMigrateDesc: "\u5C06\u9009\u5B9A\u76EE\u5F55\u4E2D\u7684\u9644\u4EF6\u4E0A\u4F20\u5230\u670D\u52A1\u5668\uFF0C\u5E76\u66F4\u65B0\u7B14\u8BB0\u4E2D\u7684\u94FE\u63A5\u3002",
    actAnalyticsTitle: "\u4ED3\u5E93\u6982\u89C8",
    actAnalyticsDesc: "\u67E5\u770B\u7B14\u8BB0\u3001\u94FE\u63A5\u548C\u9644\u4EF6\u7684\u6570\u91CF\uFF0C\u4EE5\u53CA\u672C\u5730\u4E0E\u670D\u52A1\u5668\u7684\u5B58\u50A8\u7528\u91CF\u3002",
    actRemoteGalleryTitle: "\u6D4F\u89C8\u670D\u52A1\u5668\u6587\u4EF6",
    actRemoteGalleryDesc: "\u5728 Obsidian \u4E2D\u6D4F\u89C8\u670D\u52A1\u5668\u6587\u4EF6\uFF0C\u590D\u5236\u94FE\u63A5\u6216\u63D2\u5165\u5F53\u524D\u7B14\u8BB0\u3002",
    actRemoteGalleryViewTitle: "\u4FA7\u8FB9\u680F\u6D4F\u89C8",
    actRemoteGalleryViewDesc: "\u5728\u4FA7\u8FB9\u680F\u6D4F\u89C8\u670D\u52A1\u5668\u6587\u4EF6\uFF0C\u5199\u7B14\u8BB0\u65F6\u53EF\u968F\u65F6\u63D2\u5165\u3002",
    // 当前笔记动作
    actNoteUpTitle: "\u4E0A\u4F20\u9644\u4EF6\u5230\u670D\u52A1\u5668",
    actNoteUpDesc: "\u4E0A\u4F20\u5F53\u524D\u7B14\u8BB0\u5F15\u7528\u7684\u672C\u5730\u9644\u4EF6\uFF0C\u5E76\u66F4\u65B0\u94FE\u63A5\u3002",
    actNoteDownTitle: "\u4E0B\u8F7D\u9644\u4EF6\u5230\u672C\u5730",
    actNoteDownDesc: "\u4E0B\u8F7D\u5F53\u524D\u7B14\u8BB0\u5F15\u7528\u7684\u670D\u52A1\u5668\u6587\u4EF6\uFF0C\u5E76\u66F4\u65B0\u4E3A\u672C\u5730\u94FE\u63A5\u3002",
    actNoteAstroTitle: "\u590D\u5236\u5F53\u524D\u7B14\u8BB0\u5168\u6587\uFF08\u66FF\u6362\u4E3A WebP \u94FE\u63A5\uFF09",
    actNoteAstroDesc: "\u590D\u5236\u5F53\u524D\u7B14\u8BB0\u7684\u5185\u5BB9\uFF0C\u5E76\u5C06\u5176\u4E2D\u7684\u539F\u56FE\u94FE\u63A5\u66FF\u6362\u4E3A\u516C\u5F00\u7684 WebP \u94FE\u63A5\u3002",
    actOpenSettingsTitle: "\u63D2\u4EF6\u8BBE\u7F6E",
    actRefreshCacheTitle: "\u5237\u65B0\u672C\u5730\u7F13\u5B58",
    noticeCacheRefreshed: "\u5DF2\u5237\u65B0\u672C\u5730\u7F51\u7EDC\u56FE\u7247\u7F13\u5B58\uFF08{count} \u9879\uFF09",
    actOpenSettingsDesc: "\u8BBE\u7F6E\u8BED\u8A00\u3001\u670D\u52A1\u5668\u8FDE\u63A5\u3001\u9644\u4EF6\u4E0A\u4F20\u548C\u626B\u63CF\u6392\u9664\u76EE\u5F55\u3002",
    // 扫描控制与通用步骤
    stepOf: "\u7B2C {current} / {total} \u6B65",
    btnBack: "\u4E0A\u4E00\u6B65",
    btnCancel: "\u53D6\u6D88",
    btnInsert: "\u63D2\u5165",
    btnNext: "\u4E0B\u4E00\u6B65 \u2794",
    btnSelectAll: "\u5168\u9009\u6216\u53D6\u6D88\u5168\u9009",
    btnExportReport: "\u5BFC\u51FA\u62A5\u544A\u5230\u77E5\u8BC6\u5E93\u6839\u76EE\u5F55",
    btnCancelScan: "\u23F9 \u53D6\u6D88\u626B\u63CF",
    scanCancelled: "\u23F9 \u5DF2\u53D6\u6D88\u626B\u63CF\u4EFB\u52A1",
    scanProgress: "\u23F3 \u6B63\u5728\u626B\u63CF ({current}/{total}): {label}",
    // 新素材保存弹窗 (DestinationModal)
    destBadge: "\u9644\u4EF6\u63D2\u5165",
    destTitle: "\u63D2\u5165\u9644\u4EF6",
    destSubtitle: "\u9009\u62E9\u9644\u4EF6\u5B58\u50A8\u4F4D\u7F6E",
    destTypeSize: "\u7C7B\u578B\uFF1A.{ext}  |  \u5927\u5C0F\uFF1A{size}",
    destFilenameLabel: "\u6587\u4EF6\u540D",
    destFilenameHint: "\u8F93\u5165\u6587\u4EF6\u540D",
    destTargetNote: "\u76EE\u6807\u7B14\u8BB0\uFF1A{note}",
    destDestTitle: "\u5B58\u50A8\u4F4D\u7F6E",
    destRenameTitle: "\u91CD\u547D\u540D",
    destRenameOptional: "\u4FEE\u6539\u6587\u4EF6\u540D\uFF08\u53EF\u9009\uFF09",
    destSaveLocal: "\u672C\u5730\u77E5\u8BC6\u5E93",
    destSaveLocalDesc: "\u4FDD\u5B58\u5728\u672C\u5730\u9644\u4EF6\u6587\u4EF6\u5939",
    destSaveRemote: "\u8FDC\u7A0B\u670D\u52A1\u5668",
    destSaveRemoteDesc: "\u4E0A\u4F20\u81F3\u8FDC\u7A0B\u670D\u52A1\u5668",
    destInsertSuccess: "\u2705 \u9644\u4EF6\u5DF2\u4FDD\u5B58\u5E76\u63D2\u5165\u7B14\u8BB0",
    destTranscodeTip: "\u23F3 \u6B63\u5728\u89E3\u7801 .{ext} \u9884\u89C8...",
    destTranscodeFail: "\u26A0\uFE0F \u672C\u5730\u9884\u89C8\u6682\u4E0D\u53EF\u7528\uFF1B\u4E0A\u4F20\u65F6\u670D\u52A1\u7AEF\u5C06\u81EA\u52A8\u8F6C\u7801",
    // 孤儿未引用文件向导 (OrphanFinderModal)
    orphanStep1Title: "\u672A\u5F15\u7528\u6587\u4EF6",
    orphanStep1Desc: "\u67E5\u627E\u672A\u5728\u7B14\u8BB0\u6B63\u6587\u3001\u5C5E\u6027\u6216\u767D\u677F\u4E2D\u88AB\u5F15\u7528\u7684\u6587\u4EF6\u3002\u672A\u5F15\u7528\u4E0D\u4EE3\u8868\u53EF\u4EE5\u5220\u9664\u3002",
    orphanLocScope: "1. \u626B\u63CF\u4F4D\u7F6E",
    orphanScanLocal: "\u77E5\u8BC6\u5E93\u6587\u4EF6",
    orphanScanRemote: "\u670D\u52A1\u5668\u6587\u4EF6",
    orphanTypeScope: "2. \u6587\u4EF6\u7C7B\u578B",
    orphanTypeNote: "\u7B14\u8BB0\uFF08.md\uFF0C\u9ED8\u8BA4\u4E0D\u9009\uFF09",
    orphanTypeImage: "\u{1F5BC}\uFE0F \u56FE\u7247\u7D20\u6750 (png, jpg, webp, gif, svg, heic \u7B49)",
    orphanTypeAudio: "\u{1F3B5} \u97F3\u9891\u7D20\u6750 (mp3, m4a, wav, flac \u7B49)",
    orphanTypeOther: "\u{1F4E6} \u5176\u4ED6\u9644\u4EF6 (\u89C6\u9891\u3001PDF\u3001\u538B\u7F29\u5305\u3001\u5404\u7C7B\u6587\u6863)",
    orphanLocRequired: "\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u4E2A\u626B\u63CF\u5B58\u50A8\u4F4D\u7F6E\uFF08\u672C\u5730\u6216\u8FDC\u7A0B\uFF09\u3002",
    orphanTypeRequired: "\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u79CD\u6587\u4EF6\u7C7B\u578B\u3002",
    orphanScanning: "\u23F3 \u6B63\u5728\u5168\u5E93\u89E3\u6790\u7B14\u8BB0\u5F15\u7528\u5173\u7CFB...",
    orphanStep2Title: "\u627E\u5230 {count} \u4E2A\u672A\u5F15\u7528\u6587\u4EF6",
    orphanNoneFound: "\u6240\u9009\u8303\u56F4\u5185\u6CA1\u6709\u672A\u5F15\u7528\u6587\u4EF6\u3002",
    orphanDeleteSelected: "\u79FB\u5165\u56DE\u6536\u7AD9\uFF08{count}\uFF09",
    orphanDeleteConfirm: "\u5C06\u9009\u4E2D\u7684 {count} \u4E2A\u6587\u4EF6\u79FB\u5165\u56DE\u6536\u7AD9\uFF1F\n\u8BF7\u786E\u8BA4\u8FD9\u4E9B\u6587\u4EF6\u786E\u5B9E\u4E0D\u518D\u9700\u8981\u3002",
    orphanDeleting: "\u6B63\u5728\u79FB\u52A8\u6587\u4EF6...",
    orphanDeleteSuccess: "\u5DF2\u5904\u7406 {count} \u4E2A\u6587\u4EF6\u3002",
    // 重复文件查重向导 (DuplicateFinderModal)
    dupStep1Title: "\u91CD\u590D\u6587\u4EF6",
    dupStep1Desc: "\u6309\u6587\u4EF6\u5185\u5BB9\u67E5\u627E\u5B8C\u5168\u76F8\u540C\u7684\u526F\u672C\uFF0C\u6587\u4EF6\u540D\u53EF\u4EE5\u4E0D\u540C\u3002",
    dupLocScope: "1. \u6BD4\u5BF9\u8303\u56F4",
    dupCompareLocal: "\u4EC5\u77E5\u8BC6\u5E93\u6587\u4EF6",
    dupCompareCross: "\u77E5\u8BC6\u5E93\u4E0E\u670D\u52A1\u5668\u6587\u4EF6",
    dupCompareRemote: "\u4EC5\u670D\u52A1\u5668\u6587\u4EF6",
    dupStrategyLabel: "\u4FDD\u7559\u7B56\u7565\uFF1A",
    dupStrategyAuto: "1. \u81EA\u52A8\u9009\u62E9\u4FDD\u7559\u526F\u672C\uFF08\u63A8\u8350\uFF09",
    dupStrategyPreferRemote: "2. \u4F18\u5148\u4FDD\u7559\u670D\u52A1\u5668\u6587\u4EF6\uFF0C\u6E05\u7406\u672C\u5730\u526F\u672C\uFF08\u77E5\u8BC6\u5E93\u7626\u8EAB\uFF09",
    dupStrategyPreferLocal: "3. \u4F18\u5148\u4FDD\u7559\u672C\u5730\u6587\u4EF6\uFF0C\u6E05\u7406\u670D\u52A1\u5668\u91CD\u590D\u526F\u672C",
    dupGroupHeader: "\u91CD\u590D\u6587\u4EF6\u7EC4 #{idx}\uFF08SHA-256: {hash}... | \u4F53\u79EF: {size}\uFF09",
    dupGroupSubhint: "\u70B9\u51FB\u7F29\u7565\u56FE\u53EF\u653E\u5927\u9884\u89C8\uFF1B\u70B9\u51FB\u5F15\u7528\u6B21\u6570\u53EF\u67E5\u770B\u5173\u8054\u7B14\u8BB0",
    dupTagKeep: "\u2705 \u4FDD\u7559",
    dupTagProtected: "\u{1F512} \u53D7\u4FDD\u62A4",
    dupTagRemove: "\u{1F5D1}\uFE0F \u6E05\u7406",
    dupTypeScope: "2. \u6587\u4EF6\u7C7B\u578B",
    dupTypeImage: "\u{1F5BC}\uFE0F \u56FE\u7247\u7D20\u6750",
    dupTypeAudio: "\u{1F3B5} \u97F3\u9891\u7D20\u6750",
    dupTypeOther: "\u{1F4E6} \u5176\u4ED6\u5A92\u4F53\u4E0E\u9644\u4EF6",
    dupTypeNote: "\u7B14\u8BB0\uFF08.md\uFF0C\u9ED8\u8BA4\u4E0D\u9009\uFF09",
    dupComparing: "\u23F3 \u6B63\u5728\u8BA1\u7B97 SHA-256 \u54C8\u5E0C\u503C\u5E76\u89E3\u6790\u5168\u5E93\u5F15\u7528...",
    dupDesignateKeepTitle: "\u5C06\u6B64\u6587\u4EF6\u8BBE\u4E3A\u4FDD\u7559\u526F\u672C",
    lockBtnText: "\u5F00\u542F\u9632\u5220\u9664\u4FDD\u62A4",
    lockBtnTitle: "\u9632\u6B62\u8BEF\u5220\u6B64\u670D\u52A1\u5668\u6587\u4EF6\uFF0C\u53EF\u968F\u65F6\u89E3\u9664\u4FDD\u62A4",
    dupStep2Title: "\u627E\u5230 {groups} \u7EC4\u91CD\u590D\u6587\u4EF6\uFF0C\u53EF\u6E05\u7406 {redundant} \u4E2A\u526F\u672C",
    dupNoneFound: "\u6240\u9009\u8303\u56F4\u5185\u6CA1\u6709\u91CD\u590D\u6587\u4EF6\u3002",
    dupAutoSelect: "\u9009\u4E2D\u53EF\u6E05\u7406\u7684\u526F\u672C",
    dupMergeRewrite: "\u5408\u5E76\u5E76\u66F4\u65B0\u94FE\u63A5\uFF08{count}\uFF09",
    dupMergeConfirm: "\u5408\u5E76\u9009\u4E2D\u7684 {count} \u4E2A\u526F\u672C\uFF1F\n\u7B14\u8BB0\u4E2D\u6307\u5411\u8FD9\u4E9B\u6587\u4EF6\u7684\u94FE\u63A5\u5C06\u66F4\u65B0\u4E3A\u4FDD\u7559\u526F\u672C\u7684\u94FE\u63A5\u3002",
    dupMerging: "\u6B63\u5728\u5408\u5E76\u6587\u4EF6\u5E76\u66F4\u65B0\u94FE\u63A5...",
    dupMergeSuccess: "\u5DF2\u5408\u5E76 {count} \u4E2A\u91CD\u590D\u6587\u4EF6\u3002",
    // 批量上云迁移向导 (MigrationWizardModal)
    migrateStep1Title: "\u6279\u91CF\u4E0A\u4F20",
    migrateStep1Desc: "\u5C06\u9644\u4EF6\u4E0A\u4F20\u5230\u670D\u52A1\u5668\uFF0C\u5E76\u66F4\u65B0\u7B14\u8BB0\u4E2D\u7684\u6587\u4EF6\u94FE\u63A5\u3002",
    migrateFolderScope: "1. \u9009\u62E9\u76EE\u5F55",
    migrateEntireVault: "\u6574\u4E2A\u77E5\u8BC6\u5E93\uFF08\u8DF3\u8FC7\u6392\u9664\u76EE\u5F55\uFF09",
    migrateTypeScope: "2. \u9644\u4EF6\u7C7B\u578B",
    migrateTypeImage: "\u{1F5BC}\uFE0F \u56FE\u7247\u9644\u4EF6 (png, jpg, heic, webp, gif, svg \u7B49)",
    migrateTypeAudio: "\u{1F3B5} \u97F3\u9891\u9644\u4EF6 (mp3, m4a, wav, flac, ogg \u7B49)",
    migrateTypeOther: "\u{1F4E6} \u5176\u4ED6\u9644\u4EF6 (\u89C6\u9891, PDF, \u538B\u7F29\u5305, \u529E\u516C\u6587\u6863\u7B49)",
    migratePolicyTitle: "3. \u4E0A\u4F20\u9009\u9879",
    migrateDeleteLocal: "\u4E0A\u4F20\u5E76\u66F4\u65B0\u94FE\u63A5\u540E\uFF0C\u5C06\u4E0D\u518D\u88AB\u5F15\u7528\u7684\u672C\u5730\u6587\u4EF6\u79FB\u5165\u56DE\u6536\u7AD9",
    migrateUploadProtected: "\u4E0A\u4F20\u5230\u670D\u52A1\u5668\u4FDD\u62A4\u76EE\u5F55\uFF08\u53EF\u89E3\u9664\u9632\u5220\u9664\u4FDD\u62A4\uFF09",
    migrateNextPreview: "\u9884\u89C8\u6587\u4EF6",
    migrateSelectTypeNotice: "\u8BF7\u81F3\u5C11\u52FE\u9009\u4E00\u79CD\u9644\u4EF6\u7C7B\u578B",
    migrateScanning: "\u23F3 \u6B63\u5728\u626B\u63CF\u6307\u5B9A\u76EE\u5F55\u4E0B\u7684\u9644\u4EF6\u4E0E\u5F15\u7528\u5173\u7CFB...",
    migrateStep2Title: "\u5F85\u4E0A\u4F20\u6587\u4EF6\uFF08{count}\uFF09",
    migrateNoneFound: "\u6240\u9009\u76EE\u5F55\u4E2D\u6CA1\u6709\u7B26\u5408\u6761\u4EF6\u7684\u9644\u4EF6\u3002",
    migrateSelectOnlyRef: "\u4EC5\u9009\u62E9\u88AB\u5F15\u7528\u7684\u6587\u4EF6",
    migrateInspectRefs: "\u70B9\u51FB\u67E5\u770B\u5F15\u7528\u6B64\u9644\u4EF6\u7684\u6240\u6709\u7B14\u8BB0",
    migrateSelectNotice: "\u8BF7\u81F3\u5C11\u52FE\u9009\u4E00\u4E2A\u8981\u8FC1\u79FB\u7684\u672C\u5730\u9644\u4EF6",
    migrateStart: "\u4E0A\u4F20\u5E76\u66F4\u65B0\u94FE\u63A5\uFF08{count}\uFF09",
    migrateProgress: "\u6B63\u5728\u4E0A\u4F20\uFF08{current}/{total}\uFF09\uFF1A{name}",
    migrateSuccess: "\u5DF2\u4E0A\u4F20 {count} \u4E2A\u9644\u4EF6\uFF0C\u5E76\u66F4\u65B0\u7B14\u8BB0\u94FE\u63A5\u3002",
    // 404 断链与健康体检 (HealthCheckModal)
    healthStep1Title: "\u5931\u6548\u94FE\u63A5",
    healthStep1Desc: "\u53EF\u68C0\u67E5\u7B14\u8BB0\u548C\u767D\u677F\u4E2D\u7684\u5185\u90E8\u94FE\u63A5\u3001\u672C\u5730\u6587\u4EF6\u94FE\u63A5\u53CA\u7F51\u9875\u94FE\u63A5\u3002",
    healthScopeTitle: "\u68C0\u67E5\u8303\u56F4",
    healthCheckWiki: "\u68C0\u67E5\u6307\u5411\u4E0D\u5B58\u5728\u7B14\u8BB0\u7684\u5185\u90E8\u94FE\u63A5",
    healthCheckLocal: "\u68C0\u67E5\u7F3A\u5931\u7684\u672C\u5730\u6587\u4EF6",
    healthCheckRemote: "\u68C0\u67E5\u7F51\u9875\u94FE\u63A5\u7684 HTTP \u54CD\u5E94\uFF08\u53EF\u80FD\u9700\u8981\u8F83\u957F\u65F6\u95F4\uFF09",
    healthScopeHint: "\u626B\u63CF\u77E5\u8BC6\u5E93\u4E2D\u7684 .md \u548C .canvas \u6587\u4EF6\uFF0C\u8DF3\u8FC7\u672C\u63D2\u4EF6\u751F\u6210\u7684\u62A5\u544A\u3002",
    healthStartScan: "\u5F00\u59CB\u68C0\u67E5",
    healthScanning: "\u23F3 \u6B63\u5728\u626B\u63CF\u5168\u5E93\u7B14\u8BB0\u4E2D\u7684\u6240\u6709\u94FE\u63A5\u5F15\u7528...",
    healthStep2Title: "\u5DF2\u68C0\u67E5 {docs} \u4E2A\u6587\u6863\uFF0C\u53D1\u73B0 {issues} \u5904\u95EE\u9898",
    healthStatNotes: "\u5DF2\u68C0\u67E5\u6587\u6863",
    healthStatWiki: "\u5931\u6548\u5185\u90E8\u94FE\u63A5",
    healthStatLocal: "\u7F3A\u5931\u672C\u5730\u6587\u4EF6",
    healthStatRemote: "\u7F51\u9875\u94FE\u63A5\u5F02\u5E38",
    healthRescan: "\u91CD\u65B0\u68C0\u67E5",
    healthFilterLabel: "\u95EE\u9898\u7C7B\u578B",
    healthFilterAll: "\u5168\u90E8\u5F02\u5E38",
    healthSearchPlaceholder: "\u6309\u7B14\u8BB0\u8DEF\u5F84\u6216\u76EE\u6807\u540D\u79F0\u8FC7\u6EE4...",
    healthNoMatches: "\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u4E0B\u672A\u53D1\u73B0\u5F02\u5E38",
    healthOpenSource: "\u6253\u5F00\u6240\u5728\u7B14\u8BB0",
    healthTagWikiEmbed: "\u627E\u4E0D\u5230\u5D4C\u5165\u7B14\u8BB0\uFF1A",
    healthTagDanglingNote: "\u627E\u4E0D\u5230\u7B14\u8BB0\uFF1A",
    healthTagMissingImage: "\u627E\u4E0D\u5230\u672C\u5730\u56FE\u7247\uFF1A",
    healthTagMissingFile: "\u627E\u4E0D\u5230\u672C\u5730\u6587\u4EF6\uFF1A",
    healthTagRemote404: "\u65E0\u6CD5\u8BBF\u95EE\u94FE\u63A5\uFF1A",
    healthLine: "\u7B2C {line} \u884C",
    healthInNote: "\u{1F4C4} \u6240\u5728\u7B14\u8BB0: {path}",
    healthJumpToLine: "\u{1F3AF} \u6253\u5F00\u5BF9\u5E94\u7B14\u8BB0 \u2794",
    healthNoneFound: "\u6240\u9009\u68C0\u67E5\u8303\u56F4\u5185\u672A\u53D1\u73B0\u94FE\u63A5\u95EE\u9898\u3002",
    // 知识库全景统计面板 (VaultAnalyticsModal)
    analyticsTitle: "\u4ED3\u5E93\u6982\u89C8",
    analyticsBadge: "\u6982\u89C8",
    analyticsLoading: "\u6B63\u5728\u7EDF\u8BA1\u7B14\u8BB0\u3001\u9644\u4EF6\u548C\u670D\u52A1\u5668\u6587\u4EF6...",
    analyticsStatNotes: "\u7B14\u8BB0\u6570",
    analyticsStatImages: "\u56FE\u7247\u6570",
    analyticsStatOtherAttachments: "\u5176\u4ED6\u9644\u4EF6\u6570",
    analyticsStatTotalFiles: "\u603B\u6570",
    analyticsStatNotesSub: "{md} \u7B14\u8BB0 \xB7 {cva} \u767D\u677F",
    analyticsStatImagesSub: "\u672C\u5730 {loc} \xB7 \u8FDC\u7A0B {rem}",
    analyticsStatOtherSub: "\u89C6\u9891\u3001\u97F3\u9891\u53CA\u6587\u6863",
    analyticsStatTotalSub: "\u5168\u5E93\u7B14\u8BB0\u4E0E\u8D44\u4EA7\u603B\u548C",
    analyticsStorageComparison: "\u5B58\u50A8\u7528\u91CF\u5206\u5E03",
    analyticsLocalVault: "\u77E5\u8BC6\u5E93\u672C\u5730\u9644\u4EF6",
    analyticsRemoteServer: "\u670D\u52A1\u5668\u8FDC\u7A0B\u8D44\u4EA7",
    analyticsLocalStats: "\u56FE\u7247\uFF1A{imgBytes} \xB7 \u5176\u4ED6\uFF1A{othBytes}",
    analyticsRemoteStats: "WebP \u7F13\u5B58\uFF1A{cache} \xB7 \u9632\u5220\u4FDD\u62A4\uFF1A{locked}",
    analyticsInsightsTitle: "\u8D44\u4EA7\u5065\u5EB7\u4E0E\u4F18\u5316\u5EFA\u8BAE",
    analyticsInsightStorageLocal: "\u672C\u5730\u5B58\u50A8\u5360\u6BD4\u504F\u9AD8\uFF08**{pct}%**\uFF09\uFF0C\u5B58\u5728\u8D85\u5927\u5355\u6587\u4EF6\uFF0C\u5EFA\u8BAE\u6309\u9700\u8FC1\u79FB\u81F3\u670D\u52A1\u5668\u91CA\u653E\u672C\u5730\u4E0E\u540C\u6B65\u7A7A\u95F4\u3002",
    analyticsInsightStorageRemote: "\u4E91\u7AEF\u6258\u7BA1\u5360\u6BD4\u4E3B\u5BFC\uFF08**{pct}%**\uFF09\uFF0C\u6709\u6548\u51CF\u8F7B\u672C\u5730\u77E5\u8BC6\u5E93\u53CA\u79FB\u52A8\u7AEF\u591A\u8BBE\u5907\u540C\u6B65\u8D1F\u62C5\u3002",
    analyticsInsightCacheReady: "\u5DF2\u4E3A **{cached}/{total}** \u9879\u4E91\u7AEF\u8D44\u6E90\u751F\u6210 WebP \u7F13\u5B58\uFF08**{pct}%**\uFF0C\u4F53\u79EF **{cache}**\uFF09\u3002",
    analyticsInsightLockedSafe: "\u5DF2\u6709 **{count} \u9879** \u4E91\u7AEF\u5173\u952E\u8D44\u4EA7\u5F00\u542F\u9632\u5220\u4FDD\u62A4\u9501\u5B9A\uFF0C\u9632\u6B62\u610F\u5916\u5220\u9664\u3002",
    analyticsInsightUnreferencedTop: "\u5927\u4F53\u79EF\u9644\u4EF6\u4E2D\u6709 **{count} \u4E2A**\u5F53\u524D\u4E3A **0 \u5904\u5F15\u7528**\uFF0C\u5408\u8BA1\u5360\u7528 **{size}**\uFF0C\u5EFA\u8BAE\u6392\u67E5\u6E05\u7406\u3002",
    analyticsInsightLocalOffload: "\u672C\u5730\u4ECD\u6709 **{count} \u4E2A**\u9644\u4EF6\uFF08\u5171 **{size}**\uFF09\uFF0C\u8FC1\u79FB\u81F3\u670D\u52A1\u5668\u53EF\u51CF\u8F7B\u672C\u5730\u4E0E\u79FB\u52A8\u7AEF\u540C\u6B65\u4F53\u79EF\u3002",
    analyticsInsightAllHealthy: "\u5B58\u50A8\u4E0E\u5F15\u7528\u72B6\u6001\u826F\u597D\uFF0C\u5F53\u524D\u5927\u4F53\u79EF\u9644\u4EF6\u5747\u5DF2\u88AB\u7B14\u8BB0\u5F15\u7528\u3002",
    analyticsActionOrphan: "\u5B64\u513F\u6E05\u7406",
    analyticsActionMigrate: "\u6279\u91CF\u4E0A\u4E91",
    analyticsActionDuplicate: "\u67E5\u91CD\u6E05\u7406",
    analyticsStatusAction: "\u5EFA\u8BAE\u5904\u7406",
    analyticsStatusGood: "\u72B6\u6001\u826F\u597D",
    analyticsBarLocal: "\u672C\u5730\u9644\u4EF6",
    analyticsBarRemote: "\u670D\u52A1\u5668\u539F\u6587\u4EF6",
    instantUploadBadge: "\u26A1 \u79D2\u4F20",
    analyticsTopLargest: "\u5927\u4F53\u79EF\u9644\u4EF6\u6392\u884C\uFF08\u5171 {count} \u4E2A\uFF09",
    analyticsPageInfo: "\u7B2C {page} / {pages} \u9875",
    analyticsPrevPage: "\u4E0A\u4E00\u9875",
    analyticsNextPage: "\u4E0B\u4E00\u9875",
    analyticsFilterAll: "\u5168\u90E8",
    analyticsFilterLocal: "\u672C\u5730",
    analyticsFilterRemote: "\u8FDC\u7A0B",
    analyticsFilterEmpty: "\u5F53\u524D\u7B5B\u9009\u4E0B\u6CA1\u6709\u9644\u4EF6",
    analyticsCopiedName: "\u5DF2\u590D\u5236\u6587\u4EF6\u540D\uFF1A{name}",
    analyticsClickToCopy: "\u590D\u5236\u6587\u4EF6\u540D",
    analyticsBadgeLocal: "\u672C\u5730",
    analyticsBadgeRemote: "\u8FDC\u7A0B",
    analyticsFail: "\u83B7\u53D6\u77E5\u8BC6\u5E93\u7EDF\u8BA1\u62A5\u544A\u5931\u8D25\uFF1A{err}",
    analyticsExportReport: "\u5BFC\u51FA\u77E5\u8BC6\u5E93\u62A5\u544A\uFF08.md\uFF09",
    // 弹窗与通用通知
    confirmRemoteOrphanTitle: "\u79FB\u5165\u56DE\u6536\u7AD9\uFF1F",
    confirmRemoteOrphanMsg: "\u5C06\u670D\u52A1\u5668\u4E0A\u7684 {count} \u4E2A\u6587\u4EF6\uFF08\u5171 {size}\uFF09\u79FB\u5165\u56DE\u6536\u7AD9\uFF1F\u8BF7\u786E\u8BA4\u8FD9\u4E9B\u6587\u4EF6\u786E\u5B9E\u4E0D\u518D\u9700\u8981\u3002",
    confirmRemoteOrphanBtn: "\u79FB\u5165\u56DE\u6536\u7AD9\uFF08{count}\uFF09",
    confirmRemoteDupTitle: "\u5408\u5E76\u670D\u52A1\u5668\u6587\u4EF6\uFF1F",
    confirmRemoteDupMsg: "\u5C06 {count} \u4E2A\u670D\u52A1\u5668\u526F\u672C\uFF08\u5171 {size}\uFF09\u79FB\u5165\u56DE\u6536\u7AD9\uFF1F\u7B14\u8BB0\u94FE\u63A5\u4F1A\u5148\u66F4\u65B0\u4E3A\u4FDD\u7559\u526F\u672C\u7684\u94FE\u63A5\u3002",
    confirmRemoteDupBtn: "\u66F4\u65B0\u94FE\u63A5\u5E76\u79FB\u5165\u56DE\u6536\u7AD9\uFF08{count}\uFF09",
    noDupToProcess: "\u6CA1\u6709\u9700\u8981\u5904\u7406\u7684\u91CD\u590D\u6587\u4EF6",
    noticeSavedLocal: "\u{1F4BB} \u5DF2\u4FDD\u5B58\u81F3\u672C\u5730\u77E5\u8BC6\u5E93: {path}",
    noticeFailedLocal: "\u274C \u672C\u5730\u4FDD\u5B58\u5931\u8D25: {err}",
    noticeUploadedRemote: "\u5DF2\u4E0A\u4F20\u5230\u670D\u52A1\u5668\u5E76\u63D2\u5165\u94FE\u63A5\uFF1A{name}",
    noticeUploadFailed: "\u4E0A\u4F20\u5230\u670D\u52A1\u5668\u5931\u8D25\uFF1A{err}",
    noticeCopiedRaw: "\u{1F4CE} \u5DF2\u590D\u5236\u539F\u59CB\u94FE\u63A5: {name}",
    noticeCopiedWebp: "\u26A1 \u5DF2\u590D\u5236 WebP \u4F18\u5316\u94FE\u63A5: {name}",
    remoteFileNotFound: "\u627E\u4E0D\u5230\u8FD9\u4E2A\u670D\u52A1\u5668\u6587\u4EF6\uFF0C\u8BF7\u5237\u65B0\u540E\u91CD\u8BD5",
    noticeExclAdded: '\u{1F6E1}\uFE0F \u5DF2\u5C06\u76EE\u5F55 "{path}" \u52A0\u5165\u626B\u63CF\u6392\u9664\u540D\u5355',
    noticeExclRemoved: '\u{1F513} \u5DF2\u5C06\u76EE\u5F55 "{path}" \u4ECE\u626B\u63CF\u6392\u9664\u540D\u5355\u79FB\u9664',
    noticeOpenMdFirst: "\u8BF7\u5148\u5728\u7F16\u8F91\u5668\u4E2D\u6253\u5F00\u4E00\u7BC7\u7B14\u8BB0\uFF08Markdown\u3001Canvas \u6216 Excalidraw\uFF09",
    noticeNoRemoteInActive: "\u5F53\u524D\u7B14\u8BB0\u4E2D\u6CA1\u6709\u670D\u52A1\u5668\u6587\u4EF6\u94FE\u63A5",
    noticeNoLocalInActive: "\u5F53\u524D\u7B14\u8BB0\u4E2D\u672A\u627E\u5230\u672C\u5730\u9644\u4EF6\u5F15\u7528",
    noticeAstroCopied: "\u2705 \u5DF2\u5C06\u5305\u542B\u516C\u5F00 WebP \u94FE\u63A5\u7684\u7B14\u8BB0\u5185\u5BB9\u590D\u5236\u81F3\u526A\u8D34\u677F\uFF01",
    // 设置面板标签
    settingsTitle: "File Master \u8BBE\u7F6E",
    settingsBack: "\u8FD4\u56DE\u8BBE\u7F6E\u9996\u9875",
    settingsCoreGroup: "\u6838\u5FC3\u914D\u7F6E",
    settingsPreferencesGroup: "\u504F\u597D\u4E0E\u4FDD\u62A4",
    settingsToolsGroup: "\u5DE5\u4F5C\u53F0\u4E0E\u65E5\u5FD7",
    settingsInfoGroup: "\u5173\u4E8E",
    tabGeneral: "\u5E38\u89C4\u4E0E\u754C\u9762",
    tabGeneralDesc: "\u5207\u6362\u754C\u9762\u8BED\u8A00\u4E0E\u5DE6\u4FA7\u8FB9\u680F\u5FEB\u6377\u5165\u53E3",
    tabServer: "\u670D\u52A1\u5668\u8FDE\u63A5",
    tabServerDesc: "\u914D\u7F6E\u670D\u52A1\u5730\u5740\u3001API \u4EE4\u724C\u5E76\u6D4B\u8BD5\u8FDE\u901A\u6027",
    serverStatusOff: "\u672A\u5F00\u542F",
    tabUpload: "\u4E0A\u4F20\u4E0E\u94FE\u63A5",
    tabUploadDesc: "\u63A7\u5236\u526A\u8D34\u677F\u6355\u83B7\u3001\u4FDD\u5B58\u4F4D\u7F6E\u3001WebP \u94FE\u63A5\u4E0E\u547D\u540D\u89C4\u5219",
    tabExemptions: "\u6392\u9664\u4E0E\u4FDD\u62A4",
    tabExemptionsDesc: "\u8BBE\u7F6E\u626B\u63CF\u6392\u9664\u76EE\u5F55\u4E0E\u670D\u52A1\u7AEF\u9632\u8BEF\u5220\u4FDD\u62A4",
    uploadGroupCapture: "\u6355\u83B7\u4E0E\u5B58\u50A8",
    uploadGroupLinks: "\u94FE\u63A5\u4E0E\u683C\u5F0F",
    uploadGroupNaming: "\u6587\u4EF6\u547D\u540D",
    // 常规与语言
    langName: "\u754C\u9762\u8BED\u8A00",
    langDesc: "\u8BBE\u7F6E File Master \u7684\u754C\u9762\u8BED\u8A00",
    langAuto: "\u8DDF\u968F Obsidian",
    sidebarBtnName: "\u663E\u793A\u5DE5\u5177\u680F\u6309\u94AE",
    sidebarBtnDesc: "\u5728 Obsidian \u5DE6\u4FA7\u5DE5\u5177\u680F\u663E\u793A File Master \u6309\u94AE",
    clipboardMonitorName: "\u5904\u7406\u7C98\u8D34\u4E0E\u62D6\u5165\u7684\u9644\u4EF6",
    clipboardMonitorDesc: "\u6309\u9644\u4EF6\u4FDD\u5B58\u4F4D\u7F6E\u5904\u7406\u7C98\u8D34\u6216\u62D6\u5165\u7684\u6587\u4EF6",
    // 服务端连接
    enableRemoteServerName: "\u8FDE\u63A5\u670D\u52A1\u5668",
    enableRemoteServerDesc: "\u542F\u7528\u670D\u52A1\u5668\u4E0A\u4F20\u4E0E\u6587\u4EF6\u6D4F\u89C8",
    serverVerifiedBadge: "\u5DF2\u8FDE\u63A5",
    serverUnverifiedBadge: "\u5F85\u6D4B\u8BD5",
    serverDisabledHint: "\u670D\u52A1\u5668\u8FDE\u63A5\u5DF2\u5173\u95ED\u3002\u5F53\u524D\u53EA\u80FD\u4F7F\u7528\u77E5\u8BC6\u5E93\u4E2D\u7684\u672C\u5730\u6587\u4EF6\u529F\u80FD\u3002",
    serverUnverifiedHint: "\u8BF7\u5148\u6D4B\u8BD5\u670D\u52A1\u5668\u8FDE\u63A5\u3002\u8FDE\u63A5\u6210\u529F\u540E\u624D\u80FD\u4F7F\u7528\u670D\u52A1\u5668\u6587\u4EF6\u529F\u80FD\u3002",
    serverUrlName: "\u670D\u52A1\u5668\u5730\u5740",
    serverUrlDesc: "\u4F8B\u5982 https://files.example.com \u6216 http://192.168.1.100:3210",
    insecureHttpHint: "\u26A0\uFE0F \u5F53\u524D\u4F7F\u7528\u975E\u672C\u5730 HTTP \u5730\u5740\uFF0CAPI \u4EE4\u724C\u5C06\u4EE5\u660E\u6587\u4F20\u8F93\uFF1B\u516C\u7F51\u73AF\u5883\u5EFA\u8BAE\u4F7F\u7528 HTTPS\u3002\u6B64\u5916\u4EE4\u724C\u4FDD\u5B58\u5728\u63D2\u4EF6\u76EE\u5F55 data.json \u4E2D\uFF0C\u4F7F\u7528 Git \u6216\u7B2C\u4E09\u65B9\u540C\u6B65\u65F6\u5EFA\u8BAE\u6392\u9664\u8BE5\u6587\u4EF6\u3002",
    apiTokenName: "API \u4EE4\u724C",
    apiTokenDesc: "\u4ECE\u670D\u52A1\u7AEF\u7684\u201C\u7AD9\u70B9\u8BBE\u7F6E\u201D\u4E2D\u590D\u5236\u4E0A\u4F20 API \u4EE4\u724C",
    showToken: "\u663E\u793A\u4EE4\u724C",
    hideToken: "\u9690\u85CF\u4EE4\u724C",
    btnTestConn: "\u6D4B\u8BD5\u8FDE\u63A5",
    testConnSuccess: "\u8FDE\u63A5\u6210\u529F\u3002\u670D\u52A1\u5668{ver}\u4E0A\u6709 {count} \u4E2A\u6587\u4EF6\u3002",
    testConnFail: "\u274C \u8FDE\u63A5\u5931\u8D25\uFF1A{err}",
    compatWarn: "\u26A0\uFE0F \u517C\u5BB9\u6027\u8B66\u544A\uFF1A\u670D\u52A1\u7AEF\u8981\u6C42\u63D2\u4EF6\u7248\u672C >= v{minVer}\uFF08\u5F53\u524D: v{currentVer}\uFF09\uFF0C\u8BF7\u66F4\u65B0\u63D2\u4EF6\u3002",
    compatWarnServer: "\u26A0\uFE0F \u670D\u52A1\u7AEF\u7248\u672C\u8FC7\u65E7\u8B66\u544A\uFF1A\u5F53\u524D\u670D\u52A1\u7AEF\u4E3A v{serverVer}\uFF0C\u672C\u63D2\u4EF6\u63A8\u8350 >= v{minServerVer}\uFF0C\u90E8\u5206\u65B0\u7279\u6027\u53EF\u80FD\u53D7\u9650\u3002",
    compatStatusChecking: "\u6B63\u5728\u68C0\u67E5\u8FDE\u63A5\u548C\u7248\u672C...",
    compatStatusOk: "\u5DF2\u8FDE\u63A5 \xB7 \u670D\u52A1\u5668 v{serverVer} \xB7 {count} \u4E2A\u6587\u4EF6",
    compatStatusServerOld: "\u670D\u52A1\u5668\u7248\u672C\u8F83\u65E7\uFF1Av{serverVer}\uFF1B\u63D2\u4EF6\u9700\u8981 v{minServerVer} \u6216\u66F4\u65B0\u7248\u672C\u3002\u8BF7\u5728\u670D\u52A1\u5668\u63A7\u5236\u53F0\u66F4\u65B0\u3002",
    compatStatusPluginOld: "\u63D2\u4EF6 v{currentVer} \u9700\u8981\u66F4\u65B0\uFF0C\u8BF7\u5B89\u88C5 v{minPluginVer} \u6216\u66F4\u65B0\u7248\u672C\u3002",
    compatStatusApiIncompatible: "\u670D\u52A1\u7AEF API \u534F\u8BAE\u7248\u672C\u4E0D\u517C\u5BB9\uFF08\u670D\u52A1\u7AEF v{apiVer}\uFF0C\u63D2\u4EF6\u4EC5\u652F\u6301 v{supportedVer}\uFF09\uFF0C\u8BF7\u540C\u6B65\u5347\u7EA7\u63D2\u4EF6\u6216\u670D\u52A1\u7AEF\u3002",
    compatStatusAuthFail: "\u4EE4\u724C\u65E0\u6548\uFF0C\u8BF7\u4ECE\u670D\u52A1\u7AEF\u91CD\u65B0\u590D\u5236\u5E76\u6D4B\u8BD5\u8FDE\u63A5\u3002",
    compatStatusTokenMissing: "\u8BF7\u5148\u586B\u5199\u670D\u52A1\u7AEF\u7684\u4E0A\u4F20 API \u4EE4\u724C\u3002",
    compatStatusServerError: "\u670D\u52A1\u5668\u54CD\u5E94\u5F02\u5E38\uFF08{code}\uFF09\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",
    compatStatusOffline: "\u65E0\u6CD5\u8FDE\u63A5\uFF0C\u8BF7\u68C0\u67E5\u5730\u5740\u548C\u7F51\u7EDC\u3002{err}",
    // 上传与链接
    saveLocationName: "\u9644\u4EF6\u4FDD\u5B58\u4F4D\u7F6E",
    saveLocationDesc: "\u9009\u62E9\u7C98\u8D34\u6216\u62D6\u5165\u9644\u4EF6\u65F6\u7684\u4FDD\u5B58\u65B9\u5F0F\u3002\u670D\u52A1\u5668\u79BB\u7EBF\u65F6\u4FDD\u5B58\u5230\u672C\u5730\u3002",
    defaultSaveLocationName: "\u8BE2\u95EE\u65F6\u9ED8\u8BA4\u9009\u4E2D",
    defaultSaveLocationDesc: "\u63D2\u5165\u9644\u4EF6\u5F39\u7A97\u4E2D\u9ED8\u8BA4\u9009\u4E2D\u7684\u5B58\u50A8\u76EE\u6807",
    optSaveAsk: "\u6BCF\u6B21\u8BE2\u95EE",
    optSaveRemote: "\u4E0A\u4F20\u5230\u670D\u52A1\u5668",
    optSaveLocal: "\u4FDD\u5B58\u5230\u77E5\u8BC6\u5E93",
    insertOptimizedName: "\u4E0A\u4F20\u540E\u63D2\u5165 WebP \u94FE\u63A5",
    insertOptimizedDesc: "\u5F00\u542F\u540E\u63D2\u5165 WebP \u94FE\u63A5\uFF1B\u5173\u95ED\u540E\u63D2\u5165\u539F\u6587\u4EF6\u94FE\u63A5",
    namingStrategyName: "\u9644\u4EF6\u547D\u540D\u89C4\u5219",
    namingStrategyDesc: "\u8BBE\u7F6E\u9644\u4EF6\u7684\u9ED8\u8BA4\u6587\u4EF6\u540D\uFF0C\u4FDD\u5B58\u524D\u4ECD\u53EF\u4FEE\u6539\u3002",
    optNamingKeep: "\u4FDD\u7559\u539F\u540D",
    optNamingRule: "\u6309\u89C4\u5219\u547D\u540D",
    namingPatternName: "\u547D\u540D\u6A21\u677F",
    namingPatternDesc: "\u652F\u6301\u53D8\u91CF\uFF1A{note} \u7B14\u8BB0\u6807\u9898, {origin} \u539F\u540D, {date} \u5E74\u6708\u65E5, {time} \u65F6\u5206\u79D2, {timestamp} \u65F6\u95F4\u6233, {rand:4} \u968F\u673A\u5B57\u7B26, {hash:8} \u54C8\u5E0C",
    uploadNonImageName: "\u5904\u7406\u975E\u56FE\u7247\u9644\u4EF6",
    uploadNonImageDesc: "\u5F00\u542F\u540E\uFF0C\u97F3\u89C6\u9891\u3001PDF \u7B49\u5E38\u89C1\u9644\u4EF6\u4E5F\u5C06\u652F\u6301\u672C\u5730\u4FDD\u5B58\u6216\u4E91\u7AEF\u8FC1\u79FB",
    destFixedLocalHint: "\u{1F4CC} \u5DF2\u6309\u8BBE\u7F6E\u56FA\u5B9A\u4FDD\u5B58\u81F3\u672C\u5730\u77E5\u8BC6\u5E93",
    destFixedRemoteHint: "\u{1F4CC} \u5DF2\u6309\u8BBE\u7F6E\u56FA\u5B9A\u4E0A\u4F20\u81F3\u670D\u52A1\u5668",
    destFixedRemoteFallbackHint: "\u26A0\uFE0F \u9884\u8BBE\u4E3A\u4E0A\u4F20\u81F3\u670D\u52A1\u5668\uFF0C\u4F46\u5F53\u524D\u670D\u52A1\u5668\u672A\u8FDE\u63A5\uFF0C\u5DF2\u81EA\u52A8\u5207\u6362\u4E3A\u4FDD\u5B58\u5230\u672C\u5730",
    tagLocked: "\u5DF2\u4FDD\u62A4",
    remoteServerRequiredNotice: "\u8BF7\u5148\u5728\u8BBE\u7F6E\u4E2D\u914D\u7F6E\u5E76\u8FDE\u63A5\u6709\u6548\u7684\u670D\u52A1\u5668",
    // 保护与规则
    excludedFoldersName: "\u4E0D\u626B\u63CF\u7684\u76EE\u5F55",
    excludedFoldersDesc: "\u4EE5\u9017\u53F7\u5206\u9694\u7684\u76EE\u5F55\u76F8\u5BF9\u8DEF\u5F84\uFF08\u5982 templates, protected\uFF09\u3002\u4E5F\u53EF\u76F4\u63A5\u5728\u6587\u4EF6\u6811\u53F3\u952E\u76EE\u5F55\u6DFB\u52A0\u6392\u9664",
    excludeLockedRemoteName: "\u8DF3\u8FC7\u53D7\u4FDD\u62A4\u7684\u670D\u52A1\u5668\u6587\u4EF6",
    excludeLockedRemoteDesc: "\u67E5\u627E\u672A\u5F15\u7528\u6587\u4EF6\u548C\u91CD\u590D\u6587\u4EF6\u65F6\uFF0C\u8DF3\u8FC7\u5F00\u542F\u9632\u5220\u9664\u4FDD\u62A4\u7684\u670D\u52A1\u5668\u6587\u4EF6",
    openHubName: "\u6253\u5F00 File Master \u5DE5\u4F5C\u53F0",
    openHubDesc: "\u68C0\u67E5\u94FE\u63A5\u3001\u6574\u7406\u6587\u4EF6\u5E76\u67E5\u770B\u77E5\u8BC6\u5E93\u6982\u89C8",
    btnOpenHub: "\u6253\u5F00 File Master",
    // 底部信息栏
    aboutTitle: "\u5173\u4E8E File Master",
    aboutDesc: "\u5728 Obsidian \u4E2D\u7BA1\u7406\u9644\u4EF6\u548C\u94FE\u63A5\uFF0C\u5E76\u901A\u8FC7\u81EA\u5EFA\u670D\u52A1\u5668\u5B58\u50A8\u4E0E\u5206\u4EAB\u6587\u4EF6\u3002",
    aboutAuthor: "\u63D2\u4EF6\u4F5C\u8005",
    aboutRepo: "\u5F00\u6E90\u4ED3\u5E93",
    aboutFeedback: "\u95EE\u9898\u53CD\u9988",
    aboutFeedbackLink: "\u6253\u5F00 GitHub Issues",
    aboutChangelog: "\u66F4\u65B0\u65E5\u5FD7",
    aboutServerCompat: "\u670D\u52A1\u7AEF\u517C\u5BB9\u8981\u6C42",
    aboutPluginVersion: "\u63D2\u4EF6\u7248\u672C",
    aboutServerVersion: "\u670D\u52A1\u7248\u672C",
    aboutLicense: "\u5F00\u6E90\u534F\u8BAE",
    aboutServerStatus: "\u5173\u8054\u670D\u52A1\u7AEF\u72B6\u6001",
    aboutServerOffline: "\u672A\u8FDE\u63A5",
    // 右键上下文菜单
    menuMigrateFolder: "\u{1F4C1} File Master\uFF1A\u6279\u91CF\u4E0A\u4F20\u6B64\u76EE\u5F55\u7684\u9644\u4EF6...",
    menuRemoveExclusion: "\u{1F4C1} File Master\uFF1A\u4E0D\u518D\u8DF3\u8FC7\u6B64\u76EE\u5F55",
    menuAddExclusion: "\u{1F4C1} File Master\uFF1A\u626B\u63CF\u65F6\u8DF3\u8FC7\u6B64\u76EE\u5F55",
    menuUploadCloud: "\u{1F4C1} File Master\uFF1A\u4E0A\u4F20\u5230\u670D\u52A1\u5668\u5E76\u66F4\u65B0\u94FE\u63A5",
    menuUploadProtected: "\u{1F4C1} File Master\uFF1A\u4E0A\u4F20\u5230\u670D\u52A1\u5668\u4FDD\u62A4\u76EE\u5F55",
    menuCopyRaw: "\u{1F4C1} File Master\uFF1A\u590D\u5236\u539F\u6587\u4EF6\u94FE\u63A5\uFF08{name}\uFF09",
    menuCopyWebp: "\u{1F4C1} File Master\uFF1A\u590D\u5236 WebP \u94FE\u63A5",
    menuDownloadToVault: "\u{1F4C1} File Master\uFF1A\u4E0B\u8F7D\u5230\u77E5\u8BC6\u5E93\u5E76\u66F4\u65B0\u94FE\u63A5\uFF08{name}\uFF09",
    menuLockRemote: "\u{1F4C1} File Master\uFF1A\u5F00\u542F\u9632\u5220\u9664\u4FDD\u62A4\uFF08{name}\uFF09",
    menuActiveNoteGroup: "\u{1F4C1} File Master\uFF1A\u5F53\u524D\u7B14\u8BB0\u9644\u4EF6",
    menuActiveNoteMigrate: "\u{1F4C1} File Master\uFF1A\u4E0A\u4F20\u5F53\u524D\u7B14\u8BB0\u7684\u9644\u4EF6",
    menuActiveNoteDownload: "\u{1F4C1} File Master\uFF1A\u4E0B\u8F7D\u5F53\u524D\u7B14\u8BB0\u7684\u670D\u52A1\u5668\u9644\u4EF6",
    menuActiveNoteAstro: "\u{1F4C1} File Master\uFF1A\u590D\u5236\u5F53\u524D\u7B14\u8BB0\u5E76\u4F7F\u7528 WebP \u94FE\u63A5",
    menuActiveNoteRefreshCache: "\u{1F4C1} File Master\uFF1A\u5237\u65B0\u672C\u5730\u56FE\u7247\u7F13\u5B58",
    menuSubMigrate: "\u4E0A\u4F20\u5F53\u524D\u7B14\u8BB0\u7684\u9644\u4EF6",
    menuSubDownload: "\u4E0B\u8F7D\u5F53\u524D\u7B14\u8BB0\u7684\u670D\u52A1\u5668\u9644\u4EF6",
    menuSubAstro: "\u590D\u5236\u5F53\u524D\u7B14\u8BB0\u5E76\u4F7F\u7528 WebP \u94FE\u63A5",
    menuSubRefreshCache: "\u5237\u65B0\u672C\u5730\u56FE\u7247\u7F13\u5B58",
    // 命令面板命令
    cmdOpenHub: "\u6253\u5F00 File Master",
    cmdScanHealth: "\u68C0\u67E5\u5931\u6548\u94FE\u63A5",
    cmdScanOrphan: "\u67E5\u627E\u672A\u5F15\u7528\u6587\u4EF6",
    cmdScanDuplicate: "\u67E5\u627E\u91CD\u590D\u6587\u4EF6",
    cmdBatchMigrate: "\u6279\u91CF\u4E0A\u4F20\u9644\u4EF6",
    cmdVaultAnalytics: "\u4ED3\u5E93\u6982\u89C8",
    cmdMigrateActiveNote: "\u4E0A\u4F20\u5F53\u524D\u7B14\u8BB0\u7684\u9644\u4EF6",
    cmdDownloadActiveNote: "\u4E0B\u8F7D\u5F53\u524D\u7B14\u8BB0\u7684\u670D\u52A1\u5668\u9644\u4EF6",
    cmdCopyAstroLinks: "\u590D\u5236\u5F53\u524D\u7B14\u8BB0\u5168\u6587\uFF08\u66FF\u6362\u4E3A WebP \u94FE\u63A5\uFF09",
    cmdRemoteGallery: "\u6D4F\u89C8\u670D\u52A1\u5668\u6587\u4EF6",
    cmdRemoteGalleryView: "\u5728\u4FA7\u680F\u6D4F\u89C8\u670D\u52A1\u5668\u6587\u4EF6",
    // 全局通知与操作提示
    scanPreparing: "\u23F3 \u6B63\u5728\u51C6\u5907\u626B\u63CF...",
    noticeProtectedRemote: "\u5DF2\u4E3A\u670D\u52A1\u5668\u6587\u4EF6\u5F00\u542F\u9632\u5220\u9664\u4FDD\u62A4\uFF1A{name}",
    noticeLockFailed: "\u274C \u9501\u5B9A\u5931\u8D25\uFF1A{err}",
    noticeSaveCancelled: "\u5DF2\u53D6\u6D88\u4FDD\u5B58\u9644\u4EF6",
    noticeRemoteUnreachable: "\u65E0\u6CD5\u8FDE\u63A5\u670D\u52A1\u5668\uFF08{err}\uFF09\uFF0C\u4EC5\u663E\u793A\u77E5\u8BC6\u5E93\u4E2D\u7684\u672A\u5F15\u7528\u6587\u4EF6\u3002",
    noticeReportGenerated: "\u{1F4C4} \u5DF2\u5728\u77E5\u8BC6\u5E93\u6839\u76EE\u5F55\u751F\u6210\u62A5\u544A\uFF1A{path}",
    noticeRemoteDeleteFailed: "\u274C \u5220\u9664\u8FDC\u7A0B\u6587\u4EF6\u5931\u8D25\uFF08{name}\uFF09\uFF1A{err}",
    noticeCleanupComplete: "\u5DF2\u5904\u7406\u6587\u4EF6\uFF1A\u77E5\u8BC6\u5E93 {local} \u4E2A\uFF0C\u670D\u52A1\u5668 {remote} \u4E2A\u3002",
    noticeCannotOpenFile: "\u65E0\u6CD5\u6253\u5F00\u6307\u5B9A\u6587\u4EF6\uFF1A{path}",
    noticeUploadingFile: "\u6B63\u5728\u4E0A\u4F20\u201C{name}\u201D...",
    noticeMigrateSuccess: "\u5DF2\u4E0A\u4F20\u201C{name}\u201D\u5230\u670D\u52A1\u5668{protected}\uFF0C\u5E76\u66F4\u65B0 {docs} \u7BC7\u7B14\u8BB0\u4E2D\u7684\u94FE\u63A5\u3002",
    noticeMigrateFailed: "\u274C \u8FC1\u79FB\u5931\u8D25\uFF08{name}\uFF09\uFF1A{err}",
    noticeDownloadingFile: '\u23F3 \u6B63\u5728\u4E0B\u8F7D\u8FDC\u7A0B\u9644\u4EF6 "{name}" \u56DE\u672C\u5730...',
    noticeDownloadedToVault: "\u5DF2\u5C06\u201C{name}\u201D\u4FDD\u5B58\u5230\u77E5\u8BC6\u5E93\uFF08{path}\uFF09\uFF0C\u5E76\u66F4\u65B0 {docs} \u7BC7\u7B14\u8BB0\u4E2D\u7684\u94FE\u63A5\u3002",
    noticeDownloadFailed: "\u274C \u4E0B\u8F7D\u81F3\u672C\u5730\u5931\u8D25\uFF1A{err}",
    noticeDownloadedBatch: "\u5DF2\u4E0B\u8F7D {count} \u4E2A\u670D\u52A1\u5668\u6587\u4EF6\u5230\u77E5\u8BC6\u5E93\uFF0C\u5E76\u66F4\u65B0\u7B14\u8BB0\u94FE\u63A5\u3002",
    noticeBatchMigrateSuccess: "\u5DF2\u4E0A\u4F20 {count} \u4E2A\u6587\u4EF6\uFF0C\u66F4\u65B0 {docs} \u7BC7\u7B14\u8BB0{trashed}\u3002",
    noticeBatchMigrateTrashedPart: "\uFF0C\u5C06 {trashed} \u4E2A\u672C\u5730\u6587\u4EF6\u79FB\u5165\u56DE\u6536\u7AD9",
    noticeNoteMigrateSuccess: "\u5DF2\u4E0A\u4F20\u5F53\u524D\u7B14\u8BB0\u4E2D\u7684 {count} \u4E2A\u9644\u4EF6\uFF0C\u5E76\u66F4\u65B0\u94FE\u63A5\u3002",
    noticeDedupSafetyWarning: "\u5DF2\u66F4\u65B0 {modified} \u7BC7\u7B14\u8BB0\uFF1B\u5904\u7406\u77E5\u8BC6\u5E93\u6587\u4EF6 {local} \u4E2A\u3001\u670D\u52A1\u5668\u6587\u4EF6 {remote} \u4E2A\u3002\u4ECD\u88AB\u5F15\u7528\u7684 {skipped} \u4E2A\u6587\u4EF6\u5DF2\u4FDD\u7559\u3002",
    noticeDedupSuccess: "\u5DF2\u66F4\u65B0 {modified} \u7BC7\u7B14\u8BB0\uFF1B\u5904\u7406\u77E5\u8BC6\u5E93\u6587\u4EF6 {local} \u4E2A\u3001\u670D\u52A1\u5668\u6587\u4EF6 {remote} \u4E2A\u3002",
    previewTitle: "\u6587\u4EF6\u9884\u89C8\uFF1A{name}",
    previewTitleLabel: "\u6587\u4EF6\u9884\u89C8",
    previewFilenameLabel: "\u6587\u4EF6\u540D",
    previewRename: "\u91CD\u547D\u540D",
    previewLinksTitle: "\u590D\u5236\u94FE\u63A5",
    previewSourceLocal: "\u672C\u5730\u77E5\u8BC6\u5E93",
    previewSourceRemote: "\u670D\u52A1\u5668",
    previewMeta: "{source} \xB7 \u8DEF\u5F84\uFF1A{path} \xB7 \u5927\u5C0F\uFF1A{size}",
    previewPathLabel: "\u8DEF\u5F84",
    previewSizeLabel: "\u6587\u4EF6\u5927\u5C0F",
    previewCopyMarkdown: "\u590D\u5236 Markdown",
    previewCopyUrl: "\u590D\u5236\u6587\u4EF6\u94FE\u63A5",
    previewInsert: "\u63D2\u5165\u5F53\u524D\u7B14\u8BB0",
    previewProtected: "\u5DF2\u5F00\u542F\u9632\u5220\u9664\u4FDD\u62A4",
    previewUnprotected: "\u5DF2\u89E3\u9664\u9632\u5220\u9664\u4FDD\u62A4",
    previewLockFailed: "\u4FEE\u6539\u4FDD\u62A4\u72B6\u6001\u5931\u8D25\uFF1A{err}",
    previewDeleteFailed: "\u79FB\u52A8\u6587\u4EF6\u5931\u8D25\uFF1A{err}",
    previewOpenBrowser: "\u5728\u6D4F\u89C8\u5668\u4E2D\u6253\u5F00",
    previewNonImageTip: "\u8FD9\u662F .{ext} \u6587\u4EF6\u3002\u53EF\u5728 Obsidian \u6216\u6D4F\u89C8\u5668\u4E2D\u6253\u5F00\u3002",
    btnOpenInObsidian: "\u{1F4C2} \u5728 Obsidian \u4E2D\u6253\u5F00",
    btnOpenRawInBrowser: "\u{1F310} \u5728\u6D4F\u89C8\u5668\u4E2D\u67E5\u770B\u539F\u56FE",
    noteRefsTitle: '\u{1F517} \u5F15\u7528 "{name}" \u7684\u7B14\u8BB0 ({count})',
    noteRefsNone: "\u5F53\u524D\u6CA1\u6709\u4EFB\u4F55\u7B14\u8BB0\u6216\u767D\u677F\u5F15\u7528\u6B64\u6587\u4EF6\u3002",
    notePreviewHint: "\u60AC\u6D6E\u5728\u7B14\u8BB0\u540D\u6216\u9884\u89C8\u6309\u94AE\u4E0A\u53EF\u9884\u89C8\u5185\u5BB9\u3002",
    btnOpenNote: "\u6253\u5F00\u7B14\u8BB0",
    btnPreview: "\u9884\u89C8",
    noteRefsNotFound: "\u672A\u627E\u5230\u7B14\u8BB0\uFF1A{path}",
    thumbEnlargeTooltip: "\u70B9\u51FB\u653E\u5927\u9884\u89C8",
    thumbDetailsTooltip: "\u67E5\u770B\u6587\u4EF6\u8BE6\u60C5",
    orphanSelectRequired: "\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u4E2A\u5F85\u6E05\u7406\u7684\u6587\u4EF6\u3002",
    dupSelectTypeRequired: "\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u79CD\u67E5\u91CD\u6587\u4EF6\u7C7B\u578B\u3002",
    btnConfirm: "\u786E\u8BA4",
    noticeInstantUpload: "\u5185\u5BB9\u76F8\u540C\uFF0C\u5DF2\u590D\u7528\u670D\u52A1\u5668\u6587\u4EF6\uFF0C\u5DF2\u590D\u7528\u73B0\u6709\u94FE\u63A5\u3002",
    // 素材处理进度与结果弹窗
    destProcessingTitle: "\u6B63\u5728\u5904\u7406\u9644\u4EF6...",
    destProbeChecking: "\u6B63\u5728\u68C0\u67E5\u670D\u52A1\u5668\u4E0A\u662F\u5426\u5DF2\u6709\u76F8\u540C\u6587\u4EF6...",
    destUploadingRemote: "\u6B63\u5728\u4E0A\u4F20\u5230\u670D\u52A1\u5668...",
    destSavingLocal: "\u6B63\u5728\u4FDD\u5B58\u81F3\u672C\u5730\u77E5\u8BC6\u5E93...",
    destResultTitle: "\u9644\u4EF6\u5DF2\u5904\u7406",
    uploadReusedBadge: "\u5DF2\u4F7F\u7528\u670D\u52A1\u5668\u6587\u4EF6",
    uploadReusedDesc: "\u5DF2\u4F7F\u7528\u670D\u52A1\u5668\u7248\u672C\u66FF\u4EE3\u5F53\u524D\u6587\u4EF6\uFF0C\u5E76\u751F\u6210\u5176\u94FE\u63A5\u3002",
    destInstantBadge: "\u5185\u5BB9\u76F8\u540C\uFF0C\u5DF2\u590D\u7528\u670D\u52A1\u5668\u6587\u4EF6",
    destInstantDesc: "\u5DF2\u590D\u7528\u670D\u52A1\u5668\u4E0A\u7684\u6587\u4EF6\uFF0C\u65E0\u9700\u91CD\u65B0\u4E0A\u4F20\u6587\u4EF6\u5185\u5BB9\u3002",
    destSuccessBadge: "\u5DF2\u4E0A\u4F20\u5230\u670D\u52A1\u5668",
    destLocalBadge: "\u5DF2\u4FDD\u5B58\u5230\u77E5\u8BC6\u5E93",
    destInsertedNotice: "\u2705 \u5DF2\u81EA\u52A8\u63D2\u5165\u5F53\u524D\u7B14\u8BB0\u5149\u6807\u5904",
    destLabelRawUrl: "\u539F\u6587\u4EF6\u94FE\u63A5\uFF1A",
    destLabelPubUrl: "WebP \u94FE\u63A5\uFF1A",
    destLabelLocalPath: "\u672C\u5730\u77E5\u8BC6\u5E93\u5B58\u50A8\u8DEF\u5F84:",
    destLabelMarkdown: "\u63D2\u5165\u7684 Markdown \u5F15\u7528\u8BED\u6CD5:",
    destBtnCopy: "\u590D\u5236",
    destBtnCopied: "\u5DF2\u590D\u5236\uFF01",
    destBtnDone: "\u5B8C\u6210",
    destProcessingError: "\u274C \u5904\u7406\u5931\u8D25\uFF1A{err}",
    // 向导完成结果与当前笔记窗口
    transferUploaded: "\u6210\u529F\u4E0A\u4F20 {count} \u4E2A\u9644\u4EF6",
    transferDownloaded: "\u6210\u529F\u4E0B\u8F7D {count} \u4E2A\u9644\u4EF6",
    scanChooseScopeAgain: "\u91CD\u65B0\u9009\u62E9\u8303\u56F4",
    batchResultErrorTitle: "\u4E0A\u4F20\u5931\u8D25",
    batchResultListTitle: "\u5DF2\u8FC1\u79FB\u9644\u4EF6\u5217\u8868 ({count})",
    batchFailuresTitle: "\u4E0A\u4F20\u5931\u8D25\u9879 ({count})",
    batchExportReport: "\u{1F4C4} \u5BFC\u51FA\u8FC1\u79FB\u62A5\u544A\u5230\u6839\u76EE\u5F55",
    batchOpenReport: "\u{1F4C2} \u6253\u5F00\u62A5\u544A",
    batchReportExported: "\u2705 \u62A5\u544A\u5DF2\u751F\u6210",
    dupResultTitle: "\u91CD\u590D\u6587\u4EF6\u5DF2\u5408\u5E76",
    dupResultDesc: "\u5DF2\u66F4\u65B0 {modified} \u7BC7\u7B14\u8BB0\uFF0C\u5904\u7406\u77E5\u8BC6\u5E93\u6587\u4EF6 {local} \u4E2A\u3001\u670D\u52A1\u5668\u6587\u4EF6 {remote} \u4E2A{skipped}\u3002",
    dupResultSkipped: "\uFF1B\u53E6\u6709 {count} \u4E2A\u4ECD\u88AB\u5F15\u7528\u7684\u6587\u4EF6\u5DF2\u4FDD\u7559",
    orphanResultTitle: "\u672A\u5F15\u7528\u6587\u4EF6\u5DF2\u5904\u7406",
    orphanResultDesc: "\u5DF2\u5904\u7406 {count} \u4E2A\u6587\u4EF6\uFF1A\u77E5\u8BC6\u5E93 {local} \u4E2A\uFF0C\u670D\u52A1\u5668 {remote} \u4E2A\u3002",
    activeNoteModalTitle: "\u5F53\u524D\u7B14\u8BB0",
    activeNoteMigrateTitle: "\u4E0A\u4F20\u5F53\u524D\u7B14\u8BB0\u7684\u9644\u4EF6",
    activeNoteDownloadTitle: "\u4E0B\u8F7D\u5F53\u524D\u7B14\u8BB0\u7684\u670D\u52A1\u5668\u9644\u4EF6",
    activeNoteStep1Desc: "\u9009\u62E9\u8981\u4E0A\u4F20\u7684\u9644\u4EF6\uFF08{count}\uFF09",
    activeNoteBtnLockOff: "\u9632\u5220\u9664\u4FDD\u62A4",
    activeNoteBtnLockOn: "\u5DF2\u4FDD\u62A4",
    activeNoteLockExplain: "\u5DF2\u4FDD\u62A4\u7684\u6587\u4EF6\u4F1A\u5728\u6E05\u7406\u65F6\u81EA\u52A8\u8DF3\u8FC7\u3002",
    activeNoteDeleteLocalOpt: "\u4E0A\u4F20\u540E\u5220\u9664\u672C\u5730\u539F\u6587\u4EF6\uFF08\u79FB\u5165\u56DE\u6536\u7AD9\uFF09",
    activeNoteOnlyCurrentRef: "\u4EC5\u672C\u7BC7\u5F15\u7528",
    activeNoteInspectOtherRefs: "\u70B9\u51FB\u67E5\u770B\u540C\u6837\u5F15\u7528\u4E86\u6B64\u9644\u4EF6\u7684\u5176\u4ED6\u7B14\u8BB0",
    activeNoteSyncOtherUploadOpt: "\u540C\u6B65\u66F4\u65B0\u5176\u4ED6\u5F15\u7528\u4E86\u76F8\u540C\u9644\u4EF6\u7684\u7B14\u8BB0\u94FE\u63A5\uFF08\u5171\u6D89\u53CA {count} \u7BC7\u5176\u4ED6\u7B14\u8BB0\uFF09",
    activeNoteSyncOtherUploadHintOn: "\u2705 \u5DF2\u5F00\u542F\u540C\u6B65\u66F4\u65B0\uFF1A\u5176\u4ED6\u7B14\u8BB0\u4E2D\u5BF9\u8BE5\u9644\u4EF6\u7684\u5F15\u7528\u4E5F\u4F1A\u4E00\u5E76\u66F4\u65B0\u4E3A\u670D\u52A1\u5668\u94FE\u63A5\uFF0C\u5220\u9664\u672C\u5730\u539F\u6587\u4EF6\u4E0D\u4F1A\u4EA7\u751F\u4EFB\u4F55\u65AD\u94FE\u3002",
    activeNoteSyncOtherUploadHintOff: "\u{1F6E1}\uFE0F \u672A\u5F00\u542F\u540C\u6B65\u66F4\u65B0\uFF1A\u4EC5\u66F4\u65B0\u5F53\u524D\u7B14\u8BB0\u3002\u4E3A\u9632\u6B62\u5176\u4ED6\u7B14\u8BB0\u51FA\u73B0\u65AD\u94FE\uFF0C\u4ECD\u88AB\u5176\u4ED6\u7B14\u8BB0\u5F15\u7528\u7684\u672C\u5730\u539F\u6587\u4EF6\u5C06\u81EA\u52A8\u4FDD\u7559\u3001\u4E0D\u4F1A\u88AB\u5220\u9664\u3002",
    activeNoteSyncOtherDownloadOpt: "\u540C\u6B65\u5C06\u5176\u4ED6\u5F15\u7528\u4E86\u76F8\u540C\u670D\u52A1\u5668\u94FE\u63A5\u7684\u7B14\u8BB0\u4E5F\u66F4\u65B0\u4E3A\u672C\u5730\u94FE\u63A5\uFF08\u5171\u6D89\u53CA {count} \u7BC7\u5176\u4ED6\u7B14\u8BB0\uFF09",
    activeNoteSyncOtherDownloadHintOn: "\u2705 \u5DF2\u5F00\u542F\u540C\u6B65\u66F4\u65B0\uFF1A\u5176\u4ED6\u7B14\u8BB0\u4E2D\u76F8\u540C\u7684\u670D\u52A1\u5668\u94FE\u63A5\u4E5F\u4F1A\u4E00\u5E76\u66FF\u6362\u4E3A\u4E0B\u8F7D\u540E\u7684\u672C\u5730\u6587\u4EF6\u94FE\u63A5\u3002",
    activeNoteSyncOtherDownloadHintOff: "\u2139\uFE0F \u672A\u5F00\u542F\u540C\u6B65\u66F4\u65B0\uFF1A\u4EC5\u66FF\u6362\u5F53\u524D\u7B14\u8BB0\u4E2D\u7684\u94FE\u63A5\uFF0C\u5176\u4ED6\u7B14\u8BB0\u7EE7\u7EED\u4FDD\u7559\u539F\u6709\u7684\u670D\u52A1\u5668\u94FE\u63A5\u3002",
    activeNoteDownOtherRefsTitle: "\u{1F517} \u68C0\u6D4B\u5230\u6709\u9644\u4EF6\u540C\u65F6\u51FA\u73B0\u5728\u5176\u4ED6 {count} \u7BC7\u7B14\u8BB0\u4E2D",
    activeNoteDownOtherRefsDesc: "\u4EE5\u4E0B\u670D\u52A1\u5668\u9644\u4EF6\u5728\u77E5\u8BC6\u5E93\u7684\u5176\u4ED6\u7B14\u8BB0\u4E2D\u4E5F\u6709\u5F15\u7528\uFF0C\u8BF7\u786E\u8BA4\u4E0B\u8F7D\u9879\u53CA\u662F\u5426\u540C\u6B65\u66F4\u65B0\u5176\u4ED6\u7B14\u8BB0\u7684\u94FE\u63A5\uFF1A",
    activeNoteStartUpload: "\u5F00\u59CB\u4E0A\u4F20 ({count})",
    activeNoteStartDownload: "\u5F00\u59CB\u4E0B\u8F7D ({count})",
    activeNoteSelectRequired: "\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u4E2A\u8981\u5904\u7406\u7684\u9644\u4EF6",
    activeNoteFailedTitle: "\u26A0\uFE0F \u6709 {failed} \u4E2A\u9644\u4EF6\u4E0A\u4F20\u5931\u8D25",
    activeNoteDownFailedTitle: "\u26A0\uFE0F \u6709 {failed} \u4E2A\u9644\u4EF6\u4E0B\u8F7D\u5931\u8D25",
    activeNoteFailedTooLarge: "\u6587\u4EF6\u8FC7\u5927\uFF0C\u8D85\u8FC7\u670D\u52A1\u5668\u5355\u6587\u4EF6 100 MB \u9650\u5236",
    activeNoteFailedAuth: "API \u4EE4\u724C\u65E0\u6548\u6216\u672A\u6388\u6743\uFF0C\u8BF7\u68C0\u67E5\u670D\u52A1\u5668\u8FDE\u63A5\u8BBE\u7F6E",
    activeNoteFailedNotFound: "\u670D\u52A1\u5668\u4E0A\u672A\u627E\u5230\u8BE5\u6587\u4EF6 (404)",
    activeNoteFailedNetwork: "\u65E0\u6CD5\u8FDE\u63A5\u5230\u670D\u52A1\u5668\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u6216\u670D\u52A1\u5668\u72B6\u6001",
    activeNoteDownConflictTitle: "\u26A0\uFE0F \u68C0\u6D4B\u5230\u672C\u5730\u5DF2\u5B58\u5728 {count} \u4E2A\u91CD\u590D\u6216\u540C\u540D\u6587\u4EF6",
    activeNoteDownConflictDesc: "\u5DF2\u5BF9\u6BD4\u672C\u5730\u6587\u4EF6\u7684\u540D\u79F0\u548C\u5185\u5BB9\uFF0C\u8BF7\u9009\u62E9\u8981\u4E0B\u8F7D\u7684\u9644\u4EF6\u53CA\u540C\u540D\u6587\u4EF6\u5904\u7406\u65B9\u5F0F\uFF1A",
    activeNoteDownTagHashAndName: "\u540D\u79F0\u4E0E\u5185\u5BB9\u76F8\u540C",
    activeNoteDownTagHashOnly: "\u26A1 \u672C\u5730\u5DF2\u6709\u76F8\u540C\u5185\u5BB9\u6587\u4EF6 (SHA-256 \u4E00\u81F4)",
    activeNoteDownTagConflict: "\u26A0\uFE0F \u5DF2\u5B58\u5728\u540C\u540D\u6587\u4EF6\uFF08\u5185\u5BB9\u4E0D\u540C\uFF09",
    activeNoteDownTagReady: "\u2705 \u53EF\u76F4\u63A5\u4E0B\u8F7D",
    activeNoteDownTargetLabel: "\u76EE\u6807\u8DEF\u5F84\uFF1A{path}",
    activeNoteDownExistingMatchLabel: "\u5339\u914D\u672C\u5730\u6587\u4EF6\uFF1A{path}",
    activeNoteDownStrategyTitle: "\u91CD\u590D\u6216\u540C\u540D\u6587\u4EF6\u5904\u7406\u65B9\u5F0F",
    activeNoteDownOptReuse: "\u76F4\u63A5\u590D\u7528\u672C\u5730\u5DF2\u6709\u6587\u4EF6\uFF08\u4E0D\u91CD\u590D\u4E0B\u8F7D\uFF0C\u76F4\u63A5\u66F4\u65B0\u7B14\u8BB0\u94FE\u63A5\uFF09",
    uploadConflictTitle: "\u53D1\u73B0\u540C\u540D\u6587\u4EF6",
    uploadConflictDesc: "\u670D\u52A1\u5668\u4E2D\u5DF2\u6709\u300C{name}\u300D\uFF0C\u8BF7\u5BF9\u6BD4\u4EE5\u4E0B\u4E24\u4E2A\u6587\u4EF6\u540E\u9009\u62E9\u5904\u7406\u65B9\u5F0F\uFF1A",
    uploadConflictLocal: "\u5F85\u4E0A\u4F20\u6587\u4EF6",
    uploadConflictLocalSource: "\u5C1A\u672A\u4E0A\u4F20",
    uploadConflictRemote: "\u5DF2\u6709\u6587\u4EF6",
    uploadConflictActionTitle: "\u5904\u7406\u65B9\u5F0F",
    uploadConflictReplaceHint: "\u65E7\u6587\u4EF6\u5C06\u79FB\u5165\u56DE\u6536\u7AD9\uFF0C\u53EF\u5728\u81EA\u52A8\u6E05\u7406\u524D\u6062\u590D\u3002\u5DF2\u6709\u94FE\u63A5\u5C06\u663E\u793A\u65B0\u5185\u5BB9\uFF0C\u5176\u4ED6\u7B14\u8BB0\u6216\u9875\u9762\u4E5F\u53EF\u80FD\u53D7\u5F71\u54CD\u3002",
    uploadConflictLockedHint: "\u670D\u52A1\u5668\u4E0A\u7684\u6587\u4EF6\u5DF2\u5F00\u542F\u4FDD\u62A4\uFF0C\u65E0\u6CD5\u8986\u76D6\u3002",
    uploadConflictReservedHint: "\u6B64\u540D\u79F0\u5C5E\u4E8E\u66FE\u91CD\u547D\u540D\u6587\u4EF6\u6216\u65E7\u94FE\u63A5\u4FDD\u7559\u540D\u79F0\uFF08\u5373\u4F7F\u5DF2\u5220\u9664\u4E5F\u6C38\u4E45\u4FDD\u7559\u4EE5\u9632\u5916\u94FE\u4E32\u6539\uFF09\uFF0C\u65E0\u6CD5\u8986\u76D6\uFF0C\u8BF7\u6539\u7528\u5176\u4ED6\u6587\u4EF6\u540D\u3002",
    uploadConflictBtnRename: "\u6539\u540D\u4E0A\u4F20",
    uploadConflictDescRename: "\u4EE5\u65B0\u540D\u79F0\u4E0A\u4F20\uFF0C\u4FDD\u7559\u670D\u52A1\u5668\u5DF2\u6709\u6587\u4EF6\u3002",
    uploadConflictNewFilenameLabel: "\u65B0\u6587\u4EF6\u540D",
    uploadConflictRenameExists: "\u300C{name}\u300D\u5DF2\u5B58\u5728\uFF0C\u8BF7\u6362\u4E2A\u540D\u5B57",
    uploadConflictRenameAvailable: "\u540D\u79F0\u53EF\u7528",
    uploadConflictTargetChanged: "\u5DF2\u6709\u6587\u4EF6\u5DF2\u53D8\u66F4\u6216\u88AB\u79FB\u9664\uFF0C\u8BF7\u91CD\u65B0\u68C0\u67E5\u540E\u518D\u9009\u62E9\u5904\u7406\u65B9\u5F0F\u3002",
    uploadConflictCheckUnavailable: "\u6682\u65F6\u65E0\u6CD5\u68C0\u67E5\uFF0C\u4E0A\u4F20\u65F6\u5C06\u518D\u6B21\u9A8C\u8BC1",
    uploadConflictChecking: "\u68C0\u67E5\u4E2D\u2026",
    uploadConflictBtnUseRemote: "\u4F7F\u7528\u5DF2\u6709\u6587\u4EF6",
    uploadConflictDescUseRemote: "\u4F7F\u7528\u670D\u52A1\u5668\u7248\u672C\u66FF\u4EE3\u5F53\u524D\u6587\u4EF6\uFF0C\u5E76\u63D2\u5165\u5B83\u7684\u94FE\u63A5\uFF1B\u4E0D\u4F1A\u4E0A\u4F20\u5F53\u524D\u6587\u4EF6\u3002",
    uploadConflictBtnReplace: "\u8986\u76D6\u5DF2\u6709\u6587\u4EF6",
    uploadConflictDescReplace: "\u65E7\u6587\u4EF6\u5C06\u79FB\u5165\u56DE\u6536\u7AD9\uFF0C\u53EF\u5728\u81EA\u52A8\u6E05\u7406\u524D\u6062\u590D\u3002\u5DF2\u6709\u94FE\u63A5\u5C06\u663E\u793A\u5F53\u524D\u6587\u4EF6\u7684\u5185\u5BB9\u3002",
    uploadConflictBtnSaveLocal: "\u4FDD\u5B58\u5230\u672C\u5730",
    uploadConflictDescSaveLocal: "\u4E0D\u4E0A\u4F20\u5230\u670D\u52A1\u5668\uFF0C\u76F4\u63A5\u4FDD\u5B58\u5230\u672C\u5730\u4ED3\u5E93\u5E76\u63D2\u5165\u672C\u5730\u94FE\u63A5\u3002",
    uploadBatchConflictTitle: "\u670D\u52A1\u5668\u4E2D\u6709 {count} \u4E2A\u540C\u540D\u6587\u4EF6\uFF0C\u8BF7\u9009\u62E9\u5904\u7406\u65B9\u5F0F\uFF1A",
    uploadBatchOptRename: "\u81EA\u52A8\u6539\u540D\u4E0A\u4F20\uFF08\u4FDD\u7559\u53CC\u65B9\u6587\u4EF6\uFF09",
    uploadBatchOptReuse: "\u4F7F\u7528\u8FDC\u7A0B\u5DF2\u6709\u6587\u4EF6\uFF08\u4E0D\u8986\u76D6\uFF0C\u76F4\u63A5\u66F4\u65B0\u7B14\u8BB0\u94FE\u63A5\uFF09",
    uploadBatchOptReplace: "\u8986\u76D6\u670D\u52A1\u5668\u6587\u4EF6\uFF08\u65E7\u6587\u4EF6\u79FB\u5165\u56DE\u6536\u7AD9\uFF1B\u53D7\u4FDD\u62A4\u6587\u4EF6\u4FDD\u7559\u4E3A\u672A\u5B8C\u6210\u9879\uFF09",
    uploadBatchOptSkip: "\u4FDD\u7559\u672C\u5730\u6587\u4EF6\uFF0C\u8DF3\u8FC7\u4E0A\u4F20",
    activeNoteDownOptRename: "\u4FDD\u7559\u4E24\u8005\u5E76\u81EA\u52A8\u91CD\u547D\u540D\uFF08\u4E0B\u8F7D\u5E76\u4FDD\u5B58\u4E3A\u65B0\u526F\u672C\uFF09",
    activeNoteDownOptOverwrite: "\u8986\u76D6\u672C\u5730\u5DF2\u6709\u6587\u4EF6\uFF08\u91CD\u65B0\u4E0B\u8F7D\u5E76\u66FF\u6362\u672C\u5730\u6587\u4EF6\uFF09",
    activeNoteResultListTitle: "\u5DF2\u5904\u7406\u7684\u9644\u4EF6\u660E\u7EC6\uFF08{count}\uFF09",
    activeNoteBadgeDownloaded: "\u2705 \u5DF2\u4E0B\u8F7D",
    activeNoteBadgeReused: "\u{1F517} \u5DF2\u590D\u7528\u672C\u5730\u6587\u4EF6",
    activeNoteBadgeOverwritten: "\u{1F504} \u5DF2\u8986\u76D6\u672C\u5730\u6587\u4EF6",
    activeNoteBadgeUploaded: "\u2601\uFE0F \u5DF2\u4E0A\u4F20",
    activeNoteBadgeTrashedLocal: "\u{1F5D1}\uFE0F \u5DF2\u5220\u672C\u5730\u539F\u6587\u4EF6",
    activeNoteBadgeTrashFailed: "\u26A0\uFE0F \u6E05\u7406\u5931\u8D25",
    activeNoteTrashFailedNotice: "\u26A0\uFE0F \u4E0A\u4F20\u6210\u529F\uFF0C\u4F46\u6709 {count} \u4E2A\u672C\u5730\u539F\u6587\u4EF6\u6E05\u7406\u5931\u8D25\uFF08\u8BF7\u68C0\u67E5\u662F\u5426\u6709\u5916\u90E8\u7A0B\u5E8F\u5360\u7528\uFF09",
    activeNoteBadgeKeptForOtherRefs: "\u{1F6E1}\uFE0F \u5176\u4ED6 {count} \u7BC7\u7B14\u8BB0\u4ECD\u5F15\u7528\uFF0C\u5DF2\u4FDD\u7559\u539F\u6587\u4EF6",
    activeNoteBadgeSyncedNotes: "\u{1F517} \u540C\u6B65\u66F4\u65B0\u5176\u4ED6 {count} \u7BC7\u7B14\u8BB0",
    activeNoteScanning: "\u23F3 \u6B63\u5728\u89E3\u6790\u5F53\u524D\u7B14\u8BB0\u4E2D\u7684\u9644\u4EF6\u5F15\u7528...",
    activeNoteProcessing: "\u23F3 \u6B63\u5728\u5904\u7406 ({current}/{total}): {name}...",
    activeNoteNoLocal: "\u26A0\uFE0F \u5F53\u524D\u7B14\u8BB0\u4E2D\u672A\u627E\u5230\u672C\u5730\u9644\u4EF6\u5F15\u7528",
    activeNoteNoRemote: "\u5F53\u524D\u7B14\u8BB0\u4E2D\u6CA1\u6709\u670D\u52A1\u5668\u6587\u4EF6\u94FE\u63A5",
    // 远端媒体资产库 UI
    galleryTitle: "\u670D\u52A1\u5668\u6587\u4EF6",
    galleryViewTitle: "\u6587\u4EF6\u5E93",
    galleryPaginationLabel: "\u6587\u4EF6\u5217\u8868\u7FFB\u9875",
    galleryLoading: "\u6B63\u5728\u52A0\u8F7D\u670D\u52A1\u5668\u6587\u4EF6...",
    galleryLoadFail: "\u65E0\u6CD5\u52A0\u8F7D\u670D\u52A1\u5668\u6587\u4EF6\uFF1A{err}",
    gallerySearchPlaceholder: "\u641C\u7D22\u6587\u4EF6\u540D...",
    galleryFolderLabel: "\u76EE\u5F55",
    galleryAllFolders: "\u5168\u90E8\u76EE\u5F55",
    galleryAllTypes: "\u5168\u90E8\u7C7B\u578B",
    gallerySelectedFolders: "{count} \u4E2A\u76EE\u5F55",
    gallerySelectedTypes: "{count} \u79CD\u7C7B\u578B",
    galleryClearFilters: "\u6E05\u9664",
    galleryTypeLabel: "\u7C7B\u578B",
    galleryFilterImage: "\u56FE\u7247",
    galleryFilterAudio: "\u97F3\u9891",
    galleryFilterOther: "\u5176\u4ED6",
    gallerySortLabel: "\u6392\u5E8F",
    gallerySortLargest: "\u6700\u5927\u4F18\u5148",
    gallerySortSmallest: "\u6700\u5C0F\u4F18\u5148",
    gallerySortNameForward: "\u540D\u79F0 A\u2013Z",
    gallerySortNameReverse: "\u540D\u79F0 Z\u2013A",
    gallerySortMostViewed: "\u8BBF\u95EE\u6700\u591A",
    gallerySortLeastViewed: "\u8BBF\u95EE\u6700\u5C11",
    gallerySortTimeDesc: "\u6700\u65B0\u4E0A\u4F20",
    gallerySortTimeAsc: "\u6700\u65E9\u4E0A\u4F20",
    gallerySortSizeDesc: "\u5927\u5C0F\u4ECE\u5927\u5230\u5C0F",
    gallerySortSizeAsc: "\u5927\u5C0F\u4ECE\u5C0F\u5230\u5927",
    gallerySortNameAsc: "\u6587\u4EF6\u540D A-Z",
    gallerySortNameDesc: "\u6587\u4EF6\u540D Z-A",
    gallerySortHitsDesc: "\u8BBF\u95EE\u70ED\u5EA6\u4ECE\u9AD8\u5230\u4F4E",
    gallerySortHitsAsc: "\u8BBF\u95EE\u70ED\u5EA6\u4ECE\u4F4E\u5230\u9AD8",
    galleryHits: "\u70ED\u5EA6",
    galleryStats: "{count} \u4E2A\u6587\u4EF6 \xB7 \u5171 {size}",
    galleryEmpty: "\u6CA1\u6709\u7B26\u5408\u6761\u4EF6\u7684\u6587\u4EF6",
    galleryBtnRefresh: "\u5237\u65B0",
    galleryBtnPreview: "\u5927\u56FE\u9884\u89C8",
    galleryBtnInsert: "\u63D2\u5165\u7B14\u8BB0",
    galleryBtnCopyRaw: "\u539F\u6587\u4EF6\u94FE\u63A5",
    galleryBtnCopyWebp: "WebP \u94FE\u63A5",
    galleryBtnCopyMd: "Markdown",
    galleryBtnUrl: "\u7F51\u5740",
    galleryTrackRaw: "\u539F\u6587\u4EF6",
    galleryTrackWebp: "WebP",
    galleryModeRaw: "\u539F\u6587\u4EF6",
    galleryModeWebp: "WebP",
    galleryInsertFormatLabel: "\u63D2\u5165\u683C\u5F0F",
    copyRawUrl: "\u590D\u5236\u539F\u59CB\u94FE\u63A5",
    noticeCopied: "\u2705 \u5DF2\u590D\u5236\u94FE\u63A5",
    hubTaskInProgress: "\u6B63\u5728\u6267\u884C\u4F20\u8F93\u4EFB\u52A1",
    hubTaskResumeUpload: "\u6062\u590D\u672A\u5B8C\u6210\u7684\u4E0A\u4F20\u4EFB\u52A1",
    hubTaskResumeRename: "\u6062\u590D\u672A\u5B8C\u6210\u7684\u8FDC\u7A0B\u6539\u540D",
    galleryDefaultLinkName: "\u6587\u4EF6\u6D4F\u89C8\u9ED8\u8BA4\u94FE\u63A5",
    galleryDefaultLinkDesc: "\u5728\u4FA7\u680F\u6216 Hub \u63D2\u5165\u3001\u590D\u5236\u6587\u4EF6\u65F6\u4F7F\u7528\u3002\u6CA1\u6709 WebP \u7248\u672C\u65F6\u4F7F\u7528\u539F\u6587\u4EF6\u3002",
    galleryLayoutGrid: "\u7F51\u683C\u89C6\u56FE",
    galleryLayoutList: "\u5217\u8868\u89C6\u56FE",
    galleryCopied: "\u5DF2\u590D\u5236\uFF01",
    galleryInserted: "\u2705 \u5DF2\u5C06\u56FE\u7247\u63D2\u5165\u5F53\u524D\u7B14\u8BB0\u5149\u6807\u5904",
    galleryInsertedRaw: "\u2705 \u5DF2\u5C06\u9AD8\u6E05\u539F\u56FE\u63D2\u5165\u5F53\u524D\u7B14\u8BB0\u5149\u6807\u5904",
    galleryInsertedWebp: "\u2705 \u5DF2\u5C06 WebP \u4F18\u5316\u56FE\u7247\u63D2\u5165\u5F53\u524D\u7B14\u8BB0\u5149\u6807\u5904",
    galleryOpenNoteFirst: "\u8BF7\u5148\u5728\u7F16\u8F91\u5668\u4E2D\u6253\u5F00\u4E00\u7BC7\u7B14\u8BB0",
    galleryBtnLock: "\u9501\u5B9A\u9632\u5220",
    galleryBtnUnlock: "\u89E3\u9664\u9501\u5B9A",
    galleryBtnDelete: "\u79FB\u5165\u56DE\u6536\u7AD9",
    galleryDeleteConfirm: "\u5C06\u670D\u52A1\u5668\u6587\u4EF6\u201C{name}\u201D\u79FB\u5165\u56DE\u6536\u7AD9\uFF1F\n\u7B14\u8BB0\u4E2D\u6307\u5411\u6B64\u6587\u4EF6\u7684\u94FE\u63A5\u5C06\u65E0\u6CD5\u4F7F\u7528\u3002",
    galleryDeleteSuccess: '\u2705 \u5DF2\u6210\u529F\u5C06 "{name}" \u79FB\u5165\u56DE\u6536\u7AD9',
    // 操作与调试日志
    opLogTitle: "\u64CD\u4F5C\u4E0E\u8C03\u8BD5\u65E5\u5FD7",
    opLogDesc: "\u67E5\u770B\u6700\u8FD1\u64CD\u4F5C\u548C\u9519\u8BEF\uFF0C\u590D\u5236\u6216\u5BFC\u51FA\u8BB0\u5F55\u3002",
    opLogBtnOpen: "\u67E5\u770B\u65E5\u5FD7",
    opLogFilterAll: "\u5168\u90E8\u8BB0\u5F55",
    opLogFilterErrors: "\u4EC5\u8B66\u544A\u4E0E\u9519\u8BEF",
    opLogSearchPlaceholder: "\u641C\u7D22\u65E5\u5FD7\u5185\u5BB9\u6216\u6587\u4EF6\u540D...",
    opLogEmpty: "\u6682\u65E0\u7B26\u5408\u6761\u4EF6\u7684\u65E5\u5FD7\u8BB0\u5F55",
    opLogCopyAll: "\u{1F4CB} \u590D\u5236\u5168\u90E8\u65E5\u5FD7",
    opLogCopiedNotice: "\u2705 \u5DF2\u5C06\u8BCA\u65AD\u4E0E\u64CD\u4F5C\u65E5\u5FD7\u590D\u5236\u5230\u526A\u8D34\u677F",
    opLogExportFile: "\u{1F4E5} \u5BFC\u51FA\u65E5\u5FD7\u6587\u4EF6 (.log)",
    opLogClear: "\u{1F5D1}\uFE0F \u6E05\u7A7A\u65E5\u5FD7",
    opLogClearedNotice: "\u5DF2\u6E05\u7A7A\u64CD\u4F5C\u65E5\u5FD7",
    opLogPathHint: "\u65E5\u5FD7\u4FDD\u5B58\u5728\u63D2\u4EF6\u76EE\u5F55\uFF08{path}\uFF09\uFF0C\u4E0D\u4F1A\u51FA\u73B0\u5728\u77E5\u8BC6\u5E93\u6587\u4EF6\u6811\u6216\u88AB\u626B\u63CF\u529F\u80FD\u8BEF\u626B\u3002",
    cmdOpenOpLogs: "\u67E5\u770B\u64CD\u4F5C\u4E0E\u8C03\u8BD5\u65E5\u5FD7",
    closeBtn: "\u5173\u95ED"
  },
  en: {
    renameLoading: "Loading server files\u2026",
    renameStep1Desc: "Edit a filename, then preview changes.",
    renameNextPreview: "Preview changes",
    renameChooseFile: "Select {name}",
    renameFileCount: "{count} files",
    renameNameTaken: "This name is already in use or reserved (renamed target names stay permanently reserved even after deletion). Choose another name.",
    referenceCount: "{count} reference(s)",
    referenceOtherCount: "{count} reference(s) in other notes",
    renameReferencesPlanned: "{count} link(s) to update",
    renameReferencesUpdated: "{count} link(s) updated",
    renameDocumentsUpdated: "Updated links in these {documents} notes",
    renameDocumentsRemaining: "These {documents} notes still need updating",
    renameNotesPending: "Note links have not been updated yet. Continue to finish.",
    renameNoReferences: "No links need updating in this vault",
    renamePreviousName: "Previously: {name}",
    renameAliasExpiry: "Old links will work for {days} more days (until {date}). Update any blogs or other places using them before then; the old name can be reused afterward. Note: renamed target names remain permanently reserved even after deletion to prevent link hijacking.",
    renameAliasExpired: "The old links have expired. Use the new links and update any blogs or other places that reference them.",
    renameAliasFallback: "Links in this vault will update automatically. Update links in your blogs and other vaults too.",
    renameFilenameLabel: "Edit filename for {name}",
    renameCounting: "Counting references\u2026",
    renameCountUnavailable: "Reference count unavailable",
    renameBefore: "Original filename",
    renameAfter: "New filename",
    renameCountsUncertain: "Some documents changed during the interruption, so reference totals may be incomplete. All documents have been checked again.",
    remoteRenameTitle: "Rename server file",
    renameSearch: "Search filenames",
    renameNoFiles: "No files found",
    renameChecking: "Checking name and references\u2026",
    renameAffected: "Links in these {documents} notes will update automatically",
    renameApply: "Rename and update references",
    renameWorking: "Renaming and updating references\u2026",
    renameProgress: "Updating references {current}/{total}",
    renameComplete: "File renamed",
    renameIncomplete: "File renamed. Some notes still need updating.",
    renameUpdated: "Updated {references} link(s) across {documents} notes",
    renamePending: "A file rename is unfinished. Continue updating its references first.",
    renameContinue: "Continue updating references",
    renameServerUpgrade: "Update the server to enable file renaming.",
    renameInvalidCheckpoint: "Could not read rename progress. Check rename-pending.json in the plugin folder.",
    renameInvalidResponse: "The server returned an incomplete rename result. Update the server and retry.",
    renameServerMismatch: "The server address changed. Restore the original server address before continuing.",
    renamePendingFirst: "Finish updating references from the previous rename first.",
    scanExcludedFolders: "Skip these folders: {folders}",
    folderScopeTitle: "Local folder scope",
    folderScopeIncludeLabel: "Include folders (empty = entire vault)",
    folderScopeIncludePlaceholder: "Search folders to include\u2026",
    folderScopeAllVault: "Entire vault",
    folderScopeExcludeLabel: "Exclude folders (this scan only)",
    folderScopeExcludePlaceholder: "Search folders to exclude\u2026",
    folderScopeNoExclude: "No excluded folders",
    folderScopeAddCustom: "Add path: {path}/",
    folderScopeRemove: "Remove {path}",
    folderScopeAmbiguous: '"{query}" matches multiple folders. Choose a specific folder from the list.',
    catPreferences: "Other",
    hubDockGalleryHelp: "Keep the library in the sidebar for previewing and inserting files",
    hubSettingsHelp: "Manage the server connection, uploads and file naming",
    remoteTrashTitle: "Server recycle bin",
    remoteTrashHelp: "Restore removed server files so existing links work again.",
    remoteTrashLoading: "Loading the recycle bin\u2026",
    remoteTrashEmpty: "The recycle bin is empty",
    remoteTrashDelete: "Delete permanently",
    remoteTrashDeleteTitle: "Permanently delete this file?",
    remoteTrashDeleteConfirm: "\u201C{name}\u201D will be deleted from the server. This cannot be undone.",
    remoteTrashDeleted: "File permanently deleted",
    remoteTrashRestore: "Restore file",
    remoteTrashRestored: "File restored",
    remoteTrashSelectAll: "Select all",
    remoteTrashClearSelection: "Clear selection",
    remoteTrashSummary: "{count} items \xB7 {size}",
    remoteTrashSelectedSummary: "{count} selected \xB7 {size}",
    remoteTrashBatchRestore: "Restore selected",
    remoteTrashBatchDelete: "Delete selected",
    remoteTrashEmptyAction: "Empty trash",
    remoteTrashBatchDeleteConfirm: "Permanently delete {count} selected items ({size}) from the server? This cannot be undone.",
    remoteTrashEmptyConfirm: "Empty all {count} items ({size}) from the server recycle bin? This cannot be undone.",
    remoteTrashBatchRestored: "Restored {count} items",
    remoteTrashBatchDeleted: "Permanently deleted {count} items",
    remoteTrashBatchPartial: "{ok} succeeded, {failed} failed",
    remoteTrashFailed: "The operation failed. Try again.",
    remoteTrashSessionError: "Restart the updated server to enable plugin access to the recycle bin, then retry.",
    remoteTrashAuthError: "Check the access token in plugin settings, then retry.",
    previewTrashConfirmTitle: "Move to recycle bin?",
    previewZoomLabel: "Image zoom",
    galleryLayoutLabel: "View mode",
    hubBack: "Back",
    hubSettingsUnavailable: "Plugin settings are unavailable",
    hubOpenNote: "Open a note first",
    hubNoOpenNote: "No note open",
    hubStatusOnline: "Connected",
    hubStatusOffline: "Server connection failed, click to retry",
    hubStatusConnecting: "Connecting...",
    hubStatusFailedSettings: "Retry failed, click to open settings",
    hubConnect: "Connect to server",
    hubConnectHelp: "Set up the server address and access token",
    hubDockGallery: "Browse server files in sidebar",
    galleryPanelUnavailable: "Could not open the file sidebar. Please retry.",
    galleryTargetChanged: "The note changed. Return to the note and choose an insertion position.",
    galleryInsertWebp: "Insert WebP",
    galleryInsertRaw: "Insert original",
    copyFailed: "Copy failed. Select the text to copy manually.",
    previewVariant: "Preview version",
    previewZoomOut: "Zoom out",
    previewZoomIn: "Zoom in",
    previewFit: "Fit to window",
    previewActualSize: "Show actual size (100%)",
    previewGestures: "Image canvas: scroll or pinch to zoom, drag to pan, double-click to fit",
    previewProperties: "File properties",
    previewDimensions: "Resolution",
    previewCreated: "Uploaded",
    previewSource: "Source",
    previewProtection: "Deletion protection",
    previewProtectionHelp: "Skips cleanup & deduplication and cannot be deleted.",
    previewProtectionLocked: "Locked. Turn off to allow cleanup, dedup, or deletion.",
    previewOriginalSize: "Original size",
    previewDanger: "Danger zone",
    previewTrashHelp: "Files can be restored from the recycle bin.",
    previewLoading: "Loading preview\u2026",
    previewLoadFailed: "Could not load the image. File links are still available.",
    previewRetry: "Retry",
    pagePrevious: "Previous",
    pageNext: "Next",
    pageCount: "Page {current} of {total}",
    transferIntegrityFailed: "Content verification failed. Original files and links were preserved. Refresh the server list and retry.",
    transferReferencesChanged: "Notes changed after the final check. Local files were preserved; retry unfinished files.",
    transferSourceChanged: "The attachment changed during upload. The local file was preserved.",
    transferBusy: "Another attachment operation is running. Wait for it to finish.",
    transferNothingPending: "No unfinished upload is available to resume.",
    transferCheckpointChanged: "This upload's recovery record has changed. Return to the Hub to view unfinished tasks.",
    transferServerChanged: "The server address changed. Switch back to the original server to resume.",
    cmdResumeUpload: "Resume unfinished upload",
    transferStop: "Stop transfer",
    transferStopping: "Stopping; finishing link updates for transferred files\u2026",
    transferCancelled: "Stopped. Completed transfers have been finalized.",
    transferRetry: "Retry unfinished files",
    transferDiscardPending: "Discard task",
    transferDiscarded: "Pending upload task cancelled.",
    noticeRemoteNotReady: "Enable the server and test the connection first.",
    // Quick Hub
    hubBadge: "File tools",
    hubTitle: "File Master",
    hubSubtitle: "Eliminate redundant attachments and broken links \u2014 instant cloud acceleration and verified migration keep your vault fast and clean.",
    catGovernance: "Vault management",
    catFiles: "Remote server",
    catActiveNote: "Current file",
    catActiveNoteIdle: "Note actions",
    catSettings: "Settings",
    // Wizards
    actHealthTitle: "Check broken links",
    actHealthDesc: "Check notes and canvases for missing files and unreachable web links.",
    actDupTitle: "Find duplicate files",
    actDupDesc: "Find identical files, choose which copy to keep, and update note links.",
    actOrphanTitle: "Find unreferenced files",
    actOrphanDesc: "Find files that no note or canvas references. Review each file before removing it.",
    actMigrateTitle: "Batch upload",
    actMigrateDesc: "Upload attachments from selected folders to the server and update note links.",
    actAnalyticsTitle: "Vault overview",
    actAnalyticsDesc: "See note, link, and file counts, plus storage use in your vault and on the server.",
    actRemoteGalleryTitle: "Browse server files",
    actRemoteGalleryDesc: "Browse server files in Obsidian, copy links, or insert files into the current note.",
    actRemoteGalleryViewTitle: "Sidebar browser",
    actRemoteGalleryViewDesc: "Keep server files in the sidebar while writing notes.",
    // Active Note Tools
    actNoteUpTitle: "Upload note attachments",
    actNoteUpDesc: "Upload local attachments referenced by this note and update its links.",
    actNoteDownTitle: "Download note attachments",
    actNoteDownDesc: "Download server files referenced by this note and update its links.",
    actNoteAstroTitle: "Copy full note (replace images with WebP links)",
    actNoteAstroDesc: "Copy this note with original image links replaced by public WebP links.",
    actOpenSettingsTitle: "Plugin settings",
    actRefreshCacheTitle: "Refresh local cache",
    noticeCacheRefreshed: "Refreshed local network image cache ({count} item(s))",
    actOpenSettingsDesc: "Set the language, server connection, uploads, and excluded folders.",
    // Scan Control & Common Steps
    stepOf: "Step {current} of {total}",
    btnBack: "Previous step",
    btnCancel: "Cancel",
    btnInsert: "Insert",
    btnNext: "Next \u2794",
    btnSelectAll: "Select or deselect all",
    btnExportReport: "Export report to vault root",
    btnCancelScan: "\u23F9 Cancel Scan",
    scanCancelled: "\u23F9 Scan cancelled by user",
    scanProgress: "\u23F3 Scanning ({current}/{total}): {label}",
    // Destination Modal
    destBadge: "Insert Attachment",
    destTitle: "Insert attachment",
    destSubtitle: "Choose storage location",
    destTypeSize: "Type: .{ext}  |  Size: {size}",
    destFilenameLabel: "Filename",
    destFilenameHint: "Enter filename",
    destTargetNote: "Target note: {note}",
    destDestTitle: "Storage location",
    destRenameTitle: "Rename",
    destRenameOptional: "Edit filename (optional)",
    destSaveLocal: "Local vault",
    destSaveLocalDesc: "Save to local attachment folder",
    destSaveRemote: "Remote server",
    destSaveRemoteDesc: "Upload to remote server",
    destInsertSuccess: "\u2705 Attachment saved and inserted into note",
    destTranscodeTip: "\u23F3 Decoding .{ext} preview...",
    destTranscodeFail: "\u26A0\uFE0F Local preview unavailable; server will auto-transcode upon upload",
    // Orphan Finder Wizard
    orphanStep1Title: "Unreferenced files",
    orphanStep1Desc: "Find files not referenced in note content, properties, or canvases. An unreferenced file may still be worth keeping.",
    orphanLocScope: "1. Location",
    orphanScanLocal: "Vault files",
    orphanScanRemote: "Server files",
    orphanTypeScope: "2. File types",
    orphanTypeNote: "Notes (.md, off by default)",
    orphanTypeImage: "\u{1F5BC}\uFE0F Images (png, jpg, webp, gif, svg, heic, etc.)",
    orphanTypeAudio: "\u{1F3B5} Audio (mp3, m4a, wav, flac, etc.)",
    orphanTypeOther: "\u{1F4E6} Other Files (Video, PDF, archives, documents)",
    orphanLocRequired: "Please select at least one scan location (local or remote).",
    orphanTypeRequired: "Please select at least one file type.",
    orphanScanning: "\u23F3 Scanning vault references...",
    orphanStep2Title: "Found {count} unreferenced files",
    orphanNoneFound: "No unreferenced files found in the selected scope.",
    orphanDeleteSelected: "Move to trash ({count})",
    orphanDeleteConfirm: "Move {count} selected files to trash?\nMake sure you no longer need them.",
    orphanDeleting: "Moving files...",
    orphanDeleteSuccess: "Processed {count} files.",
    // Duplicate Files Wizard
    dupStep1Title: "Duplicate files",
    dupStep1Desc: "Find files with identical content, even when their names differ.",
    dupLocScope: "1. Compare",
    dupCompareLocal: "Vault files only",
    dupCompareCross: "Vault and server files",
    dupCompareRemote: "Server files only",
    dupStrategyLabel: "Strategy:",
    dupStrategyAuto: "1. Auto-select item to keep (Recommended)",
    dupStrategyPreferRemote: "2. Replace local files with remote copies (Vault Slimming)",
    dupStrategyPreferLocal: "3. Keep local files and remove remote duplicates",
    dupGroupHeader: "Duplicate Group #{idx} (SHA-256: {hash}... | Size: {size})",
    dupGroupSubhint: "Click thumbnail to inspect; click reference count to view notes",
    dupTagKeep: "\u2705 Keep",
    dupTagProtected: "\u{1F512} Protected",
    dupTagRemove: "\u{1F5D1}\uFE0F Remove",
    dupTypeScope: "2. File types",
    dupTypeImage: "Images",
    dupTypeAudio: "Audio",
    dupTypeOther: "\u{1F4E6} Other Media & Attachments",
    dupTypeNote: "Notes (.md, off by default)",
    dupComparing: "\u23F3 Calculating SHA-256 hashes and resolving references...",
    dupDesignateKeepTitle: "Keep this copy",
    lockBtnText: "Protect from deletion",
    lockBtnTitle: "Prevent accidental deletion of this server file; protection can be removed later",
    dupStep2Title: "Found {groups} duplicate groups and {redundant} extra copies",
    dupNoneFound: "No duplicate files found in the selected scope.",
    dupAutoSelect: "Select extra copies",
    dupMergeRewrite: "Merge and update links ({count})",
    dupMergeConfirm: "Merge {count} selected copies?\nNote links will be updated to point to the copies you keep.",
    dupMerging: "Merging files and updating note links...",
    dupMergeSuccess: "Merged {count} duplicate files.",
    // Batch Cloud Migration Wizard
    migrateStep1Title: "Batch upload",
    migrateStep1Desc: "Upload attachments to the server and update links in your notes.",
    migrateFolderScope: "1. Folder",
    migrateEntireVault: "Entire vault (skip excluded folders)",
    migrateTypeScope: "2. File types",
    migrateTypeImage: "\u{1F5BC}\uFE0F Image Attachments (png, jpg, heic, webp, gif, svg, etc.)",
    migrateTypeAudio: "\u{1F3B5} Audio Attachments (mp3, m4a, wav, flac, ogg, etc.)",
    migrateTypeOther: "\u{1F4E6} Other Attachments (video, PDF, archives, documents, etc.)",
    migratePolicyTitle: "3. Upload options",
    migrateDeleteLocal: "After upload and link updates, move local files with no remaining references to trash",
    migrateUploadProtected: "Upload to protected server folder (deletion protection can be removed)",
    migrateNextPreview: "Preview files",
    migrateSelectTypeNotice: "Please select at least one attachment type.",
    migrateScanning: "\u23F3 Scanning local attachments and references...",
    migrateStep2Title: "Files to upload ({count})",
    migrateNoneFound: "No matching attachments in the selected folder.",
    migrateSelectOnlyRef: "Select referenced files only",
    migrateInspectRefs: "View notes that reference this file",
    migrateSelectNotice: "Please select at least one local attachment to migrate.",
    migrateStart: "Upload and update links ({count})",
    migrateProgress: "Uploading ({current}/{total}): {name}",
    migrateSuccess: "Uploaded {count} attachments and updated note links.",
    // Vault Link Health Check
    healthStep1Title: "Broken links",
    healthStep1Desc: "Can check internal links, local file links, and web links in notes and canvases.",
    healthScopeTitle: "What to check",
    healthCheckWiki: "Links to missing notes",
    healthCheckLocal: "Links to missing local files",
    healthCheckRemote: "Web links (HTTP check; may take longer)",
    healthScopeHint: "Scans .md and .canvas files in your vault, except reports generated by this plugin.",
    healthStartScan: "Check links",
    healthScanning: "\u23F3 Scanning vault notes for broken link references...",
    healthStep2Title: "Documents checked: {docs} \xB7 Issues: {issues}",
    healthStatNotes: "Documents checked",
    healthStatWiki: "Broken note links",
    healthStatLocal: "Missing Local Files",
    healthStatRemote: "Web link errors",
    healthRescan: "Check again",
    healthFilterLabel: "Issue type",
    healthFilterAll: "All issues",
    healthSearchPlaceholder: "Filter by note or target...",
    healthNoMatches: "No issues match the current filter/search.",
    healthOpenSource: "Open source note",
    healthTagWikiEmbed: "Embedded note not found:",
    healthTagDanglingNote: "Note not found:",
    healthTagMissingImage: "Local image not found:",
    healthTagMissingFile: "Local file not found:",
    healthTagRemote404: "Cannot reach link:",
    healthLine: "Line {line}",
    healthInNote: "\u{1F4C4} In Note: {path}",
    healthJumpToLine: "\u{1F3AF} Open Note \u2794",
    healthNoneFound: "No link issues found in the selected scope.",
    // Vault Storage Analytics
    analyticsTitle: "Vault overview",
    analyticsBadge: "Overview",
    analyticsLoading: "Counting notes, attachments, and server files...",
    analyticsStatNotes: "Notes",
    analyticsStatImages: "Images",
    analyticsStatOtherAttachments: "Other Attachments",
    analyticsStatTotalFiles: "Total",
    analyticsStatNotesSub: "{md} notes \xB7 {cva} canvases",
    analyticsStatImagesSub: "Local {loc} \xB7 Remote {rem}",
    analyticsStatOtherSub: "Video, audio, docs, etc.",
    analyticsStatTotalSub: "All notes and assets",
    analyticsStorageComparison: "Storage footprint",
    analyticsLocalVault: "Local attachments",
    analyticsRemoteServer: "Server assets",
    analyticsLocalStats: "Images: {imgBytes} \xB7 Other: {othBytes}",
    analyticsRemoteStats: "WebP cache: {cache} \xB7 Protected: {locked}",
    analyticsInsightsTitle: "Health & optimization insights",
    analyticsInsightStorageLocal: "Local storage is high (**{pct}%**); consider offloading large files to the server.",
    analyticsInsightStorageRemote: "Cloud-primary storage (**{pct}%**), reducing local footprint and mobile sync traffic.",
    analyticsInsightCacheReady: "WebP cache generated for **{cached}/{total}** server assets (**{pct}%**, **{cache}**).",
    analyticsInsightLockedSafe: "**{count}** server assets are locked with delete protection.",
    analyticsInsightUnreferencedTop: "**{count}** top-largest attachments have **0 references** (**{size}** total); consider cleaning up.",
    analyticsInsightLocalOffload: "**{count}** local attachments remain (**{size}**); migrating them lightens mobile sync.",
    analyticsInsightAllHealthy: "Storage and references look healthy; all top-largest attachments are referenced.",
    analyticsActionOrphan: "Clean orphans",
    analyticsActionMigrate: "Migrate to server",
    analyticsActionDuplicate: "Find duplicates",
    analyticsStatusAction: "Action needed",
    analyticsStatusGood: "Healthy",
    analyticsBarLocal: "Local",
    analyticsBarRemote: "Server raw",
    instantUploadBadge: "\u26A1 Instant",
    analyticsTopLargest: "Largest attachments ({count})",
    analyticsPageInfo: "Page {page} / {pages}",
    analyticsPrevPage: "Previous",
    analyticsNextPage: "Next",
    analyticsFilterAll: "All",
    analyticsFilterLocal: "Local",
    analyticsFilterRemote: "Remote",
    analyticsFilterEmpty: "No attachments under current filter",
    analyticsCopiedName: "Copied file name: {name}",
    analyticsClickToCopy: "Copy filename",
    analyticsBadgeLocal: "Local",
    analyticsBadgeRemote: "Remote",
    analyticsFail: "Failed to compute vault analytics: {err}",
    analyticsExportReport: "Export vault report (.md)",
    // Confirm Dialogs and Notices
    confirmRemoteOrphanTitle: "Move to trash?",
    confirmRemoteOrphanMsg: "Move {count} server files ({size}) to trash? Make sure you no longer need them.",
    confirmRemoteOrphanBtn: "Move to trash ({count})",
    confirmRemoteDupTitle: "Merge server files?",
    confirmRemoteDupMsg: "Move {count} server copies ({size}) to trash? Note links will first be updated to the copies you keep.",
    confirmRemoteDupBtn: "Update links and move to trash ({count})",
    noDupToProcess: "No duplicate files to process",
    noticeSavedLocal: "\u{1F4BB} Saved to local vault: {path}",
    noticeFailedLocal: "\u274C Failed to save locally: {err}",
    noticeUploadedRemote: "Uploaded to server and inserted link: {name}",
    noticeUploadFailed: "Could not upload to server: {err}",
    noticeCopiedRaw: "\u{1F4CE} Copied raw original link: {name}",
    noticeCopiedWebp: "\u26A1 Copied optimized WebP link: {name}",
    remoteFileNotFound: "This server file was not found. Refresh and try again.",
    noticeExclAdded: '\u{1F6E1}\uFE0F Added folder "{path}" to scan exclusion list (ignored in scans)',
    noticeExclRemoved: '\u{1F513} Removed folder "{path}" from scan exclusion list',
    noticeOpenMdFirst: "Please open an active note (Markdown, Canvas, or Excalidraw) first.",
    noticeNoRemoteInActive: "No server file links in this note.",
    noticeNoLocalInActive: "No local attachments found to migrate in active note.",
    noticeAstroCopied: "\u2705 Copied active note text with public WebP links to clipboard!",
    // Settings Tabs
    settingsTitle: "File Master settings",
    settingsBack: "Back to settings",
    settingsCoreGroup: "Core Setup",
    settingsPreferencesGroup: "Preferences & Safety",
    settingsToolsGroup: "Workspace & Logs",
    settingsInfoGroup: "About",
    tabGeneral: "General & Interface",
    tabGeneralDesc: "Choose interface language and left ribbon shortcut",
    tabServer: "Server Connection",
    tabServerDesc: "Configure server URL, API token, and test connectivity",
    serverStatusOff: "Off",
    tabUpload: "Uploads & Links",
    tabUploadDesc: "Control paste capture, storage target, WebP links, and naming",
    tabExemptions: "Exclusions & Safety",
    tabExemptionsDesc: "Set excluded folders and server file deletion protection",
    uploadGroupCapture: "Capture & Storage",
    uploadGroupLinks: "Links & Formats",
    uploadGroupNaming: "File Naming",
    // General & Language
    langName: "Interface Language",
    langDesc: "Choose the language for File Master",
    langAuto: "Follow Obsidian",
    sidebarBtnName: "Show ribbon button",
    sidebarBtnDesc: "Show the File Master button in the left Obsidian ribbon",
    clipboardMonitorName: "Handle pasted and dropped files",
    clipboardMonitorDesc: "Use your attachment destination for pasted or dropped files",
    // Remote Server
    enableRemoteServerName: "Connect to server",
    enableRemoteServerDesc: "Enable server uploads and file browsing",
    serverVerifiedBadge: "Connected",
    serverUnverifiedBadge: "Not tested",
    serverDisabledHint: "Server connection is off. Only local vault features are available.",
    serverUnverifiedHint: "Test the server connection before using server files.",
    serverUrlName: "Server URL",
    serverUrlDesc: "For example, https://files.example.com or http://192.168.1.100:3210",
    insecureHttpHint: "\u26A0\uFE0F Using plain HTTP over a non-local address transmits your API token in cleartext; HTTPS is recommended. Note that your token is stored in data.json\u2014exclude it when syncing your vault via Git or third-party tools.",
    apiTokenName: "API token",
    apiTokenDesc: "Copy the upload API token from Site settings on your server",
    showToken: "Show token",
    hideToken: "Hide token",
    btnTestConn: "Test connection",
    testConnSuccess: "Connected. Server{ver} has {count} files.",
    testConnFail: "\u274C Connection failed: {err}",
    compatWarn: "\u26A0\uFE0F Compatibility warning: Server requires File Master Plugin >= v{minVer} (current: v{currentVer}). Please update the plugin.",
    compatWarnServer: "\u26A0\uFE0F Server version warning: Server is v{serverVer}, plugin recommends >= v{minServerVer}. Some features may be restricted.",
    compatStatusChecking: "Checking connection and versions...",
    compatStatusOk: "Connected \xB7 Server v{serverVer} \xB7 {count} files",
    compatStatusServerOld: "Server v{serverVer} is too old. The plugin needs v{minServerVer} or later. Update it in the server console.",
    compatStatusPluginOld: "Update plugin v{currentVer} to v{minPluginVer} or later.",
    compatStatusApiIncompatible: "Incompatible server API version (server v{apiVer}, plugin supports v{supportedVer}). Upgrade the plugin or server.",
    compatStatusAuthFail: "Invalid token. Copy it from the server and test again.",
    compatStatusTokenMissing: "Enter the upload API token from your server first.",
    compatStatusServerError: "Server error ({code}). Try again later.",
    compatStatusOffline: "Cannot connect. Check the address and network. {err}",
    // Upload & Links
    saveLocationName: "Where to save attachments",
    saveLocationDesc: "Choose where pasted or dropped files go. Files are saved locally if the server is offline.",
    defaultSaveLocationName: "Default when asking",
    defaultSaveLocationDesc: "Preselected storage destination when prompting to insert attachments",
    optSaveAsk: "Ask every time",
    optSaveRemote: "Upload to server",
    optSaveLocal: "Save to vault",
    insertOptimizedName: "Insert WebP links after upload",
    insertOptimizedDesc: "Use WebP links when on, original file links when off",
    namingStrategyName: "Attachment naming",
    namingStrategyDesc: "Set the default filename. You can still edit it before saving.",
    optNamingKeep: "Keep filename",
    optNamingRule: "Use naming pattern",
    namingPatternName: "Naming template",
    namingPatternDesc: "Variables: {note} Note title, {origin} Original name, {date} YYYYMMDD, {time} HHMMSS, {timestamp} Epoch, {rand:4} Hex, {hash:8} SHA-256",
    uploadNonImageName: "Process non-image attachments",
    uploadNonImageDesc: "Support audio, video, PDF and other attachments for local saving or remote migration",
    destFixedLocalHint: "\u{1F4CC} Configured to save to local vault",
    destFixedRemoteHint: "\u{1F4CC} Configured to upload to server",
    destFixedRemoteFallbackHint: "\u26A0\uFE0F Configured to upload to server, but server is offline. Falling back to local vault.",
    tagLocked: "Locked",
    remoteServerRequiredNotice: "Please configure and verify a remote server first.",
    // Protection & Rules
    excludedFoldersName: "Folders to skip",
    excludedFoldersDesc: "Comma-separated directory paths (e.g. templates, assets/protected). Or right-click any folder in file tree",
    excludeLockedRemoteName: "Skip protected server files",
    excludeLockedRemoteDesc: "Skip server files protected from deletion when finding unreferenced or duplicate files",
    openHubName: "Open File Master workspace",
    openHubDesc: "Check links, organize files, and view vault statistics",
    btnOpenHub: "Open File Master",
    // About Footer
    aboutTitle: "About File Master",
    aboutDesc: "Manage attachments and links in Obsidian, with optional self-hosted file storage and sharing.",
    aboutAuthor: "Author",
    aboutRepo: "GitHub Repository",
    aboutFeedback: "Report an Issue",
    aboutFeedbackLink: "Open GitHub Issues",
    aboutChangelog: "Changelog",
    aboutServerCompat: "Server Compatibility",
    aboutPluginVersion: "Plugin Version",
    aboutServerVersion: "Server Version",
    aboutLicense: "License",
    aboutServerStatus: "Connected Server",
    aboutServerOffline: "Offline",
    // Context Menus
    menuMigrateFolder: "\u{1F4C1} File Master: Upload attachments in this folder...",
    menuRemoveExclusion: "\u{1F4C1} File Master: Include this folder in scans",
    menuAddExclusion: "\u{1F4C1} File Master: Skip this folder in scans",
    menuUploadCloud: "\u{1F4C1} File Master: Upload to server and update links",
    menuUploadProtected: "\u{1F4C1} File Master: Upload to protected server folder",
    menuCopyRaw: "\u{1F4C1} File Master: Copy original file URL ({name})",
    menuCopyWebp: "\u{1F4C1} File Master: Copy WebP URL",
    menuDownloadToVault: "\u{1F4C1} File Master: Download to vault and update links ({name})",
    menuLockRemote: "\u{1F4C1} File Master: Protect from deletion ({name})",
    menuActiveNoteGroup: "\u{1F4C1} File Master: Active note",
    menuActiveNoteMigrate: "\u{1F4C1} File Master: Upload attachments in this note",
    menuActiveNoteDownload: "\u{1F4C1} File Master: Download server files in this note",
    menuActiveNoteAstro: "\u{1F4C1} File Master: Copy this note with WebP links",
    menuActiveNoteRefreshCache: "\u{1F4C1} File Master: Refresh local image cache",
    menuSubMigrate: "Upload attachments in this note",
    menuSubDownload: "Download server files in this note",
    menuSubAstro: "Copy this note with WebP links",
    menuSubRefreshCache: "Refresh local image cache",
    // Command Palette
    cmdOpenHub: "Open File Master",
    cmdScanHealth: "Check broken links",
    cmdScanOrphan: "Find unreferenced files",
    cmdScanDuplicate: "Find duplicate files",
    cmdBatchMigrate: "Batch upload",
    cmdVaultAnalytics: "Vault overview",
    cmdMigrateActiveNote: "Upload attachments in this note",
    cmdDownloadActiveNote: "Download server files in this note",
    cmdCopyAstroLinks: "Copy full note (replace images with WebP links)",
    cmdRemoteGallery: "Browse server files",
    cmdRemoteGalleryView: "Browse server files in sidebar",
    // Notices & Modals
    scanPreparing: "\u23F3 Preparing scan...",
    noticeProtectedRemote: "Protected server file from deletion: {name}",
    noticeLockFailed: "\u274C Lock failed: {err}",
    noticeSaveCancelled: "Attachment saving cancelled",
    noticeRemoteUnreachable: "Could not reach the server ({err}). Showing unreferenced vault files only.",
    noticeReportGenerated: "\u{1F4C4} Generated report in vault root: {path}",
    noticeRemoteDeleteFailed: "\u274C Failed to delete remote file ({name}): {err}",
    noticeCleanupComplete: "Processed {local} vault files and {remote} server files.",
    noticeCannotOpenFile: "Cannot open file: {path}",
    noticeUploadingFile: 'Uploading "{name}"...',
    noticeMigrateSuccess: 'Uploaded "{name}" to the server{protected} and updated links in {docs} notes.',
    noticeMigrateFailed: "\u274C Upload migration failed ({name}): {err}",
    noticeDownloadingFile: '\u23F3 Downloading remote "{name}" to vault...',
    noticeDownloadedToVault: 'Saved "{name}" to the vault ({path}) and updated links in {docs} notes.',
    noticeDownloadFailed: "\u274C Failed to download to vault: {err}",
    noticeDownloadedBatch: "\u{1F389} Downloaded {count} remote attachment(s) to vault and updated links!",
    noticeBatchMigrateSuccess: "Uploaded {count} files and updated {docs} notes{trashed}.",
    noticeBatchMigrateTrashedPart: ", and moved {trashed} local files to trash",
    noticeNoteMigrateSuccess: "Uploaded {count} attachments in this note and updated its links.",
    noticeDedupSafetyWarning: "Updated {modified} notes and processed {local} vault files and {remote} server files. Kept {skipped} files that are still referenced.",
    noticeDedupSuccess: "Updated {modified} notes and processed {local} vault files and {remote} server files.",
    previewTitle: "File preview: {name}",
    previewTitleLabel: "File preview",
    previewFilenameLabel: "Filename",
    previewRename: "Rename",
    previewLinksTitle: "Copy links",
    previewSourceLocal: "Local vault",
    previewSourceRemote: "Server",
    previewMeta: "{source} \xB7 Path: {path} \xB7 Size: {size}",
    previewPathLabel: "Path",
    previewSizeLabel: "File size",
    previewCopyMarkdown: "Copy Markdown",
    previewCopyUrl: "Copy file URL",
    previewInsert: "Insert into note",
    previewProtected: "Protected from deletion",
    previewUnprotected: "Deletion protection removed",
    previewLockFailed: "Could not change protection: {err}",
    previewDeleteFailed: "Could not move file: {err}",
    previewOpenBrowser: "Open in browser",
    previewNonImageTip: "This is a .{ext} file. Open it in Obsidian or your browser.",
    btnOpenInObsidian: "\u{1F4C2} Open in Obsidian",
    btnOpenRawInBrowser: "Open original file in browser",
    noteRefsTitle: '\u{1F517} Notes Referencing "{name}" ({count})',
    noteRefsNone: "This file is currently not referenced by any notes.",
    notePreviewHint: "Hover over a note name or Preview button to preview it.",
    btnOpenNote: "Open note",
    btnPreview: "Preview",
    noteRefsNotFound: "Note not found: {path}",
    thumbEnlargeTooltip: "Click to enlarge preview",
    thumbDetailsTooltip: "View file details",
    orphanSelectRequired: "Please select at least one file to clean.",
    dupSelectTypeRequired: "Please select at least one file type to compare.",
    btnConfirm: "Confirm",
    noticeInstantUpload: "An identical file already exists on the server. Reused its link.",
    // Asset Processing Progress & Result Modal
    destProcessingTitle: "Processing attachment...",
    destProbeChecking: "Checking whether this file is already on the server...",
    destUploadingRemote: "Uploading to server...",
    destSavingLocal: "Saving to local vault...",
    destResultTitle: "Attachment processed",
    uploadReusedBadge: "Server file selected",
    uploadReusedDesc: "Used the server version instead of this file and generated its link.",
    destInstantBadge: "Identical content reused",
    destInstantDesc: "Reused the existing server file without uploading its content again.",
    destSuccessBadge: "Uploaded to server",
    destLocalBadge: "Saved to vault",
    destInsertedNotice: "\u2705 Reference inserted at cursor in active note",
    destLabelRawUrl: "Raw URL:",
    destLabelPubUrl: "Public WebP URL:",
    destLabelLocalPath: "Local Vault Path:",
    destLabelMarkdown: "Markdown Reference:",
    destBtnCopy: "Copy",
    destBtnCopied: "Copied!",
    destBtnDone: "Done",
    destProcessingError: "\u274C Processing Failed: {err}",
    // Wizard Results & Active Note Modal
    transferUploaded: "Successfully uploaded {count} attachments",
    transferDownloaded: "Successfully downloaded {count} attachments",
    scanChooseScopeAgain: "Choose scope again",
    batchResultErrorTitle: "Upload failed",
    batchResultListTitle: "Migrated Assets ({count})",
    batchFailuresTitle: "Upload Failures ({count})",
    batchExportReport: "\u{1F4C4} Export report to vault root",
    batchOpenReport: "\u{1F4C2} Open Report",
    batchReportExported: "\u2705 Report Generated",
    dupResultTitle: "Duplicate files merged",
    dupResultDesc: "Updated {modified} notes and processed {local} vault files and {remote} server files{skipped}.",
    dupResultSkipped: "; kept {count} files that are still referenced",
    orphanResultTitle: "Unreferenced files processed",
    orphanResultDesc: "Processed {count} files: {local} in the vault and {remote} on the server.",
    activeNoteModalTitle: "Current note",
    activeNoteMigrateTitle: "Upload attachments in this note",
    activeNoteDownloadTitle: "Download server files in this note",
    activeNoteStep1Desc: "Choose attachments to upload ({count})",
    activeNoteBtnLockOff: "Protect file",
    activeNoteBtnLockOn: "Protected",
    activeNoteLockExplain: "Protected files are skipped during cleanup.",
    activeNoteDeleteLocalOpt: "Delete local files after upload (move to trash)",
    activeNoteOnlyCurrentRef: "Only this note",
    activeNoteInspectOtherRefs: "Click to view other notes referencing this attachment",
    activeNoteSyncOtherUploadOpt: "Also update links in other notes referencing the same attachment ({count} other note(s))",
    activeNoteSyncOtherUploadHintOn: "\u2705 Sync enabled: Other notes referencing this attachment will also be updated to the server URL, so deleting the local file will not break any links.",
    activeNoteSyncOtherUploadHintOff: "\u{1F6E1}\uFE0F Sync disabled: Only this note will be updated. Local files still referenced by other notes will be automatically kept to prevent broken links.",
    activeNoteSyncOtherDownloadOpt: "Also update the same server links in other notes to local links ({count} other note(s))",
    activeNoteSyncOtherDownloadHintOn: "\u2705 Sync enabled: Identical server links in other notes will also be updated to the local file.",
    activeNoteSyncOtherDownloadHintOff: "\u2139\uFE0F Sync disabled: Only links in this note will be updated; other notes will keep their server links.",
    activeNoteDownOtherRefsTitle: "\u{1F517} Attachment links also appear in {count} other note(s)",
    activeNoteDownOtherRefsDesc: "These server attachments are also referenced in other notes. Confirm files to download and whether to sync links in other notes:",
    activeNoteStartUpload: "Upload ({count})",
    activeNoteStartDownload: "Download ({count})",
    activeNoteSelectRequired: "Please select at least one attachment to process",
    activeNoteFailedTitle: "\u26A0\uFE0F {failed} attachment(s) failed to upload",
    activeNoteDownFailedTitle: "\u26A0\uFE0F {failed} attachment(s) failed to download",
    activeNoteFailedTooLarge: "File too large (exceeds server 100 MB limit)",
    activeNoteFailedAuth: "Invalid or unauthorized API token. Check server settings.",
    activeNoteFailedNotFound: "File not found on server (404)",
    activeNoteFailedNetwork: "Could not connect to server. Check network or server status.",
    activeNoteDownConflictTitle: "\u26A0\uFE0F Found {count} duplicate or same-named local file(s)",
    activeNoteDownConflictDesc: "Local filenames and contents have been compared. Choose files to download and how to handle matches:",
    activeNoteDownTagHashAndName: "Same name and content",
    activeNoteDownTagHashOnly: "\u26A1 Identical content exists locally (SHA-256 match)",
    activeNoteDownTagConflict: "\u26A0\uFE0F Same filename exists (different content)",
    activeNoteDownTagReady: "\u2705 Ready to download",
    activeNoteDownTargetLabel: "Target path: {path}",
    activeNoteDownExistingMatchLabel: "Matched local file: {path}",
    activeNoteDownStrategyTitle: "How to handle duplicate or same-named files",
    activeNoteDownOptReuse: "Reuse existing local file (skip download and update note links)",
    uploadConflictTitle: "File Already Exists",
    uploadConflictDesc: '"{name}" already exists on the server. Compare both files below and choose how to proceed:',
    uploadConflictLocal: "File to upload",
    uploadConflictLocalSource: "Not uploaded yet",
    uploadConflictRemote: "Existing file",
    uploadConflictActionTitle: "Action",
    uploadConflictReplaceHint: "Overwriting moves the previous server file to the recycle bin, and notes linking to it will show the new file.",
    uploadConflictLockedHint: "The server file is protected and cannot be overwritten.",
    uploadConflictReservedHint: "This name belongs to a renamed file or active alias (permanently reserved even after deletion to prevent link hijacking) and cannot be overwritten. Please choose another filename.",
    uploadConflictBtnRename: "Rename & upload",
    uploadConflictDescRename: "Upload under a new name and keep the existing server file.",
    uploadConflictNewFilenameLabel: "New filename",
    uploadConflictRenameExists: '"{name}" already exists \u2014 try another name',
    uploadConflictRenameAvailable: "Name available",
    uploadConflictTargetChanged: "The existing file changed or was removed. Check again before choosing an action.",
    uploadConflictCheckUnavailable: "Unable to check right now; will verify on upload",
    uploadConflictChecking: "Checking\u2026",
    uploadConflictBtnUseRemote: "Use existing file",
    uploadConflictDescUseRemote: "Use the server version instead of this file and insert its link. No file is uploaded.",
    uploadConflictBtnReplace: "Overwrite existing file",
    uploadConflictDescReplace: "Move the old file to the recycle bin, where it can be restored before automatic cleanup. Existing links will show the uploaded content.",
    uploadConflictBtnSaveLocal: "Save to local vault",
    uploadConflictDescSaveLocal: "Save this file in your local vault and insert a local link instead.",
    uploadBatchConflictTitle: "{count} filename conflict(s) on the server. Choose how to handle them:",
    uploadBatchOptRename: "Auto-rename & upload (keep both files)",
    uploadBatchOptReuse: "Use existing remote file (keep remote and update note links)",
    uploadBatchOptReplace: "Overwrite server files (old files go to the recycle bin; protected files remain unfinished)",
    uploadBatchOptSkip: "Keep local file (skip upload)",
    activeNoteDownOptRename: "Keep both and auto-rename (download and save as a new copy)",
    activeNoteDownOptOverwrite: "Overwrite existing local file (download and replace existing file)",
    activeNoteResultListTitle: "Processed attachments ({count})",
    activeNoteBadgeDownloaded: "\u2705 Downloaded",
    activeNoteBadgeReused: "\u{1F517} Reused local file",
    activeNoteBadgeOverwritten: "\u{1F504} Overwritten",
    activeNoteBadgeUploaded: "\u2601\uFE0F Uploaded",
    activeNoteBadgeTrashedLocal: "\u{1F5D1}\uFE0F Local file trashed",
    activeNoteBadgeTrashFailed: "\u26A0\uFE0F Cleanup failed",
    activeNoteTrashFailedNotice: "\u26A0\uFE0F Upload succeeded, but {count} local file(s) failed to be moved to trash.",
    activeNoteBadgeKeptForOtherRefs: "\u{1F6E1}\uFE0F Kept (used in {count} other note(s))",
    activeNoteBadgeSyncedNotes: "\u{1F517} Updated {count} other note(s)",
    activeNoteScanning: "\u23F3 Scanning attachments referenced in active note...",
    activeNoteProcessing: "\u23F3 Processing ({current}/{total}): {name}...",
    activeNoteNoLocal: "\u26A0\uFE0F No local attachments found in active note",
    activeNoteNoRemote: "No server file links in this note",
    // Remote Asset Gallery UI
    galleryTitle: "Server files",
    galleryViewTitle: "Server files",
    galleryPaginationLabel: "File list pagination",
    galleryLoading: "Loading server files...",
    galleryLoadFail: "Could not load server files: {err}",
    gallerySearchPlaceholder: "Search filenames...",
    galleryFolderLabel: "Folder",
    galleryAllFolders: "All folders",
    galleryAllTypes: "All types",
    gallerySelectedFolders: "{count} folders",
    gallerySelectedTypes: "{count} types",
    galleryClearFilters: "Clear",
    galleryTypeLabel: "Type",
    galleryFilterImage: "Images",
    galleryFilterAudio: "Audio",
    galleryFilterOther: "Others",
    gallerySortLabel: "Sort",
    gallerySortLargest: "Largest first",
    gallerySortSmallest: "Smallest first",
    gallerySortNameForward: "Name A\u2013Z",
    gallerySortNameReverse: "Name Z\u2013A",
    gallerySortMostViewed: "Most viewed",
    gallerySortLeastViewed: "Least viewed",
    gallerySortTimeDesc: "Newest first",
    gallerySortTimeAsc: "Oldest first",
    gallerySortSizeDesc: "Size: Largest first",
    gallerySortSizeAsc: "Size: Smallest first",
    gallerySortNameAsc: "Filename: A to Z",
    gallerySortNameDesc: "Filename: Z to A",
    gallerySortHitsDesc: "Hits: Most viewed",
    gallerySortHitsAsc: "Hits: Least viewed",
    galleryHits: "Hits",
    galleryStats: "{count} files \xB7 {size} total",
    galleryEmpty: "No matching files",
    galleryBtnRefresh: "Refresh",
    galleryBtnPreview: "Preview",
    galleryBtnInsert: "Insert into note",
    galleryBtnCopyRaw: "Original URL",
    galleryBtnCopyWebp: "WebP URL",
    galleryBtnCopyMd: "Markdown",
    galleryBtnUrl: "URL",
    galleryTrackRaw: "Original",
    galleryTrackWebp: "WebP",
    galleryModeRaw: "Original",
    galleryModeWebp: "WebP",
    galleryInsertFormatLabel: "Insert format",
    copyRawUrl: "Copy original URL",
    noticeCopied: "\u2705 Link copied",
    hubTaskInProgress: "Transfer in progress",
    hubTaskResumeUpload: "Resume pending upload",
    hubTaskResumeRename: "Resume pending rename",
    galleryDefaultLinkName: "Default link when browsing files",
    galleryDefaultLinkDesc: "Used when inserting or copying files from the sidebar or Hub. Falls back to the original when WebP is unavailable.",
    galleryLayoutGrid: "Grid View",
    galleryLayoutList: "List View",
    galleryCopied: "Copied!",
    galleryInserted: "\u2705 Inserted markdown reference into active note",
    galleryInsertedRaw: "\u2705 Inserted raw original image reference into active note",
    galleryInsertedWebp: "\u2705 Inserted WebP optimized image reference into active note",
    galleryOpenNoteFirst: "Please open a markdown note in the editor first",
    galleryBtnLock: "Lock",
    galleryBtnUnlock: "Unlock",
    galleryBtnDelete: "Move to trash",
    galleryDeleteConfirm: 'Move server file "{name}" to trash?\nLinks to this file in notes will stop working.',
    galleryDeleteSuccess: '\u2705 Successfully moved "{name}" to trash',
    // Operation & Debug Logs
    opLogTitle: "Operation & debug logs",
    opLogDesc: "View recent actions and errors, or copy and export the log.",
    opLogBtnOpen: "View logs",
    opLogFilterAll: "All entries",
    opLogFilterErrors: "Warnings & errors only",
    opLogSearchPlaceholder: "Search logs or filenames...",
    opLogEmpty: "No matching log entries found",
    opLogCopyAll: "\u{1F4CB} Copy all logs",
    opLogCopiedNotice: "\u2705 Copied diagnostic & operation logs to clipboard",
    opLogExportFile: "\u{1F4E5} Export log file (.log)",
    opLogClear: "\u{1F5D1}\uFE0F Clear logs",
    opLogClearedNotice: "Cleared operation logs",
    opLogPathHint: "Logs are saved in the plugin folder ({path}) and will never appear in the vault tree or trigger scans.",
    cmdOpenOpLogs: "View operation & debug logs",
    closeBtn: "Close"
  }
};
function getEffectiveLanguage(lang) {
  var _a, _b;
  if (lang === "zh" || lang === "en") {
    return lang;
  }
  try {
    const obsLang = typeof import_obsidian3.getLanguage === "function" && (0, import_obsidian3.getLanguage)() || typeof document !== "undefined" && ((_a = document.documentElement) == null ? void 0 : _a.lang) || typeof window !== "undefined" && ((_b = window.localStorage) == null ? void 0 : _b.getItem("language")) || typeof navigator !== "undefined" && navigator.language || "en";
    return String(obsLang).toLowerCase().startsWith("zh") ? "zh" : "en";
  } catch (e) {
    return "en";
  }
}
function translateUi(lang, key, params = {}) {
  const effective = getEffectiveLanguage(lang);
  const dict = UI_STRINGS[effective] || UI_STRINGS.zh;
  let str = dict[key] || UI_STRINGS.en[key] || UI_STRINGS.zh[key] || key;
  for (const [k, v] of Object.entries(params)) {
    str = str.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
  }
  return str;
}

// src/ui/navigation.js
var modalHeaders = /* @__PURE__ */ new WeakMap();
function modalChrome(modal) {
  var _a, _b, _c;
  const root = modal.modalEl;
  if (!root) return null;
  let chrome = modalHeaders.get(root);
  if (!chrome) {
    root.addClass("fm-ui", "fm-has-chrome");
    const nativeClose = root.querySelector(".modal-header-button, .modal-close-button, .modal-close");
    if (nativeClose) {
      nativeClose.hidden = true;
      nativeClose.style.display = "none";
    }
    const nativeHeader = root.querySelector(".modal-header");
    if (nativeHeader && !((_a = nativeHeader.textContent) == null ? void 0 : _a.trim())) nativeHeader.style.display = "none";
    const nativeTitle = root.querySelector(".modal-title");
    if (nativeTitle && !((_b = nativeTitle.textContent) == null ? void 0 : _b.trim())) nativeTitle.style.display = "none";
    const bar = root.createDiv({ cls: "fm-modal-nav" });
    const close = bar.createEl("button", { attr: { type: "button" } });
    close.addClass("fm-modal-close");
    const closeLabel = ((_c = modal.plugin) == null ? void 0 : _c.t("closeBtn")) || translateUi("auto", "closeBtn") || "Close";
    close.setAttribute("aria-label", closeLabel);
    close.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      modal.close();
    };
    (0, import_obsidian4.setIcon)(close, "x");
    const title = bar.createDiv({ cls: "fm-modal-title", attr: { tabindex: "-1" } });
    bar.appendChild(close);
    root.prepend(bar);
    chrome = { bar, title, close };
    modalHeaders.set(root, chrome);
  }
  return chrome;
}
var nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
async function openModal(modal) {
  if (!modal) return;
  await nextFrame();
  modalChrome(modal);
  modal.open();
  return modal;
}
var HubNavigator = class {
  constructor(host, home) {
    this.host = host;
    this.home = home;
    this.chrome = modalChrome(host);
    this.baseClass = host.modalEl.className;
    this.active = true;
    this.busy = false;
    this.child = null;
  }
  async show(child) {
    if (!this.active || this.busy || this.child) return;
    this.busy = true;
    this.home.hidden = true;
    const panel = this.host.contentEl.createDiv({ cls: "fm-hub-page" });
    child.contentEl = panel;
    child.modalEl = this.host.modalEl;
    child.fromHub = true;
    child.hubAction = this.host.currentAction;
    child.returnToHub = () => this.back();
    child.close = () => this.host.close();
    this.child = child;
    this.host.modalEl.removeClass("fm-hub-dialog");
    this.host.modalEl.addClass("fm-hub-child");
    this.chrome.title.empty();
    child.headingEl = this.chrome.title;
    child.detachedFromHub = false;
    child.contentEl = panel.createDiv({ cls: "fm-module-body" });
    try {
      await child.onOpen();
      if (this.active && this.child === child) this.chrome.title.focus();
    } catch (error) {
      if (this.active && this.child === child) {
        this.back();
        new import_obsidian4.Notice(error.message || String(error));
      }
    } finally {
      this.busy = false;
    }
  }
  cleanupChild() {
    var _a, _b;
    const child = this.child;
    this.child = null;
    if (!child) return;
    child.detachedFromHub = true;
    child.headingEl = null;
    try {
      (_a = child.onClose) == null ? void 0 : _a.call(child);
    } finally {
      (_b = child.contentEl.parentElement) == null ? void 0 : _b.remove();
      this.host.modalEl.className = this.baseClass;
      this.chrome.title.empty();
      if (this.host.homeHeading) this.chrome.title.appendChild(this.host.homeHeading);
    }
  }
  back() {
    var _a, _b, _c;
    if (!this.active) return;
    this.cleanupChild();
    this.busy = false;
    this.home.hidden = false;
    (_b = (_a = this.host).refreshTasks) == null ? void 0 : _b.call(_a);
    (_c = this.host.lastAction) == null ? void 0 : _c.focus();
  }
  async leave(action, prepare = async () => {
  }) {
    if (!this.active || this.busy) return;
    this.busy = true;
    let closed = false;
    try {
      const ready = await prepare();
      if (!this.active) return;
      this.host.close();
      closed = true;
      await nextFrame();
      await action(ready);
    } catch (error) {
      if (closed) this.host.open();
      new import_obsidian4.Notice(error.message || String(error));
    } finally {
      this.busy = false;
    }
  }
  dispose() {
    this.active = false;
    this.cleanupChild();
  }
};
function modalTitle(modal, text, symbol = "") {
  const target = modalChrome(modal).title;
  target.empty();
  if (symbol) {
    const row = target.createDiv({ cls: "fm-module-heading" });
    (0, import_obsidian4.setIcon)(row.createSpan({ cls: "fm-module-heading-icon" }), symbol);
    return row.createEl("h3", { text, cls: "fm-module-heading-title" });
  }
  return target.createEl("h3", { text, cls: "fm-module-heading-title" });
}
function moduleHeading(modal, target, { title, symbol, step, total } = {}) {
  var _a, _b, _c;
  const heading = modal.detachedFromHub ? target : modal.headingEl || ((_a = modalChrome(modal)) == null ? void 0 : _a.title) || target;
  if (heading !== target) heading.empty();
  const row = heading.createDiv({ cls: "fm-module-heading" });
  (0, import_obsidian4.setIcon)(row.createSpan({ cls: "fm-module-heading-icon" }), ((_b = modal.hubAction) == null ? void 0 : _b.icon) || symbol || "files");
  row.createEl("h3", { text: ((_c = modal.hubAction) == null ? void 0 : _c.title) || modal.plugin.t(title), cls: "fm-module-heading-title" });
  if (step && total) row.createSpan({ text: `${step}/${total}`, cls: "fm-module-heading-step", attr: { "aria-label": modal.plugin.t("stepOf", { current: step, total }) } });
  return row;
}

// src/plugin/vault-utils.js
function isDocFile2(app, file) {
  return isDocFile(file, app);
}
function isScannableDocFile(plugin, file) {
  return Boolean(file) && isDocFile2(plugin.app, file) && !isReportFile(file.name);
}
function isExcalidrawFile2(app, file, content = null) {
  return isExcalidrawFile(file, app, content);
}
function reloadOpenExcalidrawViews(plugin, filePath) {
  var _a, _b;
  if (!filePath || !((_a = plugin.app) == null ? void 0 : _a.workspace)) return;
  try {
    const leaves = plugin.app.workspace.getLeavesOfType("excalidraw");
    for (const leaf of leaves) {
      const viewFile = (_b = leaf.view) == null ? void 0 : _b.file;
      if (viewFile && (viewFile.path === filePath || viewFile.name === filePath)) {
        if (typeof leaf.view.reload === "function") {
          leaf.view.reload();
        } else if (typeof leaf.rebuildView === "function") {
          leaf.rebuildView();
        } else if (typeof leaf.setViewState === "function") {
          const state = leaf.getViewState();
          leaf.setViewState(state);
        }
      }
    }
  } catch (err) {
    console.warn("[FileMaster] Could not reload Excalidraw view:", err);
  }
}
async function safeModifyFileContent(plugin, tfile, transformFn) {
  let changed = false;
  if (typeof plugin.app.vault.process === "function") {
    await plugin.app.vault.process(tfile, (data) => {
      const next = transformFn(data);
      if (next !== data) changed = true;
      return next;
    });
  } else {
    const orig = await plugin.app.vault.read(tfile);
    const next = transformFn(orig);
    if (next !== orig) {
      await plugin.app.vault.modify(tfile, next);
      changed = true;
    }
  }
  if (changed && isExcalidrawFile2(plugin.app, tfile)) {
    reloadOpenExcalidrawViews(plugin, tfile.path);
  }
  return changed;
}
function openModalSafely(modal) {
  return openModal(modal).catch((error) => {
    new import_obsidian5.Notice(error.message || String(error));
  });
}
async function runAttachmentOperation(plugin, task, signal) {
  if (plugin.attachmentOperationRunning) throw new Error(plugin.t("transferBusy"));
  plugin.attachmentOperationRunning = true;
  const controller = new AbortController();
  const cancelled = () => controller.abort();
  if (signal == null ? void 0 : signal.aborted) cancelled();
  else signal == null ? void 0 : signal.addEventListener("abort", cancelled, { once: true });
  plugin.activeTransferController = controller;
  try {
    return await task(controller.signal);
  } finally {
    signal == null ? void 0 : signal.removeEventListener("abort", cancelled);
    plugin.activeTransferController = null;
    plugin.attachmentOperationRunning = false;
  }
}
function updateSidebarRibbonButton(plugin) {
  if (plugin.sidebarRibbonEl) {
    plugin.sidebarRibbonEl.remove();
    plugin.sidebarRibbonEl = null;
  }
  if (plugin.settings.enableSidebarButton === false) {
    return;
  }
  plugin.sidebarRibbonEl = plugin.addRibbonIcon(
    "layers",
    plugin.t("hubTitle"),
    () => {
      const FileMasterHubModal2 = requireModal("FileMasterHubModal");
      openModalSafely(new FileMasterHubModal2(plugin.app, plugin));
    }
  );
}
function normalizeFolderPath(folderPath) {
  return String(folderPath || "").replace(/^\/+|\/+$/g, "");
}
function normalizeFolderList(folders) {
  if (!Array.isArray(folders)) return [];
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const raw of folders) {
    const clean = normalizeFolderPath(raw);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}
function getExcludedLocalFolderList(settings) {
  return normalizeFolderList(
    String((settings == null ? void 0 : settings.excludedLocalFolders) || "").split(/[,;\n]+/).map((s) => s.trim())
  );
}
function isLocalPathExcluded(settings, filePath) {
  const p = String(filePath || "").replace(/^\/+/, "");
  const list = getExcludedLocalFolderList(settings);
  return list.some((folder) => p === folder || p.startsWith(folder + "/"));
}
function createDefaultFolderScope(settings, initialInclude = []) {
  return {
    includeFolders: normalizeFolderList(Array.isArray(initialInclude) ? initialInclude : [initialInclude]),
    excludeFolders: getExcludedLocalFolderList(settings)
  };
}
function resolveLocalFolderScope(settings, options = null) {
  const hasExplicitInclude = Array.isArray(options == null ? void 0 : options.includeFolders);
  const legacyPrefix = normalizeFolderPath(options == null ? void 0 : options.folderPrefix);
  const includeFolders = hasExplicitInclude ? normalizeFolderList(options.includeFolders) : legacyPrefix ? [legacyPrefix] : [];
  let excludeFolders;
  if (Array.isArray(options == null ? void 0 : options.excludeFolders)) {
    excludeFolders = normalizeFolderList(options.excludeFolders);
  } else if (!hasExplicitInclude && legacyPrefix) {
    excludeFolders = [];
  } else {
    excludeFolders = getExcludedLocalFolderList(settings);
  }
  return { includeFolders, excludeFolders };
}
function matchesLocalFolderScope(filePath, scope) {
  const p = String(filePath || "").replace(/^\/+/, "");
  const include = (scope == null ? void 0 : scope.includeFolders) || [];
  const exclude = (scope == null ? void 0 : scope.excludeFolders) || [];
  if (include.length > 0 && !include.some((folder) => p === folder || p.startsWith(folder + "/"))) {
    return false;
  }
  if (exclude.length > 0 && exclude.some((folder) => p === folder || p.startsWith(folder + "/"))) {
    return false;
  }
  return true;
}
async function toggleLocalFolderExclusion(plugin, folderPath) {
  const clean = normalizeFolderPath(folderPath);
  if (!clean) return;
  const list = getExcludedLocalFolderList(plugin.settings);
  const idx = list.indexOf(clean);
  if (idx > -1) {
    list.splice(idx, 1);
    new import_obsidian5.Notice(plugin.t("noticeExclRemoved", { path: clean }));
  } else {
    list.push(clean);
    new import_obsidian5.Notice(plugin.t("noticeExclAdded", { path: clean }));
  }
  plugin.settings.excludedLocalFolders = list.join(", ");
  await plugin.saveSettings();
}
function getAllVaultFolderPaths(app) {
  var _a, _b, _c;
  const folderSet = /* @__PURE__ */ new Set();
  const files = ((_b = (_a = app == null ? void 0 : app.vault) == null ? void 0 : _a.getFiles) == null ? void 0 : _b.call(_a)) || [];
  for (const f of files) {
    const parentPath = ((_c = f.parent) == null ? void 0 : _c.path) && f.parent.path !== "/" ? f.parent.path : typeof f.path === "string" && f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "";
    if (!parentPath) continue;
    const parts = parentPath.split("/").filter(Boolean);
    let acc = "";
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      folderSet.add(acc);
    }
  }
  return [...folderSet].sort();
}
function revokeBlobUrl(url) {
  if (typeof url === "string" && url.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(url);
    } catch (e) {
    }
  }
}
function clearHeicPreviewCache(plugin) {
  if (plugin == null ? void 0 : plugin.heicPreviewPending) {
    plugin.heicPreviewPending.clear();
  }
  if (!(plugin == null ? void 0 : plugin.heicPreviewCache)) return;
  for (const url of plugin.heicPreviewCache.values()) {
    revokeBlobUrl(url);
  }
  plugin.heicPreviewCache.clear();
}
async function refreshRemoteImageCache(plugin, targetUrls = []) {
  var _a, _b;
  const normalizeUrlKey = (u) => {
    const base = String(u || "").split("#")[0].split("?")[0];
    try {
      return decodeURIComponent(base);
    } catch (e) {
      return base;
    }
  };
  const stripRefreshParam = (u) => String(u || "").replace(/([?&])_fm_refresh=\d+&?/g, "$1").replace(/[?&]$/, "");
  const targets = new Set((Array.isArray(targetUrls) ? targetUrls : []).filter(Boolean).map(normalizeUrlKey));
  const isTargeted = targets.size > 0;
  if (!isTargeted) {
    clearHeicPreviewCache(plugin);
  }
  const serverBase = typeof (plugin == null ? void 0 : plugin.getCleanServerUrl) === "function" ? plugin.getCleanServerUrl() : "";
  const urlsToReload = new Set(isTargeted ? targetUrls.filter(Boolean).map(stripRefreshParam) : []);
  const matchedImages = [];
  const workspace = (_a = plugin == null ? void 0 : plugin.app) == null ? void 0 : _a.workspace;
  const leaves = [];
  if (typeof (workspace == null ? void 0 : workspace.iterateAllLeaves) === "function") {
    workspace.iterateAllLeaves((leaf) => leaves.push(leaf));
  } else if (typeof (workspace == null ? void 0 : workspace.getLeavesOfType) === "function") {
    leaves.push(...workspace.getLeavesOfType("markdown") || []);
  }
  for (const leaf of leaves) {
    const container = (_b = leaf == null ? void 0 : leaf.view) == null ? void 0 : _b.containerEl;
    if (!(container == null ? void 0 : container.querySelectorAll)) continue;
    for (const img of container.querySelectorAll("img")) {
      const src = img.getAttribute("src") || img.src || "";
      if (!/^https?:\/\//i.test(src)) continue;
      const cleanSrc = stripRefreshParam(src);
      const key = normalizeUrlKey(cleanSrc);
      const hit = isTargeted ? targets.has(key) : serverBase ? key.startsWith(normalizeUrlKey(serverBase)) : false;
      if (hit) {
        urlsToReload.add(cleanSrc);
        matchedImages.push({ img, cleanSrc });
      }
    }
  }
  if (typeof fetch === "function" && urlsToReload.size > 0) {
    const list = [...urlsToReload];
    for (let i = 0; i < list.length; i += 6) {
      await Promise.all(list.slice(i, i + 6).map(
        (url) => fetch(url, { cache: "reload" }).catch(() => null)
      ));
    }
  }
  const bust = Date.now();
  for (const { img, cleanSrc } of matchedImages) {
    const [baseAndQuery, hash = ""] = cleanSrc.split("#");
    const sep = baseAndQuery.includes("?") ? "&" : "?";
    const nextSrc = `${baseAndQuery}${sep}_fm_refresh=${bust}${hash ? `#${hash}` : ""}`;
    try {
      img.src = nextSrc;
    } catch (e) {
    }
  }
  return { refreshedUrls: urlsToReload.size, refreshedImages: matchedImages.length };
}
async function getOrCreateHeicPreviewUrl(plugin, tfile, ext) {
  var _a;
  if (!plugin || !tfile || plugin.isUnloading) return null;
  const cacheKey = `${tfile.path}:${((_a = tfile.stat) == null ? void 0 : _a.mtime) || 0}`;
  const existing = plugin.heicPreviewCache.get(cacheKey);
  if (existing) return existing;
  if (!plugin.heicPreviewPending) plugin.heicPreviewPending = /* @__PURE__ */ new Map();
  const inFlight = plugin.heicPreviewPending.get(cacheKey);
  if (inFlight) return inFlight;
  const task = (async () => {
    const buf = await plugin.app.vault.readBinary(tfile);
    if (plugin.isUnloading) return null;
    const previewUrl = await convertBufferToPreviewUrl(buf, ext, plugin);
    if (!previewUrl) return null;
    if (plugin.isUnloading) {
      revokeBlobUrl(previewUrl);
      return null;
    }
    const cached = plugin.heicPreviewCache.get(cacheKey);
    if (cached) {
      revokeBlobUrl(previewUrl);
      return cached;
    }
    if (plugin.heicPreviewCache.size >= 100) {
      const oldestKey = plugin.heicPreviewCache.keys().next().value;
      const oldestUrl = plugin.heicPreviewCache.get(oldestKey);
      plugin.heicPreviewCache.delete(oldestKey);
      revokeBlobUrl(oldestUrl);
    }
    plugin.heicPreviewCache.set(cacheKey, previewUrl);
    return previewUrl;
  })();
  plugin.heicPreviewPending.set(cacheKey, task);
  try {
    return await task;
  } finally {
    if (plugin.heicPreviewPending.get(cacheKey) === task) {
      plugin.heicPreviewPending.delete(cacheKey);
    }
  }
}
async function getItemPreviewUrl(plugin, item) {
  var _a;
  const ext = getExt(item.name);
  if (!IMAGE_EXTS.has(ext)) return null;
  if (typeof item.loadThumbUrl === "function") {
    return item.loadThumbUrl();
  }
  if (typeof item.loadPreviewUrl === "function") {
    return item.loadPreviewUrl();
  }
  if (item.source === "remote") {
    return ((_a = item.rawObj) == null ? void 0 : _a.rawUrl) || null;
  }
  const tfile = item.rawObj;
  if (!tfile) return null;
  if (NEEDS_TRANSCODE_IMAGE_EXTS.has(ext)) {
    return getOrCreateHeicPreviewUrl(plugin, tfile, ext);
  }
  return plugin.app.vault.getResourcePath(tfile);
}
function updateCommandNames(plugin) {
  var _a, _b;
  if (!plugin.pluginCommandDefs || !((_b = (_a = plugin.app) == null ? void 0 : _a.commands) == null ? void 0 : _b.commands)) return;
  for (const cmd of plugin.pluginCommandDefs) {
    const fullId = `${plugin.manifest.id}:${cmd.id}`;
    const registered = plugin.app.commands.commands[fullId];
    if (registered) {
      registered.name = plugin.t(cmd.nameKey);
    }
  }
}
function onLanguageChange(plugin) {
  var _a, _b, _c, _d, _e, _f;
  updateSidebarRibbonButton(plugin);
  updateCommandNames(plugin);
  for (const leaf of ((_c = (_b = (_a = plugin.app) == null ? void 0 : _a.workspace) == null ? void 0 : _b.getLeavesOfType) == null ? void 0 : _c.call(_b, VIEW_TYPE_REMOTE_GALLERY)) || []) {
    if ((_d = leaf.view) == null ? void 0 : _d.rebuild) leaf.view.rebuild();
    else (_f = (_e = leaf.view) == null ? void 0 : _e.render) == null ? void 0 : _f.call(_e);
  }
}
function getCompatibilityMessage(plugin, compat) {
  var _a, _b;
  if (!compat) return plugin.t(plugin.settings.serverVerified ? "serverVerifiedBadge" : "serverUnverifiedHint");
  switch (compat.status) {
    case "compatible":
      return plugin.t("compatStatusOk", { serverVer: compat.serverVersion, count: compat.assetCount || 0 });
    case "server_outdated":
      return plugin.t("compatStatusServerOld", { serverVer: compat.serverVersion, minServerVer: compat.minServerVersion });
    case "plugin_outdated":
      return plugin.t("compatStatusPluginOld", { minPluginVer: compat.minPluginVersion, currentVer: compat.pluginVersion });
    case "api_incompatible":
      return plugin.t("compatStatusApiIncompatible", { apiVer: (_a = compat.apiVersion) != null ? _a : "?", supportedVer: (_b = compat.supportedApiVersion) != null ? _b : 1 });
    case "auth_failed":
      return plugin.t("compatStatusAuthFail");
    case "token_missing":
      return plugin.t("compatStatusTokenMissing");
    case "server_error":
      return plugin.t("compatStatusServerError", { code: compat.statusCode || "" });
    default:
      return plugin.t("compatStatusOffline", { err: compat.error || "" });
  }
}
function reconcileGalleryLeaves(plugin) {
  var _a;
  if (plugin.isUnloading || plugin.reconcilingGalleryLeaves) return null;
  const workspace = plugin.app.workspace;
  const leaves = ((_a = workspace.getLeavesOfType) == null ? void 0 : _a.call(workspace, VIEW_TYPE_REMOTE_GALLERY)) || [];
  const keep = leaves.includes(workspace.activeLeaf) ? workspace.activeLeaf : leaves[0];
  plugin.reconcilingGalleryLeaves = true;
  try {
    for (const leaf of leaves) if (leaf !== keep) leaf.detach();
  } finally {
    plugin.reconcilingGalleryLeaves = false;
  }
  return keep || null;
}
async function initGalleryLeaf(plugin, reveal = false) {
  if (plugin.isUnloading || !plugin.isRemoteServerReady()) return null;
  const { workspace } = plugin.app;
  if (!plugin.galleryLeafPromise) {
    const pending = (async () => {
      let leaf2 = reconcileGalleryLeaves(plugin);
      if (!leaf2) {
        leaf2 = workspace.getRightLeaf(false);
        if (!leaf2) throw new Error(plugin.t("galleryPanelUnavailable"));
        await leaf2.setViewState({ type: VIEW_TYPE_REMOTE_GALLERY, active: false });
      }
      return leaf2;
    })();
    plugin.galleryLeafPromise = pending;
    pending.finally(() => {
      if (plugin.galleryLeafPromise === pending) plugin.galleryLeafPromise = null;
    }).catch(() => {
    });
  }
  const leaf = await plugin.galleryLeafPromise;
  if (!plugin.isUnloading && reveal && leaf) await workspace.revealLeaf(leaf);
  return leaf;
}
function insertMarkdownToActiveEditor(plugin, mdSnippet, successNotice, target = void 0) {
  const insertionTarget = target === void 0 ? captureInsertionTarget(plugin) : target;
  const result = insertLinkAtTarget(plugin, mdSnippet, insertionTarget, { appendNewlineOnEmptyLine: false });
  if (!result.inserted) {
    new import_obsidian5.Notice(result.reason);
    return false;
  }
  const leaf = insertionTarget.view.leaf;
  if (leaf) plugin.app.workspace.setActiveLeaf(leaf, { focus: true });
  if (successNotice) new import_obsidian5.Notice(successNotice);
  return true;
}

// src/url-rewrite.js
var escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
var decode = (value) => {
  try {
    return decodeURI(value);
  } catch (e) {
    return value;
  }
};
var encodeParens = (value) => String(value || "").replace(/\(/g, "%28").replace(/\)/g, "%29");
var lineAtOffset = (source, offset) => {
  let line = 1;
  for (let i = 0; i < offset; i++) if (source.charCodeAt(i) === 10) line++;
  return line;
};
function createUrlRewriter(mappings, serverUrl = "", onMatch = null) {
  const replacements = /* @__PURE__ */ new Map();
  const add = (from, to, reference = to) => {
    if (!from || !to || from === to) return;
    for (const [a, b] of [[from, to], [decode(from), decode(to)]]) {
      replacements.set(a, { text: b, reference });
      replacements.set(encodeURI(decode(a)), { text: encodeURI(decode(b)), reference });
      replacements.set(a.replace(/\//g, "\\/"), { text: b.replace(/\//g, "\\/"), reference });
    }
    for (const [a, b] of [
      [encodeParens(encodeURI(decode(from))), encodeParens(encodeURI(decode(to)))],
      [encodeParens(from), encodeParens(to)],
      [encodeParens(decode(from)), encodeParens(decode(to))]
    ]) {
      if (!a || !b || a === b) continue;
      if (!replacements.has(a)) replacements.set(a, { text: b, reference });
      const escapedA = a.replace(/\//g, "\\/");
      if (!replacements.has(escapedA)) replacements.set(escapedA, { text: b.replace(/\//g, "\\/"), reference });
    }
  };
  for (const { from, to } of mappings || []) {
    add(from, to);
    try {
      const oldUrl = new URL(from);
      let newUrl;
      try {
        newUrl = new URL(to);
      } catch (e) {
      }
      add(oldUrl.pathname, (newUrl == null ? void 0 : newUrl.pathname) || to, to);
      if (serverUrl) {
        const origin = new URL(serverUrl).origin;
        add(origin + oldUrl.pathname, newUrl ? origin + newUrl.pathname : to, to);
      }
    } catch (e) {
    }
  }
  const keys = [...replacements.keys()].sort((a, b) => b.length - a.length);
  if (!keys.length) return (text) => ({ text, count: 0 });
  const regex = new RegExp(keys.map(escape).join("|"), "g");
  return (input) => {
    let count = 0;
    const text = String(input).replace(regex, (match, offset, source) => {
      const before = source[offset - 1], after = source[offset + match.length];
      if (before && !/[\s\[\(<"'=:|]/.test(before)) return match;
      if (after && !/[?#\s\)\]}>"'\\|]/.test(after)) return match;
      const replacement = replacements.get(match);
      count++;
      onMatch == null ? void 0 : onMatch(replacement.reference, { match, offset, line: lineAtOffset(source, offset) });
      return replacement.text;
    });
    return { text, count };
  };
}

// src/ui/links.js
var import_obsidian6 = require("obsidian");
function hasOptimizedVariant(item) {
  if (!(item == null ? void 0 : item.pubUrl) || item.optimizationEnabled === false || item.isProcessableImage === false) return false;
  return item.isProcessableImage === true || IMAGE_EXTS.has(getExt(item.filename || item.name || ""));
}
function assetUrl(item, mode = "raw") {
  return mode === "webp" && hasOptimizedVariant(item) ? item.pubUrl : item.rawUrl || item.pubUrl;
}
function assetMarkdown(name, url) {
  const label = String(name).replace(/[\[\]\\]/g, (ch) => "\\" + ch);
  const destination = String(url).replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
  return IMAGE_EXTS.has(getExt(name)) ? `![${label}](${destination})` : `[${label}](${destination})`;
}
async function copyText(plugin, value, successKey = "galleryCopied", params = {}) {
  try {
    await navigator.clipboard.writeText(value);
    new import_obsidian6.Notice(plugin.t(successKey, params));
    return true;
  } catch (e) {
    new import_obsidian6.Notice(plugin.t("copyFailed"));
    return false;
  }
}

// src/plugin/remote-links.js
var referenceUrls = (item) => [.../* @__PURE__ */ new Set([item.rawUrl, item.pubUrl, ...item.referenceUrls || []])].filter(Boolean);
var decoded = (value) => {
  try {
    return decodeURI(value);
  } catch (e) {
  }
  return String(value || "").replace(/(?:%[0-9A-Fa-f]{2})+/g, (seq) => {
    try {
      return decodeURIComponent(seq);
    } catch (e) {
      return seq;
    }
  });
};
var encodeParens2 = (value) => String(value || "").replace(/\(/g, "%28").replace(/\)/g, "%29");
function remoteCandidateUrls(item, serverUrl = "") {
  let apiOrigin = "";
  try {
    apiOrigin = new URL(serverUrl).origin;
  } catch (e) {
  }
  const out = /* @__PURE__ */ new Set();
  const addVariants = (val) => {
    const dec = decoded(val);
    const enc = encodeURI(dec);
    out.add(val);
    out.add(dec);
    out.add(enc);
    out.add(encodeParens2(enc));
    out.add(encodeParens2(dec));
  };
  for (const value of referenceUrls(item)) {
    addVariants(value);
    try {
      const parsed = new URL(value);
      if (apiOrigin && parsed.origin !== apiOrigin) {
        const apiUrl = `${apiOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
        addVariants(apiUrl);
      }
    } catch (e) {
    }
  }
  return [...out].filter(Boolean);
}
function findRemoteAsset(items, reference, serverUrl = "") {
  let source, apiOrigin;
  try {
    source = new URL(reference);
  } catch (e) {
    return null;
  }
  try {
    apiOrigin = new URL(serverUrl).origin;
  } catch (e) {
  }
  return items.find((item) => referenceUrls(item).some((value) => {
    let candidate;
    try {
      candidate = new URL(value);
    } catch (e) {
      return false;
    }
    return decoded(source.pathname) === decoded(candidate.pathname) && (source.origin === candidate.origin || source.origin === apiOrigin);
  })) || null;
}
function createAssetLinkRewriter(items, serverUrl = "", mode = "webp") {
  const mappings = items.flatMap((item) => referenceUrls(item).map((from) => ({ from, to: assetUrl(item, mode) })));
  return createUrlRewriter(mappings, serverUrl);
}

// src/references.js
function normalizeRelativeLinksInText(input, docPath = "", knownPaths = null, resolveLink = null) {
  const text = String(input || "");
  if (!text) return text;
  return replaceMarkdownAndWikiLinks(text, {
    onWikiLink(link) {
      const id = resolveVaultLinkIdentity(link.rawTarget, {
        docPath,
        knownPaths,
        resolveLink,
        linkKind: "wikilink",
        allowExtensionlessMd: true,
        allowDocPathlessFallback: false
      });
      const nextTarget = id && id.kind === "path" ? id.path : decodeValidPercentRuns(link.rawTarget);
      if (nextTarget === link.rawTarget) return link.whole;
      const prefix = link.isEmbed ? "!" : "";
      const suffix = link.label !== void 0 ? `${link.escapedPipe || ""}|${link.label}` : "";
      return `${prefix}[[${nextTarget}${link.fragment || ""}${suffix}]]`;
    },
    onMarkdownLink(link) {
      const id = resolveVaultLinkIdentity(link.rawTarget, {
        docPath,
        knownPaths,
        resolveLink,
        linkKind: "markdown",
        allowExtensionlessMd: true,
        allowDocPathlessFallback: false
      });
      let nextTarget = null;
      if (id && id.kind === "path") {
        nextTarget = id.path;
      } else if (!/^(?:https?:|ftp:|mailto:|obsidian:|tel:|data:|#|\/\/)/i.test(link.rawTarget) && link.rawTarget.includes("%")) {
        nextTarget = decodeValidPercentRuns(link.rawTarget);
      }
      if (!nextTarget) return link.whole;
      const prefix = link.isEmbed ? "!" : "";
      const fullHref = `${nextTarget}${link.query || ""}${link.fragment || ""}`;
      const formattedHref = /[\s()]/.test(fullHref) || link.angleWrapped ? `<${fullHref}>` : fullHref;
      return `${prefix}[${link.label || ""}](${formattedHref}${link.titlePart || ""})`;
    }
  });
}
function normalizeExcalidrawEmbeddedLines(text, docPath, knownPaths, resolveLink) {
  const sectionRegex = /(^##\s+Embedded [Ff]iles\s*?\r?\n)([\s\S]*?)(?=(?:\r?\n## |\r?\n%%|\r?\n# |$))/m;
  const match = sectionRegex.exec(text);
  if (!match) return text;
  const header = match[1];
  const body = match[2];
  const updatedBody = body.split("\n").map((line) => {
    const lineMatch = line.match(/^([a-zA-Z0-9_-]+:\s*)(.+)$/);
    if (!lineMatch) return line;
    const prefix = lineMatch[1];
    const val = lineMatch[2].trim();
    if (!val || /^!?\[\[|^!?\[|^https?:\/\//i.test(val)) return line;
    const id = resolveVaultLinkIdentity(val, {
      docPath,
      knownPaths,
      resolveLink,
      allowExtensionlessMd: false,
      allowDocPathlessFallback: false
    });
    const nextVal = id && id.kind === "path" ? id.path : decodeValidPercentRuns(val);
    return `${prefix}[[${nextVal}]]`;
  }).join("\n");
  return text.slice(0, match.index) + header + updatedBody + text.slice(match.index + match[0].length);
}
function prepareDocumentTextForLocalScan(rawText, docPath = "", knownPaths = null, resolveLink = null) {
  const src = String(rawText || "");
  if (!src) return "";
  if (docPath && docPath.toLowerCase().endsWith(".canvas")) {
    try {
      const parsed = JSON.parse(src);
      if (parsed && typeof parsed === "object" && Array.isArray(parsed.nodes)) {
        const chunks = [];
        for (const node of parsed.nodes) {
          if (!node || typeof node !== "object") continue;
          if (node.type === "file" && typeof node.file === "string" && node.file.trim()) {
            const rawFile = node.file.trim();
            let resolvedFile = decodeValidPercentRuns(rawFile);
            if (resolvedFile.startsWith("./") || resolvedFile.startsWith("../")) {
              resolvedFile = resolveRelativePosixPath(docPath, resolvedFile) || resolvedFile;
            } else {
              resolvedFile = resolvedFile.replace(/^\.?\//, "");
            }
            chunks.push(`![[${resolvedFile}]]`);
          } else if (node.type === "text" && typeof node.text === "string" && node.text) {
            const noCode2 = stripMarkdownCodeSegments(node.text);
            const noRemote2 = stripRemoteReferenceText(noCode2);
            chunks.push(normalizeRelativeLinksInText(noRemote2, docPath, knownPaths, resolveLink));
          }
        }
        return chunks.join("\n");
      }
    } catch (e) {
    }
  }
  const noCode = stripMarkdownCodeSegments(src);
  const noRemote = stripRemoteReferenceText(noCode);
  const normalized = normalizeRelativeLinksInText(noRemote, docPath, knownPaths, resolveLink);
  return normalizeExcalidrawEmbeddedLines(normalized, docPath, knownPaths, resolveLink);
}
function isAllowedWhitespacePrefix(text, start) {
  let k = start - 1;
  while (k >= 0 && (text[k] === " " || text[k] === "	")) k--;
  return k < 0 || /[\[\(<"':\r\n]/.test(text[k]);
}
function createTextReferenceMatcher(patterns, onMatch = null) {
  const nodes = [{ next: /* @__PURE__ */ new Map(), fail: 0, outputs: [] }];
  for (const pattern of patterns) {
    const value = String(pattern.value || "").toLowerCase();
    if (!value) continue;
    let state = 0;
    for (let i = 0; i < value.length; i++) {
      const char = value[i];
      if (!nodes[state].next.has(char)) {
        nodes[state].next.set(char, nodes.length);
        nodes.push({ next: /* @__PURE__ */ new Map(), fail: 0, outputs: [] });
      }
      state = nodes[state].next.get(char);
    }
    nodes[state].outputs.push({ ...pattern, length: value.length });
  }
  const queue = [...nodes[0].next.values()];
  for (let head = 0; head < queue.length; head++) {
    const state = queue[head];
    for (const [char, next] of nodes[state].next) {
      queue.push(next);
      let fallback = nodes[state].fail;
      while (fallback && !nodes[fallback].next.has(char)) fallback = nodes[fallback].fail;
      nodes[next].fail = nodes[fallback].next.get(char) || 0;
      nodes[next].outputs = nodes[next].outputs.concat(nodes[nodes[next].fail].outputs);
    }
  }
  return (input) => {
    const text = String(input || "").toLowerCase();
    const found = /* @__PURE__ */ new Set();
    let state = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      while (state && !nodes[state].next.has(char)) state = nodes[state].fail;
      state = nodes[state].next.get(char) || 0;
      const matchedHere = onMatch && nodes[state].outputs.length ? /* @__PURE__ */ new Set() : null;
      for (const pattern of nodes[state].outputs) {
        const start = i + 1 - pattern.length;
        if (pattern.wiki) {
          if (!/[\]|#\\]/.test(text[i + 1] || "")) continue;
        } else if (pattern.boundary) {
          if (start > 0) {
            const prev = text[start - 1];
            if (prev === "/" || prev === "\\") {
              if (!pattern.allowSlashBoundary) continue;
            } else if (prev === " " || prev === "	") {
              if (!isAllowedWhitespacePrefix(text, start)) continue;
            } else if (!/[\[\(<"':\r\n]/.test(prev)) {
              continue;
            }
          }
          if (i + 1 < text.length && !/[\]\)>"'|#?\\\s]/.test(text[i + 1])) continue;
        }
        found.add(pattern.id);
        if (matchedHere && !matchedHere.has(pattern.id)) {
          onMatch(pattern.id);
          matchedHere.add(pattern.id);
        }
      }
    }
    return found;
  };
}
function stripRemoteReferenceText(input) {
  return String(input || "").replace(/!?\[[^\]]*\]\(\s*(?:<https?:\/\/[^>]+>|https?:\/\/(?:[^()\s]|\([^()\s]*\))+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/gi, "").replace(/https?:\/\/(?:[^\s)"'\]>]+|\([^\s)"'\]>]*\))+/gi, "");
}
function createLocalReferenceMatcher(files, isDrawing, onMatch = null) {
  const patterns = [];
  for (const file of files) {
    patterns.push({ value: file.path, id: file.path, boundary: true, allowSlashBoundary: false });
    if (file.name && file.name !== file.path) {
      patterns.push({ value: file.name, id: file.path, boundary: true, allowSlashBoundary: false });
    }
    if (file.extension === "md" || file.extension === "excalidraw" || isDrawing(file)) {
      const base = file.basename || getBaseName(file.name);
      patterns.push({ value: `[[${base}`, id: file.path, wiki: true });
      if (file.path.includes("/")) {
        const pathWithoutExt = file.path.replace(/\.(md|excalidraw)$/i, "");
        patterns.push({ value: `[[${pathWithoutExt}`, id: file.path, wiki: true });
      }
    }
  }
  return createTextReferenceMatcher(patterns, onMatch);
}
function addReference(index, target, source) {
  if (target === source) return;
  if (!index.has(target)) index.set(target, /* @__PURE__ */ new Set());
  index.get(target).add(source);
}

// src/plugin/vault-scans.js
var import_obsidian7 = require("obsidian");
var MAX_PLUGIN_CONFIG_BYTES = 2 * 1024 * 1024;
var IGNORED_PLUGIN_CONFIG_KEYS = /* @__PURE__ */ new Set(["publishedFiles", "bookmarkMetadataCache"]);
function extractPluginConfigStrings(value, out, depth = 0) {
  if (depth > 16 || value == null) return;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed) out.push(trimmed);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) extractPluginConfigStrings(item, out, depth + 1);
    return;
  }
  if (typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (depth === 0 && IGNORED_PLUGIN_CONFIG_KEYS.has(key)) continue;
      extractPluginConfigStrings(child, out, depth + 1);
    }
  }
}
async function readPluginConfigDocuments(plugin, signal) {
  var _a, _b, _c, _d;
  const adapter = (_b = (_a = plugin == null ? void 0 : plugin.app) == null ? void 0 : _a.vault) == null ? void 0 : _b.adapter;
  if (!adapter || typeof adapter.list !== "function" || typeof adapter.read !== "function") {
    return [];
  }
  const configDir = String(plugin.app.vault.configDir || ".obsidian").replace(/\/+$/, "");
  const pluginsDir = `${configDir}/plugins`;
  const selfId = String(((_c = plugin == null ? void 0 : plugin.manifest) == null ? void 0 : _c.id) || "file-master").toLowerCase();
  let listing;
  try {
    listing = await adapter.list(pluginsDir);
  } catch (e) {
    return [];
  }
  const folders = Array.isArray(listing == null ? void 0 : listing.folders) ? listing.folders : [];
  const docs = [];
  for (const folder of folders) {
    if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
    const folderName = ((_d = String(folder || "").split("/").pop()) == null ? void 0 : _d.toLowerCase()) || "";
    if (!folderName || folderName === selfId) continue;
    const dataPath = `${folder}/data.json`;
    try {
      if (typeof adapter.exists === "function" && !await adapter.exists(dataPath)) {
        continue;
      }
      if (typeof adapter.stat === "function") {
        const st = await adapter.stat(dataPath);
        if (st && typeof st.size === "number" && st.size > MAX_PLUGIN_CONFIG_BYTES) {
          continue;
        }
      }
      const raw = await adapter.read(dataPath);
      if (!raw || raw.length > MAX_PLUGIN_CONFIG_BYTES) continue;
      let text = raw;
      try {
        const parsed = JSON.parse(raw);
        const strings = [];
        extractPluginConfigStrings(parsed, strings, 0);
        text = strings.join("\n");
      } catch (e) {
      }
      if (text) {
        docs.push({ file: null, path: dataPath, rawText: text });
      }
    } catch (e) {
    }
  }
  return docs;
}
async function buildVaultReferenceSnapshot(plugin, scanCtx = {}) {
  var _a, _b, _c;
  const {
    signal,
    onProgress,
    freshRead = false,
    includeDocContents = true,
    includePluginConfigs = false
  } = scanCtx || {};
  const revision = plugin.referenceRevision || 0;
  const allFiles = plugin.app.vault.getFiles();
  const knownPaths = new Set(allFiles.map((f) => String(f.path || "").toLowerCase()));
  const docFiles = allFiles.filter((f) => isScannableDocFile(plugin, f));
  const matchLocal = createLocalReferenceMatcher(allFiles, (file) => isExcalidrawFile2(plugin.app, file));
  const localReferences = /* @__PURE__ */ new Map();
  const docContents = [];
  for (let i = 0; i < docFiles.length; i++) {
    if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
    const doc = docFiles[i];
    if (i % 25 === 0) {
      onProgress == null ? void 0 : onProgress(i + 1, docFiles.length, doc.path);
      await new Promise((r) => setTimeout(r, 0));
    }
    const rawText = freshRead ? await plugin.app.vault.read(doc) : await plugin.app.vault.cachedRead(doc);
    const docResolveLink = ((_b = (_a = plugin.app) == null ? void 0 : _a.metadataCache) == null ? void 0 : _b.getFirstLinkpathDest) ? (ref) => {
      const dest = plugin.app.metadataCache.getFirstLinkpathDest(ref, doc.path);
      return dest ? dest.path : null;
    } : null;
    const prepared = prepareDocumentTextForLocalScan(rawText, doc.path, knownPaths, docResolveLink);
    for (const target of matchLocal(prepared)) {
      addReference(localReferences, target, doc.path);
    }
    if (includeDocContents) {
      docContents.push({
        file: doc,
        path: doc.path,
        rawText
      });
    }
  }
  if (!freshRead) {
    const resolvedLinks = plugin.app.metadataCache.resolvedLinks || {};
    for (const [sourcePath, targets] of Object.entries(resolvedLinks)) {
      if (isReportFile(sourcePath)) {
        continue;
      }
      for (const targetPath of Object.keys(targets || {})) {
        addReference(localReferences, targetPath, sourcePath);
      }
    }
  }
  if (includePluginConfigs) {
    const configDocs = await readPluginConfigDocuments(plugin, signal);
    for (const cfgDoc of configDocs) {
      for (const target of matchLocal(cfgDoc.rawText)) {
        addReference(localReferences, target, cfgDoc.path);
      }
      if (includeDocContents) {
        docContents.push(cfgDoc);
      }
    }
  }
  return {
    docContents,
    localReferences,
    revision,
    signal,
    serverUrl: ((_c = plugin == null ? void 0 : plugin.getCleanServerUrl) == null ? void 0 : _c.call(plugin)) || "",
    stable: revision === (plugin.referenceRevision || 0)
  };
}
function isReferenceSnapshotCurrent(plugin, snapshot) {
  return snapshot.stable && snapshot.revision === (plugin.referenceRevision || 0);
}
async function indexRemoteReferences(items, snapshot, serverUrl = "") {
  var _a;
  const effectiveServerUrl = serverUrl || snapshot.serverUrl || "";
  const patterns = [];
  for (const item of items) {
    const id = `${item.year}/${item.month}/${item.filename}`;
    const legacy = `${item.year}/${item.month}/${getBaseName(item.filename)}.webp`;
    const candidates = [id, encodeURI(id), legacy, encodeURI(legacy), ...remoteCandidateUrls(item, effectiveServerUrl)];
    for (const value of new Set(candidates)) {
      if (value) patterns.push({ value, id });
    }
  }
  const match = createTextReferenceMatcher(patterns);
  snapshot.remoteReferences = new Map(items.map((item) => [`${item.year}/${item.month}/${item.filename}`, /* @__PURE__ */ new Set()]));
  for (let i = 0; i < snapshot.docContents.length; i++) {
    if ((_a = snapshot.signal) == null ? void 0 : _a.aborted) throw new Error("SCAN_ABORTED");
    if (i % 25 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    const doc = snapshot.docContents[i];
    for (const id of match(doc.rawText)) addReference(snapshot.remoteReferences, id, doc.path);
    if (doc.rawText.includes("%")) {
      const decodedText = decodeValidPercentRuns(doc.rawText);
      if (decodedText !== doc.rawText) {
        for (const id of match(decodedText)) addReference(snapshot.remoteReferences, id, doc.path);
      }
    }
  }
}
function findReferencingNotesForLocalFile(tfile, snapshot) {
  return [...snapshot.localReferences.get(tfile.path) || []];
}
function findReferencingNotesForRemoteItem(remoteItem, snapshot) {
  return [...snapshot.remoteReferences.get(`${remoteItem.year}/${remoteItem.month}/${remoteItem.filename}`) || []];
}
async function scanUnusedFiles(plugin, options, scanCtx = {}) {
  var _a;
  const { signal, onProgress } = scanCtx || {};
  const snapshot = await plugin.buildVaultReferenceSnapshot({
    signal,
    onProgress,
    includeDocContents: Boolean(options == null ? void 0 : options.scanRemote),
    includePluginConfigs: true
  });
  const allowedGroups = /* @__PURE__ */ new Set();
  if (options.typeNote) allowedGroups.add("note");
  if (options.typeImage) allowedGroups.add("image");
  if (options.typeAudio) allowedGroups.add("audio");
  if (options.typeOther) allowedGroups.add("other");
  const unusedList = [];
  if (options.scanLocal) {
    const folderScope = resolveLocalFolderScope(plugin.settings, options);
    const allFiles = plugin.app.vault.getFiles();
    for (let i = 0; i < allFiles.length; i++) {
      if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
      const f = allFiles[i];
      if (onProgress && i % 30 === 0) {
        onProgress(i + 1, allFiles.length, f.path);
        await new Promise((r) => setTimeout(r, 0));
      }
      if (isReportFile(f.name) || f.extension === "canvas") {
        continue;
      }
      if (!matchesLocalFolderScope(f.path, folderScope)) continue;
      const grp = getFileTypeGroup(f.extension);
      if (!allowedGroups.has(grp)) continue;
      const refs = findReferencingNotesForLocalFile(f, snapshot);
      if (refs.length === 0) {
        unusedList.push({
          id: `local:${f.path}`,
          source: "local",
          typeGroup: grp,
          name: f.name,
          displayPath: f.path,
          size: ((_a = f.stat) == null ? void 0 : _a.size) || 0,
          rawObj: f,
          selected: true
        });
      }
    }
  }
  if (options.scanRemote) {
    try {
      if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
      const remoteFiles = await plugin.fetchRemoteFileList();
      await indexRemoteReferences(remoteFiles, snapshot);
      for (let i = 0; i < remoteFiles.length; i++) {
        if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
        const r = remoteFiles[i];
        if (onProgress && i % 30 === 0) {
          onProgress(i + 1, remoteFiles.length, r.filename);
          await new Promise((res) => setTimeout(res, 0));
        }
        if (plugin.settings.excludeLockedRemoteFiles && (r.locked || r.inProtectedFolder)) {
          continue;
        }
        const ext = getExt(r.filename);
        const grp = getFileTypeGroup(ext);
        if (!allowedGroups.has(grp)) continue;
        const refs = findReferencingNotesForRemoteItem(r, snapshot);
        if (refs.length === 0) {
          unusedList.push({
            id: `remote:${r.year}/${r.month}/${r.filename}`,
            source: "remote",
            typeGroup: grp,
            name: r.filename,
            displayPath: `${r.year}/${r.month}/${r.filename}`,
            size: r.size || 0,
            rawObj: r,
            selected: true
          });
        }
      }
    } catch (err) {
      if (err.message === "SCAN_ABORTED") throw err;
      if (!options.scanLocal) {
        throw err;
      }
      new import_obsidian7.Notice(plugin.t("noticeRemoteUnreachable", { err: err.message }));
    }
  }
  return unusedList;
}
async function exportOrphanReportToRoot(plugin, results) {
  const now = /* @__PURE__ */ new Date();
  const dateStr = formatDateTimestamp(now);
  const reportPath = `Unused_Files_Report_${dateStr}.md`;
  const localItems = results.filter((r) => r.source === "local");
  const remoteItems = results.filter((r) => r.source === "remote");
  const totalBytes = results.reduce((s, r) => s + (r.size || 0), 0);
  const lines = [
    `# \u{1F9F9} Unused Files Inspection Report (${dateStr})`,
    ``,
    `> Generated: ${now.toLocaleString("en-US")}  |  Total Unused Files: **${results.length}**  |  Total Reclaimable Space: **${formatBytes(totalBytes)}**`,
    ``
  ];
  lines.push(`## \u{1F4BB} 1. Local Vault Unused Files (${localItems.length})`);
  if (localItems.length === 0) {
    lines.push(`- No unused local files`);
  } else {
    for (const item of localItems) {
      lines.push(`- [[${item.displayPath}]] \u2014 \`${formatBytes(item.size)}\``);
    }
  }
  lines.push(``);
  lines.push(`## \u2601\uFE0F 2. Remote Server Unused Files (${remoteItems.length})`);
  if (remoteItems.length === 0) {
    lines.push(`- No unused remote files`);
  } else {
    for (const item of remoteItems) {
      lines.push(`- [${item.displayPath}](${item.rawObj.rawUrl}) \u2014 \`${formatBytes(item.size)}\``);
    }
  }
  await plugin.writeOrUpdateRootReport(reportPath, lines.join("\n"));
  new import_obsidian7.Notice(plugin.t("noticeReportGenerated", { path: reportPath }));
}
async function writeOrUpdateRootReport(plugin, reportPath, content) {
  const existing = plugin.app.vault.getAbstractFileByPath(reportPath);
  let targetFile;
  if (existing) {
    await plugin.app.vault.modify(existing, content);
    targetFile = existing;
  } else {
    targetFile = await plugin.app.vault.create(reportPath, content);
  }
  const leaf = plugin.app.workspace.getLeaf(false);
  if (leaf && targetFile) {
    await leaf.openFile(targetFile);
  }
}
async function cleanSelectedOrphans(plugin, selectedItems, onDone) {
  return runAttachmentOperation(plugin, () => cleanOrphanItems(plugin, selectedItems, onDone));
}
async function cleanOrphanItems(plugin, selectedItems, onDone) {
  const remoteToClean = selectedItems.filter((i) => i.source === "remote");
  const localToClean = selectedItems.filter((i) => i.source === "local");
  if (remoteToClean.length > 0) {
    const remoteBytes = remoteToClean.reduce((s, i) => s + (i.size || 0), 0);
    const confirmed = await new Promise((resolve) => {
      const ConfirmActionModal2 = requireModal("ConfirmActionModal");
      new ConfirmActionModal2(
        plugin.app,
        plugin.t("confirmRemoteOrphanTitle"),
        plugin.t("confirmRemoteOrphanMsg", { count: remoteToClean.length, size: formatBytes(remoteBytes) }),
        plugin.t("confirmRemoteOrphanBtn", { count: remoteToClean.length }),
        resolve
      ).open();
    });
    if (!confirmed) return;
  }
  let deletedLocal = 0;
  let deletedRemote = 0;
  let skipped = 0;
  const snapshot = await plugin.buildVaultReferenceSnapshot({ freshRead: true });
  await indexRemoteReferences(remoteToClean.map((item) => item.rawObj), snapshot);
  for (const item of localToClean) {
    if (!plugin.isReferenceSnapshotCurrent(snapshot)) {
      skipped++;
      continue;
    }
    if (findReferencingNotesForLocalFile(item.rawObj, snapshot).length) {
      skipped++;
      continue;
    }
    try {
      await plugin.app.vault.trash(item.rawObj, true);
      deletedLocal++;
    } catch (err) {
      console.error("Failed to delete local file:", err);
      plugin.logOperation("ERROR", "ORPHAN_CLEANUP", `Failed to move local file to trash: ${item.displayPath}`, { error: err.message });
    }
  }
  for (const item of remoteToClean) {
    if (!plugin.isReferenceSnapshotCurrent(snapshot)) {
      skipped++;
      continue;
    }
    if (findReferencingNotesForRemoteItem(item.rawObj, snapshot).length) {
      skipped++;
      continue;
    }
    try {
      await plugin.deleteRemoteFile(item.rawObj.year, item.rawObj.month, item.rawObj.filename);
      deletedRemote++;
    } catch (err) {
      new import_obsidian7.Notice(plugin.t("noticeRemoteDeleteFailed", { name: item.name, err: err.message }));
      plugin.logOperation("ERROR", "ORPHAN_CLEANUP", `Failed to delete remote file: ${item.displayPath}`, { error: err.message });
    }
  }
  plugin.logOperation("INFO", "ORPHAN_CLEANUP", `Cleaned unreferenced files: ${deletedLocal} local, ${deletedRemote} remote`, {
    files: selectedItems.map((i) => i.displayPath)
  });
  new import_obsidian7.Notice(plugin.t("noticeCleanupComplete", { local: deletedLocal, remote: deletedRemote }));
  if (onDone) onDone({ local: deletedLocal, remote: deletedRemote, skipped, total: deletedLocal + deletedRemote });
}
async function scanDuplicateGroups(plugin, scope, fileTypeOpts = null, scanCtx = {}) {
  var _a, _b;
  const { signal, onProgress } = scanCtx || {};
  const snapshot = await plugin.buildVaultReferenceSnapshot({ signal, onProgress });
  const hashMap = /* @__PURE__ */ new Map();
  const allowedGroups = /* @__PURE__ */ new Set();
  if (!fileTypeOpts) {
    allowedGroups.add("image");
    allowedGroups.add("audio");
    allowedGroups.add("other");
    allowedGroups.add("note");
  } else {
    if (fileTypeOpts.typeImage) allowedGroups.add("image");
    if (fileTypeOpts.typeAudio) allowedGroups.add("audio");
    if (fileTypeOpts.typeOther) allowedGroups.add("other");
    if (fileTypeOpts.typeNote) allowedGroups.add("note");
  }
  let localScanned = 0;
  let remoteScanned = 0;
  let remoteError = null;
  const addItem = (sha256, itemObj) => {
    if (!sha256) return;
    if (!hashMap.has(sha256)) hashMap.set(sha256, []);
    hashMap.get(sha256).push(itemObj);
  };
  const sizeBuckets = /* @__PURE__ */ new Map();
  const getBucket = (sz) => {
    let b = sizeBuckets.get(sz);
    if (!b) {
      b = { local: [], remote: [] };
      sizeBuckets.set(sz, b);
    }
    return b;
  };
  if (scope === "local" || scope === "both") {
    const folderScope = resolveLocalFolderScope(plugin.settings, fileTypeOpts || scanCtx);
    const allFiles = plugin.app.vault.getFiles();
    for (const f of allFiles) {
      if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
      if (isReportFile(f.name) || f.extension === "canvas") {
        continue;
      }
      if (!matchesLocalFolderScope(f.path, folderScope)) continue;
      const grp = getFileTypeGroup(f.extension);
      if (!allowedGroups.has(grp)) continue;
      const size = ((_a = f.stat) == null ? void 0 : _a.size) || 0;
      if (size <= 0) continue;
      getBucket(size).local.push(f);
    }
  }
  if (scope === "remote" || scope === "both") {
    try {
      if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
      const remoteFiles = await plugin.fetchRemoteFileList();
      await indexRemoteReferences(remoteFiles, snapshot);
      for (const r of remoteFiles) {
        if (!r.sha256) continue;
        const ext = getExt(r.filename);
        const grp = getFileTypeGroup(ext);
        if (!allowedGroups.has(grp)) continue;
        const size = r.size || 0;
        getBucket(size).remote.push(r);
      }
    } catch (err) {
      if (err.message === "SCAN_ABORTED") throw err;
      if (scope === "remote") {
        throw err;
      }
      remoteError = err.message;
    }
  }
  const bucketEntries = [...sizeBuckets.entries()];
  for (let bIdx = 0; bIdx < bucketEntries.length; bIdx++) {
    if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
    const [, bucket] = bucketEntries[bIdx];
    let hasConflict = false;
    if (scope === "both") {
      hasConflict = bucket.local.length + bucket.remote.length >= 2;
    } else if (scope === "local") {
      hasConflict = bucket.local.length >= 2;
    } else if (scope === "remote") {
      hasConflict = bucket.remote.length >= 2;
    }
    if (!hasConflict) continue;
    if (scope === "remote" || scope === "both") {
      for (const r of bucket.remote) {
        if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
        remoteScanned++;
        const ext = getExt(r.filename);
        const refNotes = findReferencingNotesForRemoteItem(r, snapshot);
        addItem(r.sha256, {
          id: `remote:${r.year}/${r.month}/${r.filename}`,
          source: "remote",
          name: r.filename,
          ext,
          displayPath: `${r.year}/${r.month}/${r.filename}`,
          size: r.size || 0,
          locked: Boolean(r.locked || r.inProtectedFolder),
          refNotes,
          rawObj: r
        });
      }
    }
    if (scope === "local" || scope === "both") {
      for (const f of bucket.local) {
        if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
        if (onProgress) {
          onProgress(bIdx + 1, bucketEntries.length, f.path);
        }
        const buf = await plugin.app.vault.readBinary(f);
        if (!buf || buf.byteLength === 0) continue;
        localScanned++;
        const sha256 = await computeSha256Hex(buf);
        const refNotes = findReferencingNotesForLocalFile(f, snapshot);
        addItem(sha256, {
          id: `local:${f.path}`,
          source: "local",
          name: f.name,
          ext: f.extension.toLowerCase(),
          displayPath: f.path,
          size: ((_b = f.stat) == null ? void 0 : _b.size) || buf.byteLength,
          locked: false,
          refNotes,
          rawObj: f
        });
      }
    }
  }
  const duplicateGroups = [];
  for (const [sha256, items] of hashMap.entries()) {
    if (items.length < 2) continue;
    duplicateGroups.push({
      sha256,
      size: items[0].size || 0,
      items,
      keepId: items[0].id
    });
  }
  return {
    groups: duplicateGroups,
    stats: { localScanned, remoteScanned, remoteError }
  };
}
async function exportDuplicateReportToRoot(plugin, groups) {
  const now = /* @__PURE__ */ new Date();
  const dateStr = formatDateTimestamp(now);
  const reportPath = `Duplicate_Files_Report_${dateStr}.md`;
  const lines = [
    `# \u{1F50D} Duplicate Files Inspection Report (${dateStr})`,
    ``,
    `> Generated: ${now.toLocaleString("en-US")}  |  Duplicate Groups: **${groups.length}**`,
    ``
  ];
  if (groups.length === 0) {
    lines.push(`\u{1F389} No duplicate files found.`);
  } else {
    groups.forEach((grp, idx) => {
      lines.push(`## Duplicate Group #${idx + 1} (\`${grp.sha256.slice(0, 12)}...\`, Size: ${formatBytes(grp.size)})`);
      for (const item of grp.items) {
        const isKeep = grp.keepId === item.id ? " **[Current Keep Selection]**" : "";
        const lockTag = item.locked ? " `\u{1F512} Protected`" : "";
        const linkStr = item.source === "local" ? `\u{1F4BB} Local: [[${item.displayPath}]]` : `\u2601\uFE0F Remote: [${item.displayPath}](${item.rawObj.rawUrl})`;
        const refsStr = item.refNotes.length > 0 ? `Referencing Notes: ${item.refNotes.map((n) => `[[${n}]]`).join(", ")}` : `No direct note references`;
        lines.push(`- ${linkStr}${lockTag}${isKeep} \u2014 (${refsStr})`);
      }
      lines.push(``);
    });
  }
  await plugin.writeOrUpdateRootReport(reportPath, lines.join("\n"));
  new import_obsidian7.Notice(plugin.t("noticeReportGenerated", { path: reportPath }));
}
async function exportBatchMigrateReportToRoot(plugin, summary) {
  const now = /* @__PURE__ */ new Date();
  const dateStr = formatDateTimestamp(now);
  const timeStr = now.toLocaleTimeString("zh-CN", { hour12: false });
  const reportPath = `Batch_Migrate_Report_${dateStr}.md`;
  const count = (summary == null ? void 0 : summary.count) || 0;
  const docs = (summary == null ? void 0 : summary.docs) || 0;
  const totalBytes = (summary == null ? void 0 : summary.totalBytes) || 0;
  const trashed = (summary == null ? void 0 : summary.trashed) || 0;
  const items = (summary == null ? void 0 : summary.processedItems) || [];
  const failures = (summary == null ? void 0 : summary.failures) || [];
  const trashFailures = (summary == null ? void 0 : summary.trashFailures) || [];
  const lines = [
    `# \u{1F680} \u6279\u91CF\u4E91\u7AEF\u8FC1\u79FB\u62A5\u544A / Batch Migration Report (${dateStr})`,
    ``,
    `> \u751F\u6210\u65F6\u95F4 / Generated: ${dateStr} ${timeStr}  |  \u6210\u529F\u8FC1\u79FB\u9644\u4EF6 / Uploaded: **${count}** (${formatBytes(totalBytes)})  |  \u66F4\u65B0\u7B14\u8BB0 / Notes Updated: **${docs}**  |  \u672C\u5730\u6E05\u7406 / Trashed: **${trashed}**`,
    ``,
    `## \u{1F4CA} \u8FC1\u79FB\u6C47\u603B\u7EDF\u8BA1 / Summary Statistics`,
    `- **\u6210\u529F\u4E0A\u4F20\u6587\u4EF6 (Total Uploaded)**: ${count} \u4E2A (${formatBytes(totalBytes)})`,
    `- **\u5F15\u7528\u94FE\u63A5\u5DF2\u66F4\u65B0\u7B14\u8BB0 (Notes Updated)**: ${docs} \u7BC7`,
    `- **\u672C\u5730\u539F\u6587\u4EF6\u5DF2\u79FB\u5165\u56DE\u6536\u7AD9 (Local Trashed)**: ${trashed} \u4E2A`,
    `- **\u4E0A\u4F20\u5931\u8D25\u9879 (Failed Uploads)**: ${failures.length} \u4E2A`,
    ...trashFailures.length > 0 ? [`- **\u672C\u5730\u6E05\u7406\u5931\u8D25\u9879 (Failed Local Cleanups)**: ${trashFailures.length} \u4E2A`] : [],
    ``,
    `## \u2601\uFE0F \u5DF2\u8FC1\u79FB\u9644\u4EF6\u6E05\u5355 / Migrated Assets (${items.length})`,
    ``
  ];
  if (items.length === 0) {
    lines.push(`- \u65E0\u5DF2\u8FC1\u79FB\u9644\u4EF6 / No assets were migrated.`);
  } else {
    lines.push(`| # | \u672C\u5730\u539F\u8DEF\u5F84 (Local Path) | \u670D\u52A1\u5668\u94FE\u63A5 (Remote URL) | \u6587\u4EF6\u5927\u5C0F (Size) | \u5F15\u7528\u6570 (Refs) |`);
    lines.push(`|---|---|---|---|---|`);
    items.forEach((item, idx) => {
      const localPath = item.localPath || item.displayPath || item.name;
      const remoteUrl = item.rawUrl || item.rawObj && item.rawObj.rawUrl || "";
      const sizeStr = formatBytes(item.size || 0);
      const refsCount = item.refNotesCount !== void 0 ? `${item.refNotesCount} \u7BC7` : "-";
      const remoteLink = remoteUrl ? `[${item.name || "Link"}](${remoteUrl})` : "-";
      lines.push(`| ${idx + 1} | \`${localPath}\` | ${remoteLink} | ${sizeStr} | ${refsCount} |`);
    });
  }
  if (failures.length > 0) {
    lines.push(``);
    lines.push(`## \u26A0\uFE0F \u4E0A\u4F20\u5931\u8D25\u9879 / Failed Uploads (${failures.length})`);
    lines.push(``);
    failures.forEach((f, idx) => {
      lines.push(`- **#${idx + 1}**: \`${f.path || f.name}\` (${formatBytes(f.size || 0)}) \u2014 \u9519\u8BEF\u539F\u56E0 / Reason: ${f.error}`);
    });
  }
  if (trashFailures.length > 0) {
    lines.push(``);
    lines.push(`## \u26A0\uFE0F \u672C\u5730\u6E05\u7406\u5931\u8D25\u9879 / Failed Local Cleanups (${trashFailures.length})`);
    lines.push(``);
    trashFailures.forEach((tf, idx) => {
      lines.push(`- **#${idx + 1}**: \`${tf.path}\` \u2014 \u9519\u8BEF\u539F\u56E0 / Reason: ${tf.error}`);
    });
  }
  lines.push(``);
  lines.push(`---`);
  lines.push(`*Generated by File Master Obsidian Plugin*`);
  await plugin.writeOrUpdateRootReport(reportPath, lines.join("\n"));
  new import_obsidian7.Notice(plugin.t("noticeReportGenerated", { path: reportPath }));
  return reportPath;
}

// src/plugin/logging.js
function getEffectiveLanguage2(settings) {
  return getEffectiveLanguage(settings == null ? void 0 : settings.language);
}
function t(plugin, key, params = {}) {
  return translateUi(getEffectiveLanguage2(plugin.settings), key, params);
}
function isRemoteServerReady(settings) {
  return Boolean((settings == null ? void 0 : settings.enableRemoteServer) && (settings == null ? void 0 : settings.serverVerified));
}
function getLogFilePath(plugin) {
  var _a, _b, _c, _d;
  const dir = ((_a = plugin.manifest) == null ? void 0 : _a.dir) || `${((_c = (_b = plugin.app) == null ? void 0 : _b.vault) == null ? void 0 : _c.configDir) || ".obsidian"}/plugins/${((_d = plugin.manifest) == null ? void 0 : _d.id) || "file-master"}`;
  return `${dir}/operation.log`;
}
async function loadOperationLogs(plugin) {
  var _a, _b;
  if (!Array.isArray(plugin.operationLogs)) {
    plugin.operationLogs = [];
  }
  try {
    const adapter = (_b = (_a = plugin.app) == null ? void 0 : _a.vault) == null ? void 0 : _b.adapter;
    const logPath = getLogFilePath(plugin);
    if (adapter && await adapter.exists(logPath)) {
      const raw = await adapter.read(logPath);
      const parsed = [];
      for (const line of String(raw || "").split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          parsed.push(JSON.parse(trimmed));
        } catch (e) {
        }
      }
      plugin.operationLogs = parsed.slice(-500);
    }
  } catch (e) {
  }
  return plugin.operationLogs;
}
async function saveOperationLogs(plugin) {
  const previous = plugin._logWriteQueue || Promise.resolve();
  const next = previous.then(async () => {
    var _a, _b;
    try {
      const adapter = (_b = (_a = plugin.app) == null ? void 0 : _a.vault) == null ? void 0 : _b.adapter;
      if (!adapter) return;
      const logPath = getLogFilePath(plugin);
      const lines = (plugin.operationLogs || []).slice(-500).map((entry) => JSON.stringify(entry));
      await adapter.write(logPath, lines.join("\n") + (lines.length ? "\n" : ""));
    } catch (e) {
    }
  });
  plugin._logWriteQueue = next.catch(() => {
  });
  return next;
}
function logOperation(plugin, level, action, summary, details = null) {
  if (!Array.isArray(plugin.operationLogs)) {
    plugin.operationLogs = [];
  }
  const now = /* @__PURE__ */ new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const ts = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const entry = {
    ts,
    level: String(level || "INFO").toUpperCase(),
    action: String(action || "GENERAL"),
    summary: String(summary || "")
  };
  if (details && typeof details === "object" && Object.keys(details).length > 0) {
    entry.details = details;
  }
  plugin.operationLogs.push(entry);
  if (plugin.operationLogs.length > 500) {
    plugin.operationLogs = plugin.operationLogs.slice(-500);
  }
  saveOperationLogs(plugin);
}
async function clearOperationLogs(plugin) {
  plugin.operationLogs = [];
  await saveOperationLogs(plugin);
}
function formatLogsForExport(plugin) {
  var _a, _b, _c;
  const version = ((_a = plugin.manifest) == null ? void 0 : _a.version) || "1.0.2";
  const serverStatus = plugin.lastServerCompatStatus ? `${plugin.lastServerCompatStatus.status} (server v${plugin.lastServerCompatStatus.serverVersion || "?"})` : ((_b = plugin.settings) == null ? void 0 : _b.enableRemoteServer) ? "unverified" : "disabled";
  const header = [
    `# File Master Diagnostic & Operation Logs`,
    `# Plugin Version: v${version}`,
    `# Exported At: ${(/* @__PURE__ */ new Date()).toISOString()}`,
    `# Server Status: ${serverStatus}`,
    `# Excluded Local Folders: ${((_c = plugin.settings) == null ? void 0 : _c.excludedLocalFolders) || "(none)"}`,
    `# Total Entries: ${(plugin.operationLogs || []).length}`,
    `------------------------------------------------------------`
  ];
  const body = (plugin.operationLogs || []).map((e) => {
    const detailStr = e.details ? ` | ${JSON.stringify(e.details)}` : "";
    return `[${e.ts}] [${e.level}] [${e.action}] ${e.summary}${detailStr}`;
  });
  return [...header, ...body].join("\n");
}

// src/transfers.js
function throwIfTransferCancelled(signal) {
  if (signal == null ? void 0 : signal.aborted) throw Object.assign(new Error("TRANSFER_CANCELLED"), { name: "AbortError" });
}
function transferDelay(ms, signal) {
  return new Promise((resolve, reject) => {
    const cancelled = () => {
      clearTimeout(timer);
      reject(Object.assign(new Error("TRANSFER_CANCELLED"), { name: "AbortError" }));
    };
    const timer = setTimeout(() => {
      signal == null ? void 0 : signal.removeEventListener("abort", cancelled);
      resolve();
    }, ms);
    if (signal == null ? void 0 : signal.aborted) cancelled();
    else signal == null ? void 0 : signal.addEventListener("abort", cancelled, { once: true });
  });
}
async function requestWithBackoff(request, { signal, delay = transferDelay, maxRetries = 4 } = {}) {
  var _a, _b;
  for (let attempt = 0; ; attempt++) {
    throwIfTransferCancelled(signal);
    let response;
    try {
      response = await request();
      if (attempt >= maxRetries || ![429, 500, 502, 503, 504].includes(response.status)) return response;
    } catch (err) {
      if ((signal == null ? void 0 : signal.aborted) || attempt >= maxRetries || err.name === "AbortError") throw err;
    }
    const headers = (response == null ? void 0 : response.headers) || {};
    const retryAfter = (_a = headers["retry-after"]) != null ? _a : headers["Retry-After"];
    let wait = retryAfter !== void 0 && Number.isFinite(Number(retryAfter)) ? Number(retryAfter) * 1e3 : Number.isFinite(Date.parse(retryAfter)) ? Math.max(0, Date.parse(retryAfter) - Date.now()) : null;
    if (wait === null && (response == null ? void 0 : response.status) === 429) {
      try {
        if ((_b = response.json) == null ? void 0 : _b.retryAfter) wait = Number(response.json.retryAfter) * 1e3;
      } catch (e) {
      }
    }
    await delay(Math.min(12e4, Math.max(250, wait != null ? wait : 1e3 * 2 ** attempt + Math.random() * 250)), signal);
  }
}
async function rewriteAttachmentPairs(plugin, pairs, documentPaths = null) {
  const snapshot = await plugin.buildVaultReferenceSnapshot({ freshRead: true });
  const remoteItems = pairs.filter((p) => p.removeItem.source === "remote").map((p) => p.removeItem.rawObj);
  if (remoteItems.length) await indexRemoteReferences(remoteItems, snapshot);
  const allowed = documentPaths ? new Set(documentPaths) : null;
  const byDocument = /* @__PURE__ */ new Map();
  const changedPaths = new Map(pairs.map((pair) => [pair, []]));
  for (const pair of pairs) {
    const refs = pair.removeItem.source === "local" ? findReferencingNotesForLocalFile(pair.removeItem.rawObj, snapshot) : findReferencingNotesForRemoteItem(pair.removeItem.rawObj, snapshot);
    for (const path of refs) {
      if (allowed && !allowed.has(path)) continue;
      if (!byDocument.has(path)) byDocument.set(path, []);
      byDocument.get(path).push(pair);
    }
  }
  const modified = /* @__PURE__ */ new Set();
  for (const doc of snapshot.docContents) {
    const relevant = byDocument.get(doc.path);
    if (!relevant) continue;
    const changedPairs = /* @__PURE__ */ new Set();
    const changed = await safeModifyFileContent(plugin, doc.file, (current) => {
      let next = current;
      for (const pair of relevant) {
        const updated = plugin.rewriteContentLinks(next, pair.removeItem, pair.keepItem, doc.path);
        if (updated !== next) changedPairs.add(pair);
        next = updated;
      }
      return next;
    });
    if (changed) {
      modified.add(doc.path);
      for (const pair of changedPairs) changedPaths.get(pair).push(doc.path);
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return { modified, changedPaths };
}
function migrationCheckpointPath(plugin) {
  return getLogFilePath(plugin).replace(/operation\.log$/, "migration-pending.json");
}
var checkpointQueues = /* @__PURE__ */ new WeakMap();
function serializeCheckpoint(plugin, task) {
  const key = plugin && typeof plugin === "object" ? plugin : null;
  if (!key) return Promise.resolve().then(task);
  const prev = checkpointQueues.get(key) || Promise.resolve();
  const next = prev.catch(() => {
  }).then(task);
  checkpointQueues.set(key, next);
  return next;
}
function isValidCheckpointIdentity(expected) {
  if (!expected || typeof expected !== "object") return false;
  if (typeof expected.operationId === "string" && expected.operationId.trim().length > 0) return true;
  if (typeof expected.raw === "string" && expected.raw.length > 0) return true;
  return false;
}
async function checkpointMatchesDisk(adapter, path, expected) {
  if (!isValidCheckpointIdentity(expected)) return false;
  let currentRaw = "";
  try {
    currentRaw = await adapter.read(path);
  } catch (e) {
    return false;
  }
  if (typeof expected.operationId === "string" && expected.operationId.trim().length > 0) {
    let current = null;
    try {
      current = JSON.parse(currentRaw);
    } catch (e) {
      return false;
    }
    return Boolean(current && current.operationId === expected.operationId);
  }
  if (typeof expected.raw === "string" && expected.raw.length > 0) {
    return currentRaw === expected.raw;
  }
  return false;
}
function clearMigrationCheckpoint(plugin, expected = null) {
  return serializeCheckpoint(plugin, async () => {
    var _a, _b;
    const adapter = (_b = (_a = plugin == null ? void 0 : plugin.app) == null ? void 0 : _a.vault) == null ? void 0 : _b.adapter;
    if (!adapter || !isValidCheckpointIdentity(expected)) return false;
    const path = migrationCheckpointPath(plugin);
    if (!await adapter.exists(path)) return false;
    if (!await checkpointMatchesDisk(adapter, path, expected)) return false;
    await adapter.remove(path);
    return true;
  });
}
function saveMigrationCheckpoint(plugin, items, options = {}) {
  if (options.preserveExistingCheckpoint) return Promise.resolve(false);
  return serializeCheckpoint(plugin, async () => {
    var _a, _b;
    const adapter = (_b = (_a = plugin == null ? void 0 : plugin.app) == null ? void 0 : _a.vault) == null ? void 0 : _b.adapter;
    if (!adapter) return false;
    const path = migrationCheckpointPath(plugin);
    const { expectedCheckpoint, requireMatchingCheckpoint, preserveOtherCheckpoint } = options;
    if (expectedCheckpoint || requireMatchingCheckpoint || preserveOtherCheckpoint) {
      const exists = await adapter.exists(path);
      const matches = exists && await checkpointMatchesDisk(adapter, path, expectedCheckpoint);
      if (requireMatchingCheckpoint && !matches) {
        throw new Error(plugin.t(exists ? "transferCheckpointChanged" : "transferNothingPending"));
      }
      if (!matches && (exists || !preserveOtherCheckpoint)) return false;
    }
    if (!items.length) {
      if (await adapter.exists(path)) await adapter.remove(path);
      return true;
    }
    const operationId = (options == null ? void 0 : options.checkpointId) || `migration-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    await adapter.write(path, JSON.stringify({
      version: 1,
      operationId,
      serverUrl: plugin.getCleanServerUrl(),
      options: { deleteLocalAfter: Boolean(options.deleteLocalAfter), documentPaths: options.documentPaths || null, conflictStrategy: options.conflictStrategy || null },
      items: items.map((entry) => ({ path: (entry.tfile || entry.rawObj || entry).path, locked: Boolean(entry.locked) }))
    }));
    return true;
  });
}
function formatSpeed(bytesPerSec) {
  if (!bytesPerSec || bytesPerSec <= 0) return "0 KB/s";
  if (bytesPerSec >= 1024 * 1024) return (bytesPerSec / (1024 * 1024)).toFixed(1) + " MB/s";
  return Math.round(bytesPerSec / 1024) + " KB/s";
}
function formatEta(seconds) {
  if (!seconds || seconds <= 0 || !isFinite(seconds)) return "";
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}
async function migrateLocalAttachments(plugin, items, options = {}, onProgress = null) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m;
  const checkpointId = options.checkpointId || `migration-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const ownsCheckpoint = await saveMigrationCheckpoint(plugin, items, { ...options, checkpointId });
  const uploaded = [], failures = [], retryItems = [];
  const replacedUrls = /* @__PURE__ */ new Set();
  const batchStart = Date.now();
  let transferredBytes = 0;
  let lastSpeed = "";
  const totalBytes = items.reduce((sum, item) => {
    var _a2;
    const tf = item.tfile || item.rawObj || item;
    return sum + (((_a2 = tf.stat) == null ? void 0 : _a2.size) || 0);
  }, 0);
  for (let i = 0; i < items.length; i++) {
    if ((_a = options.signal) == null ? void 0 : _a.aborted) {
      retryItems.push(...items.slice(i));
      break;
    }
    const entry = items[i];
    const tfile = entry.tfile || entry.rawObj || entry;
    const fileSize = ((_b = tfile.stat) == null ? void 0 : _b.size) || 0;
    const sourceVersion = { ...tfile.stat };
    const elapsedSec = Math.max(0.1, (Date.now() - batchStart) / 1e3);
    const avgSpeed = transferredBytes / elapsedSec;
    const speedText = transferredBytes > 0 ? formatSpeed(avgSpeed) : lastSpeed;
    const remainingBytes = Math.max(0, totalBytes - transferredBytes);
    const etaSec = avgSpeed > 0 ? Math.ceil(remainingBytes / avgSpeed) : 0;
    const etaText = formatEta(etaSec);
    onProgress == null ? void 0 : onProgress(i + 1, items.length, tfile.name, {
      speedText,
      etaText,
      transferredBytes,
      totalBytes
    });
    const fileStart = Date.now();
    try {
      if (!isSupportedRemoteExtension(tfile.name, plugin.lastServerCompatStatus)) {
        throw new Error(`Unsupported remote file extension: .${((_c = tfile.extension) == null ? void 0 : _c.toLowerCase()) || "(none)"}`);
      }
      const strategy = options.conflictStrategy || "";
      if (entry.hasConflict && strategy === "skip") {
        continue;
      }
      let remote;
      let localSha;
      if (entry.hasConflict && strategy === "reuse" && ((_d = entry.conflict) == null ? void 0 : _d.rawUrl)) {
        const localBytes = await plugin.app.vault.readBinary(tfile);
        localSha = await computeSha256Hex(localBytes);
        remote = Object.assign({}, entry.conflict, { reusedExisting: true });
        lastSpeed = plugin.t("uploadReusedBadge");
        transferredBytes += localBytes.byteLength || fileSize;
      } else {
        if (entry.hasConflict && strategy === "replace") {
          if ((_e = entry.conflict) == null ? void 0 : _e.locked) throw new Error(plugin.t("uploadConflictLockedHint"));
          if (((_f = entry.conflict) == null ? void 0 : _f.code) === "NAME_RESERVED") throw new Error(plugin.t("uploadConflictReservedHint"));
        }
        const bytes = await plugin.app.vault.readBinary(tfile);
        localSha = await computeSha256Hex(bytes);
        const uploadOpts = { signal: options.signal };
        if (entry.hasConflict && ["replace", "rename"].includes(strategy)) {
          uploadOpts.conflictStrategy = strategy;
          if (strategy === "replace" && entry.conflict) {
            uploadOpts.conflictTargetYear = entry.conflict.year || "";
            uploadOpts.conflictTargetMonth = entry.conflict.month || "";
            uploadOpts.conflictTargetFilename = entry.conflict.filename || "";
            uploadOpts.conflictTargetSha256 = entry.conflict.sha256 || "";
          }
        }
        try {
          remote = await plugin.uploadBufferToServer(bytes, tfile.name, "application/octet-stream", uploadOpts);
        } catch (uploadErr) {
          if ((uploadErr == null ? void 0 : uploadErr.status) === 409 && strategy === "rename" && uploadOpts.conflictStrategy !== "rename") {
            remote = await plugin.uploadBufferToServer(bytes, tfile.name, "application/octet-stream", { ...uploadOpts, conflictStrategy: "rename" });
          } else {
            throw uploadErr;
          }
        }
        const fileDurationSec = Math.max(0.05, (Date.now() - fileStart) / 1e3);
        const fileSpeed = (bytes.byteLength || fileSize) / fileDurationSec;
        lastSpeed = remote.isInstant ? plugin.t("instantUploadBadge") || "\u26A1 Instant" : formatSpeed(fileSpeed);
        transferredBytes += bytes.byteLength || fileSize;
      }
      if (entry.locked && !remote.locked) {
        await plugin.toggleRemoteFileLock(remote.year, remote.month, remote.filename, true);
        remote.locked = true;
      }
      if (strategy === "replace" && (remote == null ? void 0 : remote.replaced)) {
        if (remote.rawUrl) replacedUrls.add(remote.rawUrl);
        if (remote.pubUrl) replacedUrls.add(remote.pubUrl);
      }
      uploaded.push({
        entry,
        tfile,
        sourceVersion,
        localSha,
        sourceSha: localSha,
        removeItem: { source: "local", name: tfile.name, ext: tfile.extension.toLowerCase(), displayPath: tfile.path, rawObj: tfile },
        keepItem: {
          source: "remote",
          name: remote.filename,
          ext: getExt(remote.filename),
          displayPath: `${remote.year}/${remote.month}/${remote.filename}`,
          rawObj: remote
        }
      });
    } catch (err) {
      retryItems.push(entry);
      if (err.name === "AbortError") {
        retryItems.push(...items.slice(i + 1));
        break;
      }
      failures.push({ name: tfile.name, path: tfile.path, size: ((_g = tfile.stat) == null ? void 0 : _g.size) || 0, error: err.message || String(err) });
      plugin.logOperation("ERROR", "BATCH_UPLOAD", `Failed to upload ${tfile.path}`, { error: err.message });
    }
  }
  for (let i = uploaded.length - 1; i >= 0; i--) {
    const pair = uploaded[i];
    if (pair.sourceVersion.mtime !== ((_h = pair.tfile.stat) == null ? void 0 : _h.mtime) || pair.sourceVersion.size !== ((_i = pair.tfile.stat) == null ? void 0 : _i.size)) {
      if (await computeSha256Hex(await plugin.app.vault.readBinary(pair.tfile)) !== pair.sourceSha) {
        uploaded.splice(i, 1);
        retryItems.push(pair.entry);
        failures.push({
          name: pair.tfile.name,
          path: pair.tfile.path,
          size: ((_j = pair.tfile.stat) == null ? void 0 : _j.size) || 0,
          error: plugin.t("transferSourceChanged")
        });
      }
    }
  }
  const rewritten = uploaded.length ? await rewriteAttachmentPairs(plugin, uploaded, options.documentPaths) : { modified: /* @__PURE__ */ new Set(), changedPaths: /* @__PURE__ */ new Map() };
  const postSnapshot = uploaded.length && options.deleteLocalAfter ? await plugin.buildVaultReferenceSnapshot({ freshRead: true }) : null;
  const trashedFiles = [], trashFailures = [], processedItems = [];
  for (const pair of uploaded) {
    const { tfile, keepItem } = pair;
    const remote = keepItem.rawObj;
    const syncedPaths = (rewritten.changedPaths.get(pair) || []).filter((p) => {
      var _a2;
      return p !== ((_a2 = options.activeFile) == null ? void 0 : _a2.path);
    });
    const remaining = postSnapshot ? findReferencingNotesForLocalFile(tfile, postSnapshot) : [];
    const result = {
      source: "remote",
      name: remote.filename,
      ext: keepItem.ext,
      displayPath: keepItem.displayPath,
      localPath: tfile.path,
      size: ((_k = tfile.stat) == null ? void 0 : _k.size) || 0,
      locked: Boolean(remote.locked),
      rawObj: remote,
      rawUrl: remote.rawUrl,
      pubUrl: remote.pubUrl,
      action: "uploaded",
      trashedLocal: false,
      keptForOtherRefs: remaining.length,
      keptForOtherRefPaths: remaining,
      syncedOtherNotes: syncedPaths.length,
      syncedOtherNotePaths: syncedPaths,
      refNotesCount: ((_l = pair.entry.refNotes) == null ? void 0 : _l.length) || 0
    };
    if (postSnapshot && !remaining.length) {
      try {
        const latest = await plugin.app.vault.readBinary(tfile);
        if (await computeSha256Hex(latest) !== pair.sourceSha) throw new Error(plugin.t("transferSourceChanged"));
        if (!plugin.isReferenceSnapshotCurrent(postSnapshot)) throw new Error(plugin.t("transferReferencesChanged"));
        await plugin.app.vault.trash(tfile, true);
        result.trashedLocal = true;
        trashedFiles.push(tfile.path);
      } catch (err) {
        result.trashError = err.message || String(err);
        trashFailures.push({ path: tfile.path, error: result.trashError });
      }
    }
    processedItems.push(result);
  }
  const savedFinalCheckpoint = ownsCheckpoint && await saveMigrationCheckpoint(plugin, retryItems, {
    ...options,
    checkpointId,
    expectedCheckpoint: { operationId: checkpointId },
    requireMatchingCheckpoint: false,
    preserveOtherCheckpoint: false
  });
  const summary = {
    count: uploaded.length,
    docs: rewritten.modified.size,
    modifiedNotePaths: [...rewritten.modified],
    trashed: trashedFiles.length,
    trashedFiles,
    processedItems,
    failures,
    trashFailures,
    retryItems,
    cancelled: Boolean((_m = options.signal) == null ? void 0 : _m.aborted),
    checkpointId: retryItems.length && savedFinalCheckpoint ? checkpointId : null,
    totalBytes: processedItems.reduce((sum, item) => sum + item.size, 0)
  };
  plugin.logOperation("INFO", "BATCH_UPLOAD", `Uploaded ${summary.count}, updated ${summary.docs}, trashed ${summary.trashed}`, {
    failures: failures.length,
    unfinished: retryItems.length,
    cancelled: summary.cancelled
  });
  if (replacedUrls.size > 0) {
    refreshRemoteImageCache(plugin, [...replacedUrls]).catch(() => {
    });
  }
  return summary;
}

// src/plugin/attachment-ops.js
var import_obsidian8 = require("obsidian");
async function executeDuplicateMergeSafely(plugin, groups, onComplete) {
  return runAttachmentOperation(plugin, () => mergeDuplicateGroups(plugin, groups, onComplete));
}
async function mergeDuplicateGroups(plugin, groups, onComplete) {
  const tasks = [];
  const remoteItemsToDelete = [];
  let skippedBySafetyGate = 0;
  const currentHash = async (item) => {
    var _a, _b;
    if (item.source === "local") return computeSha256Hex(await plugin.app.vault.readBinary(item.rawObj));
    const url = new URL(item.rawObj.rawUrl);
    url.searchParams.set("download", "1");
    url.searchParams.set("raw", "1");
    let sameOrigin = false;
    try {
      const configuredUrl = ((_a = plugin.getCleanServerUrl) == null ? void 0 : _a.call(plugin)) || "";
      sameOrigin = Boolean(configuredUrl) && new URL(configuredUrl).origin === url.origin;
    } catch (e) {
    }
    const headers = sameOrigin && ((_b = plugin.settings) == null ? void 0 : _b.apiToken) ? { Authorization: `Bearer ${plugin.settings.apiToken}` } : void 0;
    const response = await (0, import_obsidian8.requestUrl)({ url: url.href, method: "GET", headers, throw: false });
    if (response.status !== 200 || !response.arrayBuffer) throw new Error("Unable to verify attachment content");
    return computeSha256Hex(response.arrayBuffer);
  };
  for (const grp of groups) {
    const keepItem = grp.items.find((i) => i.id === grp.keepId);
    if (!keepItem) continue;
    const removeItems = grp.items.filter((i) => i.id !== grp.keepId);
    if (removeItems.length === 0) continue;
    for (const rem of removeItems) {
      if (rem.source === "remote" && !rem.locked) {
        remoteItemsToDelete.push({ removeItem: rem, keepItem });
      }
    }
    tasks.push({ keepItem, removeItems, sha256: grp.sha256 });
  }
  if (tasks.length === 0) {
    new import_obsidian8.Notice(plugin.t("noDupToProcess"));
    onComplete == null ? void 0 : onComplete({ modified: 0, local: 0, remote: 0, skipped: skippedBySafetyGate });
    return;
  }
  if (remoteItemsToDelete.length > 0) {
    const totalRemoteBytes = remoteItemsToDelete.reduce((s, x) => s + (x.removeItem.size || 0), 0);
    const confirmed = await new Promise((resolve) => {
      const ConfirmActionModal2 = requireModal("ConfirmActionModal");
      new ConfirmActionModal2(
        plugin.app,
        plugin.t("confirmRemoteDupTitle"),
        plugin.t("confirmRemoteDupMsg", { count: remoteItemsToDelete.length, size: formatBytes(totalRemoteBytes) }),
        plugin.t("confirmRemoteDupBtn", { count: remoteItemsToDelete.length }),
        resolve
      ).open();
    });
    if (!confirmed) return;
  }
  const allDocs = plugin.app.vault.getFiles().filter((f) => isScannableDocFile(plugin, f));
  for (let i = tasks.length - 1; i >= 0; i--) {
    const task = tasks[i];
    try {
      if (await currentHash(task.keepItem) !== task.sha256) throw new Error("Retained attachment changed");
      const verified = [];
      for (const item of task.removeItems) {
        try {
          if (await currentHash(item) !== task.sha256) throw new Error("Attachment changed");
          verified.push(item);
        } catch (error) {
          skippedBySafetyGate++;
          plugin.logOperation("WARN", "DEDUP_SAFETY_GATE", `Kept ${item.displayPath}`, { error: error.message });
        }
      }
      task.removeItems = verified;
    } catch (error) {
      skippedBySafetyGate += task.removeItems.length;
      tasks.splice(i, 1);
      plugin.logOperation("WARN", "DEDUP_SAFETY_GATE", `Kept duplicate group because ${task.keepItem.displayPath} changed`, { error: error.message });
    }
  }
  const pairs = tasks.flatMap(({ keepItem, removeItems }) => removeItems.map((removeItem) => ({ removeItem, keepItem })));
  const rewritten = await rewriteAttachmentPairs(
    plugin,
    pairs,
    allDocs.map((doc) => doc.path)
  );
  const modifiedDocsCount = rewritten.modified.size;
  const postSnapshot = await plugin.buildVaultReferenceSnapshot({ freshRead: true });
  await indexRemoteReferences(pairs.filter((p) => p.removeItem.source === "remote").map((p) => p.removeItem.rawObj), postSnapshot);
  let deletedLocalCount = 0;
  let deletedRemoteCount = 0;
  for (const { keepItem, removeItems, sha256 } of tasks) {
    for (const rem of removeItems) {
      if (rem.locked) {
        continue;
      }
      if (!plugin.isReferenceSnapshotCurrent(postSnapshot)) {
        skippedBySafetyGate++;
        continue;
      }
      let remainingRefs = [];
      if (rem.source === "local") {
        remainingRefs = findReferencingNotesForLocalFile(rem.rawObj, postSnapshot);
      } else {
        remainingRefs = findReferencingNotesForRemoteItem(rem.rawObj, postSnapshot);
      }
      if (remainingRefs.length > 0) {
        console.warn(
          `[FileMaster Safety Gate] Blocked deletion of ${rem.displayPath}; dangling references detected in notes:`,
          remainingRefs
        );
        plugin.logOperation("WARN", "DEDUP_SAFETY_GATE", `Kept ${rem.displayPath} because references remain in notes`, { remainingRefs });
        skippedBySafetyGate++;
        continue;
      }
      try {
        if (await currentHash(keepItem) !== sha256 || await currentHash(rem) !== sha256 || !plugin.isReferenceSnapshotCurrent(postSnapshot)) throw new Error("Attachment content or references changed");
      } catch (error) {
        skippedBySafetyGate++;
        plugin.logOperation("WARN", "DEDUP_SAFETY_GATE", `Kept ${rem.displayPath}`, { error: error.message });
        continue;
      }
      if (rem.source === "local") {
        try {
          await plugin.app.vault.trash(rem.rawObj, true);
          deletedLocalCount++;
        } catch (err) {
          skippedBySafetyGate++;
          plugin.logOperation("WARN", "DEDUP_MERGE", `Failed to trash ${rem.displayPath}`, { error: err.message });
        }
      } else {
        try {
          await plugin.deleteRemoteFile(rem.rawObj.year, rem.rawObj.month, rem.rawObj.filename, sha256);
          deletedRemoteCount++;
        } catch (err) {
          new import_obsidian8.Notice(plugin.t("noticeRemoteDeleteFailed", { name: rem.name, err: err.message }));
          plugin.logOperation("ERROR", "DEDUP_MERGE", `Failed to delete remote duplicate ${rem.displayPath}`, { error: err.message });
        }
      }
    }
  }
  plugin.logOperation("INFO", "DEDUP_MERGE", `Merged duplicates: updated ${modifiedDocsCount} note(s), removed ${deletedLocalCount} local & ${deletedRemoteCount} remote file(s)`, {
    modifiedDocsCount,
    deletedLocalCount,
    deletedRemoteCount,
    skippedBySafetyGate
  });
  if (skippedBySafetyGate > 0) {
    new import_obsidian8.Notice(
      plugin.t("noticeDedupSafetyWarning", {
        modified: modifiedDocsCount,
        local: deletedLocalCount,
        remote: deletedRemoteCount,
        skipped: skippedBySafetyGate
      })
    );
  } else {
    new import_obsidian8.Notice(
      plugin.t("noticeDedupSuccess", {
        modified: modifiedDocsCount,
        local: deletedLocalCount,
        remote: deletedRemoteCount
      })
    );
  }
  if (onComplete) {
    onComplete({
      modified: modifiedDocsCount,
      local: deletedLocalCount,
      remote: deletedRemoteCount,
      skipped: skippedBySafetyGate
    });
  }
}
async function migrateSingleLocalFileToRemote(plugin, tfile, { deleteLocal = true } = {}) {
  var _a;
  const result = await plugin.executeBatchMigrateSafely([{ rawObj: tfile }], { deleteLocalAfter: deleteLocal, preserveExistingCheckpoint: true });
  if (!result.count) throw new Error(((_a = result.failures[0]) == null ? void 0 : _a.error) || plugin.t("transferIntegrityFailed"));
  new import_obsidian8.Notice(plugin.t("noticeMigrateSuccess", { name: tfile.name, protected: "", docs: result.docs }));
  return result.processedItems[0].rawObj;
}
async function resumePendingMigration(plugin, options = {}) {
  var _a;
  if (!plugin.isRemoteServerReady()) {
    new import_obsidian8.Notice(plugin.t("noticeRemoteNotReady"));
    return false;
  }
  const adapter = plugin.app.vault.adapter;
  const path = migrationCheckpointPath(plugin);
  if (!await adapter.exists(path)) {
    new import_obsidian8.Notice(plugin.t("transferNothingPending"));
    return false;
  }
  const rawCheckpoint = await adapter.read(path);
  const checkpoint = JSON.parse(rawCheckpoint);
  const checkpointIdentity = checkpoint.operationId ? { operationId: checkpoint.operationId } : { raw: rawCheckpoint };
  if (checkpoint.serverUrl !== plugin.getCleanServerUrl()) throw new Error(plugin.t("transferServerChanged"));
  const snapshot = await plugin.buildVaultReferenceSnapshot({ freshRead: true });
  const items = checkpoint.items.map((entry) => {
    var _a2;
    const file = plugin.app.vault.getAbstractFileByPath(entry.path);
    if (!file || Array.isArray(file.children)) return null;
    return {
      name: file.name,
      displayPath: file.path,
      size: ((_a2 = file.stat) == null ? void 0 : _a2.size) || 0,
      rawObj: file,
      locked: Boolean(entry.locked),
      selected: true,
      refNotes: findReferencingNotesForLocalFile(file, snapshot)
    };
  }).filter(Boolean);
  if (!items.length) {
    await clearMigrationCheckpoint(plugin, checkpointIdentity);
    new import_obsidian8.Notice(plugin.t("transferNothingPending"));
    return false;
  }
  const BatchMigrateWizardModal2 = requireModal("BatchMigrateWizardModal");
  const modal = new BatchMigrateWizardModal2(plugin.app, plugin);
  modal.isResumed = true;
  modal.checkpointIdentity = checkpointIdentity;
  modal.options = { ...modal.options, ...checkpoint.options };
  if ((_a = checkpoint.options) == null ? void 0 : _a.conflictStrategy) {
    modal.conflictStrategy = checkpoint.options.conflictStrategy;
  }
  await annotateLocalUploadConflicts(plugin, items);
  modal.items = items;
  modal.step = 2;
  if (typeof options.open === "function") {
    await options.open(modal);
  } else {
    modal.open();
  }
  return modal;
}
async function downloadSingleRemoteItemToLocal(plugin, remoteMatch, options = {}) {
  const task = (signal) => downloadRemoteItemToLocal(plugin, remoteMatch, { ...options, signal });
  return options.deferRewrite ? task(options.signal) : runAttachmentOperation(plugin, task, options.signal);
}
async function downloadRemoteItemToLocal(plugin, remoteMatch, options = {}) {
  var _a, _b;
  const silent = Boolean(options == null ? void 0 : options.silent);
  try {
    const { year, month } = remoteMatch;
    let filename = remoteMatch.filename;
    if (!silent) {
      new import_obsidian8.Notice(plugin.t("noticeDownloadingFile", { name: filename }));
    }
    let remoteObj = remoteMatch.rawObj || null;
    if (!(remoteObj == null ? void 0 : remoteObj.sha256)) {
      try {
        const list = await plugin.fetchRemoteFileList();
        const found = list.find(
          (r) => r.year === year && r.month === month && r.filename === filename
        ) || (remoteMatch.matchedUrl ? findRemoteAsset(list, remoteMatch.matchedUrl, ((_a = plugin.getCleanServerUrl) == null ? void 0 : _a.call(plugin)) || "") : null) || (filename.toLowerCase().endsWith(".webp") ? list.find((r) => r.year === year && r.month === month && getBaseName(r.filename).toLowerCase() === getBaseName(filename).toLowerCase()) : null);
        if (found) remoteObj = found;
      } catch (e) {
      }
    }
    if (remoteObj == null ? void 0 : remoteObj.filename) {
      filename = remoteObj.filename;
    }
    const activeFile = (options == null ? void 0 : options.activeFile) || plugin.app.workspace.getActiveFile();
    const sourcePath = activeFile ? activeFile.path : "";
    const availablePath = remoteMatch.availablePath || await plugin.app.fileManager.getAvailablePathForAttachment(
      filename,
      sourcePath
    );
    const slashIdx = availablePath.lastIndexOf("/");
    const targetDir = slashIdx > -1 ? availablePath.slice(0, slashIdx) : "";
    const idealPath = remoteMatch.idealPath || (targetDir ? `${targetDir}/${filename}` : filename);
    let existingFile = remoteMatch.existingFile || null;
    if (!existingFile) {
      const byName = plugin.app.vault.getAbstractFileByPath(idealPath);
      if (byName && !Array.isArray(byName.children)) {
        existingFile = byName;
      }
    }
    const hasConflict = Boolean(existingFile && !Array.isArray(existingFile.children));
    const conflictStrategy = (options == null ? void 0 : options.conflictStrategy) || "rename";
    let targetLocalFile = null;
    let action = "downloaded";
    if (hasConflict && conflictStrategy === "reuse") {
      if (!(remoteObj == null ? void 0 : remoteObj.sha256) || await computeSha256Hex(await plugin.app.vault.readBinary(existingFile)) !== remoteObj.sha256) {
        throw new Error(plugin.t("transferIntegrityFailed"));
      }
      targetLocalFile = existingFile;
      action = "reused";
    } else {
      const downloadUrl = (remoteObj == null ? void 0 : remoteObj.rawUrl) ? `${remoteObj.rawUrl}?download=1` : `${remoteMatch.matchedUrl}?download=1`;
      const response = await requestWithBackoff(() => (0, import_obsidian8.requestUrl)({
        url: downloadUrl,
        method: "GET",
        headers: { Authorization: `Bearer ${plugin.settings.apiToken}` },
        throw: false
      }), { signal: options.signal });
      if (response.status < 200 || response.status >= 300 || !response.arrayBuffer) {
        throw new Error(`Failed to download remote file (HTTP ${response.status})`);
      }
      if (!(remoteObj == null ? void 0 : remoteObj.sha256) || await computeSha256Hex(response.arrayBuffer) !== remoteObj.sha256) {
        throw new Error(plugin.t("transferIntegrityFailed"));
      }
      throwIfTransferCancelled(options.signal);
      if (hasConflict && conflictStrategy === "overwrite") {
        await plugin.app.vault.modifyBinary(existingFile, response.arrayBuffer);
        targetLocalFile = existingFile;
        action = "overwritten";
      } else {
        targetLocalFile = await plugin.app.vault.createBinary(availablePath, response.arrayBuffer);
        action = "downloaded";
      }
    }
    const removeItem = {
      source: "remote",
      name: filename,
      ext: getExt(filename),
      displayPath: `${year}/${month}/${filename}`,
      rawObj: remoteObj || {
        year,
        month,
        filename,
        rawUrl: remoteMatch.matchedUrl,
        pubUrl: ""
      }
    };
    const keepItem = {
      source: "local",
      name: targetLocalFile.name,
      ext: targetLocalFile.extension.toLowerCase(),
      displayPath: targetLocalFile.path,
      rawObj: targetLocalFile
    };
    const syncOtherNotes = (options == null ? void 0 : options.syncOtherNotes) !== void 0 ? Boolean(options.syncOtherNotes) : true;
    const pair = { removeItem, keepItem };
    const rewritten = options.deferRewrite ? null : await rewriteAttachmentPairs(
      plugin,
      [pair],
      !syncOtherNotes && activeFile ? [activeFile.path] : null
    );
    const modifiedCount = (rewritten == null ? void 0 : rewritten.modified.size) || 0;
    const syncedOtherNotePaths = [...(rewritten == null ? void 0 : rewritten.modified) || []].filter((path) => path !== (activeFile == null ? void 0 : activeFile.path));
    if (!silent) {
      new import_obsidian8.Notice(
        plugin.t("noticeDownloadedToVault", {
          name: filename,
          path: targetLocalFile.path,
          docs: modifiedCount
        })
      );
    }
    if (options == null ? void 0 : options.returnDetails) {
      return {
        file: targetLocalFile,
        name: targetLocalFile.name,
        originName: filename,
        displayPath: targetLocalFile.path,
        remotePath: `${year}/${month}/${filename}`,
        size: ((_b = targetLocalFile.stat) == null ? void 0 : _b.size) || (remoteObj == null ? void 0 : remoteObj.size) || 0,
        action,
        pair,
        modifiedDocs: modifiedCount,
        syncedOtherNotes: syncedOtherNotePaths.length,
        syncedOtherNotePaths
      };
    }
    return targetLocalFile;
  } catch (err) {
    if (!silent) {
      new import_obsidian8.Notice(plugin.t("noticeDownloadFailed", { err: err.message }));
    }
    throw err;
  }
}
async function scanActiveNoteRemoteAttachments(plugin, activeFile) {
  var _a, _b;
  const content = await plugin.app.vault.read(activeFile);
  const serverBase = escapeRegExp(plugin.getCleanServerUrl());
  const re = new RegExp(
    `(${serverBase}\\/([^/\\s()]+)\\/(\\d{4})\\/(\\d{2})\\/((?:[^()\\s<>?#]|\\([^()\\s<>?#]*\\))+)(?:[?#][^)\\s<>]*)?)`,
    "gi"
  );
  const matchesMap = /* @__PURE__ */ new Map();
  let m;
  while ((m = re.exec(content)) !== null) {
    const fullUrl = m[1];
    let filename = m[5].split(/[?#]/)[0];
    try {
      filename = decodeURIComponent(filename);
    } catch (e) {
    }
    const key = `${m[3]}/${m[4]}/${filename}`;
    if (!matchesMap.has(key)) {
      matchesMap.set(key, {
        matchedUrl: fullUrl,
        cleanUrl: fullUrl.split(/[?#]/)[0],
        routePrefix: m[2],
        year: m[3],
        month: m[4],
        filename
      });
    }
  }
  if (matchesMap.size === 0) {
    return [];
  }
  let remoteList = [];
  try {
    remoteList = await plugin.fetchRemoteFileList();
  } catch (e) {
  }
  const snapshot = await plugin.buildVaultReferenceSnapshot();
  await indexRemoteReferences([...remoteList, ...matchesMap.values()], snapshot);
  const remoteByPath = new Map(remoteList.map((item) => [`${item.year}/${item.month}/${item.filename}`, item]));
  const seenResolvedKeys = /* @__PURE__ */ new Set();
  const localFilesBySize = /* @__PURE__ */ new Map();
  const localHashCache = /* @__PURE__ */ new Map();
  const getLocalFileSha256 = async (tfile) => {
    if (!tfile || Array.isArray(tfile.children)) return null;
    if (localHashCache.has(tfile.path)) return localHashCache.get(tfile.path);
    try {
      const buf = await plugin.app.vault.readBinary(tfile);
      const h = await computeSha256Hex(buf);
      localHashCache.set(tfile.path, h);
      return h;
    } catch (e) {
      return null;
    }
  };
  for (const f of plugin.app.vault.getFiles()) {
    if (!isAttachmentExt(f.extension)) continue;
    if (isLocalPathExcluded(plugin.settings, f.path)) continue;
    const sz = ((_a = f.stat) == null ? void 0 : _a.size) || 0;
    if (sz <= 0) continue;
    if (!localFilesBySize.has(sz)) localFilesBySize.set(sz, []);
    localFilesBySize.get(sz).push(f);
  }
  const out = [];
  for (const match of matchesMap.values()) {
    const { year, month, matchedUrl, routePrefix } = match;
    const remoteObj = remoteByPath.get(`${year}/${month}/${match.filename}`) || findRemoteAsset(remoteList, matchedUrl, ((_b = plugin.getCleanServerUrl) == null ? void 0 : _b.call(plugin)) || "") || (match.filename.toLowerCase().endsWith(".webp") ? remoteList.find((r) => r.year === year && r.month === month && getBaseName(r.filename).toLowerCase() === getBaseName(match.filename).toLowerCase()) : null);
    const filename = (remoteObj == null ? void 0 : remoteObj.filename) || match.filename;
    const resolvedKey = `${year}/${month}/${filename}`;
    if (seenResolvedKeys.has(resolvedKey)) continue;
    seenResolvedKeys.add(resolvedKey);
    const availablePath = await plugin.app.fileManager.getAvailablePathForAttachment(
      filename,
      activeFile.path
    );
    const slashIdx = availablePath.lastIndexOf("/");
    const targetDir = slashIdx > -1 ? availablePath.slice(0, slashIdx) : "";
    const idealPath = targetDir ? `${targetDir}/${filename}` : filename;
    const existingByName = plugin.app.vault.getAbstractFileByPath(idealPath);
    const hasSameName = Boolean(existingByName && !Array.isArray(existingByName.children));
    let existingFile = hasSameName ? existingByName : null;
    let conflictType = null;
    const remoteSha256 = (remoteObj == null ? void 0 : remoteObj.sha256) || null;
    const remoteSize = (remoteObj == null ? void 0 : remoteObj.size) || 0;
    if (remoteSha256) {
      if (hasSameName) {
        const sameNameHash = await getLocalFileSha256(existingByName);
        if (sameNameHash && sameNameHash === remoteSha256) {
          conflictType = "hash_and_name";
          existingFile = existingByName;
        }
      }
      if (!conflictType && remoteSize > 0) {
        const candidates = localFilesBySize.get(remoteSize) || [];
        const sortedCandidates = [...candidates].sort((a, b) => {
          var _a2, _b2;
          const aInTarget = (((_a2 = a.parent) == null ? void 0 : _a2.path) || "") === targetDir ? 0 : 1;
          const bInTarget = (((_b2 = b.parent) == null ? void 0 : _b2.path) || "") === targetDir ? 0 : 1;
          return aInTarget - bInTarget;
        });
        for (const cand of sortedCandidates) {
          const candHash = await getLocalFileSha256(cand);
          if (candHash && candHash === remoteSha256) {
            conflictType = cand.path === idealPath ? "hash_and_name" : "hash_only";
            existingFile = cand;
            break;
          }
        }
      }
    }
    if (!conflictType && hasSameName) {
      conflictType = "name_only";
      existingFile = existingByName;
    }
    const hasConflict = Boolean(conflictType && existingFile);
    const refNotes = findReferencingNotesForRemoteItem({ year, month, filename }, snapshot);
    const otherRefNotes = refNotes.filter((p) => p !== activeFile.path);
    out.push({
      id: `remote:${year}/${month}/${filename}`,
      source: "remote",
      name: filename,
      filename,
      ext: getExt(filename),
      year,
      month,
      matchedUrl,
      routePrefix,
      displayPath: `${year}/${month}/${filename}`,
      size: remoteSize,
      sha256: remoteSha256,
      rawObj: remoteObj || {
        year,
        month,
        filename,
        rawUrl: matchedUrl,
        pubUrl: ""
      },
      targetDir: targetDir || "/",
      idealPath,
      availablePath,
      existingFile: hasConflict ? existingFile : null,
      conflictType,
      hasConflict,
      refNotes,
      otherRefNotes,
      selected: true
    });
  }
  return out;
}
async function executeDownloadNoteDirect(plugin, activeFile, onProgress = null, options = {}) {
  return runAttachmentOperation(plugin, async (signal) => {
    const items = Array.isArray(options.items) ? options.items : await scanActiveNoteRemoteAttachments(plugin, activeFile);
    const processedItems = [], failures = [], retryItems = [], pairs = [];
    for (let i = 0; i < items.length; i++) {
      if (signal.aborted) {
        retryItems.push(...items.slice(i));
        break;
      }
      const item = items[i];
      onProgress == null ? void 0 : onProgress(i + 1, items.length, item.filename || item.name);
      try {
        const detail = await plugin.downloadSingleRemoteItemToLocal(item, {
          ...options,
          signal,
          activeFile,
          silent: true,
          returnDetails: true,
          deferRewrite: true
        });
        pairs.push(detail.pair);
        processedItems.push({
          source: "local",
          name: detail.name,
          ext: getExt(detail.name),
          displayPath: detail.displayPath,
          remotePath: detail.remotePath,
          size: detail.size,
          action: detail.action,
          rawObj: detail.file
        });
      } catch (err) {
        retryItems.push(item);
        if (err.name === "AbortError") {
          retryItems.push(...items.slice(i + 1));
          break;
        }
        failures.push({ name: item.filename || item.name, size: item.size || 0, error: err.message || String(err) });
        plugin.logOperation("ERROR", "NOTE_DOWNLOAD", `Failed to download ${item.filename || item.name}`, { error: err.message });
      }
    }
    const rewritten = pairs.length ? await rewriteAttachmentPairs(
      plugin,
      pairs,
      options.syncOtherNotes === false ? [activeFile.path] : null
    ) : null;
    processedItems.forEach((item, i) => {
      item.syncedOtherNotePaths = ((rewritten == null ? void 0 : rewritten.changedPaths.get(pairs[i])) || []).filter((path) => path !== activeFile.path);
      item.syncedOtherNotes = item.syncedOtherNotePaths.length;
    });
    const summary = {
      count: processedItems.length,
      processedItems,
      failures,
      retryItems,
      cancelled: Boolean(signal.aborted)
    };
    return options.returnDetails ? summary : summary.count;
  }, options.signal);
}
async function downloadActiveNoteRemoteAttachments(plugin, targetFile = null, options = {}) {
  const activeFile = targetFile || plugin.app.workspace.getActiveFile();
  if (!activeFile || !isDocFile2(plugin.app, activeFile)) {
    new import_obsidian8.Notice(plugin.t("noticeOpenMdFirst"));
    return;
  }
  const ActiveNoteActionModal2 = requireModal("ActiveNoteActionModal");
  const modal = new ActiveNoteActionModal2(plugin.app, plugin, activeFile, "download", options);
  if (options == null ? void 0 : options.fromHub) {
    openModalSafely(modal);
  } else {
    modal.open();
  }
}
async function readLocalFileSha256(plugin, tfile, cache = null) {
  if (!tfile || Array.isArray(tfile.children)) return null;
  if (cache == null ? void 0 : cache.has(tfile.path)) return cache.get(tfile.path);
  try {
    const buf = await plugin.app.vault.readBinary(tfile);
    const h = await computeSha256Hex(buf);
    cache == null ? void 0 : cache.set(tfile.path, h);
    return h;
  } catch (e) {
    return null;
  }
}
async function annotateLocalUploadConflicts(plugin, list) {
  var _a;
  if (!((_a = plugin == null ? void 0 : plugin.isRemoteServerReady) == null ? void 0 : _a.call(plugin)) || typeof plugin.checkUploadConflicts !== "function" || list.length === 0) {
    return list;
  }
  const localHashCache = /* @__PURE__ */ new Map();
  const chunkSize = 50;
  for (let i = 0; i < list.length; i += chunkSize) {
    const chunk = list.slice(i, i + chunkSize);
    const payload = [];
    for (const item of chunk) {
      payload.push({
        filename: item.name,
        sha256: await readLocalFileSha256(plugin, item.rawObj || item.tfile, localHashCache)
      });
    }
    const results = await plugin.checkUploadConflicts(payload);
    for (let j = 0; j < chunk.length; j++) {
      const res = results[j];
      if ((res == null ? void 0 : res.status) === "conflict" && res.conflict) {
        chunk[j].hasConflict = true;
        chunk[j].conflict = res.conflict;
        chunk[j].conflictType = res.code || res.conflict.code || "NAME_CONFLICT";
      }
    }
  }
  return list;
}
async function scanLocalAttachmentsForBatchMigrate(plugin, options, scanCtx = {}) {
  var _a;
  const { signal, onProgress } = scanCtx || {};
  const snapshot = await plugin.buildVaultReferenceSnapshot({ signal, onProgress });
  const allowedGroups = /* @__PURE__ */ new Set();
  if (options.typeImage) allowedGroups.add("image");
  if (options.typeAudio) allowedGroups.add("audio");
  if (options.typeOther) allowedGroups.add("other");
  const folderScope = resolveLocalFolderScope(plugin.settings, options);
  const list = [];
  const allFiles = plugin.app.vault.getFiles();
  for (let i = 0; i < allFiles.length; i++) {
    if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
    const f = allFiles[i];
    if (onProgress && i % 30 === 0) {
      onProgress(i + 1, allFiles.length, f.path);
      await new Promise((r) => setTimeout(r, 0));
    }
    if (!isAttachmentExt(f.extension)) continue;
    if (plugin.settings.uploadNonImageAttachments === false && !IMAGE_EXTS.has(f.extension.toLowerCase())) {
      continue;
    }
    if (!matchesLocalFolderScope(f.path, folderScope)) continue;
    const grp = getFileTypeGroup(f.extension);
    if (!allowedGroups.has(grp)) continue;
    const refNotes = findReferencingNotesForLocalFile(f, snapshot);
    list.push({
      id: `local:${f.path}`,
      source: "local",
      name: f.name,
      ext: f.extension.toLowerCase(),
      displayPath: f.path,
      size: ((_a = f.stat) == null ? void 0 : _a.size) || 0,
      refNotes,
      rawObj: f,
      selected: true
    });
  }
  await annotateLocalUploadConflicts(plugin, list);
  return list;
}
async function executeBatchMigrateSafely(plugin, selectedItems, options, onProgress, onDone) {
  const summary = await runAttachmentOperation(
    plugin,
    (signal) => migrateLocalAttachments(plugin, selectedItems, { ...options, signal }, onProgress),
    options == null ? void 0 : options.signal
  );
  onDone == null ? void 0 : onDone(summary);
  return summary;
}
async function scanActiveNoteLocalAttachments(plugin, activeFile) {
  const content = await plugin.app.vault.read(activeFile);
  const wikiRegex = /!?\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g;
  const mdLinkRegex = /!?\[([^\]]*)\]\((?!https?:\/\/)([^)]+)\)/g;
  const localFilesMap = /* @__PURE__ */ new Map();
  let m;
  while ((m = wikiRegex.exec(content)) !== null) {
    const tf = plugin.app.metadataCache.getFirstLinkpathDest(m[1].trim(), activeFile.path);
    if (tf && isAttachmentExt(tf.extension)) {
      localFilesMap.set(tf.path, tf);
    }
  }
  while ((m = mdLinkRegex.exec(content)) !== null) {
    let rawTarget = m[2].trim().replace(/^<|>$/g, "");
    try {
      rawTarget = decodeURIComponent(rawTarget);
    } catch (e) {
    }
    const tf = plugin.app.metadataCache.getFirstLinkpathDest(rawTarget, activeFile.path);
    if (tf && isAttachmentExt(tf.extension)) {
      localFilesMap.set(tf.path, tf);
    }
  }
  const snapshot = await plugin.buildVaultReferenceSnapshot();
  const items = Array.from(localFilesMap.values()).map((tf) => {
    var _a;
    const refNotes = findReferencingNotesForLocalFile(tf, snapshot);
    const otherRefNotes = refNotes.filter((p) => p !== activeFile.path);
    return {
      id: `local:${tf.path}`,
      source: "local",
      name: tf.name,
      ext: tf.extension.toLowerCase(),
      displayPath: tf.path,
      size: ((_a = tf.stat) == null ? void 0 : _a.size) || 0,
      rawObj: tf,
      tfile: tf,
      refNotes,
      otherRefNotes,
      selected: true,
      locked: false
    };
  });
  return annotateLocalUploadConflicts(plugin, items);
}
async function executeMigrateNoteDirect(plugin, activeFile, onProgress = null, options = {}) {
  return runAttachmentOperation(plugin, async (signal) => {
    var _a;
    const items = Array.isArray(options.items) ? options.items : await scanActiveNoteLocalAttachments(plugin, activeFile);
    const summary = await migrateLocalAttachments(plugin, items, {
      ...options,
      signal,
      activeFile,
      deleteLocalAfter: (_a = options.deleteLocalAfter) != null ? _a : plugin.settings.deleteLocalAfterMigrate,
      documentPaths: options.syncOtherNotes === false ? [activeFile.path] : null
    }, onProgress);
    return options.returnDetails ? summary : summary.count;
  }, options.signal);
}
async function migrateActiveNoteAttachments(plugin, targetFile = null, options = {}) {
  const activeFile = targetFile || plugin.app.workspace.getActiveFile();
  if (!activeFile || !isDocFile2(plugin.app, activeFile)) {
    new import_obsidian8.Notice(plugin.t("noticeOpenMdFirst"));
    return;
  }
  const ActiveNoteActionModal2 = requireModal("ActiveNoteActionModal");
  const modal = new ActiveNoteActionModal2(plugin.app, plugin, activeFile, "migrate", options);
  if (options == null ? void 0 : options.fromHub) {
    openModalSafely(modal);
  } else {
    modal.open();
  }
}
async function copyActiveNoteForAstro(plugin, targetFile = null) {
  var _a;
  const activeFile = targetFile || plugin.app.workspace.getActiveFile();
  if (!activeFile || !isDocFile2(plugin.app, activeFile)) {
    new import_obsidian8.Notice(plugin.t("noticeOpenMdFirst"));
    return;
  }
  const content = await plugin.app.vault.read(activeFile);
  let converted = content;
  if ((_a = plugin.isRemoteServerReady) == null ? void 0 : _a.call(plugin)) {
    try {
      const remoteList = await plugin.fetchRemoteFileList();
      converted = createAssetLinkRewriter(remoteList.filter(hasOptimizedVariant), plugin.getCleanServerUrl())(content).text;
    } catch (error) {
      new import_obsidian8.Notice(plugin.t("galleryLoadFail", { err: error.message }));
      return false;
    }
  }
  return copyText(plugin, converted, "noticeAstroCopied");
}

// src/plugin/rename-reference-plan.js
function changes(plugin) {
  return plugin.renameReferenceChanges || (plugin.renameReferenceChanges = { session: `${Date.now()}-${Math.random()}`, revision: 0, paths: /* @__PURE__ */ new Map() });
}
function trackRenameReferenceChange(plugin, file, oldPath) {
  const state = changes(plugin), revision = ++state.revision;
  if (file == null ? void 0 : file.path) state.paths.set(file.path, revision);
  if (oldPath) state.paths.set(oldPath, revision);
}
function referenceInventory(plugin) {
  const state = changes(plugin);
  return { session: state.session, files: Object.fromEntries(plugin.app.vault.getFiles().filter((file) => isDocFile2(plugin.app, file)).map((file) => {
    var _a, _b;
    return [file.path, { mtime: (_a = file.stat) == null ? void 0 : _a.mtime, size: (_b = file.stat) == null ? void 0 : _b.size, revision: state.paths.get(file.path) || 0 }];
  })) };
}
function changedReferencePaths(plugin, previous, current = referenceInventory(plugin)) {
  return Object.keys(current.files).filter((path) => {
    var _a;
    const before = (_a = previous == null ? void 0 : previous.files) == null ? void 0 : _a[path], after = current.files[path];
    return (previous == null ? void 0 : previous.session) !== current.session || !before || after.mtime === void 0 || after.size === void 0 || before.mtime !== after.mtime || before.size !== after.size || before.revision !== after.revision;
  });
}
function referencePlanMatches(plugin, plan, mappings) {
  var _a;
  return ((_a = plan == null ? void 0 : plan.inventory) == null ? void 0 : _a.session) === changes(plugin).session && JSON.stringify(plan.mappings) === JSON.stringify(mappings);
}

// src/remote-file-query.js
function queryRemoteFiles(items, options = {}) {
  const query = String(options.q || "").trim().toLowerCase();
  const filtered = items.filter((item) => {
    var _a, _b;
    if (((_a = options.buckets) == null ? void 0 : _a.length) && !options.buckets.includes(`${item.year}/${item.month}`)) return false;
    if (((_b = options.types) == null ? void 0 : _b.length) && !options.types.includes(getFileTypeGroup(getExt(item.name || item.filename)))) return false;
    return !query || (item.name || item.filename || "").toLowerCase().includes(query);
  });
  const sort = options.sort || "time_desc";
  filtered.sort((a, b) => {
    if (sort === "size_desc") return (b.size || 0) - (a.size || 0);
    if (sort === "size_asc") return (a.size || 0) - (b.size || 0);
    if (sort === "name_asc") {
      const na = a.name || a.filename || "";
      const nb = b.name || b.filename || "";
      return na.localeCompare(nb, void 0, { numeric: true, sensitivity: "base" });
    }
    if (sort === "name_desc") {
      const na = a.name || a.filename || "";
      const nb = b.name || b.filename || "";
      return nb.localeCompare(na, void 0, { numeric: true, sensitivity: "base" });
    }
    if (sort === "hits_desc" || sort === "hits_asc") {
      const difference = (a.hits || 0) - (b.hits || 0);
      return (sort === "hits_asc" ? difference : -difference) || (b.createdAt || 0) - (a.createdAt || 0);
    }
    if (sort === "time_asc") return (a.createdAt || 0) - (b.createdAt || 0);
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
  return filtered;
}

// src/plugin/server-client.js
var import_obsidian9 = require("obsidian");
function filterAllowedFiles(settings, fileList) {
  const out = [];
  for (let i = 0; i < fileList.length; i++) {
    const f = fileList[i];
    const ext = getExt(f.name) || (f.type.startsWith("image/") ? "png" : "");
    if (IMAGE_EXTS.has(ext)) {
      out.push(f);
    } else if (settings.uploadNonImageAttachments && isAttachmentExt(ext)) {
      out.push(f);
    }
  }
  return out;
}
function getCleanServerUrl(settings) {
  const raw = String(settings.serverUrl || DEFAULT_SERVER_URL).trim().replace(/\/+$/, "");
  if (!raw) return DEFAULT_SERVER_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return raw;
  } catch (e) {
    return raw;
  }
}
async function handleIncomingBrowserFile(plugin, file, editor, options = {}) {
  const insertionTarget = (options == null ? void 0 : options.insertionTarget) || captureEditorTarget(plugin, { editor, info: (options == null ? void 0 : options.info) || null });
  const activeFile = (insertionTarget == null ? void 0 : insertionTarget.file) || (!editor ? plugin.app.workspace.getActiveFile() : null);
  const ext = getExt(file.name) || (file.type.startsWith("image/") ? "png" : "bin");
  const effectiveName = getExt(file.name) ? file.name : `${file.name || "file"}.${ext}`;
  if (plugin.settings.saveLocationMode === "remote" && plugin.isRemoteServerReady() && !isSupportedRemoteExtension(effectiveName, plugin.lastServerCompatStatus)) {
    throw new Error(`Unsupported remote file extension: .${ext}`);
  }
  const arrayBuffer = await file.arrayBuffer();
  const rawOriginBase = sanitizeCleanBaseName(getBaseName(file.name), "Pasted_image");
  const sha256 = await computeSha256Hex(arrayBuffer);
  const noteName = activeFile ? activeFile.basename : "note";
  let defaultBaseName = rawOriginBase;
  if (plugin.settings.namingMode === "rule") {
    defaultBaseName = applyNamingPattern(plugin.settings.namingPattern, {
      noteName,
      originBase: rawOriginBase,
      sha256
    });
  } else if (/^image$/i.test(rawOriginBase)) {
    defaultBaseName = `Pasted_${applyNamingPattern("{date}_{time}", { noteName, originBase: rawOriginBase, sha256 })}`;
  }
  const askLocation = plugin.settings.saveLocationMode === "ask";
  const fileInfo = {
    arrayBuffer,
    defaultBaseName,
    ext,
    size: file.size || arrayBuffer.byteLength,
    mimeType: file.type || "application/octet-stream",
    sha256
  };
  const modalOptions = {
    askLocation,
    fixedLocation: plugin.settings.saveLocationMode,
    plugin,
    editor,
    activeFile,
    insertionTarget
  };
  const IncomingFileModal2 = requireModal("IncomingFileModal");
  new IncomingFileModal2(plugin.app, fileInfo, modalOptions).open();
}
async function probeRemoteSha256(plugin, sha256) {
  var _a;
  try {
    const serverUrl = plugin.getCleanServerUrl();
    if (!serverUrl || !plugin.settings.apiToken || !sha256) return null;
    const response = await (0, import_obsidian9.requestUrl)({
      url: `${serverUrl}/api/image/probe?sha256=${encodeURIComponent(sha256)}`,
      method: "GET",
      headers: {
        Authorization: `Bearer ${plugin.settings.apiToken}`
      },
      throw: false
    });
    if (response.status === 200 && ((_a = response.json) == null ? void 0 : _a.exists)) {
      return response.json;
    }
  } catch (e) {
  }
  return null;
}
var SUPPORTED_SERVER_API_VERSION = 1;
async function uploadBufferToServer(plugin, arrayBuffer, filename, mimeType = "application/octet-stream", options = {}) {
  var _a, _b, _c, _d;
  const opts = options || {};
  throwIfTransferCancelled(opts.signal);
  if (!isSupportedRemoteExtension(filename, plugin.lastServerCompatStatus)) {
    const ext = String(filename || "").includes(".") ? filename.slice(filename.lastIndexOf(".")).toLowerCase() : "(none)";
    throw new Error(`Unsupported remote file extension: ${ext}`);
  }
  const fullSha256 = await computeSha256Hex(arrayBuffer);
  if (!opts.skipProbe && !["replace", "overwrite"].includes(opts.conflictStrategy)) {
    try {
      const probed = await plugin.probeRemoteSha256(fullSha256);
      if (probed && probed.exists && probed.sha256 === fullSha256) {
        probed.isInstant = true;
        return probed;
      }
    } catch (e) {
    }
  }
  const url = `${plugin.getCleanServerUrl()}/api/image/upload`;
  const { boundary, arrayBuffer: bodyBuffer } = buildMultipartBuffer(arrayBuffer, filename, mimeType);
  const headers = {
    Authorization: `Bearer ${plugin.settings.apiToken}`,
    "X-File-Name": encodeURIComponent(filename),
    "Content-Type": `multipart/form-data; boundary=${boundary}`
  };
  if (opts.conflictStrategy) {
    headers["X-Conflict-Strategy"] = String(opts.conflictStrategy);
  }
  if (opts.conflictTargetYear) headers["X-Conflict-Target-Year"] = String(opts.conflictTargetYear);
  if (opts.conflictTargetMonth) headers["X-Conflict-Target-Month"] = String(opts.conflictTargetMonth);
  if (opts.conflictTargetFilename) headers["X-Conflict-Target-Filename"] = encodeURIComponent(String(opts.conflictTargetFilename));
  if (opts.conflictTargetSha256) headers["X-Conflict-Target-Sha256"] = String(opts.conflictTargetSha256);
  const response = await requestWithBackoff(() => (0, import_obsidian9.requestUrl)({
    url,
    method: "POST",
    headers,
    body: bodyBuffer,
    throw: false
  }), { signal: opts.signal });
  if (response.status < 200 || response.status >= 300) {
    const errMsg = ((_a = response.json) == null ? void 0 : _a.code) === "CONFLICT_TARGET_CHANGED" ? plugin.t("uploadConflictTargetChanged") : ((_b = response.json) == null ? void 0 : _b.error) || `HTTP ${response.status}`;
    const err = new Error(errMsg);
    err.status = response.status;
    err.code = ((_c = response.json) == null ? void 0 : _c.code) || null;
    err.conflict = ((_d = response.json) == null ? void 0 : _d.conflict) || null;
    throw err;
  }
  const result = response.json;
  if (!result.sha256 || result.sha256 !== fullSha256) throw new Error(plugin.t("transferIntegrityFailed"));
  return result;
}
async function checkUploadConflicts(plugin, items) {
  var _a;
  if (!plugin.isRemoteServerReady() || !Array.isArray(items) || items.length === 0) return [];
  const url = `${plugin.getCleanServerUrl()}/api/image/upload-check`;
  try {
    const response = await (0, import_obsidian9.requestUrl)({
      url,
      method: "POST",
      headers: {
        Authorization: `Bearer ${plugin.settings.apiToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ items }),
      throw: false
    });
    if (response.status >= 200 && response.status < 300 && Array.isArray((_a = response.json) == null ? void 0 : _a.results)) {
      return response.json.results;
    }
  } catch (e) {
  }
  return [];
}
async function toggleRemoteFileLock(plugin, year, month, filename, locked = true) {
  var _a;
  const url = `${plugin.getCleanServerUrl()}/api/modules/image-host/lock`;
  const response = await (0, import_obsidian9.requestUrl)({
    url,
    method: "POST",
    headers: {
      Authorization: `Bearer ${plugin.settings.apiToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ year, month, filename, locked }),
    throw: false
  });
  if (response.status < 200 || response.status >= 300) {
    throw new Error(((_a = response.json) == null ? void 0 : _a.error) || `Lock operation failed (HTTP ${response.status})`);
  }
  return response.json;
}
async function checkServerCompatibility(plugin) {
  var _a, _b, _c, _d;
  if (!((_a = plugin.settings) == null ? void 0 : _a.enableRemoteServer)) {
    plugin.lastServerCompatStatus = null;
    if (plugin.settings) {
      plugin.settings.serverVerified = false;
      await plugin.saveSettings();
    }
    return null;
  }
  const pluginVer = ((_b = plugin.manifest) == null ? void 0 : _b.version) || "0.1.1";
  const serverUrl = plugin.getCleanServerUrl();
  if (!serverUrl) {
    plugin.lastServerCompatStatus = {
      ok: false,
      status: "offline",
      error: "No URL configured",
      serverVersion: null
    };
    plugin.settings.serverVerified = false;
    await plugin.saveSettings();
    return plugin.lastServerCompatStatus;
  }
  try {
    const verUrl = `${serverUrl}/api/platform/version`;
    const verRes = await (0, import_obsidian9.requestUrl)({
      url: verUrl,
      method: "GET",
      throw: false
    });
    if (verRes.status !== 200) {
      plugin.lastServerCompatStatus = {
        ok: false,
        status: "offline",
        serverVersion: null,
        error: `HTTP ${verRes.status}`
      };
      plugin.settings.serverVerified = false;
      await plugin.saveSettings();
      return plugin.lastServerCompatStatus;
    }
    const verData = verRes.json || {};
    const serverVer = verData.version || "0.1.0";
    const minPluginReq = verData.minPluginVersion || "0.1.0";
    const supportedExtensions = Array.isArray(verData.supportedExtensions) ? verData.supportedExtensions.map((e) => String(e).toLowerCase()) : null;
    if (verData.apiVersion !== void 0 && Number(verData.apiVersion) !== SUPPORTED_SERVER_API_VERSION) {
      plugin.lastServerCompatStatus = {
        ok: false,
        status: "api_incompatible",
        serverVersion: serverVer,
        pluginVersion: pluginVer,
        apiVersion: verData.apiVersion,
        supportedApiVersion: SUPPORTED_SERVER_API_VERSION,
        features: verData.features || {}
      };
      plugin.settings.serverVerified = false;
      await plugin.saveSettings();
      return plugin.lastServerCompatStatus;
    }
    if (compareSemver(pluginVer, minPluginReq) < 0) {
      plugin.lastServerCompatStatus = {
        ok: false,
        status: "plugin_outdated",
        serverVersion: serverVer,
        pluginVersion: pluginVer,
        minPluginVersion: minPluginReq,
        features: verData.features || {}
      };
      plugin.settings.serverVerified = false;
      await plugin.saveSettings();
      return plugin.lastServerCompatStatus;
    }
    if (compareSemver(serverVer, MIN_SERVER_VERSION) < 0) {
      plugin.lastServerCompatStatus = {
        ok: false,
        status: "server_outdated",
        serverVersion: serverVer,
        pluginVersion: pluginVer,
        minServerVersion: MIN_SERVER_VERSION,
        features: verData.features || {}
      };
      plugin.settings.serverVerified = false;
      await plugin.saveSettings();
      return plugin.lastServerCompatStatus;
    }
    let assetCount = 0;
    const token = (plugin.settings.apiToken || "").trim();
    if (!token) {
      plugin.lastServerCompatStatus = {
        ok: false,
        status: "token_missing",
        serverVersion: serverVer,
        pluginVersion: pluginVer,
        features: verData.features || {}
      };
      plugin.settings.serverVerified = false;
      await plugin.saveSettings();
      return plugin.lastServerCompatStatus;
    }
    let listRes;
    try {
      listRes = await (0, import_obsidian9.requestUrl)({
        url: `${serverUrl}/api/modules/image-host/list?limit=1`,
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        throw: false
      });
    } catch (netErr) {
      plugin.lastServerCompatStatus = {
        ok: false,
        status: "offline",
        serverVersion: serverVer,
        pluginVersion: pluginVer,
        error: netErr.message || String(netErr)
      };
      plugin.settings.serverVerified = false;
      await plugin.saveSettings();
      return plugin.lastServerCompatStatus;
    }
    if (listRes.status === 401 || listRes.status === 403) {
      plugin.lastServerCompatStatus = {
        ok: false,
        status: "auth_failed",
        serverVersion: serverVer,
        pluginVersion: pluginVer,
        features: verData.features || {}
      };
      plugin.settings.serverVerified = false;
      await plugin.saveSettings();
      return plugin.lastServerCompatStatus;
    }
    if (listRes.status !== 200) {
      plugin.lastServerCompatStatus = {
        ok: false,
        status: "server_error",
        statusCode: listRes.status,
        serverVersion: serverVer,
        pluginVersion: pluginVer,
        features: verData.features || {}
      };
      plugin.settings.serverVerified = false;
      await plugin.saveSettings();
      return plugin.lastServerCompatStatus;
    }
    assetCount = Number.isInteger((_c = listRes.json) == null ? void 0 : _c.totalCount) ? listRes.json.totalCount : (((_d = listRes.json) == null ? void 0 : _d.images) || []).length;
    plugin.lastServerCompatStatus = {
      ok: true,
      status: "compatible",
      serverVersion: serverVer,
      pluginVersion: pluginVer,
      apiVersion: verData.apiVersion || 1,
      supportedExtensions,
      assetCount,
      features: verData.features || {}
    };
    plugin.settings.serverVerified = true;
    await plugin.saveSettings();
    return plugin.lastServerCompatStatus;
  } catch (err) {
    plugin.lastServerCompatStatus = {
      ok: false,
      status: "offline",
      serverVersion: null,
      error: err.message || "Network error"
    };
    plugin.settings.serverVerified = false;
    await plugin.saveSettings();
    return plugin.lastServerCompatStatus;
  }
}
async function fetchRemoteFileList(plugin, options = {}) {
  return (await fetchRemoteFilePage(plugin, options)).items;
}
async function fetchRemoteFilePage(plugin, options = {}) {
  var _a, _b;
  const params = new URLSearchParams();
  if (options && typeof options === "object") {
    if (options.q !== void 0 && String(options.q).trim()) {
      params.set("q", String(options.q).trim());
    }
    if (Number.isFinite(options.limit) && options.limit > 0) {
      params.set("limit", String(options.limit));
    }
    if (Number.isFinite(options.offset) && options.offset >= 0) {
      params.set("offset", String(options.offset));
    }
    for (const key of ["types", "buckets"]) if ((_a = options[key]) == null ? void 0 : _a.length) params.set(key, options[key].join(","));
    if (options.sort) params.set("sort", options.sort);
  }
  const qs = params.toString();
  const url = `${plugin.getCleanServerUrl()}/api/modules/image-host/list${qs ? `?${qs}` : ""}`;
  const response = await (0, import_obsidian9.requestUrl)({
    url,
    method: "GET",
    headers: { Authorization: `Bearer ${plugin.settings.apiToken}` },
    throw: false
  });
  if (response.status < 200 || response.status >= 300) {
    throw new Error(((_b = response.json) == null ? void 0 : _b.error) || `Unable to fetch remote asset list (HTTP ${response.status})`);
  }
  const list = (response.json.images || []).map((item) => ({ ...item, optimizationEnabled: response.json.optimizationEnabled !== false }));
  const paged = Number.isFinite(options.limit) && options.limit > 0;
  const serverPaged = Number.isInteger(response.json.totalCount) && response.json.totalCount >= list.length && (!paged || list.length <= options.limit);
  if (serverPaged) {
    return { items: list, totalCount: response.json.totalCount, buckets: response.json.buckets || [] };
  }
  const filtered = queryRemoteFiles(list, options);
  const offset = Number.isFinite(options.offset) ? Math.max(0, Math.trunc(options.offset)) : 0;
  return {
    items: paged ? filtered.slice(offset, offset + Math.trunc(options.limit)) : filtered,
    totalCount: filtered.length,
    buckets: [...new Set(list.map((item) => `${item.year}/${item.month}`))].sort()
  };
}
async function deleteRemoteFile(plugin, year, month, filename, expectedSha256) {
  var _a;
  const url = `${plugin.getCleanServerUrl()}/api/modules/image-host/item/${encodeURIComponent(year)}/${encodeURIComponent(month)}/${encodeURIComponent(filename)}`;
  const response = await (0, import_obsidian9.requestUrl)({
    url,
    method: "DELETE",
    headers: { Authorization: `Bearer ${plugin.settings.apiToken}`, ...expectedSha256 ? { "If-Match": `"${expectedSha256}"` } : {} },
    throw: false
  });
  if (response.status < 200 || response.status >= 300) {
    throw new Error(((_a = response.json) == null ? void 0 : _a.error) || `Failed to delete remote file (HTTP ${response.status})`);
  }
  return true;
}
async function fetchRemoteTrash(plugin) {
  var _a;
  const response = await (0, import_obsidian9.requestUrl)({ url: `${plugin.getCleanServerUrl()}/api/modules/image-host/trash`, method: "GET", headers: { Authorization: `Bearer ${plugin.settings.apiToken}` }, throw: false });
  if (response.status < 200 || response.status >= 300) throw new Error(((_a = response.json) == null ? void 0 : _a.error) || `HTTP ${response.status}`);
  return response.json.items || [];
}
async function fetchRemoteTrashPreviewUrl(plugin, id, { thumbnail = false } = {}) {
  var _a, _b;
  const query = thumbnail ? "?thumbnail=1" : "";
  const response = await (0, import_obsidian9.requestUrl)({
    url: `${plugin.getCleanServerUrl()}/api/modules/image-host/trash/${encodeURIComponent(id)}/preview${query}`,
    method: "GET",
    headers: { Authorization: `Bearer ${plugin.settings.apiToken}` },
    throw: false
  });
  if (response.status < 200 || response.status >= 300 || !response.arrayBuffer) return null;
  const contentType = ((_a = response.headers) == null ? void 0 : _a["content-type"]) || ((_b = response.headers) == null ? void 0 : _b["Content-Type"]) || "image/webp";
  return URL.createObjectURL(new Blob([response.arrayBuffer], { type: contentType }));
}
async function restoreRemoteTrash(plugin, id) {
  var _a;
  const response = await (0, import_obsidian9.requestUrl)({ url: `${plugin.getCleanServerUrl()}/api/modules/image-host/trash/${encodeURIComponent(id)}/restore`, method: "POST", headers: { Authorization: `Bearer ${plugin.settings.apiToken}` }, throw: false });
  if (response.status < 200 || response.status >= 300) throw new Error(((_a = response.json) == null ? void 0 : _a.error) || `HTTP ${response.status}`);
  return response.json;
}
async function permanentlyDeleteRemoteTrash(plugin, id) {
  var _a;
  const response = await (0, import_obsidian9.requestUrl)({
    url: `${plugin.getCleanServerUrl()}/api/modules/image-host/trash/${encodeURIComponent(id)}`,
    method: "DELETE",
    headers: { Authorization: `Bearer ${plugin.settings.apiToken}` },
    throw: false
  });
  if (response.status < 200 || response.status >= 300) throw new Error(((_a = response.json) == null ? void 0 : _a.error) || `HTTP ${response.status}`);
  return response.json;
}
async function restoreRemoteTrashBatch(plugin, ids) {
  var _a;
  const uniqueIds = [...new Set((ids || []).map((id) => String(id || "").trim()).filter(Boolean))];
  if (!uniqueIds.length) return { restored: [], failed: [] };
  const response = await (0, import_obsidian9.requestUrl)({
    url: `${plugin.getCleanServerUrl()}/api/modules/image-host/trash/batch/restore`,
    method: "POST",
    headers: {
      Authorization: `Bearer ${plugin.settings.apiToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ ids: uniqueIds }),
    throw: false
  });
  if (response.status === 404) {
    const restored = [];
    const failed = [];
    for (const id of uniqueIds) {
      try {
        const res = await restoreRemoteTrash(plugin, id);
        restored.push({ id, ...res });
      } catch (error) {
        failed.push({ id, error: error.message });
      }
    }
    return { restored, failed };
  }
  if (response.status < 200 || response.status >= 300) throw new Error(((_a = response.json) == null ? void 0 : _a.error) || `HTTP ${response.status}`);
  return response.json;
}
async function deleteRemoteTrashBatch(plugin, ids) {
  var _a;
  const uniqueIds = [...new Set((ids || []).map((id) => String(id || "").trim()).filter(Boolean))];
  if (!uniqueIds.length) return { deleted: [], failed: [] };
  const response = await (0, import_obsidian9.requestUrl)({
    url: `${plugin.getCleanServerUrl()}/api/modules/image-host/trash/batch/delete`,
    method: "POST",
    headers: {
      Authorization: `Bearer ${plugin.settings.apiToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ ids: uniqueIds }),
    throw: false
  });
  if (response.status === 404) {
    const deleted = [];
    const failed = [];
    for (const id of uniqueIds) {
      try {
        await permanentlyDeleteRemoteTrash(plugin, id);
        deleted.push({ id });
      } catch (error) {
        failed.push({ id, error: error.message });
      }
    }
    return { deleted, failed };
  }
  if (response.status < 200 || response.status >= 300) throw new Error(((_a = response.json) == null ? void 0 : _a.error) || `HTTP ${response.status}`);
  return response.json;
}
async function emptyRemoteTrash(plugin, fallbackIds = []) {
  var _a;
  const response = await (0, import_obsidian9.requestUrl)({
    url: `${plugin.getCleanServerUrl()}/api/modules/image-host/trash/empty`,
    method: "POST",
    headers: { Authorization: `Bearer ${plugin.settings.apiToken}` },
    throw: false
  });
  if (response.status === 404) {
    return deleteRemoteTrashBatch(plugin, fallbackIds);
  }
  if (response.status < 200 || response.status >= 300) throw new Error(((_a = response.json) == null ? void 0 : _a.error) || `HTTP ${response.status}`);
  return response.json;
}

// src/plugin/context-menus.js
var import_obsidian10 = require("obsidian");
function registerContextMenus(plugin) {
  plugin.registerEvent(
    plugin.app.workspace.on("file-menu", (menu, abstractFile) => {
      if (!abstractFile) return;
      if (Array.isArray(abstractFile.children)) {
        const folderPath = abstractFile.path;
        if (!folderPath || folderPath === "/") return;
        if (plugin.isRemoteServerReady()) {
          menu.addItem((item) => {
            item.setTitle(plugin.t("menuMigrateFolder")).setIcon("upload-cloud").onClick(() => {
              const BatchMigrateWizardModal2 = requireModal("BatchMigrateWizardModal");
              new BatchMigrateWizardModal2(plugin.app, plugin, folderPath).open();
            });
          });
        }
        const isExcluded = isLocalPathExcluded(plugin.settings, folderPath);
        menu.addItem((item) => {
          item.setTitle(isExcluded ? plugin.t("menuRemoveExclusion") : plugin.t("menuAddExclusion")).setIcon("shield").onClick(() => {
            toggleLocalFolderExclusion(plugin, folderPath);
          });
        });
        return;
      }
      if (abstractFile.extension && isAttachmentExt(abstractFile.extension)) {
        if (plugin.isRemoteServerReady()) {
          menu.addItem((item) => {
            item.setTitle(plugin.t("menuUploadCloud")).setIcon("upload-cloud").onClick(async () => {
              await migrateSingleLocalFileToRemote(plugin, abstractFile, {
                deleteLocal: plugin.settings.deleteLocalAfterMigrate
              });
            });
          });
        }
        return;
      }
      const isNoteOrExcalidraw = abstractFile.extension === "md" || abstractFile.extension === "excalidraw" || isExcalidrawFile2(plugin.app, abstractFile);
      if (isNoteOrExcalidraw && plugin.isRemoteServerReady()) {
        menu.addItem((item) => {
          item.setTitle(plugin.t("menuActiveNoteMigrate")).setIcon("upload-cloud").onClick(() => {
            return migrateActiveNoteAttachments(plugin, abstractFile);
          });
        });
        menu.addItem((item) => {
          item.setTitle(plugin.t("menuActiveNoteDownload")).setIcon("download-cloud").onClick(() => {
            return downloadActiveNoteRemoteAttachments(plugin, abstractFile);
          });
        });
        menu.addItem((item) => {
          item.setTitle(plugin.t("menuActiveNoteAstro")).setIcon("external-link").onClick(() => {
            return copyActiveNoteForAstro(plugin, abstractFile);
          });
        });
        menu.addItem((item) => {
          item.setTitle(plugin.t("menuActiveNoteRefreshCache")).setIcon("refresh-cw").onClick(async () => {
            const res = await refreshRemoteImageCache(plugin);
            new import_obsidian10.Notice(plugin.t("noticeCacheRefreshed", { count: res.refreshedUrls }));
          });
        });
      }
    })
  );
  plugin.registerEvent(
    plugin.app.workspace.on("editor-menu", (menu, editor) => {
      if (!plugin.isRemoteServerReady()) return;
      const cursor = editor.getCursor();
      const lineText = editor.getLine(cursor.line) || "";
      if (!lineText.trim()) return;
      const remoteMatch = extractRemoteItemFromLine(plugin, lineText);
      if (remoteMatch) {
        menu.addItem((item) => {
          item.setTitle(plugin.t("menuCopyRaw", { name: remoteMatch.filename })).setIcon("copy").onClick(async () => {
            await navigator.clipboard.writeText(remoteMatch.matchedUrl);
            new import_obsidian10.Notice(plugin.t("noticeCopiedRaw", { name: remoteMatch.filename }));
          });
        });
        menu.addItem((item) => {
          item.setTitle(plugin.t("menuCopyWebp")).setIcon("zap").onClick(async () => {
            let remoteObj;
            try {
              const list = await plugin.fetchRemoteFileList();
              remoteObj = findRemoteAsset(list, remoteMatch.matchedUrl, plugin.getCleanServerUrl());
            } catch (error) {
              new import_obsidian10.Notice(plugin.t("galleryLoadFail", { err: error.message }));
              return;
            }
            if (!remoteObj) {
              new import_obsidian10.Notice(plugin.t("remoteFileNotFound"));
              return;
            }
            const url = createAssetLinkRewriter([remoteObj], plugin.getCleanServerUrl())(remoteMatch.matchedUrl).text;
            const optimized = hasOptimizedVariant(remoteObj);
            await copyText(plugin, url, optimized ? "noticeCopiedWebp" : "noticeCopiedRaw", { name: remoteObj.filename });
          });
        });
        menu.addItem((item) => {
          item.setTitle(plugin.t("menuDownloadToVault", { name: remoteMatch.filename })).setIcon("download").onClick(async () => {
            await plugin.downloadSingleRemoteItemToLocal(remoteMatch);
          });
        });
        menu.addItem((item) => {
          item.setTitle(plugin.t("menuLockRemote", { name: remoteMatch.filename })).setIcon("lock").onClick(async () => {
            try {
              await plugin.toggleRemoteFileLock(
                remoteMatch.year,
                remoteMatch.month,
                remoteMatch.filename,
                true
              );
              new import_obsidian10.Notice(plugin.t("noticeProtectedRemote", { name: remoteMatch.filename }));
            } catch (err) {
              new import_obsidian10.Notice(plugin.t("noticeLockFailed", { err: err.message }));
            }
          });
        });
      }
      const localTFile = extractLocalAttachmentFromLine(plugin, lineText);
      if (localTFile) {
        menu.addItem((item) => {
          item.setTitle(`${plugin.t("menuUploadCloud")} (${localTFile.name})`).setIcon("upload-cloud").onClick(async () => {
            await migrateSingleLocalFileToRemote(plugin, localTFile, {
              toProtected: false,
              deleteLocal: plugin.settings.deleteLocalAfterMigrate
            });
          });
        });
      }
      const activeFile = plugin.app.workspace.getActiveFile();
      const isNoteOrExcalidraw = Boolean(
        activeFile && (activeFile.extension === "md" || activeFile.extension === "excalidraw" || isExcalidrawFile2(plugin.app, activeFile))
      );
      if (isNoteOrExcalidraw) {
        const addNoteActions = (targetMenu, shortLabels) => {
          targetMenu.addItem((sub) => {
            sub.setTitle(plugin.t(shortLabels ? "menuSubMigrate" : "menuActiveNoteMigrate")).setIcon("upload-cloud").onClick(() => migrateActiveNoteAttachments(plugin, activeFile));
          });
          targetMenu.addItem((sub) => {
            sub.setTitle(plugin.t(shortLabels ? "menuSubDownload" : "menuActiveNoteDownload")).setIcon("download-cloud").onClick(() => downloadActiveNoteRemoteAttachments(plugin, activeFile));
          });
          targetMenu.addItem((sub) => {
            sub.setTitle(plugin.t(shortLabels ? "menuSubAstro" : "menuActiveNoteAstro")).setIcon("external-link").onClick(() => copyActiveNoteForAstro(plugin, activeFile));
          });
          targetMenu.addItem((sub) => {
            sub.setTitle(plugin.t(shortLabels ? "menuSubRefreshCache" : "menuActiveNoteRefreshCache")).setIcon("refresh-cw").onClick(async () => {
              const res = await refreshRemoteImageCache(plugin);
              new import_obsidian10.Notice(plugin.t("noticeCacheRefreshed", { count: res.refreshedUrls }));
            });
          });
        };
        menu.addItem((item) => {
          item.setTitle(plugin.t("menuActiveNoteGroup")).setIcon("folder");
          const submenu = typeof item.setSubmenu === "function" ? item.setSubmenu() : null;
          if (submenu) {
            addNoteActions(submenu, true);
          } else {
            item.onClick(() => migrateActiveNoteAttachments(plugin, activeFile));
          }
        });
      }
    })
  );
}
function extractRemoteItemFromLine(plugin, lineText) {
  const serverBase = escapeRegExp(plugin.getCleanServerUrl());
  const re = new RegExp(
    `(${serverBase}\\/([^/\\s)]+)\\/(\\d{4})\\/(\\d{2})\\/([^)\\s]+))`,
    "i"
  );
  const m = re.exec(lineText);
  if (!m) return null;
  let filename = m[5].split(/[?#]/)[0];
  try {
    filename = decodeURIComponent(filename);
  } catch (e) {
  }
  return {
    matchedUrl: m[1],
    routePrefix: m[2],
    year: m[3],
    month: m[4],
    filename
  };
}
function extractLocalAttachmentFromLine(plugin, lineText) {
  const activeFile = plugin.app.workspace.getActiveFile();
  const sourcePath = activeFile ? activeFile.path : "";
  const wikiMatch = /!?\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/.exec(lineText);
  if (wikiMatch) {
    const tf = plugin.app.metadataCache.getFirstLinkpathDest(wikiMatch[1].trim(), sourcePath);
    if (tf && isAttachmentExt(tf.extension)) return tf;
  }
  const mdMatch = /!?\[[^\]]*\]\((?!https?:\/\/)([^)]+)\)/.exec(lineText);
  if (mdMatch) {
    let linkPath = mdMatch[1].trim();
    try {
      linkPath = decodeURIComponent(linkPath);
    } catch (e) {
    }
    const tf = plugin.app.metadataCache.getFirstLinkpathDest(linkPath, sourcePath);
    if (tf && isAttachmentExt(tf.extension)) return tf;
  }
  return null;
}
function setupHeicInlinePreviewObserver(plugin) {
  const scanEmbeds = () => {
    if (plugin.isUnloading) return;
    const embeds = document.querySelectorAll(".internal-embed[src]");
    embeds.forEach((el) => {
      const rawSrc = el.getAttribute("src") || "";
      const cleanSrc = rawSrc.split("#")[0].split("|")[0].trim();
      const ext = getExt(cleanSrc);
      if (!NEEDS_TRANSCODE_IMAGE_EXTS.has(ext)) return;
      if (el.dataset.fmHeicStatus === "done" || el.dataset.fmHeicStatus === "loading") return;
      el.dataset.fmHeicStatus = "loading";
      renderSingleHeicEmbed(plugin, el, cleanSrc, ext).catch(() => {
        el.dataset.fmHeicStatus = "error";
      });
    });
  };
  const scheduleScanEmbeds = (delayMs = 120) => {
    if (plugin.isUnloading) return;
    if (plugin.heicScanTimer) clearTimeout(plugin.heicScanTimer);
    plugin.heicScanTimer = setTimeout(() => {
      plugin.heicScanTimer = null;
      scanEmbeds();
    }, delayMs);
  };
  const hasPotentialEmbedMutation = (mutations) => {
    var _a, _b, _c;
    for (const m of mutations) {
      if (m.type !== "childList" || !((_a = m.addedNodes) == null ? void 0 : _a.length)) continue;
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (((_b = node.matches) == null ? void 0 : _b.call(node, ".internal-embed[src]")) || ((_c = node.querySelector) == null ? void 0 : _c.call(node, ".internal-embed[src]"))) {
          return true;
        }
      }
    }
    return false;
  };
  plugin.app.workspace.onLayoutReady(() => {
    if (plugin.isUnloading) return;
    scanEmbeds();
    plugin.heicObserver = new MutationObserver((mutations) => {
      if (hasPotentialEmbedMutation(mutations)) scheduleScanEmbeds(120);
    });
    plugin.heicObserver.observe(document.body, { childList: true, subtree: true });
  });
  plugin.registerEvent(plugin.app.workspace.on("layout-change", () => scheduleScanEmbeds(60)));
  plugin.registerEvent(plugin.app.workspace.on("file-open", () => scheduleScanEmbeds(80)));
}
async function renderSingleHeicEmbed(plugin, embedEl, linkPath, ext) {
  const activeFile = plugin.app.workspace.getActiveFile();
  const sourcePath = activeFile ? activeFile.path : "";
  let tfile = plugin.app.metadataCache.getFirstLinkpathDest(linkPath, sourcePath);
  if (!tfile) {
    tfile = plugin.app.vault.getFiles().find((f) => f.path === linkPath || f.name === linkPath);
  }
  if (!tfile) {
    embedEl.dataset.fmHeicStatus = "missing";
    return;
  }
  const previewUrl = await getOrCreateHeicPreviewUrl(plugin, tfile, ext);
  if (!previewUrl || plugin.isUnloading) return;
  embedEl.empty();
  embedEl.removeClass("file-embed", "mod-generic");
  embedEl.addClass("image-embed", "is-loaded");
  const img = embedEl.createEl("img", {
    attr: {
      src: previewUrl,
      alt: tfile.name
    }
  });
  img.style.maxWidth = "100%";
  img.style.borderRadius = "6px";
  img.style.display = "block";
  embedEl.dataset.fmHeicStatus = "done";
}

// src/modals/common.js
function returnToHub(modal) {
  if (modal.returnToHub) return modal.returnToHub();
  modal.close();
  if (!modal.fromHub) return;
  if (modal.app && modal.plugin) {
    const FileMasterHubModal2 = requireModal("FileMasterHubModal");
    openModalSafely(new FileMasterHubModal2(modal.app, modal.plugin));
  }
}
function renderScanEmpty(modal, contentEl, message, { showMessage = true, retryLabel = "scanChooseScopeAgain", closeLabel = null } = {}) {
  const t2 = (key) => modal.plugin.t(key);
  if (showMessage) contentEl.createDiv({ cls: "fm-empty-state", text: t2(message) });
  const actions = contentEl.createDiv({ cls: "fm-btn-row" });
  actions.createEl("button", { text: t2(retryLabel) }).onclick = () => {
    modal.step = 1;
    modal.render();
  };
  actions.createEl("button", { text: t2(closeLabel || (modal.fromHub ? "btnCancel" : "closeBtn")) }).onclick = () => returnToHub(modal);
}
function formatFriendlyError(modal, rawErr) {
  const errStr = String(rawErr || "").trim();
  const t2 = (k, p) => {
    var _a;
    return modal && typeof modal.t === "function" ? modal.t(k, p) : ((_a = modal == null ? void 0 : modal.plugin) == null ? void 0 : _a.t) ? modal.plugin.t(k, p) : errStr;
  };
  if (/file too large|too large|413/i.test(errStr)) {
    return t2("activeNoteFailedTooLarge");
  }
  if (/401|unauthorized|invalid.*token/i.test(errStr)) {
    return t2("activeNoteFailedAuth");
  }
  if (/404|not found/i.test(errStr)) {
    return t2("activeNoteFailedNotFound");
  }
  if (/network|fetch|econnrefused|offline/i.test(errStr)) {
    return t2("activeNoteFailedNetwork");
  }
  return errStr;
}
function createScanProgressWidget(contentEl, plugin) {
  const abortController = new AbortController();
  const box = contentEl.createDiv({
    cls: "fm-section-box fm-scan-progress-box",
    attr: { style: "display:none; margin-top:10px; border-color: rgba(59, 130, 246, 0.45);" }
  });
  box.style.display = "none";
  const topRow = box.createDiv({
    cls: "fm-scan-progress-top",
    attr: { style: "display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:8px; width:100%;" }
  });
  const statusText = topRow.createSpan({
    text: plugin ? plugin.t("scanPreparing") : "\u23F3 Preparing scan...",
    cls: "fm-scan-progress-text",
    attr: { style: "font-size:12px; color:var(--text-accent); font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;" }
  });
  const cancelScanBtn = topRow.createEl("button", {
    text: plugin ? plugin.t("btnCancelScan") : "\u23F9 Cancel Scan",
    cls: "fm-mini-btn mod-warning fm-scan-cancel-btn",
    attr: { style: "flex-shrink:0; margin-left:auto;" }
  });
  cancelScanBtn.onclick = () => {
    abortController.abort();
    cancelScanBtn.disabled = true;
  };
  const wrap = box.createDiv({ cls: "fm-progress-wrap" });
  const bar = wrap.createDiv({ cls: "fm-progress-bar" });
  return {
    signal: abortController.signal,
    show() {
      box.style.display = "block";
    },
    hide() {
      box.style.display = "none";
    },
    abort() {
      abortController.abort();
    },
    update(current, total, label = "") {
      const pct = Math.min(100, Math.round(current / Math.max(1, total) * 100));
      bar.style.width = `${pct}%`;
      const msg = plugin ? plugin.t("scanProgress", { current, total, label }) : `\u23F3 Scanning (${current}/${total}): ${label}`;
      statusText.setText(msg);
    }
  };
}
function renderUploadConflictBox(container, plugin, items, currentStrategy, onChange) {
  const conflicts = (items || []).filter((i) => i.hasConflict);
  if (conflicts.length === 0) return null;
  const t2 = (k, p) => plugin.t(k, p);
  const box = container.createDiv({
    cls: "fm-section-box",
    attr: { style: "margin-top: 8px; display: flex; flex-direction: column; gap: 8px;" }
  });
  box.createDiv({
    text: t2("uploadBatchConflictTitle", { count: conflicts.length }),
    cls: "fm-section-title",
    attr: { style: "color: var(--text-warning); margin-bottom: 2px;" }
  });
  const strategies = [
    { value: "rename", label: t2("uploadBatchOptRename") },
    { value: "reuse", label: t2("uploadBatchOptReuse") },
    { value: "replace", label: t2("uploadBatchOptReplace") },
    { value: "skip", label: t2("uploadBatchOptSkip") }
  ];
  for (const st of strategies) {
    const lbl = box.createEl("label", {
      cls: "fm-check-row",
      attr: { style: "margin: 0; cursor: pointer;" }
    });
    const radio = lbl.createEl("input", {
      type: "radio",
      attr: { name: "fm-up-conflict-strategy", value: st.value }
    });
    radio.checked = currentStrategy === st.value;
    radio.onchange = () => {
      if (radio.checked) onChange(st.value);
    };
    lbl.createSpan({ text: st.label });
  }
  return box;
}

// src/ui/gallery-toolbar.js
var import_obsidian12 = require("obsidian");

// src/ui/gallery-filter.js
var import_obsidian11 = require("obsidian");
function toggleGalleryValues(selected, values, checked) {
  const next = new Set(selected);
  for (const value of values) checked ? next.add(value) : next.delete(value);
  return [...next].sort();
}
function galleryPopover(parent, { t: t2, labelKey }) {
  const root = parent.createEl("details", { cls: "fm-gallery-filter" });
  const trigger = root.createEl("summary", { cls: "fm-filter-trigger", attr: { "aria-label": t2(labelKey) } });
  const text = trigger.createSpan();
  (0, import_obsidian11.setIcon)(trigger.createSpan({ cls: "fm-filter-chevron" }), "chevron-down");
  const panel = root.createDiv({ cls: "fm-filter-panel", attr: { role: "group", "aria-label": t2(labelKey) } });
  const header = panel.createDiv({ cls: "fm-filter-heading" });
  header.createSpan({ text: t2(labelKey) });
  const body = panel.createDiv({ cls: "fm-filter-options" });
  return { root, trigger, text, header, body };
}
function galleryFilter(parent, { t: t2, labelKey, allKey, summaryKey, selected, change, tree = false }) {
  const { root, trigger, text, header, body } = galleryPopover(parent, { t: t2, labelKey });
  const clear = header.createEl("button", { text: t2("galleryClearFilters"), attr: { type: "button" } });
  clear.onclick = () => change([]);
  let signature = "", inputs = [], options = [];
  const checkbox = (parent2, title, values) => {
    const label = parent2.createEl("label", { cls: "fm-filter-option" });
    const input = label.createEl("input", { type: "checkbox", cls: "fm-filter-checkbox", attr: { "aria-label": title } });
    const mark = label.createSpan({ cls: "fm-filter-check-mark", attr: { "aria-hidden": "true" } });
    (0, import_obsidian11.setIcon)(mark.createSpan({ cls: "fm-filter-check-tick" }), "check");
    (0, import_obsidian11.setIcon)(mark.createSpan({ cls: "fm-filter-check-mixed" }), "minus");
    label.createSpan({ text: title });
    input.onchange = () => change(toggleGalleryValues(selected(), values, input.checked));
    inputs.push({ input, values });
  };
  return { root, sync(nextOptions) {
    var _a;
    const nextSignature = JSON.stringify(nextOptions);
    if (signature !== nextSignature) {
      signature = nextSignature;
      options = nextOptions;
      inputs = [];
      body.empty();
      if (tree) {
        const years = /* @__PURE__ */ new Map();
        for (const option of options) {
          const year = option.value.split("/")[0];
          if (!years.has(year)) years.set(year, []);
          years.get(year).push(option);
        }
        let first = true;
        for (const [year, months] of years) {
          const group = body.createDiv({ cls: "fm-filter-tree-group" });
          const row = group.createDiv({ cls: "fm-filter-tree-year" });
          const toggle = row.createEl("button", { cls: "fm-filter-tree-toggle", attr: { type: "button", "aria-label": year, "aria-expanded": String(first) } });
          (0, import_obsidian11.setIcon)(toggle, "chevron-right");
          checkbox(row, year, months.map((option) => option.value));
          const children = group.createDiv({ cls: "fm-filter-tree-months" });
          children.hidden = !first;
          first = false;
          toggle.onclick = () => {
            children.hidden = !children.hidden;
            toggle.setAttribute("aria-expanded", String(!children.hidden));
          };
          for (const month of months) checkbox(children, month.label, [month.value]);
        }
      } else for (const option of options) checkbox(body, option.label, [option.value]);
      if (!options.length) body.createDiv({ text: t2("galleryEmpty"), cls: "fm-filter-empty" });
    }
    const values = selected();
    const active = values.length > 0;
    text.setText(!active ? t2(allKey) : values.length === 1 ? ((_a = options.find((option) => option.value === values[0])) == null ? void 0 : _a.summary) || values[0] : t2(summaryKey, { count: values.length }));
    trigger.toggleClass("is-filtered", active);
    clear.disabled = !active;
    for (const { input, values: group } of inputs) {
      const matches = group.filter((value) => values.includes(value)).length;
      input.checked = matches === group.length;
      input.indeterminate = matches > 0 && matches < group.length;
    }
  } };
}

// src/ui/gallery-toolbar.js
function iconButton(parent, plugin, key, symbol, run) {
  const button = parent.createEl("button", { cls: "fm-icon-button", attr: { type: "button", "aria-label": plugin.t(key) } });
  (0, import_obsidian12.setIcon)(button, symbol);
  button.onclick = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (button.disabled) return;
    button.disabled = true;
    try {
      await run(event);
    } catch (error) {
      new import_obsidian12.Notice(error.message || String(error));
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  };
  return button;
}
var sorts = ["time_desc", "time_asc", "size_desc", "size_asc", "name_asc", "name_desc", "hits_desc", "hits_asc"];
var sortKeys = ["gallerySortTimeDesc", "gallerySortTimeAsc", "gallerySortSizeDesc", "gallerySortSizeAsc", "gallerySortNameAsc", "gallerySortNameDesc", "gallerySortHitsDesc", "gallerySortHitsAsc"];
var sortSummaryKeys = ["gallerySortTimeDesc", "gallerySortTimeAsc", "gallerySortLargest", "gallerySortSmallest", "gallerySortNameForward", "gallerySortNameReverse", "gallerySortMostViewed", "gallerySortLeastViewed"];
var sortSequence = 0;
function galleryToolbar(view, parent) {
  const t2 = (key, params) => view.t(key, params), store = view.store, plugin = view.plugin;
  const toolbar = parent.createDiv({ cls: "fm-browser-toolbar" });
  const searchRow = toolbar.createDiv({ cls: "fm-browser-search-row" });
  const search = searchRow.createEl("input", { type: "search", cls: "fm-gallery-search", attr: { placeholder: t2("gallerySearchPlaceholder"), "aria-label": t2("gallerySearchPlaceholder") } });
  search.oninput = () => store.patch({ searchQuery: search.value.toLowerCase() });
  iconButton(searchRow, plugin, "galleryBtnRefresh", "refresh-cw", () => store.load(true));
  const viewModes = searchRow.createDiv({ cls: "fm-view-controls", attr: { role: "group", "aria-label": t2("galleryLayoutLabel") } });
  const grid = iconButton(viewModes, plugin, "galleryLayoutGrid", "layout-grid", () => store.patch({ layoutMode: "grid" }));
  const list = iconButton(viewModes, plugin, "galleryLayoutList", "list", () => store.patch({ layoutMode: "list" }));
  const filters = toolbar.createDiv({ cls: "fm-browser-filters" });
  const folder = galleryFilter(filters, { t: t2, labelKey: "galleryFolderLabel", allKey: "galleryAllFolders", summaryKey: "gallerySelectedFolders", tree: true, selected: () => store.state.selectedBuckets, change: (values) => store.patch({ selectedBuckets: values }) });
  const type = galleryFilter(filters, { t: t2, labelKey: "galleryTypeLabel", allKey: "galleryAllTypes", summaryKey: "gallerySelectedTypes", selected: () => store.state.selectedTypes, change: (values) => store.patch({ selectedTypes: values }) });
  const sort = galleryPopover(filters, { t: t2, labelKey: "gallerySortLabel" });
  sort.body.setAttribute("role", "radiogroup");
  sort.body.setAttribute("aria-label", t2("gallerySortLabel"));
  const radioName = `fm-gallery-sort-${++sortSequence}`;
  const sortInputs = sorts.map((value, index) => {
    const label = sort.body.createEl("label", { cls: "fm-filter-option" });
    const input = label.createEl("input", { type: "radio", cls: "fm-filter-radio", attr: { name: radioName, "aria-label": t2(sortKeys[index]) } });
    label.createSpan({ cls: "fm-filter-radio-mark", attr: { "aria-hidden": "true" } });
    label.createSpan({ text: t2(sortKeys[index]) });
    input.onchange = () => {
      if (!input.checked) return;
      store.patch({ selectedSort: value });
      sort.root.open = false;
      sort.trigger.focus();
    };
    return input;
  });
  const popups = [folder.root, type.root, sort.root];
  const insertGroup = filters.createDiv({ cls: "fm-gallery-mode-group fm-browser-insert-mode", attr: { role: "group", "aria-label": t2("galleryInsertFormatLabel") } });
  const insertButtons = ["raw", "webp"].map((mode) => {
    const btn = insertGroup.createEl("button", { text: t2(mode === "raw" ? "galleryModeRaw" : "galleryModeWebp"), attr: { type: "button", "aria-pressed": "false" } });
    btn.onclick = async (event) => {
      var _a;
      (_a = event == null ? void 0 : event.preventDefault) == null ? void 0 : _a.call(event);
      if (store.state.insertMode === mode) return;
      try {
        await store.setInsertMode(mode);
      } catch (error) {
        new import_obsidian12.Notice(error.message || String(error));
      }
    };
    return [btn, mode];
  });
  const outside = (event) => {
    for (const popup of popups) if (!popup.contains(event.target)) popup.open = false;
  };
  const escape2 = (event) => {
    if (event.key === "Escape") {
      for (const popup of popups) if (popup.open && popup.contains(event.target)) {
        event.preventDefault();
        event.stopPropagation();
        popup.open = false;
        popup.querySelector("summary").focus();
      }
    }
  };
  const ownerDocument = parent.ownerDocument;
  ownerDocument == null ? void 0 : ownerDocument.addEventListener("click", outside);
  const controller = new AbortController();
  toolbar.addEventListener("keydown", escape2, { signal: controller.signal });
  return { dispose() {
    ownerDocument == null ? void 0 : ownerDocument.removeEventListener("click", outside);
    controller.abort();
  }, sync() {
    var _a;
    const state = store.state;
    if (search.value !== state.searchQuery) search.value = state.searchQuery;
    const buckets = ((_a = state.buckets) == null ? void 0 : _a.length) ? state.buckets : [...new Set(state.items.map((item) => `${item.year}/${item.month}`))].sort().reverse();
    folder.sync(buckets.map((value) => ({ value, label: value.split("/")[1], summary: value.replace("/", " / ") })));
    type.sync([["image", "galleryFilterImage"], ["audio", "galleryFilterAudio"], ["other", "galleryFilterOther"]].map(([value, key]) => ({ value, label: t2(key), summary: t2(key) })));
    for (const [button, mode] of [[grid, "grid"], [list, "list"]]) {
      button.toggleClass("is-active", state.layoutMode === mode);
      button.setAttribute("aria-pressed", String(state.layoutMode === mode));
    }
    const activeInsert = state.insertMode === "webp" ? "webp" : "raw";
    for (const [btn, mode] of insertButtons) {
      btn.toggleClass("is-active", activeInsert === mode);
      btn.setAttribute("aria-pressed", String(activeInsert === mode));
    }
    const sortIndex = Math.max(0, sorts.indexOf(state.selectedSort));
    sort.text.setText(t2(sortSummaryKeys[sortIndex]));
    sortInputs.forEach((input, index) => {
      input.checked = index === sortIndex;
    });
  } };
}

// src/ui/image-viewport.js
function createViewportModel() {
  const state = { width: 1, height: 1, imageWidth: 1, imageHeight: 1, scale: 1, x: 0, y: 0, fitScale: 1 };
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const bound = () => {
    const dx = Math.max(0, (state.imageWidth * state.scale - state.width) / 2), dy = Math.max(0, (state.imageHeight * state.scale - state.height) / 2);
    state.x = clamp(state.x, -dx, dx);
    state.y = clamp(state.y, -dy, dy);
  };
  return {
    state,
    resize(width, height, imageWidth, imageHeight) {
      Object.assign(state, { width: Math.max(1, width), height: Math.max(1, height), imageWidth: Math.max(1, imageWidth), imageHeight: Math.max(1, imageHeight) });
      state.fitScale = Math.max(1e-3, Math.min((state.width - 24) / state.imageWidth, (state.height - 24) / state.imageHeight, 1));
      this.fit();
    },
    fit() {
      state.scale = state.fitScale;
      state.x = state.y = 0;
    },
    actual() {
      state.scale = 1;
      state.x = state.y = 0;
      bound();
    },
    zoom(factor, anchor = { x: 0, y: 0 }) {
      const old = state.scale;
      state.scale = clamp(old * factor, Math.min(state.fitScale, 0.1), 8);
      state.x = anchor.x - (anchor.x - state.x) * state.scale / old;
      state.y = anchor.y - (anchor.y - state.y) * state.scale / old;
      bound();
    },
    pan(dx, dy) {
      state.x += dx;
      state.y += dy;
      bound();
    }
  };
}
function mountImageViewport(stage, image, onScale) {
  const controller = new AbortController(), { signal } = controller, model = createViewportModel(), pointers = /* @__PURE__ */ new Map();
  let lastPinch = null, lastTap = null, tapStart = null;
  const draw = () => {
    const s = model.state;
    image.style.width = s.imageWidth + "px";
    image.style.height = s.imageHeight + "px";
    image.style.transform = `translate(${s.x}px,${s.y}px) scale(${s.scale})`;
    stage.toggleClass("can-pan", s.imageWidth * s.scale > s.width || s.imageHeight * s.scale > s.height);
    onScale(Math.round(s.scale * 100));
  };
  const resize = () => {
    if (!image.naturalWidth) return;
    model.resize(stage.clientWidth, stage.clientHeight, image.naturalWidth, image.naturalHeight);
    draw();
  };
  const center = (event) => {
    const rect = stage.getBoundingClientRect();
    return { x: event.clientX - rect.left - stage.clientWidth / 2, y: event.clientY - rect.top - stage.clientHeight / 2 };
  };
  const pinch = () => {
    const [a, b] = [...pointers.values()];
    return { distance: Math.hypot(a.x - b.x, a.y - b.y), center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };
  image.draggable = false;
  image.addEventListener("load", resize, { signal });
  if (image.complete && image.naturalWidth) resize();
  stage.addEventListener("wheel", (event) => {
    event.preventDefault();
    model.zoom(Math.exp(-event.deltaY * 2e-3), center(event));
    draw();
  }, { passive: false, signal });
  stage.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || pointers.size >= 2) return;
    event.preventDefault();
    stage.focus({ preventScroll: true });
    pointers.set(event.pointerId, center(event));
    stage.setPointerCapture(event.pointerId);
    tapStart = pointers.size === 1 ? { ...center(event), time: event.timeStamp } : null;
    if (pointers.size === 2) {
      lastPinch = pinch();
      lastTap = null;
    }
    stage.addClass("is-dragging");
  }, { signal });
  stage.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId)) return;
    const before = pointers.get(event.pointerId), after = center(event);
    pointers.set(event.pointerId, after);
    if (pointers.size === 2) {
      const current = pinch();
      if (lastPinch == null ? void 0 : lastPinch.distance) {
        model.zoom(current.distance / lastPinch.distance, lastPinch.center);
        model.pan(current.center.x - lastPinch.center.x, current.center.y - lastPinch.center.y);
      }
      lastPinch = current;
    } else model.pan(after.x - before.x, after.y - before.y);
    draw();
  }, { signal });
  const release = (event) => {
    if (event.type === "pointerup" && event.pointerType === "touch" && tapStart && pointers.size === 1) {
      const point = center(event), short = event.timeStamp - tapStart.time < 300 && Math.hypot(point.x - tapStart.x, point.y - tapStart.y) < 10;
      if (short && lastTap && event.timeStamp - lastTap.time < 350 && Math.hypot(point.x - lastTap.x, point.y - lastTap.y) < 24) {
        model.fit();
        draw();
        lastTap = null;
      } else lastTap = short ? { ...point, time: event.timeStamp } : null;
    }
    tapStart = null;
    pointers.delete(event.pointerId);
    lastPinch = null;
    if (!pointers.size) stage.removeClass("is-dragging");
  };
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) stage.addEventListener(event, release, { signal });
  stage.addEventListener("dblclick", (event) => {
    event.preventDefault();
    model.fit();
    draw();
  }, { signal });
  stage.addEventListener("keydown", (event) => {
    const moves = { ArrowLeft: [32, 0], ArrowRight: [-32, 0], ArrowUp: [0, 32], ArrowDown: [0, -32] };
    if (moves[event.key]) {
      event.preventDefault();
      model.pan(...moves[event.key]);
    } else if (["+", "=", "-", "0"].includes(event.key)) {
      event.preventDefault();
      if (event.key === "0") model.fit();
      else model.zoom(event.key === "-" ? 1 / 1.25 : 1.25);
    } else return;
    draw();
  }, { signal });
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  return { fit() {
    model.fit();
    draw();
  }, actual() {
    model.actual();
    draw();
  }, zoomIn() {
    model.zoom(1.25);
    draw();
  }, zoomOut() {
    model.zoom(1 / 1.25);
    draw();
  }, dispose() {
    controller.abort();
    observer.disconnect();
    pointers.clear();
  } };
}

// src/modals/dialogs.js
var import_obsidian19 = require("obsidian");

// src/ui/modal.js
var import_obsidian13 = require("obsidian");
var FileMasterModal = class extends import_obsidian13.Modal {
  open() {
    modalChrome(this);
    return super.open();
  }
};

// src/ui/document-list.js
var import_obsidian15 = require("obsidian");

// src/ui/reference-indicator.js
var import_obsidian14 = require("obsidian");
function referenceIndicator(element, plugin, count, { state = "referenceCount", icon = count > 0 ? "link" : null } = {}) {
  element.empty();
  if (icon) (0, import_obsidian14.setIcon)(element.createSpan({ cls: "fm-indicator-icon", attr: { "aria-hidden": "true" } }), icon);
  element.createSpan({ text: plugin.t(state, { count }) });
  return element;
}

// src/ui/document-list.js
var previewParents = /* @__PURE__ */ new WeakMap();
function previewParent(owner) {
  if (!previewParents.has(owner)) {
    let current = null;
    previewParents.set(owner, {
      get hoverPopover() {
        return current;
      },
      set hoverPopover(popover) {
        var _a;
        current = popover;
        (_a = popover == null ? void 0 : popover.hoverEl) == null ? void 0 : _a.addClass("fm-note-hover");
      }
    });
  }
  return previewParents.get(owner);
}
async function navigateToVaultDocument(plugin, filePath, lineNumber = null) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k;
  const file = (_c = (_b = (_a = plugin == null ? void 0 : plugin.app) == null ? void 0 : _a.vault) == null ? void 0 : _b.getAbstractFileByPath) == null ? void 0 : _c.call(_b, filePath);
  const isVaultFile = file && (file instanceof import_obsidian15.TFile || !Array.isArray(file.children) && typeof file.path === "string");
  if (!isVaultFile) {
    const msg = typeof (plugin == null ? void 0 : plugin.t) === "function" ? plugin.t("noticeCannotOpenFile", { path: filePath }) : `Cannot open ${filePath}`;
    new import_obsidian15.Notice(msg);
    return false;
  }
  const leaf = (_e = (_d = plugin.app.workspace) == null ? void 0 : _d.getLeaf) == null ? void 0 : _e.call(_d, false);
  if (!leaf || typeof leaf.openFile !== "function") {
    await ((_g = (_f = plugin.app.workspace) == null ? void 0 : _f.openLinkText) == null ? void 0 : _g.call(_f, filePath, "", false));
    return true;
  }
  await leaf.openFile(file);
  const view = leaf.view;
  if ((view == null ? void 0 : view.editor) && Number.isFinite(lineNumber) && lineNumber > 0) {
    const lineIdx = Math.max(0, lineNumber - 1);
    (_i = (_h = view.editor).setCursor) == null ? void 0 : _i.call(_h, { line: lineIdx, ch: 0 });
    (_k = (_j = view.editor).scrollIntoView) == null ? void 0 : _k.call(_j, { from: { line: lineIdx, ch: 0 }, to: { line: lineIdx, ch: 0 } }, true);
  }
  return true;
}
function noteHoverPreview(plugin, element, path, hoverParent, line = null) {
  element.addEventListener("mouseenter", (event) => {
    var _a, _b;
    (_b = (_a = plugin.app.workspace) == null ? void 0 : _a.trigger) == null ? void 0 : _b.call(_a, "hover-link", {
      event,
      source: "file-master",
      hoverParent: previewParent(hoverParent),
      targetEl: element,
      linktext: path,
      sourcePath: "",
      // Native Page preview uses the same zero-based line state as Search results.
      .../\.md$/i.test(path) && Number.isFinite(line) && line > 0 ? { state: { scroll: line - 1 } } : {}
    });
  });
}
function previewButton(parent, plugin, path, hoverParent, line = null, label = null, onSelect = null) {
  const text = label || plugin.t("btnPreview");
  const btn = parent.createEl("button", { cls: "fm-document-preview", attr: { type: "button", "aria-label": text } });
  (0, import_obsidian15.setIcon)(btn.createSpan({ cls: "fm-indicator-icon", attr: { "aria-hidden": "true" } }), "eye");
  btn.createSpan({ text });
  noteHoverPreview(plugin, btn, path, hoverParent, line);
  btn.onclick = (event) => {
    var _a, _b;
    (_a = event == null ? void 0 : event.preventDefault) == null ? void 0 : _a.call(event);
    (_b = event == null ? void 0 : event.stopPropagation) == null ? void 0 : _b.call(event);
    return onSelect ? onSelect(path, line) : navigateToVaultDocument(plugin, path, line);
  };
  return btn;
}
function documentRow(parent, plugin, document2, { renderDetails = null, referenceState = "referenceCount", hoverParent = { hoverPopover: null }, location = null, previewLabel = null, onSelect = null } = {}) {
  var _a;
  const row = parent.createDiv({ cls: "fm-list-item fm-document-row" });
  const header = row.createDiv({ cls: "fm-document-header" });
  (0, import_obsidian15.setIcon)(header.createSpan({ cls: "fm-document-icon", attr: { "aria-hidden": "true" } }), "file-text");
  const content = header.createDiv({ cls: "fm-document-content" });
  const heading = location ? content.createDiv({ cls: "fm-document-heading" }) : content;
  const name = heading.createDiv({ text: document2.path, cls: "fm-document-name internal-link", attr: { "data-href": document2.path, role: "button", tabindex: "0" } });
  if (location) heading.createSpan({ text: location, cls: "fm-document-location" });
  noteHoverPreview(plugin, name, document2.path, hoverParent, document2.line);
  const activateName = (event) => {
    var _a2;
    (_a2 = event == null ? void 0 : event.preventDefault) == null ? void 0 : _a2.call(event);
    return onSelect ? onSelect(document2.path, document2.line) : navigateToVaultDocument(plugin, document2.path, document2.line);
  };
  name.onclick = activateName;
  name.onkeydown = (event) => {
    if (event.key === "Enter" || event.key === " ") activateName(event);
  };
  if (renderDetails) renderDetails(content);
  const actions = header.createDiv({ cls: "fm-document-actions" });
  if (typeof document2.references === "number") {
    referenceIndicator(actions.createSpan({ cls: `fm-reference-indicator${referenceState === "renameReferencesUpdated" ? " is-updated" : ""}` }), plugin, document2.references, { state: referenceState, icon: referenceState === "renameReferencesUpdated" ? "check" : document2.references > 0 ? "link" : null });
  }
  const hasLinks = Array.isArray(document2.links) && document2.links.length > 0;
  let preview = hasLinks ? null : previewButton(actions, plugin, document2.path, hoverParent, document2.line, previewLabel, onSelect);
  let linksEl = null;
  if (hasLinks) {
    linksEl = row.createDiv({ cls: "fm-document-links" });
    for (const link of document2.links) {
      const linkRow = linksEl.createDiv({ cls: "fm-document-link-row" });
      const info = linkRow.createDiv({ cls: "fm-document-link-info" });
      if (link.tag) info.createSpan({ text: link.tag, cls: "fm-health-issue-label" });
      if (Number.isFinite(link.line) && link.line > 0) info.createSpan({ text: plugin.t("healthLine", { line: link.line }), cls: "fm-document-location" });
      if (link.target) info.createEl("code", { text: link.target, cls: "fm-document-link-target" });
      if (link.status) info.createSpan({ text: link.status, cls: "fm-document-location" });
      const btn = previewButton(linkRow, plugin, document2.path, hoverParent, (_a = link.line) != null ? _a : document2.line, previewLabel, onSelect);
      if (!preview) preview = btn;
    }
  }
  return { row, header, content, actions, preview, linksEl };
}

// src/modals/remote-rename.js
var import_obsidian18 = require("obsidian");

// src/ui/file-action-list.js
var import_obsidian17 = require("obsidian");

// src/plugin/remote-rename.js
var import_obsidian16 = require("obsidian");

// src/ui/remote-file-pages.js
var REMOTE_FILE_BATCH_SIZE = 20;
var RemoteFilePages = class {
  constructor(plugin, query = {}) {
    this.plugin = plugin;
    this.query = query;
    this.listeners = /* @__PURE__ */ new Set();
    this.revision = 0;
    this.pending = null;
    this.state = { items: [], buckets: [], totalCount: 0, pageIndex: 0, loaded: false, loading: false, error: null };
  }
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit() {
    this.listeners.forEach((fn) => fn(this.state));
  }
  patch(values) {
    Object.assign(this.state, values);
    this.emit();
  }
  get pageCount() {
    return Math.max(1, Math.ceil(this.state.totalCount / REMOTE_FILE_BATCH_SIZE));
  }
  load(force = false) {
    if (this.pending && !force) return this.pending;
    if (this.state.loaded && !force) return Promise.resolve();
    this.revision++;
    this.patch({ items: [], pageIndex: 0, loaded: false, error: null });
    return this.request(0);
  }
  goToPage(index) {
    if (this.pending) return this.pending;
    const page = Math.min(this.pageCount - 1, Math.max(0, Math.trunc(index) || 0));
    if (page === this.state.pageIndex && this.state.loaded && !this.state.error) return Promise.resolve();
    return this.request(page);
  }
  retry() {
    var _a;
    return this.pending || this.request((_a = this.failedPage) != null ? _a : this.state.pageIndex);
  }
  request(index) {
    const revision = this.revision, query = { ...this.query };
    this.patch({ loading: true, error: null });
    const pending = Promise.resolve().then(async () => {
      try {
        let pageIndex = index;
        let page = await this.plugin.fetchRemoteFilePage({ ...query, limit: REMOTE_FILE_BATCH_SIZE, offset: pageIndex * REMOTE_FILE_BATCH_SIZE });
        if (revision !== this.revision) return;
        const last = Math.max(0, Math.ceil(page.totalCount / REMOTE_FILE_BATCH_SIZE) - 1);
        if (pageIndex > last) {
          pageIndex = last;
          page = await this.plugin.fetchRemoteFilePage({ ...query, limit: REMOTE_FILE_BATCH_SIZE, offset: pageIndex * REMOTE_FILE_BATCH_SIZE });
          if (revision !== this.revision) return;
        }
        this.failedPage = null;
        this.patch({ items: page.items, buckets: page.buckets, totalCount: page.totalCount, pageIndex, loaded: true, loading: false, error: null });
      } catch (error) {
        if (revision === this.revision) {
          this.failedPage = index;
          this.patch({ loading: false, error: error.message || String(error) });
        }
      } finally {
        if (this.pending === pending) this.pending = null;
      }
    });
    this.pending = pending;
    return pending;
  }
  setQuery(query) {
    this.query = query;
    return this.load(true);
  }
  clear() {
    this.revision++;
    this.pending = null;
    this.failedPage = null;
    this.listeners.clear();
    Object.assign(this.state, { items: [], buckets: [], totalCount: 0, pageIndex: 0, loaded: false, loading: false, error: null });
  }
};

// src/ui/gallery-store.js
var GalleryStore = class extends RemoteFilePages {
  constructor(plugin) {
    super(plugin, { sort: "time_desc" });
    this.state = { ...this.state, searchQuery: "", selectedBuckets: [], selectedTypes: [], selectedSort: "time_desc", layoutMode: "list", insertMode: plugin.settings.galleryInsertFormat || (plugin.settings.insertOptimizedLinkOnUpload ? "webp" : "raw") };
    this.formatRevision = 0;
  }
  patch(values) {
    const changed = Object.keys(values).some((key) => ["searchQuery", "selectedBuckets", "selectedTypes", "selectedSort"].includes(key) && JSON.stringify(this.state[key]) !== JSON.stringify(values[key]));
    Object.assign(this.state, values);
    if (changed) {
      clearTimeout(this.searchTimer);
      if ("searchQuery" in values) this.searchTimer = setTimeout(() => {
        this.searchTimer = null;
        this.reloadQuery();
      }, 220);
      else this.reloadQuery();
    } else this.emit();
  }
  reloadQuery() {
    const state = this.state;
    this.query = { q: state.searchQuery, buckets: state.selectedBuckets, types: state.selectedTypes, sort: state.selectedSort };
    return this.load(true);
  }
  async setInsertMode(mode) {
    if (!["raw", "webp"].includes(mode)) return;
    const previous = this.state.insertMode, revision = ++this.formatRevision;
    this.plugin.settings.galleryInsertFormat = mode;
    this.patch({ insertMode: mode });
    try {
      await this.plugin.saveSettings();
    } catch (error) {
      if (revision === this.formatRevision) {
        this.plugin.settings.galleryInsertFormat = previous;
        this.patch({ insertMode: previous });
      }
      throw error;
    }
  }
  clear() {
    clearTimeout(this.searchTimer);
    this.formatRevision++;
    super.clear();
  }
};
function galleryStore(plugin) {
  return plugin.galleryStore || (plugin.galleryStore = new GalleryStore(plugin));
}

// src/plugin/remote-rename.js
var renameCheckpointPath = (plugin) => getLogFilePath(plugin).replace(/operation\.log$/, "rename-pending.json");
async function requestRemoteRename(plugin, payload, preview = false) {
  var _a, _b, _c, _d;
  const response = await (0, import_obsidian16.requestUrl)({ url: `${plugin.getCleanServerUrl()}/api/modules/image-host/rename${preview ? "/preview" : ""}`, method: "POST", headers: { Authorization: `Bearer ${plugin.settings.apiToken}`, "Content-Type": "application/json" }, body: JSON.stringify(payload), throw: false });
  if (response.status < 200 || response.status >= 300) {
    const error = new Error(response.status === 404 && !((_a = response.json) == null ? void 0 : _a.error) ? plugin.t("renameServerUpgrade") : ((_b = response.json) == null ? void 0 : _b.error) || `HTTP ${response.status}`);
    error.status = response.status;
    error.code = (_c = response.json) == null ? void 0 : _c.code;
    throw error;
  }
  if (!((_d = response.json) == null ? void 0 : _d.success) || !response.json.item || !Array.isArray(response.json.linkMappings)) throw new Error(plugin.t("renameInvalidResponse"));
  return response.json;
}
var remoteFileKey = (item) => `${item.year}/${item.month}/${item.filename}`;
async function scanRenameReferences(plugin, mappings, { tolerant = false, paths = null } = {}) {
  const inventory = referenceInventory(plugin);
  let currentLinks = [];
  const rewrite = createUrlRewriter(mappings, plugin.getCleanServerUrl(), (_ref, info) => {
    currentLinks.push({ line: info.line, target: info.match });
  }), documents = [], failures = [];
  let checked = 0;
  for (const file of plugin.app.vault.getFiles().filter((file2) => isDocFile2(plugin.app, file2) && (!paths || paths.has(file2.path)))) {
    try {
      currentLinks = [];
      const current = await plugin.app.vault.read(file), result = rewrite(current);
      if (result.count) documents.push({ path: file.path, references: result.count, links: currentLinks });
    } catch (error) {
      if (!tolerant) throw new Error(`${file.path}: ${error.message || error}`);
      failures.push({ path: file.path, error: error.message || String(error) });
    }
    if (++checked % 20 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return { documents, failures, references: documents.reduce((sum, doc) => sum + (doc.references || 0), 0), inventory, mappings };
}
async function loadPendingRename(plugin) {
  const adapter = plugin.app.vault.adapter, path = renameCheckpointPath(plugin);
  if (!await adapter.exists(path)) return null;
  const job = JSON.parse(await adapter.read(path));
  if (job.version !== 1 || !job.request || !job.operationId || !job.serverUrl || !job.documents || typeof job.documents !== "object" || Array.isArray(job.documents) || job.result && !Array.isArray(job.result.linkMappings)) throw new Error(plugin.t("renameInvalidCheckpoint"));
  return job;
}
var saveJob = (plugin, job) => plugin.app.vault.adapter.write(renameCheckpointPath(plugin), JSON.stringify(job));
async function executeRemoteRename(plugin, request, onProgress = null, pending = null, previewPlan = null) {
  return runAttachmentOperation(plugin, async (signal) => {
    const job = pending || { version: 1, serverUrl: plugin.getCleanServerUrl(), operationId: `rename-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`, request, documents: {}, result: null, referencePlan: previewPlan };
    if (job.serverUrl !== plugin.getCleanServerUrl()) throw new Error(plugin.t("renameServerMismatch"));
    const existing = await loadPendingRename(plugin);
    if (existing && existing.operationId !== job.operationId) throw new Error(plugin.t("renamePendingFirst"));
    job.request = { ...job.request, operationId: job.operationId };
    await saveJob(plugin, job);
    throwIfTransferCancelled(signal);
    if (!job.result) {
      try {
        job.result = await requestRemoteRename(plugin, job.request);
      } catch (error) {
        if (error.status && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429) await plugin.app.vault.adapter.remove(renameCheckpointPath(plugin));
        throw error;
      }
      await saveJob(plugin, job);
      galleryStore(plugin).load(true);
    }
    const rewrite = createUrlRewriter(job.result.linkMappings, plugin.getCleanServerUrl());
    if (!referencePlanMatches(plugin, job.referencePlan, job.result.linkMappings)) {
      job.referencePlan = await scanRenameReferences(plugin, job.result.linkMappings, { tolerant: true });
      await saveJob(plugin, job);
    }
    const baseline = referenceInventory(plugin), plan = job.referencePlan;
    const candidates = /* @__PURE__ */ new Set([
      ...plan.documents.map((doc) => doc.path),
      ...plan.failures.map((doc) => doc.path),
      ...Object.keys(job.documents),
      ...changedReferencePaths(plugin, plan.inventory, baseline)
    ]);
    const allFiles = plugin.app.vault.getFiles().filter((file) => isDocFile2(plugin.app, file));
    const files = allFiles.filter((file) => candidates.has(file.path));
    const currentPaths = new Set(allFiles.map((file) => file.path));
    for (const [path, doc] of Object.entries(job.documents)) {
      if (doc.status === "failed" && !currentPaths.has(path)) delete job.documents[path];
    }
    const textHash = (text) => computeSha256Hex(new TextEncoder().encode(text));
    for (let index = 0; index < files.length; index++) {
      throwIfTransferCancelled(signal);
      const file = files[index];
      let previous = job.documents[file.path];
      try {
        const current = await plugin.app.vault.read(file);
        if ((previous == null ? void 0 : previous.status) === "updating") {
          const confirmed = await textHash(current) === previous.afterHash;
          previous = job.documents[file.path] = {
            references: (previous.references || 0) + (confirmed ? previous.pendingReferences : 0),
            uncertain: previous.uncertain || !confirmed,
            status: "updated"
          };
          await saveJob(plugin, job);
        }
        const planned = rewrite(current);
        if (!planned.count) {
          if ((previous == null ? void 0 : previous.status) === "failed") {
            if (previous.references || previous.uncertain) job.documents[file.path] = { ...previous, status: "updated", error: void 0 };
            else delete job.documents[file.path];
            await saveJob(plugin, job);
          }
        } else {
          job.documents[file.path] = { ...previous, status: "updating", pendingReferences: planned.count, afterHash: await textHash(planned.text) };
          await saveJob(plugin, job);
          let count = 0;
          const changed = await safeModifyFileContent(plugin, file, (latest) => {
            const result = rewrite(latest);
            count = result.count;
            return result.text;
          });
          job.documents[file.path] = { references: ((previous == null ? void 0 : previous.references) || 0) + (changed ? count : 0), uncertain: (previous == null ? void 0 : previous.uncertain) || false, status: "updated" };
          await saveJob(plugin, job);
        }
      } catch (error) {
        job.documents[file.path] = { ...previous, status: "failed", error: error.message || String(error) };
        await saveJob(plugin, job);
      }
      onProgress == null ? void 0 : onProgress({ completed: index + 1, total: files.length, path: file.path });
      if (index % 20 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const validationPaths = /* @__PURE__ */ new Set([...candidates, ...changedReferencePaths(plugin, baseline)]);
    const remaining = await scanRenameReferences(plugin, job.result.linkMappings, { tolerant: true, paths: validationPaths });
    for (const failure of remaining.failures) job.documents[failure.path] = { ...job.documents[failure.path], status: "failed", error: failure.error };
    await saveJob(plugin, job);
    const failures = Object.entries(job.documents).filter(([, doc]) => doc.status === "failed").map(([path, doc]) => ({ path, error: doc.error }));
    const updated = Object.entries(job.documents).filter(([, doc]) => doc.references || doc.uncertain);
    const countsUncertain = updated.some(([, doc]) => doc.uncertain);
    const report = { item: job.result.item, oldFilename: job.request.filename, countsUncertain, updatedDocuments: updated.length, updatedReferences: updated.reduce((sum, [, doc]) => sum + (doc.references || 0), 0), documents: updated.map(([path, doc]) => ({ path, references: doc.references || 0 })), failures, remaining: remaining.documents, complete: !failures.length && !remaining.references, job };
    if (report.complete) await plugin.app.vault.adapter.remove(renameCheckpointPath(plugin));
    plugin.logOperation(report.complete ? "INFO" : "WARN", "REMOTE_RENAME", `${job.request.filename} \u2192 ${job.result.item.filename}`, { updatedDocuments: report.updatedDocuments, updatedReferences: report.updatedReferences, failures, remaining: remaining.documents });
    return report;
  });
}

// src/plugin/file-references.js
async function fileReferenceDocuments(plugin, item, paths = null, documents = null) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i;
  const remote = item.source === "remote";
  const file = remote ? item.rawObj || item : item.rawObj || plugin.app.vault.getAbstractFileByPath(item.path || item.displayPath);
  if (!file) throw new Error("Attachment not found");
  let count = 0;
  const vaultFiles = !remote ? (_c = (_b = (_a = plugin.app) == null ? void 0 : _a.vault) == null ? void 0 : _b.getFiles) == null ? void 0 : _c.call(_b) : null;
  const knownPaths = !remote ? /* @__PURE__ */ new Set([
    String(file.path || "").toLowerCase(),
    ...Array.isArray(vaultFiles) ? vaultFiles.map((f) => String(f.path || "").toLowerCase()) : []
  ]) : null;
  const match = remote ? createUrlRewriter([.../* @__PURE__ */ new Set([file.rawUrl, file.pubUrl, ...file.referenceUrls || []])].filter(Boolean).map((from) => ({ from, to: "@@file-master-reference@@" })), plugin.getCleanServerUrl()) : createLocalReferenceMatcher([file], (candidate) => isExcalidrawFile2(plugin.app, candidate), () => count++);
  const wanted = paths && new Set(paths);
  const docs = documents || plugin.app.vault.getFiles().filter((doc) => isDocFile2(plugin.app, doc)).map((file2) => ({ file: file2, path: file2.path }));
  const result = [];
  for (const doc of docs) {
    if (wanted && !wanted.has(doc.path)) continue;
    const text = (_d = doc.rawText) != null ? _d : await plugin.app.vault.read(doc.file);
    if (remote) count = match(text).count;
    else {
      count = 0;
      const docResolveLink = ((_f = (_e = plugin.app) == null ? void 0 : _e.metadataCache) == null ? void 0 : _f.getFirstLinkpathDest) ? (ref) => {
        const dest = plugin.app.metadataCache.getFirstLinkpathDest(ref, doc.path);
        return dest ? dest.path : null;
      } : null;
      const prepared = prepareDocumentTextForLocalScan(text, doc.path, knownPaths, docResolveLink);
      match(prepared);
      count = Math.max(count, ((_i = (_h = (_g = plugin.app.metadataCache) == null ? void 0 : _g.resolvedLinks) == null ? void 0 : _h[doc.path]) == null ? void 0 : _i[file.path]) || 0);
    }
    if (count) result.push({ path: doc.path, references: count });
  }
  if (wanted && [...wanted].some((path) => !docs.some((doc) => doc.path === path))) throw new Error("Referencing note not found");
  return result;
}

// src/ui/file-action-list.js
function renderItemVisualThumb(parentEl, item, plugin) {
  const t2 = (k, p) => plugin ? plugin.t(k, p) : translateUi("auto", k, p);
  const ext = getExt(item.name);
  if (IMAGE_EXTS.has(ext)) {
    const img = parentEl.createEl("img", {
      cls: "fm-item-thumb",
      attr: { "aria-label": t2("thumbEnlargeTooltip") }
    });
    img.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ImageLightboxModal2 = requireModal("ImageLightboxModal");
      new ImageLightboxModal2(plugin.app, plugin, item).open();
    };
    getItemPreviewUrl(plugin, item).then((url) => {
      if (url) img.src = url;
    });
  } else {
    const box = parentEl.createDiv({
      cls: "fm-item-icon-box",
      attr: { "aria-label": t2("thumbDetailsTooltip") }
    });
    const icon = ext === "md" ? "\u{1F4DD}" : AUDIO_EXTS.has(ext) ? "\u{1F3B5}" : ["mp4", "webm", "mov", "mkv"].includes(ext) ? "\u{1F3AC}" : ext === "pdf" ? "\u{1F4C4}" : "\u{1F4E6}";
    box.createSpan({ text: icon });
    box.createSpan({ text: (ext || "FILE").slice(0, 4).toUpperCase(), cls: "fm-item-icon-ext" });
    box.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ImageLightboxModal2 = requireModal("ImageLightboxModal");
      new ImageLightboxModal2(plugin.app, plugin, item).open();
    };
  }
}
function fileSizeBadge(parent, size) {
  if (typeof size === "number") return parent.createSpan({ text: formatBytes(size), cls: "fm-file-size" });
}
function fileMetaItem(parent, iconName, text, { cls = "", title = "" } = {}) {
  const item = parent.createSpan({
    cls: cls ? `fm-meta-item ${cls}` : "fm-meta-item",
    ...title ? { attr: { title } } : {}
  });
  if (iconName) {
    const iconEl = item.createSpan({ cls: "fm-meta-icon", attr: { "aria-hidden": "true" } });
    (0, import_obsidian17.setIcon)(iconEl, iconName);
  }
  item.createSpan({ text: String(text) });
  return item;
}
function fileMetadata(parent, item, { path = null } = {}) {
  parent.addClass("fm-file-row-meta");
  const directory = (path == null ? void 0 : path.includes("/")) ? path.slice(0, path.lastIndexOf("/")) : "";
  if (directory) fileMetaItem(parent, "folder", directory, { cls: "fm-file-location" });
}
function fileActionRow(parent, item, plugin, { selection = null, renderName = null, metadata = null, renderPreview = null } = {}) {
  const row = parent.createDiv({ cls: `fm-list-item fm-file-row${selection ? " has-selection" : ""}` });
  if (selection) selection(row.createDiv({ cls: "fm-file-row-selection" }));
  const preview = row.createDiv({ cls: "fm-file-row-preview" });
  if (renderPreview) renderPreview(preview);
  else renderItemVisualThumb(preview, item, plugin);
  const content = row.createDiv({ cls: "fm-file-row-content" });
  const name = content.createDiv({ cls: "fm-file-row-name" });
  if (renderName) renderName(name);
  else {
    name.createSpan({ text: item.name || item.filename || item.displayPath, cls: "fm-file-row-name-text" });
    fileSizeBadge(name, item.size);
  }
  const meta = content.createDiv({ cls: "fm-file-row-meta" });
  if (metadata) metadata(meta);
  else fileMetadata(meta, item);
  const actions = row.createDiv({ cls: "fm-file-row-actions" });
  return { row, content, name, meta, actions };
}
function fileReferenceButton(parent, item, plugin, paths = null, onJump = null, { otherNotes = false } = {}) {
  const button = parent.createEl("button", { cls: "fm-file-ref-button", attr: { type: "button", "aria-label": plugin.t("migrateInspectRefs") } });
  let revision = 0, lastPaths;
  const update = async (notes, unavailable = false) => {
    const unique = notes ? [...new Set(notes.map((note) => typeof note === "string" ? note : note.path))] : null;
    const signature = unique && JSON.stringify(notes);
    if (signature && signature === lastPaths) return;
    lastPaths = signature;
    const current = ++revision;
    let documents = unique == null ? void 0 : unique.map((path) => ({ path }));
    const render = (count, state) => referenceIndicator(button, plugin, count, { state: state || (otherNotes ? "referenceOtherCount" : "referenceCount") });
    render(0, (unique == null ? void 0 : unique.length) ? "renameCounting" : unique ? null : unavailable ? "renameCountUnavailable" : "renameCounting");
    button.disabled = !(unique == null ? void 0 : unique.length);
    button.onclick = (unique == null ? void 0 : unique.length) ? (event) => {
      event.preventDefault();
      event.stopPropagation();
      const NoteRefsModal2 = requireModal("NoteRefsModal");
      new NoteRefsModal2(plugin.app, item.name, documents, onJump, plugin).open();
    } : null;
    if (!(unique == null ? void 0 : unique.length)) return;
    try {
      const refs = notes.every((note) => typeof note === "object" && typeof note.references === "number") ? notes : await fileReferenceDocuments(plugin, item, unique);
      if (current !== revision) return;
      documents = refs;
      button.disabled = !refs.length;
      render(refs.reduce((sum, doc) => sum + doc.references, 0));
    } catch (e) {
      if (current === revision) render(0, "renameCountUnavailable");
    }
  };
  update(paths);
  return { button, update };
}

// src/ui/file-browser-footer.js
function fileBrowserFooter(parent, plugin, source) {
  const root = parent.createDiv({ cls: "fm-browser-footer" });
  const pagination = root.createEl("nav", { cls: "fm-browser-pagination", attr: { "aria-label": plugin.t("galleryPaginationLabel") } });
  const previous = pagination.createEl("button", { text: plugin.t("pagePrevious"), attr: { type: "button" } });
  const count = pagination.createSpan({ cls: "fm-browser-page-count", attr: { "aria-live": "polite" } });
  const next = pagination.createEl("button", { text: plugin.t("pageNext"), attr: { type: "button" } });
  const actions = root.createDiv({ cls: "fm-btn-row" });
  const retry = pagination.createEl("button", { text: plugin.t("previewRetry"), attr: { type: "button" } });
  let busy = false;
  const change = (index) => {
    if (!busy && !source.state.loading) return source.goToPage(index);
  };
  previous.onclick = () => change(source.state.pageIndex - 1);
  next.onclick = () => change(source.state.pageIndex + 1);
  retry.onclick = () => {
    if (!busy) return source.retry();
  };
  return { root, actions, pagination, previous, next, count, sync(disabled = false) {
    busy = disabled;
    const state = source.state, total = source.pageCount;
    pagination.hidden = total <= 1 && !state.error;
    previous.disabled = busy || state.loading || state.pageIndex === 0;
    next.disabled = busy || state.loading || state.pageIndex >= total - 1;
    retry.hidden = !state.error;
    retry.disabled = busy || state.loading;
    count.setText(plugin.t("pageCount", { current: state.pageIndex + 1, total }));
  } };
}

// src/modals/remote-rename.js
var RemoteRenameModal = class extends FileMasterModal {
  constructor(app, plugin, { initialItem = null, onReturn = null } = {}) {
    super(app);
    this.plugin = plugin;
    this.revision = 0;
    this.query = "";
    this.drafts = /* @__PURE__ */ new Map();
    this.initialItem = initialItem;
    this.onReturn = onReturn;
    this.renamedItem = null;
  }
  t(key, params) {
    return this.plugin.t(key, params);
  }
  returnToCaller() {
    if (this.onReturn) {
      const target = this.renamedItem || this.initialItem;
      this.close();
      this.onReturn(target);
      return;
    }
    returnToHub(this);
  }
  async onOpen() {
    var _a, _b;
    (_a = this.unsubscribe) == null ? void 0 : _a.call(this);
    (_b = this.pages) == null ? void 0 : _b.clear();
    this.closed = false;
    this.inSearch = false;
    this.modalEl.addClass("fm-ui", "fm-rename-dialog");
    this.contentEl.addClass("fm-wizard-modal", "fm-rename");
    this.shell();
    this.body.createDiv({ text: this.t("renameLoading"), cls: "fm-browser-status" });
    try {
      this.pending = await loadPendingRename(this.plugin);
      if (this.closed) return;
      if (this.pending) return this.recovery();
      if (this.initialItem) {
        this.pages = null;
        this.items = [this.initialItem];
        this.selected = this.initialItem;
        this.search();
        return;
      }
      this.pages = new RemoteFilePages(this.plugin, { sort: "time_desc" });
      this.items = [];
      this.unsubscribe = this.pages.subscribe((state) => {
        this.items = state.items;
        if (!this.closed && !this.inReview && !this.busy) this.renderList();
      });
      this.search();
      await this.pages.load();
    } catch (error) {
      if (!this.closed) this.loadError(error);
    }
  }
  shell(step, back = null) {
    var _a;
    this.contentEl.empty();
    moduleHeading(this, this.contentEl, { title: "remoteRenameTitle", symbol: "file-pen-line", step, total: 2 });
    this.body = this.contentEl.createDiv({ cls: "fm-rename-body" });
    this.browserFooter = (step === 1 || this.inSearch) && this.pages ? fileBrowserFooter(this.contentEl, this.plugin, this.pages) : null;
    this.footer = ((_a = this.browserFooter) == null ? void 0 : _a.actions) || this.contentEl.createDiv({ cls: "fm-btn-row" });
    this.cancel = this.button(this.footer, back ? "btnBack" : "btnCancel", back || (() => this.returnToCaller()));
  }
  button(parent, key, handler, primary = false) {
    const button = parent.createEl("button", { text: this.t(key), cls: primary ? "mod-cta" : "", attr: { type: "button" } });
    button.onclick = handler;
    return button;
  }
  loadError(error) {
    this.inSearch = false;
    this.shell();
    this.body.createEl("p", { text: error.message, cls: "fm-rename-error" });
    this.button(this.footer, "previewRetry", () => this.onOpen());
  }
  splitName(item) {
    const position = item.filename.lastIndexOf(".");
    const base = position > 0 ? item.filename.slice(0, position) : item.filename;
    const extension = position > 0 ? item.filename.slice(position) : "";
    const duplicate = extension && new RegExp(extension.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?=(_[a-f0-9]{8,64})?$)", "i");
    let suggestion = base;
    if (duplicate) while (duplicate.test(suggestion)) suggestion = suggestion.replace(duplicate, "");
    return { base, extension, suggestion: suggestion || base };
  }
  visualItem(item) {
    return { name: item.filename, source: "remote", rawObj: item, size: item.size };
  }
  renderEditableFile(parent, item) {
    const { base, suggestion, extension } = this.splitName(item), key = remoteFileKey(item);
    let input, radio, error;
    const select = () => {
      this.selected = item;
      if (suggestion !== base && !this.drafts.has(key)) this.drafts.set(key, suggestion);
      this.updateSelection();
    };
    const slots = fileActionRow(parent, this.visualItem(item), this.plugin, {
      selection: (parent2) => {
        radio = parent2.createEl("input", { type: "radio", attr: { name: "fm-rename-file", "aria-label": this.t("renameChooseFile", { name: item.filename }) } });
        radio.onchange = select;
      },
      renderName: (parent2) => {
        parent2.addClass("fm-rename-editor");
        input = parent2.createEl("input", { type: "text", value: suggestion, cls: "fm-rename-name-input", attr: { "aria-label": this.t("renameFilenameLabel", { name: item.filename }), spellcheck: "false" } });
        const details = parent2.createSpan({ cls: "fm-rename-file-details" });
        details.createSpan({ text: extension.toLowerCase(), cls: "fm-file-extension" });
        fileSizeBadge(details, item.size);
      }
    });
    error = slots.content.createDiv({ cls: "fm-rename-error", attr: { role: "alert" } });
    this.rowControls.set(key, { row: slots.row, input, radio, error, item });
    input.onfocus = select;
    input.oninput = () => {
      this.drafts.set(key, input.value);
      this.selected = item;
      this.preview = null;
      this.validation.empty();
      input.setAttribute("aria-invalid", "false");
      error.empty();
      this.updateSelection();
    };
    let isComposing = false;
    let lastCompositionEndAt = 0;
    input.addEventListener("compositionstart", () => {
      isComposing = true;
    });
    input.addEventListener("compositionend", () => {
      isComposing = false;
      lastCompositionEndAt = Date.now();
    });
    input.onkeydown = (event) => {
      if (event.key === "Enter" && !this.next.disabled) {
        if (event.isComposing || event.keyCode === 229 || isComposing || Date.now() - lastCompositionEndAt < 80) return;
        event.preventDefault();
        this.precheck();
      }
    };
  }
  nameChange(parent, item, newFilename, oldFilename = item.filename) {
    const box = parent.createDiv({ cls: "fm-section-box fm-rename-preview" });
    fileActionRow(box, this.visualItem(item), this.plugin, {
      renderName: (parent2) => {
        const details = parent2.createEl("dl", { cls: "fm-rename-names" });
        for (const [key, name] of [["renameBefore", oldFilename], ["renameAfter", newFilename]]) {
          details.createEl("dt", { text: this.t(key) });
          details.createEl("dd", { text: name, cls: key === "renameAfter" ? "fm-rename-new-name" : "" });
        }
      }
    });
  }
  search() {
    this.revision++;
    this.inReview = false;
    this.inSearch = true;
    this.showingStep = !!this.items.length;
    this.shell(this.showingStep ? 1 : null);
    this.body.createEl("p", { text: this.t("renameStep1Desc"), cls: "fm-module-summary" });
    if (!this.initialItem) {
      const toolbar = this.body.createDiv({ cls: "fm-toolbar-row" });
      this.searchInput = toolbar.createEl("input", { type: "search", value: this.query, cls: "fm-gallery-search", attr: { placeholder: this.t("renameSearch"), "aria-label": this.t("renameSearch") } });
      this.matchCount = toolbar.createSpan({ cls: "fm-file-row-meta" });
      this.searchInput.oninput = () => {
        this.query = this.searchInput.value;
        clearTimeout(this.searchTimer);
        this.searchTimer = setTimeout(() => {
          this.searchTimer = null;
          this.reloadRemotePage();
        }, 220);
      };
    } else {
      this.searchInput = null;
      this.matchCount = null;
    }
    this.list = this.body.createDiv({ cls: "fm-scroll-list fm-file-action-list" });
    this.rows = this.list.createDiv();
    this.rowControls = /* @__PURE__ */ new Map();
    this.validation = this.body.createDiv({ cls: "fm-rename-validation", attr: { "aria-live": "polite" } });
    this.next = this.button(this.footer, "renameNextPreview", () => this.precheck(), true);
    this.renderList();
  }
  async reloadRemotePage() {
    if (this.closed || this.checking || !this.pages) return;
    this.list.scrollTop = 0;
    return this.pages.setQuery({ q: this.query.trim(), types: ["image"], sort: "time_desc" });
  }
  renderList() {
    var _a, _b, _c, _d;
    const state = ((_a = this.pages) == null ? void 0 : _a.state) || { totalCount: this.items.length, loading: false, error: null, pageIndex: 0 };
    if (this.showingStep !== !!this.items.length) {
      this.showingStep = !!this.items.length;
      moduleHeading(this, this.contentEl, { title: "remoteRenameTitle", symbol: "file-pen-line", step: this.showingStep ? 1 : null, total: 2 });
    }
    if (!this.items.length || [...this.rowControls.keys()].some((key) => !this.items.some((item) => remoteFileKey(item) === key))) {
      this.rows.empty();
      this.rowControls.clear();
    }
    if (this.items.length && !this.rowControls.size) this.rows.empty();
    for (const item of this.items) if (!this.rowControls.has(remoteFileKey(item))) this.renderEditableFile(this.rows, item);
    (_b = this.matchCount) == null ? void 0 : _b.setText(this.t("renameFileCount", { count: state.totalCount }));
    if (!this.items.length && !state.loading && !state.error) {
      this.rows.empty();
      this.rows.createDiv({ text: this.t("renameNoFiles"), cls: "fm-empty-state" });
    }
    if (state.error) (_c = this.validation) == null ? void 0 : _c.setText(state.error);
    else if (!this.checking) (_d = this.validation) == null ? void 0 : _d.empty();
    if (this.renderedPage !== state.pageIndex) {
      this.list.scrollTop = 0;
      this.renderedPage = state.pageIndex;
    }
    this.next.hidden = !this.items.length;
    this.updateSelection();
  }
  updateSelection() {
    var _a, _b, _c, _d, _e;
    const selectedKey = this.selected && remoteFileKey(this.selected);
    for (const [key, { row, input, radio, item }] of this.rowControls) {
      const active = key === selectedKey;
      row.toggleClass("is-selected", active);
      radio.checked = active;
      radio.disabled = !!this.checking;
      input.disabled = !!this.checking;
      input.readOnly = !active;
      const value = active ? (_a = this.drafts.get(key)) != null ? _a : this.splitName(item).suggestion : this.splitName(item).suggestion;
      if (input.value !== value) input.value = value;
    }
    const draft = selectedKey && ((_b = this.drafts.get(selectedKey)) == null ? void 0 : _b.trim().normalize("NFC"));
    (_c = this.browserFooter) == null ? void 0 : _c.sync(!!this.checking);
    this.next.disabled = this.checking || !!((_e = (_d = this.pages) == null ? void 0 : _d.state) == null ? void 0 : _e.loading) || !this.rowControls.has(selectedKey) || !draft || draft === this.splitName(this.selected).base;
  }
  async precheck() {
    var _a, _b;
    if (this.next.disabled || this.checking) return;
    this.checking = true;
    const revision = ++this.revision, selected = this.selected, key = remoteFileKey(selected);
    const { extension } = this.splitName(selected);
    const request = { year: selected.year, month: selected.month, filename: selected.filename, newFilename: `${this.drafts.get(key).trim().normalize("NFC")}${extension}`, expectedSha256: selected.sha256 };
    this.validation.empty();
    const status = this.validation.createDiv({ text: this.t("renameChecking"), cls: "fm-rename-hint" });
    this.updateSelection();
    for (const { input } of this.rowControls.values()) input.disabled = true;
    if (this.searchInput) this.searchInput.disabled = true;
    try {
      const preview = await requestRemoteRename(this.plugin, request, true);
      if (this.closed || revision !== this.revision) return;
      const references = await scanRenameReferences(this.plugin, preview.linkMappings);
      if (this.closed || revision !== this.revision) return;
      this.preview = { request, preview, references };
      this.review();
    } catch (error) {
      if (!this.closed && revision === this.revision) {
        status.setText("");
        (_a = this.rowControls.get(key)) == null ? void 0 : _a.error.setText(["NAME_CONFLICT", "NAME_RESERVED"].includes(error.code) ? this.t("renameNameTaken") : error.message);
        const input = (_b = this.rowControls.get(key)) == null ? void 0 : _b.input;
        input == null ? void 0 : input.setAttribute("aria-invalid", "true");
      }
    } finally {
      this.checking = false;
      if (!this.closed && revision === this.revision && !this.inReview) {
        for (const { input } of this.rowControls.values()) input.disabled = false;
        if (this.searchInput) this.searchInput.disabled = false;
        this.updateSelection();
      }
    }
  }
  review() {
    this.inReview = true;
    this.inSearch = false;
    this.shell(2, () => this.search());
    const { request, preview, references } = this.preview;
    this.nameChange(this.body, preview.oldItem || this.selected, request.newFilename);
    if (!references.documents.length) this.body.createDiv({ text: this.t("renameNoReferences"), cls: "fm-rename-hint" });
    this.documentList(this.body, references.documents, { title: "renameAffected", state: "renameReferencesPlanned" });
    this.aliasNotice(preview);
    this.submit = this.button(this.footer, "renameApply", () => this.execute(), true);
  }
  documentList(parent, documents, { title = null, state = "referenceCount" } = {}) {
    if (!documents.length) return;
    if (title) parent.createDiv({ text: this.t(title, { documents: documents.length }), cls: "fm-section-title" });
    const list = parent.createDiv({ cls: "fm-scroll-list fm-document-list" });
    for (const doc of documents) {
      documentRow(list, this.plugin, doc, { hoverParent: this, referenceState: state });
    }
  }
  aliasNotice(data) {
    const notice = this.body.createDiv({ cls: "fm-rename-expiry" });
    (0, import_obsidian18.setIcon)(notice.createSpan({ cls: "fm-indicator-icon", attr: { "aria-hidden": "true" } }), "info");
    const expiresAt = Number(data == null ? void 0 : data.aliasExpiresAt);
    const days = Math.max(0, Math.ceil((expiresAt - Date.now()) / 864e5));
    notice.createSpan({ text: this.t(!expiresAt ? "renameAliasFallback" : days ? "renameAliasExpiry" : "renameAliasExpired", {
      days,
      date: expiresAt ? new Date(expiresAt).toLocaleDateString(getEffectiveLanguage2(this.plugin.settings) === "zh" ? "zh-CN" : "en-US") : ""
    }) });
  }
  recovery(error) {
    var _a, _b;
    this.inSearch = false;
    this.shell();
    this.body.createEl("p", { text: this.t("renamePending") });
    this.body.createDiv({ text: `${this.pending.request.filename} \u2192 ${((_b = (_a = this.pending.result) == null ? void 0 : _a.item) == null ? void 0 : _b.filename) || this.pending.request.newFilename}`, cls: "fm-rename-count" });
    if (this.pending.result) this.aliasNotice(this.pending.result);
    if (error) this.body.createDiv({ text: error.message, cls: "fm-rename-error" });
    const same = this.pending.serverUrl === this.plugin.getCleanServerUrl();
    if (!same) this.body.createEl("p", { text: this.t("renameServerMismatch"), cls: "fm-rename-error" });
    this.button(this.footer, "renameContinue", () => this.execute(this.pending), true).disabled = !same;
  }
  async execute(pending = null) {
    var _a;
    if (this.busy || !pending && !this.preview) return;
    this.busy = true;
    this.revision++;
    const request = (pending == null ? void 0 : pending.request) || this.preview.request;
    this.inSearch = false;
    this.shell();
    this.cancel.disabled = true;
    const status = this.body.createDiv({ text: this.t("renameWorking"), cls: "fm-rename-count", attr: { "aria-live": "polite" } });
    try {
      const report = await executeRemoteRename(this.plugin, request, (progress) => {
        if (!this.closed) status.setText(this.t("renameProgress", { current: progress.completed, total: progress.total }));
      }, pending, (_a = this.preview) == null ? void 0 : _a.references);
      if (this.closed) {
        new import_obsidian18.Notice(this.t(report.complete ? "renameComplete" : "renameIncomplete"));
        return;
      }
      this.result(report);
    } catch (error) {
      this.pending = await loadPendingRename(this.plugin).catch(() => pending);
      if (this.closed) {
        new import_obsidian18.Notice(error.message);
        return;
      }
      if (this.pending) this.recovery(error);
      else this.loadError(error);
    } finally {
      this.busy = false;
    }
  }
  result(report) {
    var _a;
    this.pending = report.complete ? null : report.job;
    if (report.item) this.renamedItem = report.item;
    this.shell();
    this.cancel.setText(this.t("destBtnDone"));
    this.cancel.addClass("mod-cta");
    const status = this.body.createDiv({ cls: `fm-rename-status${report.complete ? "" : " is-incomplete"}`, attr: { role: "status" } });
    (0, import_obsidian18.setIcon)(status.createSpan({ cls: "fm-rename-status-icon", attr: { "aria-hidden": "true" } }), report.complete ? "check" : "circle-alert");
    const summary = status.createDiv();
    summary.createDiv({ text: this.t(report.complete ? "renameComplete" : "renameIncomplete"), cls: "fm-rename-status-title" });
    summary.createDiv({ text: report.updatedDocuments ? this.t("renameUpdated", { documents: report.updatedDocuments, references: report.updatedReferences }) : this.t(report.complete ? "renameNoReferences" : "renameNotesPending"), cls: "fm-rename-status-desc" });
    const file = this.body.createDiv({ cls: "fm-section-box fm-rename-preview fm-rename-result-file" });
    fileActionRow(file, this.visualItem(report.item), this.plugin, {
      metadata: (parent) => fileMetaItem(parent, "history", this.t("renamePreviousName", { name: report.oldFilename }))
    });
    if (report.countsUncertain) this.body.createDiv({ text: this.t("renameCountsUncertain"), cls: "fm-rename-hint" });
    this.documentList(this.body, report.documents, { title: "renameDocumentsUpdated", state: "renameReferencesUpdated" });
    for (const failure of report.failures) this.body.createDiv({ text: `${failure.path}: ${failure.error}`, cls: "fm-rename-error" });
    this.documentList(this.body, report.remaining, { title: "renameDocumentsRemaining", state: "renameReferencesPlanned" });
    this.aliasNotice((_a = report.job) == null ? void 0 : _a.result);
    if (!report.complete) {
      this.cancel.removeClass("mod-cta");
      this.button(this.footer, "renameContinue", () => this.execute(report.job), true);
    }
  }
  onClose() {
    var _a, _b;
    (_a = this.unsubscribe) == null ? void 0 : _a.call(this);
    (_b = this.pages) == null ? void 0 : _b.clear();
    this.closed = true;
    this.revision++;
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.contentEl.empty();
  }
};

// src/modals/dialogs.js
var imageCanvasSequence = 0;
var ConfirmActionModal = class extends FileMasterModal {
  constructor(app, title, message, confirmText = "Confirm", onConfirm, plugin = null) {
    super(app);
    this.title = title;
    this.message = message;
    this.confirmText = confirmText;
    this.onConfirm = onConfirm;
    this.plugin = plugin;
    this.resolved = false;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("fm-ui", "fm-confirm-dialog");
    modalChrome(this);
    contentEl.addClass("fm-confirm-content");
    modalTitle(this, this.title);
    const p = contentEl.createEl("p", { text: this.message });
    p.style.lineHeight = "1.6";
    p.style.margin = "12px 0 18px";
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const cancelLabel = this.plugin ? this.plugin.t("btnCancel") : translateUi("auto", "btnCancel");
    const cancelBtn = btnRow.createEl("button", { text: cancelLabel });
    cancelBtn.onclick = () => {
      if (this.resolved) return;
      this.resolved = true;
      this.close();
      return this.onConfirm(false);
    };
    const okBtn = btnRow.createEl("button", { text: this.confirmText, cls: "mod-warning" });
    okBtn.onclick = () => {
      if (this.resolved) return;
      this.resolved = true;
      this.close();
      return this.onConfirm(true);
    };
  }
  onClose() {
    if (!this.resolved && this.onConfirm) {
      this.resolved = true;
      this.onConfirm(false);
    }
    this.contentEl.empty();
  }
};
var ImageLightboxModal = class _ImageLightboxModal extends FileMasterModal {
  constructor(app, plugin, item, onActionChanged = null, options = {}) {
    var _a;
    super(app);
    Object.assign(this, { plugin, item, onActionChanged });
    this.insertionTarget = (_a = options.insertionTarget) != null ? _a : captureInsertionTarget(plugin);
    this.insertMode = options.insertMode || plugin.settings.galleryInsertFormat || "raw";
    this.generation = 0;
  }
  onOpen() {
    var _a, _b, _c;
    this.closed = false;
    this.contentEl.empty();
    this.contentEl.addClass("fm-asset-viewer");
    this.modalEl.addClass("fm-ui", "fm-lightbox-dialog");
    modalChrome(this);
    const t2 = (key, params) => this.plugin.t(key, params), remote = this.item.source === "remote" ? this.item.rawObj : null;
    const image = IMAGE_EXTS.has(getExt(this.item.name));
    modalTitle(this, this.item.name);
    if (remote) {
      const titleBar = modalChrome(this).title;
      titleBar.addClass("fm-asset-title-row");
      const renameBtn = titleBar.createEl("button", { cls: "fm-asset-rename-trigger", attr: { type: "button", "aria-label": t2("previewRename") } });
      const renameIconWrap = renameBtn.createSpan({ cls: "fm-copy-icon" });
      (0, import_obsidian19.setIcon)(renameIconWrap, "pencil");
      const renameSvg = (_a = renameIconWrap.querySelector) == null ? void 0 : _a.call(renameIconWrap, "svg");
      if (renameSvg) {
        (_b = renameSvg.classList) == null ? void 0 : _b.remove("svg-icon");
        renameSvg.style.width = "13px";
        renameSvg.style.height = "13px";
        renameSvg.style.strokeWidth = "1.5px";
      }
      renameBtn.onclick = () => {
        const currentItem = remote;
        this.close();
        openModal(new RemoteRenameModal(this.app, this.plugin, {
          initialItem: currentItem,
          onReturn: (finalItem) => {
            var _a2;
            const target = finalItem || currentItem;
            if (finalItem && finalItem.filename !== currentItem.filename) {
              (_a2 = this.onActionChanged) == null ? void 0 : _a2.call(this, "renamed", { oldItem: currentItem, item: finalItem });
            }
            openModal(new _ImageLightboxModal(this.app, this.plugin, {
              source: "remote",
              name: target.name || target.filename,
              displayPath: `${target.year}/${target.month}/${target.filename}`,
              size: target.size,
              rawObj: target
            }, this.onActionChanged, { insertMode: this.insertMode, insertionTarget: this.insertionTarget })).catch((error) => new import_obsidian19.Notice(error.message));
          }
        })).catch((error) => new import_obsidian19.Notice(error.message));
      };
    }
    const location = (_c = this.item.displayPath) == null ? void 0 : _c.split("/").slice(0, -1).join(" / ");
    const layout = this.contentEl.createDiv({ cls: "fm-asset-layout" });
    const canvas = layout.createDiv({ cls: "fm-asset-canvas" });
    this.variant = "raw";
    const zoomButtons = [];
    if (image) {
      const tools = canvas.createDiv({ cls: "fm-asset-tools" });
      const variants = tools.createDiv({ cls: "fm-gallery-mode-group", attr: { role: "group", "aria-label": t2("previewVariant") } });
      const variantButtons = [];
      for (const mode of remote && hasOptimizedVariant(remote) ? ["raw", "webp"] : ["raw"]) {
        const button = variants.createEl("button", { text: t2(mode === "raw" ? "galleryModeRaw" : "galleryModeWebp"), attr: { type: "button", "aria-pressed": String(mode === "raw") } });
        button.onclick = () => {
          this.variant = mode;
          variantButtons.forEach(([b, m]) => b.setAttribute("aria-pressed", String(m === mode)));
          this.loadPreview();
        };
        variantButtons.push([button, mode]);
      }
      const zoom = tools.createDiv({ cls: "fm-asset-zoom", attr: { role: "group", "aria-label": t2("previewZoomLabel") } });
      zoomButtons.push(iconButton(zoom, this.plugin, "previewZoomOut", "minus", () => {
        var _a2;
        return (_a2 = this.viewport) == null ? void 0 : _a2.zoomOut();
      }));
      this.percentage = zoom.createEl("button", { text: "\u2014", attr: { type: "button", "aria-label": t2("previewActualSize") } });
      this.percentage.onclick = () => {
        var _a2;
        return (_a2 = this.viewport) == null ? void 0 : _a2.actual();
      };
      zoomButtons.push(this.percentage);
      zoomButtons.push(iconButton(zoom, this.plugin, "previewZoomIn", "plus", () => {
        var _a2;
        return (_a2 = this.viewport) == null ? void 0 : _a2.zoomIn();
      }));
      zoomButtons.push(iconButton(zoom, this.plugin, "previewFit", "maximize", () => {
        var _a2;
        return (_a2 = this.viewport) == null ? void 0 : _a2.fit();
      }));
    }
    this.zoomButtons = zoomButtons;
    const canvasLabel = `fm-image-canvas-${++imageCanvasSequence}`;
    canvas.createSpan({ text: t2("previewGestures"), attr: { id: canvasLabel, hidden: "" } });
    this.stage = canvas.createDiv({ cls: "fm-image-stage", attr: { tabindex: "0", role: "region", "aria-labelledby": canvasLabel } });
    this.status = canvas.createDiv({ cls: "fm-preview-status", attr: { "aria-live": "polite" } });
    const inspector = layout.createDiv({ cls: "fm-asset-inspector" });
    const actions = inspector.createDiv({ cls: "fm-asset-primary" });
    if (remote) {
      const mode = this.insertMode === "webp" && hasOptimizedVariant(remote) ? "webp" : "raw";
      const insert = actions.createEl("button", { text: t2(mode === "webp" ? "galleryInsertWebp" : "galleryInsertRaw"), cls: "mod-cta", attr: { type: "button" } });
      insert.disabled = !isInsertionTargetValid(this.plugin, this.insertionTarget);
      insert.hidden = insert.disabled;
      if (insert.disabled) actions.createDiv({ text: t2("galleryOpenNoteFirst"), cls: "fm-asset-hint" });
      insert.onclick = () => {
        if (insertMarkdownToActiveEditor(this.plugin, assetMarkdown(this.item.name, assetUrl(remote, mode)) + "\n", t2("galleryInserted"), this.insertionTarget)) this.close();
      };
      const links = inspector.createDiv({ cls: "fm-asset-section fm-asset-panel fm-asset-links" });
      links.createEl("h4", { text: t2("previewLinksTitle") });
      for (const variant of hasOptimizedVariant(remote) ? ["raw", "webp"] : ["raw"]) {
        const url = assetUrl(remote, variant);
        if (!url) continue;
        const group = links.createDiv({ cls: "fm-asset-link-variant" });
        group.createSpan({ text: t2(variant === "raw" ? "galleryTrackRaw" : "galleryTrackWebp"), cls: "fm-asset-link-label" });
        const copyActions = group.createDiv({ cls: "fm-asset-copy-pair" });
        for (const markdown of [false, true]) {
          const label = t2(variant === "raw" ? "galleryTrackRaw" : "galleryTrackWebp") + (markdown ? " \xB7 Markdown" : " \xB7 URL");
          const value = markdown ? assetMarkdown(this.item.name, url) : url;
          const copy = copyActions.createEl("button", { cls: "fm-asset-copy-action", attr: { type: "button", "aria-label": label } });
          (0, import_obsidian19.setIcon)(copy.createSpan({ cls: "fm-copy-icon" }), "copy");
          copy.createSpan({ text: markdown ? "Markdown" : "URL" });
          copy.onclick = () => copyText(this.plugin, value);
        }
      }
    } else if (this.item.rawObj) {
      const open = actions.createEl("button", { text: t2("btnOpenInObsidian"), cls: "mod-cta" });
      open.onclick = async () => {
        if (open.disabled) return;
        open.disabled = true;
        try {
          const leaf = this.app.workspace.getLeaf(false);
          if (leaf) {
            await leaf.openFile(this.item.rawObj);
            this.close();
          }
        } catch (error) {
          new import_obsidian19.Notice(error.message);
        } finally {
          open.disabled = false;
        }
      };
    }
    const properties = inspector.createDiv({ cls: "fm-asset-section fm-asset-panel" });
    properties.createEl("h4", { text: t2("previewProperties") });
    const list = properties.createEl("dl", { cls: "fm-asset-properties" });
    const property = (key, value) => {
      list.createEl("dt", { text: t2(key) });
      return list.createEl("dd", { text: String(value) });
    };
    property(remote ? "previewOriginalSize" : "previewSizeLabel", formatBytes(this.item.size));
    if (image) this.dimensions = property("previewDimensions", "\u2014");
    if (remote == null ? void 0 : remote.createdAt) {
      const created = new Date(remote.createdAt);
      if (Number.isFinite(created.getTime())) {
        const locale = this.plugin.settings.language === "zh" ? "zh-CN" : this.plugin.settings.language === "en" ? "en-GB" : void 0;
        const value = property("previewCreated", "");
        const timestamp = value.createEl("time", { cls: "fm-asset-timestamp", attr: { datetime: created.toISOString() } });
        timestamp.createSpan({ text: created.toLocaleDateString(locale, { year: "numeric", month: "2-digit", day: "2-digit" }) });
        timestamp.createSpan({ text: created.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }), cls: "fm-asset-time" });
      }
    }
    if (location) property("previewPathLabel", location);
    if (!remote && this.item.source !== "trash") property("previewSource", t2("previewSourceLocal"));
    if (remote) {
      const management = inspector.createDiv({ cls: "fm-asset-panel fm-asset-management" });
      const protection = management.createDiv({ cls: "fm-asset-section fm-asset-protection" });
      const protectionRow = protection.createDiv({ cls: "fm-asset-section-heading" });
      protectionRow.createEl("h4", { text: t2("previewProtection") });
      const lock = protectionRow.createEl("button", { cls: "fm-asset-lock-switch", attr: { type: "button", role: "switch" } });
      const protectionHelp = protection.createDiv({ cls: "fm-asset-hint" });
      const danger = management.createDiv({ cls: "fm-asset-section fm-asset-danger" });
      const dangerRow = danger.createDiv({ cls: "fm-asset-section-heading" });
      dangerRow.createEl("h4", { text: t2("previewDanger") });
      const del = dangerRow.createEl("button", { cls: "fm-asset-trash-action", text: t2("galleryBtnDelete"), attr: { type: "button" } });
      danger.createDiv({ text: t2("previewTrashHelp"), cls: "fm-asset-hint" });
      const update = () => {
        lock.setAttribute("aria-label", t2(remote.locked ? "galleryBtnUnlock" : "galleryBtnLock"));
        lock.setAttribute("aria-checked", String(Boolean(remote.locked)));
        protectionHelp.setText(t2(remote.locked ? "previewProtectionLocked" : "previewProtectionHelp"));
        del.disabled = Boolean(remote.locked || this.deleting);
      };
      update();
      lock.onclick = async () => {
        var _a2;
        if (lock.disabled) return;
        lock.disabled = true;
        del.disabled = true;
        try {
          const locked = !remote.locked;
          await this.plugin.toggleRemoteFileLock(remote.year, remote.month, remote.filename, locked);
          remote.locked = locked;
          if (!this.closed) {
            update();
            new import_obsidian19.Notice(t2(locked ? "previewProtected" : "previewUnprotected"));
          }
          (_a2 = this.onActionChanged) == null ? void 0 : _a2.call(this, "lock", remote);
        } catch (error) {
          new import_obsidian19.Notice(t2("previewLockFailed", { err: error.message }));
        } finally {
          lock.disabled = false;
          if (!this.closed) update();
        }
      };
      del.onclick = async () => {
        if (del.disabled || this.deleting || remote.locked) return;
        del.disabled = true;
        const confirm = new ConfirmActionModal(this.app, t2("previewTrashConfirmTitle"), t2("galleryDeleteConfirm", { name: this.item.name }), t2("galleryBtnDelete"), async (confirmed) => {
          var _a2;
          if (!confirmed || this.closed) {
            if (!this.closed) update();
            return;
          }
          if (remote.locked || this.deleting) {
            update();
            return;
          }
          this.deleting = true;
          lock.disabled = true;
          try {
            await this.plugin.deleteRemoteFile(remote.year, remote.month, remote.filename);
            (_a2 = this.onActionChanged) == null ? void 0 : _a2.call(this, "deleted", remote);
            new import_obsidian19.Notice(t2("galleryDeleteSuccess", { name: this.item.name }));
            this.close();
          } catch (error) {
            new import_obsidian19.Notice(t2("previewDeleteFailed", { err: error.message }));
          } finally {
            this.deleting = false;
            lock.disabled = false;
            if (!this.closed) update();
          }
        }, this.plugin);
        try {
          await openModal(confirm);
        } catch (error) {
          update();
          new import_obsidian19.Notice(error.message);
        }
      };
    }
    if (image) this.loadPreview();
    else {
      this.stage.createDiv({ text: t2("previewNonImageTip", { ext: getExt(this.item.name).toUpperCase() }) });
      this.status.hidden = true;
    }
  }
  async loadPreview() {
    var _a, _b, _c;
    const generation = ++this.generation, t2 = (key) => this.plugin.t(key);
    (_a = this.viewport) == null ? void 0 : _a.dispose();
    this.viewport = null;
    (_b = this.imageEvents) == null ? void 0 : _b.abort();
    this.imageEvents = new AbortController();
    this.stage.empty();
    this.status.empty();
    this.status.createSpan({ text: t2("previewLoading") });
    this.zoomButtons.forEach((button) => button.disabled = true);
    (_c = this.percentage) == null ? void 0 : _c.setText("\u2014");
    if (this.dimensions) this.dimensions.setText("\u2014");
    const current = () => !this.closed && generation === this.generation;
    const failed = () => {
      if (!current()) return;
      this.status.empty();
      this.status.createSpan({ text: t2("previewLoadFailed") });
      const retry = this.status.createEl("button", { text: t2("previewRetry") });
      retry.onclick = () => this.loadPreview();
    };
    try {
      const remote = this.item.source === "remote" ? this.item.rawObj : null;
      const url = typeof this.item.loadPreviewUrl === "function" ? await this.item.loadPreviewUrl() : remote ? assetUrl(remote, this.variant) : await getItemPreviewUrl(this.plugin, this.item);
      if (!current()) {
        if (url && url.startsWith("blob:") && typeof this.item.loadPreviewUrl === "function") URL.revokeObjectURL(url);
        return;
      }
      if (!url) {
        failed();
        return;
      }
      if (this._ownedBlobUrl) {
        URL.revokeObjectURL(this._ownedBlobUrl);
        this._ownedBlobUrl = null;
      }
      if (url.startsWith("blob:") && typeof this.item.loadPreviewUrl === "function") this._ownedBlobUrl = url;
      const img = this.stage.createEl("img", { cls: "fm-viewport-image", attr: { alt: this.item.name, draggable: "false" } });
      img.addEventListener("load", () => {
        var _a2;
        if (!current()) return;
        this.status.empty();
        this.zoomButtons.forEach((button) => button.disabled = false);
        (_a2 = this.dimensions) == null ? void 0 : _a2.setText(`${img.naturalWidth} \xD7 ${img.naturalHeight}`);
        this.viewport = mountImageViewport(this.stage, img, (percent) => this.percentage.setText(percent + "%"));
      }, { once: true, signal: this.imageEvents.signal });
      img.addEventListener("error", failed, { once: true, signal: this.imageEvents.signal });
      img.src = url;
    } catch (e) {
      failed();
    }
  }
  onClose() {
    var _a, _b;
    this.closed = true;
    this.generation++;
    (_a = this.imageEvents) == null ? void 0 : _a.abort();
    (_b = this.viewport) == null ? void 0 : _b.dispose();
    this.viewport = null;
    if (this._ownedBlobUrl) {
      URL.revokeObjectURL(this._ownedBlobUrl);
      this._ownedBlobUrl = null;
    }
    this.contentEl.empty();
  }
};
var NoteRefsModal = class extends FileMasterModal {
  constructor(app, itemName, refNotePaths, onJump, plugin = null) {
    super(app);
    this.itemName = itemName;
    this.refNotePaths = refNotePaths || [];
    this.onJump = onJump;
    this.plugin = plugin;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("fm-reference-dialog");
    contentEl.addClass("fm-wizard-modal");
    const t2 = (k, p) => this.plugin ? this.plugin.t(k, p) : translateUi("auto", k, p);
    modalTitle(this, t2("noteRefsTitle", { name: this.itemName, count: this.refNotePaths.length }));
    if (this.refNotePaths.length === 0) {
      contentEl.createDiv({
        cls: "fm-section-box",
        text: t2("noteRefsNone"),
        attr: { style: "text-align: center; padding: 24px;" }
      });
    } else {
      contentEl.createEl("p", { text: t2("notePreviewHint"), cls: "fm-inline-hint" });
      const listEl = contentEl.createDiv({ cls: "fm-scroll-list fm-document-list" });
      for (const notePath of this.refNotePaths) {
        const host = this.plugin || { app: this.app, t: t2 };
        documentRow(listEl, host, typeof notePath === "string" ? { path: notePath } : notePath, {
          hoverParent: this,
          onSelect: async (path, line) => {
            if (typeof this.onJump === "function") {
              await this.onJump(path, line);
              this.close();
              return true;
            }
            const opened = await navigateToVaultDocument(host, path, line);
            if (opened) this.close();
            return opened;
          }
        });
      }
    }
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const closeBtn = btnRow.createEl("button", { text: t2("closeBtn") });
    closeBtn.onclick = () => this.close();
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/modals/active-note.js
var import_obsidian20 = require("obsidian");
var ActiveNoteActionModal = class extends FileMasterModal {
  constructor(app, plugin, targetFile, actionType = "migrate", options = {}) {
    var _a;
    super(app);
    this.plugin = plugin;
    this.targetFile = targetFile;
    this.actionType = actionType;
    this.fromHub = Boolean(options == null ? void 0 : options.fromHub);
    this.step = "loading";
    this.items = [];
    this.deleteLocalAfter = Boolean((_a = plugin == null ? void 0 : plugin.settings) == null ? void 0 : _a.deleteLocalAfterMigrate);
    this.syncOtherNotes = true;
    this.conflictStrategy = "reuse";
    this.uploadConflictStrategy = "rename";
    this.hadConflictStep = false;
    this.result = null;
  }
  t(k, p) {
    return this.plugin ? this.plugin.t(k, p) : k;
  }
  getUniqueOtherRefNotes(onlySelected = false) {
    const set = /* @__PURE__ */ new Set();
    for (const item of this.items) {
      if (onlySelected && !item.selected) continue;
      for (const p of item.otherRefNotes || []) {
        set.add(p);
      }
    }
    return [...set];
  }
  async onOpen() {
    this.render();
    if (this.actionType === "migrate") {
      try {
        this.items = await scanActiveNoteLocalAttachments(this.plugin, this.targetFile);
        if (this.transferClosed) return;
        this.step = "preview";
      } catch (err) {
        this.result = { success: false, message: err.message || String(err) };
        this.step = "result";
      }
      this.render();
    } else {
      try {
        this.items = await scanActiveNoteRemoteAttachments(this.plugin, this.targetFile);
        if (this.transferClosed) return;
        if (this.items.length === 0) {
          this.result = { success: true, count: 0, processedItems: [], failures: [] };
          this.step = "result";
          this.render();
          return;
        }
        const hasConflicts = this.items.some((item) => item.hasConflict);
        const hasOtherRefs = this.items.some((item) => {
          var _a;
          return (((_a = item.otherRefNotes) == null ? void 0 : _a.length) || 0) > 0;
        });
        if (hasConflicts || hasOtherRefs) {
          this.hadConflictStep = true;
          this.step = "conflict";
          this.render();
        } else {
          this.step = "running";
          this.render();
          await this.execute(this.items);
        }
      } catch (err) {
        this.result = { success: false, message: err.message || String(err) };
        this.step = "result";
        this.render();
      }
    }
  }
  renderFileChoices(list, updateAction, withProtection = false) {
    for (const item of this.items) {
      const { actions } = fileActionRow(list, item, this.plugin, {
        selection: (parent) => {
          const checkbox = parent.createEl("input", { type: "checkbox", attr: { "aria-label": item.name } });
          checkbox.checked = item.selected;
          checkbox.onchange = () => {
            item.selected = checkbox.checked;
            updateAction();
          };
        },
        metadata: (parent) => {
          var _a;
          return fileMetadata(parent, item, { path: item.hasConflict ? (_a = item.existingFile) == null ? void 0 : _a.path : item.displayPath || item.idealPath });
        }
      });
      const notes = item.otherRefNotes || [];
      if (notes.length) fileReferenceButton(actions, item, this.plugin, notes, () => this.close(), { otherNotes: true });
      if (withProtection) {
        const lock = actions.createEl("button", { cls: "fm-file-protect", attr: { type: "button" } });
        const render = () => {
          lock.empty();
          (0, import_obsidian20.setIcon)(lock.createSpan({ cls: "fm-indicator-icon" }), item.locked ? "lock" : "lock-open");
          lock.createSpan({ text: this.t(item.locked ? "activeNoteBtnLockOn" : "activeNoteBtnLockOff") });
          lock.setAttribute("aria-pressed", String(!!item.locked));
        };
        lock.onclick = () => {
          item.locked = !item.locked;
          render();
        };
        render();
      }
    }
  }
  render() {
    var _a, _b, _c, _d;
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("fm-wizard-modal");
    const upload = this.actionType === "migrate";
    const withSteps = this.items.length > 0 && !["loading", "result"].includes(this.step) && (upload || this.hadConflictStep || this.step === "conflict");
    const step = ["loading", "preview", "conflict"].includes(this.step) ? 1 : 2;
    moduleHeading(this, contentEl, { title: upload ? "actNoteUpTitle" : "actNoteDownTitle", symbol: upload ? "upload" : "download", step: withSteps ? step : null, total: 2 });
    contentEl.createDiv({
      text: `\u{1F4C4} ${this.targetFile.path}`,
      attr: { style: "font-size: 12px; color: var(--text-muted); margin-bottom: 12px;" }
    });
    if (this.step === "loading") {
      const box = contentEl.createDiv({ cls: "fm-section-box" });
      box.createDiv({
        text: this.t("activeNoteScanning"),
        attr: { style: "font-size: 13px; color: var(--text-accent);" }
      });
      return;
    }
    if (this.step === "conflict") {
      const conflictItems = this.items.filter((i) => i.hasConflict);
      const otherRefNotesAll = this.getUniqueOtherRefNotes(false);
      if (conflictItems.length > 0) {
        const warnBanner = contentEl.createDiv({
          cls: "fm-result-banner fm-result-banner-error",
          attr: { style: "margin-bottom: 12px;" }
        });
        warnBanner.createDiv({
          cls: "fm-result-banner-title",
          text: this.t("activeNoteDownConflictTitle", { count: conflictItems.length }),
          attr: { style: "margin-bottom: 0;" }
        });
      } else if (otherRefNotesAll.length > 0) {
        const infoBanner = contentEl.createDiv({
          cls: "fm-result-banner fm-result-banner-instant",
          attr: { style: "margin-bottom: 12px;" }
        });
        infoBanner.createDiv({
          cls: "fm-result-banner-title",
          text: this.t("activeNoteDownOtherRefsTitle", { count: otherRefNotesAll.length }),
          attr: { style: "margin-bottom: 0;" }
        });
      }
      const listEl = contentEl.createDiv({
        cls: "fm-scroll-list fm-file-action-list",
        attr: { style: "max-height: 220px;" }
      });
      let runBtn = null;
      const updateRunBtnLabel = () => {
        if (!runBtn) return;
        const selectedCount = this.items.filter((i) => i.selected).length;
        runBtn.setText(this.t("activeNoteStartDownload", { count: selectedCount }));
      };
      this.renderFileChoices(listEl, updateRunBtnLabel);
      if (otherRefNotesAll.length > 0 || conflictItems.length > 0) {
        const optionsBox = contentEl.createDiv({
          cls: "fm-section-box",
          attr: { style: "margin-top: 10px; display: flex; flex-direction: column; gap: 10px;" }
        });
        if (otherRefNotesAll.length > 0) {
          const syncLabel = optionsBox.createEl("label", {
            cls: "fm-check-row",
            attr: { style: "margin: 0; cursor: pointer;" }
          });
          const syncCb = syncLabel.createEl("input", { type: "checkbox" });
          syncCb.checked = this.syncOtherNotes;
          syncCb.onchange = () => {
            this.syncOtherNotes = syncCb.checked;
          };
          syncLabel.createSpan({
            text: this.t("activeNoteSyncOtherDownloadOpt", { count: otherRefNotesAll.length })
          });
        }
        if (conflictItems.length > 0) {
          const strategyWrap = optionsBox.createDiv({
            attr: {
              style: otherRefNotesAll.length > 0 ? "border-top: 1px solid var(--background-modifier-border); padding-top: 10px;" : ""
            }
          });
          strategyWrap.createDiv({
            text: this.t("activeNoteDownStrategyTitle"),
            cls: "fm-section-title"
          });
          const strategies = [
            { value: "reuse", label: this.t("activeNoteDownOptReuse") },
            { value: "rename", label: this.t("activeNoteDownOptRename") },
            { value: "overwrite", label: this.t("activeNoteDownOptOverwrite") }
          ];
          for (const st of strategies) {
            const rowLabel = strategyWrap.createEl("label", {
              cls: "fm-check-row",
              attr: { style: "cursor:pointer;" }
            });
            const radio = rowLabel.createEl("input", {
              type: "radio",
              attr: { name: "fm-down-conflict-strategy", value: st.value }
            });
            radio.checked = this.conflictStrategy === st.value;
            radio.onchange = () => {
              if (radio.checked) this.conflictStrategy = st.value;
            };
            rowLabel.createSpan({ text: st.label });
          }
        }
      }
      const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
      const cancelBtn = btnRow.createEl("button", { text: this.t("btnCancel") });
      cancelBtn.onclick = () => returnToHub(this);
      runBtn = btnRow.createEl("button", {
        text: this.t("activeNoteStartDownload", { count: this.items.filter((i) => i.selected).length }),
        cls: "mod-cta"
      });
      runBtn.onclick = async () => {
        const selected = this.items.filter((i) => i.selected);
        if (selected.length === 0) {
          new import_obsidian20.Notice(this.t("activeNoteSelectRequired"));
          return;
        }
        this.step = "running";
        this.render();
        await this.execute(selected);
      };
      return;
    }
    if (this.step === "preview") {
      if (this.items.length === 0) {
        const emptyBanner = contentEl.createDiv({
          cls: "fm-section-box",
          attr: { style: "text-align: center; padding: 24px 16px;" }
        });
        emptyBanner.createDiv({
          text: this.t("activeNoteNoLocal"),
          attr: { style: "font-size: 14px; color: var(--text-muted);" }
        });
        const btnRow2 = contentEl.createDiv({ cls: "fm-btn-row" });
        const closeBtn = btnRow2.createEl("button", { text: this.t(this.fromHub ? "btnCancel" : "closeBtn") });
        closeBtn.onclick = () => returnToHub(this);
        return;
      }
      contentEl.createEl("p", {
        text: this.t("activeNoteStep1Desc", { count: this.items.length }),
        cls: "fm-module-summary"
      });
      const listEl = contentEl.createDiv({
        cls: "fm-scroll-list fm-file-action-list",
        attr: { style: "max-height: 240px;" }
      });
      let runBtn = null;
      const updateRunBtnLabel = () => {
        if (!runBtn) return;
        const selectedCount = this.items.filter((i) => i.selected).length;
        runBtn.setText(this.t("activeNoteStartUpload", { count: selectedCount }));
      };
      this.renderFileChoices(listEl, updateRunBtnLabel, true);
      contentEl.createDiv({ text: this.t("activeNoteLockExplain"), cls: "fm-inline-hint" });
      renderUploadConflictBox(contentEl, this.plugin, this.items, this.uploadConflictStrategy, (val) => {
        this.uploadConflictStrategy = val;
      });
      const otherRefNotesAll = this.getUniqueOtherRefNotes(false);
      const optBox = contentEl.createDiv({
        cls: "fm-section-box",
        attr: { style: "margin-top: 8px; display: flex; flex-direction: column; gap: 10px;" }
      });
      if (otherRefNotesAll.length > 0) {
        const syncLabel = optBox.createEl("label", {
          cls: "fm-check-row",
          attr: { style: "margin: 0; cursor: pointer;" }
        });
        const syncCb = syncLabel.createEl("input", { type: "checkbox" });
        syncCb.checked = this.syncOtherNotes;
        syncCb.onchange = () => {
          this.syncOtherNotes = syncCb.checked;
        };
        syncLabel.createSpan({
          text: this.t("activeNoteSyncOtherUploadOpt", { count: otherRefNotesAll.length })
        });
      }
      const delWrap = optBox.createDiv({
        attr: {
          style: otherRefNotesAll.length > 0 ? "border-top: 1px solid var(--background-modifier-border); padding-top: 10px;" : ""
        }
      });
      const delLabel = delWrap.createEl("label", {
        cls: "fm-check-row",
        attr: { style: "margin: 0; cursor: pointer;" }
      });
      const delCb = delLabel.createEl("input", { type: "checkbox" });
      delCb.checked = this.deleteLocalAfter;
      delCb.onchange = () => {
        this.deleteLocalAfter = delCb.checked;
      };
      delLabel.createSpan({ text: this.t("activeNoteDeleteLocalOpt") });
      const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
      const cancelBtn = btnRow.createEl("button", { text: this.t("btnCancel") });
      cancelBtn.onclick = () => returnToHub(this);
      runBtn = btnRow.createEl("button", {
        text: this.t("activeNoteStartUpload", { count: this.items.filter((i) => i.selected).length }),
        cls: "mod-cta"
      });
      runBtn.onclick = async () => {
        const selected = this.items.filter((i) => i.selected);
        if (selected.length === 0) {
          new import_obsidian20.Notice(this.t("activeNoteSelectRequired"));
          return;
        }
        this.step = "running";
        this.render();
        await this.execute(selected);
      };
      return;
    }
    if (this.step === "running") {
      const box = contentEl.createDiv({ cls: "fm-section-box" });
      const progressHeader = box.createDiv({ attr: { style: "display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;" } });
      this.statusText = progressHeader.createDiv({
        text: this.t("activeNoteScanning"),
        attr: { style: "font-size: 12.5px; color: var(--text-accent); font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:65%;" }
      });
      this.speedText = progressHeader.createDiv({
        attr: { style: "font-size: 11.5px; font-family:var(--font-monospace); color: var(--text-muted); font-weight: 600; white-space:nowrap;" }
      });
      const wrap = box.createDiv({ cls: "fm-progress-wrap" });
      this.progressBar = wrap.createDiv({ cls: "fm-progress-bar", attr: { style: "width: 10%; margin-bottom:8px;" } });
      const stop = box.createEl("button", { text: this.t("transferStop") });
      stop.onclick = () => {
        var _a2;
        (_a2 = this.transferController) == null ? void 0 : _a2.abort();
        stop.disabled = true;
        this.statusText.setText(this.t("transferStopping"));
      };
    } else if (this.step === "result") {
      const failures = ((_a = this.result) == null ? void 0 : _a.failures) || [];
      const processedItems = ((_b = this.result) == null ? void 0 : _b.processedItems) || [];
      if (!this.result.success) {
        const errBanner = contentEl.createDiv({ cls: "fm-result-banner fm-result-banner-error" });
        errBanner.createDiv({ cls: "fm-result-banner-title", text: "\u274C " + this.result.message });
      } else {
        if (this.result.count > 0) {
          const banner = contentEl.createDiv({ cls: "fm-result-banner fm-result-banner-success" });
          const completed = this.t(this.actionType === "migrate" ? "transferUploaded" : "transferDownloaded", { count: this.result.count });
          banner.createDiv({ cls: "fm-result-banner-title", text: this.result.cancelled ? this.t("transferCancelled") : completed });
          if (this.result.cancelled) banner.createDiv({ cls: "fm-result-banner-desc", text: completed });
          const trashFailedList = processedItems.filter((p) => p.trashError);
          if (trashFailedList.length > 0) {
            const warnBox = contentEl.createDiv({
              cls: "fm-alert fm-alert-warning",
              attr: { style: "margin-top: 10px; margin-bottom: 6px; font-size: 12px;" }
            });
            warnBox.createSpan({
              text: this.t("activeNoteTrashFailedNotice", { count: trashFailedList.length })
            });
          }
          if (processedItems.length > 0) {
            const listBox = contentEl.createDiv({
              cls: "fm-section-box",
              attr: { style: "margin-top: 10px;" }
            });
            listBox.createDiv({
              text: this.t("activeNoteResultListTitle", { count: processedItems.length }),
              cls: "fm-section-title"
            });
            const listEl = listBox.createDiv({
              cls: "fm-scroll-list fm-file-action-list",
              attr: { style: "max-height: 220px; margin-bottom: 0;" }
            });
            for (const pItem of processedItems) {
              const { actions: rightBox } = fileActionRow(listEl, pItem, this.plugin, { metadata: (parent) => fileMetadata(parent, pItem, { path: pItem.displayPath }) });
              if (pItem.syncedOtherNotes > 0) {
                const syncedPaths = Array.isArray(pItem.syncedOtherNotePaths) ? pItem.syncedOtherNotePaths : [];
                const syncedBadge = rightBox.createSpan({
                  text: this.t("activeNoteBadgeSyncedNotes", { count: pItem.syncedOtherNotes }),
                  cls: syncedPaths.length > 0 ? "fm-tag fm-tag-ref fm-clickable-badge" : "fm-tag fm-tag-ref",
                  attr: syncedPaths.length > 0 ? { "aria-label": this.t("activeNoteInspectOtherRefs") } : {}
                });
                if (syncedPaths.length > 0) {
                  syncedBadge.onclick = (e) => {
                    e.stopPropagation();
                    new NoteRefsModal(this.app, pItem.name, syncedPaths, () => this.close(), this.plugin).open();
                  };
                }
              }
              if (pItem.trashedLocal) {
                rightBox.createSpan({ text: this.t("activeNoteBadgeTrashedLocal"), cls: "fm-tag fm-tag-info" });
              } else if (pItem.trashError) {
                rightBox.createSpan({
                  text: this.t("activeNoteBadgeTrashFailed"),
                  cls: "fm-tag fm-tag-danger",
                  attr: { "aria-label": String(pItem.trashError) }
                });
              } else if (pItem.keptForOtherRefs > 0) {
                const keptPaths = Array.isArray(pItem.keptForOtherRefPaths) ? pItem.keptForOtherRefPaths : [];
                const keptBadge = rightBox.createSpan({
                  text: this.t("activeNoteBadgeKeptForOtherRefs", { count: pItem.keptForOtherRefs }),
                  cls: keptPaths.length > 0 ? "fm-tag fm-tag-warning fm-clickable-badge" : "fm-tag fm-tag-warning",
                  attr: keptPaths.length > 0 ? { "aria-label": this.t("activeNoteInspectOtherRefs") } : {}
                });
                if (keptPaths.length > 0) {
                  keptBadge.onclick = (e) => {
                    e.stopPropagation();
                    new NoteRefsModal(this.app, pItem.name, keptPaths, () => this.close(), this.plugin).open();
                  };
                }
              }
              if (pItem.locked) {
                rightBox.createSpan({ text: this.t("activeNoteBtnLockOn"), cls: "fm-tag fm-tag-info" });
              }
              let badgeKey = "activeNoteBadgeDownloaded";
              if (pItem.action === "reused") badgeKey = "activeNoteBadgeReused";
              else if (pItem.action === "overwritten") badgeKey = "activeNoteBadgeOverwritten";
              else if (pItem.action === "uploaded") badgeKey = "activeNoteBadgeUploaded";
              rightBox.createSpan({
                text: this.t(badgeKey),
                cls: "fm-tag fm-tag-info"
              });
            }
          }
        } else if (this.result.cancelled) {
          contentEl.createDiv({ cls: "fm-result-banner fm-result-banner-warning" }).createDiv({ cls: "fm-result-banner-title", text: this.t("transferCancelled") });
        } else if (failures.length === 0) {
          const emptyBanner = contentEl.createDiv({ cls: "fm-section-box", attr: { style: "text-align: center; padding: 24px 16px;" } });
          emptyBanner.createDiv({
            text: this.actionType === "migrate" ? this.t("activeNoteNoLocal") : this.t("activeNoteNoRemote"),
            attr: { style: "font-size: 14px; color: var(--text-muted);" }
          });
        }
        if (failures.length > 0) {
          const failBanner = contentEl.createDiv({
            cls: "fm-result-banner fm-result-banner-error",
            attr: { style: "margin-top: 10px;" }
          });
          const failTitleKey = this.actionType === "migrate" ? "activeNoteFailedTitle" : "activeNoteDownFailedTitle";
          failBanner.createDiv({
            cls: "fm-result-banner-title",
            text: this.t(failTitleKey, { failed: failures.length })
          });
          for (const f of failures) {
            const reason = formatFriendlyError(this, f.error);
            failBanner.createDiv({
              cls: "fm-result-banner-desc",
              text: `\u2022 ${f.name} (${formatBytes(f.size || 0)}): ${reason}`,
              attr: { style: "margin-top: 4px;" }
            });
          }
        }
      }
      const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
      if (this.actionType === "migrate" && processedItems.length > 0) {
        let noteReportPath = null;
        const exportBtn = btnRow.createEl("button", { text: this.t("batchExportReport") });
        exportBtn.onclick = async () => {
          exportBtn.disabled = true;
          try {
            noteReportPath = await exportBatchMigrateReportToRoot(this.plugin, {
              count: this.result.count,
              docs: 1,
              trashed: processedItems.filter((p) => p.trashedLocal).length,
              processedItems,
              failures: this.result.failures || [],
              totalBytes: processedItems.reduce((s, p) => s + (p.size || 0), 0)
            });
            exportBtn.setText(this.t("batchReportExported"));
            if (!btnRow.querySelector(".fm-open-report-btn")) {
              const openBtn = btnRow.createEl("button", {
                text: this.t("batchOpenReport"),
                cls: "fm-open-report-btn"
              });
              openBtn.onclick = () => {
                if (noteReportPath) {
                  this.app.workspace.openLinkText(noteReportPath, "", true);
                }
                this.close();
              };
            }
          } catch (err) {
            new import_obsidian20.Notice("\u274C " + err.message);
            exportBtn.disabled = false;
          }
        };
      }
      if ((_d = (_c = this.result) == null ? void 0 : _c.retryItems) == null ? void 0 : _d.length) {
        const retry = btnRow.createEl("button", { text: this.t("transferRetry") });
        retry.onclick = async () => {
          const pending = this.result.retryItems;
          this.step = "running";
          this.render();
          await this.execute(pending, { retry: true });
        };
      }
      const doneBtn = btnRow.createEl("button", { text: this.t("destBtnDone"), cls: "mod-cta" });
      doneBtn.onclick = () => returnToHub(this);
    }
  }
  async execute(selectedItems = null, { retry = false } = {}) {
    this.transferController = new AbortController();
    try {
      if (this.actionType === "migrate") {
        const res = await this.plugin.executeMigrateNoteDirect(
          this.targetFile,
          (cur, total, name, stats) => {
            if (this.progressBar) {
              const pct = Math.round(cur / Math.max(1, total) * 100);
              this.progressBar.style.width = `${pct}%`;
            }
            if (this.statusText) {
              this.statusText.setText(this.t("activeNoteProcessing", { current: cur, total, name }));
            }
            if (this.speedText && (stats == null ? void 0 : stats.speedText)) {
              const eta = stats.etaText ? ` \xB7 \u5269\u4F59\u7EA6 ${stats.etaText}` : "";
              this.speedText.setText(`\u26A1 ${stats.speedText}${eta}`);
            }
          },
          {
            items: selectedItems || this.items.filter((i) => i.selected),
            deleteLocalAfter: this.deleteLocalAfter,
            syncOtherNotes: this.syncOtherNotes,
            conflictStrategy: this.uploadConflictStrategy,
            signal: this.transferController.signal,
            returnDetails: true,
            expectedCheckpoint: retry ? this.checkpointIdentity : null,
            preserveOtherCheckpoint: retry
          }
        );
        const count = typeof res === "object" ? res.count || 0 : Number(res || 0);
        const processedItems = typeof res === "object" && Array.isArray(res.processedItems) ? res.processedItems : [];
        const failures = typeof res === "object" && Array.isArray(res.failures) ? res.failures : [];
        this.checkpointIdentity = (res == null ? void 0 : res.checkpointId) ? { operationId: res.checkpointId } : null;
        this.result = { success: true, ...res, count, processedItems, failures };
      } else {
        const res = await this.plugin.executeDownloadNoteDirect(
          this.targetFile,
          (cur, total, name, stats) => {
            if (this.progressBar) {
              const pct = Math.round(cur / Math.max(1, total) * 100);
              this.progressBar.style.width = `${pct}%`;
            }
            if (this.statusText) {
              this.statusText.setText(this.t("activeNoteProcessing", { current: cur, total, name }));
            }
            if (this.speedText && (stats == null ? void 0 : stats.speedText)) {
              const eta = stats.etaText ? ` \xB7 \u5269\u4F59\u7EA6 ${stats.etaText}` : "";
              this.speedText.setText(`\u26A1 ${stats.speedText}${eta}`);
            }
          },
          {
            items: selectedItems || this.items.filter((i) => i.selected),
            conflictStrategy: this.conflictStrategy,
            syncOtherNotes: this.syncOtherNotes,
            signal: this.transferController.signal,
            returnDetails: true
          }
        );
        const count = typeof res === "object" ? res.count || 0 : Number(res || 0);
        const processedItems = typeof res === "object" && Array.isArray(res.processedItems) ? res.processedItems : [];
        const failures = typeof res === "object" && Array.isArray(res.failures) ? res.failures : [];
        this.result = { success: true, ...res, count, processedItems, failures };
      }
    } catch (err) {
      this.result = { success: false, message: err.message };
    }
    this.transferController = null;
    this.step = "result";
    if (!this.transferClosed) this.render();
  }
  onClose() {
    var _a;
    this.transferClosed = true;
    (_a = this.transferController) == null ? void 0 : _a.abort();
    this.contentEl.empty();
  }
};

// src/ui/folder-scope.js
var import_obsidian21 = require("obsidian");
function renderFolderScopeSection(parentEl, plugin, scope, options = {}) {
  const t2 = (k, p) => plugin.t(k, p);
  const allFolders = getAllVaultFolderPaths(plugin.app);
  if (!Array.isArray(scope.includeFolders)) scope.includeFolders = [];
  if (!Array.isArray(scope.excludeFolders)) scope.excludeFolders = [];
  const box = parentEl.createDiv({ cls: "fm-section-box fm-folder-scope-box" });
  box.createDiv({ text: t2(options.titleKey || "folderScopeTitle"), cls: "fm-section-title" });
  const allFolderSet = new Set(allFolders);
  const commitCallbacks = [];
  const renderField = (fieldKey, labelKey, placeholderKey) => {
    const field = box.createDiv({ cls: "fm-folder-scope-field" });
    const headerEl = field.createDiv({ cls: "fm-folder-scope-header" });
    headerEl.createSpan({ text: t2(labelKey), cls: "fm-folder-scope-label" });
    const chipsEl = headerEl.createDiv({ cls: "fm-folder-chips" });
    const pickerWrap = field.createDiv({ cls: "fm-folder-picker" });
    const input = pickerWrap.createEl("input", {
      type: "text",
      cls: "fm-folder-input",
      attr: {
        placeholder: t2(placeholderKey),
        "aria-label": t2(labelKey),
        autocomplete: "off"
      }
    });
    const dropdown = pickerWrap.createDiv({ cls: "fm-folder-dropdown" });
    dropdown.style.display = "none";
    let activeIndex = -1;
    let currentMatches = [];
    let blurTimer = null;
    let isComposing = false;
    let lastCompositionEndAt = -Infinity;
    const cancelBlurTimer = () => {
      if (blurTimer !== null) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }
    };
    const addFolder = (raw, { preserveSpaces = false } = {}) => {
      const exactRaw = normalizeFolderPath(raw);
      const clean = preserveSpaces || allFolderSet.has(exactRaw) ? exactRaw : normalizeFolderPath(String(raw || "").trim());
      if (!clean) return;
      if (!scope[fieldKey].includes(clean)) {
        scope[fieldKey].push(clean);
      }
      input.value = "";
      activeIndex = -1;
      renderChips();
      hideDropdown();
    };
    const removeFolder = (folder) => {
      scope[fieldKey] = scope[fieldKey].filter((item) => item !== folder);
      renderChips();
    };
    const hideDropdown = () => {
      cancelBlurTimer();
      dropdown.style.display = "none";
      activeIndex = -1;
    };
    const renderDropdown = () => {
      cancelBlurTimer();
      const rawValue = String(input.value || "");
      const query = rawValue.trim().toLowerCase();
      const selected = new Set(scope[fieldKey]);
      currentMatches = allFolders.filter((folder) => !selected.has(folder) && (!query || folder.toLowerCase().includes(query))).slice(0, 30);
      dropdown.empty();
      if (!currentMatches.length) {
        const exactRaw = normalizeFolderPath(rawValue);
        const clean = allFolderSet.has(exactRaw) ? exactRaw : normalizeFolderPath(rawValue.trim());
        if (clean && !selected.has(clean)) {
          const custom = dropdown.createEl("button", {
            type: "button",
            cls: "fm-folder-option is-custom",
            text: t2("folderScopeAddCustom", { path: clean })
          });
          custom.onmousedown = (e) => e.preventDefault();
          custom.onclick = () => addFolder(clean, { preserveSpaces: allFolderSet.has(clean) });
          dropdown.style.display = "block";
          return;
        }
        hideDropdown();
        return;
      }
      if (activeIndex >= currentMatches.length) activeIndex = currentMatches.length - 1;
      currentMatches.forEach((folder, idx) => {
        const opt = dropdown.createEl("button", {
          type: "button",
          cls: `fm-folder-option${idx === activeIndex ? " is-active" : ""}`,
          text: `${folder}/`,
          attr: { "data-folder": folder }
        });
        opt.onmousedown = (e) => e.preventDefault();
        opt.onclick = () => addFolder(folder, { preserveSpaces: true });
      });
      dropdown.style.display = "block";
    };
    const commitInput = () => {
      var _a;
      const rawValue = String(input.value || "");
      const exactRaw = normalizeFolderPath(rawValue);
      if (!exactRaw) return true;
      if (allFolderSet.has(exactRaw)) {
        addFolder(exactRaw, { preserveSpaces: true });
        return true;
      }
      if (activeIndex >= 0 && currentMatches[activeIndex]) {
        addFolder(currentMatches[activeIndex], { preserveSpaces: true });
        return true;
      }
      const trimmed = normalizeFolderPath(rawValue.trim());
      if (!trimmed) return true;
      if (allFolderSet.has(trimmed)) {
        addFolder(trimmed, { preserveSpaces: true });
        return true;
      }
      const lower = trimmed.toLowerCase();
      const ciMatch = allFolders.find((folder) => folder.toLowerCase() === lower);
      if (ciMatch) {
        addFolder(ciMatch, { preserveSpaces: true });
        return true;
      }
      const selected = new Set(scope[fieldKey]);
      const partialMatches = allFolders.filter((folder) => !selected.has(folder) && folder.toLowerCase().includes(lower));
      if (partialMatches.length === 1) {
        addFolder(partialMatches[0], { preserveSpaces: true });
        return true;
      }
      if (partialMatches.length > 1) {
        renderDropdown();
        (_a = input.focus) == null ? void 0 : _a.call(input);
        new import_obsidian21.Notice(t2("folderScopeAmbiguous", { query: trimmed }));
        return false;
      }
      addFolder(trimmed);
      return true;
    };
    commitCallbacks.push(commitInput);
    const renderChips = () => {
      chipsEl.empty();
      const list = scope[fieldKey];
      if (!list.length) {
        return;
      }
      for (const folder of list) {
        const chip = chipsEl.createSpan({ cls: `fm-folder-chip is-${fieldKey === "excludeFolders" ? "exclude" : "include"}` });
        const iconSpan = chip.createSpan({ cls: "fm-folder-chip-icon", attr: { "aria-hidden": "true" } });
        (0, import_obsidian21.setIcon)(iconSpan, "folder");
        chip.createSpan({ text: `${folder}/`, cls: "fm-folder-chip-text", attr: { title: folder } });
        const removeBtn = chip.createEl("button", {
          type: "button",
          cls: "clickable-icon fm-folder-chip-remove",
          attr: { "aria-label": t2("folderScopeRemove", { path: folder }) }
        });
        (0, import_obsidian21.setIcon)(removeBtn, "x");
        removeBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          removeFolder(folder);
        };
      }
    };
    input.onfocus = () => {
      cancelBlurTimer();
      renderDropdown();
    };
    input.onclick = () => {
      cancelBlurTimer();
      renderDropdown();
    };
    input.oninput = () => {
      activeIndex = -1;
      renderDropdown();
    };
    input.onblur = () => {
      cancelBlurTimer();
      blurTimer = setTimeout(() => {
        blurTimer = null;
        hideDropdown();
      }, 120);
    };
    input.addEventListener("compositionstart", () => {
      isComposing = true;
    });
    input.addEventListener("compositionend", () => {
      isComposing = false;
      lastCompositionEndAt = Date.now();
    });
    input.onkeydown = (e) => {
      if (e.isComposing || e.keyCode === 229 || isComposing) return;
      if (e.key === "ArrowDown" && currentMatches.length) {
        e.preventDefault();
        activeIndex = (activeIndex + 1) % currentMatches.length;
        renderDropdown();
      } else if (e.key === "ArrowUp" && currentMatches.length) {
        e.preventDefault();
        activeIndex = (activeIndex - 1 + currentMatches.length) % currentMatches.length;
        renderDropdown();
      } else if (e.key === "Enter") {
        if (Date.now() - lastCompositionEndAt < 80) return;
        e.preventDefault();
        if (activeIndex >= 0 && currentMatches[activeIndex]) {
          addFolder(currentMatches[activeIndex], { preserveSpaces: true });
        } else if (currentMatches.length === 1) {
          addFolder(currentMatches[0], { preserveSpaces: true });
        } else if (normalizeFolderPath(input.value)) {
          commitInput();
        }
      } else if (e.key === "Escape") {
        hideDropdown();
      }
    };
    renderChips();
  };
  renderField("includeFolders", "folderScopeIncludeLabel", "folderScopeIncludePlaceholder");
  renderField("excludeFolders", "folderScopeExcludeLabel", "folderScopeExcludePlaceholder");
  return {
    box,
    setVisible(visible) {
      box.style.display = visible ? "" : "none";
    },
    commitPendingInputs() {
      for (const commit of commitCallbacks) {
        if (!commit()) return false;
      }
      return true;
    }
  };
}

// src/modals/batch-migrate-wizard.js
var import_obsidian22 = require("obsidian");
var BatchMigrateWizardModal = class extends FileMasterModal {
  constructor(app, plugin, initialFolder = "") {
    super(app);
    this.plugin = plugin;
    this.step = 1;
    this.activeProgress = null;
    this.options = {
      folderPrefix: initialFolder || "",
      ...createDefaultFolderScope(plugin == null ? void 0 : plugin.settings, initialFolder ? [initialFolder] : []),
      typeImage: true,
      typeAudio: true,
      typeOther: true,
      deleteLocalAfter: plugin.settings.deleteLocalAfterMigrate,
      conflictStrategy: "rename"
    };
    this.items = [];
    this.isResumed = false;
    this.checkpointIdentity = null;
    this.isRetry = false;
  }
  onOpen() {
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("fm-wizard-modal");
    if (this.step === 1) {
      this.renderStep1(contentEl);
    } else if (this.step === 2) {
      this.renderStep2(contentEl);
    } else if (this.step === 3) {
      this.renderStep3(contentEl);
    }
  }
  renderStep1(contentEl) {
    const t2 = (k, p) => this.plugin.t(k, p);
    moduleHeading(this, contentEl, { title: "actMigrateTitle", symbol: "cloud-upload", step: 1, total: 2 });
    contentEl.createEl("p", { text: t2("migrateStep1Desc"), cls: "fm-module-summary" });
    const folderScopeSection = renderFolderScopeSection(contentEl, this.plugin, this.options, { titleKey: "migrateFolderScope" });
    const typeBox = contentEl.createDiv({ cls: "fm-section-box" });
    typeBox.createDiv({ text: t2("migrateTypeScope"), cls: "fm-section-title" });
    this.createCheck(typeBox, t2("migrateTypeImage"), "typeImage");
    this.createCheck(typeBox, t2("migrateTypeAudio"), "typeAudio");
    this.createCheck(typeBox, t2("migrateTypeOther"), "typeOther");
    const policyBox = contentEl.createDiv({ cls: "fm-section-box" });
    policyBox.createDiv({ text: t2("migratePolicyTitle"), cls: "fm-section-title" });
    this.createCheck(
      policyBox,
      t2("migrateDeleteLocal"),
      "deleteLocalAfter"
    );
    const progressWidget = createScanProgressWidget(contentEl, this.plugin);
    this.activeProgress = progressWidget;
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const cancelBtn = btnRow.createEl("button", { text: t2("btnCancel") });
    cancelBtn.onclick = () => {
      if (this.transferController) {
        this.transferController.abort();
        cancelBtn.disabled = true;
        cancelBtn.setText(t2("transferStopping"));
      } else returnToHub(this);
    };
    const nextBtn = btnRow.createEl("button", { text: t2("migrateNextPreview"), cls: "mod-cta" });
    nextBtn.onclick = async () => {
      if (!folderScopeSection.commitPendingInputs()) return;
      if (!this.options.typeImage && !this.options.typeAudio && !this.options.typeOther) {
        new import_obsidian22.Notice(t2("migrateSelectTypeNotice"));
        return;
      }
      nextBtn.disabled = true;
      nextBtn.setText(t2("migrateScanning"));
      progressWidget.show();
      try {
        this.items = await scanLocalAttachmentsForBatchMigrate(this.plugin, this.options, {
          signal: progressWidget.signal,
          onProgress: (cur, total, label) => progressWidget.update(cur, total, label)
        });
        this.step = 2;
        this.render();
      } catch (err) {
        progressWidget.hide();
        new import_obsidian22.Notice(err.message === "SCAN_ABORTED" ? this.plugin.t("scanCancelled") : "\u274C Scan failed: " + err.message);
        nextBtn.disabled = false;
        nextBtn.setText(t2("migrateNextPreview"));
      }
    };
  }
  createCheck(parent, labelText, key) {
    const label = parent.createEl("label", { cls: "fm-check-row" });
    const cb = label.createEl("input", { type: "checkbox" });
    cb.checked = Boolean(this.options[key]);
    cb.onchange = () => {
      this.options[key] = cb.checked;
    };
    label.createSpan({ text: labelText });
  }
  renderStep2(contentEl) {
    const t2 = (k, p) => this.plugin.t(k, p);
    moduleHeading(this, contentEl, { title: "actMigrateTitle", symbol: "cloud-upload", step: this.items.length ? 2 : null, total: 2 });
    if (!this.items.length) {
      renderScanEmpty(this, contentEl, "migrateNoneFound");
      return;
    }
    contentEl.createEl("p", { text: t2("migrateStep2Title", { count: this.items.length }), cls: "fm-module-summary" });
    const toolbar = contentEl.createDiv({ cls: "fm-toolbar-row" });
    const leftTools = toolbar.createDiv({ attr: { style: "display:flex; gap:8px; align-items:center;" } });
    const backBtn = leftTools.createEl("button", { text: t2("btnBack") });
    backBtn.onclick = () => {
      this.isResumed = false;
      this.checkpointIdentity = null;
      this.isRetry = false;
      this.step = 1;
      this.render();
    };
    const selectAllBtn = leftTools.createEl("button", { text: t2("btnSelectAll") });
    selectAllBtn.onclick = () => {
      const allSelected = this.items.every((i) => i.selected);
      this.items.forEach((i) => {
        i.selected = !allSelected;
      });
      this.render();
    };
    const onlyRefBtn = leftTools.createEl("button", { text: t2("migrateSelectOnlyRef") });
    onlyRefBtn.onclick = () => {
      this.items.forEach((i) => {
        i.selected = i.refNotes.length > 0;
      });
      this.render();
    };
    const listEl = contentEl.createDiv({ cls: "fm-scroll-list fm-file-action-list" });
    for (const item of this.items) {
      const { actions } = fileActionRow(listEl, item, this.plugin, {
        selection: (parent) => {
          const checkbox = parent.createEl("input", { type: "checkbox", attr: { "aria-label": item.name } });
          checkbox.checked = item.selected;
          checkbox.onchange = () => {
            item.selected = checkbox.checked;
          };
        },
        metadata: (parent) => fileMetadata(parent, item, { path: item.displayPath })
      });
      fileReferenceButton(actions, item, this.plugin, item.refNotes, () => this.close());
    }
    renderUploadConflictBox(contentEl, this.plugin, this.items, this.options.conflictStrategy, (val) => {
      this.options.conflictStrategy = val;
    });
    const progressBox = contentEl.createDiv({ attr: { style: "display:none; margin-bottom:12px;" } });
    const progressHeader = progressBox.createDiv({ attr: { style: "display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;" } });
    const progressText = progressHeader.createDiv({ attr: { style: "font-size:12px; color:var(--text-accent); font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:65%;" } });
    const progressSpeed = progressHeader.createDiv({ attr: { style: "font-size:11.5px; font-family:var(--font-monospace); color:var(--text-muted); font-weight:600; white-space:nowrap;" } });
    const progressWrap = progressBox.createDiv({ cls: "fm-progress-wrap" });
    const progressBar = progressWrap.createDiv({ cls: "fm-progress-bar" });
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const cancelBtn = btnRow.createEl("button", { text: t2("btnCancel") });
    cancelBtn.onclick = () => {
      if (this.transferController) {
        this.transferController.abort();
        cancelBtn.disabled = true;
        cancelBtn.setText(t2("transferStopping"));
      } else returnToHub(this);
    };
    let discardBtn = null;
    if (this.isResumed && this.checkpointIdentity) {
      discardBtn = btnRow.createEl("button", { text: t2("transferDiscardPending"), cls: "mod-warning" });
      discardBtn.onclick = async () => {
        if (this.transferController || discardBtn.disabled) return;
        discardBtn.disabled = true;
        try {
          const cleared = await clearMigrationCheckpoint(this.plugin, this.checkpointIdentity);
          this.isResumed = false;
          this.checkpointIdentity = null;
          if (cleared) new import_obsidian22.Notice(t2("transferDiscarded"));
          returnToHub(this);
        } catch (err) {
          discardBtn.disabled = false;
          new import_obsidian22.Notice("\u274C " + (err.message || String(err)));
        }
      };
    }
    const runBtn = btnRow.createEl("button", {
      text: t2("migrateStart", { count: this.items.filter((i) => i.selected).length }),
      cls: "mod-cta"
    });
    runBtn.onclick = async () => {
      const selected = this.items.filter((i) => i.selected);
      if (selected.length === 0) {
        new import_obsidian22.Notice(t2("migrateSelectNotice"));
        return;
      }
      runBtn.disabled = true;
      backBtn.disabled = true;
      if (discardBtn) discardBtn.disabled = true;
      progressBox.style.display = "block";
      this.transferController = new AbortController();
      try {
        await this.plugin.executeBatchMigrateSafely(
          selected,
          {
            ...this.options,
            signal: this.transferController.signal,
            expectedCheckpoint: this.checkpointIdentity,
            requireMatchingCheckpoint: this.isResumed,
            preserveOtherCheckpoint: this.isRetry
          },
          (cur, total, name, stats) => {
            const pct = Math.round(cur / Math.max(1, total) * 100);
            progressBar.style.width = `${pct}%`;
            progressText.setText(t2("migrateProgress", { current: cur, total, name }));
            if (stats == null ? void 0 : stats.speedText) {
              const eta = stats.etaText ? ` \xB7 \u5269\u4F59\u7EA6 ${stats.etaText}` : "";
              progressSpeed.setText(`\u26A1 ${stats.speedText}${eta}`);
            }
          },
          (summary) => {
            this.step = 3;
            this.summary = summary;
            this.checkpointIdentity = (summary == null ? void 0 : summary.checkpointId) ? { operationId: summary.checkpointId } : null;
            if (!this.transferClosed) this.render();
          }
        );
      } catch (err) {
        new import_obsidian22.Notice(err.message);
        progressBox.style.display = "none";
        runBtn.disabled = false;
        backBtn.disabled = false;
        if (discardBtn) discardBtn.disabled = false;
      } finally {
        this.transferController = null;
      }
    };
  }
  renderStep3(contentEl) {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const t2 = (k, p) => this.plugin.t(k, p);
    const count = ((_a = this.summary) == null ? void 0 : _a.count) || 0;
    const failures = ((_b = this.summary) == null ? void 0 : _b.failures) || [];
    const processedItems = ((_c = this.summary) == null ? void 0 : _c.processedItems) || [];
    const isPartial = failures.length > 0 && count > 0;
    const isError = count === 0 && failures.length > 0;
    const title = ((_d = this.summary) == null ? void 0 : _d.cancelled) ? t2("transferCancelled") : isError ? t2("batchResultErrorTitle") : t2("transferUploaded", { count });
    moduleHeading(this, contentEl, { title: "actMigrateTitle", symbol: "cloud-upload" });
    const bannerCls = isError ? "fm-result-banner fm-result-banner-error" : isPartial ? "fm-result-banner fm-result-banner-warning" : "fm-result-banner fm-result-banner-success";
    const banner = contentEl.createDiv({ cls: bannerCls });
    banner.createDiv({ cls: "fm-result-banner-title", text: title });
    if (((_e = this.summary) == null ? void 0 : _e.cancelled) && count > 0) banner.createDiv({ cls: "fm-result-banner-desc", text: t2("transferUploaded", { count }) });
    if (processedItems.length > 0) {
      const listBox = contentEl.createDiv({
        cls: "fm-section-box",
        attr: { style: "margin-top: 10px;" }
      });
      listBox.createDiv({
        text: t2("batchResultListTitle", { count: processedItems.length }),
        cls: "fm-section-title"
      });
      const listEl = listBox.createDiv({
        cls: "fm-scroll-list fm-file-action-list",
        attr: { style: "max-height: 220px; margin-bottom: 0;" }
      });
      for (const pItem of processedItems) {
        const { actions: rightBox } = fileActionRow(listEl, pItem, this.plugin, { metadata: (parent) => fileMetadata(parent, pItem, { path: pItem.displayPath }) });
        if (pItem.rawUrl) {
          const copyBtn = rightBox.createEl("button", {
            cls: "fm-icon-button",
            attr: { "aria-label": t2("copyRawUrl") || "Copy URL" }
          });
          (0, import_obsidian22.setIcon)(copyBtn, "copy");
          copyBtn.onclick = async (e) => {
            e.stopPropagation();
            await navigator.clipboard.writeText(pItem.rawUrl);
            new import_obsidian22.Notice(t2("noticeCopied"));
          };
        }
      }
    }
    if (failures.length > 0) {
      const failBox = contentEl.createDiv({
        cls: "fm-section-box",
        attr: { style: "margin-top: 10px; border-color: rgba(239, 68, 68, 0.4);" }
      });
      failBox.createDiv({
        text: t2("batchFailuresTitle", { count: failures.length }),
        cls: "fm-section-title",
        attr: { style: "color: var(--text-error);" }
      });
      for (const f of failures) {
        failBox.createDiv({
          cls: "fm-result-banner-desc",
          text: `\u2022 ${f.path || f.name} (${formatBytes(f.size || 0)}): ${f.error}`,
          attr: { style: "font-size: 12px; color: var(--text-muted); margin-top: 2px;" }
        });
      }
    }
    const trashFailures = ((_f = this.summary) == null ? void 0 : _f.trashFailures) || [];
    if (trashFailures.length) {
      const warning = contentEl.createDiv({ cls: "fm-section-box" });
      warning.createDiv({ cls: "fm-section-title", text: t2("activeNoteTrashFailedNotice", { count: trashFailures.length }) });
      for (const failure of trashFailures) warning.createDiv({ cls: "fm-result-banner-desc", text: `${failure.path}: ${failure.error}` });
    }
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    let createdReportPath = null;
    const exportBtn = btnRow.createEl("button", { text: t2("batchExportReport") });
    exportBtn.onclick = async () => {
      exportBtn.disabled = true;
      try {
        createdReportPath = await exportBatchMigrateReportToRoot(this.plugin, this.summary);
        exportBtn.setText(t2("batchReportExported"));
        if (!btnRow.querySelector(".fm-open-report-btn")) {
          const openBtn = btnRow.createEl("button", {
            text: t2("batchOpenReport"),
            cls: "fm-open-report-btn"
          });
          openBtn.onclick = () => {
            if (createdReportPath) {
              this.app.workspace.openLinkText(createdReportPath, "", true);
            }
            this.close();
          };
        }
      } catch (err) {
        new import_obsidian22.Notice("\u274C " + err.message);
        exportBtn.disabled = false;
      }
    };
    if ((_h = (_g = this.summary) == null ? void 0 : _g.retryItems) == null ? void 0 : _h.length) {
      if (this.checkpointIdentity) {
        const discard = btnRow.createEl("button", { text: t2("transferDiscardPending"), cls: "mod-warning" });
        discard.onclick = async () => {
          if (discard.disabled) return;
          discard.disabled = true;
          try {
            const cleared = await clearMigrationCheckpoint(this.plugin, this.checkpointIdentity);
            this.summary.retryItems = [];
            this.isResumed = false;
            this.checkpointIdentity = null;
            if (cleared) new import_obsidian22.Notice(t2("transferDiscarded"));
            returnToHub(this);
          } catch (err) {
            discard.disabled = false;
            new import_obsidian22.Notice("\u274C " + (err.message || String(err)));
          }
        };
      }
      const retry = btnRow.createEl("button", { text: t2("transferRetry") });
      retry.onclick = () => {
        this.isRetry = true;
        this.items = this.summary.retryItems.map((item) => ({ ...item, selected: true, refNotes: item.refNotes || [] }));
        this.step = 2;
        this.render();
      };
    }
    const doneBtn = btnRow.createEl("button", { text: t2("destBtnDone"), cls: "mod-cta" });
    doneBtn.onclick = () => returnToHub(this);
  }
  onClose() {
    var _a;
    this.transferClosed = true;
    (_a = this.transferController) == null ? void 0 : _a.abort();
    if (this.activeProgress) this.activeProgress.abort();
    this.contentEl.empty();
  }
};

// src/modals/duplicate-wizard.js
var import_obsidian23 = require("obsidian");
var DuplicateWizardModal = class extends FileMasterModal {
  constructor(app, plugin) {
    var _a;
    super(app);
    this.plugin = plugin;
    this.step = 1;
    this.activeProgress = null;
    const isRemote = Boolean((_a = plugin == null ? void 0 : plugin.isRemoteServerReady) == null ? void 0 : _a.call(plugin));
    this.scope = isRemote ? "both" : "local";
    this.fileTypes = {
      typeImage: true,
      typeAudio: true,
      typeOther: true,
      typeNote: false
    };
    this.folderScope = createDefaultFolderScope(plugin == null ? void 0 : plugin.settings);
    this.processMode = "auto";
    this.groups = [];
    this.scanStats = { localScanned: 0, remoteScanned: 0, remoteError: null };
  }
  onOpen() {
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("fm-wizard-modal");
    if (this.step === 1) {
      this.renderStep1(contentEl);
    } else if (this.step === 2) {
      this.renderStep2(contentEl);
    } else if (this.step === 3) {
      this.renderStep3(contentEl);
    }
  }
  renderStep1(contentEl) {
    var _a, _b;
    const t2 = (k, p) => this.plugin.t(k, p);
    moduleHeading(this, contentEl, { title: "actDupTitle", symbol: "files", step: 1, total: 2 });
    contentEl.createEl("p", { text: t2("dupStep1Desc"), cls: "fm-module-summary" });
    let folderScopeSection = null;
    const isRemote = Boolean((_b = (_a = this.plugin) == null ? void 0 : _a.isRemoteServerReady) == null ? void 0 : _b.call(_a));
    if (isRemote) {
      const scopeBox = contentEl.createDiv({ cls: "fm-section-box" });
      scopeBox.createDiv({ text: t2("dupLocScope"), cls: "fm-section-title" });
      const scopes = [
        { key: "both", label: t2("dupCompareCross") },
        { key: "local", label: t2("dupCompareLocal") },
        { key: "remote", label: t2("dupCompareRemote") }
      ];
      for (const s of scopes) {
        const row = scopeBox.createEl("label", { cls: "fm-check-row" });
        const radio = row.createEl("input", { type: "radio", attr: { name: "fm_dup_scope" } });
        radio.checked = this.scope === s.key;
        radio.onchange = () => {
          this.scope = s.key;
          folderScopeSection == null ? void 0 : folderScopeSection.setVisible(this.scope !== "remote");
        };
        row.createSpan({ text: s.label });
      }
    }
    const typeBox = contentEl.createDiv({ cls: "fm-section-box" });
    typeBox.createDiv({ text: t2("dupTypeScope"), cls: "fm-section-title" });
    this.createTypeCheckbox(typeBox, t2("dupTypeImage"), "typeImage");
    this.createTypeCheckbox(typeBox, t2("dupTypeAudio"), "typeAudio");
    this.createTypeCheckbox(typeBox, t2("dupTypeOther"), "typeOther");
    this.createTypeCheckbox(typeBox, t2("dupTypeNote"), "typeNote");
    folderScopeSection = renderFolderScopeSection(contentEl, this.plugin, this.folderScope);
    folderScopeSection.setVisible(this.scope !== "remote");
    const progressWidget = createScanProgressWidget(contentEl, this.plugin);
    this.activeProgress = progressWidget;
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const cancelBtn = btnRow.createEl("button", { text: t2("btnCancel") });
    cancelBtn.onclick = () => returnToHub(this);
    const nextBtn = btnRow.createEl("button", { text: t2("btnNext"), cls: "mod-cta" });
    nextBtn.onclick = async () => {
      if (this.scope !== "remote" && folderScopeSection && !folderScopeSection.commitPendingInputs()) return;
      if (!this.fileTypes.typeImage && !this.fileTypes.typeAudio && !this.fileTypes.typeOther && !this.fileTypes.typeNote) {
        new import_obsidian23.Notice(this.plugin.t("dupSelectTypeRequired"));
        return;
      }
      nextBtn.disabled = true;
      nextBtn.setText(t2("dupComparing"));
      progressWidget.show();
      try {
        const res = await scanDuplicateGroups(this.plugin, this.scope, { ...this.fileTypes, ...this.folderScope }, {
          signal: progressWidget.signal,
          onProgress: (cur, total, label) => progressWidget.update(cur, total, label)
        });
        this.groups = res.groups;
        this.scanStats = res.stats;
        this.applyProcessMode("auto");
        this.step = 2;
        this.render();
      } catch (err) {
        progressWidget.hide();
        new import_obsidian23.Notice(err.message === "SCAN_ABORTED" ? this.plugin.t("scanCancelled") : "\u274C Comparison failed: " + err.message);
        nextBtn.disabled = false;
        nextBtn.setText(t2("btnNext"));
      }
    };
  }
  createTypeCheckbox(parent, labelText, key) {
    const label = parent.createEl("label", { cls: "fm-check-row" });
    const cb = label.createEl("input", { type: "checkbox" });
    cb.checked = Boolean(this.fileTypes[key]);
    cb.onchange = () => {
      this.fileTypes[key] = cb.checked;
    };
    label.createSpan({ text: labelText });
  }
  applyProcessMode(mode) {
    this.processMode = mode;
    for (const grp of this.groups) {
      const lockedItem = grp.items.find((i) => i.locked);
      if (lockedItem) {
        grp.keepId = lockedItem.id;
        continue;
      }
      if (mode === "prefer-remote") {
        const remoteItem = grp.items.find((i) => i.source === "remote");
        grp.keepId = remoteItem ? remoteItem.id : grp.items[0].id;
      } else if (mode === "prefer-local") {
        const localItem = grp.items.find((i) => i.source === "local");
        grp.keepId = localItem ? localItem.id : grp.items[0].id;
      } else {
        const sorted = [...grp.items].sort((a, b) => {
          if (b.refNotes.length !== a.refNotes.length) return b.refNotes.length - a.refNotes.length;
          if (a.source !== b.source) return a.source === "remote" ? -1 : 1;
          return 0;
        });
        grp.keepId = sorted[0].id;
      }
    }
  }
  renderStep2(contentEl) {
    var _a;
    const t2 = (k, p) => this.plugin.t(k, p);
    const totalDupes = this.groups.reduce((acc, g) => acc + Math.max(0, g.items.length - 1), 0);
    moduleHeading(this, contentEl, { title: "actDupTitle", symbol: "files", step: this.groups.length ? 2 : null, total: 2 });
    if (!this.groups.length) {
      renderScanEmpty(this, contentEl, "dupNoneFound");
      return;
    }
    contentEl.createEl("p", { text: t2("dupStep2Title", { groups: this.groups.length, redundant: totalDupes }), cls: "fm-module-summary" });
    const toolbar = contentEl.createDiv({ cls: "fm-toolbar-row" });
    const leftTools = toolbar.createDiv({ attr: { style: "display:flex; gap:8px; align-items:center; flex-wrap:wrap;" } });
    const backBtn = leftTools.createEl("button", { text: t2("btnBack") });
    backBtn.onclick = () => {
      this.step = 1;
      this.render();
    };
    leftTools.createSpan({ text: t2("dupStrategyLabel"), attr: { style: "font-size:13px; font-weight:600; margin-left:4px;" } });
    const modeSelect = leftTools.createEl("select", { cls: "fm-strategy-select" });
    const modeOptions = [
      { value: "auto", label: t2("dupStrategyAuto") },
      { value: "prefer-remote", label: t2("dupStrategyPreferRemote") },
      { value: "prefer-local", label: t2("dupStrategyPreferLocal") }
    ];
    for (const opt of modeOptions) {
      const o = modeSelect.createEl("option", { value: opt.value, text: opt.label });
      if (opt.value === this.processMode) o.selected = true;
    }
    modeSelect.onchange = () => {
      this.applyProcessMode(modeSelect.value);
      this.render();
    };
    const exportBtn = toolbar.createEl("button", {
      text: t2("btnExportReport")
    });
    exportBtn.onclick = async () => {
      await exportDuplicateReportToRoot(this.plugin, this.groups);
    };
    if ((_a = this.scanStats) == null ? void 0 : _a.remoteError) {
      contentEl.createDiv({
        cls: "fm-section-box",
        text: t2("noticeRemoteUnreachable", { err: this.scanStats.remoteError }),
        attr: { style: "font-size: 12px; color: #f59e0b; border-color: rgba(245, 158, 11, 0.4); padding: 10px 14px;" }
      });
    }
    const listEl = contentEl.createDiv({ cls: "fm-scroll-list fm-file-action-list" });
    this.groups.forEach((grp, idx) => {
      const grpBox = listEl.createDiv({ cls: "fm-dup-group" });
      const grpHead = grpBox.createDiv({ cls: "fm-dup-group-header" });
      grpHead.createSpan({
        text: t2("dupGroupHeader", { idx: idx + 1, hash: grp.sha256.slice(0, 12), size: formatBytes(grp.size) })
      });
      grpHead.createSpan({ text: t2("dupGroupSubhint") });
      for (const item of grp.items) {
        const isKeep = grp.keepId === item.id;
        const { actions, name } = fileActionRow(grpBox, item, this.plugin, {
          selection: (parent) => {
            const radio = parent.createEl("input", { type: "radio", attr: { name: `dup_grp_${idx}`, "aria-label": t2("dupDesignateKeepTitle") } });
            radio.checked = isKeep;
            radio.onchange = () => {
              grp.keepId = item.id;
              this.render();
            };
          },
          metadata: (parent) => {
            fileMetaItem(parent, isKeep ? "check-circle" : item.locked ? "lock" : "trash-2", isKeep ? t2("dupTagKeep") : item.locked ? t2("dupTagProtected") : t2("dupTagRemove"), { cls: isKeep ? "fm-file-keep" : "" });
            fileMetaItem(parent, item.source === "local" ? "hard-drive" : "cloud", t2(item.source === "local" ? "analyticsBadgeLocal" : "analyticsBadgeRemote"));
            fileMetadata(parent, item, { path: item.displayPath });
          }
        });
        name.addClass("fm-file-select-target");
        name.onclick = () => {
          grp.keepId = item.id;
          this.render();
        };
        fileReferenceButton(actions, item, this.plugin, item.refNotes, () => this.close());
      }
    });
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const cancelBtn = btnRow.createEl("button", { text: t2("btnCancel") });
    cancelBtn.onclick = () => returnToHub(this);
    const execBtn = btnRow.createEl("button", {
      text: t2("dupMergeRewrite", { count: totalDupes }),
      cls: "mod-cta"
    });
    execBtn.onclick = async () => {
      await executeDuplicateMergeSafely(this.plugin, this.groups, (summary) => {
        this.step = 3;
        this.summary = summary;
        this.render();
      });
    };
  }
  renderStep3(contentEl) {
    var _a, _b, _c, _d;
    const t2 = (k, p) => this.plugin.t(k, p);
    moduleHeading(this, contentEl, { title: "actDupTitle", symbol: "files" });
    const banner = contentEl.createDiv({ cls: "fm-result-banner fm-result-banner-success" });
    banner.createDiv({ cls: "fm-result-banner-title", text: t2("dupResultTitle") });
    banner.createDiv({
      cls: "fm-result-banner-desc",
      text: t2("dupResultDesc", {
        modified: ((_a = this.summary) == null ? void 0 : _a.modified) || 0,
        local: ((_b = this.summary) == null ? void 0 : _b.local) || 0,
        remote: ((_c = this.summary) == null ? void 0 : _c.remote) || 0,
        skipped: ((_d = this.summary) == null ? void 0 : _d.skipped) > 0 ? t2("dupResultSkipped", { count: this.summary.skipped }) : ""
      })
    });
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const doneBtn = btnRow.createEl("button", { text: t2("destBtnDone"), cls: "mod-cta" });
    doneBtn.onclick = () => returnToHub(this);
  }
  onClose() {
    if (this.activeProgress) this.activeProgress.abort();
    this.contentEl.empty();
  }
};

// src/plugin/health-analytics.js
var import_obsidian24 = require("obsidian");
async function scanVaultLinkHealth(plugin, options = {}, scanCtx = {}) {
  const { signal, onProgress } = scanCtx || {};
  const folderScope = resolveLocalFolderScope(plugin.settings, options);
  const allFiles = plugin.app.vault.getFiles();
  const docFiles = allFiles.filter(
    (f) => isScannableDocFile(plugin, f) && matchesLocalFolderScope(f.path, folderScope)
  );
  const vaultFilePaths = new Set(allFiles.map((f) => f.path));
  const vaultFileNames = new Set(allFiles.map((f) => f.name));
  const vaultFileBasenames = new Set(allFiles.map((f) => f.basename));
  const vaultIndex = {
    paths: vaultFilePaths,
    names: vaultFileNames,
    basenames: vaultFileBasenames
  };
  const issues = [];
  const remoteToCheck = [];
  for (let i = 0; i < docFiles.length; i++) {
    if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
    const doc = docFiles[i];
    if (onProgress && i % 15 === 0) {
      onProgress(i + 1, docFiles.length, doc.path);
      await new Promise((r) => setTimeout(r, 0));
    }
    const rawText = await plugin.app.vault.cachedRead(doc);
    if (doc.extension === "canvas") {
      try {
        const data = JSON.parse(rawText);
        if (Array.isArray(data.nodes)) {
          for (const node of data.nodes) {
            if (node.type === "file" && node.file && options.checkLocalMarkdown !== false) {
              if (!vaultFilePaths.has(node.file) && !vaultFileNames.has(node.file.split("/").pop())) {
                issues.push({
                  type: "canvas-node",
                  category: "local",
                  sourcePath: doc.path,
                  target: node.file,
                  rawText: `{"type": "file", "file": "${node.file}"}`,
                  line: 1,
                  lineText: `Canvas File Card: ${node.file}`,
                  reason: "Referenced canvas attachment does not exist in vault"
                });
              }
            } else if (node.type === "text" && node.text) {
              const subIssues = scanNoteContentForBrokenLinks(doc.path, node.text, vaultIndex, {
                checkWikiLinks: options.checkWikiLinks !== false,
                checkLocalMarkdown: options.checkLocalMarkdown !== false,
                checkRemote: options.checkRemote
              });
              for (const iss of subIssues) {
                if (iss.category === "remote") {
                  remoteToCheck.push(iss);
                } else {
                  issues.push(iss);
                }
              }
            }
          }
        }
      } catch (e) {
      }
    } else {
      const docIssues = scanNoteContentForBrokenLinks(doc.path, rawText, vaultIndex, {
        checkWikiLinks: options.checkWikiLinks !== false,
        checkLocalMarkdown: options.checkLocalMarkdown !== false,
        checkRemote: options.checkRemote
      });
      for (const iss of docIssues) {
        if (iss.category === "remote") {
          remoteToCheck.push(iss);
        } else {
          issues.push(iss);
        }
      }
    }
  }
  if (options.checkRemote && remoteToCheck.length > 0) {
    const uniqueUrls = Array.from(new Set(remoteToCheck.map((r) => r.target)));
    const failedUrlMap = /* @__PURE__ */ new Map();
    for (let i = 0; i < uniqueUrls.length; i += 5) {
      if (signal == null ? void 0 : signal.aborted) throw new Error("SCAN_ABORTED");
      const batch = uniqueUrls.slice(i, i + 5);
      if (onProgress) {
        onProgress(i + 1, uniqueUrls.length, batch[0]);
      }
      await Promise.all(
        batch.map(async (url) => {
          try {
            let res = await (0, import_obsidian24.requestUrl)({ url, method: "HEAD", throw: false });
            if (res.status === 405 || res.status === 403 || res.status === 501) {
              res = await (0, import_obsidian24.requestUrl)({
                url,
                method: "GET",
                headers: { Range: "bytes=0-0" },
                throw: false
              });
            }
            if (res.status >= 400) {
              failedUrlMap.set(url, `HTTP ${res.status}`);
            }
          } catch (err) {
            failedUrlMap.set(url, err.message || "Network error");
          }
        })
      );
    }
    for (const item of remoteToCheck) {
      if (failedUrlMap.has(item.target)) {
        item.reason = `Remote resource returned ${failedUrlMap.get(item.target)}`;
        issues.push(item);
      }
    }
  }
  plugin.logOperation("INFO", "HEALTH_SCAN", `Scanned ${docFiles.length} document(s), found ${issues.length} broken link issue(s)`, {
    docsScanned: docFiles.length,
    issuesFound: issues.length
  });
  return { issues, totalDocs: docFiles.length };
}
async function exportHealthReportToRoot(plugin, issues, totalDocsScanned) {
  const now = /* @__PURE__ */ new Date();
  const dateStr = formatDateTimestamp(now);
  const reportPath = `Broken_Links_Report_${dateStr}.md`;
  const zh = getEffectiveLanguage2(plugin.settings) === "zh";
  const locale = zh ? "zh-CN" : "en-US";
  const labels = zh ? {
    title: "\u5931\u6548\u94FE\u63A5\u62A5\u544A",
    generated: "\u751F\u6210\u65F6\u95F4",
    checked: "\u5DF2\u68C0\u67E5\u6587\u6863",
    issues: "\u53D1\u73B0\u95EE\u9898",
    summary: "\u6982\u89C8",
    wiki: "\u5931\u6548\u5185\u90E8\u94FE\u63A5",
    local: "\u7F3A\u5931\u672C\u5730\u6587\u4EF6",
    remote: "\u7F51\u9875\u94FE\u63A5\u5F02\u5E38",
    source: "\u6240\u5728\u6587\u6863",
    target: "\u76EE\u6807",
    type: "\u7C7B\u578B",
    line: "\u884C\u53F7",
    context: "\u4E0A\u4E0B\u6587",
    url: "\u7F51\u9875\u94FE\u63A5",
    error: "\u9519\u8BEF",
    link: "\u94FE\u63A5",
    none: "\u6240\u9009\u68C0\u67E5\u8303\u56F4\u5185\u672A\u53D1\u73B0\u94FE\u63A5\u95EE\u9898\u3002"
  } : {
    title: "Broken links report",
    generated: "Generated",
    checked: "Documents checked",
    issues: "Issues found",
    summary: "Overview",
    wiki: "Broken note links",
    local: "Missing local files",
    remote: "Web link errors",
    source: "Document",
    target: "Target",
    type: "Type",
    line: "Line",
    context: "Context",
    url: "Web link",
    error: "Error",
    link: "Link",
    none: "No link issues found in the selected scope."
  };
  const wikiIssues = issues.filter((i) => i.category === "wikilink");
  const localIssues = issues.filter((i) => i.category === "local");
  const remoteIssues = issues.filter((i) => i.category === "remote");
  const lines = [
    `# ${labels.title} (${dateStr})`,
    ``,
    `> ${labels.generated}: ${now.toLocaleString(locale)}  |  ${labels.checked}: **${totalDocsScanned}**  |  ${labels.issues}: **${issues.length}**`,
    ``,
    `## ${labels.summary}`,
    `- ${labels.wiki}: **${wikiIssues.length}**`,
    `- ${labels.local}: **${localIssues.length}**`,
    `- ${labels.remote}: **${remoteIssues.length}**`,
    ``
  ];
  if (wikiIssues.length > 0) {
    lines.push(`## 1. ${labels.wiki} (${wikiIssues.length})`);
    lines.push(`| ${labels.source} | ${labels.target} | ${labels.type} | ${labels.line} | ${labels.context} |`);
    lines.push(`|---|---|---|---|---|`);
    for (const item of wikiIssues) {
      const safeContext = (item.lineText || "").replace(/\|/g, "\\|");
      lines.push(`| [[${item.sourcePath}]] | \`${item.target}\` | ${item.type} | ${item.line} | \`${safeContext}\` |`);
    }
    lines.push(``);
  }
  if (localIssues.length > 0) {
    lines.push(`## 2. ${labels.local} (${localIssues.length})`);
    lines.push(`| ${labels.source} | ${labels.target} | ${labels.type} | ${labels.line} | ${labels.context} |`);
    lines.push(`|---|---|---|---|---|`);
    for (const item of localIssues) {
      const safeContext = (item.lineText || "").replace(/\|/g, "\\|");
      lines.push(`| [[${item.sourcePath}]] | \`${item.target}\` | ${item.type} | ${item.line} | \`${safeContext}\` |`);
    }
    lines.push(``);
  }
  if (remoteIssues.length > 0) {
    lines.push(`## 3. ${labels.remote} (${remoteIssues.length})`);
    lines.push(`| ${labels.source} | ${labels.url} | ${labels.error} | ${labels.line} | ${labels.context} |`);
    lines.push(`|---|---|---|---|---|`);
    for (const item of remoteIssues) {
      const safeContext = (item.lineText || "").replace(/\|/g, "\\|");
      lines.push(`| [[${item.sourcePath}]] | [${labels.link}](${item.target}) | ${item.reason} | ${item.line} | \`${safeContext}\` |`);
    }
    lines.push(``);
  }
  if (issues.length === 0) {
    lines.push(labels.none);
  }
  await plugin.writeOrUpdateRootReport(reportPath, lines.join("\n"));
  new import_obsidian24.Notice(plugin.t("noticeReportGenerated", { path: reportPath }));
}
async function scanVaultAnalytics(plugin) {
  const allFiles = plugin.app.vault.getFiles();
  const docFiles = allFiles.filter((f) => isScannableDocFile(plugin, f));
  const docTexts = [];
  const documents = [];
  let referencesUnavailable = false;
  for (const doc of docFiles) {
    try {
      const text = await plugin.app.vault.cachedRead(doc);
      docTexts.push(text);
      documents.push({ file: doc, path: doc.path, rawText: text });
    } catch (e) {
      referencesUnavailable = true;
    }
  }
  let remoteImages = [];
  try {
    remoteImages = await plugin.fetchRemoteFileList();
  } catch (e) {
  }
  const stats = computeVaultStatsFromEntries(allFiles, docTexts, remoteImages);
  for (const item of stats.topLargestAttachments) {
    item.referenceDocuments = referencesUnavailable ? null : await fileReferenceDocuments(plugin, item, null, documents);
  }
  return stats;
}
async function exportAnalyticsReportToRoot(plugin, stats) {
  const now = /* @__PURE__ */ new Date();
  const dateStr = formatDateTimestamp(now);
  const reportPath = `Vault_Analytics_Report_${dateStr}.md`;
  const zh = getEffectiveLanguage2(plugin.settings) === "zh";
  const locale = zh ? "zh-CN" : "en-US";
  const noteCount = stats.noteCount + stats.canvasCount;
  const remoteImgCount = stats.remote.imageCount || stats.remote.totalCount || 0;
  const totalImages = stats.local.imageCount + remoteImgCount;
  const totalOther = Math.max(0, stats.local.totalCount + stats.remote.totalCount - totalImages);
  const totalAssets = noteCount + stats.local.totalCount + stats.remote.totalCount;
  const totalBytes = Math.max(1, stats.local.totalBytes + stats.remote.rawBytes);
  const localPct = (stats.local.totalBytes / totalBytes * 100).toFixed(1);
  const remotePct = (100 - parseFloat(localPct)).toFixed(1);
  const labels = zh ? {
    title: "\u77E5\u8BC6\u5E93\u62A5\u544A\uFF1A\u8D44\u4EA7\u5168\u666F\u4E0E\u5B58\u50A8\u5BA1\u8BA1",
    metaGen: "\u751F\u6210\u65F6\u95F4",
    metaTool: "\u5206\u6790\u5DE5\u5177",
    toolName: "File Master \u8D44\u4EA7\u7BA1\u7406\u6A21\u5757",
    secOverview: "\u4E00\u3001\u5168\u5E93\u6838\u5FC3\u8D44\u4EA7\u6982\u89C8",
    colMetric: "\u6307\u6807\u9879",
    colValue: "\u7EDF\u8BA1\u6570\u503C",
    colDesc: "\u8BE6\u7EC6\u8BF4\u660E",
    mNotes: "\u{1F4DD} \u7B14\u8BB0\u4E0E\u767D\u677F",
    mNotesDesc: `${stats.noteCount} \u7BC7 Markdown \u7B14\u8BB0 \xB7 ${stats.canvasCount} \u4E2A Canvas \u767D\u677F`,
    mImages: "\u{1F5BC}\uFE0F \u56FE\u7247\u603B\u6570",
    mImagesDesc: `\u672C\u5730 ${stats.local.imageCount} \u5F20 \xB7 \u4E91\u7AEF ${remoteImgCount} \u5F20`,
    mOther: "\u{1F4E6} \u5176\u4ED6\u9644\u4EF6",
    mOtherDesc: "\u89C6\u9891\u3001\u97F3\u9891\u53CA\u5404\u7C7B\u6587\u6863",
    mTotal: "\u{1F4DA} \u8D44\u4EA7\u603B\u6570",
    mTotalDesc: "\u5168\u5E93\u6240\u6709\u7B14\u8BB0\u4E0E\u7D20\u6750\u603B\u548C",
    mStorage: "\u{1F4BE} \u5B58\u50A8\u603B\u5360\u7528",
    mStorageDesc: "\u5305\u542B\u672C\u5730\u77E5\u8BC6\u5E93\u9644\u4EF6\u4E0E\u670D\u52A1\u5668\u6258\u7BA1\u8D44\u4EA7\u603B\u548C",
    secStorage: "\u4E8C\u3001\u5B58\u50A8\u5BB9\u91CF\u4E0E\u5F62\u6001\u5206\u5E03",
    colStorageType: "\u5B58\u50A8\u5F62\u6001",
    colAssetCount: "\u6587\u4EF6\u6570\u91CF",
    colStorageSize: "\u5360\u7528\u4F53\u79EF",
    colRatio: "\u5360\u6BD4",
    colBreakdown: "\u6784\u6210\u8BF4\u660E",
    localVault: "\u{1F4BB} \u672C\u5730",
    remoteServer: "\u2601\uFE0F \u8FDC\u7A0B",
    localDetail: `\u56FE\u7247 ${formatBytes(stats.local.imageBytes)} \xB7 \u5176\u4ED6 ${formatBytes(Math.max(0, stats.local.totalBytes - stats.local.imageBytes))}`,
    remoteDetail: `\u539F\u6587\u4EF6 ${formatBytes(stats.remote.rawBytes)} \xB7 WebP \u7F13\u5B58 ${formatBytes(stats.remote.cacheBytes)} \xB7 \u9632\u5220\u4FDD\u62A4 ${stats.remote.lockedCount} \u9879`,
    secLargest: "\u4E09\u3001\u9AD8\u5360\u7528\u9644\u4EF6\u6DF1\u5EA6\u5BA1\u8BA1\u6E05\u5355\uFF08TOP 20\uFF09",
    colRank: "\u5E8F\u53F7",
    colName: "\u6587\u4EF6\u540D\u79F0",
    colLocation: "\u5B58\u50A8\u4F4D\u7F6E",
    colType: "\u7C7B\u578B",
    colSize: "\u6587\u4EF6\u5927\u5C0F",
    colPreview: "\u9884\u89C8 / \u5F15\u7528",
    typeImage: "\u{1F5BC}\uFE0F \u56FE\u7247",
    typeVideo: "\u{1F3AC} \u89C6\u9891",
    typeAudio: "\u{1F3B5} \u97F3\u9891",
    typeDoc: "\u{1F4C4} \u6587\u6863",
    typeOther: "\u{1F4E6} \u5176\u4ED6",
    secAdvice: "\u56DB\u3001\u8D44\u4EA7\u5065\u5EB7\u4E0E\u4F18\u5316\u5EFA\u8BAE",
    advStorageRemote: `\u2601\uFE0F **\u4E91\u7AEF\u6258\u7BA1\u4E3A\u4E3B**\uFF1A\u5F53\u524D **${remotePct}%** \u7684\u9644\u4EF6\u6258\u7BA1\u5728\u670D\u52A1\u5668\uFF0C\u6709\u6548\u51CF\u8F7B\u672C\u5730\u77E5\u8BC6\u5E93\u53CA\u79FB\u52A8\u7AEF\u591A\u8BBE\u5907\u540C\u6B65\u8D1F\u62C5\u3002`,
    advStorageLocalHeavy: `\u{1F4E6} **\u672C\u5730\u5B58\u50A8\u4F18\u5316**\uFF1A\u68C0\u6D4B\u5230\u672C\u5730\u9644\u4EF6\u5360\u7528\u504F\u9AD8\uFF08**${localPct}%**\uFF09\uFF0C\u5B58\u5728\u8D85\u5927\u5355\u6587\u4EF6\uFF0C\u5EFA\u8BAE\u5C06\u5927\u4F53\u79EF\u7D20\u6750\u8FC1\u79FB\u81F3\u670D\u52A1\u5668\u4EE5\u91CA\u653E\u672C\u5730\u4E0E\u540C\u6B65\u7A7A\u95F4\u3002`,
    advCacheReady: `\u26A1 **\u8BBF\u95EE\u6027\u80FD\u52A0\u901F**\uFF1A\u4E91\u7AEF WebP \u884D\u751F\u7F13\u5B58\u5DF2\u5C31\u7EEA\uFF0C\u79FB\u52A8\u7AEF\u4E0E\u5BA2\u6237\u7AEF\u6D4F\u89C8\u65F6\u5177\u5907\u8F7B\u91CF\u5316\u52A0\u8F7D\u52A0\u901F\u80FD\u529B\u3002`,
    advLockedSafe: `\u{1F6E1}\uFE0F **\u4E91\u7AEF\u8D44\u4EA7\u5B89\u5168**\uFF1A\u5DF2\u6709 **${stats.remote.lockedCount} \u9879** \u5173\u952E\u4E91\u7AEF\u8D44\u4EA7\u5F00\u542F\u9632\u5220\u4FDD\u62A4\u9501\u5B9A\uFF0C\u9632\u6B62\u610F\u5916\u5931\u6548\u3002`,
    openFile: "\u6253\u5F00\u94FE\u63A5"
  } : {
    title: "Vault report: Asset and storage audit",
    metaGen: "Generated",
    metaTool: "Analyzer",
    toolName: "File Master Asset Management Module",
    secOverview: "1. Core Asset Metrics",
    colMetric: "Metric",
    colValue: "Value",
    colDesc: "Breakdown",
    mNotes: "\u{1F4DD} Notes & Canvases",
    mNotesDesc: `${stats.noteCount} Markdown notes \xB7 ${stats.canvasCount} Canvases`,
    mImages: "\u{1F5BC}\uFE0F Total Images",
    mImagesDesc: `Local ${stats.local.imageCount} \xB7 Remote ${remoteImgCount}`,
    mOther: "\u{1F4E6} Other Attachments",
    mOtherDesc: "Video, audio, documents, etc.",
    mTotal: "\u{1F4DA} Total Assets",
    mTotalDesc: "All notes and media assets combined",
    mStorage: "\u{1F4BE} Total Footprint",
    mStorageDesc: "Combined footprint of local vault attachments and server assets",
    secStorage: "2. Storage Distribution",
    colStorageType: "Storage Mode",
    colAssetCount: "Files",
    colStorageSize: "Size",
    colRatio: "Share",
    colBreakdown: "Composition",
    localVault: "\u{1F4BB} Local",
    remoteServer: "\u2601\uFE0F Remote",
    localDetail: `Images ${formatBytes(stats.local.imageBytes)} \xB7 Other ${formatBytes(Math.max(0, stats.local.totalBytes - stats.local.imageBytes))}`,
    remoteDetail: `Raw ${formatBytes(stats.remote.rawBytes)} \xB7 WebP Cache ${formatBytes(stats.remote.cacheBytes)} \xB7 Protected ${stats.remote.lockedCount}`,
    secLargest: "3. High-Footprint Attachments Audit (TOP 20)",
    colRank: "#",
    colName: "File Name",
    colLocation: "Location",
    colType: "Type",
    colSize: "Size",
    colPreview: "Preview / Reference",
    typeImage: "\u{1F5BC}\uFE0F Image",
    typeVideo: "\u{1F3AC} Video",
    typeAudio: "\u{1F3B5} Audio",
    typeDoc: "\u{1F4C4} Document",
    typeOther: "\u{1F4E6} Other",
    secAdvice: "4. Health & Optimization Insights",
    advStorageRemote: `\u2601\uFE0F **Cloud-Primary Storage**: **${remotePct}%** of attachments are hosted on the server, significantly reducing local footprint and mobile sync traffic.`,
    advStorageLocalHeavy: `\u{1F4E6} **Local Storage Guidance**: Local attachment footprint is notable (**${localPct}%**); consider hosting heavy media on the server to lighten mobile sync load.`,
    advCacheReady: `\u26A1 **Loading Acceleration**: Server WebP cache is ready, optimizing multi-device loading bandwidth.`,
    advLockedSafe: `\u{1F6E1}\uFE0F **Asset Protection**: **${stats.remote.lockedCount}** cloud assets are locked with delete protection.`,
    openFile: "Open Link"
  };
  const lines = [
    `# \u{1F4CA} ${labels.title} (${dateStr})`,
    ``,
    `> \u23F1\uFE0F ${labels.metaGen}: ${now.toLocaleString(locale)}  |  \u{1F6E0}\uFE0F ${labels.metaTool}: ${labels.toolName}`,
    ``,
    `---`,
    ``,
    `## \u{1F4C8} ${labels.secOverview}`,
    ``,
    `| ${labels.colMetric} | ${labels.colValue} | ${labels.colDesc} |`,
    `| :--- | :---: | :--- |`,
    `| ${labels.mNotes} | **${noteCount.toLocaleString(locale)}** | ${labels.mNotesDesc} |`,
    `| ${labels.mImages} | **${totalImages.toLocaleString(locale)}** | ${labels.mImagesDesc} |`,
    `| ${labels.mOther} | **${totalOther.toLocaleString(locale)}** | ${labels.mOtherDesc} |`,
    `| ${labels.mTotal} | **${totalAssets.toLocaleString(locale)}** | ${labels.mTotalDesc} |`,
    `| ${labels.mStorage} | **${formatBytes(stats.local.totalBytes + stats.remote.rawBytes)}** | ${labels.mStorageDesc} |`,
    ``,
    `---`,
    ``,
    `## \u{1F4BE} ${labels.secStorage}`,
    ``,
    `| ${labels.colStorageType} | ${labels.colAssetCount} | ${labels.colStorageSize} | ${labels.colRatio} | ${labels.colBreakdown} |`,
    `| :---: | :---: | :---: | :---: | :--- |`,
    `| ${labels.localVault} | ${stats.local.totalCount} | **${formatBytes(stats.local.totalBytes)}** | ${localPct}% | ${labels.localDetail} |`,
    `| ${labels.remoteServer} | ${stats.remote.totalCount} | **${formatBytes(stats.remote.rawBytes)}** | ${remotePct}% | ${labels.remoteDetail} |`,
    ``,
    `---`,
    ``
  ];
  if (stats.topLargestAttachments && stats.topLargestAttachments.length > 0) {
    lines.push(`## \u{1F4D1} ${labels.secLargest}`);
    lines.push(``);
    lines.push(`| ${labels.colRank} | ${labels.colName} | ${labels.colLocation} | ${labels.colType} | ${labels.colSize} | ${labels.colPreview} |`);
    lines.push(`| :---: | :--- | :---: | :---: | :---: | :---: |`);
    const topItems = stats.topLargestAttachments.slice(0, 20);
    topItems.forEach((item, index) => {
      var _a;
      const srcLabel = item.source === "local" ? labels.localVault : labels.remoteServer;
      let typeLabel = labels.typeOther;
      if (item.group === "image") typeLabel = labels.typeImage;
      else if (item.group === "video") typeLabel = labels.typeVideo;
      else if (item.group === "audio") typeLabel = labels.typeAudio;
      else if (item.group === "doc") typeLabel = labels.typeDoc;
      const rank = String(index + 1).padStart(2, "0");
      let previewCol = "";
      if (item.source === "local") {
        if (item.group === "image") {
          previewCol = `![[${item.path}\\|80]]`;
        } else {
          previewCol = `[[${item.path}]]`;
        }
      } else {
        const cleanServer = ((_a = plugin.settings) == null ? void 0 : _a.serverUrl) ? plugin.settings.serverUrl.replace(/\/$/, "") : "";
        const remoteUrl = item.pubUrl || item.rawUrl || (cleanServer ? `${cleanServer}/raw/${item.path}` : "");
        if (item.group === "image" && remoteUrl) {
          previewCol = `<img src="${remoteUrl}" width="80" style="max-height:80px; object-fit:contain; border-radius:4px;" />`;
        } else if (remoteUrl) {
          previewCol = `[${labels.openFile}](${remoteUrl})`;
        } else {
          previewCol = `\`${item.path}\``;
        }
      }
      lines.push(`| ${rank} | \`${item.name}\` | ${srcLabel} | ${typeLabel} | **${formatBytes(item.size)}** | ${previewCol} |`);
    });
    lines.push(``);
    lines.push(`---`);
    lines.push(``);
  }
  lines.push(`## \u{1F4A1} ${labels.secAdvice}`);
  lines.push(``);
  if (parseFloat(localPct) >= 50) {
    lines.push(`- ${labels.advStorageLocalHeavy}`);
    lines.push(``);
  } else {
    lines.push(`- ${labels.advStorageRemote}`);
    lines.push(``);
  }
  if (stats.remote.cacheBytes > 0) {
    lines.push(`- ${labels.advCacheReady}`);
    lines.push(``);
  }
  if (stats.remote.lockedCount > 0) {
    lines.push(`- ${labels.advLockedSafe}`);
    lines.push(``);
  }
  await plugin.writeOrUpdateRootReport(reportPath, lines.join("\n"));
  new import_obsidian24.Notice(plugin.t("noticeReportGenerated", { path: reportPath }));
}

// src/modals/health-check.js
var import_obsidian25 = require("obsidian");
var HealthCheckModal = class extends FileMasterModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.step = 1;
    this.activeProgress = null;
    this.options = {
      checkWikiLinks: true,
      checkLocalMarkdown: true,
      checkRemote: false,
      ...createDefaultFolderScope(plugin == null ? void 0 : plugin.settings)
    };
    this.totalDocsScanned = 0;
    this.issues = [];
    this.activeFilter = "all";
    this.searchQuery = "";
  }
  onOpen() {
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("fm-wizard-modal");
    if (this.step === 1) {
      this.renderStep1(contentEl);
    } else {
      this.renderStep2(contentEl);
    }
  }
  renderStep1(contentEl) {
    const t2 = (k, p) => this.plugin.t(k, p);
    moduleHeading(this, contentEl, { title: "actHealthTitle", symbol: "link", step: 1, total: 2 });
    contentEl.createEl("p", { text: t2("healthStep1Desc"), cls: "fm-module-summary" });
    const box = contentEl.createDiv({ cls: "fm-section-box" });
    box.createDiv({ text: t2("healthScopeTitle"), cls: "fm-section-title" });
    this.createCheckbox(box, t2("healthCheckWiki"), "checkWikiLinks");
    this.createCheckbox(box, t2("healthCheckLocal"), "checkLocalMarkdown");
    this.createCheckbox(box, t2("healthCheckRemote"), "checkRemote");
    const folderScopeSection = renderFolderScopeSection(contentEl, this.plugin, this.options);
    const progressWidget = createScanProgressWidget(contentEl, this.plugin);
    this.activeProgress = progressWidget;
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const cancelBtn = btnRow.createEl("button", { text: t2("btnCancel") });
    cancelBtn.onclick = () => returnToHub(this);
    const startBtn = btnRow.createEl("button", { text: t2("healthStartScan"), cls: "mod-cta" });
    startBtn.onclick = async () => {
      if (!folderScopeSection.commitPendingInputs()) return;
      if (!this.options.checkWikiLinks && !this.options.checkLocalMarkdown && !this.options.checkRemote) {
        return;
      }
      startBtn.disabled = true;
      startBtn.setText(t2("healthScanning"));
      progressWidget.show();
      try {
        const scanResult = await scanVaultLinkHealth(this.plugin, this.options, {
          signal: progressWidget.signal,
          onProgress: (cur, total, label) => progressWidget.update(cur, total, label)
        });
        this.issues = scanResult.issues;
        this.totalDocsScanned = scanResult.totalDocs;
        this.step = 2;
        this.render();
      } catch (err) {
        progressWidget.hide();
        new import_obsidian25.Notice(err.message === "SCAN_ABORTED" ? this.plugin.t("scanCancelled") : "\u274C Link health scan failed: " + err.message);
        startBtn.disabled = false;
        startBtn.setText(t2("healthStartScan"));
      }
    };
  }
  createCheckbox(parent, labelText, optKey) {
    const label = parent.createEl("label", { cls: "fm-check-row" });
    const cb = label.createEl("input", { type: "checkbox" });
    cb.checked = Boolean(this.options[optKey]);
    cb.onchange = () => {
      this.options[optKey] = cb.checked;
    };
    label.createSpan({ text: labelText });
  }
  renderStep2(contentEl) {
    const t2 = (key, params) => this.plugin.t(key, params);
    contentEl.empty();
    moduleHeading(this, contentEl, { title: "actHealthTitle", symbol: "link", step: this.issues.length ? 2 : null, total: 2 });
    if (!this.issues.length) {
      renderScanEmpty(this, contentEl, "healthNoneFound", { retryLabel: "healthRescan" });
      return;
    }
    contentEl.createEl("p", { text: t2("healthStep2Title", { docs: this.totalDocsScanned, issues: this.issues.length }), cls: "fm-module-summary" });
    const toolbar = contentEl.createDiv({ cls: "fm-toolbar-row fm-health-toolbar" });
    const search = toolbar.createEl("input", { type: "search", value: this.searchQuery, cls: "fm-gallery-search", attr: { placeholder: t2("healthSearchPlaceholder"), "aria-label": t2("healthSearchPlaceholder") } });
    const filter = toolbar.createEl("select", { cls: "fm-control-select", attr: { "aria-label": t2("healthFilterLabel") } });
    for (const [value, key] of [["all", "healthFilterAll"], ["wikilink", "healthStatWiki"], ["local", "healthStatLocal"], ["remote", "healthStatRemote"]]) {
      const count = value === "all" ? this.issues.length : this.issues.filter((item) => item.category === value).length;
      filter.createEl("option", { value, text: `${t2(key)} (${count})` });
    }
    filter.value = this.activeFilter;
    const tools = toolbar.createDiv({ cls: "fm-toolbar-actions" });
    tools.createEl("button", { text: t2("healthRescan") }).onclick = () => {
      this.step = 1;
      this.render();
    };
    tools.createEl("button", { text: t2("btnExportReport") }).onclick = () => exportHealthReportToRoot(this.plugin, this.issues, this.totalDocsScanned);
    const list = contentEl.createDiv({ cls: "fm-scroll-list fm-document-list" });
    search.oninput = () => {
      this.searchQuery = search.value.toLowerCase();
      this.renderIssueList(list);
    };
    filter.onchange = () => {
      this.activeFilter = filter.value;
      this.renderIssueList(list);
    };
    this.renderIssueList(list);
    const footer = contentEl.createDiv({ cls: "fm-btn-row" });
    footer.createEl("button", { text: t2(this.fromHub ? "btnCancel" : "closeBtn") }).onclick = () => returnToHub(this);
  }
  renderIssueList(listEl) {
    var _a;
    const t2 = (k, p) => this.plugin.t(k, p);
    listEl.empty();
    let filtered = this.issues;
    if (this.activeFilter !== "all") {
      filtered = filtered.filter((i) => i.category === this.activeFilter);
    }
    if (this.searchQuery) {
      filtered = filtered.filter(
        (i) => i.sourcePath.toLowerCase().includes(this.searchQuery) || i.target.toLowerCase().includes(this.searchQuery) || i.lineText && i.lineText.toLowerCase().includes(this.searchQuery)
      );
    }
    if (filtered.length === 0) {
      listEl.createDiv({
        cls: "fm-section-box",
        text: t2("healthNoMatches"),
        attr: { style: "text-align: center; padding: 24px;" }
      });
      return;
    }
    const grouped = /* @__PURE__ */ new Map();
    for (const item of filtered) {
      const tag = item.category === "wikilink" ? item.type === "wikilink-embed" ? "healthTagWikiEmbed" : "healthTagDanglingNote" : item.category === "local" ? item.type === "local-embed" ? "healthTagMissingImage" : "healthTagMissingFile" : "healthTagRemote404";
      const status = (_a = item.reason) == null ? void 0 : _a.match(/HTTP (\d{3})/);
      if (!grouped.has(item.sourcePath)) grouped.set(item.sourcePath, []);
      grouped.get(item.sourcePath).push({ line: item.line, target: item.target, tag: t2(tag), status: status ? `HTTP ${status[1]}` : null });
    }
    for (const [path, links] of grouped.entries()) {
      documentRow(listEl, this.plugin, { path, links }, {
        hoverParent: this,
        onSelect: async (docPath, line) => {
          const opened = await navigateToVaultDocument(this.plugin, docPath, line);
          if (opened) this.close();
          return opened;
        }
      });
    }
  }
  onClose() {
    if (this.activeProgress) this.activeProgress.abort();
    this.contentEl.empty();
  }
};

// src/modals/orphan-wizard.js
var import_obsidian26 = require("obsidian");
var OrphanWizardModal = class extends FileMasterModal {
  constructor(app, plugin) {
    var _a;
    super(app);
    this.plugin = plugin;
    this.step = 1;
    this.activeProgress = null;
    const isRemote = Boolean((_a = plugin == null ? void 0 : plugin.isRemoteServerReady) == null ? void 0 : _a.call(plugin));
    this.options = {
      scanLocal: true,
      scanRemote: isRemote,
      typeNote: false,
      typeImage: true,
      typeAudio: true,
      typeOther: true,
      ...createDefaultFolderScope(plugin == null ? void 0 : plugin.settings)
    };
    this.results = [];
  }
  onOpen() {
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("fm-wizard-modal");
    if (this.step === 1) {
      this.renderStep1(contentEl);
    } else {
      this.renderStep2(contentEl);
    }
  }
  renderStep1(contentEl) {
    var _a, _b;
    const t2 = (k, p) => this.plugin.t(k, p);
    moduleHeading(this, contentEl, { title: "actOrphanTitle", symbol: "search", step: 1, total: 2 });
    contentEl.createEl("p", { text: t2("orphanStep1Desc"), cls: "fm-module-summary" });
    let folderScopeSection = null;
    if ((_b = (_a = this.plugin) == null ? void 0 : _a.isRemoteServerReady) == null ? void 0 : _b.call(_a)) {
      const locBox = contentEl.createDiv({ cls: "fm-section-box" });
      locBox.createDiv({ text: t2("orphanLocScope"), cls: "fm-section-title" });
      this.createCheckbox(locBox, t2("orphanScanLocal"), "scanLocal", (checked) => {
        folderScopeSection == null ? void 0 : folderScopeSection.setVisible(Boolean(checked));
      });
      this.createCheckbox(locBox, t2("orphanScanRemote"), "scanRemote");
    }
    const typeBox = contentEl.createDiv({ cls: "fm-section-box" });
    typeBox.createDiv({ text: t2("orphanTypeScope"), cls: "fm-section-title" });
    this.createCheckbox(typeBox, t2("orphanTypeNote"), "typeNote");
    this.createCheckbox(typeBox, t2("orphanTypeImage"), "typeImage");
    this.createCheckbox(typeBox, t2("orphanTypeAudio"), "typeAudio");
    this.createCheckbox(typeBox, t2("orphanTypeOther"), "typeOther");
    folderScopeSection = renderFolderScopeSection(contentEl, this.plugin, this.options);
    folderScopeSection.setVisible(Boolean(this.options.scanLocal));
    const progressWidget = createScanProgressWidget(contentEl, this.plugin);
    this.activeProgress = progressWidget;
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const cancelBtn = btnRow.createEl("button", { text: t2("btnCancel") });
    cancelBtn.onclick = () => returnToHub(this);
    const nextBtn = btnRow.createEl("button", { text: t2("btnNext"), cls: "mod-cta" });
    nextBtn.onclick = async () => {
      if (this.options.scanLocal && folderScopeSection && !folderScopeSection.commitPendingInputs()) return;
      if (!this.options.scanLocal && !this.options.scanRemote) {
        new import_obsidian26.Notice(t2("orphanLocRequired"));
        return;
      }
      if (!this.options.typeNote && !this.options.typeImage && !this.options.typeAudio && !this.options.typeOther) {
        new import_obsidian26.Notice(t2("orphanTypeRequired"));
        return;
      }
      nextBtn.disabled = true;
      nextBtn.setText(t2("orphanScanning"));
      progressWidget.show();
      try {
        this.results = await scanUnusedFiles(this.plugin, this.options, {
          signal: progressWidget.signal,
          onProgress: (cur, total, label) => progressWidget.update(cur, total, label)
        });
        this.step = 2;
        this.render();
      } catch (err) {
        progressWidget.hide();
        new import_obsidian26.Notice(err.message === "SCAN_ABORTED" ? this.plugin.t("scanCancelled") : "\u274C Scan failed: " + err.message);
        nextBtn.disabled = false;
        nextBtn.setText(t2("btnNext"));
      }
    };
  }
  createCheckbox(parent, labelText, optKey, onChange = null) {
    const label = parent.createEl("label", { cls: "fm-check-row" });
    const cb = label.createEl("input", { type: "checkbox" });
    cb.checked = Boolean(this.options[optKey]);
    cb.onchange = () => {
      this.options[optKey] = cb.checked;
      onChange == null ? void 0 : onChange(cb.checked);
    };
    label.createSpan({ text: labelText });
  }
  renderStep2(contentEl) {
    const t2 = (k, p) => this.plugin.t(k, p);
    moduleHeading(this, contentEl, { title: "actOrphanTitle", symbol: "search", step: this.results.length ? 2 : null, total: 2 });
    if (this.results.length) contentEl.createEl("p", { text: t2("orphanStep2Title", { count: this.results.length }), cls: "fm-module-summary" });
    if (this.lastCleanSummary) {
      const banner = contentEl.createDiv({ cls: "fm-result-banner fm-result-banner-success" });
      banner.createDiv({ cls: "fm-result-banner-title", text: t2("orphanResultTitle") });
      banner.createDiv({ cls: "fm-result-banner-desc", text: t2("orphanResultDesc", {
        count: this.lastCleanSummary.total || 0,
        local: this.lastCleanSummary.local || 0,
        remote: this.lastCleanSummary.remote || 0
      }) });
    }
    if (!this.results.length) {
      renderScanEmpty(this, contentEl, "orphanNoneFound", { showMessage: !this.lastCleanSummary, closeLabel: this.lastCleanSummary ? "destBtnDone" : null });
      return;
    }
    const toolbar = contentEl.createDiv({ cls: "fm-toolbar-row" });
    const leftTools = toolbar.createDiv({ attr: { style: "display:flex; gap:8px; align-items:center;" } });
    const backBtn = leftTools.createEl("button", { text: t2("btnBack") });
    backBtn.onclick = () => {
      this.step = 1;
      this.render();
    };
    const selectAllBtn = leftTools.createEl("button", { text: t2("btnSelectAll") });
    selectAllBtn.onclick = () => {
      const allSelected = this.results.every((r) => r.selected);
      this.results.forEach((r) => {
        r.selected = !allSelected;
      });
      this.render();
    };
    const exportBtn = toolbar.createEl("button", {
      text: t2("btnExportReport")
    });
    exportBtn.onclick = async () => {
      await exportOrphanReportToRoot(this.plugin, this.results);
    };
    const listEl = contentEl.createDiv({ cls: "fm-scroll-list fm-file-action-list" });
    for (const item of this.results) {
      const { actions } = fileActionRow(listEl, item, this.plugin, {
        selection: (parent) => {
          const checkbox = parent.createEl("input", { type: "checkbox", attr: { "aria-label": item.name } });
          checkbox.checked = item.selected;
          checkbox.onchange = () => {
            item.selected = checkbox.checked;
          };
        },
        metadata: (parent) => {
          fileMetaItem(parent, item.source === "local" ? "hard-drive" : "cloud", t2(item.source === "local" ? "analyticsBadgeLocal" : "analyticsBadgeRemote"));
          fileMetadata(parent, item, { path: item.displayPath });
        }
      });
      if (item.source === "remote") {
        const lockBtn = actions.createEl("button", { text: t2("lockBtnText"), cls: "fm-mini-btn", attr: { "aria-label": t2("lockBtnTitle") } });
        lockBtn.onclick = async () => {
          try {
            await this.plugin.toggleRemoteFileLock(item.rawObj.year, item.rawObj.month, item.rawObj.filename, true);
            new import_obsidian26.Notice(this.plugin.t("noticeProtectedRemote", { name: item.name }));
            this.results = this.results.filter((result) => result.id !== item.id);
            this.render();
          } catch (error) {
            new import_obsidian26.Notice(this.plugin.t("noticeLockFailed", { err: error.message }));
          }
        };
      }
    }
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const cancelBtn = btnRow.createEl("button", { text: t2("btnCancel") });
    cancelBtn.onclick = () => returnToHub(this);
    const cleanBtn = btnRow.createEl("button", {
      text: t2("orphanDeleteSelected", { count: this.results.filter((r) => r.selected).length }),
      cls: "mod-warning"
    });
    cleanBtn.onclick = async () => {
      const selected = this.results.filter((r) => r.selected);
      if (selected.length === 0) {
        new import_obsidian26.Notice(this.plugin.t("orphanSelectRequired"));
        return;
      }
      await cleanSelectedOrphans(this.plugin, selected, (summary) => {
        const removedIds = new Set(selected.map((s) => s.id));
        this.results = this.results.filter((r) => !removedIds.has(r.id));
        this.lastCleanSummary = summary;
        this.render();
      });
    };
  }
  onClose() {
    if (this.activeProgress) this.activeProgress.abort();
    this.contentEl.empty();
  }
};

// src/gallery.js
var import_obsidian27 = require("obsidian");
function insertionTargetFor(view) {
  return view.getInsertionTarget ? view.getInsertionTarget() : view.insertionTarget;
}
function renderGalleryMeta(parent, item, view) {
  const meta = parent.createDiv({ cls: "fm-gallery-meta" });
  const hasSize = typeof item.size === "number";
  if (hasSize) {
    meta.createSpan({ cls: "fm-meta-item", text: formatBytes(item.size) });
    meta.createSpan({ cls: "fm-meta-sep", attr: { "aria-hidden": "true" } });
  }
  const hits = item.hits || 0;
  const hitsEl = meta.createSpan({
    cls: "fm-meta-item",
    attr: { title: `${view.t("galleryHits")}: ${hits}` }
  });
  const iconEl = hitsEl.createSpan({ cls: "fm-meta-icon", attr: { "aria-hidden": "true" } });
  (0, import_obsidian27.setIcon)(iconEl, "eye");
  hitsEl.createSpan({ text: String(hits) });
}
function filterRemoteGallery(view) {
  return queryRemoteFiles(view.items, {
    buckets: view.selectedBuckets,
    types: view.selectedTypes,
    q: view.searchQuery,
    sort: view.selectedSort
  });
}
function renderRemoteGallery(view, containerEl) {
  containerEl.empty();
  if (view.layoutMode === "list") {
    containerEl.addClass("is-list");
  } else {
    containerEl.removeClass("is-list");
  }
  const filtered = view.serverPaged ? view.items : view.filterItems();
  if (filtered.length === 0) {
    containerEl.createDiv({
      cls: "fm-section-box",
      text: view.t("galleryEmpty"),
      attr: { style: "grid-column: 1 / -1; text-align: center; padding: 30px 10px; color: var(--text-muted); font-size:12px;" }
    });
    return;
  }
  for (const item of filtered) {
    let card, thumbWrap, nameButton, actions;
    const filename = item.name || item.filename;
    const createName = (parent) => parent.createEl("button", { cls: "fm-gallery-name", text: filename, attr: { type: "button", "aria-label": filename } });
    if (view.layoutMode === "list") {
      const slots = fileActionRow(containerEl, { name: filename, size: item.size }, view.plugin, {
        renderPreview: (parent) => {
          thumbWrap = parent.createDiv({ cls: "fm-gallery-thumb-wrap" });
        },
        renderName: (parent) => {
          parent.addClass("fm-gallery-details");
          nameButton = createName(parent);
          renderGalleryMeta(parent, item, view);
        }
      });
      card = slots.row;
      card.addClass("fm-gallery-list-row");
      actions = slots.actions;
    } else {
      card = containerEl.createDiv({ cls: "fm-gallery-card" });
      thumbWrap = card.createDiv({ cls: "fm-gallery-thumb-wrap" });
    }
    const ext = getExt(item.name || item.filename);
    const isImg = IMAGE_EXTS.has(ext);
    if (isImg) {
      const img = thumbWrap.createEl("img", {
        cls: "fm-gallery-thumb",
        attr: {
          loading: "lazy",
          src: item.thumbnailUrl || item.rawUrl,
          alt: item.name || item.filename
        }
      });
      img.onerror = () => {
        img.style.display = "none";
        thumbWrap.addClass("fm-gallery-placeholder");
        (0, import_obsidian27.setIcon)(thumbWrap.createSpan(), "image-off");
      };
    } else {
      thumbWrap.addClass("fm-gallery-placeholder");
      thumbWrap.createSpan({ text: ext.toUpperCase() });
    }
    if (item.locked && view.layoutMode !== "list") {
      const lockBadge = thumbWrap.createSpan({
        cls: "fm-gallery-lock-badge",
        attr: { "aria-label": view.t("previewProtected") }
      });
      (0, import_obsidian27.setIcon)(lockBadge, "lock");
    }
    const openPreview = () => {
      openModal(new ImageLightboxModal(view.app, view.plugin, {
        source: "remote",
        name: item.name || item.filename,
        displayPath: `${item.year}/${item.month}/${item.filename}`,
        size: item.size,
        rawObj: item
      }, (action, target) => {
        var _a;
        if (action === "deleted") {
          view.items = view.items.filter((i) => !(i.year === target.year && i.month === target.month && i.filename === target.filename));
        } else if (action === "renamed" && (target == null ? void 0 : target.oldItem) && (target == null ? void 0 : target.item)) {
          view.items = view.items.map(
            (i) => i.year === target.oldItem.year && i.month === target.oldItem.month && i.filename === target.oldItem.filename ? target.item : i
          );
        }
        (_a = view.store) == null ? void 0 : _a.emit();
      }, { insertMode: view.insertMode, insertionTarget: insertionTargetFor(view) })).catch((error) => new import_obsidian27.Notice(error.message));
    };
    thumbWrap.onclick = openPreview;
    thumbWrap.setAttribute("role", "button");
    thumbWrap.setAttribute("tabindex", "0");
    thumbWrap.setAttribute("aria-label", view.t("galleryBtnPreview"));
    thumbWrap.onkeydown = (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        thumbWrap.click();
      }
    };
    if (view.layoutMode !== "list") {
      const info = card.createDiv({ cls: "fm-gallery-info" });
      const details = info.createDiv({ cls: "fm-gallery-details" });
      nameButton = createName(details);
      renderGalleryMeta(details, item, view);
      actions = card.createDiv();
    }
    nameButton.onclick = openPreview;
    actions.addClass("fm-gallery-actions");
    if (item.locked && view.layoutMode === "list") {
      const lockIndicator = actions.createSpan({
        cls: "fm-gallery-lock-indicator",
        attr: { "aria-label": view.t("previewProtected") }
      });
      (0, import_obsidian27.setIcon)(lockIndicator, "lock");
    }
    const isWebpMode = view.insertMode === "webp" && hasOptimizedVariant(item);
    const insertTargetUrl = assetUrl(item, view.insertMode);
    const fn = item.name || item.filename;
    const insertBtn = actions.createEl("button", {
      cls: "fm-icon-button fm-gallery-insert-btn",
      attr: { type: "button", "data-insert-action": "true" }
    });
    (0, import_obsidian27.setIcon)(insertBtn.createSpan(), "file-input");
    insertBtn.setAttribute("aria-label", view.t(isWebpMode ? "galleryInsertWebp" : "galleryInsertRaw"));
    insertBtn.disabled = !isInsertionTargetValid(view.plugin, view.insertionTarget);
    insertBtn.onmousedown = (e) => {
      e.preventDefault();
    };
    insertBtn.onclick = () => {
      const mdSnippet = assetMarkdown(fn, insertTargetUrl) + "\n";
      const noticeMsg = isWebpMode ? view.t("galleryInsertedWebp") : view.t("galleryInsertedRaw");
      if (view.plugin) insertMarkdownToActiveEditor(view.plugin, mdSnippet, noticeMsg, insertionTargetFor(view));
    };
    const copyBtn = actions.createEl("button", { cls: "fm-icon-button", attr: { type: "button", "aria-label": view.t("previewCopyUrl") } });
    (0, import_obsidian27.setIcon)(copyBtn, "copy");
    copyBtn.onclick = () => copyText(view.plugin, insertTargetUrl);
  }
}

// src/modals/remote-gallery.js
var import_obsidian28 = require("obsidian");
function openBrowser(host) {
  host.contentEl.empty();
  host.contentEl.addClass("fm-ui", "fm-browser");
  host.store = galleryStore(host.plugin);
  host.insertionTarget = captureInsertionTarget(host.plugin);
  host.browserEvents = new AbortController();
  host.serverPaged = true;
  const updateTarget = () => {
    const target = captureInsertionTarget(host.plugin);
    if (target) host.insertionTarget = target;
    host.contentEl.querySelectorAll("[data-insert-action]").forEach((button) => {
      button.disabled = !isInsertionTargetValid(host.plugin, host.insertionTarget);
    });
  };
  host.contentEl.addEventListener("pointerdown", updateTarget, { capture: true, signal: host.browserEvents.signal });
  host.workspaceEvents = ["active-leaf-change", "file-open"].map((event) => host.app.workspace.on(event, updateTarget));
  if (host instanceof FileMasterModal) moduleHeading(host, host.contentEl, { title: "actRemoteGalleryTitle", symbol: "images" });
  const toolbar = host.toolbar = galleryToolbar(host, host.contentEl), status = host.contentEl.createDiv({ cls: "fm-browser-status", attr: { "aria-live": "polite" } });
  const results = host.contentEl.createDiv({ cls: "fm-browser-results" }), grid = results.createDiv({ cls: "fm-gallery-grid" });
  const footer = host.browserFooter = fileBrowserFooter(host.contentEl, host.plugin, host.store);
  if (host instanceof FileMasterModal) footer.actions.createEl("button", { text: host.t("btnCancel") }).onclick = () => host.fromHub ? host.returnToHub() : host.close();
  host.render = () => {
    const state = host.store.state;
    toolbar.sync();
    status.empty();
    if (host.browserRevision !== `${host.store.revision}:${state.pageIndex}`) {
      results.scrollTop = 0;
      host.browserRevision = `${host.store.revision}:${state.pageIndex}`;
    }
    if (state.loading) status.createSpan({ text: host.t("galleryLoading") });
    footer.sync();
    if (state.error) status.createSpan({ text: host.t("galleryLoadFail", { err: state.error }) });
    if (!state.loaded && !state.items.length) {
      grid.empty();
    } else host.renderGrid(grid);
  };
  host.unsubscribe = host.store.subscribe(host.render);
  host.render();
  return host.store.load();
}
function closeBrowser(host) {
  var _a, _b, _c, _d;
  (_a = host.toolbar) == null ? void 0 : _a.dispose();
  (_b = host.workspaceEvents) == null ? void 0 : _b.forEach((ref) => host.app.workspace.offref(ref));
  host.workspaceEvents = [];
  (_c = host.browserEvents) == null ? void 0 : _c.abort();
  (_d = host.unsubscribe) == null ? void 0 : _d.call(host);
  host.unsubscribe = null;
  host.contentEl.empty();
}
function bindState(host) {
  for (const key of ["items", "searchQuery", "selectedBuckets", "selectedTypes", "selectedSort", "layoutMode", "insertMode"]) Object.defineProperty(host, key, { get: () => host.store.state[key], set: (value) => {
    host.store.state[key] = value;
  }, configurable: true });
}
var RemoteGalleryModal = class extends FileMasterModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.store = galleryStore(plugin);
    bindState(this);
  }
  t(key, params) {
    return this.plugin.t(key, params);
  }
  async onOpen() {
    this.modalEl.addClass("fm-ui", "fm-gallery-dialog");
    modalChrome(this);
    return openBrowser(this);
  }
  rebuild() {
    closeBrowser(this);
    return openBrowser(this);
  }
  loadData() {
    return this.store.load(true);
  }
  filterItems() {
    return filterRemoteGallery(this);
  }
  renderGrid(container) {
    renderRemoteGallery(this, container);
  }
  onClose() {
    closeBrowser(this);
  }
};
var RemoteGalleryView = class extends import_obsidian28.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.store = galleryStore(plugin);
    bindState(this);
  }
  // A docked gallery stays open while the user moves the caret in their note.
  getInsertionTarget() {
    return captureInsertionTarget(this.plugin);
  }
  getViewType() {
    return VIEW_TYPE_REMOTE_GALLERY;
  }
  getDisplayText() {
    return this.t("galleryViewTitle");
  }
  getIcon() {
    return "images";
  }
  t(key, params) {
    return this.plugin.t(key, params);
  }
  async onOpen() {
    this.contentEl.addClass("fm-gallery-view-container");
    return openBrowser(this);
  }
  rebuild() {
    closeBrowser(this);
    return openBrowser(this);
  }
  loadData() {
    return this.store.load(true);
  }
  filterItems() {
    return filterRemoteGallery(this);
  }
  renderGrid(container) {
    renderRemoteGallery(this, container);
  }
  onClose() {
    closeBrowser(this);
  }
};

// src/modals/remote-trash.js
var import_obsidian29 = require("obsidian");
var RemoteTrashModal = class extends FileMasterModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.generation = 0;
    this.selected = /* @__PURE__ */ new Set();
    this.lastIndex = null;
    this.busy = false;
    this.thumbUrls = [];
  }
  revokeThumbUrls() {
    for (const url of this.thumbUrls) {
      if (typeof url === "string" && url.startsWith("blob:")) URL.revokeObjectURL(url);
    }
    this.thumbUrls = [];
  }
  t(key, params) {
    return this.plugin.t(key, params);
  }
  onOpen() {
    this.closed = false;
    this.modalEl.addClass("fm-ui", "fm-trash-dialog");
    modalChrome(this);
    this.contentEl.addClass("fm-trash-browser");
    return this.load();
  }
  async load() {
    const generation = ++this.generation;
    this.revokeThumbUrls();
    this.contentEl.empty();
    moduleHeading(this, this.contentEl, { title: "remoteTrashTitle", symbol: "trash-2" });
    this.contentEl.createDiv({ text: this.t("remoteTrashLoading"), cls: "fm-browser-status" });
    try {
      const items = await this.plugin.fetchRemoteTrash();
      if (this.closed || generation !== this.generation) return;
      this.selected = /* @__PURE__ */ new Set();
      this.lastIndex = null;
      this.busy = false;
      this.contentEl.empty();
      moduleHeading(this, this.contentEl, { title: "remoteTrashTitle", symbol: "trash-2" });
      if (!items.length) {
        this.contentEl.createDiv({ text: this.t("remoteTrashEmpty"), cls: "fm-empty-state" });
        return;
      }
      this.renderTrashWorkspace(items);
    } catch (error) {
      if (this.closed || generation !== this.generation) return;
      this.contentEl.empty();
      moduleHeading(this, this.contentEl, { title: "remoteTrashTitle", symbol: "trash-2" });
      const message = /invalid or expired session/i.test(error.message) ? this.t("remoteTrashSessionError") : /401|invalid API token|unauthorized/i.test(error.message) ? this.t("remoteTrashAuthError") : error.message;
      this.contentEl.createEl("p", { text: message, cls: "fm-asset-hint" });
      const retry = this.contentEl.createEl("button", { text: this.t("previewRetry") });
      retry.onclick = () => this.load();
    } finally {
      if (this.fromHub && !this.closed && generation === this.generation) {
        const footer = this.contentEl.createDiv({ cls: "fm-btn-row" });
        footer.createEl("button", { text: this.t("btnCancel") }).onclick = () => this.returnToHub();
      }
    }
  }
  renderTrashWorkspace(items) {
    const toolbar = this.contentEl.createDiv({ cls: "fm-trash-toolbar" });
    const list = this.contentEl.createDiv({ cls: "fm-scroll-list fm-file-action-list" });
    const totalBytes = items.reduce((sum, item) => sum + (Number(item.size) || 0), 0);
    const rowControls = [];
    const syncToolbar = () => {
      toolbar.empty();
      const count = this.selected.size;
      const picked = items.filter((item) => this.selected.has(item.id));
      const pickedBytes = picked.reduce((sum, item) => sum + (Number(item.size) || 0), 0);
      const selectLabel = toolbar.createEl("label", { cls: "fm-trash-select-all" });
      const selectAll = selectLabel.createEl("input", { attr: { type: "checkbox", "aria-label": this.t("remoteTrashSelectAll") } });
      selectAll.checked = items.length > 0 && count === items.length;
      selectAll.indeterminate = count > 0 && count < items.length;
      selectAll.disabled = this.busy;
      selectLabel.createSpan({ text: this.t("remoteTrashSelectAll") });
      selectAll.onchange = () => {
        if (selectAll.checked) {
          for (const item of items) this.selected.add(item.id);
        } else {
          this.selected.clear();
        }
        this.lastIndex = null;
        syncAll();
      };
      toolbar.createSpan({
        cls: "fm-trash-summary",
        text: count > 0 ? this.t("remoteTrashSelectedSummary", { count, size: formatBytes(pickedBytes) }) : this.t("remoteTrashSummary", { count: items.length, size: formatBytes(totalBytes) })
      });
      const actions = toolbar.createDiv({ cls: "fm-trash-toolbar-actions" });
      if (count > 0) {
        const clearBtn = actions.createEl("button", { text: this.t("remoteTrashClearSelection"), attr: { type: "button" } });
        clearBtn.disabled = this.busy;
        clearBtn.onclick = () => {
          this.selected.clear();
          this.lastIndex = null;
          syncAll();
        };
        const restoreBtn = actions.createEl("button", {
          text: `${this.t("remoteTrashBatchRestore")} (${count})`,
          cls: "mod-cta",
          attr: { type: "button" }
        });
        restoreBtn.disabled = this.busy;
        restoreBtn.onclick = async () => {
          var _a, _b;
          if (this.busy || this.closed || !picked.length) return;
          this.busy = true;
          syncAll();
          try {
            const res = await this.plugin.restoreRemoteTrashBatch(picked.map((item) => item.id));
            const okCount = ((_a = res.restored) == null ? void 0 : _a.length) || 0;
            const failCount = ((_b = res.failed) == null ? void 0 : _b.length) || 0;
            if (okCount) galleryStore(this.plugin).load(true);
            if (!this.closed) {
              new import_obsidian29.Notice(failCount ? this.t("remoteTrashBatchPartial", { ok: okCount, failed: failCount }) : this.t("remoteTrashBatchRestored", { count: okCount }));
              await this.load();
            }
          } catch (error) {
            if (!this.closed) {
              new import_obsidian29.Notice(error.message || this.t("remoteTrashFailed"));
              this.busy = false;
              syncAll();
            }
          }
        };
        const deleteBtn = actions.createEl("button", {
          text: `${this.t("remoteTrashBatchDelete")} (${count})`,
          cls: "mod-warning",
          attr: { type: "button" }
        });
        deleteBtn.disabled = this.busy;
        deleteBtn.onclick = () => {
          if (this.busy || this.closed || !picked.length) return;
          this.busy = true;
          syncAll();
          const confirm = new ConfirmActionModal(
            this.app,
            this.t("remoteTrashBatchDelete"),
            this.t("remoteTrashBatchDeleteConfirm", { count: picked.length, size: formatBytes(pickedBytes) }),
            this.t("remoteTrashBatchDelete"),
            async (confirmed) => {
              var _a, _b;
              if (!confirmed || this.closed) {
                this.busy = false;
                syncAll();
                return;
              }
              try {
                const res = await this.plugin.deleteRemoteTrashBatch(picked.map((item) => item.id));
                const okCount = ((_a = res.deleted) == null ? void 0 : _a.length) || 0;
                const failCount = ((_b = res.failed) == null ? void 0 : _b.length) || 0;
                if (!this.closed) {
                  new import_obsidian29.Notice(failCount ? this.t("remoteTrashBatchPartial", { ok: okCount, failed: failCount }) : this.t("remoteTrashBatchDeleted", { count: okCount }));
                  await this.load();
                }
              } catch (error) {
                if (!this.closed) {
                  new import_obsidian29.Notice(error.message || this.t("remoteTrashFailed"));
                  this.busy = false;
                  syncAll();
                }
              }
            }
          );
          confirm.open();
        };
      } else {
        const emptyBtn = actions.createEl("button", {
          text: this.t("remoteTrashEmptyAction"),
          cls: "fm-btn-danger-outline",
          attr: { type: "button" }
        });
        emptyBtn.disabled = this.busy;
        emptyBtn.onclick = () => {
          if (this.busy || this.closed || !items.length) return;
          this.busy = true;
          syncAll();
          const confirm = new ConfirmActionModal(
            this.app,
            this.t("remoteTrashEmptyAction"),
            this.t("remoteTrashEmptyConfirm", { count: items.length, size: formatBytes(totalBytes) }),
            this.t("remoteTrashEmptyAction"),
            async (confirmed) => {
              var _a, _b;
              if (!confirmed || this.closed) {
                this.busy = false;
                syncAll();
                return;
              }
              try {
                const res = await this.plugin.emptyRemoteTrash(items.map((item) => item.id));
                const okCount = ((_a = res.deleted) == null ? void 0 : _a.length) || 0;
                const failCount = ((_b = res.failed) == null ? void 0 : _b.length) || 0;
                if (!this.closed) {
                  new import_obsidian29.Notice(failCount ? this.t("remoteTrashBatchPartial", { ok: okCount, failed: failCount }) : this.t("remoteTrashBatchDeleted", { count: okCount }));
                  await this.load();
                }
              } catch (error) {
                if (!this.closed) {
                  new import_obsidian29.Notice(error.message || this.t("remoteTrashFailed"));
                  this.busy = false;
                  syncAll();
                }
              }
            }
          );
          confirm.open();
        };
      }
    };
    const syncAll = () => {
      for (const ctrl of rowControls) ctrl.sync();
      syncToolbar();
    };
    items.forEach((item, idx) => {
      rowControls.push(this.renderFile(list, item, idx, items, syncAll));
    });
    syncToolbar();
  }
  renderFile(list, item, idx, items, syncAll) {
    const rowItem = {
      id: item.id,
      name: item.filename,
      size: item.size,
      source: "trash",
      displayPath: item.year && item.month ? `${item.year}/${item.month}/${item.filename}` : item.filename,
      loadThumbUrl: async () => {
        var _a, _b;
        const url = await ((_b = (_a = this.plugin).fetchRemoteTrashPreviewUrl) == null ? void 0 : _b.call(_a, item.id, { thumbnail: true }));
        if (url && url.startsWith("blob:")) this.thumbUrls.push(url);
        return url;
      },
      loadPreviewUrl: () => {
        var _a, _b;
        return (_b = (_a = this.plugin).fetchRemoteTrashPreviewUrl) == null ? void 0 : _b.call(_a, item.id, { thumbnail: false });
      }
    };
    let check;
    const { row, actions } = fileActionRow(list, rowItem, this.plugin, {
      selection: (parent) => {
        check = parent.createEl("input", {
          attr: { type: "checkbox", "aria-label": item.filename }
        });
        check.onclick = (event) => {
          const checked = check.checked;
          if (event.shiftKey && this.lastIndex !== null) {
            const start = Math.min(this.lastIndex, idx);
            const end = Math.max(this.lastIndex, idx);
            for (let i = start; i <= end; i++) {
              const target = items[i];
              if (!target) continue;
              if (checked) this.selected.add(target.id);
              else this.selected.delete(target.id);
            }
          } else {
            if (checked) this.selected.add(item.id);
            else this.selected.delete(item.id);
          }
          this.lastIndex = idx;
          syncAll();
        };
      },
      renderName: (nameEl) => {
        const previewTrigger = nameEl.createEl("button", {
          text: item.filename,
          cls: "fm-file-row-name-text fm-file-preview-trigger",
          attr: { type: "button", title: item.filename }
        });
        previewTrigger.onclick = () => new ImageLightboxModal(this.app, this.plugin, rowItem).open();
        fileSizeBadge(nameEl, item.size);
      },
      metadata: (metaEl) => {
        fileMetaItem(metaEl, "trash-2", new Date(item.deletedAt).toLocaleString());
        if (item.year && item.month) {
          fileMetaItem(metaEl, "folder", `${item.year}/${item.month}`, { cls: "fm-file-location" });
        }
      }
    });
    const restore = actions.createEl("button", { text: this.t("remoteTrashRestore"), cls: "fm-mini-btn", attr: { type: "button" } });
    const remove = actions.createEl("button", { text: this.t("remoteTrashDelete"), cls: "fm-mini-btn fm-mini-btn-danger", attr: { type: "button" } });
    let rowBusy = false;
    const sync = () => {
      const checked = this.selected.has(item.id);
      check.checked = checked;
      check.disabled = this.busy || rowBusy;
      restore.disabled = this.busy || rowBusy;
      remove.disabled = this.busy || rowBusy;
      row.toggleClass("is-selected", checked);
    };
    const setBusy = (value) => {
      rowBusy = value;
      sync();
    };
    const failure = (error) => {
      if (!this.closed) {
        new import_obsidian29.Notice(error.message || this.t("remoteTrashFailed"));
        setBusy(false);
      }
    };
    restore.onclick = async () => {
      if (rowBusy || this.busy || this.closed) return;
      setBusy(true);
      try {
        await this.plugin.restoreRemoteTrash(item.id);
        galleryStore(this.plugin).load(true);
        if (!this.closed) {
          new import_obsidian29.Notice(this.t("remoteTrashRestored"));
          await this.load();
        }
      } catch (error) {
        failure(error);
      }
    };
    remove.onclick = async () => {
      if (rowBusy || this.busy || this.closed) return;
      setBusy(true);
      const confirm = new ConfirmActionModal(
        this.app,
        this.t("remoteTrashDeleteTitle"),
        this.t("remoteTrashDeleteConfirm", { name: item.filename }),
        this.t("remoteTrashDelete"),
        async (confirmed) => {
          if (!confirmed || this.closed) {
            setBusy(false);
            return;
          }
          try {
            await this.plugin.permanentlyDeleteRemoteTrash(item.id);
            if (!this.closed) {
              new import_obsidian29.Notice(this.t("remoteTrashDeleted"));
              await this.load();
            }
          } catch (error) {
            failure(error);
          }
        },
        this.plugin
      );
      try {
        await openModal(confirm);
      } catch (error) {
        failure(error);
      }
    };
    return { sync };
  }
  onClose() {
    this.closed = true;
    this.generation++;
    this.revokeThumbUrls();
    this.contentEl.empty();
  }
};

// src/modals/vault-analytics.js
var import_obsidian30 = require("obsidian");
var VaultAnalyticsModal = class extends FileMasterModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.stats = null;
  }
  async onOpen() {
    const t2 = (k, p) => this.plugin.t(k, p);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("fm-wizard-modal");
    moduleHeading(this, contentEl, { title: "actAnalyticsTitle", symbol: "chart-no-axes-combined" });
    const loadingEl = contentEl.createDiv({
      cls: "fm-section-box",
      text: t2("analyticsLoading"),
      attr: { style: "text-align: center; padding: 32px 20px;" }
    });
    try {
      this.stats = await scanVaultAnalytics(this.plugin);
      loadingEl.remove();
      this.renderDashboard(contentEl);
    } catch (err) {
      loadingEl.setText(t2("analyticsFail", { err: err.message }));
    }
  }
  renderDashboard(contentEl) {
    var _a, _b, _c, _d;
    const t2 = (k, p) => this.plugin.t(k, p);
    const s = this.stats;
    const noteCount = s.noteCount + s.canvasCount;
    const remoteImgCount = s.remote.imageCount || s.remote.totalCount || 0;
    const totalImages = s.local.imageCount + remoteImgCount;
    const totalOtherAttachments = Math.max(0, s.local.totalCount + s.remote.totalCount - totalImages);
    const totalAllFiles = noteCount + s.local.totalCount + s.remote.totalCount;
    const rawCombinedBytes = s.local.totalBytes + s.remote.rawBytes;
    const totalCombinedBytes = Math.max(1, rawCombinedBytes);
    const localPct = rawCombinedBytes > 0 ? Math.round(s.local.totalBytes / totalCombinedBytes * 100) : 0;
    const remotePct = rawCombinedBytes > 0 ? 100 - localPct : 0;
    const cacheCov = s.remote.totalCount > 0 ? Math.round((s.remote.cachedCount || 0) / s.remote.totalCount * 100) : 0;
    const statGrid = contentEl.createDiv({ cls: "fm-health-stat-grid" });
    const addStat = (num, label, sub, color) => {
      const card = statGrid.createDiv({
        cls: "fm-health-stat-card",
        attr: {
          style: "padding: 10px 8px; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 80px;"
        }
      });
      const numEl = card.createDiv({
        cls: "fm-health-stat-num",
        text: String(num),
        attr: { style: "font-size: 20px; font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums;" }
      });
      if (color) numEl.style.color = color;
      card.createDiv({
        cls: "fm-health-stat-label",
        text: label,
        attr: { style: "font-size: 11px; font-weight: 600; color: var(--text-muted); margin-top: 3px;" }
      });
      card.createDiv({
        text: sub,
        attr: { style: "font-size: 10px; color: var(--text-faint); margin-top: 3px; font-variant-numeric: tabular-nums; white-space: nowrap;" }
      });
    };
    addStat(
      noteCount,
      t2("analyticsStatNotes"),
      t2("analyticsStatNotesSub", { md: s.noteCount, cva: s.canvasCount })
    );
    addStat(
      totalImages,
      t2("analyticsStatImages"),
      t2("analyticsStatImagesSub", { loc: s.local.imageCount, rem: remoteImgCount }),
      "var(--text-success)"
    );
    addStat(
      totalOtherAttachments,
      t2("analyticsStatOtherAttachments"),
      t2("analyticsStatOtherSub"),
      "var(--text-accent)"
    );
    addStat(
      totalAllFiles,
      t2("analyticsStatTotalFiles"),
      t2("analyticsStatTotalSub"),
      "var(--text-accent)"
    );
    const storageBox = contentEl.createDiv({ cls: "fm-section-box" });
    storageBox.createDiv({ text: t2("analyticsStorageComparison"), cls: "fm-section-title" });
    const barTrack = storageBox.createDiv({ cls: "fm-analytics-bar" });
    const barSegments = [
      { cls: "is-local", bytes: s.local.totalBytes, label: t2("analyticsBarLocal"), pct: localPct },
      { cls: "is-remote", bytes: s.remote.rawBytes, label: t2("analyticsBarRemote"), pct: remotePct }
    ].filter((seg) => seg.bytes > 0);
    for (const seg of barSegments) {
      const pct = Math.max(2, seg.bytes / totalCombinedBytes * 100);
      barTrack.createDiv({
        cls: `fm-analytics-bar-seg ${seg.cls}`,
        attr: { style: `width: ${pct.toFixed(2)}%;`, title: `${seg.label}: ${formatBytes(seg.bytes)} (${seg.pct}%)` }
      });
    }
    const summaryRow = storageBox.createDiv({
      cls: "fm-analytics-storage-grid"
    });
    const localCard = summaryRow.createDiv({
      attr: { style: "padding: 12px; border-radius: 8px; background: var(--background-primary); border: 1px solid var(--background-modifier-border);" }
    });
    localCard.createDiv({ text: t2("analyticsLocalVault"), attr: { style: "font-weight: 600; font-size: 13px;" } });
    localCard.createDiv({
      text: `${formatBytes(s.local.totalBytes)} (${localPct}%)`,
      attr: { style: "font-size: 15px; font-weight: 700; margin-top: 4px; color: var(--text-accent); font-variant-numeric: tabular-nums;" }
    });
    localCard.createDiv({
      text: t2("analyticsLocalStats", {
        imgBytes: formatBytes(s.local.imageBytes),
        othBytes: formatBytes(Math.max(0, s.local.totalBytes - s.local.imageBytes))
      }),
      attr: { style: "font-size: 11px; color: var(--text-muted); margin-top: 6px; line-height: 1.4;" }
    });
    const remoteCard = summaryRow.createDiv({
      attr: { style: "padding: 12px; border-radius: 8px; background: var(--background-primary); border: 1px solid var(--background-modifier-border);" }
    });
    remoteCard.createDiv({ text: t2("analyticsRemoteServer"), attr: { style: "font-weight: 600; font-size: 13px;" } });
    remoteCard.createDiv({
      text: `${formatBytes(s.remote.rawBytes)} (${remotePct}%)`,
      attr: { style: "font-size: 15px; font-weight: 700; margin-top: 4px; color: var(--text-success); font-variant-numeric: tabular-nums;" }
    });
    remoteCard.createDiv({
      text: t2("analyticsRemoteStats", {
        cache: formatBytes(s.remote.cacheBytes),
        locked: s.remote.lockedCount
      }),
      attr: { style: "font-size: 11px; color: var(--text-muted); margin-top: 6px; line-height: 1.4;" }
    });
    const allTop = s.topLargestAttachments || [];
    const insightsBox = contentEl.createDiv({ cls: "fm-section-box" });
    insightsBox.createDiv({ text: t2("analyticsInsightsTitle"), cls: "fm-section-title" });
    const insightsList = insightsBox.createDiv({ cls: "fm-analytics-insights" });
    const openActionModal = (ModalClass) => {
      this.close();
      openModalSafely(new ModalClass(this.app, this.plugin));
    };
    const addInsightItem = (statusKind, message, action = null) => {
      const isAction = statusKind === "action";
      const accentColor = isAction ? "var(--text-warning, #d97706)" : "var(--text-success, #079455)";
      const itemEl = insightsList.createDiv({ cls: "fm-analytics-insight-row" });
      itemEl.createSpan({
        cls: `fm-analytics-status-pill ${isAction ? "is-action" : "is-good"}`,
        text: t2(isAction ? "analyticsStatusAction" : "analyticsStatusGood")
      });
      const textSpan = itemEl.createSpan({ cls: "fm-analytics-insight-text" });
      const parts = String(message || "").split(/(\*\*[^*]+\*\*)/g);
      for (const part of parts) {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          textSpan.createEl("strong", {
            text: part.slice(2, -2),
            attr: { style: `color: ${accentColor};` }
          });
        } else if (part) {
          textSpan.createSpan({ text: part });
        }
      }
      if (action) {
        const btn = itemEl.createEl("button", {
          text: action.label,
          cls: "fm-mini-btn",
          attr: { type: "button" }
        });
        btn.onclick = action.run;
      }
    };
    const unreferencedTop = allTop.filter((item) => Array.isArray(item.referenceDocuments) && item.referenceDocuments.length === 0);
    if (unreferencedTop.length > 0) {
      const wastedBytes = unreferencedTop.reduce((sum, item) => sum + (Number(item.size) || 0), 0);
      addInsightItem(
        "action",
        t2("analyticsInsightUnreferencedTop", { count: unreferencedTop.length, size: formatBytes(wastedBytes) }),
        { label: t2("analyticsActionOrphan"), run: () => openActionModal(OrphanWizardModal) }
      );
    }
    if (s.local.totalCount > 0 && s.local.totalBytes > 0) {
      const isRemoteReady = Boolean(((_b = (_a = this.plugin) == null ? void 0 : _a.settings) == null ? void 0 : _b.enableRemoteServer) && ((_d = (_c = this.plugin) == null ? void 0 : _c.isRemoteServerReady) == null ? void 0 : _d.call(_c)));
      addInsightItem(
        "action",
        t2("analyticsInsightLocalOffload", { count: s.local.totalCount, size: formatBytes(s.local.totalBytes) }),
        isRemoteReady ? { label: t2("analyticsActionMigrate"), run: () => openActionModal(BatchMigrateWizardModal) } : null
      );
    } else if (remotePct >= 50 && s.remote.rawBytes > 0) {
      addInsightItem("good", t2("analyticsInsightStorageRemote", { pct: remotePct }));
    }
    if (s.remote.totalCount > 0) {
      addInsightItem(
        "good",
        t2("analyticsInsightCacheReady", {
          cached: s.remote.cachedCount || 0,
          total: s.remote.totalCount,
          pct: cacheCov,
          cache: formatBytes(s.remote.cacheBytes)
        })
      );
    }
    if (s.remote.lockedCount > 0) {
      addInsightItem("good", t2("analyticsInsightLockedSafe", { count: s.remote.lockedCount }));
    }
    if (unreferencedTop.length === 0 && totalImages > 1) {
      addInsightItem(
        "good",
        t2("analyticsInsightAllHealthy"),
        { label: t2("analyticsActionDuplicate"), run: () => openActionModal(DuplicateWizardModal) }
      );
    }
    if (allTop.length > 0) {
      const PAGE_SIZE = 5;
      const topBox = contentEl.createDiv({ cls: "fm-section-box" });
      const topHeaderRow = topBox.createDiv({ cls: "fm-analytics-top-header" });
      topHeaderRow.createDiv({
        text: t2("analyticsTopLargest", { count: allTop.length }),
        cls: "fm-section-title",
        attr: { style: "margin: 0;" }
      });
      let currentFilter = "all";
      let currentPage = 1;
      const filterGroup = topHeaderRow.createDiv({
        cls: "fm-gallery-mode-group fm-analytics-filter-group",
        attr: { role: "group", "aria-label": t2("analyticsTopLargest", { count: allTop.length }) }
      });
      const listEl = topBox.createDiv({ cls: "fm-file-action-list fm-analytics-files" });
      const pagerEl = topBox.createDiv({ cls: "fm-analytics-pager" });
      const renderList = () => {
        listEl.empty();
        pagerEl.empty();
        const filtered = allTop.filter((item) => {
          if (currentFilter === "local") return item.source === "local";
          if (currentFilter === "remote") return item.source === "remote";
          return true;
        });
        if (filtered.length === 0) {
          pagerEl.style.display = "none";
          listEl.createDiv({
            text: t2("analyticsFilterEmpty"),
            attr: { style: "text-align: center; padding: 18px; color: var(--text-faint); font-size: 12px;" }
          });
          return;
        }
        const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
        currentPage = Math.min(Math.max(1, currentPage), totalPages);
        const start = (currentPage - 1) * PAGE_SIZE;
        const pageItems = filtered.slice(start, start + PAGE_SIZE);
        for (const item of pageItems) {
          const { actions } = fileActionRow(listEl, item, this.plugin, {
            metadata: (parent) => {
              fileMetaItem(parent, item.source === "local" ? "hard-drive" : "cloud", t2(item.source === "local" ? "analyticsBadgeLocal" : "analyticsBadgeRemote"));
              const itemPath = item.displayPath || item.path || "";
              if (itemPath.includes("/")) fileMetadata(parent, item, { path: itemPath });
            }
          });
          const references = fileReferenceButton(actions, item, this.plugin, item.referenceDocuments, () => this.close());
          if (!item.referenceDocuments) references.update(null, true);
          const copy = actions.createEl("button", { cls: "fm-icon-button", attr: { type: "button", "aria-label": t2("analyticsClickToCopy") } });
          (0, import_obsidian30.setIcon)(copy, "copy");
          copy.onclick = async () => {
            try {
              await navigator.clipboard.writeText(item.name);
              new import_obsidian30.Notice(t2("analyticsCopiedName", { name: item.name }));
            } catch (e) {
              new import_obsidian30.Notice(item.name);
            }
          };
        }
        if (totalPages > 1) {
          pagerEl.style.display = "";
          pagerEl.createSpan({
            cls: "fm-analytics-page-info",
            text: t2("analyticsPageInfo", { page: currentPage, pages: totalPages })
          });
          const nav = pagerEl.createDiv({ cls: "fm-analytics-page-actions" });
          const prevBtn = nav.createEl("button", { text: t2("analyticsPrevPage"), cls: "fm-mini-btn", attr: { type: "button" } });
          prevBtn.disabled = currentPage <= 1;
          prevBtn.onclick = () => {
            if (currentPage > 1) {
              currentPage--;
              renderList();
            }
          };
          const nextBtn = nav.createEl("button", { text: t2("analyticsNextPage"), cls: "fm-mini-btn", attr: { type: "button" } });
          nextBtn.disabled = currentPage >= totalPages;
          nextBtn.onclick = () => {
            if (currentPage < totalPages) {
              currentPage++;
              renderList();
            }
          };
        } else {
          pagerEl.style.display = "none";
        }
      };
      const filterBtns = /* @__PURE__ */ new Map();
      const addFilterBtn = (filterKey, label) => {
        const btn = filterGroup.createEl("button", {
          text: label,
          attr: { type: "button", "aria-pressed": String(currentFilter === filterKey) }
        });
        btn.onclick = () => {
          currentFilter = filterKey;
          currentPage = 1;
          for (const [key, b] of filterBtns.entries()) {
            b.setAttribute("aria-pressed", String(key === filterKey));
          }
          renderList();
        };
        filterBtns.set(filterKey, btn);
      };
      addFilterBtn("all", `${t2("analyticsFilterAll")} (${allTop.length})`);
      const localCount = allTop.filter((i) => i.source === "local").length;
      const remoteCount = allTop.filter((i) => i.source === "remote").length;
      addFilterBtn("local", `${t2("analyticsFilterLocal")} (${localCount})`);
      addFilterBtn("remote", `${t2("analyticsFilterRemote")} (${remoteCount})`);
      renderList();
    }
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const closeBtn = btnRow.createEl("button", { text: t2(this.fromHub ? "btnCancel" : "closeBtn") });
    closeBtn.onclick = () => returnToHub(this);
    const exportBtn = btnRow.createEl("button", {
      text: t2("analyticsExportReport"),
      cls: "mod-cta"
    });
    exportBtn.onclick = async () => {
      await exportAnalyticsReportToRoot(this.plugin, s);
    };
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/modals/hub.js
var import_obsidian31 = require("obsidian");
var FileMasterHubModal = class extends FileMasterModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  onOpen(options = {}) {
    var _a, _b, _c;
    this.contentEl.empty();
    this.modalEl.addClass("fm-ui", "fm-hub-dialog");
    const home = this.contentEl.createDiv({ cls: "fm-hub-content" });
    this.navigator = new HubNavigator(this, home);
    const t2 = (key, params) => this.plugin.t(key, params);
    this.navigator.chrome.title.empty();
    const header = this.homeHeading = this.navigator.chrome.title.createDiv({ cls: "fm-hub-header" });
    (0, import_obsidian31.setIcon)(header.createSpan({ cls: "fm-hub-brand-mark", attr: { "aria-hidden": "true" } }), "zap");
    header.createEl("h2", { text: t2("hubTitle") });
    header.createSpan({ text: "v" + displayVersion(this.plugin.manifest.version), cls: "fm-hub-version" });
    const remote = Boolean(this.plugin.isRemoteServerReady());
    const hasServerConfig = Boolean(
      ((_a = this.plugin.settings) == null ? void 0 : _a.enableRemoteServer) && String(((_b = this.plugin.settings) == null ? void 0 : _b.serverUrl) || "").trim() && String(((_c = this.plugin.settings) == null ? void 0 : _c.apiToken) || "").trim()
    );
    const file = this.app.workspace.getActiveFile();
    const supported = Boolean(file && isDocFile2(this.app, file));
    const show = (modal) => this.navigator.show(modal);
    const settings = () => this.navigator.leave(async () => {
      if (!this.app.setting) throw new Error(t2("hubSettingsUnavailable"));
      await this.app.setting.open();
      await this.app.setting.openTabById(this.plugin.manifest.id);
    });
    if (remote || hasServerConfig) {
      const statusEl = remote ? header.createSpan({ cls: "fm-hub-status is-online" }) : header.createEl("button", { cls: "fm-hub-status is-offline", attr: { type: "button" } });
      statusEl.createSpan({ cls: "fm-hub-status-dot", attr: { "aria-hidden": "true" } });
      const statusTextEl = statusEl.createSpan({ text: t2(remote ? "hubStatusOnline" : "hubStatusOffline") });
      if (!remote) {
        let retryFailed = false;
        statusEl.onclick = async (event) => {
          event.preventDefault();
          if (retryFailed) {
            await settings();
            return;
          }
          if (statusEl.disabled) return;
          statusEl.disabled = true;
          statusTextEl.textContent = t2("hubStatusConnecting");
          try {
            const compat = await checkServerCompatibility(this.plugin);
            if (compat == null ? void 0 : compat.ok) {
              new import_obsidian31.Notice(getCompatibilityMessage(this.plugin, compat));
              if (this.contentEl.isConnected) this.onOpen({ skipHandshake: true });
              return;
            }
            retryFailed = true;
            if (statusEl.isConnected) {
              statusEl.disabled = false;
              statusEl.classList.remove("is-offline");
              statusEl.classList.add("is-failed");
              statusTextEl.textContent = t2("hubStatusFailedSettings");
              statusEl.title = getCompatibilityMessage(this.plugin, compat);
            }
          } catch (err) {
            retryFailed = true;
            if (statusEl.isConnected) {
              statusEl.disabled = false;
              statusEl.classList.remove("is-offline");
              statusEl.classList.add("is-failed");
              statusTextEl.textContent = t2("hubStatusFailedSettings");
              statusEl.title = err.message || String(err);
            }
          }
        };
      }
    }
    if (hasServerConfig && !(options == null ? void 0 : options.skipHandshake)) {
      checkServerCompatibility(this.plugin).then(() => {
        if (!this.contentEl.isConnected) return;
        if (Boolean(this.plugin.isRemoteServerReady()) !== remote) {
          this.onOpen({ skipHandshake: true });
        }
      }).catch(() => {
      });
    }
    const noteAction = (mode) => {
      if (!file || this.app.vault.getAbstractFileByPath(file.path) !== file) throw new Error(t2("noticeOpenMdFirst"));
      return show(new ActiveNoteActionModal(this.app, this.plugin, file, mode, { fromHub: true }));
    };
    const sections = [
      { title: supported ? "catActiveNote" : "catActiveNoteIdle", context: supported ? file.name : t2("hubNoOpenNote"), actions: [
        { icon: "upload", title: "actNoteUpTitle", disabled: !remote || !supported, run: () => noteAction("migrate") },
        { icon: "download", title: "actNoteDownTitle", disabled: !remote || !supported, run: () => noteAction("download") },
        { icon: "copy", title: "actNoteAstroTitle", disabled: !remote || !supported, run: () => copyActiveNoteForAstro(this.plugin, file) }
      ] },
      { title: "catGovernance", actions: [
        { icon: "cloud-upload", title: "actMigrateTitle", disabled: !remote, run: () => show(new BatchMigrateWizardModal(this.app, this.plugin)) },
        { icon: "link", title: "actHealthTitle", run: () => show(new HealthCheckModal(this.app, this.plugin)) },
        { icon: "files", title: "actDupTitle", run: () => show(new DuplicateWizardModal(this.app, this.plugin)) },
        { icon: "search", title: "actOrphanTitle", run: () => show(new OrphanWizardModal(this.app, this.plugin)) },
        { icon: "chart-no-axes-combined", title: "actAnalyticsTitle", run: () => show(new VaultAnalyticsModal(this.app, this.plugin)) }
      ] },
      { title: "catFiles", actions: remote ? [
        { icon: "images", title: "actRemoteGalleryTitle", run: () => show(new RemoteGalleryModal(this.app, this.plugin)) },
        { icon: "file-pen-line", title: "remoteRenameTitle", run: () => show(new RemoteRenameModal(this.app, this.plugin)) },
        { icon: "panel-right", title: "hubDockGallery", hidden: import_obsidian31.Platform.isMobile, run: () => this.navigator.leave((leaf) => this.app.workspace.revealLeaf(leaf), () => initGalleryLeaf(this.plugin, false)) }
      ] : [{ icon: "plug", title: "hubConnect", run: settings }] },
      { title: "catPreferences", actions: [
        { icon: "trash-2", title: "remoteTrashTitle", disabled: !remote, run: () => show(new RemoteTrashModal(this.app, this.plugin)) },
        { icon: "refresh-cw", title: "actRefreshCacheTitle", disabled: !remote, run: async () => {
          const res = await refreshRemoteImageCache(this.plugin);
          new import_obsidian31.Notice(t2("noticeCacheRefreshed", { count: res.refreshedUrls }));
        } },
        { icon: "settings", title: "actOpenSettingsTitle", run: settings }
      ] }
    ];
    const bind = (button, action) => {
      button.onclick = async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (this.navigator.busy || button.disabled) return;
        this.lastAction = button;
        this.currentAction = { title: t2(action.title), icon: action.icon };
        button.disabled = true;
        try {
          await action.run();
        } catch (error) {
          new import_obsidian31.Notice(error.message || String(error));
        } finally {
          if (button.isConnected) button.disabled = false;
        }
      };
    };
    let taskRefreshId = 0;
    this.refreshTasks = async () => {
      var _a2;
      const refreshId = ++taskRefreshId;
      const tasks = [];
      const isRemoteReady = Boolean(this.plugin.isRemoteServerReady());
      if (this.plugin.activeTransferController) {
        tasks.push({ icon: "loader", title: t2("hubTaskInProgress"), run: null });
      }
      try {
        if (isRemoteReady && await this.app.vault.adapter.exists(migrationCheckpointPath(this.plugin))) {
          tasks.push({ icon: "rotate-ccw", title: t2("hubTaskResumeUpload"), run: async () => {
            const opened = await resumePendingMigration(this.plugin, { open: (modal) => show(modal) });
            if (!opened) await this.refreshTasks();
          } });
        }
      } catch (e) {
      }
      try {
        if (isRemoteReady && await loadPendingRename(this.plugin)) {
          tasks.push({ icon: "file-pen-line", title: t2("hubTaskResumeRename"), run: () => show(new RemoteRenameModal(this.app, this.plugin)) });
        }
      } catch (e) {
      }
      if (refreshId !== taskRefreshId || !this.contentEl.isConnected) return;
      (_a2 = home.querySelector(".fm-hub-task-section")) == null ? void 0 : _a2.remove();
      if (!tasks.length) return;
      const group = home.createDiv({ cls: "fm-hub-section fm-hub-task-section" });
      if (home.firstChild && home.firstChild !== group) home.insertBefore(group, home.firstChild);
      const list = group.createDiv({ cls: "fm-hub-list" });
      for (const task of tasks) {
        const row = list.createEl("button", { cls: "fm-hub-card", attr: { type: "button" } });
        (0, import_obsidian31.setIcon)(row.createSpan({ cls: "fm-hub-card-icon" }), task.icon);
        const text = row.createSpan({ cls: "fm-hub-card-text" });
        text.createSpan({ text: task.title, cls: "fm-hub-card-title" });
        if (task.run) {
          row.onclick = async (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (this.navigator.busy || row.disabled) return;
            this.lastAction = row;
            this.currentAction = { title: task.title, icon: task.icon };
            row.disabled = true;
            try {
              await task.run();
            } catch (err) {
              new import_obsidian31.Notice(err.message || String(err));
            } finally {
              if (row.isConnected) row.disabled = false;
            }
          };
        } else {
          row.disabled = true;
        }
      }
    };
    this.refreshTasks();
    for (const section of sections) {
      const group = home.createDiv({ cls: "fm-hub-section" }), title = group.createDiv({ cls: "fm-hub-section-heading" });
      title.createEl("h3", { text: t2(section.title) });
      if (section.context) {
        const ctxEl = title.createSpan({ cls: `fm-hub-context${supported ? " is-active" : ""}` });
        if (supported) (0, import_obsidian31.setIcon)(ctxEl.createSpan({ cls: "fm-hub-context-icon", attr: { "aria-hidden": "true" } }), "file-text");
        ctxEl.createSpan({ text: section.context, cls: "fm-hub-context-text", ...supported ? { attr: { title: file.path } } : {} });
      }
      const list = group.createDiv({ cls: "fm-hub-list" });
      for (const action of section.actions.filter((action2) => !action2.hidden)) {
        const row = list.createEl("button", { cls: "fm-hub-card", attr: { type: "button" } });
        (0, import_obsidian31.setIcon)(row.createSpan({ cls: "fm-hub-card-icon" }), action.icon);
        const text = row.createSpan({ cls: "fm-hub-card-text" });
        text.createSpan({ text: t2(action.title), cls: "fm-hub-card-title" });
        const disabledReason = action.disabled ? t2(!remote ? "noticeRemoteNotReady" : "hubOpenNote") : "";
        if (disabledReason) text.createSpan({ text: disabledReason, cls: "fm-hub-card-hint" });
        (0, import_obsidian31.setIcon)(row.createSpan({ cls: "fm-hub-chevron" }), "chevron-right");
        row.disabled = Boolean(action.disabled);
        if (disabledReason) row.setAttribute("aria-label", `${t2(action.title)} \xB7 ${disabledReason}`);
        bind(row, action);
      }
    }
  }
  onClose() {
    var _a;
    (_a = this.navigator) == null ? void 0 : _a.dispose();
    this.contentEl.empty();
  }
};

// src/modals/incoming-file.js
var import_obsidian32 = require("obsidian");
var IncomingFileModal = class extends FileMasterModal {
  constructor(app, fileInfo, options, callback = null) {
    var _a, _b, _c, _d;
    super(app);
    this.fileInfo = fileInfo;
    this.options = options || {};
    this.callback = callback;
    this.plugin = this.options.plugin;
    const isRemote = Boolean((_b = (_a = this.plugin) == null ? void 0 : _a.isRemoteServerReady) == null ? void 0 : _b.call(_a));
    if (this.options.fixedLocation === "local") {
      this.targetLocation = "local";
    } else if (this.options.fixedLocation === "remote") {
      this.targetLocation = isRemote ? "remote" : "local";
    } else {
      const userPref = ((_d = (_c = this.plugin) == null ? void 0 : _c.settings) == null ? void 0 : _d.defaultSaveLocation) || "remote";
      this.targetLocation = !isRemote || userPref === "local" ? "local" : "remote";
    }
    this.finalFilename = `${fileInfo.defaultBaseName}.${fileInfo.ext}`;
    this.step = "input";
    this.conflict = null;
    this.conflictStrategy = null;
    this.result = null;
    this.isDone = false;
    this.isExecuting = false;
  }
  t(k, p) {
    return this.plugin ? this.plugin.t(k, p) : k;
  }
  onOpen() {
    var _a, _b;
    (_b = (_a = this.modalEl) == null ? void 0 : _a.addClass) == null ? void 0 : _b.call(_a, "fm-incoming-dialog");
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("fm-incoming-modal-dialog");
    if (this.step === "input") {
      this.renderInputStep();
    } else if (this.step === "conflict") {
      this.renderConflictStep();
    } else if (this.step === "executing") {
      this.renderExecutingStep();
    } else if (this.step === "result") {
      this.renderResultStep();
    }
  }
  renderInputStep() {
    var _a, _b, _c, _d, _e, _f;
    const { contentEl } = this;
    modalTitle(this, this.t("destTitle"), "paperclip");
    const layout = contentEl.createDiv({ cls: "fm-incoming-layout" });
    const card = layout.createDiv({ cls: "fm-gallery-card fm-incoming-card" });
    const thumbWrap = card.createDiv({ cls: "fm-gallery-thumb-wrap fm-incoming-thumb-wrap" });
    if (IMAGE_EXTS.has(this.fileInfo.ext)) {
      const img = thumbWrap.createEl("img", { cls: "fm-gallery-thumb fm-incoming-thumb-img", attr: { alt: this.finalFilename } });
      convertBufferToPreviewUrl(this.fileInfo.arrayBuffer, this.fileInfo.ext, this.plugin).then((url) => {
        if (!url) return;
        if (this.closed) {
          revokeBlobUrl(url);
          return;
        }
        revokeBlobUrl(this.previewBlobUrl);
        this.previewBlobUrl = url;
        img.src = url;
      }).catch(() => {
      });
    } else {
      const ext = this.fileInfo.ext;
      const icon = ext === "md" ? "\u{1F4DD}" : AUDIO_EXTS.has(ext) ? "\u{1F3B5}" : ["mp4", "webm", "mov", "mkv"].includes(ext) ? "\u{1F3AC}" : ext === "pdf" ? "\u{1F4C4}" : "\u{1F4E6}";
      thumbWrap.addClass("fm-gallery-placeholder");
      thumbWrap.createSpan({ text: icon, attr: { style: "font-size: 24px;" } });
    }
    const assetInfo = card.createDiv({ cls: "fm-gallery-info fm-incoming-asset-info" });
    assetInfo.createDiv({ cls: "fm-incoming-asset-name", text: this.finalFilename });
    const subMeta = assetInfo.createDiv({ cls: "fm-gallery-meta fm-incoming-sub-meta" });
    fileMetaItem(subMeta, "hard-drive", formatBytes(this.fileInfo.size));
    const formEl = layout.createDiv({ cls: "fm-incoming-form" });
    const editCol = formEl.createDiv({ cls: "fm-incoming-edit-col" });
    editCol.createEl("label", { text: this.t("destFilenameLabel"), cls: "fm-incoming-label", attr: { for: "fm-incoming-filename" } });
    const inputRow = editCol.createDiv({ cls: "fm-incoming-input-row" });
    const nameInput = inputRow.createEl("input", {
      type: "text",
      value: this.fileInfo.defaultBaseName,
      cls: "fm-incoming-name-input",
      attr: {
        id: "fm-incoming-filename",
        placeholder: this.t("destFilenameHint"),
        spellcheck: "false"
      }
    });
    inputRow.createSpan({ text: `.${this.fileInfo.ext}`, cls: "fm-incoming-ext-badge" });
    const isRemoteReady = Boolean(
      ((_b = (_a = this.plugin) == null ? void 0 : _a.settings) == null ? void 0 : _b.enableRemoteServer) && ((_d = (_c = this.plugin) == null ? void 0 : _c.isRemoteServerReady) == null ? void 0 : _d.call(_c))
    );
    const isAskMode = this.options.askLocation !== false;
    let isRemoteFallback = false;
    if (!isAskMode && this.options.fixedLocation === "local") {
      this.targetLocation = "local";
    } else if (!isAskMode && this.options.fixedLocation === "remote") {
      if (isRemoteReady) {
        this.targetLocation = "remote";
      } else {
        this.targetLocation = "local";
        isRemoteFallback = true;
      }
    } else if (!this.targetLocation) {
      const userPref = ((_f = (_e = this.plugin) == null ? void 0 : _e.settings) == null ? void 0 : _f.defaultSaveLocation) || "remote";
      this.targetLocation = !isRemoteReady || userPref === "local" ? "local" : "remote";
    }
    formEl.createDiv({
      cls: "fm-incoming-label",
      text: this.t("destDestTitle"),
      attr: { id: "fm-incoming-destination" }
    });
    const grid = formEl.createDiv({ cls: "fm-incoming-dest-grid", attr: { role: "radiogroup", "aria-labelledby": "fm-incoming-destination" } });
    const localCard = grid.createEl("button", {
      attr: { type: "button", role: "radio", "aria-checked": String(this.targetLocation === "local") },
      cls: `fm-incoming-dest-card ${this.targetLocation === "local" ? "is-selected" : ""}`
    });
    const localTitle = localCard.createDiv({ cls: "fm-incoming-dest-card-title" });
    (0, import_obsidian32.setIcon)(localTitle.createSpan({ cls: "fm-incoming-option-icon", attr: { "aria-hidden": "true" } }), "hard-drive");
    localTitle.createSpan({ text: this.t("destSaveLocal") });
    const localCheck = localCard.createSpan({ cls: "fm-incoming-dest-card-check" });
    (0, import_obsidian32.setIcon)(localCheck, "check");
    let remoteCard = null;
    let remoteCheck = null;
    if (isRemoteReady) {
      remoteCard = grid.createEl("button", {
        attr: { type: "button", role: "radio", "aria-checked": String(this.targetLocation === "remote") },
        cls: `fm-incoming-dest-card ${this.targetLocation === "remote" ? "is-selected" : ""}`
      });
      const remoteTitle = remoteCard.createDiv({ cls: "fm-incoming-dest-card-title" });
      (0, import_obsidian32.setIcon)(remoteTitle.createSpan({ cls: "fm-incoming-option-icon", attr: { "aria-hidden": "true" } }), "cloud");
      remoteTitle.createSpan({ text: this.t("destSaveRemote") });
      remoteCheck = remoteCard.createSpan({ cls: "fm-incoming-dest-card-check" });
      (0, import_obsidian32.setIcon)(remoteCheck, "check");
    }
    const updateSelection = (loc) => {
      this.targetLocation = loc;
      localCard.setAttribute("aria-checked", String(loc === "local"));
      localCard.setAttribute("tabindex", loc === "local" ? "0" : "-1");
      remoteCard == null ? void 0 : remoteCard.setAttribute("tabindex", loc === "remote" ? "0" : "-1");
      remoteCard == null ? void 0 : remoteCard.setAttribute("aria-checked", String(loc === "remote"));
      if (loc === "local") {
        localCard.addClass("is-selected");
        if (remoteCard) remoteCard.removeClass("is-selected");
      } else {
        localCard.removeClass("is-selected");
        if (remoteCard) remoteCard.addClass("is-selected");
      }
    };
    updateSelection(this.targetLocation);
    if (isAskMode) {
      localCard.onclick = () => updateSelection("local");
      if (remoteCard) {
        remoteCard.onclick = () => updateSelection("remote");
      }
      const cards = [localCard, remoteCard].filter(Boolean);
      cards.forEach((card2, index) => {
        card2.onkeydown = (event) => {
          if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === "Home" ? 0 : event.key === "End" ? cards.length - 1 : (index + (["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1) + cards.length) % cards.length;
          updateSelection(next === 0 ? "local" : "remote");
          cards[next].focus();
        };
      });
    } else {
      localCard.disabled = true;
      localCard.style.cursor = "default";
      if (remoteCard) {
        remoteCard.disabled = true;
        remoteCard.style.cursor = "default";
      }
      let hintText = "";
      if (isRemoteFallback) {
        hintText = this.t("destFixedRemoteFallbackHint");
      } else if (this.targetLocation === "local") {
        hintText = this.t("destFixedLocalHint");
      } else {
        hintText = this.t("destFixedRemoteHint");
      }
      formEl.createDiv({
        cls: "fm-incoming-fixed-hint",
        text: hintText,
        attr: { style: "font-size: 11px; color: var(--text-muted); margin-top: 6px;" }
      });
    }
    const triggerExecute = () => {
      if (this.isExecuting) return;
      this.isExecuting = true;
      const cleanBase = sanitizeCleanBaseName(nameInput.value, this.fileInfo.defaultBaseName);
      this.finalFilename = `${cleanBase}.${this.fileInfo.ext}`;
      this.step = "executing";
      this.render();
      this.runExecution();
    };
    let isComposing = false;
    let lastCompositionEndAt = 0;
    nameInput.addEventListener("compositionstart", () => {
      isComposing = true;
    });
    nameInput.addEventListener("compositionend", () => {
      isComposing = false;
      lastCompositionEndAt = Date.now();
    });
    nameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        if (e.isComposing || e.keyCode === 229 || isComposing || Date.now() - lastCompositionEndAt < 80) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        triggerExecute();
      }
    });
    contentEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        if (e.isComposing || e.keyCode === 229 || isComposing || Date.now() - lastCompositionEndAt < 80) {
          return;
        }
        const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
        if (tag === "textarea" || tag === "button" || tag === "input") return;
        e.preventDefault();
        triggerExecute();
      }
    });
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const cancelBtn = btnRow.createEl("button", { text: this.t("btnCancel") });
    cancelBtn.onclick = () => {
      this.isDone = true;
      this.close();
      if (this.callback) this.callback({ target: null });
    };
    const insertBtn = btnRow.createEl("button", { text: this.t("btnInsert") || "\u63D2\u5165", cls: "mod-cta" });
    insertBtn.onclick = () => triggerExecute();
  }
  renderConflictStep() {
    const { contentEl } = this;
    const conflict = this.conflict || {};
    modalTitle(this, this.t("uploadConflictTitle"), "alert-triangle");
    const localThumbUrl = this.previewObjectUrl || (IMAGE_EXTS.has(this.fileInfo.ext) ? (() => {
      this.previewObjectUrl = URL.createObjectURL(new Blob([this.fileInfo.arrayBuffer], { type: this.fileInfo.mimeType || "image/png" }));
      return this.previewObjectUrl;
    })() : "");
    const localPreviewItem = {
      source: "local",
      name: this.finalFilename,
      filename: this.finalFilename,
      ext: this.fileInfo.ext,
      size: this.fileInfo.size,
      rawObj: null,
      loadPreviewUrl: localThumbUrl ? async () => URL.createObjectURL(new Blob([this.fileInfo.arrayBuffer], { type: this.fileInfo.mimeType || "image/png" })) : null
    };
    const remotePreviewItem = {
      source: "remote",
      name: conflict.filename || this.finalFilename,
      filename: conflict.filename || this.finalFilename,
      ext: getExt(conflict.filename || this.finalFilename),
      size: conflict.size || 0,
      year: conflict.year,
      month: conflict.month,
      locked: Boolean(conflict.locked),
      rawObj: conflict
    };
    const compare = contentEl.createDiv({ cls: "fm-conflict-compare" });
    const renderCard = (item, label, previewUrl) => {
      const column = compare.createDiv({ cls: "fm-conflict-column" });
      column.createDiv({ cls: "fm-incoming-label", text: label });
      const card = column.createDiv({ cls: "fm-gallery-card fm-conflict-file-card" });
      const preview = card.createDiv({ cls: "fm-gallery-thumb-wrap fm-conflict-preview" });
      if (previewUrl && IMAGE_EXTS.has(item.ext)) {
        const image = preview.createEl("img", {
          cls: "fm-gallery-thumb fm-conflict-preview-img",
          attr: { src: previewUrl, alt: item.name, title: this.t("thumbEnlargeTooltip") }
        });
        image.onclick = () => new ImageLightboxModal(this.app, this.plugin, item).open();
      } else {
        preview.addClass("fm-gallery-placeholder");
        (0, import_obsidian32.setIcon)(preview.createSpan({ cls: "fm-conflict-preview-empty" }), "file");
      }
      const info = card.createDiv({ cls: "fm-gallery-info fm-conflict-file-info" });
      info.createDiv({ cls: "fm-conflict-file-name", text: item.name, attr: { title: item.name } });
      const meta = info.createDiv({ cls: "fm-gallery-meta fm-conflict-file-meta" });
      fileMetaItem(meta, "hard-drive", formatBytes(item.size));
      if (item.year && item.month) {
        meta.createSpan({ cls: "fm-meta-sep", attr: { "aria-hidden": "true" } });
        fileMetaItem(meta, "folder", `${item.year}/${item.month}`, { cls: "fm-file-location" });
      }
      if (item.locked) {
        meta.createSpan({ cls: "fm-meta-sep", attr: { "aria-hidden": "true" } });
        fileMetaItem(meta, "lock", this.t("activeNoteBtnLockOn"));
      }
    };
    renderCard(localPreviewItem, this.t("uploadConflictLocal"), localThumbUrl);
    renderCard(remotePreviewItem, this.t("uploadConflictRemote"), conflict.rawUrl);
    const activeConflict = conflict;
    const extSuffix = `.${this.fileInfo.ext}`;
    const initialBase = this.finalFilename.replace(/\.[^.]+$/, "");
    const normalizeBase = (v) => String(v || "").trim().replace(/[\s_]+/g, "_").toLowerCase();
    const resolution = contentEl.createDiv({ cls: "fm-conflict-resolution" });
    const getOptions = (targetConflict) => {
      const list = [
        {
          id: "rename",
          title: this.t("uploadConflictBtnRename"),
          desc: this.t("uploadConflictDescRename"),
          run: null
        }
      ];
      if (targetConflict.rawUrl) {
        list.push({
          id: "reuse",
          title: this.t("uploadConflictBtnUseRemote"),
          desc: this.t("uploadConflictDescUseRemote"),
          run: () => {
            const activeFile = this.options.activeFile || this.app.workspace.getActiveFile();
            const sourcePath = activeFile ? activeFile.path : "";
            this.finalizeRemoteResult(Object.assign({}, activeConflict, { reusedExisting: true }), this.options.editor, sourcePath);
            this.completeExecution();
          }
        });
      }
      {
        list.push({
          id: "replace",
          unavailable: targetConflict.code !== "NAME_CONFLICT" || targetConflict.locked,
          reason: this.t(targetConflict.locked ? "uploadConflictLockedHint" : "uploadConflictReservedHint"),
          title: this.t("uploadConflictBtnReplace"),
          desc: this.t("uploadConflictDescReplace"),
          danger: true,
          run: () => {
            if (this.isExecuting || targetConflict.locked || targetConflict.code !== "NAME_CONFLICT") return;
            this.isExecuting = true;
            this.finalFilename = targetConflict.filename || this.finalFilename;
            this.conflictTarget = targetConflict;
            this.conflictStrategy = "replace";
            this.step = "executing";
            this.render();
            this.runExecution();
          }
        });
      }
      list.push({
        id: "local",
        title: this.t("uploadConflictBtnSaveLocal"),
        desc: this.t("uploadConflictDescSaveLocal"),
        run: () => {
          if (this.isExecuting) return;
          this.isExecuting = true;
          this.targetLocation = "local";
          this.conflict = null;
          this.conflictStrategy = null;
          this.step = "executing";
          this.render();
          this.runExecution();
        }
      });
      return list;
    };
    resolution.createDiv({
      cls: "fm-incoming-label",
      text: this.t("uploadConflictActionTitle"),
      attr: { id: "fm-conflict-actions-title" }
    });
    let options = getOptions(activeConflict);
    let selectedId = options[0].id;
    const grid = resolution.createDiv({ cls: "fm-incoming-dest-grid fm-conflict-options", attr: { role: "radiogroup", "aria-labelledby": "fm-conflict-actions-title" } });
    const descHint = resolution.createDiv({
      text: options[0].desc,
      cls: "fm-conflict-option-hint",
      attr: { role: "status" }
    });
    const renameWrap = resolution.createDiv({
      cls: "fm-conflict-rename"
    });
    renameWrap.createEl("label", { cls: "fm-incoming-label", text: this.t("uploadConflictNewFilenameLabel"), attr: { for: "fm-conflict-filename" } });
    const renameRow = renameWrap.createDiv({ cls: "fm-incoming-input-row" });
    const renameInput = renameRow.createEl("input", {
      type: "text",
      value: initialBase,
      cls: "fm-incoming-name-input",
      attr: {
        id: "fm-conflict-filename",
        placeholder: this.t("destFilenameHint"),
        spellcheck: "false"
      }
    });
    renameRow.createSpan({ text: extSuffix, cls: "fm-incoming-ext-badge" });
    const renameFeedback = renameWrap.createDiv({
      cls: "fm-conflict-feedback"
    });
    const cardMap = /* @__PURE__ */ new Map();
    let checkTimer = null;
    let checkSeq = 0;
    let lastCheckedName = "";
    let lastCheckedItem = null;
    const buildTargetName = () => {
      const cleanBase = sanitizeCleanBaseName(renameInput.value, "");
      return cleanBase ? `${cleanBase}${extSuffix}` : "";
    };
    const setConfirmEnabled = (enabled) => {
      confirmBtn.disabled = !enabled;
    };
    const renderOptionCards = () => {
      grid.empty();
      cardMap.clear();
      for (const opt of options) {
        const card = grid.createDiv({
          cls: `fm-incoming-dest-card${opt.danger ? " is-danger" : ""}${opt.id === selectedId ? " is-selected" : ""}`,
          attr: { tabindex: opt.id === selectedId ? "0" : "-1", role: "radio", "aria-checked": String(opt.id === selectedId), "aria-disabled": String(Boolean(opt.unavailable)), title: opt.unavailable ? opt.reason : "" }
        });
        const titleEl = card.createDiv({ cls: "fm-incoming-dest-card-title" });
        titleEl.createSpan({ text: opt.title });
        const checkEl = card.createSpan({ cls: "fm-incoming-dest-card-check" });
        (0, import_obsidian32.setIcon)(checkEl, "check");
        card.onclick = () => {
          selectOption(opt.id);
          card.focus();
        };
        card.onkeydown = (e) => {
          var _a;
          const navigation = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
          if (navigation.includes(e.key)) {
            e.preventDefault();
            const index = options.findIndex((o) => o.id === selectedId);
            const next = e.key === "Home" ? 0 : e.key === "End" ? options.length - 1 : (index + (["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 1) + options.length) % options.length;
            selectOption(options[next].id);
            (_a = cardMap.get(options[next].id)) == null ? void 0 : _a.focus();
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            selectOption(opt.id);
          }
        };
        cardMap.set(opt.id, card);
      }
    };
    const syncConfirmState = () => {
      const opt = options.find((o) => o.id === selectedId);
      if (opt) {
        confirmBtn.textContent = opt.title;
        confirmBtn.toggleClass("mod-warning", Boolean(opt.danger));
      }
      if (selectedId !== "rename") {
        setConfirmEnabled(true);
        return;
      }
      const raw = String(renameInput.value || "").trim();
      const targetName = buildTargetName();
      const changed = Boolean(raw) && Boolean(targetName) && normalizeBase(raw) !== normalizeBase(initialBase);
      if (!changed) {
        setConfirmEnabled(false);
        return;
      }
      if (lastCheckedName === targetName && (lastCheckedItem == null ? void 0 : lastCheckedItem.status) === "conflict") {
        setConfirmEnabled(false);
        return;
      }
      setConfirmEnabled(true);
    };
    const selectOption = (id) => {
      const choice = options.find((o) => o.id === id);
      if (choice == null ? void 0 : choice.unavailable) {
        descHint.textContent = choice.reason;
        return;
      }
      selectedId = id;
      for (const [optId, el] of cardMap.entries()) {
        const isSel = optId === id;
        el.toggleClass("is-selected", isSel);
        el.setAttribute("aria-checked", String(isSel));
        el.setAttribute("tabindex", isSel ? "0" : "-1");
      }
      const opt = options.find((o) => o.id === id);
      if (opt) descHint.textContent = opt.desc;
      renameWrap.style.display = id === "rename" ? "" : "none";
      syncConfirmState();
      if (id === "rename") {
        renameInput.focus();
      }
    };
    const showRenameConflict = (targetName) => {
      renameFeedback.empty();
      renameFeedback.createSpan({ text: this.t("uploadConflictRenameExists", { name: targetName }), cls: "fm-conflict-name-error" });
      renameInput.setAttribute("aria-invalid", "true");
      syncConfirmState();
    };
    renameInput.addEventListener("input", () => {
      if (checkTimer) {
        clearTimeout(checkTimer);
        checkTimer = null;
      }
      const raw = String(renameInput.value || "").trim();
      const targetName = buildTargetName();
      const changed = Boolean(raw) && Boolean(targetName) && normalizeBase(raw) !== normalizeBase(initialBase);
      renameFeedback.empty();
      renameInput.setAttribute("aria-invalid", "false");
      if (!changed) {
        lastCheckedName = "";
        lastCheckedItem = null;
        syncConfirmState();
        return;
      }
      if (lastCheckedName === targetName && (lastCheckedItem == null ? void 0 : lastCheckedItem.status) === "conflict") {
        showRenameConflict(targetName);
        return;
      }
      syncConfirmState();
      const seq = ++checkSeq;
      checkTimer = setTimeout(async () => {
        if (this.closed || seq !== checkSeq) return;
        renameFeedback.empty();
        renameFeedback.createSpan({
          text: this.t("uploadConflictChecking"),
          attr: { style: "color: var(--text-muted);" }
        });
        const results = await checkUploadConflicts(this.plugin, [{ filename: targetName }]);
        if (this.closed || seq !== checkSeq || buildTargetName() !== targetName) return;
        const item = results[0] || { status: "unavailable" };
        lastCheckedName = targetName;
        lastCheckedItem = item;
        if (item.status === "conflict" && item.conflict) {
          showRenameConflict(targetName);
        } else if (item.status === "ok" || item.status === "instant") {
          renameFeedback.empty();
          renameFeedback.createSpan({
            text: this.t("uploadConflictRenameAvailable"),
            attr: { style: "color: var(--text-success, #16a34a);" }
          });
          syncConfirmState();
        } else {
          renameFeedback.empty();
          renameFeedback.createSpan({
            text: this.t("uploadConflictCheckUnavailable"),
            attr: { style: "color: var(--text-muted);" }
          });
          syncConfirmState();
        }
      }, 220);
    });
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const cancelBtn = btnRow.createEl("button", { text: this.t("btnCancel") });
    cancelBtn.onclick = () => {
      if (checkTimer) clearTimeout(checkTimer);
      this.isDone = true;
      this.close();
      if (this.callback) this.callback({ target: null });
    };
    const confirmBtn = btnRow.createEl("button", { cls: "mod-cta", text: this.t("btnConfirm") || "Confirm" });
    confirmBtn.onclick = async () => {
      if (selectedId !== "rename") {
        const opt = options.find((o) => o.id === selectedId);
        if (opt && !opt.unavailable && opt.run) opt.run();
        return;
      }
      const targetName = buildTargetName();
      if (!targetName || confirmBtn.disabled) return;
      if (lastCheckedName !== targetName) {
        setConfirmEnabled(false);
        renameFeedback.empty();
        renameFeedback.createSpan({
          text: this.t("uploadConflictChecking"),
          attr: { style: "color: var(--text-muted);" }
        });
        const results = await checkUploadConflicts(this.plugin, [{ filename: targetName }]);
        if (this.closed) return;
        if (selectedId !== "rename" || buildTargetName() !== targetName) {
          syncConfirmState();
          return;
        }
        const item = results[0] || { status: "unavailable" };
        lastCheckedName = targetName;
        lastCheckedItem = item;
        if (item.status === "conflict" && item.conflict) {
          showRenameConflict(targetName);
          renameInput.focus();
          renameInput.select();
          return;
        }
      }
      if (this.isExecuting) return;
      this.finalFilename = targetName;
      this.conflict = null;
      this.conflictStrategy = null;
      this.isExecuting = true;
      this.step = "executing";
      this.render();
      this.runExecution();
    };
    renderOptionCards();
    syncConfirmState();
  }
  finalizeRemoteResult(res, editor, sourcePath) {
    var _a, _b;
    this.finalFilename = res.filename || this.finalFilename;
    const useOpt = this.plugin.settings.insertOptimizedLinkOnUpload && res.optimizationEnabled !== false && res.category === "image" && res.pubUrl;
    let finalMarkdown = useOpt ? `![](${res.pubUrl})` : res.markdown || `[${this.finalFilename}](${res.rawUrl})`;
    if (IMAGE_EXTS.has(this.fileInfo.ext) && !finalMarkdown.startsWith("!")) {
      finalMarkdown = `!${finalMarkdown}`;
    }
    let inserted = false;
    let insertionWarning = null;
    if (editor || this.options.insertionTarget) {
      const insertResult = insertLinkAtTarget(this.plugin, finalMarkdown, this.options.insertionTarget);
      inserted = insertResult.inserted;
      insertionWarning = insertResult.reason || null;
    }
    this.result = {
      success: true,
      target: "remote",
      res,
      finalMarkdown,
      isInstant: !!res.isInstant,
      reusedExisting: !!res.reusedExisting,
      inserted,
      insertionWarning
    };
    (_b = (_a = this.plugin) == null ? void 0 : _a.logOperation) == null ? void 0 : _b.call(_a, "INFO", "UPLOAD_REMOTE", `${res.reusedExisting ? "Selected server version" : res.isInstant ? "Reused identical remote content" : "Uploaded attachment to server"}: ${this.finalFilename}`, {
      remotePath: `${res.year}/${res.month}/${res.filename}`,
      isInstant: !!res.isInstant,
      reusedExisting: !!res.reusedExisting,
      size: this.fileInfo.size,
      note: sourcePath || null
    });
  }
  completeExecution() {
    var _a, _b, _c, _d;
    if (this.callback) {
      this.callback({ target: this.targetLocation, finalFilename: this.finalFilename, result: this.result });
    }
    if (((_a = this.result) == null ? void 0 : _a.success) && ((_b = this.result) == null ? void 0 : _b.inserted)) {
      const noticeMsg = this.result.target === "remote" ? this.plugin ? this.plugin.t("noticeUploadedRemote", { name: this.finalFilename }) : `\u5DF2\u4E0A\u4F20\u5230\u670D\u52A1\u5668\u5E76\u63D2\u5165\u94FE\u63A5\uFF1A${this.finalFilename}` : this.t("destInsertSuccess");
      new import_obsidian32.Notice(noticeMsg);
      this.isDone = true;
      this.close();
      return;
    }
    if ((_c = this.result) == null ? void 0 : _c.success) {
      if (this.result.insertionWarning) {
        new import_obsidian32.Notice(this.result.insertionWarning);
        this.step = "result";
        this.render();
        return;
      }
      new import_obsidian32.Notice(this.t("destInsertSuccess"));
      this.isDone = true;
      this.close();
      return;
    }
    new import_obsidian32.Notice(`\u274C ${((_d = this.result) == null ? void 0 : _d.error) || "Insert failed"}`);
    this.isDone = true;
    this.close();
  }
  renderExecutingStep() {
    const { contentEl } = this;
    modalTitle(this, this.t("destProcessingTitle"));
    const infoBox = contentEl.createDiv({ cls: "fm-section-box", attr: { style: "margin-bottom: 14px;" } });
    infoBox.createDiv({
      text: `\u{1F4C4} ${this.finalFilename}  (${formatBytes(this.fileInfo.size)})`,
      attr: { style: "font-weight: 600; margin-bottom: 10px;" }
    });
    const progressWrap = infoBox.createDiv({ cls: "fm-progress-wrap" });
    this.progressBar = progressWrap.createDiv({ cls: "fm-progress-bar", attr: { style: "width: 15%;" } });
    this.statusLabel = infoBox.createDiv({
      text: this.targetLocation === "remote" ? this.t("destProbeChecking") : this.t("destSavingLocal"),
      attr: { style: "font-size: 12px; color: var(--text-accent); margin-top: 8px;" }
    });
  }
  async runExecution() {
    var _a, _b, _c, _d;
    try {
      const activeFile = this.options.activeFile || this.app.workspace.getActiveFile();
      const editor = this.options.editor;
      const sourcePath = activeFile ? activeFile.path : "";
      if (this.targetLocation === "local") {
        if (this.progressBar) this.progressBar.style.width = "40%";
        if (this.statusLabel) this.statusLabel.setText(this.t("destSavingLocal"));
        const localPath = await this.app.fileManager.getAvailablePathForAttachment(
          this.finalFilename,
          sourcePath
        );
        if (this.progressBar) this.progressBar.style.width = "75%";
        const createdFile = await this.app.vault.createBinary(localPath, this.fileInfo.arrayBuffer);
        let mdLink = this.app.fileManager.generateMarkdownLink(createdFile, sourcePath);
        if (IMAGE_EXTS.has(this.fileInfo.ext) && !mdLink.startsWith("!")) {
          mdLink = `!${mdLink}`;
        }
        let inserted = false;
        let insertionWarning = null;
        if (editor || this.options.insertionTarget) {
          const insertResult = insertLinkAtTarget(this.plugin, mdLink, this.options.insertionTarget);
          inserted = insertResult.inserted;
          insertionWarning = insertResult.reason || null;
        }
        if (this.progressBar) this.progressBar.style.width = "100%";
        this.result = {
          success: true,
          target: "local",
          localPath: createdFile.path,
          mdLink,
          inserted,
          insertionWarning
        };
        (_b = (_a = this.plugin) == null ? void 0 : _a.logOperation) == null ? void 0 : _b.call(_a, "INFO", "SAVE_LOCAL", `Saved attachment to vault: ${createdFile.path}`, {
          size: this.fileInfo.size,
          note: sourcePath || null
        });
      } else {
        if (this.progressBar) this.progressBar.style.width = "25%";
        if (this.statusLabel) this.statusLabel.setText(this.t("destProbeChecking"));
        const sha256 = this.fileInfo.sha256 || await computeSha256Hex(this.fileInfo.arrayBuffer);
        let res = null;
        const probed = this.conflictStrategy === "replace" ? null : await this.plugin.probeRemoteSha256(sha256);
        if (probed && probed.exists) {
          res = Object.assign({}, probed, { isInstant: true });
          if (this.progressBar) this.progressBar.style.width = "100%";
          if (this.statusLabel) this.statusLabel.setText(this.t("destInstantBadge"));
        } else {
          if (this.progressBar) this.progressBar.style.width = "55%";
          if (this.statusLabel) this.statusLabel.setText(this.t("destUploadingRemote"));
          const uploadOpts = { skipProbe: true, conflictStrategy: this.conflictStrategy || void 0 };
          if (this.conflictStrategy === "replace" && this.conflictTarget) {
            uploadOpts.conflictTargetYear = this.conflictTarget.year || "";
            uploadOpts.conflictTargetMonth = this.conflictTarget.month || "";
            uploadOpts.conflictTargetFilename = this.conflictTarget.filename || "";
            uploadOpts.conflictTargetSha256 = this.conflictTarget.sha256 || "";
          }
          res = await this.plugin.uploadBufferToServer(
            this.fileInfo.arrayBuffer,
            this.finalFilename,
            this.fileInfo.mimeType || "application/octet-stream",
            uploadOpts
          );
          if (this.progressBar) this.progressBar.style.width = "100%";
        }
        this.finalizeRemoteResult(res, editor, sourcePath);
        if (this.conflictStrategy === "replace" && res) {
          refreshRemoteImageCache(this.plugin, [res.rawUrl, res.pubUrl].filter(Boolean)).catch(() => {
          });
        }
      }
    } catch (err) {
      this.isExecuting = false;
      if ((err == null ? void 0 : err.status) === 409 && (err == null ? void 0 : err.conflict)) {
        this.conflict = err.conflict;
        this.step = "conflict";
        this.render();
        return;
      }
      this.result = {
        success: false,
        error: err.message || String(err)
      };
      (_d = (_c = this.plugin) == null ? void 0 : _c.logOperation) == null ? void 0 : _d.call(_c, "ERROR", "SAVE_ATTACHMENT", `Failed to process attachment "${this.finalFilename}": ${this.result.error}`, {
        target: this.targetLocation,
        size: this.fileInfo.size
      });
    }
    this.completeExecution();
  }
  renderResultStep() {
    var _a, _b;
    const { contentEl } = this;
    modalTitle(this, this.t("destResultTitle"));
    if (!this.result.success) {
      const errBanner = contentEl.createDiv({ cls: "fm-result-banner fm-result-banner-error" });
      errBanner.createDiv({
        cls: "fm-result-banner-title",
        text: this.t("destProcessingError", { err: formatFriendlyError(this, this.result.error) })
      });
      const btnRow2 = contentEl.createDiv({ cls: "fm-btn-row" });
      const closeBtn = btnRow2.createEl("button", { text: this.t("destBtnDone"), cls: "mod-cta" });
      closeBtn.onclick = () => {
        this.isDone = true;
        this.close();
      };
      return;
    }
    if (this.result.target === "remote") {
      const isInstant = this.result.isInstant;
      const banner = contentEl.createDiv({
        cls: `fm-result-banner ${isInstant ? "fm-result-banner-instant" : "fm-result-banner-success"}`
      });
      banner.createDiv({
        cls: "fm-result-banner-title",
        text: this.result.reusedExisting ? this.t("uploadReusedBadge") : isInstant ? this.t("destInstantBadge") : this.t("destSuccessBadge")
      });
      if (this.result.reusedExisting) banner.createDiv({ cls: "fm-result-banner-desc", text: this.t("uploadReusedDesc") });
      if (isInstant) banner.createDiv({ cls: "fm-result-banner-desc", text: this.t("destInstantDesc") });
      const detailsBox = contentEl.createDiv({ cls: "fm-section-box" });
      detailsBox.createDiv({
        text: `\u{1F4C4} ${this.finalFilename}  |  ${formatBytes(this.result.reusedExisting ? this.result.res.size : this.fileInfo.size)}`,
        attr: { style: "font-weight: 600; margin-bottom: 12px; color: var(--text-normal);" }
      });
      const addCopyRow = (label, val) => {
        if (!val) return;
        detailsBox.createDiv({ cls: "fm-copy-row-label", text: label });
        const row = detailsBox.createDiv({ cls: "fm-copy-row" });
        row.createEl("input", { type: "text", value: val, attr: { readonly: true } });
        const copyBtn = row.createEl("button", { text: this.t("destBtnCopy"), cls: "fm-mini-btn" });
        copyBtn.onclick = async () => {
          await navigator.clipboard.writeText(val);
          copyBtn.setText(this.t("destBtnCopied"));
          setTimeout(() => {
            if (copyBtn && copyBtn.isConnected) copyBtn.setText(this.t("destBtnCopy"));
          }, 1800);
        };
      };
      addCopyRow(this.t("destLabelRawUrl"), (_a = this.result.res) == null ? void 0 : _a.rawUrl);
      if ((_b = this.result.res) == null ? void 0 : _b.pubUrl) {
        addCopyRow(this.t("destLabelPubUrl"), this.result.res.pubUrl);
      }
      addCopyRow(this.t("destLabelMarkdown"), this.result.finalMarkdown);
      if (this.result.inserted) {
        detailsBox.createDiv({
          cls: "fm-result-inserted-tip",
          text: this.t("destInsertedNotice")
        });
      }
    } else {
      const banner = contentEl.createDiv({ cls: "fm-result-banner fm-result-banner-local" });
      banner.createDiv({ cls: "fm-result-banner-title", text: this.t("destLocalBadge") });
      const detailsBox = contentEl.createDiv({ cls: "fm-section-box" });
      detailsBox.createDiv({
        text: `\u{1F4C4} ${this.finalFilename}  |  ${formatBytes(this.result.reusedExisting ? this.result.res.size : this.fileInfo.size)}`,
        attr: { style: "font-weight: 600; margin-bottom: 12px; color: var(--text-normal);" }
      });
      const addCopyRow = (label, val) => {
        if (!val) return;
        detailsBox.createDiv({ cls: "fm-copy-row-label", text: label });
        const row = detailsBox.createDiv({ cls: "fm-copy-row" });
        row.createEl("input", { type: "text", value: val, attr: { readonly: true } });
        const copyBtn = row.createEl("button", { text: this.t("destBtnCopy"), cls: "fm-mini-btn" });
        copyBtn.onclick = async () => {
          await navigator.clipboard.writeText(val);
          copyBtn.setText(this.t("destBtnCopied"));
          setTimeout(() => {
            if (copyBtn && copyBtn.isConnected) copyBtn.setText(this.t("destBtnCopy"));
          }, 1800);
        };
      };
      addCopyRow(this.t("destLabelLocalPath"), this.result.localPath);
      addCopyRow(this.t("destLabelMarkdown"), this.result.mdLink);
      if (this.result.inserted) {
        detailsBox.createDiv({
          cls: "fm-result-inserted-tip",
          text: this.t("destInsertedNotice")
        });
      }
    }
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row" });
    const doneBtn = btnRow.createEl("button", { text: this.t("destBtnDone"), cls: "mod-cta" });
    doneBtn.onclick = () => {
      this.isDone = true;
      this.close();
    };
  }
  onClose() {
    this.closed = true;
    revokeBlobUrl(this.previewBlobUrl);
    revokeBlobUrl(this.previewObjectUrl);
    this.previewBlobUrl = null;
    this.previewObjectUrl = null;
    if (!this.isDone && this.callback) {
      this.callback({ target: null });
    }
    this.contentEl.empty();
  }
};

// src/modals/operation-log.js
var import_obsidian33 = require("obsidian");
var OperationLogModal = class extends FileMasterModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.filterMode = "all";
    this.searchQuery = "";
  }
  t(k, p) {
    return this.plugin ? this.plugin.t(k, p) : k;
  }
  async onOpen() {
    if (this.plugin) {
      await loadOperationLogs(this.plugin);
    }
    this.render();
  }
  render() {
    var _a;
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("fm-wizard-modal");
    modalTitle(this, this.t("opLogTitle"));
    contentEl.createDiv({
      text: this.t("opLogPathHint", { path: (this.plugin == null ? void 0 : getLogFilePath(this.plugin)) || ".obsidian/plugins/file-master/operation.log" }),
      attr: { style: "font-size: 12px; color: var(--text-muted); margin-bottom: 12px;" }
    });
    const allLogs = Array.isArray((_a = this.plugin) == null ? void 0 : _a.operationLogs) ? [...this.plugin.operationLogs].reverse() : [];
    const errCount = allLogs.filter((e) => e.level === "ERROR" || e.level === "WARN").length;
    const filterRow = contentEl.createDiv({
      attr: { style: "display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px; flex-wrap:wrap;" }
    });
    const chipBox = filterRow.createDiv({ attr: { style: "display:flex; gap:6px;" } });
    const allBtn = chipBox.createEl("button", {
      text: `${this.t("opLogFilterAll")} (${allLogs.length})`,
      cls: this.filterMode === "all" ? "mod-cta" : ""
    });
    allBtn.onclick = () => {
      this.filterMode = "all";
      this.render();
    };
    const errBtn = chipBox.createEl("button", {
      text: `${this.t("opLogFilterErrors")} (${errCount})`,
      cls: this.filterMode === "errors" ? "mod-cta" : ""
    });
    errBtn.onclick = () => {
      this.filterMode = "errors";
      this.render();
    };
    const searchInput = filterRow.createEl("input", {
      type: "search",
      placeholder: this.t("opLogSearchPlaceholder"),
      value: this.searchQuery,
      attr: { style: "padding: 4px 10px; border-radius: 6px; border: 1px solid var(--background-modifier-border); min-width: 190px;" }
    });
    const listEl = contentEl.createDiv({
      cls: "fm-scroll-list",
      attr: { style: "max-height: 360px;" }
    });
    searchInput.oninput = (e) => {
      this.searchQuery = e.target.value.toLowerCase();
      this.renderLogList(listEl, allLogs);
    };
    this.renderLogList(listEl, allLogs);
    const btnRow = contentEl.createDiv({ cls: "fm-btn-row", attr: { style: "justify-content: space-between; flex-wrap: wrap; gap: 8px;" } });
    const leftBtns = btnRow.createDiv({ attr: { style: "display: flex; gap: 8px; flex-wrap: wrap;" } });
    const copyBtn = leftBtns.createEl("button", { text: this.t("opLogCopyAll"), cls: "mod-cta" });
    copyBtn.onclick = async () => {
      const text = (this.plugin == null ? void 0 : formatLogsForExport(this.plugin)) || "";
      await navigator.clipboard.writeText(text);
      new import_obsidian33.Notice(this.t("opLogCopiedNotice"));
    };
    const exportBtn = leftBtns.createEl("button", { text: this.t("opLogExportFile") });
    exportBtn.onclick = () => {
      const text = (this.plugin == null ? void 0 : formatLogsForExport(this.plugin)) || "";
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const now = /* @__PURE__ */ new Date();
      const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
      a.href = url;
      a.download = `file-master-debug-${dateStr}.log`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2e3);
    };
    const clearBtn = leftBtns.createEl("button", { text: this.t("opLogClear") });
    clearBtn.onclick = async () => {
      if (this.plugin) {
        await clearOperationLogs(this.plugin);
      }
      new import_obsidian33.Notice(this.t("opLogClearedNotice"));
      this.render();
    };
    const closeBtn = btnRow.createEl("button", { text: this.t("closeBtn") });
    closeBtn.onclick = () => this.close();
  }
  renderLogList(listEl, allLogs) {
    listEl.empty();
    let filtered = allLogs;
    if (this.filterMode === "errors") {
      filtered = filtered.filter((e) => e.level === "ERROR" || e.level === "WARN");
    }
    if (this.searchQuery) {
      filtered = filtered.filter((e) => {
        const hay = `${e.ts || ""} ${e.level || ""} ${e.action || ""} ${e.summary || ""} ${e.details ? JSON.stringify(e.details) : ""}`.toLowerCase();
        return hay.includes(this.searchQuery);
      });
    }
    if (filtered.length === 0) {
      listEl.createDiv({
        cls: "fm-section-box",
        text: this.t("opLogEmpty"),
        attr: { style: "text-align: center; padding: 28px 16px; color: var(--text-muted);" }
      });
      return;
    }
    for (const entry of filtered) {
      const row = listEl.createDiv({ cls: "fm-list-item" });
      const col = row.createDiv({
        attr: { style: "display:flex; flex-direction:column; gap:4px; flex:1; overflow:hidden;" }
      });
      const topRow = col.createDiv({
        attr: { style: "display:flex; align-items:center; gap:6px; flex-wrap:wrap;" }
      });
      let levelCls = "fm-tag-info";
      if (entry.level === "ERROR") levelCls = "fm-tag-error";
      else if (entry.level === "WARN") levelCls = "fm-tag-warning";
      topRow.createSpan({ text: entry.level || "INFO", cls: `fm-tag ${levelCls}` });
      if (entry.action) {
        topRow.createEl("code", { text: entry.action, attr: { style: "font-size: 11px;" } });
      }
      topRow.createSpan({
        text: entry.ts || "",
        attr: { style: "font-size: 11px; color: var(--text-muted); margin-left: auto;" }
      });
      col.createDiv({
        text: entry.summary || "",
        attr: { style: "font-size: 12px; font-weight: 500; word-break: break-word;" }
      });
      if (entry.details && Object.keys(entry.details).length > 0) {
        col.createDiv({
          text: JSON.stringify(entry.details),
          cls: "fm-health-context-quote",
          attr: { style: "font-family: var(--font-monospace); font-size: 11px; word-break: break-all;" }
        });
      }
    }
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/settings-tab.js
var import_obsidian34 = require("obsidian");
var FileMasterSettingTab = class extends import_obsidian34.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  createNativeHeading(containerEl, label, emoji = "", badge = null) {
    var _a;
    const heading = new import_obsidian34.Setting(containerEl).setName(label);
    if (typeof heading.setHeading === "function") heading.setHeading();
    heading.settingEl.addClass("setting-item-heading", "fm-settings-heading-row", "wm-settings-heading");
    (_a = heading.descEl) == null ? void 0 : _a.remove();
    if (emoji) {
      const iconEl = heading.nameEl.createSpan({ cls: "fm-settings-heading-icon", text: emoji, attr: { "aria-hidden": "true" } });
      heading.nameEl.prepend(iconEl);
    }
    if (badge) {
      heading.nameEl.createSpan({
        cls: `fm-settings-status-pill ${badge.cls}`.trim(),
        text: badge.text
      });
    }
    return heading;
  }
  addSettingEmoji(setting, emoji) {
    var _a;
    if (!emoji || !(setting == null ? void 0 : setting.nameEl)) return setting;
    (_a = setting.settingEl) == null ? void 0 : _a.addClass("fm-settings-has-icon");
    const iconEl = setting.nameEl.createSpan({ cls: "fm-settings-item-icon", text: emoji, attr: { "aria-hidden": "true" } });
    setting.nameEl.prepend(iconEl);
    return setting;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("fm-settings", "wm-plugin-settings");
    const addSection = (titleKey, emoji, renderFn) => {
      const section = containerEl.createDiv({ cls: "fm-settings-nav-section" });
      this.createNativeHeading(section, this.plugin.t(titleKey), emoji);
      const card = section.createDiv({ cls: "fm-settings-section wm-settings-group" });
      renderFn(card);
      return section;
    };
    addSection("tabServer", "\u{1F6F0}\uFE0F", (card) => this.renderServerSettings(card));
    addSection("uploadGroupCapture", "\u{1F4E5}", (card) => this.renderCaptureSettings(card));
    addSection("uploadGroupLinks", "\u{1F517}", (card) => this.renderLinkSettings(card));
    addSection("uploadGroupNaming", "\u270F\uFE0F", (card) => this.renderNamingSettings(card));
    addSection("tabGeneral", "\u{1F3A8}", (card) => this.renderGeneralSettings(card));
    addSection("tabExemptions", "\u{1F6E1}\uFE0F", (card) => this.renderExemptionsSettings(card));
    addSection("settingsToolsGroup", "\u{1FA84}", (card) => this.renderToolsSettings(card));
    this.renderCompactAbout(containerEl);
  }
  renderToolsSettings(containerEl) {
    const tools = [
      ["hub", "openHubName", "openHubDesc", "\u{1F9F0}"],
      ["logs", "opLogTitle", "opLogDesc", "\u{1F4DD}"]
    ];
    for (const [page, label, descKey, emoji] of tools) {
      const setting = this.addSettingEmoji(new import_obsidian34.Setting(containerEl).setName(this.plugin.t(label)), emoji);
      if (typeof setting.setDesc === "function") setting.setDesc(this.plugin.t(descKey));
      const row = setting.settingEl;
      row.addClass("fm-settings-nav-item", "fm-settings-action-item", "mod-action", "wm-settings-nav");
      const chevron = setting.controlEl.createSpan({ cls: "wm-settings-chevron", attr: { "aria-hidden": "true" } });
      (0, import_obsidian34.setIcon)(chevron, "chevron-right");
      row.setAttribute("role", "button");
      row.setAttribute("tabindex", "0");
      const open = () => {
        if (page === "hub") {
          openModalSafely(new FileMasterHubModal(this.app, this.plugin));
          return;
        }
        openModalSafely(new OperationLogModal(this.app, this.plugin));
      };
      row.onclick = open;
      row.onkeydown = (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      };
    }
  }
  renderCompactAbout(containerEl) {
    var _a;
    const manifest = this.plugin.manifest || {};
    const version = displayVersion(manifest.version || "0.1.1");
    const author = manifest.author || "weichen-ink";
    const authorUrl = manifest.authorUrl || "https://github.com/weichen-ink";
    const repoUrl = "https://github.com/weichen-ink/file-master";
    const section = containerEl.createDiv({ cls: "fm-settings-nav-section" });
    this.createNativeHeading(section, this.plugin.t("settingsInfoGroup"), "\u{1F3F7}\uFE0F");
    const footer = section.createDiv({ cls: "fm-settings-about-footer" });
    const header = footer.createDiv({ cls: "fm-settings-about-header" });
    const titleRow = header.createDiv({ cls: "fm-settings-about-title-row" });
    const title = titleRow.createDiv({ cls: "fm-settings-about-title" });
    title.createSpan({ text: "File Master" });
    title.createSpan({ cls: "fm-settings-about-sparkle", text: "\u2728", attr: { "aria-hidden": "true" } });
    header.createDiv({ cls: "fm-settings-about-desc", text: this.plugin.t("aboutDesc") });
    const meta = footer.createDiv({ cls: "fm-settings-about-grid" });
    const addRow = (label, buildValue) => {
      const item = meta.createDiv({ cls: "fm-settings-about-item" });
      const colon = /[\u4e00-\u9fff]/.test(label) ? "\uFF1A" : ":";
      item.createSpan({ cls: "fm-settings-about-label", text: `${label}${colon}` });
      const value = item.createSpan({ cls: "fm-settings-about-value" });
      buildValue(value);
    };
    const serverVer = (_a = this.plugin.lastServerCompatStatus) == null ? void 0 : _a.serverVersion;
    const serverVerText = !this.plugin.settings.enableRemoteServer ? this.plugin.t("serverStatusOff") : serverVer ? `v${displayVersion(serverVer)}` : this.plugin.t("aboutServerOffline");
    addRow(this.plugin.t("aboutPluginVersion"), (el) => {
      el.createSpan({ text: `v${version}` });
    });
    addRow(this.plugin.t("aboutServerVersion"), (el) => {
      el.createSpan({ text: serverVerText });
    });
    addRow(this.plugin.t("aboutAuthor"), (el) => {
      el.createEl("a", { text: author, href: authorUrl, attr: { target: "_blank", rel: "noopener noreferrer" } });
    });
    addRow(this.plugin.t("aboutRepo"), (el) => {
      el.createEl("a", { text: "GitHub", href: repoUrl, attr: { target: "_blank", rel: "noopener noreferrer" } });
    });
    addRow(this.plugin.t("aboutLicense"), (el) => {
      el.createSpan({ text: "MIT" });
    });
    addRow(this.plugin.t("aboutFeedback"), (el) => {
      el.createEl("a", { text: this.plugin.t("aboutChangelog"), href: `${repoUrl}/blob/main/CHANGELOG.md`, attr: { target: "_blank", rel: "noopener noreferrer" } });
      el.createSpan({ cls: "fm-settings-about-sep", text: "/" });
      el.createEl("a", { text: "Issues", href: `${repoUrl}/issues`, attr: { target: "_blank", rel: "noopener noreferrer" } });
    });
  }
  renderGeneralSettings(containerEl) {
    this.addSettingEmoji(
      new import_obsidian34.Setting(containerEl).setName(this.plugin.t("langName")).setDesc(this.plugin.t("langDesc")).addDropdown(
        (drop) => drop.addOption("auto", this.plugin.t("langAuto")).addOption("zh", "\u7B80\u4F53\u4E2D\u6587").addOption("en", "English").setValue(this.plugin.settings.language || "auto").onChange(async (value) => {
          this.plugin.settings.language = value;
          await this.plugin.saveSettings();
          onLanguageChange(this.plugin);
          this.display();
        })
      ),
      "\u{1F30D}"
    );
    this.addSettingEmoji(
      new import_obsidian34.Setting(containerEl).setName(this.plugin.t("sidebarBtnName")).setDesc(this.plugin.t("sidebarBtnDesc")).addToggle(
        (toggle) => toggle.setValue(this.plugin.settings.enableSidebarButton !== false).onChange(async (value) => {
          this.plugin.settings.enableSidebarButton = value;
          await this.plugin.saveSettings();
          updateSidebarRibbonButton(this.plugin);
        })
      ),
      "\u{1F4CC}"
    );
  }
  renderServerSettings(containerEl) {
    this.addSettingEmoji(
      new import_obsidian34.Setting(containerEl).setName(this.plugin.t("enableRemoteServerName")).setDesc(this.plugin.t("enableRemoteServerDesc")).addToggle(
        (toggle) => toggle.setValue(Boolean(this.plugin.settings.enableRemoteServer)).onChange(async (value) => {
          this.plugin.settings.enableRemoteServer = value;
          if (!value) {
            this.plugin.settings.serverVerified = false;
            this.plugin.lastServerCompatStatus = null;
          }
          await this.plugin.saveSettings();
          this.display();
        })
      ),
      "\u{1F50C}"
    );
    if (!this.plugin.settings.enableRemoteServer) {
      const hint = containerEl.createDiv({ cls: "fm-settings-hint" });
      hint.setText(this.plugin.t("serverDisabledHint"));
      return;
    }
    this.addSettingEmoji(
      new import_obsidian34.Setting(containerEl).setName(this.plugin.t("serverUrlName")).setDesc(this.plugin.t("serverUrlDesc")).addText(
        (text) => text.setPlaceholder("https://files.example.com").setValue(this.plugin.settings.serverUrl).onChange(async (value) => {
          this.plugin.settings.serverUrl = value.trim();
          this.plugin.settings.serverVerified = false;
          this.plugin.lastServerCompatStatus = null;
          updateHttpWarning(this.plugin.settings.serverUrl);
          updateStatusBox(null);
          await this.plugin.saveSettings();
        })
      ),
      "\u{1F310}"
    );
    const httpWarningEl = containerEl.createDiv({ cls: "fm-settings-hint fm-settings-http-warning" });
    const isNonLocalPlainHttp = (rawUrl) => {
      try {
        const parsed = new URL(String(rawUrl || "").trim());
        if (parsed.protocol !== "http:") return false;
        const host = parsed.hostname.toLowerCase();
        return host !== "localhost" && host !== "127.0.0.1" && host !== "[::1]" && host !== "::1";
      } catch (e) {
        return false;
      }
    };
    const updateHttpWarning = (rawUrl) => {
      const show = isNonLocalPlainHttp(rawUrl);
      httpWarningEl.style.display = show ? "" : "none";
      httpWarningEl.textContent = show ? this.plugin.t("insecureHttpHint") : "";
    };
    updateHttpWarning(this.plugin.settings.serverUrl);
    let statusBox;
    const updateStatusBox = (compat) => {
      if (!statusBox) return;
      statusBox.dataset.status = !compat ? this.plugin.settings.serverVerified ? "success" : "pending" : compat.ok ? "success" : compat.status === "server_outdated" ? "pending" : "error";
      statusBox.textContent = getCompatibilityMessage(this.plugin, compat);
    };
    let tokenInput;
    const tokenSetting = new import_obsidian34.Setting(containerEl);
    tokenSetting.settingEl.addClass("wm-settings-inline-control");
    this.addSettingEmoji(
      tokenSetting.setName(this.plugin.t("apiTokenName")).setDesc(this.plugin.t("apiTokenDesc")).addText((text) => {
        tokenInput = text.inputEl;
        tokenInput.type = "password";
        text.setPlaceholder("API token").setValue(this.plugin.settings.apiToken).onChange(async (value) => {
          this.plugin.settings.apiToken = value.trim();
          this.plugin.settings.serverVerified = false;
          this.plugin.lastServerCompatStatus = null;
          updateStatusBox(null);
          await this.plugin.saveSettings();
        });
      }).addExtraButton((btn) => btn.setIcon("eye").setTooltip(this.plugin.t("showToken")).onClick(() => {
        const hidden = tokenInput.type === "password";
        tokenInput.type = hidden ? "text" : "password";
        btn.setIcon(hidden ? "eye-off" : "eye");
        btn.setTooltip(this.plugin.t(hidden ? "hideToken" : "showToken"));
      })),
      "\u{1F511}"
    );
    const connectionRow = containerEl.createDiv({ cls: "fm-settings-connection-row" });
    statusBox = connectionRow.createDiv({ cls: "fm-server-compat-banner" });
    updateStatusBox(this.plugin.lastServerCompatStatus);
    const button = connectionRow.createEl("button", {
      text: this.plugin.t("btnTestConn"),
      attr: { type: "button" }
    });
    button.onclick = async () => {
      button.disabled = true;
      button.setText(this.plugin.t("compatStatusChecking"));
      statusBox.dataset.status = "pending";
      statusBox.setText(this.plugin.t("compatStatusChecking"));
      let compat;
      try {
        compat = await checkServerCompatibility(this.plugin);
        updateStatusBox(compat);
        new import_obsidian34.Notice(getCompatibilityMessage(this.plugin, compat));
      } finally {
        button.disabled = false;
        button.setText(this.plugin.t("btnTestConn"));
      }
      if (compat) this.display();
    };
  }
  renderCaptureSettings(captureCard) {
    this.addSettingEmoji(
      new import_obsidian34.Setting(captureCard).setName(this.plugin.t("clipboardMonitorName")).setDesc(this.plugin.t("clipboardMonitorDesc")).addToggle(
        (toggle) => toggle.setValue(this.plugin.settings.enableClipboardMonitor !== false).onChange(async (value) => {
          this.plugin.settings.enableClipboardMonitor = value;
          await this.plugin.saveSettings();
        })
      ),
      "\u{1F4CB}"
    );
    this.addSettingEmoji(
      new import_obsidian34.Setting(captureCard).setName(this.plugin.t("saveLocationName")).setDesc(this.plugin.t("saveLocationDesc")).addDropdown(
        (drop) => drop.addOption("ask", this.plugin.t("optSaveAsk")).addOption("remote", this.plugin.t("optSaveRemote")).addOption("local", this.plugin.t("optSaveLocal")).setValue(this.plugin.settings.saveLocationMode).onChange(async (value) => {
          this.plugin.settings.saveLocationMode = value;
          await this.plugin.saveSettings();
        })
      ),
      "\u{1F4CD}"
    );
    this.addSettingEmoji(
      new import_obsidian34.Setting(captureCard).setName(this.plugin.t("defaultSaveLocationName")).setDesc(this.plugin.t("defaultSaveLocationDesc")).addDropdown(
        (drop) => drop.addOption("remote", this.plugin.t("destSaveRemote")).addOption("local", this.plugin.t("destSaveLocal")).setValue(this.plugin.settings.defaultSaveLocation || "remote").onChange(async (value) => {
          this.plugin.settings.defaultSaveLocation = value;
          await this.plugin.saveSettings();
        })
      ),
      "\u{1F4BE}"
    );
  }
  renderLinkSettings(linksCard) {
    this.addSettingEmoji(
      new import_obsidian34.Setting(linksCard).setName(this.plugin.t("insertOptimizedName")).setDesc(this.plugin.t("insertOptimizedDesc")).addToggle(
        (toggle) => toggle.setValue(this.plugin.settings.insertOptimizedLinkOnUpload).onChange(async (value) => {
          this.plugin.settings.insertOptimizedLinkOnUpload = value;
          await this.plugin.saveSettings();
        })
      ),
      "\u26A1"
    );
    this.addSettingEmoji(
      new import_obsidian34.Setting(linksCard).setName(this.plugin.t("galleryDefaultLinkName")).setDesc(this.plugin.t("galleryDefaultLinkDesc")).addDropdown((drop) => {
        const store = galleryStore(this.plugin);
        drop.addOption("raw", this.plugin.t("galleryModeRaw")).addOption("webp", this.plugin.t("galleryModeWebp")).setValue(store.state.insertMode).onChange(async (value) => {
          try {
            await store.setInsertMode(value);
          } catch (error) {
            drop.setValue(store.state.insertMode);
            new import_obsidian34.Notice(error.message);
          }
        });
      }),
      "\u{1F5BC}\uFE0F"
    );
    this.addSettingEmoji(
      new import_obsidian34.Setting(linksCard).setName(this.plugin.t("uploadNonImageName")).setDesc(this.plugin.t("uploadNonImageDesc")).addToggle(
        (toggle) => toggle.setValue(this.plugin.settings.uploadNonImageAttachments !== false).onChange(async (value) => {
          this.plugin.settings.uploadNonImageAttachments = value;
          await this.plugin.saveSettings();
        })
      ),
      "\u{1F4CE}"
    );
  }
  renderNamingSettings(namingCard) {
    let patternSetting = null;
    this.addSettingEmoji(
      new import_obsidian34.Setting(namingCard).setName(this.plugin.t("namingStrategyName")).setDesc(this.plugin.t("namingStrategyDesc")).addDropdown(
        (drop) => drop.addOption("keep", this.plugin.t("optNamingKeep")).addOption("rule", this.plugin.t("optNamingRule")).setValue(this.plugin.settings.namingMode || "keep").onChange(async (value) => {
          this.plugin.settings.namingMode = value;
          await this.plugin.saveSettings();
          if (patternSetting && patternSetting.settingEl) {
            patternSetting.settingEl.style.display = value === "rule" ? "" : "none";
          }
        })
      ),
      "\u{1F3F7}\uFE0F"
    );
    patternSetting = this.addSettingEmoji(
      new import_obsidian34.Setting(namingCard).setName(this.plugin.t("namingPatternName")).setDesc(this.plugin.t("namingPatternDesc")).addText(
        (text) => text.setPlaceholder("{note}_{date}_{rand:4}").setValue(this.plugin.settings.namingPattern || "{note}_{date}_{rand:4}").onChange(async (value) => {
          this.plugin.settings.namingPattern = value.trim() || "{note}_{date}_{rand:4}";
          await this.plugin.saveSettings();
        })
      ),
      "\u{1F9E9}"
    );
    if (patternSetting.settingEl) {
      patternSetting.settingEl.style.display = this.plugin.settings.namingMode === "rule" ? "" : "none";
    }
  }
  renderExemptionsSettings(containerEl) {
    this.addSettingEmoji(
      new import_obsidian34.Setting(containerEl).setName(this.plugin.t("excludedFoldersName")).setDesc(this.plugin.t("excludedFoldersDesc")).addText(
        (text) => text.setPlaceholder("").setValue(this.plugin.settings.excludedLocalFolders).onChange(async (value) => {
          this.plugin.settings.excludedLocalFolders = value;
          await this.plugin.saveSettings();
        })
      ),
      "\u{1F4C1}"
    );
    this.addSettingEmoji(
      new import_obsidian34.Setting(containerEl).setName(this.plugin.t("excludeLockedRemoteName")).setDesc(this.plugin.t("excludeLockedRemoteDesc")).addToggle(
        (toggle) => toggle.setValue(this.plugin.settings.excludeLockedRemoteFiles).onChange(async (value) => {
          this.plugin.settings.excludeLockedRemoteFiles = value;
          await this.plugin.saveSettings();
        })
      ),
      "\u{1F512}"
    );
  }
};

// src/plugin/lifecycle.js
var import_obsidian35 = require("obsidian");
registerPluginModals({
  ActiveNoteActionModal,
  BatchMigrateWizardModal,
  ConfirmActionModal,
  DuplicateWizardModal,
  FileMasterHubModal,
  HealthCheckModal,
  ImageLightboxModal,
  IncomingFileModal,
  NoteRefsModal,
  OperationLogModal,
  OrphanWizardModal,
  RemoteGalleryModal,
  VaultAnalyticsModal
});
async function onload(plugin) {
  var _a;
  plugin.isUnloading = false;
  await plugin.loadSettings();
  (_a = plugin.registerHoverLinkSource) == null ? void 0 : _a.call(plugin, "file-master", { display: "File Master", defaultMod: false });
  plugin.operationLogs = [];
  await loadOperationLogs(plugin);
  plugin.heicPreviewCache = /* @__PURE__ */ new Map();
  plugin.sidebarRibbonEl = null;
  plugin.lastServerCompatStatus = null;
  plugin.lastActiveMarkdownView = null;
  plugin.referenceRevision = 0;
  for (const event of ["create", "modify", "delete", "rename"]) {
    plugin.registerEvent(plugin.app.vault.on(event, (file, oldPath) => {
      trackRenameReferenceChange(plugin, file, oldPath);
      if (isScannableDocFile(plugin, file)) plugin.referenceRevision++;
    }));
  }
  updateSidebarRibbonButton(plugin);
  plugin.registerView(
    VIEW_TYPE_REMOTE_GALLERY,
    (leaf) => new RemoteGalleryView(leaf, plugin)
  );
  plugin.registerEvent(plugin.app.workspace.on("layout-change", () => reconcileGalleryLeaves(plugin)));
  plugin.registerEvent(
    plugin.app.workspace.on("active-leaf-change", (leaf) => {
      if ((leaf == null ? void 0 : leaf.view) instanceof import_obsidian35.MarkdownView) {
        plugin.lastActiveMarkdownView = leaf.view;
      }
    })
  );
  plugin.registerEvent(
    plugin.app.workspace.on("file-open", () => {
      const mdView = plugin.app.workspace.getActiveViewOfType(import_obsidian35.MarkdownView);
      if (mdView) {
        plugin.lastActiveMarkdownView = mdView;
      }
    })
  );
  plugin.app.workspace.onLayoutReady(() => {
    if (plugin.isUnloading) return;
    const activeMd = plugin.app.workspace.getActiveViewOfType(import_obsidian35.MarkdownView);
    if (activeMd) {
      plugin.lastActiveMarkdownView = activeMd;
    }
    reconcileGalleryLeaves(plugin);
  });
  plugin.compatCheckTimer = setTimeout(() => {
    plugin.compatCheckTimer = null;
    if (!plugin.isUnloading) {
      checkServerCompatibility(plugin).catch(() => {
      });
    }
  }, 1200);
  plugin.registerEvent(
    plugin.app.workspace.on("editor-paste", async (evt, editor, info) => {
      var _a2;
      if (!plugin.settings.enableClipboardMonitor) return;
      const files = (_a2 = evt.clipboardData) == null ? void 0 : _a2.files;
      if (!files || files.length === 0) return;
      const targetFiles = filterAllowedFiles(plugin.settings, files);
      if (targetFiles.length === 0) return;
      evt.preventDefault();
      const insertionTarget = captureEditorTarget(plugin, { editor, info });
      for (const f of targetFiles) {
        await handleIncomingBrowserFile(plugin, f, editor, { insertionTarget });
      }
    })
  );
  plugin.registerEvent(
    plugin.app.workspace.on("editor-drop", async (evt, editor, info) => {
      var _a2;
      if (!plugin.settings.enableClipboardMonitor) return;
      const files = (_a2 = evt.dataTransfer) == null ? void 0 : _a2.files;
      if (!files || files.length === 0) return;
      const targetFiles = filterAllowedFiles(plugin.settings, files);
      if (targetFiles.length === 0) return;
      evt.preventDefault();
      const insertionTarget = captureEditorTarget(plugin, { editor, evt, info });
      for (const f of targetFiles) {
        await handleIncomingBrowserFile(plugin, f, editor, { insertionTarget });
      }
    })
  );
  setupHeicInlinePreviewObserver(plugin);
  registerContextMenus(plugin);
  registerPluginCommands(plugin);
  plugin.addSettingTab(new FileMasterSettingTab(plugin.app, plugin));
  console.log("[FileMaster] Plugin loaded successfully");
}
function registerPluginCommands(plugin) {
  plugin.pluginCommandDefs = [
    {
      id: "resume-pending-upload",
      nameKey: "cmdResumeUpload",
      requiresRemote: true,
      callback: () => resumePendingMigration(plugin).catch((err) => new import_obsidian35.Notice(err.message))
    },
    {
      id: "open-control-center",
      nameKey: "cmdOpenHub",
      callback: () => openModalSafely(new FileMasterHubModal(plugin.app, plugin))
    },
    {
      id: "open-health-check-wizard",
      nameKey: "cmdScanHealth",
      callback: () => openModalSafely(new HealthCheckModal(plugin.app, plugin))
    },
    {
      id: "open-orphan-wizard",
      nameKey: "cmdScanOrphan",
      callback: () => openModalSafely(new OrphanWizardModal(plugin.app, plugin))
    },
    {
      id: "open-duplicate-wizard",
      nameKey: "cmdScanDuplicate",
      callback: () => openModalSafely(new DuplicateWizardModal(plugin.app, plugin))
    },
    {
      id: "open-remote-gallery",
      nameKey: "cmdRemoteGallery",
      requiresRemote: true,
      callback: () => openModalSafely(new RemoteGalleryModal(plugin.app, plugin))
    },
    {
      id: "open-remote-gallery-view",
      nameKey: "cmdRemoteGalleryView",
      requiresRemote: true,
      callback: () => activateGalleryView(plugin)
    },
    {
      id: "open-batch-migrate-wizard",
      nameKey: "cmdBatchMigrate",
      requiresRemote: true,
      callback: () => openModalSafely(new BatchMigrateWizardModal(plugin.app, plugin))
    },
    {
      id: "open-vault-analytics-dashboard",
      nameKey: "cmdVaultAnalytics",
      callback: () => openModalSafely(new VaultAnalyticsModal(plugin.app, plugin))
    },
    {
      id: "migrate-current-note-attachments",
      nameKey: "cmdMigrateActiveNote",
      requiresRemote: true,
      callback: () => migrateActiveNoteAttachments(plugin)
    },
    {
      id: "download-current-note-remote-attachments",
      nameKey: "cmdDownloadActiveNote",
      requiresRemote: true,
      callback: () => downloadActiveNoteRemoteAttachments(plugin)
    },
    {
      id: "copy-note-with-astro-pub-links",
      nameKey: "cmdCopyAstroLinks",
      requiresRemote: true,
      callback: () => copyActiveNoteForAstro(plugin)
    },
    {
      id: "open-operation-logs",
      nameKey: "cmdOpenOpLogs",
      callback: () => openModalSafely(new OperationLogModal(plugin.app, plugin))
    }
  ];
  for (const cmd of plugin.pluginCommandDefs) {
    plugin.addCommand({
      id: cmd.id,
      name: plugin.t(cmd.nameKey),
      checkCallback: (checking) => {
        if (cmd.requiresRemote && !plugin.isRemoteServerReady()) {
          return false;
        }
        if (checking) return true;
        cmd.callback();
      }
    });
  }
}
function onunload(plugin) {
  var _a, _b;
  plugin.isUnloading = true;
  if (plugin.compatCheckTimer) {
    clearTimeout(plugin.compatCheckTimer);
    plugin.compatCheckTimer = null;
  }
  if (plugin.heicScanTimer) {
    clearTimeout(plugin.heicScanTimer);
    plugin.heicScanTimer = null;
  }
  clearHeicPreviewCache(plugin);
  (_a = plugin.activeTransferController) == null ? void 0 : _a.abort();
  (_b = plugin.galleryStore) == null ? void 0 : _b.clear();
  if (plugin.sidebarRibbonEl) {
    plugin.sidebarRibbonEl.remove();
    plugin.sidebarRibbonEl = null;
  }
  if (plugin.heicObserver) {
    plugin.heicObserver.disconnect();
    plugin.heicObserver = null;
  }
}
async function activateGalleryView(plugin) {
  if (!plugin.isRemoteServerReady()) {
    new import_obsidian35.Notice(plugin.t("remoteServerRequiredNotice"));
    return;
  }
  if (import_obsidian35.Platform.isMobile) return openModalSafely(new RemoteGalleryModal(plugin.app, plugin));
  return initGalleryLeaf(plugin, true);
}

// src/plugin/link-rewrite.js
function rewriteCanvasDocument(content, removeItem, keepItem, resolveCtx, rewriteMarkdownFragment) {
  var _a;
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch (e) {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.nodes)) {
    return null;
  }
  const indentMatch = content.match(/^\{\r?\n([ \t]+)/);
  const indent = indentMatch ? indentMatch[1] : void 0;
  let mutatedStructurally = false;
  let textNodeChanged = false;
  const remoteUrls = removeItem.source === "remote" && removeItem.rawObj ? [.../* @__PURE__ */ new Set([removeItem.rawObj.rawUrl, removeItem.rawObj.pubUrl, ...removeItem.rawObj.referenceUrls || []])].filter(Boolean) : [];
  const remoteUrlMatcher = remoteUrls.length ? createUrlRewriter(remoteUrls.map((from) => ({ from, to: "@@fm-canvas-match@@" }))) : null;
  for (const node of parsed.nodes) {
    if (!node || typeof node !== "object") continue;
    if (node.type === "file" && typeof node.file === "string" && removeItem.source === "local") {
      const identity = resolveVaultLinkIdentity(node.file, resolveCtx);
      if (matchesVaultTargetIdentity(identity, removeItem)) {
        if (keepItem.source === "local") {
          node.file = keepItem.displayPath;
          mutatedStructurally = true;
        } else if ((_a = keepItem.rawObj) == null ? void 0 : _a.rawUrl) {
          const baseUrl = String(keepItem.rawObj.rawUrl).replace(/ /g, "%20");
          node.type = "link";
          node.url = appendUrlFragment(baseUrl, node.subpath || "");
          delete node.file;
          delete node.subpath;
          mutatedStructurally = true;
        }
      }
    } else if (node.type === "link" && typeof node.url === "string" && removeItem.source === "remote") {
      const { rawTarget, fragment } = splitLinkTargetAndSuffix(node.url);
      const matched = remoteUrlMatcher ? remoteUrlMatcher(rawTarget) : { count: 0, text: "" };
      if (keepItem.source === "local" && matched.count === 1 && matched.text === "@@fm-canvas-match@@") {
        node.type = "file";
        node.file = keepItem.displayPath;
        if (fragment) {
          node.subpath = decodeValidPercentRuns(fragment);
        } else {
          delete node.subpath;
        }
        delete node.url;
        mutatedStructurally = true;
      } else if (keepItem.source === "remote") {
        const nextUrl = rewriteMarkdownFragment(node.url);
        if (nextUrl !== node.url) {
          node.url = nextUrl;
          textNodeChanged = true;
        }
      }
    } else if (node.type === "text" && typeof node.text === "string") {
      const nextText = rewriteMarkdownFragment(node.text);
      if (nextText !== node.text) {
        node.text = nextText;
        textNodeChanged = true;
      }
    }
  }
  if (!mutatedStructurally && !textNodeChanged) {
    return content;
  }
  return JSON.stringify(parsed, null, indent);
}
function rewriteContentLinks(plugin, content, removeItem, keepItem, docPathOrContext = "") {
  var _a, _b, _c, _d, _e;
  if (typeof content !== "string" || !content) return content;
  const docPath = typeof docPathOrContext === "string" ? docPathOrContext : (docPathOrContext == null ? void 0 : docPathOrContext.docPath) || "";
  const customResolve = typeof docPathOrContext === "object" && typeof (docPathOrContext == null ? void 0 : docPathOrContext.resolveLink) === "function" ? docPathOrContext.resolveLink : null;
  const resolveLink = (ref) => {
    var _a2, _b2;
    if (customResolve) return customResolve(ref);
    if ((_b2 = (_a2 = plugin == null ? void 0 : plugin.app) == null ? void 0 : _a2.metadataCache) == null ? void 0 : _b2.getFirstLinkpathDest) {
      const tfile = plugin.app.metadataCache.getFirstLinkpathDest(ref, docPath || "");
      return tfile ? tfile.path : null;
    }
    return null;
  };
  const hasActiveResolver = Boolean(
    customResolve || ((_b = (_a = plugin == null ? void 0 : plugin.app) == null ? void 0 : _a.metadataCache) == null ? void 0 : _b.getFirstLinkpathDest) && docPath
  );
  const vaultFiles = (_e = (_d = (_c = plugin == null ? void 0 : plugin.app) == null ? void 0 : _c.vault) == null ? void 0 : _d.getFiles) == null ? void 0 : _e.call(_d);
  const knownPaths = Array.isArray(vaultFiles) && vaultFiles.length > 0 ? new Set(vaultFiles.map((f) => String(f.path || "").toLowerCase())) : null;
  const resolveCtx = {
    docPath,
    knownPaths,
    resolveLink: hasActiveResolver ? resolveLink : null,
    allowExtensionlessMd: true,
    allowDocPathlessFallback: !docPath && !hasActiveResolver
  };
  const rewriteMarkdownCore = (fragment) => {
    var _a2;
    if (!fragment) return fragment;
    if (removeItem.source === "local") {
      const rewriteIfMatched = (link) => {
        const identity = resolveVaultLinkIdentity(link.rawTarget, {
          ...resolveCtx,
          linkKind: link.kind
        });
        if (!matchesVaultTargetIdentity(identity, removeItem)) return link.whole;
        return formatRewrittenLink(link, keepItem, { docPath, knownPaths });
      };
      return replaceMarkdownAndWikiLinks(fragment, {
        onWikiLink: rewriteIfMatched,
        onMarkdownLink: rewriteIfMatched
      });
    }
    const r = removeItem.rawObj;
    const urls = [.../* @__PURE__ */ new Set([r.rawUrl, r.pubUrl, ...r.referenceUrls || []])].filter(Boolean);
    const serverUrl = (plugin == null ? void 0 : plugin.settings) ? ((_a2 = plugin.getCleanServerUrl) == null ? void 0 : _a2.call(plugin)) || "" : "";
    if (keepItem.source === "remote") {
      const mappings = urls.map((from) => ({
        from,
        to: from === r.pubUrl ? keepItem.rawObj.pubUrl || keepItem.rawObj.rawUrl : keepItem.rawObj.rawUrl
      }));
      return createUrlRewriter(mappings, serverUrl)(fragment).text;
    }
    const match2 = createUrlRewriter(urls.map((from) => ({ from, to: "@@fm-reference@@" })), serverUrl);
    return replaceMarkdownAndWikiLinks(fragment, {
      onMarkdownLink(link) {
        const matched = match2(link.rawTarget);
        if (matched.count === 1 && matched.text === "@@fm-reference@@") {
          return formatRewrittenLink(link, keepItem, { docPath, knownPaths });
        }
        return link.whole;
      }
    });
  };
  if (docPath && docPath.toLowerCase().endsWith(".canvas") && !(removeItem.source === "remote" && keepItem.source === "remote")) {
    const canvasRewritten = rewriteCanvasDocument(
      content,
      removeItem,
      keepItem,
      resolveCtx,
      (frag) => protectMarkdownCodeSegments(frag, rewriteMarkdownCore)
    );
    if (canvasRewritten !== null) {
      return canvasRewritten;
    }
  }
  const isDocExcalidraw = docPath && (docPath.endsWith(".excalidraw.md") || docPath.endsWith(".excalidraw")) || !docPath && /(^##\s+Embedded [Ff]iles\s*?\r?\n)/m.test(content) || typeof isExcalidrawContent === "function" && isExcalidrawContent(content);
  let excalSection = null;
  let preSection = content;
  let postSection = "";
  const sectionRegex = /(^##\s+Embedded [Ff]iles\s*?\r?\n)([\s\S]*?)(?=(?:\r?\n## |\r?\n%%|\r?\n# |$))/m;
  const match = isDocExcalidraw ? sectionRegex.exec(content) : null;
  if (match) {
    if (typeof rewriteExcalidrawEmbeddedFiles === "function") {
      excalSection = rewriteExcalidrawEmbeddedFiles(match[0], removeItem, keepItem, {
        docPath,
        knownPaths,
        resolveLink: hasActiveResolver ? resolveLink : null
      });
    } else {
      excalSection = match[0];
    }
    preSection = content.slice(0, match.index);
    postSection = content.slice(match.index + match[0].length);
  }
  const rewrittenPre = protectMarkdownCodeSegments(preSection, rewriteMarkdownCore);
  const rewrittenPost = protectMarkdownCodeSegments(postSection, rewriteMarkdownCore);
  if (match && excalSection !== null) {
    return rewrittenPre + excalSection + rewrittenPost;
  }
  return rewrittenPre;
}

// src/plugin.js
var FileMasterPlugin = class extends import_obsidian36.Plugin {
  downloadSingleRemoteItemToLocal(remoteMatch, options = {}) {
    return downloadSingleRemoteItemToLocal(this, remoteMatch, options);
  }
  executeDownloadNoteDirect(activeFile, onProgress = null, options = {}) {
    return executeDownloadNoteDirect(this, activeFile, onProgress, options);
  }
  executeBatchMigrateSafely(selectedItems, options, onProgress, onDone) {
    return executeBatchMigrateSafely(this, selectedItems, options, onProgress, onDone);
  }
  executeMigrateNoteDirect(activeFile, onProgress = null, options = {}) {
    return executeMigrateNoteDirect(this, activeFile, onProgress, options);
  }
  onload() {
    return onload(this);
  }
  onunload() {
    return onunload(this);
  }
  rewriteContentLinks(content, removeItem, keepItem, docPathOrContext = "") {
    return rewriteContentLinks(this, content, removeItem, keepItem, docPathOrContext);
  }
  t(key, params = {}) {
    return t(this, key, params);
  }
  isRemoteServerReady() {
    return isRemoteServerReady(this.settings);
  }
  logOperation(level, action, summary, details = null) {
    return logOperation(this, level, action, summary, details);
  }
  getCleanServerUrl() {
    return getCleanServerUrl(this.settings);
  }
  probeRemoteSha256(sha256) {
    return probeRemoteSha256(this, sha256);
  }
  uploadBufferToServer(arrayBuffer, filename, mimeType = "application/octet-stream", options = {}) {
    return uploadBufferToServer(this, arrayBuffer, filename, mimeType, options);
  }
  checkUploadConflicts(items) {
    return checkUploadConflicts(this, items);
  }
  toggleRemoteFileLock(year, month, filename, locked = true) {
    return toggleRemoteFileLock(this, year, month, filename, locked);
  }
  fetchRemoteTrash() {
    return fetchRemoteTrash(this);
  }
  fetchRemoteTrashPreviewUrl(id, options) {
    return fetchRemoteTrashPreviewUrl(this, id, options);
  }
  permanentlyDeleteRemoteTrash(id) {
    return permanentlyDeleteRemoteTrash(this, id);
  }
  restoreRemoteTrash(id) {
    return restoreRemoteTrash(this, id);
  }
  restoreRemoteTrashBatch(ids) {
    return restoreRemoteTrashBatch(this, ids);
  }
  deleteRemoteTrashBatch(ids) {
    return deleteRemoteTrashBatch(this, ids);
  }
  emptyRemoteTrash(fallbackIds = []) {
    return emptyRemoteTrash(this, fallbackIds);
  }
  fetchRemoteFileList(options) {
    return fetchRemoteFileList(this, options);
  }
  fetchRemoteFilePage(options) {
    return fetchRemoteFilePage(this, options);
  }
  deleteRemoteFile(year, month, filename, expectedSha256) {
    return deleteRemoteFile(this, year, month, filename, expectedSha256);
  }
  buildVaultReferenceSnapshot(scanCtx = {}) {
    return buildVaultReferenceSnapshot(this, scanCtx);
  }
  isReferenceSnapshotCurrent(snapshot) {
    return isReferenceSnapshotCurrent(this, snapshot);
  }
  writeOrUpdateRootReport(reportPath, content) {
    return writeOrUpdateRootReport(this, reportPath, content);
  }
  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    if (!["keep", "rule"].includes(this.settings.namingMode)) {
      this.settings.namingMode = "keep";
    }
    if (!["raw", "webp"].includes(this.settings.galleryInsertFormat)) {
      this.settings.galleryInsertFormat = this.settings.insertOptimizedLinkOnUpload ? "webp" : "raw";
    }
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
};
FileMasterPlugin.scanNoteContentForBrokenLinks = scanNoteContentForBrokenLinks;
FileMasterPlugin.computeVaultStatsFromEntries = computeVaultStatsFromEntries;
FileMasterPlugin.isReportFile = isReportFile;
FileMasterPlugin.translateUi = translateUi;
FileMasterPlugin.HealthCheckModal = HealthCheckModal;
FileMasterPlugin.VaultAnalyticsModal = VaultAnalyticsModal;
var plugin_default = FileMasterPlugin;

// src/main.js
module.exports = plugin_default;
