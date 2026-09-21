// 1. Xử lý UI các nút lọc
document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', function () {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active',
            'btn-primary'));
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.add('btn-white'));
        this.classList.add('active', 'btn-primary');
        this.classList.remove('btn-white');
    });
});
