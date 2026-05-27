import type { Server } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { getDb } from "../../db/sqlite";
import { wsConnectionsActive } from "../metrics/metrics.service";

const projectClients = new Map<string, Set<WebSocket>>();

export const createWsServer = (server: Server) => {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws, req) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const projectId = url.searchParams.get("projectId");
    const token = url.searchParams.get("token");

    if (!projectId || !token) {
      ws.close(4001, "projectId and token required");
      return;
    }

    validateToken(token, projectId)
      .then((valid) => {
        if (!valid) {
          ws.close(4002, "Unauthorized");
          return;
        }

        if (!projectClients.has(projectId)) {
          projectClients.set(projectId, new Set());
        }
        projectClients.get(projectId)!.add(ws);
        wsConnectionsActive.inc();

        ws.on("close", () => {
          const clients = projectClients.get(projectId);
          if (clients) {
            clients.delete(ws);
            if (clients.size === 0) projectClients.delete(projectId);
          }
          wsConnectionsActive.dec();
        });

        ws.send(JSON.stringify({ type: "connected", projectId }));
      })
      .catch(() => {
        ws.close(4002, "Unauthorized");
      });
  });

  return wss;
};

const validateToken = async (token: string, projectId: string): Promise<boolean> => {
  try {
    const db = await getDb();
    const row = await db.get<{ user_id: string }>(
      `SELECT user_id FROM user_tokens WHERE token = ? AND (expires_at IS NULL OR expires_at > datetime('now'))`,
      token,
    );
    if (!row) return false;
    return await checkProjectAccess(db, projectId, row.user_id);
  } catch {
    return false;
  }
};

const checkProjectAccess = async (db: Awaited<ReturnType<typeof getDb>>, projectId: string, userId: string): Promise<boolean> => {
  const project = await db.get<{ id: string }>(
    `SELECT p.id FROM projects p
     LEFT JOIN project_members pm ON pm.project_id = p.id
     WHERE p.id = ? AND (p.user_id = ? OR pm.user_id = ?)`,
    projectId, userId, userId,
  );
  return !!project;
};

export const broadcastToProject = (projectId: string, event: string, data: unknown) => {
  const clients = projectClients.get(projectId);
  if (!clients || clients.size === 0) return;

  const message = JSON.stringify({ type: event, data });
  for (const ws of clients) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  }
};
