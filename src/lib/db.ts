import { MongoClient } from "mongodb";

export type Role = "owner" | "editor" | "viewer";
export interface NodeDoc {
  _id: string; type: "folder" | "doc"; name: string; description: string;
  parentId: string | null; ownerId: string; createdBy: string;
  members: { userId: string; role: "editor" | "viewer" }[];
  starredBy: string[]; tags?: string[]; icon?: string; deletedAt?: Date; publicToken?: string; createdAt: Date; updatedAt: Date;
}
export interface Invite {
  _id: string; nodeId: string; email: string; role: "editor" | "viewer";
  invitedBy: string; status: "pending" | "accepted" | "declined"; createdAt: Date;
}
export interface YDoc { _id: string; state: Uint8Array; text: string; links: string[] }
export interface Version { _id: string; nodeId: string; state: Uint8Array; text: string; label?: string; createdAt: Date }
export interface Notification { _id: string; userId: string; nodeId: string; fromId: string; fromName: string; createdAt: Date; read: boolean }
export interface FileDoc { _id: string; name: string; type: string; data: Uint8Array }

const g = globalThis as unknown as { _mongo?: MongoClient };
export const client = (g._mongo ??= new MongoClient(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/grove"));

export const db = () => {
  const d = client.db();
  return {
    nodes: d.collection<NodeDoc>("nodes"),
    invites: d.collection<Invite>("invites"),
    ydocs: d.collection<YDoc>("ydocs"),
    files: d.collection<FileDoc>("files"),
    versions: d.collection<Version>("versions"),
    notifications: d.collection<Notification>("notifications"),
  };
};
