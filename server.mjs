import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import {nflGamesAPI} from './worker/live-games.js';
import {playerIdsAPI} from './worker/player-ids.js';
const root = resolve("dist");
http
  .createServer(async (req, res) => {
    try {
      if(new URL(req.url,'http://localhost').pathname==='/api/player-ids'){
        try{const response=await playerIdsAPI(new Request('http://localhost'+req.url));res.writeHead(200,{'Content-Type':'application/json'});return res.end(Buffer.from(await response.arrayBuffer()));}
        catch{res.writeHead(503,{'Content-Type':'application/json'});return res.end('{"error":"Player ids unavailable."}');}
      }
      if(new URL(req.url,'http://localhost').pathname==='/api/nfl-games'){
        const response=await nflGamesAPI(new Request('http://localhost'+req.url));
        res.writeHead(response.status,{'Content-Type':'application/json','Cache-Control':response.headers.get('Cache-Control')||'no-store'});
        return res.end(Buffer.from(await response.arrayBuffer()));
      }
      const path = resolve(
        root,
        "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname),
      );
      if (path !== root && !path.startsWith(root + sep)) {
        res.writeHead(403);
        return res.end();
      }
      const file = path === root ? resolve(root, "index.html") : path;
      const body = await readFile(file);
      res.writeHead(200, {
        "Content-Type":
          {
            ".html": "text/html",
            ".js": "text/javascript",
            ".css": "text/css",
            ".json": "application/json",
          }[extname(file)] || "application/octet-stream",
      });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  })
  .listen(4173, "127.0.0.1", () => console.log("Local: http://127.0.0.1:4173"));
