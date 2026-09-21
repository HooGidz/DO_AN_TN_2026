document.addEventListener('DOMContentLoaded', function () {
    // Logic cho Bộ lọc Đánh giá (Review Filters)
    const filters = document.querySelectorAll('.review-filter');

    filters.forEach(filter => {
        filter.addEventListener('click', function () {
            // 1. Tìm và loại bỏ trạng thái active khỏi nút hiện tại
            const currentActive = document.querySelector('.review-filter.active');
            if (currentActive) {
                currentActive.classList.remove('active');
            }

            // 2. Thêm trạng thái active vào nút vừa được click
            this.classList.add('active');

            // (Trong dự án thực tế, bạn sẽ thêm logic AJAX/Fetch để tải dữ liệu đánh giá mới tại đây)
        });
    });
});
document.addEventListener('DOMContentLoaded', function () {
    const inner = document.querySelector('.hsk-carousel-inner');
    const slides = document.querySelectorAll('.hsk-carousel-slide');
    const leftArrow = document.querySelector('.hsk-left-arrow');
    const rightArrow = document.querySelector('.hsk-right-arrow');
    const dots = document.querySelectorAll('.hsk-dot');

    const totalSlides = slides.length;
    let currentSlide = 0;
    let slideInterval; // Biến lưu trữ ID của hàm setInterval

    // Đặt thời gian tự động chuyển slide (tính bằng mili giây)
    const autoSlideTime = 5000; // 5 giây

    // Hàm cập nhật trạng thái
    function updateCarousel(newIndex) {
        // 1. Giới hạn Index (Vòng lặp)
        if (newIndex < 0) {
            newIndex = totalSlides - 1;
        } else if (newIndex >= totalSlides) {
            newIndex = 0;
        }

        currentSlide = newIndex;

        // 2. Dịch chuyển khối inner
        const offset = -currentSlide * 100;
        inner.style.transform = `translateX(${offset}%)`;

        // 3. Cập nhật DOTS
        dots.forEach(dot => dot.classList.remove('is-active'));
        dots[currentSlide].classList.add('is-active');
    }

    // --- Hàm Tự động Chuyển Slide ---
    function startAutoSlide() {
        // Xóa bộ đếm thời gian cũ (nếu có) trước khi tạo mới
        clearInterval(slideInterval);

        slideInterval = setInterval(() => {
            // Tự động chuyển sang slide tiếp theo
            updateCarousel(currentSlide + 1);
        }, autoSlideTime);
    }

    // --- Hàm Dừng Tự động (Khi người dùng tương tác) ---
    function pauseAutoSlide() {
        clearInterval(slideInterval);
    }

    // --- Gán sự kiện cho Mũi tên và Dots ---

    // Tạo một hàm chung để xử lý tương tác của người dùng
    const handleUserInteraction = (action) => {
        pauseAutoSlide(); // Dừng tự động chuyển khi người dùng tương tác
        action(); // Thực hiện hành động chuyển slide
        startAutoSlide(); // Khởi động lại bộ đếm thời gian
    };

    // Gán sự kiện cho Mũi tên
    leftArrow.addEventListener('click', function () {
        handleUserInteraction(() => updateCarousel(currentSlide - 1));
    });

    rightArrow.addEventListener('click', function () {
        handleUserInteraction(() => updateCarousel(currentSlide + 1));
    });

    // Gán sự kiện cho Dots
    dots.forEach((dot) => {
        dot.addEventListener('click', function () {
            const index = parseInt(dot.getAttribute('data-slide'));
            handleUserInteraction(() => updateCarousel(index));
        });
    });

    // Gán sự kiện cho Container (Dừng khi di chuột vào, tiếp tục khi di chuột ra)
    const bannerWrapper = document.querySelector('.hsk-banner-wrapper');
    bannerWrapper.addEventListener('mouseenter', pauseAutoSlide);
    bannerWrapper.addEventListener('mouseleave', startAutoSlide);

    // Khởi tạo trạng thái ban đầu và bắt đầu tự động chuyển slide
    updateCarousel(currentSlide);
    startAutoSlide();
});
