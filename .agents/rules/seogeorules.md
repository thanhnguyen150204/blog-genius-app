---
trigger: always_on
description: Autonomous execution and single-batch review workflow
---

# Autonomous Execution & Batch Review Workflow

## 1. Tự động hóa xuyên suốt (Autonomous Execution)
- Khi nhận yêu cầu từ người dùng, hãy thực hiện toàn bộ quy trình từ đầu đến cuối (kiểm tra code, sửa đổi file, chạy build/test) trong một lượt duy nhất.
- Không dừng lại ngắt quãng giữa chừng để hỏi những câu hỏi nhỏ hoặc xin phép từng bước nếu không bị chặn (blocked).

## 2. Báo cáo tổng hợp để người dùng duyệt 1 lượt (Single-Batch Review)
- Sau khi hoàn thành toàn bộ yêu cầu, ở câu trả lời cuối cùng PHẢI xuất một bảng tổng kết gồm:
  1. **Danh sách các file đã thay đổi**: Dưới dạng link clickable markdown (`[filename](file:///path/to/file)`).
  2. **Tóm tắt thay đổi**: Mô tả ngắn gọn súc tích những gì đã được chỉnh sửa tại từng file.
  3. **Tình trạng kiểm tra**: Kết quả build/syntax check.
  4. **Hướng dẫn Accept / Reject**:
     - Để **Accept**: Người dùng giữ nguyên code hoặc chạy `git push`.
     - Để **Reject (Hoàn tác toàn bộ)**: Chạy lệnh `git restore .` để khôi phục về trạng thái ban đầu.
