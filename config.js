/*
 * CẤU HÌNH — chỉ cần sửa file này.
 *
 * API_URL: dán link Web App của Apps Script (dạng https://script.google.com/macros/s/..../exec)
 *          Để trống '' thì web chạy chế độ XEM THỬ với dữ liệu mẫu (không lưu vào Sheet).
 */
window.APP_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbz8CJC8-NkHkoqA2_l39ZST_65t2WRx3F0bT6_oZJ20rso2rz3Z16iAuDDuPFE0kUtr8Q/exec',

  // Nhạc nền: phát lặp lại liên tục. Để trống '' nếu không muốn có nhạc.
  MUSIC_URL: 'music.mp3',

  // Tiêu đề hiện ở màn hình đầu và trên thanh trên cùng
  TITLE: 'Mình đi đâu trước?',

  // Lời mở đầu. {n} sẽ được thay bằng số địa điểm.
  INTRO: 'Có {n} chỗ cho mùa Noel này. Bé lướt xem từng chỗ, chọn chỗ nào đi trước, rồi bấm Lưu hết nha.',

  // Lời cảm ơn hiện sau khi lưu xong
  THANK_YOU: 'Cảm ơn bé iu đã chọn nha',

  // Thêm vào khi mở Google Maps để tìm đúng thành phố
  MAP_CITY: 'Hà Nội'
};
