# Harvest: Patterns & Snippets

Dưới đây là các design patterns và đoạn mã tinh hoa trích xuất từ dự án Paperclip.

## 1. Pattern: Atomic Checkout (Optimistic Concurrency)
Đoạn code trong `server/src/routes/issues.ts` (giả lập logic) thể hiện cách chiếm quyền sở hữu task an toàn.

```typescript
// Pattern chiếm quyền điều khiển task trong môi trường concurrency
async function checkoutIssue(db, issueId, agentId) {
  return await db.transaction(async (tx) => {
    const [issue] = await tx
      .update(issues)
      .set({
        assigneeAgentId: agentId,
        status: 'in_progress',
        startedAt: new Date()
      })
      .where(
        and(
          eq(issues.id, issueId),
          // Chỉ cho phép nếu chưa có ai nhận hoặc chính mình đã nhận
          or(isNull(issues.assigneeAgentId), eq(issues.assigneeAgentId, agentId)),
          // Chỉ cho phép nếu task đang ở trạng thái chờ
          inArray(issues.status, ['todo', 'backlog', 'blocked'])
        )
      )
      .returning();
      
    if (!issue) {
      throw new Error("Conflict: Issue already claimed or in wrong state");
    }
    return issue;
  });
}
```

## 2. Pattern: Multi-Mode Database Bootstrapping
Paperclip thông minh trong việc hỗ trợ cả DB ngoài và DB nhúng (embedded).

```typescript
// server/src/index.ts
if (config.databaseUrl) {
    db = createDb(config.databaseUrl); // External mode
} else {
    // Embedded mode sử dụng PGlite
    const dataDir = resolve(config.embeddedPostgresDataDir);
    embeddedPostgres = new EmbeddedPostgres({
        databaseDir: dataDir,
        persistent: true,
        // ...
    });
    await embeddedPostgres.start();
    const embeddedConnectionString = `postgres://...`;
    db = createDb(embeddedConnectionString);
}
```

## 3. Pattern: Zod Schema as Source of Truth
Toàn bộ request validation được tập trung trong `packages/shared/src/validators/`. Điều này đảm bảo tính nhất quán giữa frontend (React) và backend (Express).

```typescript
// Ví dụ về cấu trúc validator dùng chung
export const createAgentSchema = z.object({
  name: z.string().min(1),
  role: z.string().min(1),
  reportsTo: z.string().uuid().nullable(),
  adapterType: z.enum(['process', 'http']),
  adapterConfig: z.record(z.any()),
  budgetMonthlyCents: z.number().nonnegative().default(0),
});
```

## 4. Pattern: UI Branding Application
Hệ thống cho phép "nhúng" các tùy chỉnh UI (branding) vào file HTML tĩnh khi server khởi chạy. Điều này giúp tùy biến Look & Feel mà không cần build lại UI.

```typescript
// server/src/ui-branding.ts
export function applyUiBranding(html: string): string {
  // Thay thế các placeholders trong HTML template
  return html
    .replace('<!-- PAPERCLIP_TITLE -->', config.title)
    .replace('<!-- PAPERCLIP_THEME -->', config.themeColor);
}
```

## 5. Pattern: Context Snapshotting
Trong `heartbeat_runs`, hệ thống lưu lại `context_snapshot` để agent có thể resume công việc chính xác ở trạng thái cuối cùng, thay vì phải quét lại toàn bộ lịch sử.
