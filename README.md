# Walkman WM-DD

Giữ các tệp trong cùng thư mục rồi mở `index.html` bằng trình duyệt. Trang chạy trực tiếp, không cần cài thư viện hay biên dịch.

## Tìm phần cần sửa

| Tệp | Nội dung |
| --- | --- |
| `index.html` | Bố cục, các nút và đồ họa SVG tương tác |
| `styles.css` | Màu sắc, kích thước, hiệu ứng và bố cục di động |
| `front.png`, `back.png`, `meter.png` | Hình hai mặt máy và nền đồng hồ VU |
| `theme.js` | Áp dụng giao diện sáng hoặc tối khi mở trang |
| `display.js` | Căn hình mặt máy theo kích thước hiển thị |
| `metadata.js` | Đọc tên bài hát, ca sĩ và album |
| `player.js` | Phát, dừng, tua, âm thanh nút bấm, nhập nhạc và danh sách phát |
| `meters.js` | Phân tích tín hiệu âm thanh và hiển thị VU, VFD |
| `controls.js` | Đổi mặt máy, các nút và thanh điều chỉnh |
| `demo.js` | Nạp bài hát mẫu khi mở trang |
| `demo-data.js`, `sound-data.js` | Dữ liệu Base64 của bài mẫu và hiệu ứng nút bấm để phát ngoại tuyến |

Các tệp JavaScript dùng chung một số hàm và biến. Giữ thứ tự các thẻ `script` trong `index.html` để các phần phụ thuộc được nạp trước khi sử dụng.

Để thử qua HTTP, chạy `python3 -m http.server 8000 --bind 127.0.0.1` trong thư mục này rồi mở [trang thử](http://127.0.0.1:8000/).
