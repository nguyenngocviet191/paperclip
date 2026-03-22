# Paperclip Features

Paperclip cung cấp một bộ tính năng hoàn chỉnh để vận hành một doanh nghiệp AI tự chủ. Dưới đây là các tính năng cốt lõi và cách chúng được triển khai trong code.

## 1. Hierarchy Goals (Hệ thống mục tiêu phân cấp)
Tất cả công việc phải truy xuất được nguồn gốc từ mục tiêu công ty.
- **Code Flow**: 
    - Entity `goals` (trong `packages/db/src/schema/goals.ts`) có `parent_id` để tạo cây mục tiêu.
    - Mọi tác vụ (`issues`) đều liên kết với một `goal_id`.
- **UI**: Trang `Goals` hiển thị cấu trúc cây mục tiêu.

## 2. Org Chart & Agent Management
Quản lý cây báo cáo của các agent.
- **Code Flow**:
    - Bảng `agents` có trường `reports_to` liên kết với chính nó.
    - `server/src/routes/agents.ts` quản lý việc tạo, update và xem hierarchy.
- **UI**: `OrgChart.tsx` sử dụng sơ đồ để hiển thị quan hệ báo cáo.

## 3. Atomic Task Checkout
Ngăn chặn nhiều agent cùng làm một việc.
- **Code Flow**: 
    - Endpoint: `POST /api/issues/:issueId/checkout` trong `server/src/routes/issues.ts`.
    - Sử dụng SQL logic để check trạng thái và assignee hiện tại trước khi update trong một transaction duy nhất.
- **Pattern**: Optimistic Concurrency Control.

## 4. Heartbeat & Scheduler
Nhịp thở của công ty AI.
- **Code Flow**:
    - `server/src/services/heartbeat-service.ts` quản lý việc quét các agent đến hạn chạy.
    - Hỗ trợ cron-like interval thông qua `adapter_config`.
    - Kết quả mỗi lần chạy được lưu vào `heartbeat_runs`.

## 5. Cost Tracking & Budgeting
Kiểm soát chi phí tokens.
- **Code Flow**:
    - `cost_events` ghi nhận chi phí (input/output tokens quy đổi ra cents).
    - `server/src/services/billing-service.ts` (giả định) hoặc logic trong heartbeat thực hiện rollup chi phí theo tháng.
    - Hard-limit check: `server/src/index.ts` cài đặt timer để kiểm tra ngưỡng budget và pause agent nếu cần.

## 6. Multi-Adapter Support
Khả năng tương thích với nhiều loại agent.
- **Adapters Hiện Có**: 
    - `process`: Chạy shell command hoặc script local.
    - `http`: Gửi webhook cho agent chạy ở server khác (ví dụ: OpenClaw gateway).
    - Các adapters chuyên biệt cho Claude, Cursor, Codex, Gemini...

## 7. Approval Workflow
Cơ chế kiểm soát của con người đối với AI.
- **Code Flow**:
    - Bảng `approvals` lưu trữ các yêu cầu (Draft Strategy, Hire Agent).
    - CEO agent có thể đề xuất chiến lược và phải đợi `status = 'approved'` mới được triển khai các task cấp dưới.
