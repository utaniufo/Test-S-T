import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Stores design templates as JSON files in /templates, so they survive a browser
 * reset and can be shared through git. Local only: published builds get a
 * read-only copy through the virtual module below.
 */
const endpoint = "/.show-tell/templates";
const virtualId = "virtual:show-tell-templates";
const maxBytes = 1024 * 1024;

/** Uploaded pictures live in /images, named by content, and templates refer to them by name. */
const imageEndpoint = "/show-tell-images";
const maxImageBytes = 20 * 1024 * 1024;
const imageTypes = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
};
const imageName = /^[a-f0-9]{20}\.(png|jpg|webp|gif|avif|svg)$/;
const idPattern = /^[a-z0-9][a-z0-9-]{0,80}$/;
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
const loopback = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

async function readTemplates(directory) {
  const names = await fs.readdir(directory).catch(() => []);
  const templates = [];
  for (const name of names.sort()) {
    const id = name.replace(/\.json$/, "");
    if (!name.endsWith(".json") || !idPattern.test(id)) continue;
    try {
      const template = JSON.parse(await fs.readFile(path.join(directory, name), "utf8"));
      templates.push({ ...template, id });
    } catch (error) {
      console.warn(`[templates] Skipped ${name}: ${error.message}`);
    }
  }
  return templates;
}

async function readBytes(request, limit, message) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw fail(message, 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readBody(request) {
  const bytes = await readBytes(request, maxBytes, "This template is too large to save.");
  try {
    return JSON.parse(bytes.toString("utf8"));
  } catch {
    throw fail("The template could not be read.");
  }
}

function validate(input) {
  const { name, width, height, durationSeconds, values } = input ?? {};
  const isSize = (value) => Number.isFinite(value) && value > 0 && value <= 20000;
  if (typeof name !== "string" || !name.trim()) throw fail("Give the template a name.");
  if (!isSize(width) || !isSize(height)) throw fail("The template has no valid size.");
  if (!values || typeof values !== "object" || Array.isArray(values)) throw fail("The template has no settings.");
  return {
    name: name.trim().slice(0, 80),
    width,
    height,
    durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : 6,
    values,
  };
}

function send(response, status, value) {
  response.statusCode = status;
  response.setHeader("content-type", "application/json; charset=utf-8");
  response.setHeader("cache-control", "no-store");
  response.end(JSON.stringify(value));
}

function assertLocal(request) {
  const origin = new URL(`http://${request.headers.host}`);
  if (!loopback.has(request.socket.remoteAddress) || !localHosts.has(origin.hostname)) {
    throw fail("This only works on the computer the app runs on.", 403);
  }
  return origin.origin;
}

function createImageMiddleware(directory) {
  return async (request, response, next) => {
    const url = (request.url ?? "").split("?", 1)[0];
    if (url !== imageEndpoint && !url.startsWith(`${imageEndpoint}/`)) return next();
    try {
      const origin = assertLocal(request);
      if (request.method === "GET") {
        const name = url.slice(imageEndpoint.length + 1);
        if (!imageName.test(name)) throw fail("Unknown image.", 404);
        const bytes = await fs.readFile(path.join(directory, name)).catch(() => null);
        if (!bytes) throw fail("Unknown image.", 404);
        const extension = name.split(".")[1];
        response.setHeader("content-type", Object.keys(imageTypes).find((type) => imageTypes[type] === extension));
        response.setHeader("x-content-type-options", "nosniff");
        // An SVG opened on its own must not be able to run scripts here.
        response.setHeader("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
        response.setHeader("cache-control", "private, max-age=31536000, immutable");
        return response.end(bytes);
      }
      const extension = imageTypes[request.headers["content-type"]];
      if (request.method !== "POST" || url !== imageEndpoint) throw fail("Unsupported request.", 405);
      if (request.headers.origin !== origin) throw fail("Images must be added from the app itself.", 403);
      if (!extension) throw fail("Use a PNG, JPG, SVG, WebP, GIF or AVIF image.", 415);
      const bytes = await readBytes(request, maxImageBytes, "This image is over 20 MB. Use a smaller one.");
      const name = `${createHash("sha256").update(bytes).digest("hex").slice(0, 20)}.${extension}`;
      await fs.mkdir(directory, { recursive: true });
      await fs.writeFile(path.join(directory, name), bytes);
      return send(response, 200, { name });
    } catch (error) {
      return send(response, error.status ?? 500, { error: error.message });
    }
  };
}

function createMiddleware(directory) {
  return async (request, response, next) => {
    const url = (request.url ?? "").split("?", 1)[0];
    if (url !== endpoint && !url.startsWith(`${endpoint}/`)) return next();
    try {
      const origin = assertLocal(request);
      if (request.method === "GET") {
        return send(response, 200, { templates: await readTemplates(directory) });
      }
      // Other websites must not be able to write files through the local server.
      if (
        request.headers.origin !== origin ||
        !request.headers["content-type"]?.startsWith("application/json")
      ) {
        throw fail("Templates must be saved from the app itself.", 403);
      }
      if (request.method === "POST" && url === endpoint) {
        const template = validate(await readBody(request));
        const slug = template.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
        const id = `${slug || "template"}-${randomUUID().slice(0, 6)}`;
        await fs.mkdir(directory, { recursive: true });
        await fs.writeFile(path.join(directory, `${id}.json`), `${JSON.stringify(template, null, 2)}\n`, { flag: "wx" });
      } else if (request.method === "DELETE") {
        const id = url.slice(endpoint.length + 1);
        if (!idPattern.test(id)) throw fail("Unknown template.", 404);
        await fs.rm(path.join(directory, `${id}.json`), { force: true });
      } else {
        throw fail("Unsupported request.", 405);
      }
      return send(response, 200, { templates: await readTemplates(directory) });
    } catch (error) {
      return send(response, error.status ?? 500, { error: error.message });
    }
  };
}

/** @returns {import("vite").Plugin} */
export function showTellTemplatesPlugin({ appRoot }) {
  const directory = path.join(appRoot, "templates");
  const imageDirectory = path.join(appRoot, "images");
  let isBuild = false;
  return {
    name: "show-tell-templates",
    config: () => ({ server: { watch: { ignored: [`${directory}/**`, `${imageDirectory}/**`] } } }),
    configResolved(config) {
      isBuild = config.command === "build";
    },
    resolveId: (id) => (id === virtualId ? `\0${virtualId}` : undefined),
    async load(id) {
      if (id !== `\0${virtualId}`) return undefined;
      return `export default ${JSON.stringify(isBuild ? await readTemplates(directory) : [])};`;
    },
    // A published build carries only the pictures its templates use.
    async generateBundle() {
      const text = JSON.stringify(await readTemplates(directory));
      for (const name of await fs.readdir(imageDirectory).catch(() => [])) {
        if (!imageName.test(name) || !text.includes(name)) continue;
        const source = await fs.readFile(path.join(imageDirectory, name));
        this.emitFile({ type: "asset", fileName: `${imageEndpoint.slice(1)}/${name}`, source });
      }
    },
    configureServer(server) {
      server.middlewares.use(createImageMiddleware(imageDirectory));
      server.middlewares.use(createMiddleware(directory));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createImageMiddleware(imageDirectory));
      server.middlewares.use(createMiddleware(directory));
    },
  };
}
