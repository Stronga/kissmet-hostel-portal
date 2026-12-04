import type { AuthUser } from "../auth/context";
import { AdminRepository } from "../repositories/admin.repository";

export class ResidentNotifications {
  constructor(private readonly repo: AdminRepository) {}
  async list(actor: AuthUser, before?: number) {
    if (!actor.residentId) throw new Error("Forbidden");
    const unread = await this.repo.first<{ count: number }>(
      "SELECT COUNT(*) AS count FROM resident_notifications WHERE resident_id=? AND read_at IS NULL",
      actor.residentId,
    );
    const rows = await this.repo.all(
      `SELECT id,subject_type,subject_id,title,detail,action_label,href,created_at,read_at
   FROM resident_notifications WHERE resident_id=? AND id < ? ORDER BY id DESC LIMIT 50`,
      actor.residentId,
      before ?? Number.MAX_SAFE_INTEGER,
    );
    return {
      items: rows.results ?? [],
      unreadCount: Number(unread?.count ?? 0),
    };
  }
  async markRead(actor: AuthUser, id: number) {
    if (!actor.residentId) throw new Error("Forbidden");
    const item = await this.repo.first(
      "SELECT id FROM resident_notifications WHERE id=? AND resident_id=?",
      id,
      actor.residentId,
    );
    if (!item) throw new Error("Notification not found");
    await this.repo.run(
      "UPDATE resident_notifications SET read_at=COALESCE(read_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE id=? AND resident_id=?",
      id,
      actor.residentId,
    );
    return { id };
  }
  async markAllRead(actor: AuthUser) {
    if (!actor.residentId) throw new Error("Forbidden");
    await this.repo.run(
      "UPDATE resident_notifications SET read_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE resident_id=? AND read_at IS NULL",
      actor.residentId,
    );
    return { read: true };
  }
}
