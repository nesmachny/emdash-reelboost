// A static server for checking the widget in a browser: this folder, plus the widget's script.
//   pnpm harness   →   http://localhost:4780/?case=stream-vertical
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const widget = fileURLToPath(new URL("../../src/widget/widget.js", import.meta.url));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mp4": "video/mp4", ".jpg": "image/jpeg" };
const port = Number(process.env.PORT ?? 4780);

createServer((request, response) => {
	const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
	const file = path === "/widget.js" ? widget : join(here, normalize(path === "/" ? "/index.html" : path));
	let size;
	try {
		if (!file.startsWith(here) && file !== widget) throw new Error("outside");
		size = statSync(file).size;
	} catch {
		response.writeHead(404).end("not found");
		return;
	}
	const headers = { "content-type": types[extname(file)] ?? "application/octet-stream", "accept-ranges": "bytes", "cache-control": "no-store" };
	const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");
	if (range) {
		const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
		const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
		response.writeHead(206, { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1 });
		createReadStream(file, { start, end }).pipe(response);
		return;
	}
	response.writeHead(200, { ...headers, "content-length": size });
	createReadStream(file).pipe(response);
}).listen(port, () => console.log(`harness: http://localhost:${port}/?case=stream-vertical`));
