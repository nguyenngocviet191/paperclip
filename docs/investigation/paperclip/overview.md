# Paperclip Overview

Paperclip là một nền tảng điều phối (orchestration control plane) dành cho các công ty AI tự vận hành (autonomous AI companies). Nó cung cấp hạ tầng để quản lý một đội ngũ các AI agent (như CEO, CTO, Engineer, Designer) làm việc cùng nhau theo cấu trúc doanh nghiệp thực thụ.

## 🎯 Mục đích cốt lõi
- **Quản lý AI Agent như nhân viên**: Tuyển dụng, tổ chức và theo dõi hiệu suất.
- **Cấu trúc doanh nghiệp**: Thiết lập sơ đồ tổ chức (Org Chart) và luồng báo cáo.
- **Điều phối công việc**: Giao task, theo dõi trạng thái và ngân sách (tokens/cost).
- **Quản trị (Governance)**: Phê duyệt các chiến lược và hành động quan trọng từ agent.

## 🛠 Tech Stack
- **Backend**: Node.js (Express), TypeScript.
- **Frontend**: React, Vite, TailwindCSS, Radix UI.
- **Database**: PostgreSQL với [Drizzle ORM](https://orm.drizzle.team/), hỗ trợ [PGlite](https://pglite.dev/) cho môi trường local không cần cài đặt DB.
- **Realtime**: WebSockets (ws) để cập nhật sự kiện trực tiếp.
- **Storage**: Hỗ trợ Local Disk hoặc S3-compatible.
- **Auth**: Better Auth (hỗ trợ nhiều chế độ: local trusted, private auth, công khai).

## 🚀 Hướng dẫn Setup nhanh (Quickstart)

### Yêu cầu hệ thống
- Node.js 20+
- pnpm 9.15+

### Các bước thực hiện
1. **Clone project**:
   ```bash
   git clone https://github.com/paperclipai/paperclip.git
   cd paperclip
   ```
2. **Cài đặt dependencies**:
   ```bash
   pnpm install
   ```
3. **Chạy ở chế độ phát triển (Dev mode)**:
   ```bash
   pnpm dev
   ```
   *Lưu ý: Mặc định Paperclip sẽ sử dụng PGlite (embedded Postgres), không cần cấu hình DATABASE_URL.*

4. **Kiểm tra trạng thái**:
   ```bash
   curl http://localhost:3100/api/health
   ```

## 📂 Cấu trúc Repo (Repo Map)
- `server/`: API REST và các dịch vụ điều phối cốt lõi.
- `ui/`: Giao diện quản trị (Board UI) xây dựng bằng React + Vite.
- `packages/db/`: Quản lý schema Drizzle, migrations và DB clients.
- `packages/shared/`: Chứa các constant, types, và validators (Zod) dùng chung cho cả server và ui.
- `doc/`: Tài liệu sản phẩm và hướng dẫn vận hành chi tiết.
- `cli/`: Công cụ CLI để quản lý và cấu hình instance.
