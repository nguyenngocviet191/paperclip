# Limitations and Improvements

Sau khi rà soát mã nguồn Paperclip, dưới đây là các nhận xét về hạn chế kỹ thuật hiện tại và các đề xuất nâng cấp.

## ⚠️ Hạn chế (Limitations)

1. **Khả năng mở rộng (Scalability)**:
    - **Vấn đề**: Heartbeat scheduler hiện tại chạy trong tiến trình Node server chính (in-memory scheduler). 
    - **Rủi ro**: Nếu số lượng agent lên đến hàng nghìn, việc quét và dispatch heartbeat có thể gây nghẽn event loop.
    - **Hạn chế**: Chưa có cơ chế phân phối công việc (distributed workers) cho scheduler.

2. **Dữ liệu RT (Real-time Data)**:
    - **Vấn đề**: Việc tính toán rollup chi phí cho Dashboard (`dashboardRoutes`) có thể chậm dần khi bảng `cost_events` lớn lên (hàng triệu bản ghi).
    - **Hạn chế**: Hiện tại Paperclip thực hiện query aggregations trực tiếp trên DB chính mà chưa có materialized views hoặc cache layer.

3. **Phụ thuộc vào File System local**:
    - **Vấn đề**: Một số chức năng (như embedded Postgres, local storage) phụ thuộc chặt chẽ vào file system local (`~/.paperclip`).
    - **Hạn chế**: Khó khăn khi triển khai trên các hạ tầng serverless hoặc môi trường cloud không có persistent disk một cách linh hoạt.

4. **Security**:
    - **Vấn đề**: `local_trusted` mode bỏ qua xác thực hoàn toàn trên loopback.
    - **Rủi ro**: Nếu môi trường development không được isolate tốt, các tiến trình khác trên cùng máy có thể thao túng Control Plane.

## 🚀 Đề xuất nâng cấp (Improvements)

1. **Kiến trúc Background Job**:
    - Tách scheduler thành một service riêng hoặc sử dụng Redis/BullMQ để quản lý hàng đợi heartbeat. Điều này cho phép scale số lượng "dispatchers" theo chiều ngang.

2. **Materialized Rollups cho Billing**:
    - Triển khai triggers hoặc định kỳ update các bảng tổng hợp (e.g., `company_monthly_stats`) để tăng tốc độ load Dashboard và enforce budget nhanh hơn.

3. **Knowledge Base / RAG**:
    - (Đã có trong Roadmap) Thêm một layer vector database (như pgvector) để lưu trữ "Company Knowledge", giúp các agent có thể truy xuất thông tin lịch sử công ty hiệu quả hơn thay vì chỉ dựa vào comments.

4. **Plugin Architecture**:
    - Thiết kế hệ thống hook (webhooks hoặc nội bộ) để các bên thứ ba có thể thêm mới Adapter hoặc tích hợp công cụ giám sát chi phí chi tiết hơn.

5. **Enhanced Sandboxing**:
    - Đối với `process adapter`, nên hỗ trợ các container runtime (như Docker, Firecracker) để cô lập mã nguồn và quyền hạn của agent thực thi tốt hơn so với chạy trực tiếp trên host OS.
