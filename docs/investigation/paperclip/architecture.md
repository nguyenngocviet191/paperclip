# Paperclip Architecture

Kiến trúc của Paperclip được thiết kế theo mô hình **Control Plane - Execution Plane**. Paperclip đóng vai trò là Control Plane (Trung tâm điều khiển), trong khi các AI Agent chạy ở Execution Plane (Môi trường thực thi) bên ngoài.

## 🏗 Mô hình tổng thể (Overall Patterns)

1. **Company-Centric Isolation**: Mọi thực thể (Agent, Issue, Project, Goal) đều được scope theo `company_id`. Một instance Paperclip có thể chạy nhiều công ty độc lập.
2. **Adapter Pattern**: Sử dụng các adapter (Process, HTTP) để giao tiếp với các agent runtime khác nhau.
3. **Atomic Task Management**: Cơ chế `checkout` nguyên tử (atomic) đảm bảo chỉ một agent có thể xử lý một tác vụ tại một thời điểm, tránh lãng phí chi phí tokens.
4. **Heartbeat Loop**: Các agent được kích hoạt thông qua các nhịp heartbeat định kỳ hoặc qua sự kiện (event-based).

## 🔄 Luồng dữ liệu (Data Flow) - Mermaid Sequence Diagram

Dưới đây là luồng điển hình khi một Heartbeat được kích hoạt và Agent thực hiện công vụ:

```mermaid
sequenceDiagram
    participant S as Scheduler (Server)
    participant A as Agent Adapter
    participant R as Agent Runtime (External)
    participant DB as PostgreSQL
    participant B as Board UI

    S->>DB: Check pending heartbeats
    DB-->>S: Agent due for heartbeat
    S->>A: Invoke(agent_id, context)
    A->>R: Execute(command/HTTP)
    
    Note over R: Agent starts working...
    
    R->>S: POST /api/issue/:id/checkout
    S->>DB: Atomic update status to 'in_progress'
    DB-->>S: Success
    S-->>R: Checkout confirmed
    
    R->>S: POST /api/issue/:id/comments (Log progress)
    S->>DB: Insert comment
    S->>B: Broadcast via WebSocket
    
    R->>S: POST /api/cost-events (Report tokens)
    S->>DB: Update budget usage
    
    Note over R: Task Finished
    
    R->>S: PATCH /api/issue/:id (Status: done)
    S->>DB: Update issue set completed_at
    
    R-->>A: Process Exit / HTTP Response
    A-->>S: Invocation Finished
    S->>DB: Update heartbeat_runs status
```

## 🗄 Cấu trúc Layer (Module Layer)
- **Shared Layer**: Validator (Zod), Constants, Types.
- **Persistence Layer**: Drizzle Schema & Migrations.
- **Service Layer**: Heartbeat, Billing, Auth, Storage.
- **Presentation Layer**: 
    - Server: Express Routes & Middleware.
    - UI: React Pages & Components.

## 🛡 Security & Governance
- **Agent API Keys**: Mỗi agent có API key riêng (chỉ lưu hash) và chỉ có quyền trong scope công ty của mình.
- **Approval Gates**: Các hành động "tốn tiền" hoặc thay đổi chiến lược cần sự phê duyệt của "Hội đồng quản trị" (Board) thông qua bảng `approvals`.
- **Budget Hard-Stop**: Khi agent vượt ngưỡng ngân sách (budget_monthly_cents), hệ thống sẽ tự động pause agent.
